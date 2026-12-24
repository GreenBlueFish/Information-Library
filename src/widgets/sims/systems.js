// src/widgets/sims/systems.js
//
// Simulators for operating systems, compilers and computer networking.
// Pure functions (config, state) -> PlotSeries[], deterministic for a seed.

import { num, str, rng } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
const log10 = Math.log10, log2 = Math.log2, sum = (a) => a.reduce((x, y) => x + y, 0), mean = (a) => sum(a) / a.length;
const path = (label, xs, ys) => ({ label, points: xs.map((x, i) => ({ x, y: ys[i] })) });
/** Separate line segments, each [x1, y1, x2, y2]. */
const segs = (label, S) => ({ label, points: S.flatMap(([a, b, c, d]) => [{ x: a, y: b, move: true }, { x: c, y: d }]) });
/** Points marked with crosses of half width w and half height h. */
const marks = (label, P, w, h) => segs(label, P.flatMap(([x, y]) => [[x - w, y, x + w, y], [x, y - h, x, y + h]]));
/** Outlined boxes, each [x, y, width, height]. */
const boxes = (label, B) => ({ label, points: B.flatMap(([x, y, w, h]) => [{ x, y, move: true }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }]) });
/** The part of a curve between two heights. */
const within = (label, xs, ys, lo, hi) => { const points = []; let open = false; xs.forEach((x, i) => { const ok = ys[i] >= lo && ys[i] <= hi; if (ok) points.push(open ? { x, y: ys[i] } : { x, y: ys[i], move: true }); open = ok; }); return { label, points }; };
const keep = (S) => S.filter((s) => s.points.length);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (s, c, k, d) => Math.round(num(s, c, k, d));
const seeded = (s, c, base) => rng(base + 101 * int(s, c, "seed", 1));
const fig = (v, n = 2) => Number(v.toPrecision(n)).toLocaleString("en-CA");

// --- Operating systems ------------------------------------------------------

