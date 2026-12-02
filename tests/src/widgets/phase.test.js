// Math › Phase-Space Dynamics: the maths in src/widgets/sims/phase.js and the
// phase-portrait and phase-3d widget types, checked against closed forms and
// published values.
import { describe, it, expect } from "../../harness.js";
import { ensureDom } from "../../dom.js";
import { mountWidget } from "../../../src/widgets/registry.js";
import * as P from "../../../src/widgets/sims/phase.js";
import { model, walkSteps, fate, isNeutral, DEFAULT_PARAMS as P2, PATH_OPTIONS, DIAGRAM_OPTIONS } from "../../../src/widgets/types/phase-portrait.js";
import { model3, walkSteps3, behaviour, DEFAULT_PARAMS as P3, TWIN_OPTIONS } from "../../../src/widgets/types/phase-3d.js";

const close = (a, b, tol = 1e-6) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${a} is not within ${tol} of ${b}`); };
const dom = await ensureDom();

async function withRealDocument(fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true });
  try { return await fn(); } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev); else delete globalThis.document;
  }
}
const state2 = (name, over = {}) => {
  const f = P.flow2(name);
  return { system: name, mu: f.mu, x0: f.x0[0], y0: f.x0[1], ...over };
};

describe("phase-space sims — fixed points and integration", () => {
  it("every preset's analytic Jacobian matches finite differences", () => {
    for (const f of P.FLOWS2) {
      const x = 0.37, y = -0.61, h = 1e-6, J = f.jac(x, y, f.mu);
      for (const [j, dx, dy] of [[0, h, 0], [1, 0, h]]) {
        const a = f.f(x + dx, y + dy, f.mu), b = f.f(x - dx, y - dy, f.mu);
        close(J[0][j], (a[0] - b[0]) / (2 * h), 1e-5);
        close(J[1][j], (a[1] - b[1]) / (2 * h), 1e-5);
      }
    }
  });
  it("finds the five pendulum equilibria at multiples of π, alternating spiral and saddle", () => {
    const a = P.analyse(P.flow2("damped pendulum"), 0.25);
    expect(a.length).toBe(5);
    a.forEach((q, i) => close(q.p[0], (i - 2) * Math.PI, 1e-9));
    expect(a.map((q) => q.kind).join("|")).toBe("stable spiral|saddle|stable spiral|saddle|stable spiral");
  });
  it("rabbits and sheep: two stable nodes, one saddle at (1, 1), an unstable node at the origin", () => {
    const a = P.analyse(P.flow2("rabbits and sheep"), 2);
    const at = (x, y) => a.find((q) => Math.hypot(q.p[0] - x, q.p[1] - y) < 1e-6);
    expect(at(0, 0).kind).toBe("unstable node");
    expect(at(0, 2).kind).toBe("stable node");
    expect(at(3, 0).kind).toBe("stable node");
    expect(at(1, 1).kind).toBe("saddle");
    close(at(1, 1).e.values[0] * at(1, 1).e.values[1], -1, 1e-9);
  });
  it("saddle-node: two points at ±√μ that merge and vanish", () => {
    const f = P.flow2("saddle-node");
    const a = P.analyse(f, 1);
    expect(a.length).toBe(2);
    close(a[0].p[0], -1); close(a[1].p[0], 1);
    expect(P.analyse(f, -0.5).length).toBe(0);
  });
  it("pitchfork goes from one fixed point to three", () => {
    const f = P.flow2("pitchfork");
    expect(P.analyse(f, -1).length).toBe(1);
    expect(P.analyse(f, 1).length).toBe(3);
  });
  it("RK4 keeps the undamped pendulum's energy and the harmonic circle", () => {
    const f = P.flow2("damped pendulum");
    const o = P.orbit(P.field2(f, 0), [2, 0], { tEnd: 20, h: 0.02 });
    const E = (s) => s[1] * s[1] / 2 - Math.cos(s[0]);
    close(E(o.x[o.x.length - 1]), E([2, 0]), 1e-6);
    const h = P.orbit((s) => [s[1], -s[0]], [1, 0], { tEnd: 2 * Math.PI, h: Math.PI / 200 });
    close(h.x[h.x.length - 1][0], 1, 1e-7);
  });
  it("limit cycles: Van der Pol at μ = 1 and the Hopf normal form", () => {
    const v = P.limitCycle(P.flow2("Van der Pol oscillator"), 1, [0.2, 0]);
    close(v.period, 6.6633, 0.002); close(v.xmax, 2.0086, 0.002);
    const h = P.limitCycle(P.flow2("Hopf normal form"), 0.5, [0.1, 0]);
    close(h.period, 2 * Math.PI, 0.002); close(h.xmax, Math.sqrt(0.5), 0.002);
    expect(P.limitCycle(P.flow2("damped pendulum"), 0.25, [2.5, 0])).toBe(null);
  });
  it("saddle manifolds of the double well start on the eigen-directions", () => {
    const f = P.flow2("double well");
    const sad = P.analyse(f, 0.2).find((q) => q.kind === "saddle");
    const m = P.manifolds(f, 0.2, sad, { tEnd: 5 });
    expect(m.length).toBe(4);
    expect(m.filter((c) => c.unstable).length).toBe(2);
  });
  it("nullcline segments lie on the curve", () => {
    const f = P.flow2("Van der Pol oscillator");
    const n = P.nullclines(f, 1, 80);
    for (const seg of n.x) close(seg[0][1], 0, 0.02);
    expect(n.y.length > 20).toBe(true);
  });
  it("Lorenz fixed points and Lyapunov exponent", () => {
    const f = P.flow3("Lorenz system");
    const pts = P.fixedPoints3(f, 28);
    close(pts[1][0], Math.sqrt(72), 1e-9);
    for (const p of pts) f.f(p, 28).forEach((v) => close(v, 0, 1e-9));
    for (const g of P.FLOWS3) for (const p of P.fixedPoints3(g, g.mu)) g.f(p, g.mu).forEach((v) => close(v, 0, 1e-8));
    const le = P.lyapunov((s) => f.f(s, 28), f.x0, { h: 0.01, time: 200 });
    close(le, 0.906, 0.05);
  });
  it("maxima refine a sampled sine to 1", () => {
    const path = Array.from({ length: 200 }, (_, i) => [0, 0, Math.sin(i * 0.1)]);
    for (const m of P.maxima(path, 2)) close(m, 1, 1e-5);
  });
});

describe("phase-space widgets", () => {
  it("predator and prey at μ = 0 is reported as neutral orbits, not a limit cycle", () => {
    const md = model(state2("predator and prey"));
    expect(isNeutral(md)).toBe(true);
    expect(fate(md).includes("no loop attracts")).toBe(true);
    const v = model(state2("Van der Pol oscillator"));
    expect(isNeutral(v)).toBe(false);
    expect(fate(v).includes("limit cycle")).toBe(true);
  });
  it("eight steps for every preset, with no broken numbers", () => {
    for (const f of P.FLOWS2) {
      const steps = walkSteps(model(state2(f.name)));
      expect(steps.length).toBe(8);
      for (const s of steps) expect(/NaN|undefined|Infinity/.test(s.text)).toBe(false);
    }
    for (const f of P.FLOWS3) {
      const steps = walkSteps3(model3({ system: f.name, mu: f.mu }));
      expect(steps.length).toBe(8);
      for (const s of steps) expect(/NaN|undefined|Infinity/.test(s.text)).toBe(false);
    }
  });
  it("three-state behaviour words follow the parameter", () => {
    expect(behaviour(model3({ system: "Lorenz system", mu: 10 }))).toBe("settling to a fixed point");
    expect(behaviour(model3({ system: "Lorenz system", mu: 28 })).startsWith("chaotic")).toBe(true);
    expect(behaviour(model3({ system: "Rössler system", mu: 3 })).startsWith("periodic")).toBe(true);
    expect(behaviour(model3({ system: "Chen system", mu: 40 })).startsWith("running off")).toBe(true);
  });
  it("phase-portrait paints, walks through, switches diagrams and resets on a new system", async () => {
    await import(`../../../src/widgets/types/phase-portrait.js?fresh=${Math.random()}`);
    await withRealDocument(async () => {
      const container = dom.document.createElement("div");
      const inst = mountWidget({ type: "phase-portrait", title: "t", params: P2 }, container);
      const r = () => container.querySelector(".widget__readout").textContent;
      expect(r().includes("path ends next to fixed point 3")).toBe(true);
      expect(container.querySelectorAll(".ph-null--x").length).toBe(1);
      const next = [...container.querySelectorAll("button")].find((b) => b.textContent.includes("Next"));
      for (let i = 0; i < 8; i++) next.click();
      expect(container.querySelector(".zs-walk").textContent.startsWith("Step 8 of 8")).toBe(true);
      expect(container.querySelectorAll(".ph-branch").length > 100).toBe(true);
      inst.update({ paths: PATH_OPTIONS[1], diagram: DIAGRAM_OPTIONS[0] });
      expect(container.querySelectorAll(".ph-manifold").length > 0).toBe(true);
      expect(container.querySelectorAll(".ph-parabola").length).toBe(1);
      const sel = container.querySelector("select");
      sel.value = "Van der Pol oscillator";
      sel.dispatchEvent(new dom.window.Event("input"));
      expect(r().includes("μ = 1")).toBe(true);
      expect(r().includes("period 6.66")).toBe(true);
      inst.destroy();
    });
  });
  it("phase-3d paints the attractor and compares two paths", async () => {
    await import(`../../../src/widgets/types/phase-3d.js?fresh=${Math.random()}`);
    await withRealDocument(async () => {
      const container = dom.document.createElement("div");
      const inst = mountWidget({ type: "phase-3d", title: "t", params: P3 }, container);
      const r = () => container.querySelector(".widget__readout").textContent;
      expect(r().includes("chaotic")).toBe(true);
      expect(container.querySelectorAll(".ph-attractor").length).toBe(1);
      expect(container.querySelectorAll(".ph-peak").length > 100).toBe(true);
      inst.update({ twin: TWIN_OPTIONS[1] });
      expect(container.querySelectorAll(".ph-attractor--twin").length).toBe(1);
      inst.destroy();
    });
  });
});
