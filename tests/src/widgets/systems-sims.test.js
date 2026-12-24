// tests/src/widgets/systems-sims.test.js
//
// The simulators behind operating systems, compilers and networking give
// known values, and those their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";
import * as m from "../../../src/widgets/sims/systems.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st)[i].label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };
const same = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

describe("scheduling simulators", () => {
  const J = [6, 2, 4].map((need) => ({ arrive: 0, need })), turn = (S, jobs) => mean(jobs.map((j, i) => S.end[i] - j.arrive));
  it("turnaround of the page's example: 8.7 and 6.7 ms", () => { near(turn(m.schedule(J, "first come", 3), J), 26 / 3, 1e-9); near(turn(m.schedule(J, "shortest first", 3), J), 20 / 3, 1e-9); });
  it("every policy gives each job what it needs, one at a time; shortest rest first is never beaten", () => { const r = rng(3); for (let k = 0; k < 40; k++) { const jobs = range(6, () => ({ arrive: Math.floor(r() * 12), need: 1 + Math.floor(r() * 9) })), T = {}; for (const p of ["first come", "shortest first", "shortest rest first", "in turns", "fair by virtual time"]) { const S = m.schedule(jobs, p, 2); T[p] = turn(S, jobs); jobs.forEach((j, i) => { near(S.runs.filter((q) => q[0] === i).reduce((a, q) => a + q[2] - q[1], 0), j.need, 1e-6); expect(S.first[i] >= j.arrive - 1e-9).toBe(true); }); S.runs.forEach((q, i) => expect(!i || q[1] >= S.runs[i - 1][2] - 1e-9).toBe(true)); } for (const p in T) expect(T["shortest rest first"] <= T[p] + 1e-6).toBe(true); } });
  it("nice 0 and nice 5 share 75 to 25; a sleeper does not catch up", () => { const w = m.niceWeight(5) / 1024; near(1 / (1 + w), 0.753, 0.002); const R = m.fairRun([0, 5, 0], 150, 1, 3000), a = R[1500], b = R.at(-1), d = [1, 2, 3].map((i) => b[i] - a[i]), W = [1024, m.niceWeight(5), 1024], S = W[0] + W[1] + W[2]; d.forEach((v, i) => near(v / 1500, W[i] / S, 0.01)); expect(R.at(-1)[3] < R.at(-1)[1] - 80).toBe(true); });
  it("Amdahl: 4.7 on 8 cores and 10 at most with 90%", () => { near(m.speedUp(8, 0.9, 0), 4.7, 0.01); near(m.speedUp(1e9, 0.9, 0), 10, 1e-6); expect(m.speedUp(100, 0.99, 0.001) < m.speedUp(30, 0.99, 0.001)).toBe(true); });
});

describe("memory, storage and waiting simulators", () => {
  it("lost updates: none with a lock or without switches, some otherwise", () => { expect(m.countTogether(200, 3, 0.3, true, rng(1))).toBe(600); expect(m.countTogether(200, 3, 0, false, rng(1))).toBe(600); const x = m.countTogether(200, 2, 0.3, false, rng(1)); expect(x < 400 && x >= 2).toBe(true); });
  it("Belady's example: FIFO 9 then 10, LRU 10 then 8, best 7 then 6", () => { same([3, 4].map((f) => m.faults(m.BELADY, f, "FIFO")), [9, 10]); same([3, 4].map((f) => m.faults(m.BELADY, f, "LRU")), [10, 8]); same([3, 4].map((f) => m.faults(m.BELADY, f, "best possible")), [7, 6]); });
  it("no policy beats the best possible; LRU never gets worse with more memory", () => { const r = rng(5), ref = range(600, () => Math.floor(r() ** 2 * 25)); let last = 1e9; for (const f of [2, 5, 9, 14, 20, 25]) { const o = m.faults(ref, f, "best possible"), l = m.faults(ref, f, "LRU"); for (const p of ["FIFO", "clock", "LRU"]) expect(m.faults(ref, f, p) >= o).toBe(true); expect(l <= last).toBe(true); last = l; } expect(m.faults(range(100, (i) => i % 10), 9, "LRU")).toBe(100); });
  it("a system call for each byte: 0.21 s for a megabyte", () => { near(1048576 / 1e6 / m.readSpeed(1, 200, 8), 0.21, 0.001); near(m.readSpeed(65536, 200, 8), 7809, 2); });
  it("TLB: 6 MB with small pages, 3 GB with large", () => { has("tlb-reach", 0, {}, "6.0 MB"); has("tlb-reach", 0, { page: "2 MB" }, "3.0 GB"); near(m.tlbTime(1e4, 4096, 1536, 30), 1, 1e-9); });
  it("pointers: 48 kB directly, then one, two, three reads, a little over 4 TB", () => { const f = (b) => m.pointerReads(b, 4096, 4); expect(f(49151)).toBe(0); expect(f(49152)).toBe(1); expect(f(49152 + 4194304)).toBe(2); expect(f(1e10)).toBe(3); expect(f(5e12)).toBe(Infinity); has("inode-reads", 0, {}, "4.4 TB"); });
  it("flash: more work the fuller the drive, never less than one write", () => { const w = [0.5, 0.7, 0.85].map((f) => m.writeAmp(f, 0.2, rng(2))); expect(w[0] >= 1 && w[0] < w[1] && w[1] < w[2] && w[2] > 2.5).toBe(true); });
  it("queues: twice at half load, ten times at 90%; the disk of the page", () => { near(m.queueTime(1, 0.5, 1), 2, 1e-9); near(m.queueTime(1, 0.9, 1), 10, 1e-9); near(m.queueTime(5, 0.75, 1), 20, 1e-9); near(m.queueTime(2.5, 0.375, 1), 4, 1e-9); });
  it("guessing addresses", () => { has("aslr-guess", 1, { bits: 16, fork: "addresses stay", n: 6 }, "100%"); has("aslr-guess", 1, { bits: 28, n: 6 }, "0.37%"); });
});