/** Reading in pieces of `bytes`: MB/s when a call costs `ns` and copying runs at `gb` GB/s. */
export const readSpeed = (bytes, ns, gb) => (bytes / (ns + bytes / gb)) * 1000;
export function syscallBatch(config, state) {
  const c = num(state, config, "cost", 200), g = num(state, config, "copy", 8), n = int(state, config, "n", 12), x = lin(0, 22, 221), y = readSpeed(2 ** n, c, g), size = n >= 20 ? `${2 ** (n - 20)} MB` : n >= 10 ? `${2 ** (n - 10)} kB` : `${2 ** n} bytes`;
  return [within("speed", x, x.map((k) => log10(readSpeed(2 ** k, c, g))), 0, 4.6), marks(`${size} at a time: ${fig(y)} MB/s, ${((100 * c) / (c + 2 ** n / g)).toFixed(0)}% of it spent on calls`, [[n, clamp(log10(y), 0, 4.6)]], 0.35, 0.12)];
}
/** Run jobs [{ arrive, need }] under a policy. Returns { runs: [job, from, to], end: [] , first: [] }. */
export function schedule(jobs, policy, q, sw = 0) {
  const n = jobs.length, left = jobs.map((j) => j.need), end = new Array(n), first = new Array(n), runs = [], v = new Array(n).fill(null); let t = 0, last = -1, queue = [], seen = 0;
  const admit = () => { for (const i of range(n, (k) => k).sort((a, b) => jobs[a].arrive - jobs[b].arrive || a - b).slice(seen)) { if (jobs[i].arrive > t + 1e-9) break; seen++; queue.push(i); const live = queue.filter((k) => v[k] !== null).map((k) => v[k]); v[i] = live.length ? Math.min(...live) : last >= 0 && v[last] !== null ? v[last] : 0; } };
  while (end.filter((e) => e !== undefined).length < n) {
    admit(); if (!queue.length) { t = Math.min(...jobs.filter((_, i) => end[i] === undefined && !queue.includes(i)).map((j) => j.arrive)); continue; }
    const key = { "shortest first": (i) => jobs[i].need, "shortest rest first": (i) => left[i], "fair by virtual time": (i) => v[i] }[policy]; let k = 0; if (key) for (let j = 1; j < queue.length; j++) if (key(queue[j]) < key(queue[k]) - 1e-9) k = j;
    const i = queue.splice(k, 1)[0]; if (last !== i && last >= 0) t += sw; first[i] ??= t; const next = Math.min(Infinity, ...jobs.filter((j) => j.arrive > t + 1e-9).map((j) => j.arrive)), slice = policy === "in turns" || policy === "fair by virtual time" ? q : Infinity, run = Math.min(left[i], slice, policy === "shortest rest first" ? Math.max(1e-6, next - t) : Infinity);
    const r = runs.at(-1); if (r && r[0] === i && Math.abs(r[2] - t) < 1e-9) r[2] = t + run; else runs.push([i, t, t + run]); t += run; left[i] -= run; v[i] += run; last = i; admit(); if (left[i] > 1e-9) queue.push(i); else end[i] = t;
  }
  return { runs, end, first };
}
export function schedGantt(config, state) {
  const r = seeded(state, config, 5), n = int(state, config, "n", 5); let at = 0; const jobs = range(n, (i) => { const j = { arrive: at, need: 1 + Math.floor((i === 0 ? 0.75 : r() ** 1.6) * 16) }; at += Math.floor(r() * 4); return j; }), S = schedule(jobs, str(state, config, "policy", "first come"), num(state, config, "q", 3), num(state, config, "sw", 0)), turn = mean(jobs.map((j, i) => S.end[i] - j.arrive)), resp = mean(jobs.map((j, i) => S.first[i] - j.arrive));
  return [boxes(`runs. Average turnaround ${turn.toFixed(1)} ms`, S.runs.map(([i, a, b]) => [a, n - i - 0.3, b - a, 0.6])), segs(`from arrival to end. First run after ${resp.toFixed(1)} ms on average`, jobs.map((j, i) => [j.arrive, n - i, S.end[i], n - i]))];
}
export const niceWeight = (n) => 1024 / 1.25 ** n;
/** Virtual-time scheduler with three threads, C asleep until s. Returns received time per thread at each slice. */
export function fairRun(nice, s, q, T) { const w = nice.map(niceWeight), v = [0, 0, 0], got = [0, 0, 0], out = [[0, 0, 0, 0]]; let awake = s <= 0; for (let t = 0; t < T - 1e-9; t += q) { if (!awake && t >= s) { awake = true; v[2] = Math.min(v[0], v[1]); } const on = awake ? [0, 1, 2] : [0, 1], i = on.reduce((a, b) => (v[b] < v[a] - 1e-9 ? b : a)); got[i] += q; v[i] += (q * 1024) / w[i]; out.push([t + q, ...got]); } return out; }
export function fairShare(config, state) {
  const nice = ["a", "b", "c"].map((k, i) => int(state, config, k, [0, 5, 0][i])), s = num(state, config, "s", 60), q = num(state, config, "q", 3), R = fairRun(nice, s, q, 300), w = nice.map(niceWeight), W = sum(w), x = R.map((p) => p[0]); return ["A", "B", "C"].map((k, i) => path(`${k}: ${((100 * w[i]) / W).toFixed(0)}% ${i === 2 && s > 0 ? "once awake" : "when all run"}`, x, R.map((p) => p[i + 1])));
}
/** Speed-up on n cores: p shared, k cost of each pair talking. */
export const speedUp = (n, p, k) => n / (1 + (1 - p) * (n - 1) + k * n * (n - 1));
export function coreSpeedup(config, state) {
  const p = num(state, config, "p", 95) / 100, k = num(state, config, "k", 0) / 1e6, n = int(state, config, "n", 16), x = range(128, (i) => i + 1), y = x.map((c) => speedUp(c, p, k)), best = y.indexOf(Math.max(...y)); return keep([path(`${n} cores: ${speedUp(n, p, k).toFixed(1)} times`, x, y), p < 1 ? path(`never more than ${fig(1 / (1 - p), 3)}`, [1, 128], [Math.min(1 / (1 - p), 128), Math.min(1 / (1 - p), 128)]) : segs("", []), marks("your cores", [[n, speedUp(n, p, k)]], 2, Math.max(...y) * 0.03), k > 0 && best < 127 ? marks(`best with ${best + 1}`, [[best + 1, y[best]]], 1.2, Math.max(...y) * 0.02) : segs("", [])]);
}
/** Threads that each add 1 n times by load, add, store; p: chance of a switch after each step. */
export function countTogether(n, k, p, lock, r) { let x = 0, holder = -1, i = 0, steps = 0; const done = new Array(k).fill(0), at = new Array(k).fill(0), reg = new Array(k).fill(0), alive = () => range(k, (j) => j).filter((j) => done[j] < n); while (alive().length && steps++ < 200000) { if (done[i] >= n) { i = alive()[0]; continue; } if (lock && holder >= 0 && holder !== i) { i = holder; continue; } if (at[i] === 0) { if (lock) holder = i; reg[i] = x; } else if (at[i] === 1) reg[i]++; else { x = reg[i]; done[i]++; holder = -1; } at[i] = (at[i] + 1) % 3; if (r() < p) { const o = alive().filter((j) => j !== i); if (o.length) i = o[Math.floor(r() * o.length)]; } } return x; }
export function lostUpdates(config, state) {
  const p = num(state, config, "p", 10) / 100, k = int(state, config, "k", 2), lock = str(state, config, "lock", "no") === "yes", s0 = int(state, config, "seed", 1), x = [1, ...range(20, (i) => 10 * (i + 1))], y = x.map((n) => countTogether(n, k, p, lock, rng(s0 * 131 + n))), lost = 1 - y.at(-1) / (200 * k); return [path("it should be", x, x.map((n) => n * k)), path(`it is: ${(100 * lost).toFixed(0)}% lost`, x, y)];
}
export const tlbTime = (bytes, page, n, walk) => { const cache = [[48e3, 1], [2e6, 4], [32e6, 14]]; let left = 1, t = 0; for (const [s, ns] of cache) { const here = Math.max(0, Math.min(1, s / bytes) - (1 - left)); t += here * ns; left -= here; } return t + left * 90 + walk * Math.max(0, 1 - (n * page) / bytes); };
export function tlbReach(config, state) {
  const big = str(state, config, "page", "4 kB") === "2 MB", n = num(state, config, "n", 1536), w = num(state, config, "walk", 30), P = big ? 2 ** 21 : 4096, x = lin(4, 11, 300), reach = n * P; return [path(`with ${big ? "2 MB" : "4 kB"} pages, reach ${reach >= 1e9 ? `${(reach / 2 ** 30).toFixed(1)} GB` : `${(reach / 2 ** 20).toFixed(1)} MB`}`, x, x.map((l) => tlbTime(10 ** l, P, n, w))), path("if addresses cost nothing", x, x.map((l) => tlbTime(10 ** l, P, n, 0))), segs("end of the reach", [[clamp(log10(reach), 4, 11), 0, clamp(log10(reach), 4, 11), 120]])];
}
/** Page faults of a reference string with f frames. */
export function faults(ref, f, policy) {
  const mem = [], used = new Map(), mark = new Map(); let n = 0, hand = 0;
  ref.forEach((p, t) => { if (mem.includes(p)) { used.set(p, t); mark.set(p, true); return; } n++; if (mem.length < f) mem.push(p); else { let k = 0; if (policy === "FIFO") { k = hand; hand = (hand + 1) % f; } else if (policy === "clock") { while (mark.get(mem[hand])) { mark.set(mem[hand], false); hand = (hand + 1) % f; } k = hand; hand = (hand + 1) % f; } else { const score = (q) => { if (policy === "LRU") return -used.get(q); const i = ref.indexOf(q, t); return i < 0 ? Infinity : i; }; for (let j = 1; j < f; j++) if (score(mem[j]) > score(mem[k])) k = j; } mem[k] = p; } used.set(p, t); mark.set(p, true); });
  return n;
}
export const BELADY = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
export function pageReplace(config, state) {
  const kind = str(state, config, "kind", "works in one place at a time"), N = int(state, config, "pages", 30), r = seeded(state, config, 17), ref = kind.startsWith("Belady") ? BELADY : kind.startsWith("runs") ? range(1200, (i) => i % N) : range(1200, (i) => (kind.startsWith("jumps") || r() < 0.05 ? Math.floor(r() * N) : (Math.floor(i / 150) * 7 + Math.floor(r() * Math.max(2, N / 5))) % N)), F = kind.startsWith("Belady") ? [1, 2, 3, 4, 5] : range(Math.min(N, 24), (i) => Math.max(1, Math.round(((i + 1) * N) / Math.min(N, 24)))), y = (p) => F.map((f) => (100 * faults(ref, f, p)) / ref.length); return ["FIFO", "clock", "LRU", "best possible"].map((p) => path(p, F, y(p)));
}
/** Reads before the data at byte `at`: 12 direct pointers, then trees one to three levels deep. */
export const pointerReads = (at, bs, ptr) => { let b = Math.floor(at / bs) - 12; const k = bs / ptr; if (b < 0) return 0; for (let d = 1; d <= 3; d++) { if (b < k ** d) return d; b -= k ** d; } return Infinity; };
export function inodeReads(config, state) {
  const bs = 1024 * parseInt(str(state, config, "bs", "4 kB"), 10), ptr = Number(str(state, config, "ptr", "4")), at = num(state, config, "at", 8), x = lin(0, 13.5, 400), k = bs / ptr, max = (12 + k + k * k + k ** 3) * bs, d = pointerReads(10 ** at, bs, ptr), y = x.map((l) => pointerReads(10 ** l, bs, ptr)), size = max >= 1e12 ? `${fig(max / 1e12)} TB` : `${fig(max / 1e9)} GB`; return [within(`largest file ${size}`, x, y, 0, 3), marks(Number.isFinite(d) ? `your byte: ${d} extra read${d === 1 ? "" : "s"}` : "your byte is out of reach", [[at, Number.isFinite(d) ? d : 3.6]], 0.25, 0.12)];
}
/** Write amplification of flash with greedy cleaning. fill: share of pages holding live data; hot: share of writes that go to a fifth of it. */
export function writeAmp(fill, hot, r, B = 64, P = 32) {
  const L = Math.floor(fill * B * P), where = new Array(L).fill(-1), live = new Array(B).fill(0), page = range(B, () => new Array(P).fill(-1)), free = range(B, (i) => i); let cur = free.pop(), pos = 0, real = 0;
  const put = (l) => { if (pos === P) { cur = free.pop(); pos = 0; } if (where[l] >= 0) live[Math.floor(where[l] / P)]--; page[cur][pos] = l; where[l] = cur * P + pos++; live[cur]++; real++; };
  const clean = () => { while (free.length < 2) { let k = -1; for (let b = 0; b < B; b++) if (b !== cur && !free.includes(b) && (k < 0 || live[b] < live[k])) k = b; const move = page[k].filter((l, i) => l >= 0 && where[l] === k * P + i); for (const l of move) put(l); live[k] = 0; page[k].fill(-1); free.push(k); } };
  for (let l = 0; l < L; l++) { put(l); clean(); } const pick = () => (r() < hot ? Math.floor(r() * L * 0.2) : Math.floor(L * 0.2 + r() * L * 0.8)); for (let i = 0; i < 4 * B * P; i++) { put(pick()); clean(); } real = 0; const N = 4 * B * P; for (let i = 0; i < N; i++) { put(pick()); clean(); } return real / N;
}
export function writeAmplify(config, state) {
  const op = num(state, config, "op", 80), hot = num(state, config, "hot", 20) / 100, s = int(state, config, "seed", 1), x = [40, 50, 60, 65, 70, 75, 80, 84, 87, 90], y = x.map((f) => writeAmp(f / 100, hot, rng(s * 77 + f))), v = writeAmp(Math.min(op, 90) / 100, hot, rng(s * 77 + op)); return [within("greedy cleaning, a small drive", x, y, 0, 12), marks(`${Math.min(op, 90)}% full: ${v.toFixed(1)} real writes for each`, [[Math.min(op, 90), Math.min(12, v)]], 1.2, 0.3), segs("no extra work", [[40, 1, 95, 1]])];
}
/** Mean time in a single-server queue (Pollaczek and Khinchine). */
export const queueTime = (s, rho, c2) => s * (1 + (rho / (1 - rho)) * ((1 + c2) / 2));
export function queueDelay(config, state) {
  const s = num(state, config, "s", 1), k = str(state, config, "v", "random"), c = { "all alike": 0, random: 1, "a few very long": 10 }[k], at = num(state, config, "at", 80) / 100, x = lin(0, 99, 200), t = queueTime(s, at, c); return [within(k, x, x.map((p) => queueTime(s, p / 100, c)), 0, 40), within("all alike", x, x.map((p) => queueTime(s, p / 100, 0)), 0, 40), marks(`${(100 * at).toFixed(0)}% busy: ${fig(t)} ms, ${fig(t / s)} times the work itself`, [[100 * at, Math.min(40, t)]], 1.5, 1)];
}
export function vmExits(config, state) {
  const c = num(state, config, "cost", 1.2), b = num(state, config, "batch", 1), n = num(state, config, "n", 4), f = (l, k) => 100 / (1 + ((10 ** l / k) * c) / 1e6), x = lin(2, 7, 200); return keep([path("one request for each exit", x, x.map((l) => f(l, 1))), b > 1 ? path(`${b} in each exit`, x, x.map((l) => f(l, b))) : segs("", []), marks(`${fig(10 ** n)} requests a second: ${f(n, b).toFixed(0)}% left`, [[n, f(n, b)]], 0.12, 3)]);
}
export function aslrGuess(config, state) {
  const b = int(state, config, "bits", 28), again = str(state, config, "fork", "all new") === "all new", n = num(state, config, "n", 6), P = (t) => (again ? 1 - Math.exp(t * Math.log1p(-(2 ** -b))) : Math.min(1, t / 2 ** b)), x = lin(0, 12, 300), v = P(10 ** n); return [path(again ? "addresses drawn anew each time" : "addresses stay the same", x, x.map((l) => 100 * P(10 ** l))), marks(`${fig(10 ** n)} tries: ${100 * v >= 0.01 ? `${fig(100 * v)}%` : `1 in ${fig(1 / v)}`}`, [[n, 100 * v]], 0.25, 3)];
}

