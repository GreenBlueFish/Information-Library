// tests/src/widgets/matter-light-flow-sound-sims.test.js
//
// The simulators behind solid state, optics, fluids and acoustics give known
// values, and those their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as m from "../../../src/widgets/sims/matter-light-flow-sound.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st)[i].label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };

describe("solid state simulators", () => {
  it("powder lines: copper and silicon", () => { const c = m.braggLines("face-centred", 0.3615, 0.15406); expect(c.slice(0, 4).map((l) => l[0]).join()).toBe("111,200,220,311"); near(c[0][1], 43.3, 0.1); const s = m.braggLines("diamond", 0.5431, 0.15406); near(s[0][1], 28.44, 0.05); expect(s.slice(0, 5).map((l) => l[0]).join()).toBe("111,220,311,400,331"); expect(m.braggLines("body-centred", 0.2866, 0.15406)[0][0]).toBe("110"); });
  it("alternating chain: sound, gap edges", () => { const [a, b] = m.chainBands(1, 2); near(a, 1, 1e-9); near(b, Math.SQRT2, 1e-9); near(m.chainBands(0, 2)[1], Math.sqrt(3), 1e-9); near(m.chainBands(1, 1)[0], m.chainBands(1, 1)[1], 1e-6); });
  it("Kronig-Penney: free electrons at zero strength, gaps otherwise", () => { near(m.kronig(4, 0), 1, 1e-9); has("kronig-penney", 0, { p: 0 }, "gap above 0.00"); const B = m.kpBands(3); const top = Math.max(...B[0].map((q) => q[1])), next = Math.min(...B[1].map((q) => q[1])); near(top, 1, 0.01); expect(next > 1.8).toBe(true); });
  it("carriers: intrinsic values, and doping at room temperature", () => { near(m.carriers("silicon", 300, 1e16).ni / 1e10, 1.05, 0.1); near(m.carriers("germanium", 300, 1).ni / 2e13, 1, 0.2); near(m.carriers("gallium arsenide", 300, 1).ni / 2e6, 1, 0.2); near(m.carriers("silicon", 300, 1e16).n / 1e16, 1, 0.02); expect(m.carriers("silicon", 30, 1e16).n < 1e14).toBe(true); });
  it("solar cell near 23% and warm cells do worse", () => { const c = m.cellCurve(1, -12.5, 25); near(c.Voc, 0.657, 0.005); near(c.P, 23, 1); expect(m.cellCurve(1, -12.5, 60).P < c.P).toBe(true); });
  it("Stoner-Wohlfarth: flips where theory says", () => { const { H, M } = m.stonerSweep(45, 300); const i = M.findIndex((v, k) => k > 0 && M[k - 1] > 0 && v < 0 && M[k - 1] - v > 0.5); near(H[i], -0.5, 0.03); near(M[Math.round(299 / 2)], Math.SQRT1_2, 0.02); });
  it("BCS gap of niobium", () => has("bcs-gap", 0, {}, "2.81 meV"));
  it("chain levels: uniform chain exactly, and end states", () => { const E = m.chainLevels(Array(9).fill(1)); E.forEach((v, i) => near(v, -2 * Math.cos((Math.PI * (i + 1)) / 11), 1e-9)); const L = m.chainLevels(Array.from({ length: 39 }, (_, i) => (i % 2 ? 1 : 0.5))); near(L[20], 0, 1e-5); expect(L[21] > 0.45).toBe(true); });
});

describe("optics simulators", () => {
  it("Fresnel: glass, Brewster, total reflection", () => { near(m.fresnelR(1, 1.52, 0)[0], 0.0426, 1e-4); near(m.fresnelR(1, 1.52, Math.atan(1.52))[1], 0, 1e-12); expect(m.fresnelR(1.52, 1, 0.73)[0]).toBe(1); has("fresnel", 0, { n1: 2.42, n2: 1 }, "24.4°"); });
  it("thin lens", () => { has("lens-rays", 0, { f: 10, s: 20 }, "20.0 cm beyond the lens, real, 1.00× upside down"); has("lens-rays", 0, { f: 10, s: 5 }, "not real, 2.00× upright"); has("lens-rays", 0, { f: 10, s: 10 }, "infinity"); });
  it("slits and films", () => { near(m.slits(1, 5, 0.01), 1, 1e-3); near(m.slits(0.2, 5, 0.01), 0, 1e-9); near(m.filmR(1.38, 1.52, 550 / 4 / 1.38, 550), 0.0126, 1e-4); near(m.filmR(1.38, 1.52, 0, 550), 0.0426, 1e-4); near(m.filmR(1.33, 1, 1e-6, 550), 0, 1e-9); });
  it("Airy disc: dark ring and Rayleigh's dip", () => { near(m.J1(1.841184), 0.581865, 1e-5); near(m.airy(1.2197), 0, 1e-7); has("airy-pair", 0, { sep: 1.22 }, "dip of 27%"); has("airy-pair", 0, { sep: 0.8 }, "no dip"); });
  it("polarisers", () => { near(m.stackT(1, 0, 90), 0.125, 1e-12); near(m.stackT(0, 0, 90), 0, 1e-12); });
  it("laser threshold", () => { near(m.photons(2, 1e-6), 1e6, 10); near(m.photons(0.5, 1e-9), 1, 1e-3); });
  it("fibre spreading: 17 ps per nm and km", () => { const w = (0.4413 * 1.55 ** 2) / (0.299792458 * 25); near(m.spread(25, 500, 17) / (17 * w * 500), 1, 0.01); });
  it("doubling: beat length 26.6 µm, and flipping keeps growing", () => { has("phase-match", 0, {}, "26.6"); const dk = (4 * Math.PI * 0.01) / 1.064; near(m.doubling((2 * Math.PI) / dk, dk, false), 0, 1e-9); near(m.doubling((10 * Math.PI) / dk, dk, true), (20 / dk) ** 2, 1e-6); });
});

