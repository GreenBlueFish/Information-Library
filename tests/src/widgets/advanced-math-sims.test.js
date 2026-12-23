// tests/src/widgets/advanced-math-sims.test.js
//
// The simulators behind vector calculus, differential equations, real analysis
// and abstract algebra give the known answers their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as a from "../../../src/widgets/sims/advanced-math.js";

const ys = (s) => s.points.map((p) => p.y);
const at = (s, x) => s.points.reduce((p, q) => (Math.abs(q.x - x) < Math.abs(p.x - x) ? q : p)).y;
const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };

describe("advanced maths simulators", () => {
  it("directional slope: greatest slope is the gradient's length", () => {
    near(Math.max(...ys(SIMS["directional-slope"]({}, { fx: 3, fy: 4 })[0])), 5, 0.002);
  });
  it("lagrange: the touching line meets the circle in one point", () => {
    const [circle, , touch] = SIMS["lagrange-contour"]({}, { r: 2 });
    const best = Math.max(...circle.points.map((p) => p.x + 2 * p.y)); near(best, 2 * Math.sqrt(5), 0.01);
    near(touch.points[0].x + 2 * touch.points[0].y, 2 * Math.sqrt(5), 1e-9);
  });
  it("grid map: a shear keeps the area of the outline", () => {
    const pts = SIMS["grid-map"]({}, { map: "shear", amount: 1, lines: 8 })[0].points;
    near(Math.max(...pts.map((p) => p.x)), 3, 1e-9); near(Math.max(...pts.map((p) => p.y)), 1.5, 1e-9);
  });
  it("harvest: settles at the stable level, and collapses above rK/4", () => {
    near(ys(SIMS["logistic-harvest"]({}, { r: 1, h: 16, p0: 30 })[0]).at(-1), 80, 0.01);
    expect(ys(SIMS["logistic-harvest"]({}, { r: 1, h: 16, p0: 15 })[0]).at(-1)).toBe(0);
    expect(ys(SIMS["logistic-harvest"]({}, { r: 1, h: 27, p0: 100 })[0]).at(-1)).toBe(0);
  });
  it("oscillator: response at resonance is Q", () => { near(at(SIMS["oscillator-response"]({}, { zeta: 0.1 })[0], 1), 5, 1e-6); });
  it("bessel: known values and the first zero", () => {
    near(a.besselJ(0, 0), 1, 1e-12); near(a.besselJ(0, 2.404825557695773), 0, 1e-12); near(a.besselJ(1, 1), 0.44005058574493355, 1e-12); near(a.besselJ(2, 30), 0.07845124607326538, 1e-10);
  });
  it("steppers: Euler grows, leapfrog stays bounded, RK4 is accurate", () => {
    const [e, r, l] = SIMS["ode-steppers"]({}, { h: 0.5, tmax: 30 });
    expect(e.points.at(-1).x < 15).toBe(true); near(at(r, 10), Math.cos(10), 0.03); expect(Math.max(...ys(l).map(Math.abs)) < 1.05).toBe(true);
  });
  it("heat: insulated ends keep the heat; the slowest mode decays at pi squared; r > 1/2 blows up", () => {
    const u = ys(SIMS["heat-rod"]({}, { time: 0.2, ends: "insulated", r: 0.4 })[0]);
    const total = (v) => v.reduce((s, x, i) => s + x * (i === 0 || i === v.length - 1 ? 0.5 : 1), 0);
    near(total(u), total(ys(SIMS["heat-rod"]({}, { time: 0 })[1])), 1e-9);
    const m = (t) => at(SIMS["heat-rod"]({}, { time: t, r: 0.4 })[0], 0.5); near(Math.log(m(0.15) / m(0.2)) / 0.05, Math.PI ** 2, 0.1);
    expect(SIMS["heat-rod"]({}, { time: 0.1, r: 0.56 })[0].label.includes("blew up")).toBe(true);
  });
  it("string: period of two crossings with like ends, inverted with unlike ends", () => {
    for (const x of [0.1, 0.35, 0.8]) {
      near(a.stringShape(x, 2, -1, -1, 0.12), a.stringShape(x, 0, -1, -1, 0.12), 1e-12);
      near(a.stringShape(x, 2, -1, 1, 0.12), -a.stringShape(x, 0, -1, 1, 0.12), 1e-12);
    }
    near(a.stringShape(0, 0.35, -1, -1, 0.12), 0, 1e-12); near(a.stringShape(0, 0.35, 1, 1, 0.12), 1, 1e-6);
  });
  it("burgers: matches the characteristics before the shock, conserves the total and forms a shock at x = 1", () => {
    const { xs, u } = a.burgers(0.15, 0.0005); const s = 0.3, x = s + 0.15 * Math.sin(Math.PI * s);
    near(u[xs.findIndex((v) => Math.abs(v - x) <= 0.0051)], Math.sin(Math.PI * s), 0.03);
    const b = a.burgers(1, 0.004); near(b.u.reduce((p, q) => p + q, 0), 0, 1e-9);
    expect(b.u[95] > 0.5 && b.u[104] < -0.5).toBe(true);
  });
  it("series: ln 2 and a geometric sum", () => {
    near(ys(SIMS["series-partial-sums"]({}, { series: "alternating p-series", p: 1, n: 400 })[0]).at(-1), Math.LN2, 0.002);
    near(ys(SIMS["series-partial-sums"]({}, { series: "geometric", p: 0.5, n: 100 })[0]).at(-1), 2, 1e-12);
  });
  it("darboux: for x squared the gap is 1/n and the sums trap 1/3", () => {
    const d = a.darboux("x²", 10); near(d.U - d.L, 0.1, 1e-12); expect(d.L < 1 / 3 && d.U > 1 / 3).toBe(true); near(d.U, (11 * 21) / 600, 1e-12);
  });
  it("uniform limits: stated greatest distances match sampling", () => {
    for (const [k, s] of Object.entries(a.SEQS)) for (const n of [2, 7, 40]) {
      let m = 0; for (let i = 0; i < 200000; i++) { const x = i / 200000; m = Math.max(m, Math.abs(s.f(x, n) - s.lim(x))); }
      if (!(Math.abs(m - s.sup(n)) < 2e-3)) throw new Error(`${k} ${n} ${m}`);
    }
  });
  it("cobweb: cosine goes to 0.7391 and Newton's map to root 2", () => {
    const end = (o) => Number(SIMS.cobweb({}, o)[0].label.split(": ")[1]);
    near(end({ map: "cos x", steps: 60 }), 0.7391, 1e-4); near(end({ map: "x⁄2 + 1⁄x", steps: 10 }), Math.SQRT2, 1e-4); near(end({ map: "a·x·(1−x)", a: 2.8, steps: 60 }), 1 - 1 / 2.8, 1e-3);
  });
  it("clock star: the order is n over the greatest common divisor", () => {
    const g = (p, q) => (q ? g(q, p % q) : p);
    for (const n of [5, 12, 30]) for (let k = 1; k < n; k++) expect(SIMS["clock-star"]({}, { n, k })[0].points.length - 1).toBe(n / g(n, k));
  });
});