describe("compiler simulators", () => {
  it("one text, different trees and values", () => { const v = (t, r) => m.evalTree(m.exprTree(t, r)); expect(v("2 + 3 * 4", "usual")).toBe(14); expect(v("2 + 3 * 4", "plus binds tighter")).toBe(20); expect(v("10 - 4 - 3", "usual")).toBe(3); expect(v("10 - 4 - 3", "all alike, from the right")).toBe(9); expect(v("2 * 3 - 4 - 5", "usual")).toBe(-3); has("parse-tree", 2, {}, "(2 + (3 * 4)) = 14"); });
  it("loops: 8 sums are enough for latency 4 on two units", () => { expect(m.loopSteps(1, 4, 2, 1)).toBe(4); expect(m.loopSteps(8, 4, 2, 1)).toBe(0.5); expect(m.loopSteps(16, 4, 2, 1)).toBe(0.5); near(4 / m.loopSteps(8, 4, 2, 8), 64, 1e-9); });
  it("registers: no two living values share one; enough registers mean no spill", () => { const r = rng(7); for (let t = 0; t < 60; t++) { const R = range(14, () => { const s = Math.floor(r() * 20); return [s, s + 1 + Math.floor(r() * 9)]; }), need = Math.max(...R.map(([s]) => R.filter((q) => q[0] <= s && s < q[1]).length)); for (const k of [2, need, need + 1]) { const P = m.linearScan(R, k); R.forEach((a, i) => R.forEach((b, j) => { if (i < j && P[i] >= 0 && P[i] === P[j]) expect(a[1] <= b[0] || b[1] <= a[0]).toBe(true); })); if (k >= need) expect(P.includes(-1)).toBe(false); } } });
  it("collecting: half the time in the page's question, and less with more room", () => { near(m.gcShare(3, 2, 4), 0.5, 1e-9); expect(m.gcShare(5, 2, 1) < m.gcShare(2, 2, 1)).toBe(true); has("gc-heap", 2, {}, "600 MB"); });
  it("compiling pays from 1540 calls on", () => { near(m.runTime(1540, 0, 20), m.runTime(1540, 30, 0.5), 0.1); has("jit-warmup", 3, { n: 1 }, "interpret is best"); has("jit-warmup", 3, { n: 6 }, "good compiler is best"); });
});

