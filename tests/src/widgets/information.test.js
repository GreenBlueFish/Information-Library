// Math › Information Theory: the maths in src/widgets/sims/information.js and the
// info-channel and info-huffman widget types.
import { describe, it, expect } from "../../harness.js";
import { ensureDom } from "../../dom.js";
import { mountWidget } from "../../../src/widgets/registry.js";
import * as K from "../../../src/widgets/sims/information.js";
import { model as cModel, walkSteps as cSteps, readoutText as cRead, DEFAULT_PARAMS as CP } from "../../../src/widgets/types/info-channel.js";
import { model as hModel, walkSteps as hSteps, readoutText as hRead, DEFAULT_PARAMS as HP, treeLayout as hLayout } from "../../../src/widgets/types/info-huffman.js";

const close = (a, b, tol = 1e-6) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${a} is not within ${tol} of ${b}`); };
const dom = await ensureDom();
async function withRealDocument(fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true });
  try { return await fn(); } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev); else delete globalThis.document;
  }
}

describe("information theory — channels", () => {
  it("each capacity formula is the maximum of I over the input", () => {
    for (const c of K.CHANNELS) for (const e of [0, 0.03, 0.11, 0.5, 0.8, 0.99, 1]) {
      let top = 0;
      for (let i = 0; i <= 4000; i++) top = Math.max(top, K.channelStats(c, i / 4000, e).I);
      close(c.capacity(e), top, 1e-6);
      close(K.channelStats(c, c.best(e), e).I, top, 1e-6);
    }
  });
  it("both forms of mutual information agree", () => {
    for (const c of K.CHANNELS) {
      const s = K.channelStats(c, 0.3, 0.2);
      close(s.HX - s.HXgY, s.HY - s.HYgX, 1e-12);
    }
  });
  it("the text has no NaN at the corners", () => {
    for (const c of K.CHANNELS) for (const p of [0, 1]) for (const e of [0, 0.5, 1]) {
      const md = cModel({ channel: c.name, p, e });
      const text = cRead(md) + cSteps(md).map((s) => s.text).join(" ");
      expect(/NaN|undefined|Infinity/.test(text)).toBe(false);
      expect(cSteps(md).length).toBe(8);
    }
  });
  it("says 1 bit, not 1 bits", () => {
    const md = cModel({ channel: "binary symmetric", p: 0.5, e: 0 });
    const text = cRead(md) + cSteps(md).map((s) => s.text).join(" ");
    expect(/\b1 bits/.test(text)).toBe(false);
    expect(cRead(md).includes("Capacity C = 1 bit, reached at p = 0.5.")).toBe(true);
    expect(cRead(cModel({ channel: "binary symmetric", p: 0.5, e: 0.11 })).includes("I(X; Y) = 0.5 bits. Capacity C = 0.5 bits,")).toBe(true);
  });
});

describe("information theory — Huffman coding", () => {
  it("codes are prefix free, complete and within a bit of the entropy", () => {
    for (const src of K.SOURCES) for (const n of [1, 2, 3, 4]) {
      const items = K.blocks(src, n), ps = items.map((x) => x.p);
      const { codes } = K.huffman(ps);
      const sorted = [...codes].sort();
      for (let i = 1; i < sorted.length; i++) expect(sorted[i].startsWith(sorted[i - 1])).toBe(false);
      close(K.kraft(codes.map((c) => c.length)), 1, 1e-9);
      const L = K.averageLength(ps, codes.map((c) => c.length)), H = n * K.entropy(src.p);
      expect(L >= H - 1e-9 && L < H + 1).toBe(true);
      expect(L <= K.averageLength(ps, K.shannonLengths(ps)) + 1e-9).toBe(true);
    }
  });
  it("gives the textbook averages", () => {
    close(K.blockRate(K.source("five symbols"), 1).huffman, 2.2, 1e-12);
    close(K.blockRate(K.source("four symbols, halving"), 1).huffman, 1.75, 1e-12);
    close(K.blockRate(K.source("biased coin"), 2).huffman, 0.645, 1e-12);
  });
  it("the drawn tree has no crossing edges", () => {
    const cross = (p, q, r, s) => {
      const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      return o(p, q, r) * o(p, q, s) < 0 && o(r, s, p) * o(r, s, q) < 0;
    };
    for (const s of K.SOURCES) for (const block of [1, 2, 3, 4]) {
      const md = hModel({ source: s.name, block, merges: 31 });
      if (!md.drawn) continue;
      const K0 = md.items.length, gap = 720 / K0, top = md.tree.nodes[md.tree.nodes.length - 1].height;
      const { x, y } = hLayout(md.tree, K0, gap, 294, 242 / Math.max(1, top));
      const edges = [];
      for (let id = K0; id < md.tree.nodes.length; id++) for (const k of md.tree.nodes[id].kids) edges.push([[x[id], y[id]], [x[k], y[k]]]);
      for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) expect(cross(...edges[i], ...edges[j])).toBe(false);
    }
  });
  it("the text is finite for every source and block length", () => {
    for (const s of K.SOURCES) for (const block of [1, 2, 3, 4]) {
      const md = hModel({ source: s.name, block, merges: 31 });
      const text = hRead(md) + hSteps(md).map((x) => x.text).join(" ");
      expect(/NaN|undefined|Infinity/.test(text)).toBe(false);
      expect(hSteps(md).length).toBe(8);
      expect(/from (\d+) to \1 bits/.test(text)).toBe(false);
      expect(/\b1 bits/.test(text)).toBe(false);
    }
  });
  it("the fair die note does not claim 2 and 3 bit words for blocks", () => {
    for (const block of [2, 3, 4]) {
      const md = hModel({ source: "fair die", block, merges: 31 });
      expect(md.shortest > 3).toBe(true);
      expect(hSteps(md)[7].text.includes("one at a time")).toBe(true);
    }
  });
});

describe("information theory — widgets", () => {
  for (const [type, params, options, key] of [["info-channel", CP, K.CHANNEL_OPTIONS, "channel"], ["info-huffman", HP, K.SOURCE_OPTIONS, "source"]]) {
    it(`${type} paints, walks through and draws no invalid coordinates`, async () => {
      await import(`../../../src/widgets/types/${type}.js?fresh=${Math.random()}`);
      await withRealDocument(async () => {
        const container = dom.document.createElement("div");
        const inst = mountWidget({ type, title: "t", params }, container);
        const next = [...container.querySelectorAll("button")].find((x) => x.textContent.includes("Next"));
        for (let i = 0; i < 8; i++) next.click();
        expect(container.querySelector(".zs-walk").textContent.startsWith("Step 8 of 8")).toBe(true);
        for (const o of options) for (const extra of type === "info-huffman" ? [{ block: 1, merges: 0 }, { block: 4, merges: 5 }] : [{ e: 0, p: 0 }, { e: 1, p: 1 }]) {
          inst.update({ [key]: o, ...extra });
          const drawn = [...container.querySelectorAll("path, text, circle, rect")].map((e) => ["d", "x", "y", "cy", "width"].map((n) => e.getAttribute(n)).join(" "));
          expect(drawn.some((d) => d.includes("NaN") || d.includes("Infinity"))).toBe(false);
          expect(/NaN|undefined/.test(container.querySelector(".widget__readout").textContent)).toBe(false);
        }
        inst.destroy();
      });
    });
  }
});
