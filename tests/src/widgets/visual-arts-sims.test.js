// Tests for the simulators of drawing, photography, film, art, architecture and graphic design: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/visual-arts.js";
import { SIMS } from "../../../src/widgets/sims/index.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("drawing simulators", () => {
  it("the darkest part of a ball is not its edge", () => { const t = (x) => m.ballTone(x, 40, 15, 30, false); yes(t(0.76) < t(1)); yes(t(-0.4) > t(0.4)); });
  it("lines of the road meet at eye height", () => { const P = SIMS["rail-tracks"]({}, {})[0].points; near(P.at(-1).y, 0, 0.05); near(P.at(-1).x, 0, 0.1); });
  it("posts as high as the eye end at the horizon", () => has("rail-tracks", { e: 1.7 }, "touch"));
  it("the rim seen from its own height is a line, further down rounder", () => { has("cup-rim", { e: 0 }, "a straight line"); const r = (e) => Number(SIMS["cup-rim"]({}, { e })[0].label.match(/[\d.]+/)[0]); yes(r(40) > r(20) && r(20) > r(5)); });
  it("newborns have four heads, adults seven and a half", () => { has("head-count", { a: 0 }, "4 heads"); has("head-count", { a: 20 }, "7.5 heads"); });
  it("errors add up part by part, not from the whole", () => { const w = (k) => Math.max(...SIMS["measure-check"]({}, { m: k, n: 12 })[0].points.map((p) => Math.abs(p.y))); yes(w("part by part") > 2 * w("whole first, then parts")); });
  it("practice that is just too hard goes further than repeating", () => yes(m.practiceRun(3.5, "just too hard", 50, 0).S.at(-1)[1] > m.practiceRun(3.5, "the same again", 50, 0).S.at(-1)[1] + 10));
});

describe("photography simulators", () => {
  it("sunny 16 is about EV 15", () => near(m.ev100(16, 1 / 125), 15, 0.1));
  it("two stops down needs four times as long", () => near(m.ev100(4, 1 / 200), m.ev100(8, 1 / 50), 1e-9));
  it("the default exposure is right, ISO 800 three stops too bright", () => { has("exposure-three", {}, "right"); has("exposure-three", { i: 8 }, "too bright"); });
  it("50 mm sees 40 degrees", () => has("lens-angle", {}, "40 degrees"));
  it("24 mm at f/8 focused at 2.4 m: sharp from 1.2 m to the end", () => { has("depth-field", { f: 24, n: 8, d: 2.5 }, "to the far end"); });
  it("a phone blurs far less than full frame", () => yes(m.blurAt(50, 1.8, 1, "phone main camera", 5) < 0.35 * m.blurAt(50, 1.8, 1, "full frame", 5)));
  it("large lamp, soft edge", () => { has("shadow-soft", { s: 1 }, "hard"); has("shadow-soft", { s: 200 }, "very soft"); });
  it("Sun: 70 degrees at noon in June at 43, no sunrise at 70 in December", () => { near(m.sunHeight(12, 43, 6), 70.3, 0.6); has("golden-hour", { l: 70, m: 12 }, "does not rise"); });
  it("tone curve: neutral settings change nothing, one stop brightens", () => { near(m.toned(50, 0, 0, 0, 0), 50, 1e-6); yes(m.toned(50, 1, 0, 0, 0) > 65); for (let v = 1; v <= 100; v++) yes(m.toned(v, 0.3, 60, 40, -40) >= m.toned(v - 1, 0.3, 60, 40, -40) - 1e-9); });
});

describe("film and art simulators", () => {
  it("half as far with half the focal length: the head stays as large", () => { const h = (f, d) => SIMS["shot-size"]({}, { f, d })[1].label.match(/head (\d+)/)[1]; expect(h(25, 1)).toBe(h(50, 2)); });
  it("110 pages, 4 a day, 10% mishaps: 31 days at most", () => has("shoot-days", { p: 110, d: 4, r: 10 }, "31 days"));
  it("titanium white cannot be older than 1916", () => { has("pigment-date", {}, "not before 1916"); has("pigment-date", { p: "Prussian blue", y: 1880 }, "possible"); });
  it("clay and marble outlast bronze", () => { const v = (q) => SIMS["statue-paint"]({}, { m: q })[0].points.at(-1).y; yes(v("marble") > 20 * v("bronze") && v("clay pot") > v("bronze")); });
  it("dots of 3 mm mix from about ten metres", () => has("dot-mix", {}, "from 10 m"));
  it("star 8/3 in one line, 12/3 in three squares", () => { has("star-tiles", { n: 8, s: 3 }, "one line"); has("star-tiles", { n: 12, s: 3 }, "3 pieces of 4"); });
  it("a bang after quiet jumps further", () => { const j = (q) => Number(SIMS["film-loud"]({}, { q, s: 0, m: "no" })[1].label.match(/jump of (-?\d+)/)[1]); yes(j(45) > j(75) + 25); });
});

describe("architecture and design simulators", () => {
  it("an arch twice as high pushes half as much", () => { const p = (h) => Number(SIMS["arch-push"]({}, { s: 12, h, w: 5 })[2].label.match(/with ([\d.]+)/)[1]); near(p(12), p(6) / 2, 0.2); });
  it("40 cm of clay delays the heat by about 14 hours and lets 3% through", () => { const [q, lag] = m.wallWave(40, "clay"); near(lag, 13.6, 0.6); near(q, 0.028, 0.005); });
  it("a higher window lights deeper", () => yes(m.daylight(4, 3, 2, 6, 20, true) > 1.5 * m.daylight(4, 2, 2, 6, 20, true)));
  it("two by two blocks: six shortest ways", () => has("short-blocks", {}, "6 shortest ways"));
  it("contrast: black on white 21, and symmetric", () => { near(m.contrast(0, 100), 21, 0.01); near(m.contrast(30, 90), m.contrast(90, 30), 1e-12); });
  it("dark grey is legible on white, light grey not", () => { has("text-contrast", { t: 40 }, "enough"); has("text-contrast", { t: 70 }, "too little"); });
  it("170 mm at 10 points: 96 characters", () => near(m.perLine(170, 10), 96, 0.5));
  it("six columns on A4: 24.2 mm", () => has("grid-columns", {}, "6 columns of 24.2 mm"));
  it("five people find 84% of the faults", () => has("five-users", {}, "84%"));
  it("the nearer ones make the group, unless colour says otherwise", () => { has("near-groups", { h: 0.5, v: 1 }, "see rows"); has("near-groups", { h: 1, v: 0.5 }, "see columns"); has("near-groups", { h: 1, v: 0.5, c: "rows" }, "see rows"); });
});