describe("network simulators", () => {
  it("envelopes: 5% for full frames, 78 bytes around TCP on IPv4", () => { expect(m.headerBytes("IPv4", "TCP", "none")).toBe(78); near(1460 / 1538, 0.95, 0.002); expect(m.headerBytes("IPv4", "TCP", "WireGuard") - 78).toBe(60); expect(m.headerBytes("IPv6", "TCP", "WireGuard") - m.headerBytes("IPv6", "TCP", "none")).toBe(80); });
  it("switches: 2048 and 65,536 servers with 64 ports", () => { expect(m.clos(64, 2, 1)).toBe(2048); expect(m.clos(64, 3, 1)).toBe(65536); });
  it("address blocks", () => { has("subnet-map", 1, { p: 26, h: 77 }, "192.168.1.64/26"); has("subnet-map", 1, { p: 26, h: 77 }, ".127"); has("subnet-map", 0, { p: 24 }, "1 network of 256, 254"); has("subnet-map", 2, { p: 26, h: 127 }, "everyone"); });
  it("counting to infinity, and not with the rule", () => { const D = m.distanceVector(4, false, 16); expect(D.length > 12).toBe(true); expect(D.at(-1).every((v) => v === 16)).toBe(true); expect(D[1][0]).toBe(3); expect(m.distanceVector(4, true, 16).length <= 5).toBe(true); });
  it("TCP: 5.8 Mb/s through 64 kB at 90 ms, 16 Mb/s at one loss in 10,000", () => { near((65535 * 8) / 0.09 / 1e6, 5.8, 0.03); near(m.mathis(90, 1e-4), 15.8, 0.1); near(m.mathis(90, 1e-3), 5, 0.05); has("tcp-ceiling", 3, { bw: 2, w: 5, p: -5 }, "the line"); });
  it("one sender: a deep queue keeps the line full and the delay long", () => { const a = m.senderRun("Reno", 5, 50, 1, 60), b = m.senderRun("Reno", 5, 50, 0.1, 60), c = m.senderRun("delay-based", 5, 50, 3, 60), d = m.senderRun("Reno", 5, 50, 3, 60); expect(a.used > 0.97 && b.used < a.used).toBe(true); near(b.used, 0.8, 0.08); expect(mean(c.delay) < 60 && mean(d.delay) > 90 && c.used > 0.95).toBe(true); });
  it("two senders end up equal, whatever they begin with", () => { const P = m.fairTrace(95, 2, 0.5, 1).slice(-100); near(mean(P.map((p) => p[0])), mean(P.map((p) => p[1])), 0.5); const Q = m.fairTrace(50, 50, 0.5, 3).slice(-100); expect(mean(Q.map((p) => p[0])) > 2 * mean(Q.map((p) => p[1]))).toBe(true); });
  it("first byte from Sydney: 900 and 460 ms", () => { has("first-byte", 0, { at: 220 }, "900 ms"); has("first-byte", 2, { at: 220 }, "460 ms"); });
  it("streams: the same without loss, better with", () => { const [a, b] = m.streamTimes(20, 10, 30, 0, rng(1)); near(a, b, 1e-9); const T = range(50, (i) => m.streamTimes(20, 10, 30, 0.05, rng(i + 1))); expect(mean(T.map((t) => t[0])) > mean(T.map((t) => t[1])) + 0.3).toBe(true); });
  it("names: 5/6 from memory", () => { near(m.cacheHits(60, 300), 5 / 6, 1e-9); });
  it("Wi-Fi: one alone never collides; shares fall slowly", () => { const a = m.airShare(1, 16, 1500, 110), b = m.airShare(40, 16, 1500, 110); near(a.collide, 0, 1e-9); near(a.share, 1500 / (1610 + 7.5 * 9), 0.01); expect(b.share < a.share && b.share > 0.4 && b.collide > 0.3).toBe(true); });
  it("Wi-Fi: farther and through walls is slower; 2.4 GHz reaches farther", () => { expect(m.linkRate(2, 5, 80, 2, 0) > m.linkRate(20, 5, 80, 2, 0)).toBe(true); expect(m.linkRate(40, 5, 80, 2, 2)).toBe(0); expect(m.linkRate(40, 2.4, 20, 2, 2) > 0).toBe(true); });
  it("passwords: eight small letters under six hours", () => { near(26 ** 8 / 1e7 / 3600, 5.8, 0.05); has("password-time", 1, { set: "words from a list of 7776", rate: 7, n: 5 }, "45,000 years"); });
  it("hijack: no one is fooled when all check, and valley-free routes reach everyone", () => { const N = m.makeNet(8, 80, rng(4)); expect(m.hijack(N, 20, 50, () => true)).toBe(0); const f = m.hijack(N, 20, 50, () => false); expect(f > 0 && f < 1).toBe(true); for (const [a, b] of [[20, 50], [30, 9], [70, 71]]) near(m.hijack(N, a, b, () => false) + m.hijack(N, b, a, () => false), 1, 1e-9); });
  it("a full modem queue: 0.41 s", () => { has("bufferbloat", 1, { q: 256, up: 5, idle: 5 }, "410 ms"); });
});
