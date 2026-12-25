// Tests for the simulators of machine learning and Linux servers: known results, not just "it runs".
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/learning-servers.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const label = (name, state) => SIMS[name]({}, state).map((s) => s.label).join(" ; ");

describe("machine learning simulators", () => {
  it("a polynomial of degree n - 1 goes through n points", () => { const X = [-0.9, -0.3, 0.2, 0.8], Y = [1, -1, 0.5, 2], f = m.polyFit(X, Y, 3, 0); X.forEach((x, i) => near(f(x), Y[i], 1e-5)); });
  it("elimination solves", () => { const w = m.solve([[0, 2, 1], [1, 1, 0], [3, 0, 1]], [7, 3, 6]); near(2 * w[1] + w[2], 7, 1e-9); near(w[0] + w[1], 3, 1e-9); near(3 * w[0] + w[2], 6, 1e-9); });
  it("best of k coin tossers: against simulation", () => { const r = rng(3), B = []; for (let t = 0; t < 400; t++) { let b = 0; for (let k = 0; k < 50; k++) { let h = 0; for (let i = 0; i < 100; i++) h += r() < 0.5 ? 1 : 0; b = Math.max(b, h); } B.push(b); } B.sort((a, c) => a - c); near(m.luckyRate(100, 50), B[200], 1.01); near(m.luckyRate(100, 1), 50, 0.5); });
  it("no penalty: the true weights. Lasso makes zeros, ridge does not", () => { m.shrunk("ridge", 0.6, 0).forEach((v, i) => near(v, [2, 1, 0, -1][i], 1e-9)); m.shrunk("lasso", 0.6, 0).forEach((v, i) => near(v, [2, 1, 0, -1][i], 1e-6)); expect(m.shrunk("lasso", 0, 1.5).filter((v) => v === 0).length).toBe(3); yes(m.shrunk("ridge", 0, 1.5)[0] > 0 && m.shrunk("ridge", 0, 1.5)[1] > 0); });
  it("crowds: three with 35% error give 28.2%, copies give nothing", () => { near(m.crowdError(0.35, 0, 3), 3 * 0.35 ** 2 * 0.65 + 0.35 ** 3, 1e-9); near(m.crowdError(0.35, 1, 101), 0.35, 1e-9); });
  it("a tree with one question finds the step", () => { const X = [0, 1, 2, 3, 4, 5], t = m.smallTree(X, [1, 1, 1, 5, 5, 5], 1); expect(t(2.4)).toBe(1); expect(t(2.6)).toBe(5); });
  it("ramps go through the knots", () => { const f = (x) => x ** 3, { base, R } = m.ramps(f, 7), g = (x) => base + R.reduce((s, [a, w]) => s + w * Math.max(0, x - a), 0); for (let i = 0; i <= 7; i++) near(g(-1 + (2 * i) / 7), f(-1 + (2 * i) / 7), 1e-12); });
  it("folding d times: 2^(d-1) teeth", () => { let c = 0; for (let i = 1; i < 16; i += 2) c += Math.abs(m.folded(i / 16, 4) - 1) < 1e-9 ? 1 : 0; expect(c).toBe(8); expect(m.folded(0.25, 1)).toBe(0.5); });
  it("descent is stable up to twice the inverse of the steepest curvature", () => { const e = (s) => Math.hypot(...m.descend(s / 10, 10, 0, 300).at(-1)); yes(e(1.9) < 1e-3); yes(e(2.1) > 100); });
  it("field of view: 3 windows of 3 see 7, halving doubles the growth", () => { expect(m.fieldOf(3, 0, 3)).toBe(7); expect(m.fieldOf(3, 1, 3)).toBe(1 + 2 + 4 + 8); });
  it("noise turns into the two heaps", () => { const r = rng(5); let n = 0, right = 0; for (let i = 0; i < 200; i++) { const z = 2 * r() - 1, e = m.heapFlow(z, 60).at(-1); if (Math.abs(Math.abs(e) - 2) < 0.9) n++; if (e > 0 === z > 0) right++; } yes(n > 195); expect(right).toBe(200); });
  it("attention shares add up, the mask hides what comes later", () => { const P = m.shares(60, 3, 8, 5, false); near(P.reduce((a, b) => a + b), 1, 1e-12); expect(P.slice(5).every((p) => p === 0)).toBe(true); m.shares(0, 0, 4, 1, true).forEach((p) => near(p, 0.25, 1e-12)); });
  it("memory for keys and values", () => expect(m.kvBytes(80, 8, 128, 1e5, 2)).toBe(2 * 80 * 8 * 128 * 1e5 * 2));
  it("sampler: low temperature takes the first, top-k cuts", () => { yes(m.sampler(0.1, 15, 1)[0] > 0.99); expect(m.sampler(1, 3, 1).filter((p) => p > 0).length).toBe(3); expect(m.sampler(3, 15, 0.1).filter((p) => p > 0).length >= 1).toBe(true); });
  it("scaling law: about 20 tokens for a weight for the computing of Chinchilla", () => { const C = 5.76e23; let b = [9e9, 0]; for (let l = 8; l < 13; l += 0.01) { const v = m.chinchilla(10 ** l, C / (6 * 10 ** l)); if (v < b[0]) b = [v, 10 ** l]; } near(C / (6 * b[1] ** 2), 18.4, 1.5); });
  it("area under the curve: 0.5 for nothing, 0.86 for 1.5", () => { near(m.rocArea(0), 0.5, 1e-6); near(m.rocArea(1.5), 0.8556, 1e-3); });
  it("bandits: clever rules lose less than guessing, greedy can stick", () => { const L = (h) => { let s = 0; for (let i = 0; i < 12; i++) s += m.banditRun(h, 0.15, 10, 2000, rng(i + 1)).at(-1) / 12; return s; }; const T = L("Thompson"); yes(T < L("try 10%") && T < L("greedy") && L("upper bound") < 270); });
  it("values run back one place a try", () => { const V = m.corridor(10, 3, 0.5, 0.9); yes(V[7] > 0 && V[6] === 0); m.corridor(6, 500, 0.5, 0.9).forEach((v, i) => near(v, 100 * 0.9 ** (5 - i), 0.01)); });
});

