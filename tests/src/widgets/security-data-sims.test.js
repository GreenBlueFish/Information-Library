// tests/src/widgets/security-data-sims.test.js
//
// The simulators behind hardware hacking, security and databases give known
// values, and those their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";
import * as m from "../../../src/widgets/sims/security-data.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st).at(i).label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };
const yes = (v) => expect(v).toBe(true);

describe("hardware hacking simulators", () => {
  it("the speed from one pulse is right with a fast analyser", () => { for (const b of [9600, 57600, 115200]) for (let u = 0; u < 1; u += 0.1) near(m.pulseSpeed(b, 24e6, u) / b, 1, 0.01); });
  it("16 MB at 2 MHz takes 67 s", () => { near(m.dumpSeconds(2 ** 24, 2, 1), 67.1, 0.1); near(m.dumpSeconds(2 ** 24, 2, 4), 16.8, 0.1); });
  it("copies with one error in a million never agree", () => { yes(m.copiesAgree(2 ** 23, 1e-6) < 1e-50); near(m.copiesAgree(2 ** 20, 0), 1, 1e-12); });
  it("entropy: 0, 1 and 8 bits", () => { near(m.blockEntropy(100, () => 7), 0, 1e-12); near(m.blockEntropy(100, (i) => i % 2), 1, 1e-12); near(m.blockEntropy(2560, (i) => i % 256), 8, 1e-12); });
  it("the right key rises above all wrong ones", () => { for (const s of [1, 2, 3]) { const R = m.cpaRun(3, 2000, s); yes(R.right.at(-1) > 1.5 * R.best.at(-1)); near(R.right.at(-1), 1 / Math.sqrt(10), 0.08); } });
  it("sharing a secret pays the attacker: two million", () => { has("device-break", -1, {}, "gain 2,000,000"); has("device-break", -1, { n: 0 }, "a loss of 10,000"); });
});

describe("security simulators", () => {
  it("base rates: 10 attacks and 10,000 false alarms", () => { near(m.alarmReal(0.99, 0.01, 1e-5), 0.00099, 1e-5); near(m.alarmReal(0.9, 0.001, 1e-4), 0.0826, 0.0005); });
  it("at least one of 100 clicks: 95%", () => { near(m.atLeastOne(0.03, 100), 0.952, 0.001); near(m.atLeastOne(0.05, 40), 0.871, 0.001); near(m.atLeastOne(0.01, 100), 0.634, 0.001); });
  it("layers: 2.7% if independent, 30% if they fail as one", () => { near(m.slipThrough(3, 0.7, 0), 0.027, 1e-9); near(m.slipThrough(3, 0.7, 1), 0.3, 1e-9); });
  it("zones without any way between them hold him in one", () => { const [a, b] = m.reachable(10, 0, rng(1)); near(a, 0.1, 1e-9); near(b, 0.1, 1e-9); const [c, d] = m.reachable(8, 0.5, rng(1)); yes(c < d && d > 0.9); });
  it("a worm like Code Red needs hours, and cleaning can stop it", () => { const W = m.wormRun(360000, 6, 0); near((Math.LN2 / W.g) * 3600, 1378, 5); near(W.f(0), 1 / 360000, 1e-9); near(W.f(W.T), 1, 0.01); yes(m.wormRun(1000, 1, 0.9).g < 0); });
  it("patches: half after the half-life when no one attacks", () => { const R = m.patchRun(14, 60, 3); near(R[14][1], 50, 0.5); for (const r of m.patchRun(14, 5, 3)) yes(r[1] + r[2] <= 100 + 1e-6); });
  it("safe new code: old faults halve in one half-life", () => { near(m.memoryFaults(0.1, 1, 3, 10)[3], 50, 1e-6); near(m.memoryFaults(0.1, 0, 3, 10)[10], 100, 1e-6); });
});

describe("database simulators", () => {
  it("trees: 4 levels for 100 million rows with 200 entries, and for a thousand million with 300", () => { expect(m.treeHeight(1e8, 200)).toBe(4); expect(m.treeHeight(1e9, 300)).toBe(4); expect(m.treeHeight(8e6, 200)).toBe(3); });
  it("group commit: 500 a second alone, over 16,000 with 50", () => { near(m.commitsPerSecond(1, 2, 0), 500, 1e-9); yes(m.commitsPerSecond(50, 2, 20) > 16000); near(m.commitsPerSecond(25, 4, 0), 6250, 1e-9); });
  it("quorums of two in three", () => { near(m.atLeast(3, 2, 0.99), 0.999702, 1e-6); near(m.atLeast(3, 3, 0.99), 0.970299, 1e-6); expect(m.atLeast(3, 4, 0.99)).toBe(0); has("quorum-up", -1, { n: 3, w: 1, r: 1 }, "may miss"); });
  it("elections: chance helps, too little of it never ends", () => { const t = [5, 20, 50, 500].map((s) => m.electionTime(5, s, 10, rng(1))); yes(t[0] > 5000 && t[1] > t[2] && t[3] > t[2]); });
  it("remainder: 80% move from 4 to 5, 91% from 10 to 11", () => { near(m.movedMod(4), 0.8, 1e-9); near(m.movedMod(10), 10 / 11, 1e-9); });
  it("loads add up to the average, and one key can dominate", () => { const L = m.shardLoads(16, 1000, 1, 0, rng(3)); near(L.reduce((a, b) => a + b) / 16, 1, 1e-9); yes(L[0] > 16 / 7.6); yes(m.shardLoads(16, 1000, 1, 100, rng(3))[0] < L[0]); });
  it("late events: half after the typical delay", () => { near(m.arrived(5, 5, 1), 0.5, 1e-3); near(m.arrived(5 * Math.exp(1.645), 5, 1), 0.95, 1e-3); });
  it("catching up takes two and a half hours", () => { has("catch-up", 0, {}, "2.5 h"); has("catch-up", 0, { cap: 5000 }, "never"); });
  it("merging: the work for ten thousand times the memory", () => { const a = m.lsmPrice(1e4, 10, true), b = m.lsmPrice(1e4, 10, false); expect(a.L).toBe(4); yes(a.write > b.write && a.files < b.files); });
  it("index or scan: the border at 0.05%", () => has("scan-or-seek", -1, {}, "0.05%"));
});
