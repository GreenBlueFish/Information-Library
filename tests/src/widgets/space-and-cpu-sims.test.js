// tests/src/widgets/space-and-cpu-sims.test.js
//
// The simulators behind cosmology, astronomy, orbital mechanics and the Tiny
// CPU give known values, and those their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as m from "../../../src/widgets/sims/space-and-cpu.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st)[i].label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };

describe("cosmology simulators", () => {
  it("ages: standard, matter only, empty; and a crunch", () => { near(m.expansion(0.315, 0.685, 67.4).age, 13.8, 0.05); near(m.expansion(1, 0, 67.4).age, 9.67, 0.02); near(m.expansion(0, 0, 67.4).age, 14.51, 0.02); const c = m.expansion(2, 0, 67.4); near(c.age, 14.51 * (Math.PI / 2 - 1), 0.05); near(c.crunch + c.age, 2 * Math.PI * 14.51, 0.3); });
  it("neutrons freeze out near one in seven", () => { const P = m.neutrons(878, 10.75, 20); near(P.at(-1)[1], 0.148, 0.015); near(m.neutrons(878, 10.75, 0.02).at(-1)[1], 1 / (1 + Math.exp(Math.sqrt(2.26 * 0.02))), 0.01); expect(m.neutrons(878, 14, 250).at(-1)[1] > m.neutrons(878, 10.75, 250).at(-1)[1]).toBe(true); });
  it("atoms form near redshift 1380 by Saha", () => { near(m.sahaX(1380, 0.0225, 13.6), 0.5, 0.03); expect(m.sahaX(1700, 0.0225, 13.6) > 0.99).toBe(true); });
  it("rotation: far out the disc looks like a point", () => { near(m.rotation(130, 6, 5, 0, 25)[0], Math.sqrt((4.30092e-6 * 6e10) / (130 * 0.3066)), 3); near(m.rotation(120, 6, 9, 200, 1)[1], 200, 2); });
  it("supernovae: known differences", () => { near(m.deltaMu(1, 1, -1, 0), 5 * Math.log10((2 * 2 * (1 - 1 / Math.SQRT2)) / 1.5), 1e-3); expect(m.deltaMu(0.5, 0.3, -1, 0) > 0.1).toBe(true); expect(m.deltaMu(1.8, 0.3, -1, 0) < 0).toBe(true); });
  it("power spectrum: large scales go as k^n", () => { const P = m.power(0.32, 0.67, 0.965); near(Math.log10(P(2e-4) / P(1e-4)) / Math.log10(2), 0.965, 0.03); near(P(0.02), 2.4e4, 6e3); });
  it("inflation: the quadratic hill", () => { has("inflation-models", 0, { n: 2, efolds: 60 }, "n_s = 0.967, r = 0.133"); });
  it("Kerr: textbook radii", () => { near(m.kerr(0).isco, 6, 1e-9); near(m.kerr(0).photon, 3, 1e-9); near(m.kerr(1).isco, 1, 1e-6); near(m.kerr(-1).isco, 9, 1e-6); near(m.kerr(-1).photon, 4, 1e-9); near(m.kerr(0.998).isco, 1.237, 1e-3); });
  it("evaporation of one Sun", () => near(m.holeLife(1.989e30) / 3.156e7 / 2.1e67, 1, 0.01));
});

describe("astronomy simulators", () => {
  it("sky: Toronto midsummer, poles", () => { has("sky-altitude", 0, { lat: 43.7, dec: 23.4 }, "up for 15.3 hours, 70°"); has("sky-altitude", 0, { lat: 90, dec: 10 }, "never sets"); });
  it("stars: the Sun, and crossing of the two burnings", () => { near(m.mainSequence(1)[0], 5772, 1); near(m.burn(15.7, 1)[0], 1, 1e-9); has("star-burning", 1, {}, "18 million"); near(m.dwarfR(0.6, 2), 1.4, 0.05); expect(m.dwarfR(1.5, 2)).toBe(0); });
  it("Kepler: Earth, and Io about Jupiter", () => { near(m.keplerDays(149.5979, 1), 365.25, 1e-6); near(m.keplerDays(0.4218, 9.5458e-4), 1.769, 0.004); });
  it("transits: depth, limb, miss", () => { near(1 - m.transitFlux(0, 0.1, 0), 0.01, 1e-6); near(1 - m.transitFlux(0, 0.1, 0.6), 0.01 / 0.8, 1e-4); expect(m.transitFlux(1.2, 0.1, 0.4)).toBe(1); });
  it("wobble: Jupiter and 51 Pegasi", () => { near(m.wobble(1, 4332.6, 0, 1), 12.5, 0.05); near(m.wobble(0.46, 4.23, 0, 1.05), 56, 0.3); near(m.trueAnomaly(Math.PI, 0.7), Math.PI, 1e-9); });
  it("Moon: half lit after a quarter", () => { has("moon-phase", 0, { day: 14.75 }, "100% lit"); has("star-orbit", 0, {}, "3.54 million"); });
});

