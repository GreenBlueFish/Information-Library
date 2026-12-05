// Math › Complex Analysis: the maths in src/widgets/sims/complex.js and the
// complex-map and contour-3d widget types, checked against closed forms.
import { describe, it, expect } from "../../harness.js";
import { ensureDom } from "../../dom.js";
import { mountWidget } from "../../../src/widgets/registry.js";
import * as K from "../../../src/widgets/sims/complex.js";
import { model as mapModel, walkSteps as mapSteps, DEFAULT_PARAMS as MP } from "../../../src/widgets/types/complex-map.js";
import { model as conModel, walkSteps as conSteps, surfaceQuads, DEFAULT_PARAMS as CP } from "../../../src/widgets/types/contour-3d.js";

const close = (a, b, tol = 1e-6) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${a} is not within ${tol} of ${b}`); };
const dom = await ensureDom();

async function withRealDocument(fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true });
  try { return await fn(); } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev); else delete globalThis.document;
  }
}
const mapState = (name, over = {}) => ({ fn: name, re: 0.8, im: 0.6, grid: "square grid", wash: "colour wash on", ...over });
const conState = (name, over = {}) => ({ fn: name, cx: 0, cy: 0, rho: 1, dir: "anticlockwise", t: 360, azimuth: -35, elevation: 35, ...over });

describe("complex sims — arithmetic", () => {
  it("exp, log, sqrt and sin agree with known values", () => {
    const e = K.Z.exp([0, Math.PI]);
    close(e[0], -1, 1e-12); close(e[1], 0, 1e-12);
    const l = K.Z.log([-1, 0]);
    close(l[0], 0, 1e-12); close(l[1], Math.PI, 1e-12);
    const r = K.Z.sqrt([-4, 0]);
    close(r[0], 0, 1e-12); close(r[1], 2, 1e-12);
    const s = K.Z.sin([0, 1]); // sin(i) = i sinh 1
    close(s[0], 0, 1e-12); close(s[1], Math.sinh(1), 1e-12);
    const c = K.Z.cos([0, 1]); // cos(i) = cosh 1
    close(c[0], Math.cosh(1), 1e-12); close(c[1], 0, 1e-12);
  });
});

describe("complex-map sims", () => {
  it("every analytic function's exact derivative matches the finite-difference Jacobian and satisfies Cauchy–Riemann", () => {
    for (const m of K.MAP_FUNCS.filter((f) => f.df)) {
      const z = [0.7, 0.4];
      const J = K.jacobian(m, z), d = m.df(z);
      close(J[0][0], d[0], 1e-5); close(J[1][0], d[1], 1e-5); // u_x = Re f′, v_x = Im f′
      close(J[0][0] - J[1][1], 0, 1e-5); close(J[0][1] + J[1][0], 0, 1e-5);
      const [s1, s2] = K.singularValues(J);
      close(s1 / s2, 1, 1e-4); // conformal
      close(s1, K.Z.abs(d), 1e-5);
    }
  });
  it("the non-analytic functions fail Cauchy–Riemann and are not conformal", () => {
    const conj = K.mapFunc("z̄ (not analytic)"), zz = K.mapFunc("z·|z| (not analytic)");
    const a = K.probeInfo(conj, [0.8, 0.6]);
    close(Math.abs(a.cr[0]), 2, 1e-5); // u_x − v_y = 1 − (−1)
    const b = K.probeInfo(zz, [0.8, 0.6]);
    close(b.ratio, 2, 1e-4); // the stretch along a ray is twice that round a circle
    expect(b.d).toBe(null);
  });
  it("closed-form images: Möbius sends the imaginary axis to the unit circle, Joukowski the unit circle to [−2, 2], z² doubles angles", () => {
    const mob = K.mapFunc("Möbius (z − 1)/(z + 1)");
    for (const y of [-3, -0.5, 0.2, 2]) close(K.Z.abs(mob.f([0, y])), 1, 1e-12);
    for (const x of [0.1, 0.9, 3]) expect(K.Z.abs(mob.f([x, 0.7])) < 1).toBe(true);
    const jk = K.mapFunc("Joukowski z + 1/z");
    for (const t of [0.3, 1.1, 2.5]) { const w = jk.f(K.Z.polar(1, t)); close(w[1], 0, 1e-12); close(w[0], 2 * Math.cos(t), 1e-12); }
    const sq = K.mapFunc("z²");
    close(K.Z.arg(sq.f(K.Z.polar(1, 0.6))), 1.2, 1e-12);
    const lg = K.mapFunc("log z (principal)");
    const w = lg.f(K.Z.polar(2, 1)); close(w[0], Math.log(2), 1e-12); close(w[1], 1, 1e-12);
  });
  it("critical points: f′ = 0 where the notes say (z² at 0, Joukowski at ±1, sin at π/2, z³ at 0)", () => {
    close(K.Z.abs(K.mapFunc("z²").df([0, 0])), 0, 1e-12);
    close(K.Z.abs(K.mapFunc("Joukowski z + 1/z").df([1, 0])), 0, 1e-12);
    close(K.Z.abs(K.mapFunc("Joukowski z + 1/z").df([-1, 0])), 0, 1e-12);
    close(K.Z.abs(K.mapFunc("sin z").df([Math.PI / 2, 0])), 0, 1e-12);
    close(K.Z.abs(K.mapFunc("z³").df([0, 0])), 0, 1e-12);
  });
  it("grid images drop points at infinity and cut at the branch cut", () => {
    const inv = K.mapFunc("1/z");
    const lines = K.gridLines("square grid", 2);
    expect(lines.length).toBe(34);
    for (const ln of lines) for (const run of K.mapPolyline(inv, ln.pts)) for (const w of run) expect(K.Z.abs(w) <= K.W_CLIP).toBe(true);
    const root = K.mapFunc("√z (principal)");
    const circle = K.gridLines("polar grid", 2)[3]; // r = 1
    expect(K.mapPolyline(root, circle.pts).length).toBe(2); // cut in two where it crosses the negative axis
    expect(K.mapPolyline(K.mapFunc("z²"), circle.pts).length).toBe(1);
  });
  it("the colour wash: hue is the angle of w and one lightness band per doubling of |w|", () => {
    close(K.washColour([1, 0]).hue, 0, 1e-9);
    close(K.washColour([0, 1]).hue, 90, 1e-9);
    close(K.washColour([-1, 0]).hue, 180, 1e-9);
    close(K.washColour([1, 0]).light, K.washColour([2, 0]).light, 1e-9);
    expect(K.washColour([NaN, 0])).toBe(null);
  });
});

describe("contour sims — residues", () => {
  it("every listed residue equals the integral round a small circle about its pole", () => {
    for (const c of K.CONTOUR_FUNCS) for (const p of c.poles) {
      const r = K.contourRun(c, p.at, 0.2, true, 2000).total;
      close(r[0], p.res[0], 1e-6); close(r[1], p.res[1], 1e-6);
    }
  });
  it("the integral round each preset circle equals the residue theorem, both directions", () => {
    for (const c of K.CONTOUR_FUNCS) for (const [centre, rho] of [[[0, 0], 1.3], [[0.5, 0.5], 0.7], [[-1, 0], 1.6], [[0, 0], 2.7]]) {
      if (K.clearance(c, centre, rho) < 0.05) continue;
      for (const ccw of [true, false]) {
        const run = K.contourRun(c, centre, rho, ccw, 1440).total;
        const sum = K.residueSum(c, centre, rho, ccw);
        close(run[0], sum[0], 1e-6); close(run[1], sum[1], 1e-6);
      }
    }
  });
  it("closed forms: ∮ 1/z = 2πi, and the inverse Laplace and inverse z presets give e⁻¹ − e⁻² and (½)³", () => {
    const one = K.contourFunc("1/z");
    const r = K.contourRun(one, [0, 0], 1, true, 720);
    close(r.total[0], 1, 1e-9);
    const lap = K.contourFunc("eᶻ/((z + 1)(z + 2))");
    const t = K.contourRun(lap, [-1.5, 0], 1.2, true, 1440).total;
    close(t[0], Math.exp(-1) - Math.exp(-2), 1e-9);
    const iz = K.contourFunc("z³/(z − ½)");
    close(K.contourRun(iz, [0, 0], 1, true, 1440).total[0], 0.125, 1e-9);
  });
  it("a circle with no pole inside integrates to 0, and so does a double pole with zero residue", () => {
    close(K.contourRun(K.contourFunc("1/z"), [2, 0], 1, true, 720).total[0], 0, 1e-9);
    close(K.contourRun(K.contourFunc("1/z²"), [0, 0], 1, true, 720).total[0], 0, 1e-9);
    close(K.contourRun(K.contourFunc("sin z / z"), [0.3, 0.1], 2, true, 720).total[0], 0, 1e-9);
  });
  it("residues of the three-pole preset add to 0 (it falls like 1/z³)", () => {
    const c = K.contourFunc("1/(z(z − 1)(z − 2))");
    close(c.poles.reduce((s, p) => s + p.res[0], 0), 0, 1e-12);
  });
  it("heights stay in 0…1, poles reach the top, and a pole on the grid does not give NaN", () => {
    for (const c of K.CONTOUR_FUNCS) {
      for (let i = 0; i < 20; i++) for (let k = 0; k < 20; k++) {
        const h = K.heightOf(c, [-2.5 + i * 0.26, -2.5 + k * 0.26]);
        expect(h >= 0 && h <= 1).toBe(true);
      }
      for (const p of c.poles) expect(K.heightOf(c, p.at)).toBe(1);
    }
    expect(K.heightOf(K.contourFunc("sin z / z"), [0, 0]) > 0).toBe(true);
  });
  it("a circle passing just outside the through-a-pole margin still matches the residue sum (360 samples)", () => {
    // Reachable with the sliders: centre −1.9 + 1.9i, radius 2.7, pole 0 about 0.013 inside the circle.
    for (const [name, centre, rho] of [["1/z", [-1.9, 1.9], 2.7], ["eᶻ/(z − 1)²", [-1.8, -0.8], 2.9], ["1/z²", [0.2, 1.9], 1.9]]) {
      const c = K.contourFunc(name);
      expect(K.clearance(c, centre, rho) >= 0.01).toBe(true);
      for (const ccw of [true, false]) {
        const run = K.contourRunAccurate(c, centre, rho, ccw, 360);
        expect(run.running.length).toBe(361);
        const sum = K.residueSum(c, centre, rho, ccw);
        close(run.total[0], sum[0], 1e-6); close(run.total[1], sum[1], 1e-6);
      }
    }
  });
  it("clearance is 0 for a circle through a pole", () => {
    close(K.clearance(K.contourFunc("1/(z² − 1)"), [0, 0], 1), 0, 1e-12);
  });
});

describe("complex widgets", () => {
  it("walk-throughs have no broken numbers for every function and several probes or circles", () => {
    for (const f of K.MAP_FUNCS) for (const [re, im] of [[0.8, 0.6], [0, 0], [-1, 0], [1, 0], [0.05, -1.2]]) {
      const s = mapState(f.name, { re, im });
      const steps = mapSteps(mapModel(s), s);
      for (const st of steps) expect(/NaN|undefined|Infinity/.test(st.text)).toBe(false);
      expect(steps.length === 8 || steps.length === 2).toBe(true);
    }
    for (const c of K.CONTOUR_FUNCS) for (const over of [{}, { dir: "clockwise", cx: 0.5, rho: 2 }, { rho: 1.5, cx: -1 }, { t: 90 }]) {
      const s = conState(c.name, over);
      const steps = conSteps(conModel(s));
      expect(steps.length).toBe(8);
      for (const st of steps) expect(/NaN|undefined|Infinity/.test(st.text)).toBe(false);
    }
  });
  it("the surface is 49×49 quads sorted far to near", () => {
    const q = surfaceQuads("1/z", -35, 35);
    expect(q.length).toBe(49 * 49);
    for (let i = 1; i < q.length; i++) expect(q[i - 1].depth <= q[i].depth).toBe(true);
  });
  it("complex-map paints, walks through, switches function and follows a click", async () => {
    await import(`../../../src/widgets/types/complex-map.js?fresh=${Math.random()}`);
    await withRealDocument(async () => {
      const container = dom.document.createElement("div");
      const inst = mountWidget({ type: "complex-map", title: "t", params: MP }, container);
      const r = () => container.querySelector(".widget__readout").textContent;
      expect(r().includes("w = z²")).toBe(true);
      expect(r().includes("w = 0.28 + 0.96i") || r().includes("0.28 + 0.96i")).toBe(true);
      expect(container.querySelectorAll(".cm-line").length > 60).toBe(true);
      expect(container.querySelectorAll(".cm-square").length).toBe(2);
      const next = [...container.querySelectorAll("button")].find((b) => b.textContent.includes("Next"));
      for (let i = 0; i < 8; i++) next.click();
      expect(container.querySelector(".zs-walk").textContent.startsWith("Step 8 of 8")).toBe(true);
      inst.update({ fn: "1/z", re: 0, im: 0 });
      expect(r().includes("singular point")).toBe(true);
      // A critical point: no turn and no stretch ratio (the finite differences give noise there).
      for (const [fn, re] of [["z²", 0], ["z³", 0], ["Joukowski z + 1/z", 1], ["Joukowski z + 1/z", -1]]) {
        inst.update({ fn, re, im: 0 });
        expect(r().includes("no turn") && r().includes("Stretch ratio not defined")).toBe(true);
        expect(r().includes("turn 0°")).toBe(false);
      }
      inst.update({ fn: "z·|z| (not analytic)", re: 0, im: 0 });
      expect(r().includes("Stretch ratio not defined") && !r().includes("No complex derivative")).toBe(true);
      // A probe at −0 (a click just below the axis rounds to −0) is on the cut and gets the principal value.
      inst.update({ fn: "log z (principal)", re: -1, im: -0 });
      expect(r().includes("principal value w = 3.142i")).toBe(true);
      inst.update({ fn: "z̄ (not analytic)", re: 0.5, im: 0.5, wash: "colour wash off" });
      expect(r().includes("No complex derivative")).toBe(true);
      expect(container.querySelectorAll(".cm-wash").length).toBe(0);
      inst.destroy();
    });
  });
  it("a circle through a pole draws no invalid coordinates", async () => {
    await import(`../../../src/widgets/types/contour-3d.js?fresh=${Math.random()}`);
    await withRealDocument(async () => {
      for (const f of K.CONTOUR_FUNCS.filter((c) => c.poles.length)) {
        const p = f.poles[0];
        const container = dom.document.createElement("div");
        const inst = mountWidget({ type: "contour-3d", title: "t", params: CP }, container);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const cx = Math.round((p.at[0] + dx) * 10) / 10, cy = Math.round((p.at[1] + dy) * 10) / 10;
          if (Math.abs(cx) > 2 || Math.abs(cy) > 2) continue;
          inst.update({ fn: f.name, cx, cy, rho: 1 });
          const drawn = [...container.querySelectorAll("path, text, circle")].map((e) => `${e.getAttribute("d")} ${e.getAttribute("y")} ${e.getAttribute("cy")}`);
          expect(drawn.some((d) => d.includes("NaN") || d.includes("Infinity"))).toBe(false);
        }
        inst.destroy();
      }
    });
  });
  it("contour-3d paints, walks through, traces and reports the residue theorem", async () => {
    await import(`../../../src/widgets/types/contour-3d.js?fresh=${Math.random()}`);
    await withRealDocument(async () => {
      const container = dom.document.createElement("div");
      const inst = mountWidget({ type: "contour-3d", title: "t", params: CP }, container);
      const r = () => container.querySelector(".widget__readout").textContent;
      expect(r().includes("(1/2πi)∮ f dz = 1")).toBe(true);
      expect(container.querySelectorAll(".zs-face").length).toBe(49 * 49);
      expect(container.querySelectorAll(".ct-pole").length).toBe(2); // one in the 3D view, one in the plane
      const next = [...container.querySelectorAll("button")].find((b) => b.textContent.includes("Next"));
      for (let i = 0; i < 8; i++) next.click();
      expect(container.querySelector(".zs-walk").textContent.startsWith("Step 8 of 8")).toBe(true);
      inst.update({ fn: "1/(z² − 1)", rho: 1 });
      expect(r().includes("runs through a pole")).toBe(true);
      inst.update({ rho: 1.5, dir: "clockwise" });
      expect(r().includes("sum of residues inside (times −1) = 0")).toBe(true);
      inst.destroy();
    });
  });
});
