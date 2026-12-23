// tests/src/widgets/modern-physics-sims.test.js
//
// The simulators behind thermodynamics, relativity, particle and nuclear
// physics give known values, and those their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as m from "../../../src/widgets/sims/modern-physics.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const label = (s, i, st = {}) => SIMS[s]({}, st)[i].label;
const has = (s, i, st, text) => { const l = label(s, i, st); if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };

describe("thermodynamics simulators", () => {
  it("counts of energy sharing", () => { near(Math.exp(m.lnWays(3, 4)), 15, 1e-9); has("shared-energy", 0, { na: 60, nb: 40, q: 100 }, "share 0.6"); });
  it("ideal cycles", () => { near(m.cycle("Otto", 10, 2200).eff, 0.602, 1e-3); near(m.cycle("Diesel", 20, 2200).eff, 1 - 20 ** -0.4 * ((2200 / 300 / 20 ** 0.4) ** 1.4 - 1) / (1.4 * (2200 / 300 / 20 ** 0.4 - 1)), 1e-12); near(m.cycle("Brayton", 16, 1600).eff, 1 - 16 ** (-0.4 / 1.4), 1e-12); expect(m.cycle("Otto", 24, 1000).ok).toBe(false); });
  it("the area of the Otto cycle is efficiency times heat", () => { const c = m.cycle("Otto", 10, 2200); let A = 0; c.V.forEach((v, i) => { const j = (i + 1) % c.V.length; A += ((c.P[i] + c.P[j]) / 2) * (c.V[j] - v); }); const heat = 2.5 * (10 / 300) * (2200 - c.T2); near(A / heat, c.eff, 2e-3); });
  it("nitrogen speeds at 300 K", () => { const s = m.speeds("nitrogen", 300); near(s.likely, 422, 1); near(s.mean, 476, 1); near(s.rms, 517, 1); });
  it("Debye: T³ law and the classical limit", () => { near(m.debyeC(0.02) / 0.02 ** 3, (4 * Math.PI ** 4) / 5, 0.1); near(m.debyeC(20), 1, 1e-3); near(m.einsteinC(20), 1, 1e-3); });
  it("van der Waals: critical point and equal areas", () => { near(m.vdwP(1, 1), 1, 1e-12); const c = m.coexistence(0.9); near(c.p, 0.6470, 1e-3); near(c.l, 0.6034, 1e-3); near(c.g, 2.3488, 2e-3); const lo = m.coexistence(0.8); near(lo.p, 0.3834, 1e-3); });
  it("Ising: Onsager's curve and the simulation agree away from the transition", () => { near(m.onsagerM(2), 0.9113, 1e-4); expect(m.onsagerM(2.27)).toBe(0); near(m.isingRun(32, 2, 600, 3), 0.911, 0.01); expect(m.isingRun(32, 3.5, 600, 3) < 0.12).toBe(true); });
});

describe("relativity simulators", () => {
  it("trips at one g", () => { near(m.trip(26000, 1).ship, 19.8, 0.1); near(m.trip(26000, 1).home, 26002, 1); });
  it("circles round a black hole", () => { has("gr-potential", 0, { l: 4 }, "stable circle at r = 12.0, top of the hill at 4.0"); has("gr-potential", 0, { l: 3.4 }, "falls in"); });
  it("light: weak bending, and capture inside √27", () => { near(m.lightPath(1000).bend, 4e-3, 3e-5); expect(m.lightPath(5.19).caught).toBe(true); expect(m.lightPath(5.2).caught).toBe(false); expect(m.lightPath(5.2).bend > Math.PI).toBe(true); });
  it("chirp of the first signal", () => { near(m.chirpMass(36, 29), 28.1, 0.05); near(m.chirpMass(1.4, 1.4), 1.219, 1e-3); const g = m.chirp(36, 29, 1300); near(g.fEnd, 67.6, 0.3); expect(g.peak > 0.7e-21 && g.peak < 2e-21).toBe(true); });
});

