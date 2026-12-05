// Math › Wavelets: the maths in src/widgets/sims/wavelets.js and the wavelet-cwt and
// wavelet-dwt widget types.
import { describe, it, expect } from "../../harness.js";
import { ensureDom } from "../../dom.js";
import { mountWidget } from "../../../src/widgets/registry.js";
import * as K from "../../../src/widgets/sims/wavelets.js";
import { model as cModel, walkSteps as cSteps, wText as cWText, DEFAULT_PARAMS as CP } from "../../../src/widgets/types/wavelet-cwt.js";
import { model as dModel, walkSteps as dSteps, DEFAULT_PARAMS as DP } from "../../../src/widgets/types/wavelet-dwt.js";

const close = (a, b, tol = 1e-6) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${a} is not within ${tol} of ${b}`); };
const dom = await ensureDom();
async function withRealDocument(fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true });
  try { return await fn(); } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev); else delete globalThis.document;
  }
}

describe("wavelets — continuous transform", () => {
  it("each wavelet has zero area and unit energy", () => {
    for (const w of K.WAVELETS) {
      let m = [0, 0], e = 0;
      const lo = w.cuts[0], hi = w.cuts[w.cuts.length - 1], n = 20000, h = (hi - lo) / n;
      for (let i = 0; i < n; i++) { const p = w.psi(lo + (i + 0.5) * h); m = [m[0] + p[0] * h, m[1] + p[1] * h]; e += (p[0] ** 2 + p[1] ** 2) * h; }
      close(Math.hypot(...m), 0, 1e-4);
      close(e, 1, 1e-3);
    }
  });
  it("a pure tone peaks at the predicted scale", () => {
    const tone = { f: (t) => Math.sin(2 * Math.PI * t), jumps: [] };
    for (const w of K.WAVELETS) {
      const best = K.scaleForFreq(w, 1);
      const size = (a) => { let m = 0; for (let i = 0; i < 100; i++) m = Math.max(m, K.mag(K.cwt(tone, w, a, i / 100, 0.002))); return m; };
      const mid = size(best);
      expect(mid > size(best * 0.97) && mid > size(best * 1.03)).toBe(true);
    }
  });
  it("Morlet transform of a sine matches the closed form", () => {
    const tone = { f: (t) => Math.sin(2 * Math.PI * t), jumps: [] };
    for (const a of [0.3, 0.97, 2]) {
      const w = 2 * Math.PI;
      const g = (v) => Math.exp(-((v - 6) ** 2) / 2);
      const want = Math.sqrt(a) * Math.PI ** -0.25 * Math.sqrt(2 * Math.PI) * 0.5 * Math.hypot((g(a * w) - g(-a * w)) * Math.cos(w * 1.3), (g(a * w) + g(-a * w)) * Math.sin(w * 1.3));
      close(K.mag(K.cwt(tone, K.WAVELETS[0], a, 1.3, 0.002)), want, 1e-4);
    }
  });
  it("Haar transform of a step has the closed form −√a/2 at the jump", () => {
    for (const a of [0.2, 1.5]) close(K.cwt(K.signal("step"), K.wavelet("Haar"), a, 4)[0], -Math.sqrt(a) / 2, 1e-9);
  });
  it("the readout never shows a minus sign on a zero imaginary part", () => {
    const md = cModel({ signal: "two tones, one after the other", wavelet: "Morlet", a: 0.32, b: 2 });
    expect(Math.abs(md.here[1]) < 5e-4).toBe(true);
    expect(cWText(md).includes("− 0j")).toBe(false);
    expect(cWText({ ...md, here: [0, -1e-9] }).includes("+ 0j")).toBe(true);
    expect(cWText({ ...md, here: [0, -0.646] }).includes("− 0.646j")).toBe(true);
  });
});

describe("wavelets — discrete transform", () => {
  it("filters are orthonormal with the stated vanishing moments", () => {
    for (const f of K.FILTERS) {
      close(f.h.reduce((s, v) => s + v, 0), Math.SQRT2, 1e-12);
      for (let m = 0; m < f.h.length; m += 2) close(f.h.reduce((s, v, n) => s + v * (f.h[n + m] ?? 0), 0), m === 0 ? 1 : 0, 1e-12);
      const g = K.highpass(f.h);
      for (let p = 0; p < f.moments; p++) close(g.reduce((s, v, n) => s + v * n ** p, 0), 0, 1e-9);
    }
  });
  it("rebuilds exactly and preserves energy", () => {
    for (const f of K.FILTERS) for (const d of K.DATA) {
      const { x } = K.samples(d), c = K.dwt(x, f.h, 6);
      close(K.rms(K.idwt(c, f.h), x), 0, 1e-10);
      close(K.energy(c.a) + c.d.reduce((s, r) => s + K.energy(r), 0), K.energy(x), 1e-8);
    }
  });
  it("hard thresholding error equals the energy dropped", () => {
    const { x } = K.samples(K.data("wave with a spike")), h = K.FILTERS[1].h, c = K.dwt(x, h, 4);
    const cut = K.compress(c, 10);
    const dropped = c.d.reduce((s, r, j) => s + r.reduce((t, v, k) => t + (cut.kept[j][k] ? 0 : v * v), 0), 0);
    close(256 * K.rms(K.idwt(cut, h), x) ** 2, dropped, 1e-8);
    expect(cut.K).toBe(24);
  });
  it("the tiling puts the largest detail of each level under the spike, for every filter", () => {
    // The spike is at t = 0.62, sample 158.7. Without the shift, the 8-tap box of d5 sat at sample 80.
    for (const f of K.FILTER_OPTIONS) {
      const md = dModel({ data: "wave with a spike", filter: f, J: 5, keep: 100, mode: K.MODES[0], look: 1 });
      md.c.d.forEach((r, j) => {
        const s = 2 ** (j + 1);
        let kb = 0;
        r.forEach((v, k) => { if (Math.abs(v) > Math.abs(r[kb])) kb = k; });
        const centre = (kb * s + md.shifts[j] + (s - 1) / 2) % K.N;
        expect(Math.abs(centre - 158.7) <= s).toBe(true);
      });
    }
    // Haar boxes are not moved; the centre matches the energy centre of the periodic basis function.
    for (let j = 1; j <= 6; j++) close(K.atomCentre(K.FILTERS[0].h, j) - (2 ** j - 1) / 2, 0, 1e-12);
    const h = K.FILTERS[1].h, a = K.atom(h, 3, 5);
    close(a.reduce((t, v, n) => t + n * v * v, 0) / K.energy(a), 40 + K.atomCentre(h, 3), 1e-9);
  });
  it("thresholding removes noise from blocks", () => {
    const { x, clean } = K.samples(K.data("noisy blocks")), h = K.FILTERS[0].h;
    expect(K.rms(K.idwt(K.compress(K.dwt(x, h, 4), 10), h), clean) < K.rms(x, clean)).toBe(true);
  });
});

describe("wavelets — widgets", () => {
  for (const [type, params, options, key] of [["wavelet-cwt", CP, K.SIGNAL_OPTIONS, "signal"], ["wavelet-dwt", DP, K.DATA_OPTIONS, "data"]]) {
    it(`${type} paints, walks through and draws no invalid coordinates`, async () => {
      await import(`../../../src/widgets/types/${type}.js?fresh=${Math.random()}`);
      await withRealDocument(async () => {
        const container = dom.document.createElement("div");
        const inst = mountWidget({ type, title: "t", params }, container);
        const next = [...container.querySelectorAll("button")].find((x) => x.textContent.includes("Next"));
        for (let i = 0; i < 8; i++) next.click();
        expect(container.querySelector(".zs-walk").textContent.startsWith("Step 8 of 8")).toBe(true);
        for (const o of options) {
          inst.update({ [key]: o });
          const drawn = [...container.querySelectorAll("path, text, circle, rect")].map((e) => ["d", "x", "y", "cy", "width"].map((n) => e.getAttribute(n)).join(" "));
          expect(drawn.some((d) => d.includes("NaN") || d.includes("Infinity"))).toBe(false);
          expect(/NaN|undefined/.test(container.querySelector(".widget__readout").textContent)).toBe(false);
        }
        inst.destroy();
      });
    });
  }
  it("walk-through text is finite for every preset", () => {
    for (const s of K.SIGNAL_OPTIONS) for (const w of K.WAVELET_OPTIONS) for (const a of [0.1, 2]) {
      const t = JSON.stringify(cSteps(cModel({ signal: s, wavelet: w, a, b: 4 })));
      expect(/NaN|undefined|Infinity/.test(t)).toBe(false);
    }
    for (const d of K.DATA_OPTIONS) for (const f of K.FILTER_OPTIONS) for (const keep of [0, 100]) for (const mode of K.MODES) {
      const t = JSON.stringify(dSteps(dModel({ data: d, filter: f, J: 6, keep, mode, look: 6 })));
      expect(/NaN|undefined|Infinity/.test(t)).toBe(false);
    }
  });
});
