// tests/src/widgets/fractals-stats-mechanics-sims.test.js
//
// The simulators behind fractals, statistics and classical mechanics give the
// known answers their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as m from "../../../src/widgets/sims/fractals-stats-mechanics.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const label = (s, i, st) => SIMS[s]({}, st)[i].label;

describe("fractal simulators", () => {
  it("curves have the right number of segments and fit the unit square", () => {
    expect(m.lCurve("Koch", 3).length - 1).toBe(64); expect(m.lCurve("Sierpinski", 4).length - 1).toBe(81);
    expect(m.lCurve("Hilbert", 3).length).toBe(64); expect(m.lCurve("dragon", 6).length - 1).toBe(1024);
    for (const n of ["Koch", "Sierpinski", "dragon", "Hilbert"]) for (const [x, y] of m.lCurve(n, 5)) expect(x >= 0 && x <= 1 + 1e-9 && y >= 0 && y <= 1 + 1e-9).toBe(true);
  });
  it("Hilbert's curve visits every cell of the grid once", () => {
    const c = new Set(m.lCurve("Hilbert", 4).map(([x, y]) => `${Math.round(x * 15)},${Math.round(y * 15)}`)); expect(c.size).toBe(256);
  });
  it("box counting comes near the exact dimensions", () => {
    const D = (n) => { const N = m.boxCounts(n), k = [3, 4, 5, 6, 7]; return m.slope(k, k.map((q) => Math.log2(N[q - 1])))[0]; };
    near(D("Koch"), 1.262, 0.06); near(D("Sierpinski"), 1.585, 0.06); near(D("circle"), 1, 0.05); near(D("filled square"), 2, 1e-9);
  });
  it("quadratic map: known periods and escapes", () => {
    expect(m.period(-0.12, 0.74)).toBe(3); expect(m.period(-1, 0)).toBe(2); expect(m.period(0.1, 0)).toBe(1); expect(m.period(1, 0)).toBe(0); expect(m.orbit(1, 0, 50).escaped > 0).toBe(true);
  });
  it("midpoint ridge: rougher for small H", () => {
    const rough = (H) => { const h = m.ridge(H, 9, 4); return h.slice(1).reduce((a, v, i) => a + Math.abs(v - h[i]), 0); }; expect(rough(0.2) > 5 * rough(0.9)).toBe(true); expect(m.ridge(0.5, 5, 1).length).toBe(33);
  });
});

describe("statistics simulators", () => {
  it("normal and t quantiles", () => {
    near(m.normQ(0.975), 1.959964, 1e-5); near(m.normCdf(3.5), 0.99976737, 1e-7);
    for (const [n, t] of [[2, 12.706], [3, 4.303], [5, 2.776], [10, 2.262], [20, 2.093], [30, 2.045]]) near(m.tStar(0.95, n - 1), t, 2e-3);
  });
  it("95% intervals cover about 95% of the time", () => { let c = 0; for (let s = 1; s <= 50; s++) c += m.intervals(5, 0.95, s).filter(([a, b]) => a <= 0 && b >= 0).length; near(c / 2000, 0.95, 0.015); });
  it("false alarms: 64% in twenty tests, under 5% with Bonferroni", () => { expect(label("false-alarms", 0, { alpha: 5 }).includes("20 tests: 64%")).toBe(true); expect(label("false-alarms", 0, { alpha: 5, correct: "Bonferroni" }).includes("20 tests: 5%")).toBe(true); });
  it("power: the table on the page", () => {
    for (const [d, g, n] of [[0.2, 80, 393], [0.5, 80, 63], [0.8, 80, 25], [1, 80, 16], [0.5, 90, 85], [1, 90, 22]]) expect(label("power-curve", 0, { d, target: g }).includes(`needs ${n} `)).toBe(true);
    near(m.power(0.2, 25, 0.05), 0.109, 0.002);
  });
  it("selection makes unrelated traits negatively related", () => { const P = m.pairs(0, 3, 4000); near(m.correl(P), 0, 0.05); expect(m.correl(P.filter(([x, y]) => x + y > 1)) < -0.5).toBe(true); near(m.correl(m.pairs(0.6, 3, 4000)), 0.6, 0.03); });
  it("beta update: mean 9/14", () => { expect(SIMS["beta-update"]({}, {})[1].label.includes("mean 0.64")).toBe(true); });
});

describe("mechanics simulators", () => {
  it("flight without air has range v² sin 2θ / g, and air shortens it", () => { near(m.flight(40, 45, Infinity).range, 1600 / 9.8, 0.05); expect(m.flight(40, 45, 40).range < 0.75 * m.flight(40, 45, Infinity).range).toBe(true); });
  it("with air the best angle is below 45°", () => { expect(m.flight(40, 40, 40).range > m.flight(40, 45, 40).range).toBe(true); });
  it("pendulum periods quoted on the page", () => { for (const [a, T] of [[10, 1.0019], [45, 1.04], [90, 1.1803], [170, 2.4394]]) near(m.pendulumPeriod(a), T, 1e-3); });
  it("inverse-square orbits close and others do not", () => {
    const v = 0.8, a = 1 / (2 - v * v), o = m.forceOrbit(2, v, a ** 1.5).last; near(Math.hypot(o[0] - 1, o[1]), 0, 0.02);
    const angle = (n) => { const q = m.forceOrbit(n, v, 6); let best = 0, at = 0; q.xs.forEach((x, i) => { const r = Math.hypot(x, q.ys[i]); if (i > q.xs.length / 2 && r > best) { best = r; at = Math.atan2(q.ys[i], x); } }); return Math.abs(at); };
    expect(angle(2) < 0.06).toBe(true); expect(angle(2.2) > 0.2).toBe(true);
  });
  it("only the middle axis tumbles", () => { const low = (k) => Math.min(...m.tumble(k, 0.02, 2).map((w) => w[k])); expect(low(1) < -0.9).toBe(true); expect(low(0) > 0.9 && low(2) > 0.9).toBe(true); });
  it("tumbling conserves energy", () => { const E = (w) => w[0] ** 2 + 2 * w[1] ** 2 + 3 * w[2] ** 2, W = m.tumble(1, 0.02, 2); near(E(W.at(-1)), E(W[0]), 1e-6); });
  it("effective potential: turning points", () => { expect(label("effective-potential", 2, { l: 1, e: -0.3 }).includes("between r = 0.61 and 2.72")).toBe(true); });
  it("shape plots keep equal scales", () => { const P = SIMS["kepler-orbit"]({}, {}).flatMap((s) => s.points), w = (k) => Math.max(...P.map((p) => p[k])) - Math.min(...P.map((p) => p[k])); near(w("x") / w("y"), 1.86, 1e-6); });
  it("dots carry pen lifts", () => { const s = SIMS["collider-stars"]({}, {})[0]; expect(s.dots).toBe(true); expect(s.points[0].move).toBe(true); expect(s.points[1].move === true).toBe(false); });
});