describe("particle simulators", () => {
  it("couplings meet with supersymmetry and miss without", () => { const gap = (e, s) => { const v = m.inverseCouplings(e, s); return Math.max(...v) - Math.min(...v); }; expect(gap(16.3, 3) < 1).toBe(true); let best = 99; for (let e = 12; e < 18; e += 0.05) best = Math.min(best, gap(e, 99)); expect(best > 3).toBe(true); });
  it("a further neutrino lowers the Z peak", () => { near(m.zPeak(91.1876, 3), 1, 1e-9); near(m.zPeak(91.1876, 4), 0.878, 2e-3); });
  it("oscillation: chances add to one, first dip near 298 km", () => { for (const L of [0, 100, 295, 3000]) for (const a of [0, 1, 2]) near([0, 1, 2].reduce((s, b) => s + m.oscillate(a, b, L, 0.6), 0), 1, 1e-12); near(m.oscillate(1, 1, 0, 1), 1, 1e-12); let k = 0, lo = 1; for (let L = 100; L < 500; L++) { const p = m.oscillate(1, 1, L, 0.6); if (p < lo) { lo = p; k = L; } } near(k, 300, 6); });
  it("Higgs field rests at 174 GeV", () => { has("higgs-potential", 0, { mu: -1, lam: 0.13 }, "v = 245"); has("higgs-potential", 0, { mu: 1 }, "no masses"); });
  it("least energy loss in silicon is near 1.7", () => { let lo = 9; for (let e = -1; e < 2; e += 0.01) lo = Math.min(lo, m.bethe(10 ** e, 0.105658)); near(lo, 1.67, 0.05); });
});

describe("nuclear simulators", () => {
  it("liquid drop near the measured values", () => { for (const [A, b] of m.MEASURED) if (A >= 20) near(m.drop(A).b, b, 0.25); near(m.drop(235).Z, 92, 1.5); });
  it("decay chain: matches a direct integration", () => { let a = 1, b = 0; const la = Math.LN2 / 66, lb = Math.LN2 / 6, h = 0.001; for (let t = 0; t < 24; t += h) { b += h * (la * a - lb * b); a -= h * la * a; } const y = m.chainActivity(66, 6, 24); near(y[0], a, 1e-3); near(y[1], (lb * b) / la, 2e-3); });
  it("reactor: prompt jump, slow growth, feedback settles", () => { const y = m.kinetics(0.1, false); near(y[25], 1.115, 0.01); const T = 50 / Math.log(y[5000] / y[2500]); near(T, 0.9 / 0.008, 2); near(m.kinetics(0.1, true, 1000, 50000).at(-1), 1.2, 1e-3); expect(m.kinetics(-0.5, false).at(-1) < 0.1).toBe(true); });
  it("xenon peaks after shutdown", () => { const y = m.xenonAfter(3, 0, 72), i = y.indexOf(Math.max(...y)); near((i * 72) / 600, 7.7, 1.5); expect(y[i] > 1.3).toBe(true); near(m.xenonAfter(3, 100, 72).at(-1), 1, 1e-6); });
  it("fusion reactivities match Bosch and Hale's table", () => { near(m.fusionRate("DT", 10) / 1.136e-22, 1, 5e-3); near(m.fusionRate("DT", 20) / 4.33e-22, 1, 5e-3); near(m.fusionRate("DT", 1) / 6.857e-27, 1, 5e-3); near(m.fusionRate("DHe3", 10) / 2.126e-25, 1, 0.01); near(m.fusionRate("DD", 10) / 1.193e-24, 1, 0.03); });
  it("decay heat: the page's table", () => { near(m.wayWigner(1, 500 * 86400), 0.06, 1e-3); near(m.wayWigner(3600, 500 * 86400), 0.0102, 3e-4); near(m.wayWigner(86400, 500 * 86400), 0.0046, 3e-4); });
});
