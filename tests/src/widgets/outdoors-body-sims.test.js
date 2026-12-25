// Tests for the simulators of hiking, wilderness safety, training, nutrition and sleep: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/outdoors-body.js";
import { SIMS } from "../../../src/widgets/sims/index.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("hiking simulators", () => {
  it("Naismith: 15 km and 450 m take 3.75 h", () => near(m.naismith(15, 450), 3.75, 1e-9));
  it("Tobler: 5 km/h on the flat, fastest at 5% down", () => { near(m.tobler(0), 5.04, 0.01); near(m.tobler(-0.05), 6, 1e-9); });
  it("off in good time, or in the dark", () => { has("hike-time", { s: 10 }, "back at 14:30"); has("hike-time", { m: 12, s: 14 }, "in the dark"); });
  it("clothes: wet and wind cost warmth, wool saves it", () => { yes(m.heatLoss(5, 30, 2, 2) > 2 * m.heatLoss(5, 30, 2, 0)); yes(m.heatLoss(0, 40, 1) > m.heatLoss(0, 0, 1)); yes(m.heatLoss(0, 10, 4) < m.heatLoss(0, 10, 2)); });
  it("naked in still air at 33 °C nothing is lost", () => expect(m.heatLoss(33, 0, 0)).toBe(0));
  it("a bag rated 0 on a mat of R 5 keeps the usual sleeper near 0, on R 1 not", () => { yes(m.nightLeft(0, 0, 5, 0.4) > -4); yes(m.nightLeft(0, 0, 1, 0.4) < -10); });
  it("contours: 10 m in 2 mm at 1:50 000 is 10%", () => has("contour-walk", { i: 10, g: 2, s: 50 }, "10%"));
  it("4 degrees off on 1.5 km: 100 m", () => has("bearing-off", {}, "about 100 m to the right"));
  it("a car at each end: 600 km at 15 km a day in 40 days", () => has("end-to-end", { h: 300, y: 40, k: 15, n: 100 }, "after 40 days"));
});

describe("safety simulators", () => {
  it("12 seconds: about 4 km", () => has("flash-bang", {}, "4.1 km"));
  it("survival after Larsen: sooner CPR and sooner shock are better", () => { near(m.larsen(0, 0), 64.9, 0.01); yes(m.larsen(1, 8) > m.larsen(8, 8) + 12); yes(m.larsen(1, 4) > m.larsen(1, 8)); });
  it("breaks in CPR cost pressure", () => { const a = (P) => P.slice(120).reduce((s, p) => s + p[1], 0) / (P.length - 120); yes(a(m.cprRun(110, 5.5, 6, true)) < a(m.cprRun(110, 5.5, 3, true))); yes(a(m.cprRun(110, 5.5, 20, true)) < 15); });
  it("wet and wind at 5 °C: below 35 within hours. Dry and warm clothes: not", () => { const t = (P) => P.find((p) => p[1] < 35)?.[0]; const w = t(m.coreRun(5, 30, 1.2, true, false)); yes(w > 1 && w < 4); expect(t(m.coreRun(5, 30, 3, false, false))).toBe(undefined); });
  it("walking keeps you warm longer than sitting", () => { const t = (P) => P.find((p) => p[1] < 35)?.[0] ?? 99; yes(t(m.coreRun(5, 30, 1.2, true, true)) > t(m.coreRun(5, 30, 1.2, true, false))); });
  it("cold water cools fastest", () => { const t = (h) => m.strokeRun(41.5, 5, h).find((p) => p[1] <= 38.9)?.[0] ?? 999; yes(t("cold water") < t("wet and fan") && t("wet and fan") < t("shade only")); near(t("cold water"), 17, 2); });
  it("stay put and they find you", () => { has("search-area", { s: 1 }, "All of it after"); has("search-area", { s: 24 }, "do not catch up"); });
  it("bad things multiply: 2 x 2 is 4", () => { near(m.riskRate(1, 1, false, false) / m.riskRate(0, 0, false, false), 4, 1e-9); near(m.riskRate(2, 2, true, true) / m.riskRate(0, 0, false, false), 150, 1e-6); });
});