describe("fluid simulators", () => {
  it("friction factors", () => { near(m.friction(1000, 0), 0.064, 1e-9); near(m.friction(1e5, 0), 0.018, 2e-4); near(m.friction(1e6, 0.001), 0.0199, 2e-4); });
  it("sphere drag: Stokes, plateau, crisis", () => { near(m.sphereCd(0.01) / 2400, 1, 0.01); near(m.sphereCd(1e4), 0.4, 0.05); expect(m.sphereCd(5e5) < 0.2).toBe(true); });
  it("Blasius profile", () => { near(m.blasiusU(4.91), 0.99, 1e-3); near(m.blasiusU(9.9), 1, 1e-5); });
  it("spectrum falls as -5/3", () => near(Math.log10(m.spectrum(1000, 1e8) / m.spectrum(100, 1e8)), -5 / 3, 0.03));
  it("atmosphere and an airliner", () => { near(m.air(0).rho, 1.225, 1e-3); near(m.air(11).rho, 0.3639, 1e-3); const F = m.flight(65, 35.8, 122.6, 10); near(F.ld, 18.1, 0.3); });
  it("nozzle: textbook values", () => { near(m.areaRatio(2), 1.6875, 1e-9); near(m.machFor(4, true), 2.94, 0.005); near(m.machFor(4, false), 0.147, 0.001); });
  it("schemes: amount kept, blow-up, limiter without ripples", () => { const s = (a) => a.reduce((x, y) => x + y, 0); for (const k of ["upwind", "Lax-Wendroff", "limited"]) { const r = m.advect(k, 0.5, 100); near(s(r.u), s(r.f0), 1e-9); } expect(Math.max(...m.advect("limited", 0.5, 100).u) <= 1 + 1e-9).toBe(true); expect(Math.max(...m.advect("Lax-Wendroff", 0.5, 100).u) > 1.1).toBe(true); expect(Math.max(...m.advect("centred", 0.5, 100).u) > 10).toBe(true); const e = m.advect("upwind", 1, 100); near(Math.max(...e.u.map((v, i) => Math.abs(v - e.f0[i]))), 0, 1e-9); });
});

describe("acoustics simulators", () => {
  it("equal loudness: phon at 1 kHz, bass, A-weighting", () => { for (const p of [20, 60, 90]) near(m.contourISO(p)[17], p, 0.1); near(m.contourISO(40)[7], 64.4, 0.2); near(m.aWeight(1000), 0, 0.01); near(m.aWeight(100), -19.1, 0.1); });
  it("pipes", () => { has("air-column", 0, {}, "260 Hz"); has("air-column", 0, { kind: "closed, open", n: 2, len: 0.66 }, "390 Hz"); });
  it("plucked string misses partials", () => has("string-spectrum", 0, { p: 0.2 }, "missing: 5, 10, 15, 20"));
  it("reverberation: a box of 50 m³", () => { near(m.reverb(50, 0.1, 0).sabine, (0.161 * 50) / 8.5, 1e-9); expect(m.reverb(50, 0.5, 0).eyring < m.reverb(50, 0.5, 0).sabine).toBe(true); });
  it("cochlea map", () => { near(m.placeToPitch(0), 20677, 5); near(m.pitchToPlace(1000), 21, 0.05); near(m.pitchToPlace(m.placeToPitch(12)), 12, 1e-9); });
  it("closed box: 3 dB down at the resonance when Q = 0.707", () => { const b = m.closedBox(30, 0.5, 60, 60); near(b.Q, Math.SQRT1_2, 1e-9); near(b.f3, b.fc, 1e-9); near(b.dB(b.f3), -3.01, 0.01); });
  it("microphones, arrays, walls, cancelling", () => { near(m.micR(0.5, Math.PI, 1e6), 0, 1e-6); near(m.arrayGain(16, 0.5, 20, 20), 1, 1e-9); has("array-beam", 0, { d: 1, s: 20, n: 16 }, "false beams at -41°"); near(m.wallLoss(500, 25), 34.9, 0.1); near(m.wallLoss(1000, 600, 0, 0.01), 20, 0.05); near(m.leftOver(100, 30, 0.05), -25.5, 0.3); });
});
