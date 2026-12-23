// tests/src/widgets/discrete-math-sims.test.js
//
// The simulators behind number theory, topology, graph theory and
// optimisation give the known answers their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as d from "../../../src/widgets/sims/discrete-math.js";

const ys = (s) => s.points.map((p) => p.y);
const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };

describe("discrete maths simulators", () => {
  it("gauss sum: length √p, real for p ≡ 1 and imaginary for p ≡ 3 mod 4", () => {
    for (const p of [3, 7, 11, 23]) { const e = SIMS["gauss-sum"]({}, { n: p, a: 1 })[0].points.at(-1); near(e.x, 0, 1e-9); near(e.y, Math.sqrt(p), 1e-9); }
    for (const p of [5, 13, 29]) { const e = SIMS["gauss-sum"]({}, { n: p, a: 1 })[0].points.at(-1); near(e.x, Math.sqrt(p), 1e-9); near(e.y, 0, 1e-9); }
  });
  it("continued fractions: 355/113 and true errors", () => {
    const c = d.convergents("π", 5); expect(`${c[3].p}/${c[3].q}`).toBe("355/113");
    for (const v of c) near(v.err / Math.abs(Math.PI - v.p / v.q), 1, 1e-3);
    for (const v of d.convergents("√2", 8)) near(v.err / Math.abs(Math.SQRT2 - v.p / v.q), 1, 1e-3);
  });
  it("primes: 168 up to 1000 and Li(1000) = 176.56", () => { expect(d.primesUpTo(1000).length).toBe(168); near(d.Li(1000), 176.5645, 1e-3); });
  it("zeta: the explicit formula approaches ψ away from the jumps", () => {
    near(d.ZETA_ZEROS[0], 14.134725142, 1e-8); near(d.psi(10), Math.log(2520), 1e-12);
    let e0 = 0, e = 0; for (let k = 6; k < 40; k++) { e0 += Math.abs(d.psiFromZeros(k + 0.5, 0) - d.psi(k + 0.5)); e += Math.abs(d.psiFromZeros(k + 0.5, 60) - d.psi(k + 0.5)); }
    expect(e < 0.3 * e0).toBe(true); near(e / 34, 0, 0.35);
  });
  it("winding: a small wobble does not change the count round the origin", () => {
    for (const w of [-3, -1, 1, 2, 4]) expect(Number(SIMS["winding-number"]({}, { wraps: w, loop: 0.6, cx: 0 })[1].label.split("number ")[1])).toBe(w);
    expect(Number(SIMS["winding-number"]({}, { wraps: 2, loop: 0.6, cx: 2.4 })[1].label.split("number ")[1])).toBe(0);
  });
  it("torus knots: loops close, stay apart, and links have gcd many", () => {
    expect(SIMS["torus-knot"]({}, { p: 4, q: 6 }).length).toBe(2);
    for (const o of [{ p: 2, q: 3 }, { p: 4, q: 6 }]) for (const s of SIMS["torus-knot"]({}, o)) { near(s.points[0].x, s.points.at(-1).x, 1e-9); near(s.points[0].y, s.points.at(-1).y, 1e-9); }
    expect(SIMS["torus-knot"]({}, { p: 3, q: 4 })[0].label.includes("8 crossings")).toBe(true);
  });
  it("laplacian of a path: eigenvalues 2 − 2cos(πk/n)", () => {
    const L = [[1, -1, 0, 0], [-1, 2, -1, 0], [0, -1, 2, -1], [0, 0, -1, 1]]; d.eigenSymmetric(L).forEach((e, k) => near(e.value, 2 - 2 * Math.cos((Math.PI * k) / 4), 1e-9));
    const v = ys(SIMS["laplacian-modes"]({}, { n: 20, mode: 2, weak: 0.02 })[0]); expect(v.slice(0, 10).every((x) => x > 0.15) && v.slice(10).every((x) => x < -0.15)).toBe(true);
  });
  it("giant component: 58% at c = 1.5 and 94% at c = 3, matched by simulation", () => {
    near(d.giantShare(1.5), 0.5828, 1e-3); near(d.giantShare(3), 0.9405, 1e-3);
    const s = SIMS["giant-component"]({}, { n: 2000, seed: 3 })[0], at = (x) => s.points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).y; near(at(3), 0.94, 0.03); near(at(0.5), 0, 0.02);
  });
  it("descent: diverges just above 2/κ and momentum helps", () => {
    expect(SIMS["descent-path"]({}, { rate: 0.21, cond: 10, steps: 150 })[0].label.includes("left")).toBe(true);
    const f = (o) => Number(/f = ([^ ]+)/.exec(SIMS["descent-path"]({}, o)[0].label)[1]);
    expect(f({ rate: 0.06, cond: 30, steps: 60, momentum: 0.7 }) < 0.1 * f({ rate: 0.06, cond: 30, steps: 60, momentum: 0 })).toBe(true);
  });
  it("linear programme: best corner (20, 10) worth 1100", () => {
    const { best } = d.lpSolve(40, 50, 30, 50); near(best[0], 20, 1e-9); near(best[1], 10, 1e-9);
    near((1100 - (() => { const b = d.lpSolve(39, 50, 30, 50).best; return 30 * b[0] + 50 * b[1]; })()), 70 / 3, 1e-9);
    for (let i = 0; i < 200; i++) { const h = 10 + ((i * 37) % 70), w = 10 + ((i * 53) % 90), a = 5 + ((i * 7) % 95), b = 5 + ((i * 11) % 95), s = d.lpSolve(h, w, a, b), z = a * s.best[0] + b * s.best[1]; for (const [x, y] of s.corners) expect(x + 2 * y <= h + 1e-9 && 2 * x + y <= w + 1e-9 && a * x + b * y <= z + 1e-9).toBe(true); }
  });
  it("sgd: the noise floor falls with batch size and with decay", () => {
    const floor = (b, dec) => { let s = 0; for (let k = 1; k <= 10; k++) s += d.sgdRun(0.3, b, dec, k).slice(-50).reduce((a, v) => a + v, 0); return s; };
    expect(floor(16, "constant") < 0.4 * floor(4, "constant")).toBe(true); expect(floor(4, "cosine") < 0.5 * floor(4, "constant")).toBe(true);
  });
  it("bellman: without slipping the value is γ to the distance", () => { const V = d.bellman(100, 0.9, 0); near(V[10], 0.9 ** 10, 1e-12); near(d.bellman(3, 0.9, 0)[16], 0, 0); });
  it("annealing: warm starts find the deepest valley more often than cold ones", () => {
    const wins = (T) => { let w = 0; for (let s = 1; s <= 30; s++) if (Math.abs(d.annealRun(T, 0.5, s).at(-1) - d.BUMPY_BEST) < 0.5) w++; return w; };
    const cold = wins(0), warm = wins(2); if (!(warm >= cold + 10)) throw new Error(`cold ${cold} warm ${warm}`);
  });
});