describe("training simulators", () => {
  it("rest before a race: about ten days beat none and three weeks", () => { const f = (r) => m.banister(100, 4, r, 85)[85][3]; yes(f(10) > f(0) + 20 && f(10) > f(21) + 10); });
  it("13 km/h with a border at 11 and 200 m in reserve: 6 minutes", () => has("critical-pace", {}, "6 min"));
  it("the wall: faster comes sooner, food moves it back", () => { const g = (e, f) => m.sugarLeft(450, e, f, 70, 11, 30); yes(g(60, 0) > g(80, 0)); yes(g(75, 60) > g(75, 0) + 100); });
  it("tendons: every other day firmer, every day or twelve per cent a week not", () => { yes(m.tendonRun(70, 2, 70, 4).at(-1)[1] > 100); yes(m.tendonRun(70, 1, 70, 4).at(-1)[0] < 120); yes(m.tendonRun(70, 2, 70, 12).at(-1)[0] < 120); });
  it("a jump in week 8 is noticed", () => { has("ramp-load", {}, "never more"); has("ramp-load", { j: 100 }, "week 8"); });
  it("beginners add each week, later it is too much", () => has("lift-more", {}, "from week"));
});

describe("nutrition simulators", () => {
  it("Mifflin: woman of 60 kg, 165 cm, 25 years", () => near(m.mifflin(60, 165, 25, 0), 1345, 1));
  it("Sun at noon: Waterloo in June 70, December 23, never up at 70° N in December", () => { near(m.noonSun(43.5, 6), 69.8, 0.6); near(m.noonSun(43.5, 12), 23.2, 0.6); yes(m.noonSun(70, 12) < 0); });
  it("no vitamin D for about five months at 43 degrees, all year at the equator", () => { has("sun-d", { l: 43 }, "5 months"); has("sun-d", { l: 0 }, "enough all year"); });
  it("iron: vitamin C helps, tea hinders", () => { has("iron-balance", { c: "yes" }, "enough"); has("iron-balance", { t: "yes" }, "short"); });
  it("sweat: hot and hard over a litre, cool and easy a little", () => { yes(m.sweatRate(35, 900) > 1.2); yes(m.sweatRate(5, 300) < 0.4); });
  it("forty foods that do nothing give about two headlines", () => { let n = 0; for (let s = 1; s <= 40; s++) n += (SIMS["by-chance"]({}, { seed: s }).at(-1).label.match(/harms|protects/g) ?? []).length; yes(n / 40 > 1.2 && n / 40 < 2.8); });
  it("18% of 5.5 is one in a hundred", () => has("hundred-people", {}, "one in 100"));
});

describe("sleep simulators", () => {
  it("coffee: 120 mg at four leaves 50 at eleven", () => has("coffee-left", {}, "50 mg"));
  it("gate opens in the evening, a nap shifts it", () => { has("two-process", {}, "opens at about 22:"); has("two-process", { b: 21 }, "too early"); });
  it("ten days of six hours: like a night without sleep", () => near(m.debtRun(6, 10, 9)[10][1], 9.5, 0.6));
  it("deep sleep first, dreams last", () => { const P = m.stageRun("usual", 8, 90, false).P, c = (k, a, b) => P.filter((p) => p[1] === k && p[0] >= a && p[0] < b).length; yes(c(1, 0, 3) > 3 * c(1, 5, 8)); yes(c(3, 5, 8) > 2 * c(3, 0, 3)); });
  it("a short night costs mostly dreams", () => { const a = m.stageRun("usual", 8, 90, false), b = m.stageRun("usual", 5, 90, false); yes(b.remMin < 0.55 * a.remMin && b.deepMin > 0.8 * a.deepMin); });
  it("light before the coldest hour delays, after it advances", () => { yes(m.prc(-3) < -0.5 && m.prc(3) > 0.5); near(m.prc(0), 0, 1e-9); });
  it("west is easier than east", () => { const d = (e) => m.jetRun(6, e, 0).find((p) => p[1] < 1)[0]; yes(d(false) < d(true)); });
  it("less time in bed: more of it asleep", () => { const L = m.shrinkRun(6, 9, 7.5, true).at(-1); yes(L[2] / L[1] > 0.88 && L[2] > 6.8); });
  it("get up at 6:30, 8 h, 20 min: lights out 22:10", () => has("bed-time", { u: 6.5, n: 8, l: 20 }, "22:10"));
  it("a mask ends the dips", () => { has("apnea-night", { m: "yes" }, "normal"); has("apnea-night", { n: 60 }, "severe"); });
});
