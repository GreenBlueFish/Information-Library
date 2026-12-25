// Tests for the simulators of aircraft, structures, watches, locks and disasters: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/flight-structures.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("aircraft simulators", () => {
  it("at the best speed both kinds of drag are equal", () => { let b = [0, 1e9]; for (let v = 60; v < 300; v += 0.5) { const s = m.dragParts(1100, 11, 0.5, 0, v); if (s[0] + s[1] < b[1]) b = [v, s[0] + s[1], s]; } near(b[2][0] / b[2][1], 1, 0.02); });
  it("root bending of an elliptical load: total half load times 4 / (3 pi) of the half span", () => { const M = m.wingMoment(10, 20, 0, 1, 0), W = (10 * 9.81) / 2; near(M, W * 10 * (4 / (3 * Math.PI)) - W * 0.1 * 10 / 3, 0.02 * M); });
  it("fuel in the wing relieves the root", () => yes(m.wingMoment(70, 34, 0.2, 2.5, 0) < m.wingMoment(70, 34, 0, 2.5, 0)));
  it("weight ahead: comes back. Behind: runs away", () => { near(m.gustRun(0.15, 2, 4).at(-1), 0, 0.05); yes(Math.abs(m.gustRun(-0.05, 1, 4).at(-1)) > 20); });
  it("propulsive share: 1 for no gain in speed, 52% for the thin jet", () => { near(m.pushShare(0, 230, 10), 1, 1e-12); near(m.pushShare(25000, 230, 60), 0.525, 0.002); });
  it("mass: 200 kg, 55% empty, no way to fly: 444 kg", () => { near(m.takeOff(200, 0.55, 11, 0), 444.4, 0.1); expect(m.takeOff(200, 0.55, 11, 1e5)).toBe(Infinity); });
  it("stall: lift falls beyond the critical angle", () => { const L = (a) => m.polar(12, 0, 8, a)[0]; yes(L(10) > L(5) && L(24) < L(14)); });
});

describe("structure simulators", () => {
  it("simple beam: F L / 4 and w L² / 8", () => { near(m.beamMoment(8, 20, 4, 0, false, 4), 40, 1e-9); near(m.beamMoment(8, 0, 4, 1, false, 4), 8, 1e-9); });
  it("built in: w L² / 12 at the ends, / 24 in the middle", () => { near(m.beamMoment(12, 0, 6, 1, true, 0), -12, 1e-9); near(m.beamMoment(12, 0, 6, 1, true, 6), 6, 1e-9); });
  it("buckling: 20 mm bar of 2 m holds 415 kg", () => near((m.postLoad("solid", 314.16, "both hinged", 2)[0] * 1000) / 9.81, 415, 2));
  it("sag as in the text: 7.4 mm", () => near(m.beamSagMm(38, 235, 4, 1, 11000), 7.4, 0.05));
  it("truss: forces balance at every joint", () => { const B = m.warren(6, 0.85, 2, 100), J = new Map(), k = (x, y) => `${x.toFixed(3)},${y.toFixed(3)}`; for (const [a, b, c, d, f] of B) { const l = Math.hypot(c - a, d - b); for (const [p, s] of [[k(a, b), 1], [k(c, d), -1]]) { const v = J.get(p) || [0, 0]; v[0] += (s * f * (c - a)) / l; v[1] += (s * f * (d - b)) / l; J.set(p, v); } } for (const [p, v] of J) { near(v[0], 0, 1e-6); const want = p === k(2, 0) ? 100 : p === k(0, 0) ? -(100 * 4) / 6 : p === k(6, 0) ? -(100 * 2) / 6 : 0; near(v[1], want, 1e-6); } });
  it("half circle under its own weight needs about 11% of the radius", () => near(2 * m.pressureLine("half circle", 0, 0.5).off, 0.107, 0.008));
  it("a hanging chain turned over needs hardly any thickness", () => yes(m.pressureLine("chain", 0, 0.5).off < 0.012));
  it("a tuned weight halves the sway at least", () => { const p = (L) => Math.max(...L.map((q) => Math.abs(q[1]))); yes(p(m.tunedRun(0.01, 1, 0.08, 120)) < p(m.tunedRun(0, 1, 0, 120)) / 2); });
  it("consolidation: half at T = 0.197, 90% at 0.848", () => { near(m.consolidated(0.197), 0.5, 0.002); near(m.consolidated(0.848), 0.9, 0.002); });
  it("failure chance against dice", () => { const r = rng(4), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); let n = 0; for (let i = 0; i < 40000; i++) if (1.3 * (1 + 0.12 * g()) < 1 + 0.18 * g()) n++; near(m.failChance(1.3, 0.18, 0.12), n / 40000, 0.006); });
});

describe("watch and lock simulators", () => {
  it("18,000 beats an hour", () => expect(m.beatsHour(80, 75, 80, 8, 15)).toBe(18000));
  it("moon wheels: 122 years, and 59 teeth 2.6 years", () => { has("moon-teeth", {}, "29.53125"); near(1 / ((365.25 * (m.MONTH - 29.5)) / m.MONTH), 2.64, 0.01); });
  it("right key: all on the line. No key: none", () => { expect(m.splits("right", 6, 1, rng(1)).every((p) => p.s === 0)).toBe(true); expect(m.splits("none", 6, 1, rng(1)).every((p) => p.s < 0)).toBe(true); });
  it("without push the balance dies within a minute", () => yes(m.swingAfter(280, 0, 1, 60) < 5));
});

describe("disaster simulators", () => {
  it("four barriers of one in twenty: 160,000. With a common cause much less", () => { near(1 / m.allFail(4, 0.05, 0), 160000, 1e-3); yes(1 / m.allFail(4, 0.05, 0.1) < 210); });
  it("audits lower the number of accidents", () => { const n = (a) => { let k = 0; for (let i = 0; i < 200; i++) k += m.driftRun(1.5, a, 0.8, 0.03, rng(i * 13 + 1)).hit !== null ? 1 : 0; return k; }; yes(n(6) < n(0) / 3); });
  it("the seals: about five of six expected at 31 degrees Fahrenheit", () => near(m.sealRisk(31), 4.9, 0.05));
  it("23 flights are in the data, 7 of them with damage", () => { expect(m.SEALS.length).toBe(23); expect(m.SEALS.filter((s) => s[1] > 0).length).toBe(7); });
  it("the train rolls after about an hour with 7 hand brakes, never with 25", () => { near(m.rollsAfter(7, 31, 0.9, 1.5), 61, 2); expect(m.rollsAfter(25, 31, 0.9, 1.5)).toBe(Infinity); });
  it("16 bits overflow at 36.7 s on Ariane 5, never on Ariane 4", () => { has("number-fit", {}, "stops at 36.7 s"); has("number-fit", { r: "Ariane 4" }, "fits all the time"); });
  it("a roll-out in steps stops early", () => { expect(m.rollOut(1, 5, 4, 3).end).toBe(1); expect(m.rollOut(100, 5, 4, 3).end).toBe(100); });
  it("flutter: below the limit it dies, above it tears", () => { has("flutter-gate", { v: 40 }, "dies out"); has("flutter-gate", { v: 100 }, "tears"); });
  it("a sharper corner means fewer flights", () => yes(m.crackGrowth(4, 90, 0.1).L.at(-1)[0] < m.crackGrowth(2, 90, 0.1).L.at(-1)[0]));
});