describe("orbit and rocket simulators", () => {
  it("speeds and transfers", () => { near(m.speed(6578.137, 6578.137), 7.784, 1e-3); near(m.hohmann(42164 / 6678.137) * 7.7258, 3.893, 2e-3); near(m.hohmann(15.58), 0.5363, 1e-4); near(m.hohmann(11.94), m.detour(11.94, 1e7), 1e-3); near(m.detour(8, 8), m.hohmann(8), 1e-9); });
  it("ground track tops out at the inclination", () => near(Math.max(...SIMS["ground-track"]({}, {})[0].points.map((p) => p.y)), 51.6, 0.05));
  it("nozzle and stages", () => { near(m.idealIsp(3500, 13.6, 1.2, 1e12), Math.sqrt(12 * (8314.46 / 13.6) * 3500) / 9.80665, 5); near(100 * m.stagedShare(2, 9.4, 350, 0.08), 3.59, 0.02); expect(m.stagedShare(1, 9.4, 350, 0.08)).toBe(0); });
  it("launch: the settings shown reach orbit, a hard tilt does not", () => { expect(m.launch(1.4, 2, 0.85, 0.03).orbit).toBe(true); expect(m.launch(1.4, 6, 0.85, 0.03).orbit).toBe(false); });
  it("Hill: a push along the orbit costs 3 P dv", () => { const n = Math.sqrt(398600.4418 / 6798.137 ** 3), P = (2 * Math.PI) / n; near(m.hill(P, 0, 0, 0, 0.1, n)[1], -0.3 * P, 1e-6); near(m.hill(P, 0, 0, 0.1, 0, n)[1], 0, 1e-6); has("rendezvous", 0, { vy: -0.12, n: 1 }, "0.0 km"); });
  it("slingshot keeps speed seen from the planet", () => { const F = m.flyby(13, 10, 180, 180); near(Math.hypot(...F.out), 36, 1e-9); const G = m.flyby(13, 10, 60, -90); near(Math.hypot(G.out[0] - 13, G.out[1]), G.rel, 1e-9); });
  it("bulge: space station, Sun-synchronous, frozen", () => { near(m.j2Drift(420, 0, 51.64)[0], -4.95, 0.01); near(m.j2Drift(600, 0, 97.79)[0], 0.9856, 0.001); near(m.j2Drift(600, 0, 63.435)[1], 0, 1e-3); });
  it("decay: higher lasts longer, an active Sun shortens it", () => { const d = (h, s) => m.decay(h, 100, s).at(-1)[0]; expect(d(300, 0) < d(400, 0) && d(400, 1) < d(400, -1)).toBe(true); near(d(400, 0) / 365.25, 0.39, 0.05); });
});

describe("Tiny CPU simulators", () => {
  it("programs print what the page says", () => { const f = (n) => m.runTiny(m.tinyProgram(n)); expect(f("Fibonacci").out.join()).toBe("0,1,1,2,3,5,8,13,21,34,55,89,144,233"); expect(f("Fibonacci").trace.length - 1).toBe(79); expect(f("13 × 11").out.join()).toBe("143"); expect(f("13 × 11").trace.length - 1).toBe(32); expect(f("primes to 60").out.join()).toBe("2,3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59"); expect(f("sort 8 numbers").out.join()).toBe("3,20,77,94,111,168,185,202"); expect(f("squares by calling").out.join()).toBe("25,144"); });
  it("every program named on the page exists", () => { for (const p of ["13 × 11", "primes to 60", "sort 8 numbers", "squares by calling"]) expect(m.tinyProgram(p).join() !== m.tinyProgram("Fibonacci").join()).toBe(true); });
  it("carries: 255 + 1 runs through all bits", () => { expect(m.carryRun([1, 1, 1, 1, 1, 1, 1, 1], [1, 0, 0, 0, 0, 0, 0, 0])).toBe(8); expect(m.carryRun([1, 0], [0, 1])).toBe(0); });
  it("clock: a pipeline ticks faster", () => { has("clock-path", 0, {}, "22.2 MHz"); has("clock-path", 0, { style: "pipeline of five" }, "50.0 MHz"); });
});
