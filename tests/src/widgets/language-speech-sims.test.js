// Tests for the simulators of linguistics, writing and speaking: known results and shapes.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/language-speech.js";
import { SIMS } from "../../../src/widgets/sims/index.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("linguistics simulators", () => {
  it("vowels: tongue high in front is see, low is father or cat, high at the back is too", () => { has("vowel-map", { h: 100, f: 100 }, '"see"'); has("vowel-map", { h: 0, f: 30 }, '"father"'); has("vowel-map", { h: 95, f: 0 }, '"too"'); });
  it("the ear hears a border, not a slope", () => { has("ear-border", { t: 50 }, "pa"); has("ear-border", { t: 5 }, "ba"); });
  it("coverage grows with every word and passes 95% near 3000", () => { let last = -1; for (let n = 100; n <= 20000; n += 50) { const c = m.coverage(n); yes(c >= last - 1e-9 && c <= 100); last = c; } near(m.coverage(3000), 95, 1.5); });
  it("Zipf: with slope 1 rank ten is ten times rarer", () => { const P = SIMS["zipf-words"]({}, {})[0].points; near(P[0].y - P.find((p) => p.x >= 1).y, 1, 0.08); });
  it("verb before object goes with prepositions", () => has("order-odds", {}, "91.8%"));
  it("two inside overload, right branching does not", () => { has("dependency-load", { t: "two inside" }, "too much"); has("dependency-load", { t: "right branching" }, "it fits"); });
  it("glottochronology: 66% in common after 1000 years apart at 81%", () => near(m.yearsApart(0.81 ** 2, 0.81), 1000, 1e-6));
  it("scripts are told apart by counting", () => { has("sign-count", { k: "alphabet" }, "Looks like an alphabet"); has("sign-count", {}, "Looks like syllables"); has("sign-count", { k: "words and syllables", n: 2000 }, "Words as well"); });
  it("a handle makes it a cup", () => { const b = (k) => Number(SIMS["cup-or-bowl"]({}, { k }).at(-1).label.match(/[\d.]+/)[0]); yes(b("yes") > b("no")); });
  it("half say it after ln(99) / 0.04 years", () => has("form-spread", {}, "110 years"));
});

describe("writing simulators", () => {
  it("Flesch: 10 words, 1.3 syllables: 87", () => near(m.fleschEase(10, 1.3), 86.7, 0.1));
  it("the later the point, the fewer see it", () => { const f = (p) => Number(SIMS["reader-loss"]({}, { p }).at(-1).label.match(/: (\d+)/)[1]); yes(f(0) > f(30) && f(30) > f(90)); });
  it("cutting never goes below what must stay", () => SIMS["cut-words"]({}, { c: 50, a: 0 })[0].points.forEach((p) => yes(p.y === 0 || p.y >= 599.9)));
  it("12 steps, 2.8% lost at each: 71 get through, more with checks", () => { has("steps-fail", {}, "71.1 of 100"); has("steps-fail", { c: 3 }, "92.1"); });
  it("tragedy ends below where it began, man in hole above", () => { const e = (s) => { const P = SIMS["story-shape"]({}, { s })[0].points; return P.at(-1).y - P[0].y; }; yes(e("tragedy") < -1 && e("man in hole") > 0); });
  it("suspense beats surprise", () => yes(m.suspenseRun(3, 15, 0).T > 3 * m.suspenseRun(15, 15, 0).T));
  it("even and uneven sentences", () => { has("rhythm", { t: "report" }, "even"); has("rhythm", {}, "beat"); });
});

describe("speaking simulators", () => {
  it("weak reasons dilute if people take the mean", () => { has("weak-reasons", { m: "the mean" }, "best with 1"); has("weak-reasons", {}, "best with 2"); });
  it("an empty slide leaves the ears free, a full one does not", () => { expect(m.slideTaken(0, 240, 60, "something else")[1]).toBe(90); yes(m.slideTaken(140, 240, 30, "something else")[1] < 30); });
  it("a hard task goes best with less arousal", () => { const b = (d) => { let k = 0; for (let a = 0; a <= 100; a++) if (m.arouse(a, d, 0) > m.arouse(k, d, 0)) k = a; return k; }; yes(b("new") < b("practised") && b("practised") < b("simple")); });
  it("dense matter needs a slower voice", () => { const b = (h) => Number(SIMS["pace-line"]({}, { h }).at(-1).label.match(/(\d+)$/)[1]); yes(b("very dense") < b("new") && b("new") < b("easy")); });
  it("a clear end and fewer points: more is left", () => { const k = (s) => Number(SIMS["talk-memory"]({}, s).at(-1).label.match(/about ([\d.]+)/)[1]); yes(k({ e: "yes" }) > k({ e: "no" })); yes(k({ p: 12 }) / 12 < k({ p: 3 }) / 3); });
  it("whoever stays grows calm", () => { has("nerve-time", {}, "you stay"); has("nerve-time", { f: 2 }, "you flee"); });
});
