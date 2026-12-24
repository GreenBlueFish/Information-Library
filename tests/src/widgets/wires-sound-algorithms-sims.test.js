// tests/src/widgets/wires-sound-algorithms-sims.test.js
//
// The simulators behind communication protocols, audio electronics and
// algorithms give known values, and those their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";
import * as m from "../../../src/widgets/sims/wires-sound-algorithms.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st)[i].label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };
const same = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

describe("protocol simulators", () => {
  it("UART: the frame of A, and how wrong the clock may be", () => { same(m.uartFrame(65), [0, 1, 0, 0, 0, 0, 0, 1, 0, 1]); same(m.uartFrame(65, "odd"), [0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 1]); for (const e of [-0.05, 0, 0.05]) expect(m.uartRead(m.uartFrame(85), e).byte).toBe(85); expect(m.uartRead(m.uartFrame(85), 0.08).byte === 85 && m.uartRead(m.uartFrame(85), 0.08).stop).toBe(false); });
  it("SPI: four modes, two edges", () => { for (const [k, e] of [["0", "rising"], ["1", "falling"], ["2", "falling"], ["3", "rising"]]) has("spi-modes", 2, { mode: k }, e); has("spi-modes", 1, { byte: 166 }, "10100110"); });
  it("I2C: 1.8 kΩ and 200 pF rise in 305 ns", () => { has("i2c-rise", 0, { r: 1.8, c: 200 }, "305 ns"); has("i2c-rise", 0, { r: 0.8, c: 50 }, "too strong"); });
  it("USB: no more than six ones, and never seven bits without a change", () => { same(m.stuffBits([1, 1, 1, 1, 1, 1, 1]), [1, 1, 1, 1, 1, 1, 0, 1]); same(m.nrzi([0, 0, 1, 1, 0]), [0, 1, 1, 1, 0]); has("usb-nrzi", 0, { a: 255, b: 255, stuff: "no" }, "16 bits"); });
  it("Ethernet: 949 Mb/s, and 1.488 million small frames", () => { near(m.etherShare(1500, 1000, true), 949.3, 0.1); has("ethernet-share", 2, { size: 46 }, "1,488,095"); });
  it("PCI Express: 7.2 GB/s for a fast disk", () => { near(m.PCIE[4] * 4 * 256 / 280, 7.2, 0.01); has("pcie-share", 2, { size: 8 }, "7.20 GB/s"); });
  it("CAN: the lowest number always wins", () => { const r = rng(1); for (let k = 0; k < 200; k++) { const ids = [0, 1, 2].map(() => Math.floor(r() * 2048)), A = m.arbitrate(ids), low = Math.min(...ids); expect(A.lost[ids.indexOf(low)]).toBe(11); expect(parseInt(A.bus.join(""), 2)).toBe(low); } near(m.canMetres(1000, 250, 0.8), 55, 1e-9); expect(m.canMetres(125, 250, 0.8) > 500).toBe(true); });
});

