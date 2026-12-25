// Tests for the simulators of cooking, baking, repair and home: known results and safe messages.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/kitchen-garage.js";
import { SIMS } from "../../../src/widgets/sims/index.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const labels = (name, state) => SIMS[name]({}, state).map((s) => s.label).join(" ; ");
const has = (name, state, text) => { const l = labels(name, state); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };
const hasNot = (name, state, text) => { const l = labels(name, state); if (l.includes(text)) throw new Error(`"${text}" in: ${l}`); };

describe("cooking simulators", () => {
  it("a crowded pan steams, one with room browns", () => { has("pan-brown", {}, "browns after"); has("pan-brown", { k: 150, w: "wet" }, "grey"); });
  it("a wet surface stays at 100 °C until it is dry", () => { const { L } = m.panRun(220, 150, "wet", 1800); yes(Math.max(...L.filter((l) => l[0] < 3).map((l) => l[1])) <= 100.001); });
  it("the root of x tan x = Bi", () => { const x = m.atanRoot(0.7); near(x * Math.tan(x), 0.7, 1e-6); });
  it("twice as thick takes between two and four times as long", () => { const t = (d) => { let q = 1; while (m.slabMid(q, d, 180, 5) < 60) q++; return q; }; const r = t(8) / t(4); yes(r > 2 && r < 4); });
  it("six and a half minutes: soft, nine: waxy, eleven: firm", () => { has("egg-clock", {}, "yolk runny"); has("egg-clock", { t: 9 }, "waxy"); has("egg-clock", { t: 11 }, "firm"); });
  it("lentil soup without salt wants salt, with salt wants acid", () => { has("taste-balance", {}, "missing: salt"); has("taste-balance", { s: 0.9 }, "missing: acid"); });
  it("pieces of one size are done together", () => has("cut-size", { a: 3, b: 3 }, "all done together"));
  it("for four, each meal takes a quarter of the getting ready", () => has("batch-cook", { c: 0, w: 0, p: 40 }, "for four 10 each"));
});

describe("coffee and dough simulators", () => {
  it("60 g a litre, medium, 3.5 minutes: 18 to 22%", () => { const b = m.brew(30, 5, 3.5, 94); yes(b.ext > 18 && b.ext < 22); yes(b.str > 1.15 && b.str < 1.5); });
  it("finer and longer draw out more, and never above 28%", () => { yes(m.brew(30, 2, 3, 94).ext > m.brew(30, 8, 3, 94).ext); yes(m.brew(30, 1, 10, 100).ext < 28); });
  it("yeast: faster when warm, dead when hot", () => { yes(m.yeastQ(25) > m.yeastQ(15)); expect(m.yeastQ(46)).toBe(0); near(m.yeastQ(25), 1, 1e-9); });
  it("a loaf in the pot is done in about 45 minutes", () => { const c = m.ovenRun(235, 800, 30, "round").find((l) => l[2] >= 95)[0]; yes(c > 30 && c < 50); });
  it("a starter needs about a week, less when warm", () => { const d = (t) => m.starterRun(t, 24, 25, "half whole grain").find((p) => p[2] >= 6.6)[0]; yes(d(24) > 3 && d(24) < 9); yes(d(28) < d(24)); });
});

describe("safety messages", () => {
  it("sauerkraut with 2% is sour within days, with 8% it is not", () => { yes(m.krautPH(7, 2, 19) < 4.6); yes(m.krautPH(28, 8, 19) > 4.6); });
  it("too little salt is never called safe", () => { for (const s of [0, 0.5, 1, 1.25]) hasNot("kraut-acid", { s }, "safe"); });
  it("garlic in oil and beans on the shelf: danger. Pickles: too sour", () => { has("botulism-map", {}, "danger"); has("botulism-map", { f: "beans, boiled only" }, "danger"); has("botulism-map", { f: "pickles in vinegar" }, "too sour"); hasNot("botulism-map", { f: "pickles in vinegar" }, "danger"); has("botulism-map", { f: "tomatoes" }, "Add lemon"); });
  it("Dalziel: 116 mA for a second", () => near(m.dalziel(116), 1, 1e-9));
  it("wet hands on 120 volts are deadly, and a GFCI helps", () => { has("shock-body", { s: "wet" }, "deadly"); has("shock-body", { s: "wet", g: "yes" }, "cuts it off"); });
  it("kettle and toaster trip 15 A, the kettle alone does not", () => { has("circuit-load", { c: 0 }, "20 A: trips"); has("circuit-load", { t: "no", c: 0 }, "holds"); });
});

describe("repair simulators", () => {
  it("46 by 23 at 80 turns: 20.4 km/h", () => near(m.bikeKmh(46, 23, 80), 20.4, 0.1));
  it("a tyre too hard loses on a rough road", () => yes(m.tyreLoss(8, 32, 85, "rough", 25) > m.tyreLoss(4, 32, 85, "rough", 25)));
  it("wide tyres want less air", () => { const best = (w) => +labels("tyre-pressure", { w }).match(/best about ([\d.]+)/)[1]; yes(best(50) < best(28)); });
  it("braking goes with the square of the speed", () => near(m.stopWay(100, "winter", "snow", 1)[1] / m.stopWay(50, "winter", "snow", 1)[1], 4, 1e-9));
  it("winter tyres stop sooner on snow", () => yes(m.stopWay(50, "winter", "snow", 1)[1] < m.stopWay(50, "summer", "snow", 1)[1]));
  it("each list of causes adds up to 100", () => { for (const c of Object.values(m.CODES)) expect(c.reduce((a, q) => a + q[1], 0)).toBe(100); });
  it("110 N m on 40 cm: 28 kg", () => has("torque-arm", { t: 110, l: 40 }, "40 cm: 28 kg"));
  it("shelf: 20 kg, 30 deep, 15 high, two screws: 10 kg each", () => has("shelf-pull", { m: 20, d: 30, h: 15, n: 2 }, "10 kg outwards"));
  it("a drip a second: some 8,000 litres", () => has("drip-cost", {}, "7,900 litres"));
  it("a heat pump gives more when it is milder, never under 1", () => { yes(m.cop(5, "usual") > m.cop(-15, "usual")); yes(m.cop(-30, "old") >= 1); });
});