// --- Compilers --------------------------------------------------------------

const PREC = { usual: { "+": 1, "-": 1, "*": 2 }, "plus binds tighter": { "+": 2, "-": 2, "*": 1 }, "all alike, from the left": { "+": 1, "-": 1, "*": 1 }, "all alike, from the right": { "+": 1, "-": 1, "*": 1 } };
/** Tree of a text of numbers and signs. Nodes { v } or { op, l, r }, each with its place `at`. */
export function exprTree(text, rule) { const t = text.split(" "), P = PREC[rule], right = rule.endsWith("right"); const go = (a, b) => { if (a === b) return { v: Number(t[a]), at: a }; let k = -1; for (let i = a + 1; i < b; i += 2) if (k < 0 || P[t[i]] < P[t[k]] || (P[t[i]] === P[t[k]] && !right)) k = i; return { op: t[k], at: k, l: go(a, k - 1), r: go(k + 1, b) }; }; return go(0, t.length - 1); }
export const evalTree = (n) => (n.op ? { "+": (a, b) => a + b, "-": (a, b) => a - b, "*": (a, b) => a * b }[n.op](evalTree(n.l), evalTree(n.r)) : n.v);
const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
/** Strokes for a whole number or a sign, centred at (x, y). */
function glyph(c, x, y, w, h) { if (c === "+") return [[x - w, y, x + w, y], [x, y - h / 3, x, y + h / 3]]; if (c === "-") return [[x - w, y, x + w, y]]; if (c === "*") return [[x - w * 0.8, y - h / 3.4, x + w * 0.8, y + h / 3.4], [x - w * 0.8, y + h / 3.4, x + w * 0.8, y - h / 3.4]]; const s = String(c), W = s.length * w + (s.length - 1) * w * 0.45; return [...s].flatMap((d, k) => { const a = x - W / 2 + k * w * 1.45, b = a + w, t = y + h / 2, u = y - h / 2, S = { a: [a, t, b, t], b: [b, t, b, y], c: [b, y, b, u], d: [a, u, b, u], e: [a, y, a, u], f: [a, t, a, y], g: [a, y, b, y] }; return [...SEG[d]].map((q) => S[q]); }); }
export function parseTree(config, state) {
  const text = str(state, config, "text", "2 + 3 * 4"), rule = str(state, config, "rule", "usual"), root = exprTree(text, rule), E = [], N = [], O = [], show = (n) => (n.op ? `(${show(n.l)} ${n.op} ${show(n.r)})` : String(n.v)), go = (n, d) => { (n.op ? O : N).push(...glyph(n.op ?? n.v, n.at, -d, 0.2, 0.34)); for (const c of n.op ? [n.l, n.r] : []) { E.push([n.at, -d - 0.24, c.at, -d - 0.76]); go(c, d + 1); } }; go(root, 0); const pad = [[-0.5, 0.4], [text.split(" ").length - 0.5, Math.min(...E.map((e) => e[3])) - 0.7]].map(([x, y]) => ({ x, y, move: true })); return [{ label: "belongs to", points: [...pad, ...segs("", E).points] }, segs("numbers", N), segs(`${show(root)} = ${evalTree(root)}`, O)];
}
/** Steps for each number of a sum: u sums at once, `lat` steps for each addition, `ports` begun in each step, `width` numbers together. */
export const loopSteps = (u, lat, ports, width) => Math.max(lat / u, 1 / ports) / width;
export function loopSpeed(config, state) {
  const L = num(state, config, "lat", 4), p = num(state, config, "ports", 2), w = Number(str(state, config, "width", "1")), u = int(state, config, "u", 1), x = range(16, (i) => i + 1), v = loopSteps(u, L, p, w); return [path("your loop", x, x.map((k) => loopSteps(k, L, p, w))), path("the limit of the hardware", [1, 16], [1 / p / w, 1 / p / w]), marks(`${u} sum${u === 1 ? "" : "s"}: ${fig(v)} steps, ${fig(loopSteps(1, L, p, 1) / v)} times faster than the simple loop. Enough: ${L * p}`, [[u, v]], 0.3, 0.15)];
}
/** Linear scan over ranges [start, end] with k registers, spilling whatever ends last. Returns a register or -1. */
export function linearScan(R, k) { const place = new Array(R.length).fill(-1), free = range(k, (i) => i); let act = []; for (const i of range(R.length, (j) => j).sort((a, b) => R[a][0] - R[b][0] || a - b)) { act = act.filter((j) => { if (R[j][1] <= R[i][0]) { free.push(place[j]); return false; } return true; }); if (free.length) { free.sort((a, b) => a - b); place[i] = free.shift(); act.push(i); } else { const far = act.reduce((a, b) => (R[b][1] > R[a][1] ? b : a)); if (R[far][1] > R[i][1]) { place[i] = place[far]; place[far] = -1; act = act.filter((j) => j !== far); act.push(i); } } } return place; }
export function liveRanges(config, state) {
  const n = int(state, config, "n", 10), k = int(state, config, "k", 4), len = num(state, config, "len", 8), r = seeded(state, config, 23), R = range(n, (i) => { const s = Math.floor((i * 24) / n + r() * 3); return [s, s + 1 + Math.floor(r() * len * 1.5)]; }), P = linearScan(R, k), need = Math.max(...R.map(([s]) => R.filter((q) => q[0] <= s && s < q[1]).length)), bar = (f) => R.map(([a, b], i) => [a, n - i - 0.32, b - a, 0.64]).filter((_, i) => f(P[i])), spilled = P.filter((p) => p < 0).length; return keep([boxes(`in a register. At most ${need} are alive at once`, bar((p) => p >= 0)), segs("which register", R.flatMap(([a, b], i) => (P[i] >= 0 ? glyph(P[i], (a + b) / 2, n - i, 0.28, 0.4) : []))), boxes(`in memory: ${spilled}`, bar((p) => p < 0))]);
}
/** Share of time spent marking when the program waits: heap h times the living, c GB/s marked, a GB/s asked for. */
export const gcShare = (h, c, a) => { const work = a / (h - 1) / c; return work / (1 + work); };
export function gcCost(config, state) {
  const c = num(state, config, "c", 2), a = num(state, config, "a", 1), h = num(state, config, "h", 2), x = lin(1.05, 8, 300); return [path("time spent marking", x, x.map((v) => 100 * gcShare(v, c, a))), marks(`heap ${h.toFixed(1)} times what is alive: ${(100 * gcShare(h, c, a)).toFixed(0)}%`, [[h, 100 * gcShare(h, c, a)]], 0.15, 3)];
}
export function gcHeap(config, state) {
  const young = str(state, config, "kind", "whole heap") !== "whole heap", L = num(state, config, "live", 50), a = num(state, config, "rate", 300), room = num(state, config, "room", 2), T = 2, x = [0], y = [L], stops = []; let t = 0, old = L; const cap = L * room, nursery = Math.max(2, Math.min(32, (cap - L) / 2));
  while (t < T && x.length < 4000) { if (young) { const dt = nursery / a; t += dt; if (t > T) break; x.push(t, t); old += nursery * 0.04; y.push(y.at(-1) + nursery, old); if (old + nursery > cap) { stops.push([t, old]); old = L; x.push(t); y.push(L); } } else { const dt = (cap - L) / a; t += dt; if (t > T) { x.push(T); y.push(L + a * (T - t + dt)); break; } x.push(t, t); y.push(cap, L); stops.push([t, cap]); } }
  const marked = stops.length * L + (young ? sum(range(Math.floor((T * a) / nursery), () => nursery * 0.04)) : 0); return keep([{ label: "heap", points: [{ x: 0, y: 0, move: true }, { x: 0, y: L, move: true }, ...x.slice(1).map((v, i) => ({ x: v, y: y[i + 1] }))] }, path("really in use", [0, T], [L, L]), marks(`full rounds: ${stops.length}. Marked or copied in all: ${fig(marked)} MB`, stops.slice(0, 200), 0.012, Math.max(4, cap * 0.03))]);
}
/** Total ms for `calls` with [setup ms, us each]. */
export const runTime = (calls, setup, us) => setup + (calls * us) / 1000;
export function jitWarmup(config, state) {
  const w = num(state, config, "work", 20), b = num(state, config, "base", 0.5), o = num(state, config, "opt", 30), g = num(state, config, "gain", 40), n = num(state, config, "n", 4), W = [["interpret", 0, w], ["quick compiler", b, w / Math.min(6, g)], ["good compiler", o, w / g]], x = lin(0, 7, 200), at = W.map(([, s, u]) => runTime(10 ** n, s, u)), k = at.indexOf(Math.min(...at)); return [...W.map(([name, s, u]) => within(name, x, x.map((l) => log10(runTime(10 ** l, s, u))), -3, 6)), marks(`${fig(10 ** n)} calls: ${W[k][0]} is best, ${fig(at[k])} ms`, [[n, log10(at[k])]], 0.15, 0.2)];
}

