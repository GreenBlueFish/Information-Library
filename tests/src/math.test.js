// tests/src/math.test.js
//
// Formulas in content text (src/math.js): the TeX subset parses into the
// MathML a reader expects, bad input fails loudly, text with formulas is drawn
// with <math> elements, and every formula in content/ parses.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "../harness.js";
import { ensureDom } from "../dom.js";
import { parseTex, splitMath, texToMathML, appendRichText, setLinkTitles, TexError } from "../../src/math.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");

const { document } = await ensureDom();
const html = (tex, display = false) => texToMathML(document, tex, display).outerHTML;

describe("math › splitMath", () => {
  it("splits inline and display formulas out of text", () => {
    expect(splitMath("gain $g_m r_o$ and $$x^2$$ end")).toEqual([
      { text: "gain " }, { tex: "g_m r_o", display: false }, { text: " and " }, { tex: "x^2", display: true }, { text: " end" },
    ]);
  });
  it("keeps \\$ as a dollar sign and leaves an unclosed $ as text", () => {
    expect(splitMath("costs \\$5")).toEqual([{ text: "costs $5" }]);
    expect(splitMath("a $ b")).toEqual([{ text: "a $ b" }]);
  });
});

describe("math › MathML", () => {
  it("draws subscripts, with letter labels upright as one name", () => {
    expect(html("V_{GS}")).toBe('<math alttext="V_{GS}" class="math"><msub><mi>V</mi><mi>GS</mi></msub></math>');
    expect(html("g_m")).toBe('<math alttext="g_m" class="math"><msub><mi>g</mi><mi>m</mi></msub></math>');
  });
  it("stacks fractions and roots", () => {
    expect(html("\\frac{a}{b}").includes("<mfrac><mi>a</mi><mi>b</mi></mfrac>")).toBe(true);
    expect(html("\\sqrt{x}").includes("<msqrt><mi>x</mi></msqrt>")).toBe(true);
    expect(html("\\sqrt[3]{x}").includes("<mroot><mi>x</mi><mn>3</mn></mroot>")).toBe(true);
  });
  it("draws blackboard, script and bold letters as their own characters", () => {
    for (const [t, c] of [["\\mathbb{R}", "ℝ"], ["\\mathbb{F}", "𝔽"], ["\\mathcal{L}", "ℒ"], ["\\mathcal{T}", "𝒯"], ["\\mathbf{r}", "𝐫"], ["\\mathbf{1}", "𝟏"], ["\\mathbb{1}", "𝟙"]]) {
      if (![...html(t)].includes(c) && !html(t).includes(`&#${c.codePointAt(0)};`)) throw new Error(`${t}: ${html(t)}`);
    }
  });
  it("strikes a relation after \\not", () => {
    const text = (t) => texToMathML(document, t).textContent;
    expect(text("a \\not\\equiv b")).toBe("a≢b"); expect(text("5 \\nmid 12")).toBe("5∤12");
  });
  it("keeps the spaces at the ends of \\text", () => {
    expect(/(\u00a0|&nbsp;|&#160;)mV/.test(html("5 \\text{ mV}"))).toBe(true);
  });
  it("draws modular arithmetic and norm bars", () => {
    expect(html("a \\equiv b \\pmod{97}").includes("<mtext>mod</mtext>")).toBe(true);
    expect(html("222 \\bmod 10").includes("<mtext>mod</mtext>")).toBe(true);
    expect(html("\\lVert x \\rVert").split("‖").length).toBe(3);
  });
  it("draws binomial coefficients as a bracketed fraction with no bar", () => {
    const out = html("\\binom{52}{2}");
    expect(/<mfrac linethickness="0">(<mrow>)?<mn>52<\/mn>(<\/mrow>)?(<mrow>)?<mn>2<\/mn>/.test(out)).toBe(true);
    expect(out.includes(">(</mo>") && out.includes(">)</mo>")).toBe(true);
    expect(html("a \\mid b").includes("<mo>∣</mo>")).toBe(true);
  });
  it("knows Greek letters, operators, functions and text", () => {
    const out = html("\\tau \\approx 10\\,\\text{ms} \\cdot \\exp(-t)");
    for (const bit of ["<mi>τ</mi>", "<mo>≈</mo>", "<mtext>ms</mtext>", "<mo>·</mo>", "<mi>exp</mi>", "<mo>−</mo>"]) {
      expect([bit, out.includes(bit)]).toEqual([bit, true]);
    }
  });
  it("marks display formulas as blocks and puts limits underneath", () => {
    const out = html("\\sum_{i=1}^{N} x_i", true);
    expect(out.includes('display="block"')).toBe(true);
    expect(out.includes("<munderover>")).toBe(true);
    expect(html("\\lim_{x\\to 0} x").includes("<msub>")).toBe(true);
    expect(html("\\lim_{x\\to 0} x", true).includes("<munder>")).toBe(true);
  });
  it("refuses what it doesn't support", () => {
    for (const bad of ["\\unknown", "{a", "a}", "a^b^c", "", "x \\\\ y", "50%"]) {
      let threw = false;
      try { parseTex(bad); } catch (e) { threw = e instanceof TexError; }
      expect([bad, threw]).toEqual([bad, true]);
    }
  });
});

describe("math › matrices", () => {
  it("draws pmatrix, bmatrix and vmatrix as an mtable inside fences", () => {
    const h = html("\\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}");
    expect(h.includes("<mtable")).toBe(true);
    expect((h.match(/<mtr>/g) || []).length).toBe(2);
    expect((h.match(/<mtd>/g) || []).length).toBe(4);
    expect(h.includes('fence="true">(</mo>')).toBe(true);
    expect(html("\\begin{bmatrix} 1 \\\\ -1 \\end{bmatrix}").includes(">[</mo>")).toBe(true);
    expect(html("\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}").includes(">|</mo>")).toBe(true);
    expect(html("\\begin{matrix} a & b \\end{matrix}").includes("<mo")).toBe(false);
  });
  it("draws cases with a left brace and left-aligned columns", () => {
    const h = html("f = \\begin{cases} 1 & x > 0 \\\\ 0 & \\text{otherwise} \\end{cases}");
    expect(h.includes('columnalign="left"')).toBe(true);
    expect(h.includes(">{</mo>")).toBe(true);
  });
  it("ignores a trailing \\\\ and keeps cells with fractions and scripts", () => {
    const h = html("\\begin{pmatrix} \\frac{1}{2} & x_1 \\\\ \\end{pmatrix}");
    expect((h.match(/<mtr>/g) || []).length).toBe(1);
    expect(h.includes("<mfrac>")).toBe(true);
  });
  it("rejects unknown, unclosed or mismatched environments", () => {
    for (const bad of ["\\begin{foo} 1 \\end{foo}", "\\begin{pmatrix} 1 & 2", "\\begin{pmatrix} 1 \\end{bmatrix}", "\\end{pmatrix}", "a \\\\ b"]) {
      expect(() => parseTex(bad)).toThrow(TexError);
    }
  });
});

describe("math › appendRichText", () => {
  it("sets text without formulas as plain text", () => {
    const p = document.createElement("p");
    appendRichText(p, "no math <b>here</b>");
    expect(p.textContent).toBe("no math <b>here</b>");
    expect(p.children.length).toBe(0);
  });
  it("puts a <math> element where each formula was", () => {
    const p = document.createElement("p");
    appendRichText(p, "so $A_v = -g_m R_D$ here");
    expect(p.querySelectorAll("math").length).toBe(1);
    expect(p.textContent.startsWith("so ")).toBe(true);
  });
  it("shows a broken formula as its source, marked as an error", () => {
    const p = document.createElement("p");
    appendRichText(p, "bad $\\nope$");
    expect(p.querySelector(".math-error").textContent).toBe("\\nope");
  });
});

// ---------------------------------------------------------------------------
// Every formula in the content parses.
// ---------------------------------------------------------------------------

function jsonFiles(dir) {
  return readdirSync(join(repoRoot, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(repoRoot, rel)).isDirectory()) return jsonFiles(rel);
    return name.endsWith(".json") ? [rel] : [];
  });
}