describe("server simulators", () => {
  it("10 W for a year at 14 cents: 12.27 dollars", () => near(m.powerCost(10, 14, 1), 12.27, 0.01));
  it("rights", () => { yes(label("mode-bits", { u: 7, g: 5, o: 0 }).includes("rwxr-x--- (750)")); yes(label("mode-bits", { u: 7, g: 7, o: 7 }).includes("everybody may change it")); });
  it("the slowest stage decides, copies help until the next one", () => { yes(label("pipe-flow", {}).includes("150 MB/s")); yes(label("pipe-flow", { n: 16 }).includes("900 MB/s")); });
  it("systemd gives up after five starts in ten seconds", () => { const R = m.restarts(0.2, 0.1, 5, 10, 60); expect(R.up.length).toBe(5); near(R.stop, 1.5, 1e-9); expect(m.restarts(1, 5, 5, 10, 60).stop).toBe(null); });
  it("losing a mirror: against dice", () => { const n = 2, rate = 0.3, days = 30, l = -Math.log(1 - rate) / 365.25, r = rng(7); let bad = 0; const N = 6000; for (let k = 0; k < N; k++) { const down = [0, 0]; let lost = false; for (let d = 0; d < 5 * 365 && !lost; d++) for (let i = 0; i < n; i++) if (down[i] > 0) down[i]--; else if (r() < l) { down[i] = days; if (down[1 - i] > 0) lost = true; } bad += lost ? 1 : 0; } near(m.arrayLoss(2, 1, rate, days, 1, 5), bad / N, 0.02); near(m.arrayLoss(1, 0, 0.1, 3, 1, 1), 0.1, 1e-9); });
  it("kept states: today counts once", () => { expect(m.keptAges(7, 0, 0, 0)).toEqual([0, 1, 2, 3, 4, 5, 6]); expect(m.keptAges(1, 1, 1, 1)).toEqual([0]); expect(m.keptAges(7, 5, 0, 0).at(-1)).toBe(28); });
  it("answers: median and total", () => { near(m.answered(60, 60, 0.5, 0, 3000), 0.5, 1e-4); near(m.answered(1000, 60, 0.3, 0.03, 3000), 0.97, 1e-3); });
  it("subscription of 20, machine 480, running costs 8: 40 months", () => yes(label("host-or-rent", { s: 20, b: 480, e: 8, h: 0, v: 0 }).includes("40 months")));
  it("a word from the list is found within hours, a key never", () => { yes(label("ssh-guess", {}).includes("12 h")); yes(label("ssh-guess", { kind: "key", r: 8 }).includes("older") || label("ssh-guess", { kind: "key", r: 8 }).includes("universe")); });
});