// --- Networking -------------------------------------------------------------

/** Bytes on the wire around n bytes of data in one Ethernet frame. */
export function headerBytes(ipv, tr, tun) { const ip = ipv === "IPv6" ? 40 : 20; return ip + { TCP: 20, UDP: 8, QUIC: 8 + 30 }[tr] + (tun === "WireGuard" ? ip + 8 + 32 : tun === "VXLAN" ? ip + 8 + 8 + 14 : 0) + 38; }
export function headerShare(config, state) {
  const v = str(state, config, "ipv", "IPv4"), t = str(state, config, "tr", "TCP"), u = str(state, config, "tun", "none"), n = int(state, config, "n", 1200), h = headerBytes(v, t, u), pad = (d) => Math.max(d + h, 84), max = 1500 - (h - 38), x = lin(1, max, 300), f = (d) => (100 * d) / pad(d), m = Math.min(n, max); return [path(`${h} bytes around each packet`, x, x.map(f)), marks(`${m} bytes: ${f(m).toFixed(0)}% is yours${n > max ? `. More than ${max} do not fit` : ""}`, [[m, f(m)]], 25, 3)];
}
export const clos = (k, tiers, over) => { const down = Math.floor((k * over) / (1 + over)); return tiers === 2 ? k * down : ((k * k) / 2) * down; };
export function leafSpine(config, state) {
  const t = Number(str(state, config, "t", "2")), o = num(state, config, "over", 1), k = int(state, config, "k", 64), x = range(31, (i) => 8 + 4 * i), v = clos(k, t, o); return [path(`${t} tiers`, x, x.map((p) => log10(clos(p, t, o)))), marks(`${k} ports: ${v.toLocaleString("en-CA")} servers, ${o === 1 ? "no bottleneck" : `each can count on 1/${o} of its speed`}`, [[k, log10(v)]], 2, 0.06)];
}
/** Blocks of a /24 cut into prefixes of length p, and the one with host number h. */
export function subnetMap(config, state) {
  const p = int(state, config, "p", 26), h = int(state, config, "h", 77), size = 2 ** (32 - p), k = Math.floor(h / size), net = k * size, last = net + size - 1, role = h === net ? "the name of the network" : h === last ? "the address for everyone" : "a machine"; return [boxes(`${256 / size} network${size === 256 ? "" : "s"} of ${size}, ${size - 2} for machines`, range(256 / size, (i) => [i * size, 0, size, 1])), boxes(`yours: 192.168.1.${net}/${p}, last address .${last}`, [[net, 1.2, size, 0.6]]), segs(`.${h} is ${role}`, [[h + 0.5, 0, h + 0.5, 2.2]])];
}
/** Distance vector after the last link breaks. Routers 0..n-1 in a row; router 0 had the network at distance 1. Returns distances by round. */
export function distanceVector(n, split, inf, rounds = 40) { let d = range(n, (i) => i + 1), via = range(n, (i) => i - 1); d[0] = inf; via[0] = null; const out = [d.slice()]; for (let k = 0; k < rounds; k++) { const nd = d.slice(), nv = via.slice(); for (let i = 0; i < n; i++) { let best = inf, bv = null; for (const j of [i - 1, i + 1]) { if (j < 0 || j >= n || (split && via[j] === i)) continue; if (d[j] + 1 < best) { best = d[j] + 1; bv = j; } } nd[i] = best; nv[i] = bv; } d = nd; via = nv; out.push(d.slice()); if (d.every((v) => v >= inf)) break; } return out; }
export function countToInfinity(config, state) {
  const n = int(state, config, "n", 4), split = str(state, config, "split", "tell everyone everything") !== "tell everyone everything", inf = int(state, config, "max", 16), D = distanceVector(n, split, inf), x = range(D.length, (i) => i); return [...range(Math.min(n, 4), (i) => path(`router ${"ABCD"[i]}`, x, D.map((d) => d[i]))), path(`given up after ${D.length - 1} round${D.length === 2 ? "" : "s"}`, [0, x.at(-1)], [inf, inf])];
}
export const mathis = (rttMs, p) => (1.22 * 1460 * 8) / ((rttMs / 1000) * Math.sqrt(p)) / 1e6;
export function tcpCeiling(config, state) {
  const bw = 10 ** num(state, config, "bw", 3), W = 1e3 * 10 ** num(state, config, "w", 1.8), p = 10 ** num(state, config, "p", -2) / 100, at = num(state, config, "at", 90), x = lin(0, 2.5, 200), win = (r) => (W * 8) / (r / 1000) / 1e6, v = Math.min(bw, win(at), mathis(at, p)), why = v === bw ? "the line" : v === win(at) ? "the window" : "losses", L = (f) => x.map((l) => log10(f(10 ** l))); return [within("line", x, L(() => bw), -1, 4.2), within("window", x, L(win), -1, 4.2), within("losses (Reno)", x, L((r) => mathis(r, p)), -1, 4.2), marks(`${at} ms: ${fig(v)} Mb/s. The limit is ${why}`, [[log10(at), clamp(log10(v), -1, 4.2)]], 0.06, 0.15)];
}
/** One sender, one queue, stepped by round trips. Returns { t, w, delay, used, bdp }. */
export function senderRun(alg, bw, rtt, buf, T) {
  const bdp = bw * rtt, room = bdp * buf; let w = 10, slow = true, t = 0, wmax = 0, since = 0, sent = 0, phase = 0; const out = { t: [], w: [], delay: [], bdp, used: 0 };
  while (t < T) {
    const q = clamp(w - bdp, 0, room), r = (rtt + q / bw) / 1000, lost = w > bdp + room; out.t.push(t); out.w.push(w); out.delay.push(r * 1000); sent += Math.min(w, bw * r * 1000);
    if (alg === "delay-based") { if (slow && w > bdp * 1.05) { slow = false; w = bdp; } else if (slow) w = Math.min(2 * w, 2 * bdp); else { phase = (phase + 1) % 8; w = bdp * (phase === 0 ? 1.25 : phase === 1 ? 0.85 : 1.02); } if (w > bdp + room) w = bdp + room; }
    else if (lost) { slow = false; wmax = w; w *= alg === "CUBIC" ? 0.7 : 0.5; since = 0; } else if (slow) w *= 2; else if (alg === "CUBIC") { since += r; const K = Math.cbrt((wmax * 0.3) / 0.4); w = Math.max(w + 0.5, 0.4 * (since - K) ** 3 + wmax); } else w += 1;
    t += r;
  }
  out.used = sent / (bw * 1000 * t); return out;
}
export function tcpWindow(config, state) {
  const bw = num(state, config, "bw", 5), rtt = num(state, config, "rtt", 50), buf = num(state, config, "buf", 1), alg = str(state, config, "alg", "Reno"), T = clamp((bw * rtt * rtt * (1 + buf) * (1 + buf / 2)) / 660, 8, 600), R = senderRun(alg, bw, rtt, buf, T), cap = R.bdp * (1 + buf); return [path(`${alg}: ${(100 * R.used).toFixed(0)}% of the line used, delay ${mean(R.delay).toFixed(0)} ms on average`, R.t, R.w.map((v) => Math.min(v, 2.2 * cap))), path(`fits on the line: ${R.bdp.toFixed(0)}`, [0, R.t.at(-1)], [R.bdp, R.bdp]), path(`line and queue: ${cap.toFixed(0)}`, [0, R.t.at(-1)], [cap, cap])];
}
export function fairTrace(a, b, keepShare, ratio, steps = 400) { const P = [[a, b]]; for (let i = 0; i < steps; i++) { if (a + b >= 100) { a *= keepShare; b *= keepShare; } else { a += 1; b += 1 / ratio; } P.push([a, b]); } return P; }
export function tcpFair(config, state) {
  const P = fairTrace(num(state, config, "a", 80), num(state, config, "b", 10), num(state, config, "dec", 50) / 100, num(state, config, "ratio", 1)), tail = P.slice(-200), A = mean(tail.map((p) => p[0])), B = mean(tail.map((p) => p[1])); return [path(`the two over time, in the end ${((100 * A) / (A + B)).toFixed(0)} to ${((100 * B) / (A + B)).toFixed(0)}`, P.map((p) => Math.min(105, p[0])), P.map((p) => Math.min(105, p[1]))), path("line full", [0, 100], [100, 0]), path("equal", [0, 100], [0, 100])];
}
export function firstByte(config, state) {
  const think = num(state, config, "think", 20), dns = str(state, config, "dns", "no") === "yes" ? 1 : 0, at = num(state, config, "at", 90), W = [["TCP and TLS 1.2", 4], ["TCP and TLS 1.3", 3], ["QUIC", 2], ["QUIC, seen before", 1]]; return W.map(([k, n]) => path(`${k}: ${((n + dns) * at + think).toFixed(0)} ms`, [5, 300], [5, 300].map((r) => (n + dns) * r + think)));
}
/** Mean completion of n mixed pieces, over one ordered pipe and over separate streams, in round trips. */
export function streamTimes(n, size, rate, loss, r) { const t = range(n * size, (k) => { let w = k / rate + 0.5; while (loss > 0 && r() < loss) w += 1; return w; }), one = new Array(n).fill(0), own = new Array(n).fill(0); let worst = 0; t.forEach((v, k) => { worst = Math.max(worst, v); one[k % n] = worst; own[k % n] = Math.max(own[k % n], v); }); return [mean(one), mean(own)]; }
export function streamBlocking(config, state) {
  const n = int(state, config, "n", 20), s = int(state, config, "size", 10), rate = num(state, config, "rate", 30), r = seeded(state, config, 91), x = [0, 0.5, 1, 2, 3, 4, 5, 6, 8, 10], Y = x.map((p) => { const T = range(60, () => streamTimes(n, s, rate, p / 100, r)); return [mean(T.map((q) => q[0])), mean(T.map((q) => q[1]))]; }), i = x.indexOf(5); return [path(`one ordered pipe: ${Y[i][0].toFixed(1)} at 5% loss`, x, Y.map((q) => q[0])), path(`separate streams: ${Y[i][1].toFixed(1)}`, x, Y.map((q) => q[1]))];
}
export const cacheHits = (perHour, ttl) => { const k = (perHour / 3600) * ttl; return k / (1 + k); };
export function dnsCache(config, state) {
  const q = 10 ** num(state, config, "rate", 2), t = num(state, config, "ttl", 2.5), x = lin(0, 5.5, 200), v = cacheHits(q, 10 ** t), secs = 10 ** t, say = secs >= 86400 ? `${fig(secs / 86400)} days` : secs >= 3600 ? `${fig(secs / 3600)} h` : secs >= 60 ? `${fig(secs / 60)} min` : `${fig(secs)} s`, ask = (q * (1 - v)); return [path(`${fig(q)} questions an hour`, x, x.map((l) => 100 * cacheHits(q, 10 ** l))), marks(`${say}: ${(100 * v).toFixed(0)}% from memory, ${fig(ask)} an hour go out`, [[t, 100 * v]], 0.12, 3)];
}
/** Saturated listen-before-talk (Bianchi 2000): useful share of the air for n stations. */
export function airShare(n, W, len, over) { const m = 6, slot = 9; let lo = 0, hi = 1; const f = (tau) => { const p = 1 - (1 - tau) ** (n - 1); return (2 * (1 - 2 * p)) / ((1 - 2 * p) * (W + 1) + p * W * (1 - (2 * p) ** m)); }; for (let i = 0; i < 60; i++) { const t = (lo + hi) / 2, p = 1 - (1 - t) ** (n - 1), v = Math.abs(1 - 2 * p) < 1e-9 ? 2 / (W + 1 + (W * m) / 2) : f(t); if (v > t) lo = t; else hi = t; } const tau = (lo + hi) / 2, any = 1 - (1 - tau) ** n, one = (n * tau * (1 - tau) ** (n - 1)) / any, T = len + over; return { share: (any * one * len) / ((1 - any) * slot + any * T), collide: 1 - one }; }
export function wifiCrowd(config, state) {
  const W = num(state, config, "cw", 16), len = num(state, config, "len", 1500), o = num(state, config, "over", 110), n = int(state, config, "n", 10), x = range(60, (i) => i + 1), R = x.map((k) => airShare(k, W, len, o)), v = R[n - 1]; return [path(`all together: ${(100 * v.share).toFixed(0)}% with ${n}`, x, R.map((r) => 100 * r.share)), path(`for each: ${fig((100 * v.share) / n)}%`, x, R.map((r, i) => (100 * r.share) / (i + 1))), path(`collisions: ${(100 * v.collide).toFixed(0)}% of all attempts`, x, R.map((r) => 100 * Math.max(0, r.collide)))];
}
/** Link rate in Mb/s: free space to 5 m, then exponent 3.5, walls, real modems up to 10 bits for each symbol. */
export function linkRate(d, ghz, mhz, ant, walls) { const wall = { 2.4: 4, 5: 7, 6: 8 }[ghz], fs = 20 * log10(ghz * 1000) - 27.55, loss = fs + (d <= 5 ? 20 * log10(Math.max(d, 1)) : 20 * log10(5) + 35 * log10(d / 5)) + walls * wall, noise = -174 + 10 * log10(mhz * 1e6) + 7, snr = 20 - loss - noise, bits = clamp(log2(1 + 10 ** ((snr - 6) / 10)), 0, 10); return bits < 0.5 ? 0 : bits * mhz * 0.8 * ant; }
export function wifiRange(config, state) {
  const b = parseFloat(str(state, config, "band", "5 GHz")), w = Number(str(state, config, "width", "80")), a = int(state, config, "ant", 2), k = int(state, config, "walls", 1), wide = b === 2.4 ? Math.min(w, 40) : b === 5 ? Math.min(w, 160) : w, x = lin(1, 80, 300), y = x.map((d) => linkRate(d, b, wide, a, k)), end = x[y.findIndex((v) => v === 0)], g = (B, W) => within(`${B} GHz, ${W} MHz`, x, x.map((d) => log10(Math.max(1e-3, linkRate(d, B, W, a, k)))), 0, 4.2); return keep([within(`${b} GHz, ${wide} MHz${wide < w ? " (no wider here)" : ""}: ${fig(y[0])} Mb/s nearby, ${end ? `gone at ${end.toFixed(0)} m` : "still there at 80 m"}`, x, y.map((v) => log10(Math.max(1e-3, v))), 0, 4.2), b === 2.4 ? g(5, 80) : g(2.4, 20)]);
}
export function passwordTime(config, state) {
  const S = { digits: 10, "small letters": 26, "letters and digits": 62, "any sign": 95, "words from a list of 7776": 7776 }, k = str(state, config, "set", "small letters"), r = num(state, config, "rate", 6.5), n = int(state, config, "n", 10), f = (len) => len * log10(S[k]) - log10(2) - r - log10(3.156e7), x = range(20, (i) => i + 1), v = f(n), say = v >= 10.14 ? "longer than the age of the universe" : v >= 0 ? `${fig(10 ** v)} years` : v > -2.56 ? `${fig(10 ** v * 365.25)} days` : v > -7.5 ? `${fig(10 ** v * 3.156e7)} s` : "at once"; return [within(k, x, x.map(f), -10, 30), marks(`${n}: ${say}`, [[n, clamp(v, -10, 30)]], 0.35, 1), segs("one year", [[1, 0, 20, 0]])];
}
/** A random three-level Internet: `big` transit networks in a full mesh of peers, `n` small ones each with one or two providers. */
export function makeNet(big, n, r) { const size = big + n, up = range(size, () => []), down = range(size, () => []), peer = range(size, () => []); for (let i = 0; i < big; i++) for (let j = 0; j < i; j++) { peer[i].push(j); peer[j].push(i); } for (let i = big; i < size; i++) { const k = r() < 0.5 ? 1 : 2, pool = i < big + n / 4 ? big : big + Math.floor(n / 4); while (up[i].length < k) { const p = Math.floor(r() ** 1.5 * pool); if (p !== i && !up[i].includes(p)) { up[i].push(p); down[p].push(i); } } } return { size, up, down, peer }; }
/** Who believes the thief when `checks(i)` networks drop his route? Customer routes first, then peers, then providers; shorter first; ties by a fixed taste of each network that favours neither. */
export function hijack(N, owner, thief, checks) {
  const best = new Array(N.size).fill(null), likes = (i) => ((Math.imul(i + 1, 2654435761) >>> 16) % 2 === 0) === owner < thief ? 0 : 1, better = (i, a, b) => !b || a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] !== b[2] && a[2] === likes(i)))), offer = (i, v) => { if ((v[2] === 1 && checks(i)) || i === owner || i === thief) return false; if (better(i, v, best[i])) { best[i] = v; return true; } return false; }; best[owner] = [0, 0, 0]; best[thief] = [0, 0, 1];
  let q = [owner, thief]; while (q.length) { const nq = []; for (const i of q) for (const p of N.up[i]) if (offer(p, [1, best[i][1] + 1, best[i][2]])) nq.push(p); q = nq; }
  const top = best.map((b) => b); for (let i = 0; i < N.size; i++) if (top[i] && top[i][0] <= 1) for (const p of N.peer[i]) offer(p, [2, top[i][1] + 1, top[i][2]]);
  for (let L = 0; L < N.size; L++) for (let i = 0; i < N.size; i++) if (best[i] && best[i][1] === L) for (const c of N.down[i]) offer(c, [3, L + 1, best[i][2]]);
  const rest = best.filter((b, i) => b && i !== owner && i !== thief); return rest.filter((b) => b[2] === 1).length / (N.size - 2);
}
export function hijackSpread(config, state) {
  const big = int(state, config, "big", 10), n = int(state, config, "n", 150), r = seeded(state, config, 97), N = makeNet(big, n, r), order = range(N.size, (i) => i), large = str(state, config, "who", "the largest") === "the largest", rand = order.map(() => r()); if (large) order.sort((a, b) => N.down[b].length - N.down[a].length || a - b); else order.sort((a, b) => rand[a] - rand[b]); const rank = new Array(N.size); order.forEach((i, k) => (rank[i] = k));
  const pairs = range(40, () => { const a = big + Math.floor(r() * n); let b = a; while (b === a) b = big + Math.floor(r() * n); return [a, b]; }), x = [0, 2, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100], y = x.map((p) => 100 * mean(pairs.map(([a, b]) => hijack(N, a, b, (i) => rank[i] < (p / 100) * N.size)))); return [path(`fooled on average: ${y[0].toFixed(0)}% if nobody checks, ${y[5].toFixed(0)}% if a fifth does`, x, y)];
}
export function bufferbloat(config, state) {
  const up = num(state, config, "up", 10), idle = num(state, config, "idle", 15), q = num(state, config, "q", 500), smart = str(state, config, "sqm", "off") === "on", f = (k) => idle + (k * 8) / up, x = [0, 2000], v = smart ? idle + 5 : f(q); return keep([path("queue in the modem", x, x.map(f)), smart ? path("smart queue in your router", x, [idle + 5, idle + 5]) : segs("", []), marks(`${fig(v)} ms: ${v < 50 ? "fine for games" : v < 150 ? "calls still work" : v < 400 ? "calls become hard" : "hopeless"}`, [[q, v]], 40, Math.max(2, f(2000) * 0.03))]);
}
