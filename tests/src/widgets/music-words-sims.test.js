// Tests for the simulators of piano, music production, music history and literature: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/music-words.js";
import { SIMS } from "../../../src/widgets/sims/index.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("piano simulators", () => {
  it("key 49 is A 440, key 40 middle C, key 1 the lowest A", () => { expect(m.keyHz(49)).toBe(440); near(m.keyHz(40), 261.63, 0.01); near(m.keyHz(1), 27.5, 1e-9); has("key-wave", { k: 40, j: 7 }, "fifth"); });
  it("chords: C major, A minor, G7, and an inversion", () => { has("chord-keys", {}, "C E G"); has("chord-keys", { r: "A", k: "minor" }, "A C E"); has("chord-keys", { r: "G", k: "seventh" }, "G B D F"); has("chord-keys", { i: 1 }, "E G C"); });
  it("eighths against halves: 8 and 2 notes", () => { has("beat-grid", {}, "right: 8 notes"); has("beat-grid", {}, "left: 2"); });
  it("both hands together are slower than one, and days help", () => { const v = (s) => Number(SIMS["hands-tempo"]({}, s).at(-1).label.match(/: (\d+) of/)[1]); yes(v({ h: "right" }) > v({ h: "together" })); yes(v({ d: 20 }) > v({ d: 2 })); });
  it("mixed practice is better later", () => { yes(m.mixRun(true, 20, 2, 50).after > m.mixRun(false, 20, 2, 50).after + 5); });
  it("broken chords: eight notes a bar", () => has("pattern-roll", { b: 1 }, "8 notes in 1 bar"));
});

describe("production simulators", () => {
  it("kidney deaf behind, eight at the sides, ball nowhere", () => { near(m.micGain(0.5, 180), 0, 1e-12); near(m.micGain(1, 90), 0, 1e-12); near(m.micGain(0, 123), 1, 1e-12); near(m.micGain(0.5, 90), 0.5, 1e-12); });
  it("30 cm apart: first hole at 572 Hz", () => has("comb-two", {}, "570 Hz"));
  it("envelope: starts at nothing, peaks, settles, fades", () => { const f = (t) => m.adsr(t, 0.01, 0.3, 0.3, 0.4, 0.8); near(f(0), 0, 1e-9); near(f(0.01), 1, 1e-6); near(f(0.8), 0.3, 0.01); yes(f(1.3) < 0.02); });
  it("compressor: input 8 dB over with 4 to 1 settles 2 dB over", () => { const P = m.compressRun(-20, 4, 1, 1), k = P.find((p) => p[0] === 100); near(k[2], -20 + (k[1] + 20) / 4, 0.1); });
  it("below the threshold nothing happens", () => m.compressRun(0, 4, 10, 150).forEach((p) => near(p[1], p[2], 1e-9)));
  it("the service plays both as loud, the pushed one flatter", () => { const L = SIMS["loud-war"]({}, { l: 10 }).map((s) => s.label), f = (s) => Number(s.match(/peaks ([\d.]+)/)[1]); yes(L[0].includes("at -14.0") && L[1].includes("at -14.0")); yes(f(L[0]) < f(L[1])); });
  it("swing 67% is triplet swing", () => has("swing-grid", { s: 67 }, "triplet"));
  it("the loop never lifts, the pop song does", () => { has("song-energy", { s: "loop for ever" }, "nothing ever happens"); has("song-energy", {}, "chorus"); });
  it("a low filter leaves few overtones", () => { has("synth-wave", { f: 100, p: 220 }, "even the lowest"); has("synth-wave", { f: 1500, p: 110 }, "13 overtones"); });
});

describe("music history simulators", () => {
  it("three against four: six strokes, together once", () => has("poly-rhythm", {}, "6 strokes in all"));
  it("swing gets even with speed", () => { near(m.swingRatio(80), 3.45, 1e-9); yes(m.swingRatio(200) < m.swingRatio(120)); expect(m.swingRatio(320)).toBe(1); });
  it("every pattern has sixteen steps", () => Object.values(m.BEATS).forEach((b) => b.slice(1).forEach((s) => expect(s.length).toBe(16))));
  it("house: kick on every beat", () => expect(m.BEATS.house[1]).toBe("x...x...x...x..."));
  it("scales begin at the root, rise, and end at the octave", () => Object.values(m.SCALES).forEach((s) => { expect(s[0]).toBe(0); near(s.at(-1), 1200, 1e-9); s.forEach((c, i) => yes(i === 0 || c > s[i - 1])); }));
  it("orchestras grow from Bach to Stravinsky", () => { has("orchestra-size", { y: 1720 }, "Bach"); const n = (y) => Number(SIMS["orchestra-size"]({}, { y })[1].label.match(/about (\d+)/)[1]); yes(n(1720) < n(1805) && n(1805) < n(1913)); });
  it("inner rhymes grow denser", () => { const d = (s) => { let t = 0; for (let k = 1; k <= 20; k++) t += Number(SIMS["rhyme-density"]({}, { s, seed: k, b: 4 }).at(-1).label.match(/(\d+) of/)[1]); return t; }; yes(d("1980") < d("1988") && d("1988") < d("today")); });
});

describe("literature simulators", () => {
  it("twenty pages a day, a fifth missed: 17 books", () => has("books-year", {}, "17 books a year"));
  it("iambic pentameter has ten syllables, dactylic hexameter eighteen", () => { has("meter-beat", {}, "iambic pentameter: 10"); has("meter-beat", { m: "dactyl", f: 6 }, "dactylic hexameter: 18"); });
  it("a tragedy ends low, a comedy high", () => { const e = (p) => SIMS["five-acts"]({}, { p })[0].points.at(-1).y; yes(e("Macbeth") < -0.9 && e("a comedy") > 0.8); });
  it("Proust writes longer than Hemingway", () => { const a = (k) => Number(SIMS["author-rhythm"]({}, { a: k, n: 60 })[1].label.match(/mean ([\d.]+)/)[1]); yes(a("Proust-like") > 2 * a("Hemingway-like")); });
  it("three in a hundred: 0.6 of 20", () => has("translate-share", {}, "0.6 of 20"));
  it("more hours, sooner through", () => { const w = (h) => SIMS["shelf-plan"]({}, { h, l: "a winter" })[0].points.at(-1).x; near(w(4), 2 * w(8), 1e-6); });
});
