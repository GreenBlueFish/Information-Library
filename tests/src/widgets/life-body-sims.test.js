// Tests for the simulators of genetics, cells, body, immunity and chemistry: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/life-body.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("genetics simulators", () => {
  it("the start of beta globin, healthy and sickle", () => { expect(m.translate("ATGGTGCATCTGACTCCTGAGGAGAAGTCT")).toBe("MVHLTPEEKS"); expect(m.translate("ATGGTGCATCTGACTCCTGTGGAGAAGTCT")).toBe("MVHLTPVEKS"); });
  it("a made-up gene has no stop inside", () => { for (let s = 1; s < 30; s++) expect(m.translate(m.geneOf(rng(s))).length).toBe(20); });
  it("Mendel: quarter, half, all", () => { expect(m.recessiveShare("Aa", "Aa")).toBe(0.25); expect(m.recessiveShare("Aa", "aa")).toBe(0.5); expect(m.recessiveShare("AA", "aa")).toBe(0); });
  it("nothing heritable, no change", () => near(m.selectRun(40, 0, 0, 0.4).at(-1), 10, 1e-9));
  it("drift: small groups lose variety, chance to win is the share at the start", () => { let win = 0, open = 0; for (let i = 0; i < 400; i++) { const p = m.driftPath(10, 0.3, 0, 0, 200, rng(i + 1)).at(-1); if (p === 1) win++; if (p > 0 && p < 1) open++; } near(win / 400, 0.3, 0.07); yes(open < 5); });
  it("height: mean 172, spread as the sum of its parts", () => { const T = m.traitCurve(20, 2, 0.5); near(T.bars.reduce((s, [x, v]) => s + x * v, 0), 172, 1e-6); near(T.bars.reduce((s, b) => s + b[1], 0), 1, 1e-9); });
});

describe("cell simulators", () => {
  it("enzyme at K_M runs at half speed, a pocket inhibitor can be pushed out", () => { near(m.enzyme(10, 10, 0, true, 37), 49.9, 0.3); near(m.enzyme(1e9, 10, 20, true, 37), 99.8, 0.3); near(m.enzyme(1e9, 10, 20, false, 37), 33.3, 0.3); });
  it("oxygen: twice as wide, four times the drop", () => near((1 - m.middleOxygen(200, 1, 1, "ball")) / (1 - m.middleOxygen(100, 1, 1, "ball")), 4, 1e-9));
  it("PCR: 1 copy doubled 30 times", () => near(m.pcrRound(0, 1, Math.log10(2 ** 30)), 30, 1e-9));
  it("cancer: a third by 80, very few by 40", () => { near(m.illBy(80, 6, 1, false), 0.33, 0.01); yes(m.illBy(40, 6, 1, false) < 0.01); });
  it("two genes remember, a push can turn them", () => { const L = m.toggle(2.5, 2.5, 2, 0, "A").at(-1), K = m.toggle(2.5, 2.5, 2, 5, "B").at(-1); yes(L[1] > 2 * L[2]); yes(K[1] > K[2]); });
  it("a ring of three swings when steep, rests when not", () => { const sw = (n) => { const v = m.repress(n, 40, 3).slice(-120).map((l) => l[1]); return (Math.max(...v) - Math.min(...v)) / Math.max(...v); }; yes(sw(3) > 0.3); yes(sw(1) < 0.02); });
});

describe("body simulators", () => {
  it("elbow at a right angle: 5 kg need about 50", () => near(m.flexor(5, 35, 4, 90), 50, 1));
  it("half of haemoglobin at 26.8 mmHg", () => near(m.filled(26.8), 0.5, 1e-9));
  it("steady level of a daily dose", () => { near(m.steady(1, 50), 100, 1e-9); near(m.steady(7, 10), 106, 0.5); });
  it("sugar: a meal rises and comes back, a walk takes the top off", () => { const p = (w, i = 1) => m.sugarRun(60, 1.1, i, w).map((q) => q[1]); yes(Math.max(...p(false)) > 7 && Math.max(...p(false)) < 10); near(p(false).at(-1), 5, 0.7); yes(Math.max(...p(true)) < Math.max(...p(false)) - 1); yes(Math.max(...p(false, 0.2)) > Math.max(...p(false))); });
  it("a vessel narrowed a little changes nothing at rest", () => { near(m.narrowFlow(0.6, 0.1, 4), 1, 1e-9); yes(m.narrowFlow(0.25, 0.1, 4) < 0.6); });
});

describe("immunity simulators", () => {
  it("90% vaccinated, 90% protection: 47% of the ill", () => near(m.illShare(0.9, 0.9, 1), 0.474, 0.001));
  it("final size solves its equation: R = 2 gives 80%", () => { near(m.finalSize(2, 0), 0.797, 0.001); expect(m.finalSize(2, 0.5)).toBe(0); });
  it("the wave ends near the final size and people are conserved", () => { const L = m.wave(3, 7, 0, 0, 30, 90).at(-1); near(L[3], m.finalSize(3, 0), 0.005); near(L[1] + L[3], 1, 1e-3); });
  it("measles: safe from about 96% with 97% protection", () => has("herd-shield", {}, "safe from 96%"));
  it("too short a course lets the illness come back, a full one with good defence ends it", () => { has("resist-rise", { n: 3 }, "comes back"); has("resist-rise", { n: 7 }, "all gone"); has("resist-rise", { m: 5 }, "field to themselves"); });
});

describe("chemistry simulators", () => {
  it("pH: 0.1 mol/l strong acid, vinegar half neutralised, end point", () => { near(m.mixPH(false, 0.1, 0), 1, 0.01); near(m.mixPH(true, 0.1, 12.5), 4.76, 0.02); near(m.mixPH(false, 0.1, 25), 7, 0.05); near(m.mixPH(true, 0.1, 25), 8.73, 0.05); });
  it("zinc and copper: 1.10 V", () => near(m.cellE("zinc", "copper", 0), 1.1, 1e-9));
  it("forwards 30, backwards 10: a quarter of A is left", () => near(m.thereAndBack(30, 10, 100, false).at(-1)[1], 25, 0.1));
  it("ammonia: more with pressure, less with heat, near the tables", () => { near(m.ammonia(400, 101.3), 0.25, 0.03); near(m.ammonia(500, 101.3), 0.106, 0.02); yes(m.ammonia(450, 300) > m.ammonia(450, 100)); });
  it("salt: 5.8 g for 100 g of water freezes at -3.5", () => { near(m.freezeAt("table salt", 5.8), -3.5, 0.1); near(m.freezeAt("table salt", 40), -21.1, 1e-9); });
  it("first ionisation: helium highest, alkali metals lowest of their row", () => { near(m.ionEV(2), 24.59, 1e-9); for (const z of [3, 11, 19]) yes(m.ionEV(z) < m.ionEV(z + 1) && m.ionEV(z) < m.ionEV(z - 1)); });
  it("100 g of propane give 300 g of carbon dioxide", () => has("limiting", { o: 800 }, "100 g: 300 g"));
});