/** Every string in a page or term that the renderer shows as rich text. */
function richStrings(node, out = []) {
  if (Array.isArray(node)) { for (const x of node) richStrings(x, out); return out; }
  if (!node || typeof node !== "object") return out;
  if (node.type === "code" || node.type === "widget" || node.type === "math") return out;
  for (const [k, v] of Object.entries(node)) {
    if (k === "src" || k === "lang" || k === "pageRef" || k === "widget") continue;
    if (typeof v === "string") out.push(v);
    else richStrings(v, out);
  }
  return out;
}

// The legacy content/terms.json was deleted in task 18; the glossary definitions
// now live split under content/terms/, so scan that whole folder instead.
const files = [...jsonFiles("content/pages"), ...jsonFiles("content/terms")];
const loaded = files.map((f) => [f, JSON.parse(readFileSync(join(repoRoot, f), "utf8"))]);

describe("math › content", () => {
  it("every $...$ formula and math block in content/ parses", () => {
    const bad = [];
    for (const [f, data] of loaded) {
      for (const s of richStrings(data)) {
        for (const part of splitMath(s)) {
          if (!("tex" in part)) continue;
          try { parseTex(part.tex); } catch (e) { bad.push(`${f}: $${part.tex}$ (${e.message})`); }
        }
      }
      for (const b of Array.isArray(data.blocks) ? data.blocks : []) {
        if (b.type !== "math") continue;
        try { parseTex(b.tex); } catch (e) { bad.push(`${f}: math block ${b.tex} (${e.message})`); }
      }
    }
    expect(bad).toEqual([]);
  });
  it("no content text has an unpaired $", () => {
    const bad = [];
    for (const [f, data] of loaded) {
      for (const s of richStrings(data)) {
        if (splitMath(s).some((p) => "text" in p && p.text.includes("$")) && !/\\\$/.test(s)) bad.push(`${f}: ${s.slice(0, 80)}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("math › page links", () => {
  const draw = (text) => { const p = document.createElement("p"); appendRichText(p, text); return p; };
  it("a bare #/route shows the page's title as a link, and (#/route) after the title links the title", () => {
    setLinkTitles({ "/math/heat": "The Heat Equation" });
    const a = draw("More at #/math/heat. End");
    expect(a.textContent).toBe("More at The Heat Equation. End");
    expect(a.querySelector("a").getAttribute("href")).toBe("#/math/heat");
    expect(draw("Read The Heat Equation (#/math/heat) now").textContent).toBe("Read The Heat Equation now");
    setLinkTitles({});
  });
});