describe("audio simulators", () => {
  it("pickup: the resonance is where the page says", () => { const f = 1 / (2 * Math.PI * Math.sqrt(3 * 7e-10)); near(f, 3473, 5); has("pickup-load", 0, {}, "3.4 kHz"); near(m.pickupGain(1, 3, 8000, 7e-10, 1e4), 10 / 18, 1e-3); has("pickup-load", 0, { load: 20 }, "no peak"); });
  it("op-amp: gain times bandwidth is fixed", () => { near(m.stageGain(3e3, 1000, 3e6, 1e9, 1), 1000 / Math.SQRT2, 1); has("opamp-gain", 0, { g: 1000 }, "to 3 kHz"); });
  it("clipping: a hard square has odd harmonics of 1/n; one side brings even ones", () => { const h = m.harmonics(1e4, "hard", 1); near(h[0], 4 / Math.PI, 0.001); near(h[2], 4 / Math.PI / 3, 0.002); near(h[1], 0, 1e-9); expect(m.harmonics(3, "one side", 0.5)[1] > 0.05).toBe(true); near(m.harmonics(0.9, "hard", 1)[2], 0, 1e-9); });
  it("hand-over: gone with bias, small with feedback", () => { near(m.kink(1.3, 0.7, 0), 1.3, 1e-6); near(m.kink(1.3, 0, 0), 0.6, 1e-6); near(m.kink(1.3, 0, 100), 1.3 - 0.7 / 101, 1e-6); near(m.kink(0.5, 0, 0), 0, 1e-6); });
  it("classes: 78.5% for B, 50% for A, 7.9% at a tenth", () => { near(m.classShare("B", 1, 0), Math.PI / 4, 1e-9); near(m.classShare("A", 1, 0), 0.5, 1e-9); near(m.classShare("B", 0.1, 0), 0.0785, 1e-4); expect(m.classShare("D", 1, 0) > 0.9).toBe(true); });
  it("filters: corners and teeth", () => { has("tone-filter", 0, { r: 10, c: 22 }, "723 Hz"); const p = SIMS["comb-delay"]({}, { ms: 1, mix: 100 })[0].points; near(p.reduce((a, q) => (Math.abs(q.x - 500) < Math.abs(a.x - 500) ? q : a)).y, -40, 1); near(p[0].y, 6.02, 0.01); });
  it("ladder: a quarter at the corner, and near whistling at feedback 4", () => { near(m.ladder(1, 0, 4), 0.25, 1e-9); expect(m.ladder(1, 3.9, 4) > 9).toBe(true); });
  it("envelope: full at the end of the attack, sustain later, gone at last", () => { near(m.envelope(0.1, 0.1, 0.2, 0.5, 0.3, 2), 1, 1e-9); near(m.envelope(2, 0.1, 0.2, 0.5, 0.3, 2), 0.5, 1e-6); expect(m.envelope(4, 0.1, 0.2, 0.5, 0.3, 2) < 1e-6).toBe(true); });
  it("Bessel functions, and FM with a root of 100 Hz", () => { near(m.bessel(0, 2.404826), 0, 1e-6); near(m.bessel(1, 2), 0.576725, 1e-6); near(Array.from({ length: 41 }, (_, n) => m.bessel(Math.abs(n - 20), 5) ** 2).reduce((a, b) => a + b), 1, 1e-9); has("fm-spectrum", 0, { fc: 300, fm: 200 }, "100 Hz"); has("fm-spectrum", 0, { fc: 200, fm: 280, i: 3 }, "no common root") ; });
  it("closed box: 12.8 litres give Q 0.71", () => { near(0.35 * Math.sqrt(1 + 40 / 12.84), 0.71, 0.001); near(m.boxLevel(1e5, 40, 0.5, 30, 10), 0, 0.01); near(m.boxLevel(80, 40, 0.35, 30, 10), 20 * Math.log10(0.7), 0.01); });
  it("crossovers: which sums are flat", () => { const S = (t, u, s = 1) => { const [L, H] = m.crossParts(t, u); return Math.hypot(L[0] + s * H[0], L[1] + s * H[1]); }; for (const u of [0.3, 1, 2.7]) { near(S("one part each", u), 1, 1e-12); near(S("four parts (Linkwitz-Riley)", u), 1, 1e-12); near(S("two parts (Linkwitz-Riley)", u, -1), 1, 1e-12); } near(S("two parts (Butterworth)", 1), 0, 1e-12); near(S("two parts (Butterworth)", 1, -1), Math.SQRT2, 1e-9); });
  it("safe time: 15 minutes at 100 dB, 8 hours at 85", () => { near(m.safeHours(100, "NIOSH, at work"), 0.25, 1e-9); near(m.safeHours(85, "NIOSH, at work"), 8, 1e-9); near(7 * m.safeHours(80, "WHO, leisure"), 40, 1e-9); });
});

describe("growth, arrays and hashing simulators", () => {
  it("growth: 17 minutes for a million squared; levels of a recurrence", () => { has("growth", 2, {}, "17 min"); has("growth", 3, {}, "age of the universe"); has("master-levels", 0, {}, "n · log n"); has("master-levels", 0, { a: 3 }, "n^1.58"); has("master-levels", 0, { a: 7, d: 2 }, "n^2.81"); has("master-levels", 0, { a: 1, b: 2, d: 1 }, "at the root: n"); has("master-levels", 0, { a: 1, b: 2, d: 0 }, "equal: log n"); });
  it("a growing array never copies more than g / (g - 1) for each append", () => { for (const g of [1.5, 2, 3]) for (const n of [50, 400, 3000]) expect(m.appendCopies(n, g).reduce((a, b) => a + b) <= (n * g) / (g - 1) + n * 0.3).toBe(true); expect(m.appendCopies(1025, 2).reduce((a, b) => a + b)).toBe(2047); });
  it("memory: near when small, far when large", () => { near(m.memoryStep(1e4, 90), 1, 1e-9); near(m.memoryStep(1e12, 90), 90, 0.1); });
  it("hash tables agree with the formulas, and any size works", () => { for (const k of ["linear probing", "double hashing", "chaining"]) { let s = 0; for (let j = 1; j <= 8; j++) { const L = m.fillTable(2048, 1434, k, rng(j)).looks; s += L.reduce((a, b) => a + b) / L.length / 8; } near(s, m.looksHit(0.7, k), 0.12); } near(m.looksMiss(0.9, "linear probing"), 50.5, 1e-9); near(m.looksMiss(0.9, "double hashing"), 10, 1e-9); for (const M of [96, 100, 105]) expect(m.fillTable(M, M - 1, "double hashing", rng(3)).slot.filter((v) => v >= 0).length).toBe(M - 1); });
  it("Bloom filter: under 1% with 10 bits and 7 functions", () => { near(m.bloom(10, 7), 0.0082, 1e-4); has("bloom-rate", 1, { goal: -3 }, "14.4 bits"); has("bloom-rate", 0, {}, "1.25 MB"); });
});

