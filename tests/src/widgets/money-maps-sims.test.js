// Tests for the simulators of personal finance and maps: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/money-maps.js";
import { SIMS } from "../../../src/widgets/sims/index.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };
const RAD = Math.PI / 180;

describe("money simulators", () => {
  it("federal steps: the first is 14%, and the next begins above 58,523", () => { near(m.steps(58523, m.FED), 8193.22, 0.01); near(m.steps(60000, m.FED) - m.steps(58523, m.FED), 1477 * 0.205, 0.01); });
  it("below the basic amounts there is no tax", () => expect(m.taxAll(12000)).toBe(0));
  it("a rise never leaves you with less", () => { for (let e = 1000; e < 260000; e += 500) { const net = (x) => x - m.taxAll(x) - m.payroll(x).cpp - m.payroll(x).ei; yes(net(e + 500) > net(e)); } });
  it("top rate in Ontario about 53.5%", () => near((m.taxAll(301000) - m.taxAll(300000)) / 1000, 0.5353, 0.001));
  it("health premium: 300, 450, 600, 900 at most", () => { expect(m.healthPremium(20000)).toBe(0); expect(m.healthPremium(30000)).toBe(300); expect(m.healthPremium(40000)).toBe(450); expect(m.healthPremium(60000)).toBe(600); expect(m.healthPremium(300000)).toBe(900); });
  it("the benefit is at most 679 and runs out", () => { let top = 0; for (let x = 0; x < 80000; x += 100) top = Math.max(top, m.groceries(x)); expect(top).toBe(679); expect(m.groceries(75000)).toBe(0); });
  it("TFSA and RRSP are equal at equal rates", () => has("three-boxes", { n: 30, l: 30 }, "the same as the RRSP"));
  it("2000 at 20.5% with 60 a month: about 50 months, 985 of interest", () => { const r = m.cardRun(2000, 20.5, 60, false); yes(r.m === 50 || r.m === 51); near(r.paid - 2000, 985, 3); });
  it("less than the interest: never gone", () => has("card-debt", { p: 30 }, "never gone"));
  it("dearest first costs least", () => { const D = [[3000, 21], [6000, 8], [900, 12]]; yes(m.debtRun(D, 400, "dearest first").cost < m.debtRun(D, 400, "smallest first").cost); });
});

describe("map simulators", () => {
  it("Mercator: 60 degrees lies at 75.5", () => near(m.mercY(60), 75.456, 0.01));
  it("Mollweide: the pole at 81, the edge at 162", () => { near(m.project("Mollweide", 0, 90)[1], 81.03, 0.3); near(m.project("Mollweide", 180, 0)[0], 162.06, 0.01); });
  it("a tenth of a turn to the north", () => { const [x, y] = m.go(20, 10, 0, 36 * RAD); near(x, 20, 1e-9); near(y, 46, 1e-9); });
  it("circles: Mercator keeps them round, the equal area cylinder their size", () => { has("tissot-circles", {}, "still round"); has("tissot-circles", { p: "equal area (cylinder)" }, "same area"); has("tissot-circles", { p: "Mollweide" }, "same area"); });
  it("a small land at 60 degrees is drawn four times too large", () => near(m.mercFactor(60, 0.01), 4, 0.01));
  it("Toronto to Tokyo 10,300 km over the far north", () => has("great-circle", {}, "10,300 km"));
  it("a degree of longitude at 60 is half of one", () => has("degree-size", { l: 60 }, "56 km"));
  it("grid reference 368 134", () => has("utm-ref", {}, "368 134"));
  it("a clock error is found with one line more", () => { const e = 90, L = [0.5, 2.9, 5.3].map((a) => [Math.cos(a), Math.sin(a), e]), s = m.solveFix(L, true); near(s[0], 0, 1e-9); near(s[2], 90, 1e-9); expect(m.solveFix(L.slice(0, 2), true)).toBe(null); });
  it("weighted means stay between the stations and hit them", () => { const S = [[0, 10], [10, 20]]; expect(m.idw(0, S, 2)).toBe(10); near(m.idw(5, S, 2), 15, 1e-9); });
  it("every district keeps ten squares in one piece, and sly lines never do worse", () => { for (const seed of [1, 2, 3]) { const B = m.voters(40, "in one quarter", seed), D = m.slyLines(B, seed), win = (E) => [0, 1, 2, 3, 4].filter((d) => E.reduce((a, q, i) => a + (q === d ? B[i] : 0), 0) > 5).length; for (let d = 0; d < 5; d++) expect(D.filter((q) => q === d).length).toBe(10); yes(win(D) >= win(D.map((q, i) => Math.floor((i % 10) / 2)))); } });
  it("natural gaps find two groups", () => { const b = m.breaks([1, 2, 3, 50, 51, 52], 2, "natural gaps"); expect(b[0]).toBe(3); expect(b[1]).toBe(52); });
  it("more names fit when the letters are smaller", () => { const P = Array.from({ length: 100 }, (_, i) => [(i * 37) % 100, (i * 61) % 100]); yes(m.placed(P, 1500, 1.5) > m.placed(P, 1500, 4)); });
});
