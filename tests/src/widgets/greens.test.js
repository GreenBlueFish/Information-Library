// Math › Green's Functions: the maths in src/widgets/sims/greens.js and the
// green-string and green-field widget types, checked against closed forms.
import { describe, it, expect } from "../../harness.js";
import { ensureDom } from "../../dom.js";
import { mountWidget } from "../../../src/widgets/registry.js";
import * as K from "../../../src/widgets/sims/greens.js";
import { model as sModel, walkSteps as sSteps, DEFAULT_PARAMS as SP } from "../../../src/widgets/types/green-string.js";
import { model as fModel, walkSteps as fSteps, boundaryPoint, DEFAULT_PARAMS as FP } from "../../../src/widgets/types/green-field.js";
import { surfaceQuads } from "../../../src/widgets/types/green-common.js";

const close = (a, b, tol = 1e-6) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${a} is not within ${tol} of ${b}`); };
const dom = await ensureDom();
async function withRealDocument(fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true });
  try { return await fn(); } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev); else delete globalThis.document;
  }
}

describe("green's functions — boundary value problems", () => {
  const ks = [0.5, 4, 7.3];
  it("each G satisfies the equation away from s, the boundary conditions, the unit jump and reciprocity", () => {
    for (const p of K.STRING_FUNCS) for (const k of ks) {
      const s = 0.35, h = 1e-4;
      for (const x of [0.15, 0.7]) {
        const d2 = (K.green(p, k, x + h, s) - 2 * K.green(p, k, x, s) + K.green(p, k, x - h, s)) / (h * h);
        close(-d2 + p.q(k) * K.green(p, k, x, s), 0, 1e-4);
        close(K.green(p, k, x, s), K.green(p, k, s, x), 1e-12);
      }
      close(K.green(p, k, 0, s), 0, 1e-12);
      if (p.ends === "DD") close(K.green(p, k, 1, s), 0, 1e-12);
      close(K.slopeAt(p, k, s, 1) - K.slopeAt(p, k, s, -1), -1, 1e-9);
      close((K.green(p, k, s, s) - K.green(p, k, s - 1e-6, s)) / 1e-6, K.slopeAt(p, k, s, -1), 1e-4);
    }
  });
  it("the eigenfunction sum converges to G", () => {
    for (const p of K.STRING_FUNCS) close(K.modalSum(p, 4, 0.6, 0.35, 4000), K.green(p, 4, 0.6, 0.35), 1e-4);
  });
  it("solve matches closed-form solutions", () => {
    const [dd, dn] = K.STRING_FUNCS;
    close(K.solve(dd, 1, K.loadFunc("uniform f = 1"), 0.3, 0.4), (0.4 * 0.6) / 2, 1e-9);
    close(K.solve(dn, 1, K.loadFunc("uniform f = 1"), 0.3, 0.4), 0.4 - 0.08, 1e-9);
    close(K.solve(dd, 1, K.loadFunc("half sine f = sin πx"), 0.3, 0.7), Math.sin(0.7 * Math.PI) / Math.PI ** 2, 1e-7);
    // −u″ = 1 on x < ½: u(½) = 1/16.
    close(K.solve(dd, 1, K.loadFunc("step: f = 1 for x < ½"), 0.3, 0.5), 1 / 16, 1e-8);
    expect(K.isResonant(K.stringFunc("vibrating string"), Math.PI)).toBe(true);
    expect(K.isResonant(K.stringFunc("vibrating string"), 3.1)).toBe(false);
  });
});

describe("green's functions — fields", () => {
  it("every case satisfies its boundary condition", () => {
    for (const c of K.FIELD_CASES) for (const [x0, y0] of [[1, 1], [0.3, 1.7], [2, 2]]) {
      const q = boundaryPoint({ c, plane: c.family === "planar", b: 1.7 });
      if (!q) continue;
      const insulated = c.kind === "half+" || (c.family !== "planar" && c.kind === "free");
      if (!insulated) close(c.value(x0, y0, q[0], q[1]), 0, 1e-12);
      else if (c.family === "planar") close((c.value(x0, y0, q[0], 1e-5) - c.value(x0, y0, q[0], -1e-5)) / 2e-5, 0, 1e-6);
      else close((c.value(x0, y0, 1e-5, 0.9) - c.value(x0, y0, -1e-5, 0.9)) / 2e-5, 0, 1e-6);
    }
  });
  it("plane cases are harmonic away from the sources and symmetric in source and probe", () => {
    for (const c of K.FIELD_CASES.filter((f) => f.family === "planar")) {
      const h = 1e-3, x = 1.4, y = 0.5;
      const v = (a, b) => c.value(0.6, 1.2, a, b);
      close((v(x + h, y) + v(x - h, y) + v(x, y + h) + v(x, y - h) - 4 * v(x, y)) / (h * h), 0, 1e-4);
      close(c.value(0.6, 1.2, x, y), c.value(x, y, 0.6, 1.2), 1e-12);
    }
    // The walk-through swaps source and probe, so a probe at the disc's centre becomes a source there.
    const disc = K.fieldCase("disc, grounded rim");
    close(disc.value(0, 0, 1, 1), disc.value(1, 1, 0, 0), 1e-12);
    close(disc.value(0, 0, 3, 0), 0, 1e-12);
  });
  it("heat cases solve the heat equation and their totals match quadrature; so do the wave totals", () => {
    for (const c of K.FIELD_CASES.filter((f) => f.family === "heat")) {
      const h = 1e-3, v = (x, t) => c.value(1, 0, x, t);
      close((v(1.5, 0.8 + h) - v(1.5, 0.8 - h)) / (2 * h), (v(1.5 + h, 0.8) - 2 * v(1.5, 0.8) + v(1.5 - h, 0.8)) / (h * h), 1e-5);
    }
    for (const c of K.FIELD_CASES.filter((f) => f.family !== "planar")) for (const t of [0.4, 2.2]) {
      const lo = c.kind === "line" ? -20 : 0, n = 200000, d = (20 - lo) / n;
      let sum = 0;
      for (let i = 0; i < n; i++) sum += c.value(1, 0, lo + (i + 0.5) * d, t) * d;
      close(sum, K.totalAt(c, 1, t), 1e-3);
    }
    close(K.erf(0.5), 0.5204998778130465, 1e-12);
    close(K.erf(4), 0.9999999845827421, 1e-12);
  });
});

describe("green's-function widgets", () => {
  it("the surface has one quad per cell, with heights clamped", () => {
    expect(surfaceQuads(() => Infinity, -30, 30, 10).length).toBe(100);
    expect(surfaceQuads(() => NaN, -30, 30, 4).every((q) => q.pts.every((p) => Number.isFinite(p.v)))).toBe(true);
  });
  it("walk-through has eight steps with finite text for every preset", () => {
    for (const problem of K.STRING_OPTIONS) for (const load of K.LOAD_OPTIONS) {
      const steps = sSteps(sModel({ problem, load, s: 0.3, k: 12, N: 40 }));
      expect(steps.length).toBe(8);
      expect(steps.some((x) => /NaN|undefined|Infinity/.test(x.text))).toBe(false);
    }
    for (const fn of K.FIELD_OPTIONS) for (const px of [-3, 0, 1]) {
      const steps = fSteps(fModel({ fn, x0: 1, y0: 1, y: 1, t: 0.5, px }));
      expect(steps.length).toBe(8);
      expect(steps.some((x) => /NaN|undefined/.test(x.text))).toBe(false);
    }
  });
  for (const [type, params, options, key] of [["green-string", SP, K.STRING_OPTIONS, "problem"], ["green-field", FP, K.FIELD_OPTIONS, "fn"]]) {
    it(`${type} paints, walks through and draws no invalid coordinates`, async () => {
      await import(`../../../src/widgets/types/${type}.js?fresh=${Math.random()}`);
      await withRealDocument(async () => {
        const container = dom.document.createElement("div");
        const inst = mountWidget({ type, title: "t", params }, container);
        expect(container.querySelectorAll(".zs-face").length).toBe(1600);
        const next = [...container.querySelectorAll("button")].find((b) => b.textContent.includes("Next"));
        for (let i = 0; i < 8; i++) next.click();
        expect(container.querySelector(".zs-walk").textContent.startsWith("Step 8 of 8")).toBe(true);
        for (const o of options) {
          inst.update({ [key]: o });
          const drawn = [...container.querySelectorAll("path, text, circle")].map((e) => `${e.getAttribute("d")} ${e.getAttribute("y")} ${e.getAttribute("cy")}`);
          expect(drawn.some((d) => d.includes("NaN") || d.includes("Infinity"))).toBe(false);
          expect(/NaN|undefined/.test(container.querySelector(".widget__readout").textContent)).toBe(false);
        }
        inst.destroy();
      });
    });
  }
});