describe("trees, heaps and sorting simulators", () => {
  const depth = (t) => (t ? t.h : 0), order = (t) => (t ? [...order(t.l), t.k, ...order(t.r)] : []), even = (t) => !t || (Math.abs(depth(t.l) - depth(t.r)) < 2 && even(t.l) && even(t.r));
  it("AVL trees stay low and in order; plain ones do not", () => { const v = Array.from({ length: 1000 }, (_, i) => i); const a = m.searchTree(v, true); expect(a.h).toBe(10); expect(even(a)).toBe(true); same(order(a), v); expect(m.searchTree(v, false).h).toBe(1000); has("bst-shape", 0, { order: "sorted", n: 31 }, "height 30, best possible 4"); has("bst-shape", 0, { order: "zigzag", n: 31 }, "height 30"); });
  it("heaps give items in order", () => { const r = rng(2), v = Array.from({ length: 200 }, () => Math.floor(r() * 500)), h = m.heapify(v.slice()); same(v.map(() => m.heapPop(h)), v.slice().sort((a, b) => a - b)); has("heap-view", 1, { pops: 3 }, "taken out:"); });
  it("all six sorts sort, with the comparisons the page names", () => { const r = rng(4), v = Array.from({ length: 64 }, () => Math.floor(r() * 40)), s = v.slice().sort((a, b) => a - b); for (const k of ["insertion", "selection", "shell", "heap", "merge", "quick"]) same(m.sortTrace(v, k).frames.at(-1), s); expect(m.sortTrace(v, "selection").comparisons).toBe((64 * 63) / 2); expect(m.sortTrace(s, "insertion").comparisons).toBe(63); expect(m.sortTrace(v, "merge").comparisons <= 64 * 6).toBe(true); });
  it("the wall: 18.5 for a million, 7 for five items, 29 for twelve", () => { near(m.lgFact(1e6) / 1e6, 18.49, 0.01); near(m.lgFact(5), Math.log2(120), 1e-3); expect(Math.ceil(m.lgFact(12))).toBe(29); has("sort-cost", 0, { show: "merge" }, "18.7"); });
});

describe("graph simulators", () => {
  it("Dijkstra and A star agree on the cheapest way; breadth first has the fewest steps", () => { let n = 0; for (let seed = 1; seed <= 30; seed++) { const M = m.mazeMap(0.28, 5, seed), d = m.mapSearch(M, "Dijkstra"), a = m.mapSearch(M, "A star"), b = m.mapSearch(M, "breadth first"); expect(d.cost).toBe(a.cost); expect((d.cost === null) === (b.cost === null)).toBe(true); if (d.cost === null) continue; n++; for (const k of ["breadth first", "depth first", "greedy"]) expect(m.mapSearch(M, k).cost >= d.cost).toBe(true); for (const k of ["Dijkstra", "A star", "greedy", "depth first"]) expect(m.mapSearch(M, k).way.length >= b.way.length).toBe(true); expect(a.order.length <= d.order.length).toBe(true); for (const R of [d, a, b]) R.way.slice(1).forEach((v, i) => expect([1, M.W].includes(Math.abs(v - R.way[i]))).toBe(true)); } expect(n > 15).toBe(true); });
  it("Kruskal: n - 1 edges, as short as Prim's", () => { const r = rng(6), P = Array.from({ length: 40 }, () => [r(), r()]), K = m.kruskal(P).filter((e) => e.take), D = (i, j) => Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); expect(K.length).toBe(39); const inn = [0]; let L = 0; while (inn.length < 40) { let b = [9]; for (const i of inn) for (let j = 0; j < 40; j++) if (!inn.includes(j) && D(i, j) < b[0]) b = [D(i, j), j]; inn.push(b[1]); L += b[0]; } near(K.reduce((s, e) => s + e.d, 0), L, 1e-9); });
});

