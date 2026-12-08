// Math › Basics of Differential Geometry: the maths in src/widgets/sims/diffgeo.js and the
// curve-frame and surface-curvature widget types.
import { describe, it, expect } from "../../harness.js";
import { ensureDom } from "../../dom.js";
import { mountWidget } from "../../../src/widgets/registry.js";
import * as K from "../../../src/widgets/sims/diffgeo.js";
import { model as cModel, walkSteps as cSteps, readoutText as cRead, DEFAULT_PARAMS as CP } from "../../../src/widgets/types/curve-frame.js";
import { model as sModel, walkSteps as sSteps, readoutText as sRead, DEFAULT_PARAMS as SP, bandOf } from "../../../src/widgets/types/surface-curvature.js";

const close = (a, b, tol = 1e-6) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${a} is not within ${tol} of ${b}`); };
const dom = await ensureDom();
async function withRealDocument(fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true });
  try { return await fn(); } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev); else delete globalThis.document;
  }
}

describe("differential geometry — curves", () => {
  it("the derivatives given are the derivatives of r", () => {
    const h = 1e-5;
    for (const c of K.CURVES) for (const t of [c.t[0] + 0.3, (c.t[0] + c.t[1]) / 2, c.t[1] - 0.2]) {
      const pairs = [[c.r, c.d1], [c.d1, c.d2], [c.d2, c.d3]];
      for (const [f, df] of pairs) {
        const num = K.mul(K.sub(f(t + h), f(t - h)), 1 / (2 * h));
        for (let i = 0; i < 3; i++) close(num[i], df(t)[i], 1e-5 * Math.max(1, Math.abs(df(t)[i])));
      }
    }
  });
  it("the frame is orthonormal and right-handed, and Frenet–Serret holds", () => {
    for (const c of K.CURVES) for (const fr of [0.13, 0.4, 0.77]) {
      const t = K.tAtFraction(c, fr), q = K.frenet(c, t);
      close(K.dot(q.T, q.N), 0, 1e-12); close(K.dot(q.T, q.B), 0, 1e-12); close(K.dot(q.N, q.B), 0, 1e-12);
      close(K.norm(q.N), 1, 1e-12);
      const tb = K.cross(q.T, q.N);
      for (let i = 0; i < 3; i++) close(tb[i], q.B[i], 1e-12);
      // dT/ds = κN and dB/ds = −τN, by differences in t divided by the speed.
      const h = 1e-5, a = K.frenet(c, t - h), b = K.frenet(c, t + h), ds = 2 * h * q.speed;
      for (let i = 0; i < 3; i++) {
        close((b.T[i] - a.T[i]) / ds, q.kappa * q.N[i], 1e-5);
        close((b.B[i] - a.B[i]) / ds, -q.tau * q.N[i], 1e-5);
      }
    }
  });
  it("gives the textbook values", () => {
    const helix = K.curve("helix"), q = K.frenet(helix, 1.234);
    close(q.kappa, 0.8, 1e-12); close(q.tau, 0.4, 1e-12);
    close(K.arcTable(K.curve("circle")).length, 4 * Math.PI, 1e-9);
    close(K.arcTable(helix).length, 4 * Math.PI * Math.sqrt(1.25), 1e-9);
    const cub = K.frenet(K.curve("twisted cubic"), 0);
    close(cub.kappa, 2, 1e-12); close(cub.tau, 3, 1e-12);
    const ell = K.curve("ellipse");
    close(K.frenet(ell, 0).kappa, 2, 1e-12); close(K.frenet(ell, Math.PI / 2).kappa, 0.25, 1e-12);
  });
  it("the position is a fraction of the arc length", () => {
    for (const c of K.CURVES) for (const fr of [0, 0.2, 0.5, 0.999, 1]) {
      const t = K.tAtFraction(c, fr);
      // Integrate the speed from the start to t with Simpson on 4000 steps.
      const n = 4000, h = (t - c.t[0]) / n;
      let s = 0;
      for (let i = 0; i < n; i++) { const a = c.t[0] + i * h; s += (h / 6) * (K.norm(c.d1(a)) + 4 * K.norm(c.d1(a + h / 2)) + K.norm(c.d1(a + h))); }
      close(s, fr * K.arcTable(c).length, 1e-6);
    }
  });
  it("the text is finite and has eight steps", () => {
    for (const c of K.CURVE_OPTIONS) for (const pos of [0, 0.5, 1]) {
      const md = cModel({ curve: c, pos });
      const text = cRead(md) + cSteps(md).map((s) => s.text).join(" ");
      expect(/NaN|undefined|Infinity/.test(text)).toBe(false);
      expect(cSteps(md).length).toBe(8);
    }
  });
});

describe("differential geometry — curve-frame osculating circle", () => {
  it("is drawn before the walk starts and from step 5, and the text says when it is too large to draw", async () => {
    await import(`../../../src/widgets/types/curve-frame.js?fresh=${Math.random()}`);
    await withRealDocument(async () => {
      const container = dom.document.createElement("div");
      const inst = mountWidget({ type: "curve-frame", title: "t", params: CP }, container);
      const osc = () => container.querySelectorAll(".dg-osc").length;
      expect(osc()).toBe(1);
      const next = [...container.querySelectorAll("button")].find((x) => x.textContent.includes("Next"));
      for (let i = 0; i < 4; i++) next.click();
      expect(osc()).toBe(0);
      next.click();
      expect(osc()).toBe(1);
      inst.destroy();
    });
    const far = cModel({ curve: "twisted cubic", pos: 0 }), mid = cModel({ curve: "twisted cubic", pos: 0.5 });
    expect(far.oscFits).toBe(false); expect(mid.oscFits).toBe(true);
    expect(cSteps(far)[4].text.includes("too large to draw")).toBe(true);
    expect(cSteps(mid)[4].text.startsWith("The amber circle")).toBe(true);
  });
});

describe("differential geometry — surfaces", () => {
  it("gradients and Hessians are those of F, and the charts lie on F = 0", () => {
    const h = 1e-5;
    for (const S of K.SURFACES) for (const [a, b] of [[0.2, 0.3], [0.5, 0.5], [0.85, 0.7]]) {
      const x = S.pt(...K.uvOf(S, a, b));
      close(S.F(x), 0, 1e-12);
      for (let i = 0; i < 3; i++) {
        const e = [0, 0, 0]; e[i] = h;
        close((S.F(K.add(x, e)) - S.F(K.sub(x, e))) / (2 * h), S.grad(x)[i], 1e-6);
        const gn = K.mul(K.sub(S.grad(K.add(x, e)), S.grad(K.sub(x, e))), 1 / (2 * h));
        for (let j = 0; j < 3; j++) close(gn[j], S.hess(x)[i][j], 1e-5);
      }
      const back = K.fracOf(S, S.inv(x));
      close(back[0], a, 1e-9); close(back[1], b, 1e-9);
    }
  });
  it("principal curvatures match the known formulas", () => {
    const at = (name, a, b) => K.surfacePoint(K.surface(name), ...K.uvOf(K.surface(name), a, b));
    let p = at("sphere", 0.3, 0.8); close(p.k1, 1, 1e-9); close(p.k2, 1, 1e-9);
    p = at("cylinder", 0.1, 0.9); close(p.k1, 1, 1e-9); close(p.k2, 0, 1e-9);
    p = at("torus", 0.5, 0.5); close(p.k1, 1, 1e-9); close(p.k2, 1 / 3, 1e-9);
    p = at("torus", 0.5, 0); close(p.K, -1, 1e-9);
    for (const b of [0.1, 0.5, 0.8]) {
      const S = K.surface("catenoid"), [u, v] = K.uvOf(S, 0.3, b), q = K.surfacePoint(S, u, v);
      close(q.H, 0, 1e-9); close(q.K, -1 / Math.cosh(v) ** 4, 1e-9);
    }
    // A graph z = f(x, y): K = (f_xx f_yy − f_xy²)/(1 + f_x² + f_y²)².
    for (const [name, fx, fy, fxx, fxy, fyy] of [
      ["saddle", (x) => x, (x, y) => -y, () => 1, () => 0, () => -1],
      ["monkey saddle", (x, y) => x * x - y * y, (x, y) => -2 * x * y, (x) => 2 * x, (x, y) => -2 * y, (x) => -2 * x],
      ["bowl", (x) => x, (x, y) => y / 2, () => 1, () => 0, () => 0.5],
    ]) {
      const S = K.surface(name), [x, y] = K.uvOf(S, 0.7, 0.35), q = K.surfacePoint(S, x, y);
      close(q.K, (fxx(x, y) * fyy(x, y) - fxy(x, y) ** 2) / (1 + fx(x, y) ** 2 + fy(x, y) ** 2) ** 2, 1e-9);
      close(K.gaussAt(S, S.pt(x, y)), q.K, 1e-9);
    }
  });
  it("Euler's formula gives the normal curvature in every direction", () => {
    for (const S of K.SURFACES) {
      const q = K.surfacePoint(S, ...K.uvOf(S, 0.62, 0.41));
      for (const th of [0, 0.4, 1.3, 2.9]) close(K.eulerCurve(q, th), K.normalCurvature(S, q.x, q.dir(th)), 1e-9);
    }
  });
  it("geodesics stay on the surface; on the sphere they are great circles", () => {
    for (const S of K.SURFACES) {
      const q = K.surfacePoint(S, ...K.uvOf(S, 0.45, 0.55));
      const g = K.geodesic(S, q.x, q.dir(0.7), 4);
      for (const p of g.pts) close(S.F(p), 0, 1e-9);
    }
    const S = K.surface("sphere"), q = K.surfacePoint(S, 0.3, 0.4), w = q.dir(1.1);
    const plane = K.cross(q.x, w), g = K.geodesic(S, q.x, w, 2 * Math.PI, 0.002);
    for (const p of g.pts) close(K.dot(p, plane), 0, 1e-6);
  });
  it("total curvature is 4π on the sphere and 0 on the torus", () => {
    close(K.totalCurvature(K.surface("sphere"), 200), 4 * Math.PI, 1e-3);
    close(K.totalCurvature(K.surface("torus"), 200), 0, 1e-9);
  });
  it("colour bands put zero at 4 and keep signs apart", () => {
    expect(bandOf(0)).toBe(4);
    expect(bandOf(-1e-3) <= 3).toBe(true);
    expect(bandOf(1e-3) >= 5).toBe(true);
    expect(bandOf(-10)).toBe(0);
    expect(bandOf(10)).toBe(9);
  });
  it("the text is finite and has eight steps", () => {
    for (const s of K.SURFACE_OPTIONS) for (const [a, b, length] of [[0, 0, 0], [0.5, 0.5, 3], [1, 1, 12]]) {
      const md = sModel({ surface: s, a, b, theta: 45, length });
      const text = sRead(md) + sSteps(md).map((x) => x.text).join(" ");
      expect(/NaN|undefined|Infinity/.test(text)).toBe(false);
      expect(sSteps(md).length).toBe(8);
    }
  });
});

describe("differential geometry — widgets", () => {
  for (const [type, params, options, key, extras] of [
    ["curve-frame", CP, K.CURVE_OPTIONS, "curve", [{ pos: 0 }, { pos: 1 }]],
    ["surface-curvature", SP, K.SURFACE_OPTIONS, "surface", [{ a: 0, b: 0, length: 0 }, { a: 1, b: 1, length: 12, theta: 355 }]],
  ]) {
    it(`${type} paints, walks through and draws no invalid coordinates`, async () => {
      await import(`../../../src/widgets/types/${type}.js?fresh=${Math.random()}`);
      await withRealDocument(async () => {
        const container = dom.document.createElement("div");
        const inst = mountWidget({ type, title: "t", params }, container);
        const next = [...container.querySelectorAll("button")].find((x) => x.textContent.includes("Next"));
        for (let i = 0; i < 8; i++) next.click();
        expect(container.querySelector(".zs-walk").textContent.startsWith("Step 8 of 8")).toBe(true);
        for (const o of options) for (const extra of extras) {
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