describe("dynamic programming and greedy simulators", () => {
  it("coins: 30 is three tens, and North American coins are kind to greed", () => { const a = m.coins([1, 10, 25], 60); expect(a.best[30]).toBe(3); expect(a.greedy[30]).toBe(6); has("coin-change", 2, { set: "1, 5, 10, 25", top: 200 }, "always right"); });
  it("edit distance: known pairs, and the way costs what it says", () => { expect(m.editTable("kitten", "sitting", 1, 1).D[6][7]).toBe(3); expect(m.editTable("intention", "execution", 1, 1).D[9][9]).toBe(5); expect(m.editTable("sunday", "saturday", 1, 1).D[6][8]).toBe(3); same(m.editTable("ab", "b", 1, 1).way, [[0, 0], [1, 0], [2, 1]]); });
  it("knapsack: as good as trying everything", () => { const r = rng(8), I = Array.from({ length: 9 }, () => [1 + Math.floor(r() * 9), 1 + Math.floor(r() * 20)]), { best, greedy } = m.pack(I, 30); for (const W of [5, 13, 22, 30]) { let b = 0; for (let s = 0; s < 512; s++) { let w = 0, v = 0; I.forEach((q, i) => { if (s >> i & 1) { w += q[0]; v += q[1]; } }); if (w <= W) b = Math.max(b, v); } expect(best[W]).toBe(b); expect(greedy[W] <= b).toBe(true); } });
  it("intervals: ends first is never beaten, the others sometimes", () => { const r = rng(9); let worse = 0; for (let k = 0; k < 200; k++) { const I = Array.from({ length: 8 }, () => { const s = r() * 10; return [s, s + 0.5 + r() * 4]; }); let b = 0; for (let s = 0; s < 256; s++) { const c = I.filter((_, i) => s >> i & 1).sort((x, y) => x[0] - y[0]); if (c.every((q, i) => !i || c[i - 1][1] <= q[0])) b = Math.max(b, c.length); } expect(m.chooseIntervals(I, "ends first").length).toBe(b); worse += m.chooseIntervals(I, "starts first").length < b; } expect(worse > 20).toBe(true); });
});

describe("string, chance and hard-problem simulators", () => {
  it("searching: KMP under two looks for each letter, the simple way much more on bad texts", () => { const t = new Array(2000).fill(0), p = [...new Array(29).fill(0), 1], [a, b] = m.searchLooks(t, p); expect(a > 29).toBe(true); expect(b <= 2).toBe(true); const r = rng(1), u = Array.from({ length: 3000 }, () => Math.floor(r() * 26)); expect(m.searchLooks(u, u.slice(100, 120))[2] < 0.2).toBe(true); });
  it("two choices beat one by far", () => { let a = 0, b = 0; for (let k = 1; k <= 5; k++) { a += m.fullestBin(16384, 1, rng(k)) / 5; b += m.fullestBin(16384, 2, rng(k)) / 5; } expect(a > 5.5 && b < 4.1).toBe(true); });
  it("formulas: few clauses easy, many impossible", () => { expect(m.satShare(10, 10, 3, 20, rng(1))).toBe(1); expect(m.satShare(10, 90, 3, 20, rng(1))).toBe(0); expect(m.satShare(3, 0, 3, 5, rng(1))).toBe(1); });
  it("tours: swaps only shorten, and reach the best for small cases", () => { let hit = 0; for (let k = 1; k <= 10; k++) { const r = rng(k), P = Array.from({ length: 7 }, () => [r(), r()]), t0 = [0, 1, 2, 3, 4, 5, 6], T = m.improveTour(P, t0, 500); expect(T.done).toBe(true); expect(m.tourLength(P, T.t) <= m.tourLength(P, t0) + 1e-12).toBe(true); same(T.t.slice().sort(), t0); let b = 9; const go = (a, rest) => { if (!rest.length) b = Math.min(b, m.tourLength(P, a)); rest.forEach((x, i) => go([...a, x], [...rest.slice(0, i), ...rest.slice(i + 1)])); }; go([0], [1, 2, 3, 4, 5, 6]); expect(m.tourLength(P, T.t) >= b - 1e-12).toBe(true); hit += m.tourLength(P, T.t) < b + 1e-9; } expect(hit >= 6).toBe(true); });
});
