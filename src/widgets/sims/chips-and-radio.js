// src/widgets/sims/chips-and-radio.js
//
// Simulators for Verilog, chip design, fast serial links, data converters and
// radio. Pure functions (config, state) -> PlotSeries[], deterministic for a seed.

import { num, str, rng } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
const PI = Math.PI, log10 = Math.log10, dB = (r) => 10 * log10(r), un = (d) => 10 ** (d / 10);
const path = (label, xs, ys) => ({ label, points: xs.map((x, i) => ({ x, y: ys[i] })) });
/** Separate dots from pairs [x, y]. */
const dots = (label, P) => ({ label, dots: true, points: P.flatMap(([x, y]) => [{ x, y, move: true }, { x, y }]) });
/** Separate line segments, each [x1, y1, x2, y2]. */
const segs = (label, S) => ({ label, points: S.flatMap(([a, b, c, d]) => [{ x: a, y: b, move: true }, { x: c, y: d }]) });
/** Points marked with crosses of half width w and half height h. */
const marks = (label, P, w, h) => segs(label, P.flatMap(([x, y]) => [[x - w, y, x + w, y], [x, y - h, x, y + h]]));
/** The part of a curve between two heights. */
const within = (label, xs, ys, lo, hi) => { const points = []; let open = false; xs.forEach((x, i) => { const ok = ys[i] >= lo && ys[i] <= hi; if (ok) points.push(open ? { x, y: ys[i] } : { x, y: ys[i], move: true }); open = ok; }); return { label, points }; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (s, c, k, d) => Math.round(num(s, c, k, d));
const gauss = (r) => () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * PI * r());
/** A digital signal as a line with steep edges: value v[i] from i to i + 1. */
const stairs = (label, v, base, dx = 1, x0 = 0) => ({ label, points: v.flatMap((y, i) => [{ x: x0 + i * dx, y: base + y }, { x: x0 + (i + 1) * dx, y: base + y }]) });
/** log10 of the chance that a normal variable exceeds x. */
export function logQ(x) { if (x < 0) return log10(1 - 10 ** logQ(-x)); if (x > 5) return (-x * x / 2 - Math.log(x * Math.sqrt(2 * PI)) + Math.log(1 - 1 / x ** 2 + 3 / x ** 4)) / Math.LN10; const t = 1 / (1 + 0.2316419 * x); return log10((Math.exp(-x * x / 2) / Math.sqrt(2 * PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))); }

// --- Verilog ----------------------------------------------------------------

export function shiftAssign(config, state) {
  const wrong = str(state, config, "kind", "<= (right)").startsWith("="), len = int(state, config, "len", 1), N = 10, d = range(N, (i) => (i >= 2 && i < 2 + len ? 1 : 0)); let q = [0, 0, 0]; const Q = [[], [], []];
  d.forEach((v) => { Q.forEach((l, k) => l.push(q[k])); q = wrong ? [v, v, v] : [v, q[0], q[1]]; });
  return [stairs("d, the input", d, 6), stairs("q1", Q[0], 4), stairs("q2", Q[1], 2), stairs(wrong ? "q3: no delay, one flip-flop is left" : "q3: three ticks after the input", Q[2], 0)];
}
/** What a receiver reads when its bit time is off by err per cent. */
export function uartRead(byte, err) { const bits = [0, ...range(8, (i) => (byte >> i) & 1), 1], at = range(9, (k) => (1.5 + k) * (1 + err / 100)), line = (t) => bits[Math.floor(t)] ?? 1, v = at.map(line); return { bits, at, v, byte: v.slice(0, 8).reduce((a, b, i) => a | (b << i), 0), ok: v[8] === 1 }; }
export function uartFrame(config, state) {
  const b = int(state, config, "byte", 75), e = num(state, config, "err", 0), u = uartRead(b, e);
  return [stairs(`sent: ${b}`, [1, ...u.bits, 1], 0, 1, -1), marks(`read: ${u.byte}${u.ok ? "" : ", and no stop bit"}${u.byte === b && u.ok ? "" : ": wrong"}`, u.at.map((t, i) => [t, u.v[i]]), 0.08, 0.08)];
}
export function fpgaTiming(config, state) {
  const l = num(state, config, "lut", 0.5), w = num(state, config, "wire", 0.8), ff = num(state, config, "ff", 1), want = num(state, config, "want", 100), n = Math.floor((1000 / want - ff) / (l + w) + 1e-9), x = range(20, (i) => i + 1);
  return [path("highest clock", x, x.map((k) => 1000 / (ff + k * (l + w)))), path(n >= 1 ? `${want} MHz allows ${n} LUT${n > 1 ? "s" : ""} in a row` : `${want} MHz: not even one LUT`, [1, 20], [want, want])];
}
/** log10 of the years between failures; t and tau in ns, clock and data in MHz. */
export const mtbfYears = (t, tau, fc, fd) => t / tau / Math.LN10 - log10(0.1e-9 * fc * 1e6 * fd * 1e6) - log10(3.156e7);
export function syncMtbf(config, state) {
  const fc = num(state, config, "fc", 100), fd = num(state, config, "fd", 1), tau = num(state, config, "tau", 100) / 1000, n = int(state, config, "n", 2), T = 1000 / fc, x = lin(0, 12, 200), y = x.map((t) => mtbfYears((n - 1) * t, tau, fc, fd)), at = mtbfYears((n - 1) * T, tau, fc, fd);
  return [within(`one tick is ${T.toFixed(1)} ns: 10^${at.toFixed(0)} years`, x, y, -12, 40), ...(T <= 12 && at <= 40 && at >= -12 ? [marks("one tick to settle", [[T, at]], 0.2, 1.2)] : []), path("age of the Universe", [0, 12], [10.14, 10.14])];
}

// --- Chip design flow -------------------------------------------------------

/** Whole chips of area A mm² on a 300 mm wafer, and the share that works. */
export const diesPerWafer = (A) => Math.max(1, Math.floor((PI * 150 ** 2) / A - (PI * 300) / Math.sqrt(2 * A)));
export const yieldOf = (A, d0) => Math.exp((-A * d0) / 100);
export function chipCost(config, state) {
  const once = 10 ** num(state, config, "once", 0.3) * 1e6, w = num(state, config, "wafer", 3000), A = num(state, config, "area", 50), d = num(state, config, "d0", 0.1), each = w / diesPerWafer(A) / yieldOf(A, d), x = lin(1, 8, 200);
  return [within(`design and masks shared by all, plus each: a million cost ${(once / 1e6 + each).toFixed(2)} dollars each`, x, x.map((n) => log10(once / 10 ** n + each)), -1, 7), within(`silicon alone: ${each.toFixed(2)} dollars (${diesPerWafer(A)} on a wafer, ${(100 * yieldOf(A, d)).toFixed(0)}% good)`, [1, 8], [log10(each), log10(each)], -1, 7)];
}
export const slacks = (T, slow, fast, unc, skew) => [T + skew - 0.35 - slow - 0.1 - unc, 0.35 + fast - skew - 0.03 - unc];
export function timingSlack(config, state) {
  const T = num(state, config, "period", 8), s = num(state, config, "slow", 6.2), f = num(state, config, "fast", 0.09), u = num(state, config, "unc", 0.25), x = lin(-1, 1, 41), [a, b] = slacks(T, s, f, u, 0);
  return [path(`setup: ${a.toFixed(2)} ns without skew`, x, x.map((k) => slacks(T, s, f, u, k)[0])), path(`hold: ${b.toFixed(2)} ns without skew`, x, x.map((k) => slacks(T, s, f, u, k)[1])), path("must be above", [-1, 1], [0, 0])];
}
/** Delay in ps of L mm of wire cut into n + 1 parts; r in Ω/mm, c in fF/mm. */
export const wireDelay = (L, r, c, n, buf) => (0.38 * r * c * L * L * 1e-3) / (n + 1) + n * buf;
export function wireDelaySim(config, state) {
  const r = num(state, config, "r", 1200), c = num(state, config, "c", 170), b = num(state, config, "buf", 80), n = int(state, config, "n", 2), x = lin(0, 10, 101), best = Math.max(0, Math.round(10 * Math.sqrt((0.38 * r * c * 1e-3) / b) - 1));
  return [path("bare wire", x, x.map((L) => wireDelay(L, r, c, 0, b) / 1000)), path(`with ${n} buffer${n === 1 ? "" : "s"}. Best for 10 mm: ${best}, ${(wireDelay(10, r, c, best, b) / 1000).toFixed(2)} ns`, x, x.map((L) => wireDelay(L, r, c, n, b) / 1000))];
}
/** Voltage at x µm along a 500 µm strap; i in mA/mm, w in µm, rs in mΩ per square. */
export const strapVolts = (x, i, w, rs, both) => 1.8 - (i * 1e-6) * ((rs * 1e-3) / w) * (both ? (x * (500 - x)) / 2 : x * (500 - x / 2));
export function irDrop(config, state) {
  const i = num(state, config, "i", 10), w = num(state, config, "w", 2), rs = num(state, config, "rs", 50), both = str(state, config, "ends", "one end") === "both ends", x = lin(0, 500, 101), y = x.map((p) => strapVolts(p, i, w, rs, both)), low = Math.min(...y);
  return [within(`largest drop ${(1000 * (1.8 - low)).toFixed(low > 1.79 ? 1 : 0)} mV, ${((100 * (1.8 - low)) / 1.8).toFixed(1)}%`, x, y, 0, 2), path("5% limit", [0, 500], [1.71, 1.71])];
}
/** Swapping cells of an n by n grid whose nets join grid neighbours, from a random start. */
export function anneal(n, T0, swaps, seed) {
  const r = rng(seed), N = n * n, pos = range(N, (i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pos[i], pos[j]] = [pos[j], pos[i]]; }
  const nb = range(N, (i) => [i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1, i - n, i + n].filter((j) => j >= 0 && j < N)), len = (a, b) => Math.abs((pos[a] % n) - (pos[b] % n)) + Math.abs(Math.floor(pos[a] / n) - Math.floor(pos[b] / n)), cost = (i) => nb[i].reduce((s, j) => s + len(i, j), 0);
  let E = range(N, cost).reduce((a, b) => a + b, 0) / 2; const E0 = E, out = [[0, 100]], every = Math.floor(swaps / 200);
  for (let k = 1; k <= swaps; k++) { const T = T0 * (0.02 ** (k / swaps)), a = Math.floor(r() * N), b = Math.floor(r() * N); if (a !== b) { const old = cost(a) + cost(b);[pos[a], pos[b]] = [pos[b], pos[a]]; const d = cost(a) + cost(b) - old; if (d <= 0 || (T > 0 && r() < Math.exp(-d / T))) E += d; else [pos[a], pos[b]] = [pos[b], pos[a]]; } if (k % every === 0) out.push([k / 1000, (100 * E) / E0]); }
  return { out, end: (100 * E) / E0, ideal: (100 * 2 * n * (n - 1)) / E0 };
}
export function placementAnneal(config, state) {
  const n = int(state, config, "n", 8), t = num(state, config, "t", 2), sw = int(state, config, "swaps", 20) * 1000, seed = int(state, config, "seed", 1), A = anneal(n, t, sw, seed), B = anneal(n, 0, sw, seed);
  return [path(`cooled down from ${t}: ends at ${A.end.toFixed(0)}`, A.out.map((p) => p[0]), A.out.map((p) => p[1])), path(`never accepting worse: ends at ${B.end.toFixed(0)}`, B.out.map((p) => p[0]), B.out.map((p) => p[1])), path(`best possible: ${A.ideal.toFixed(0)}`, [0, sw / 1000], [A.ideal, A.ideal])];
}

// --- Fast serial links ------------------------------------------------------

export function busSkew(config, state) {
  const rate = num(state, config, "rate", 400), mis = num(state, config, "mis", 3), n = int(state, config, "n", 8), T = 1000 / rate, r = rng(3), late = range(n, () => (r() * mis) / 15), S = range(n, () => range(7, () => (r() < 0.5 ? 0 : 1))), first = Math.min(...late), last = Math.max(...late), open = T - (last - first), P = [];
  S.forEach((b, k) => b.forEach((v, i) => { const x0 = i ? i * T + late[k] : 0, x1 = i < 6 ? (i + 1) * T + late[k] : 6 * T + mis / 15; if (x0 <= 6 * T) P.push({ x: x0, y: k + 0.15 + 0.7 * v, move: i === 0 }, { x: Math.min(x1, 6 * T), y: k + 0.15 + 0.7 * v }); }));
  const mid = 3 * T + last + Math.max(0, open) / 2;
  return [{ label: `${n} wires, one bit is ${T.toFixed(2)} ns`, points: P }, segs(open > 0 ? `all are steady for ${((100 * open) / T).toFixed(0)}% of a bit` : "no moment is right for all wires", [[mid, 0, mid, n]])];
}
const BOARD = { "ordinary FR-4": [0.11, 0.094], better: [0.1, 0.036], best: [0.08, 0.0084] };
/** Loss in dB of a board trace of given inches at f GHz, with connectors. */
export const boardLoss = (f, inches, mat, con = 0) => { const [s, d] = BOARD[mat]; return inches * (s * Math.sqrt(f) + d * f) + con * 0.05 * f; };
export function channelLoss(config, state) {
  const L = num(state, config, "len", 10), m = str(state, config, "mat", "better"), fN = num(state, config, "rate", 28) / 2, c = int(state, config, "con", 2), x = lin(0, 60, 200), l = boardLoss(fN, L, m, c);
  return [within("what arrives", x, x.map((f) => -boardLoss(f, L, m, c)), -60, 0), ...(l <= 60 ? [marks(`at half the symbol rate, ${fN} GHz: ${l.toFixed(1)} dB lost, ${(100 * 10 ** (-l / 20)).toPrecision(2)}% of the voltage left`, [[fN, -l]], 1, 1.5)] : [])];
}
const cache = new Map();
const STEP = 16, BEFORE = 4, AFTER = 24;
/** One symbol of height 1 after a causal line that loses `loss` dB at half the
 *  symbol rate and an equaliser with `boost` dB: 16 samples a symbol, from 4
 *  symbols before the peak to 24 after. */
export function pulse(loss, boost = 0) {
  const key = `${loss}|${boost}`; if (cache.has(key)) return cache.get(key);
  const NP = Math.LN10 / 20, g = 0.95, a1 = (0.4 * loss * NP) / Math.SQRT1_2, a2 = (0.6 * loss * NP) / Math.cos((g * PI) / 2), W = 64, dc = 10 ** (-boost / 20), F = [];
  for (let k = 0; k < 4 * W; k++) {
    const f = k / W, u = f / 0.5, s = k ? Math.sin(PI * f) / (PI * f) : 1; let re = -(a1 * Math.sqrt(u) * Math.SQRT1_2 + a2 * u ** g * Math.cos((g * PI) / 2)), im = -(a1 * Math.sqrt(u) * Math.SQRT1_2 + a2 * u ** g * Math.sin((g * PI) / 2));
    // equaliser (dc + j u) / (1 + j u), then two gentle low-pass poles of the receiver
    const mag = Math.hypot(dc, u) / Math.hypot(1, u); re += Math.log(mag); im += Math.atan2(u, dc) - Math.atan(u); const lp = f / 0.9; re -= Math.log(1 + lp * lp); im -= 2 * Math.atan(lp);
    F.push([(k ? 2 : 1) * s * Math.exp(re) / W, im]);
  }
  const at = (t) => F.reduce((sum, [m, ph], k) => sum + m * Math.cos((2 * PI * k * t) / W + ph), 0);
  let best = 0, top = -1; for (let t = 0; t < 30; t += 0.25) { const v = at(t); if (v > top) { top = v; best = t; } } for (let d = 0.125; d >= 1 / STEP; d /= 2) for (const e of [-d, d]) { const v = at(best + e); if (v > top) { top = v; best += e; } }
  const p = range((BEFORE + AFTER) * STEP + 1, (i) => at(best - BEFORE + i / STEP)); if (cache.size > 300) cache.clear(); cache.set(key, p); return p;
}
/** Best sampling moment and worst-case opening of a pulse with `taps` symbols of feedback removed. */
export function opening(p, taps = 0) {
  let best = { open: -9 }; for (let o = -8; o <= 8; o++) { const c = BEFORE * STEP + o, main = p[c]; let isi = 0; for (let k = -BEFORE + 1; k < AFTER - 1; k++) if (k && !(k > 0 && k <= taps)) isi += Math.abs(p[c + k * STEP]); if (main - isi > best.open) best = { open: main - isi, main, isi, at: c }; } return best;
}
const BOOSTS = range(11, (i) => 2 * i);
/** The equaliser boost that opens the eye most, relative to the remaining signal. */
export const bestBoost = (loss, taps) => BOOSTS.reduce((b, k) => { const o = opening(pulse(loss, k), taps); return o.open / o.main > b.v + 1e-9 ? { v: o.open / o.main, k } : b; }, { v: -99, k: 0 }).k;
/** Traces of an eye: each [xs, ys], two symbols long, with the middle eye at x = 0. */
export function eye(loss, fix, levels, noise, seed = 1, count = 160) {
  const taps = fix === "CTLE and DFE" ? 3 : 0, p = fix === "none" ? pulse(loss, 0) : pulse(loss, bestBoost(loss, taps)), o = opening(p, taps), r = rng(seed), g = gauss(r), d = range(count + 40, () => (2 * Math.floor(r() * levels)) / (levels - 1) - 1), w = range(taps, (k) => p[o.at + (k + 1) * STEP]), scale = 1 / o.main, T = [];
  for (let n = 28; n < count + 28; n++) { const xs = [], ys = []; for (let i = -STEP; i <= STEP; i++) { let v = 0; for (let k = -BEFORE + 1; k < AFTER - 1; k++) { const j = o.at + k * STEP + i; if (j >= 0 && j < p.length) v += p[j] * d[n - k]; } if (taps) { const m = n + Math.floor(i / STEP + 0.5); for (let k = 0; k < taps; k++) v -= w[k] * d[m - k - 1]; } xs.push(i / STEP); ys.push(v * scale + (noise / 100) * 2 * g()); } T.push([xs, ys]); }
  return { T, open: (o.main / (levels - 1) - o.isi) * scale };
}
export function serdesEye(config, state) {
  const loss = num(state, config, "loss", 6), fix = str(state, config, "fix", "none"), lv = int(state, config, "levels", 2), nz = num(state, config, "noise", 1), e = eye(loss, fix, lv, nz), points = e.T.flatMap(([x, y]) => x.map((v, i) => ({ x: v, y: clamp(y[i], -1.5, 1.5), move: i === 0 }))), v = e.open - (nz / 100) * 2 * 3;
  return [{ label: v > 0 ? `worst case: open by ${(100 * v).toFixed(0)}% of the swing` : "worst case: closed", points }, segs("best moment", [[0, -1.5, 0, 1.5]])];
}
export function ffeTaps(config, state) {
  const a = num(state, config, "pre", 0) / 100, b = num(state, config, "post", 0) / 100, loss = num(state, config, "loss", 10), tx = str(state, config, "show", "at the receiver") === "at the transmitter", taps = [-a, 1 - a - b, -b];
  if (tx) return [stairs(`largest swing stays 1, main tap ${(100 * taps[1]).toFixed(0)}%`, [0, 0, ...taps, 0, 0, 0, 0, 0], 0, 1, -3.5), marks("each symbol", range(9, (i) => [i - 3, [0, 0, ...taps, 0, 0, 0, 0][i]]), 0.12, 0.04)];
  const p = pulse(loss), q = p.map((_, i) => taps.reduce((s, c, k) => s + c * (p[i - (k - 1) * STEP] ?? 0), 0)), o = opening(q), x = (i) => (i - o.at) / STEP, I = range(q.length, (i) => i).filter((i) => x(i) >= -3 && x(i) <= 7), S = range(11, (k) => k - 3).map((k) => [k, q[o.at + k * STEP] ?? 0]);
  return [path("one bit alone", I.map(x), I.map((i) => q[i])), marks(`worst opening ${o.open.toFixed(2)} (without the filter ${opening(p).open.toFixed(2)})`, S, 0.12, 0.04)];
}
export function rxEqualiser(config, state) {
  const loss = num(state, config, "loss", 14), bo = num(state, config, "boost", 0), taps = int(state, config, "taps", 0), raw = pulse(loss), p = pulse(loss, bo), o = opening(p, taps), k0 = opening(raw), n = 1 / o.main, x = (i) => (i - o.at) / STEP, I = range(p.length, (i) => i).filter((i) => x(i) >= -3 && x(i) <= 9), fixed = (i) => { const k = Math.floor(x(i) + 0.5); return p[i] - (k >= 1 && k <= taps ? p[o.at + k * STEP] : 0); };
  return [path("as it arrives", I.map(x), I.map((i) => (raw[i - o.at + k0.at] ?? 0) / k0.main)), path(`after both. Worst opening: ${o.open > 0 ? `${((100 * o.open) / o.main).toFixed(0)}% of the peak` : "closed"}`, I.map(x), I.map((i) => fixed(i) * n)), marks("where the next bits are read", range(8, (k) => [k + 1, fixed(o.at + (k + 1) * STEP) * n]), 0.12, 0.03)];
}
/** log10 of the error rate when sampling at x (0 to 1) with random and fixed jitter in symbols. */
export const bathtubBer = (x, rj, dj) => { const a = logQ((x - dj / 2) / rj), b = logQ((1 - x - dj / 2) / rj), m = Math.max(a, b); return log10(0.5) + m + log10(1 + 10 ** (Math.min(a, b) - m)); };
export function bathtub(config, state) {
  const rj = num(state, config, "rj", 2) / 100, dj = num(state, config, "dj", 15) / 100, goal = num(state, config, "goal", -12), x = lin(0, 1, 401), y = x.map((v) => bathtubBer(v, rj, dj)), w = y.filter((v) => v < goal).length / 401;
  return [within("error rate", x, y, -18, 0), path(w ? `below 10^${goal} for ${(100 * w).toFixed(0)}% of the symbol` : `10^${goal} is out of reach`, [0, 1], [goal, goal])];
}
/** Timing error over N symbols of a bang-bang loop. */
export function cdr(ppm, kp, ki, jit, start, N = 8000, seed = 2) {
  const r = rng(seed), g = gauss(r), out = []; let e = start, sum = 0, slips = 0; for (let n = 0; n < N; n++) { if (n % 10 === 0) out.push([n, e]); e += ppm * 1e-6 + sum; if (r() < 0.5) { const v = Math.sign(e + jit * g()); e -= v * kp; sum -= v * kp * ki; } if (e > 0.5) { e -= 1; slips++; } else if (e < -0.5) { e += 1; slips++; } } const tail = out.slice(-300).map((p) => p[1]), mean = tail.reduce((a, b) => a + b, 0) / 300; return { out, slips, mean, rms: Math.sqrt(tail.reduce((a, b) => a + b * b, 0) / 300) };
}
export function cdrLock(config, state) {
  const c = cdr(num(state, config, "ppm", 200), num(state, config, "kp", 4) / 1000, num(state, config, "ki", 0.003), num(state, config, "jit", 3) / 100, num(state, config, "start", 0.4)), points = c.out.map(([x, y], i) => ({ x, y, move: i > 0 && Math.abs(y - c.out[i - 1][1]) > 0.5 }));
  return [{ label: c.slips > 2 ? `never locks: slipped ${c.slips} times` : `trembles by ${(100 * c.rms).toFixed(1)}% of a symbol at the end`, points }, path("the right moment", [0, 8000], [0, 0])];
}
/** dB left over for M levels at rate Gb/s. */
export const pamRoom = (rate, M, inches, mat, snr, fec) => snr - boardLoss(rate / Math.log2(M) / 2, inches, mat, 2) - 20 * log10(M - 1) - (fec ? 10.9 : 16.9);
export function pamChoice(config, state) {
  const L = num(state, config, "len", 10), m = str(state, config, "mat", "better"), s = num(state, config, "snr", 46), fec = str(state, config, "fec", "none") !== "none", x = lin(10, 450, 441);
  return [...[2, 4, 6].map((M) => { const y = x.map((r) => pamRoom(r, M, L, m, s, fec)), i = y.findIndex((v) => v < 0); return within(`${M} levels: ${i < 0 ? "all of this range" : i === 0 ? "does not work" : `up to ${Math.round(x[i])} Gb/s`}`, x, y, -40, 40); }), path("just enough", [10, 450], [0, 0])];
}

// --- Data converters --------------------------------------------------------

export function quantiseWave(config, state) {
  const b = int(state, config, "bits", 3), A = num(state, config, "amp", 90) / 100, P = int(state, config, "per", 24), dith = str(state, config, "dither", "no") === "yes", q = 2 / 2 ** b, r = rng(4), Q = (v) => clamp((Math.floor(v / q) + 0.5) * q, -1 + q / 2, 1 - q / 2), N = 2 * P, wave = (n) => A * Math.sin((2 * PI * n) / P), noise = () => (dith ? (r() - 0.5) * q : 0), y = range(N, (n) => Q(wave(n + 0.5) + noise())), x = lin(0, N, 200), e = y.map((v, n) => v - wave(n + 0.5)), rms = Math.sqrt(e.reduce((a, v) => a + v * v, 0) / N);
  const out = [path("wave", x, x.map(wave)), stairs(`${2 ** b} steps, signal to error ${(20 * log10(A / Math.SQRT2 / rms)).toFixed(1)} dB`, y, 0), stairs("error, drawn lower", e.map((v) => clamp(v, -0.5, 0.5)), -1.7)];
  if (dith) { const m = range(N, (n) => range(200, () => Q(wave(n + 0.5) + noise())).reduce((a, v) => a + v, 0) / 200); out.push(path("average of 200 goes", range(N, (n) => n + 0.5), m)); } return out;
}
/** Error in steps of each code for a DAC of parts that differ by sigma (share). */
export function dacErrors(bits, kind, sigma, seed) {
  const N = 2 ** bits, g = gauss(rng(seed)), top = kind === "equal parts" ? bits : kind.startsWith("both") ? Math.min(4, bits) : 0, low = bits - top, unit = (n) => n + sigma * Math.sqrt(n) * g(), B = range(low, (k) => unit(2 ** k)), U = range(2 ** top - 1, () => unit(2 ** low)), acc = [0]; U.forEach((u) => acc.push(acc.at(-1) + u));
  const v = range(N, (c) => acc[c >> low] + B.reduce((s, w, k) => s + ((c >> k) & 1 ? w : 0), 0)), gain = v[N - 1] / (N - 1), inl = v.map((x, c) => x / gain - c), dnl = inl.slice(1).map((x, c) => x - inl[c]); return { inl, dnl };
}
export function dacInl(config, state) {
  const b = int(state, config, "bits", 8), k = str(state, config, "kind", "binary weights"), s = num(state, config, "sigma", 3) / 100, { inl, dnl } = dacErrors(b, k, s, int(state, config, "seed", 1)), worst = dnl.reduce((a, v) => (Math.abs(v) > Math.abs(a) ? v : a), 0);
  return [path(`from a straight line: up to ${Math.max(...inl.map(Math.abs)).toFixed(2)} steps`, range(2 ** b, (i) => i), inl), path(`one step against its proper size: worst ${worst.toFixed(2)}${worst < -1 ? ", goes backwards" : ""}`, range(2 ** b - 1, (i) => i + 1), dnl)];
}
/** The trial levels and result of a successive approximation. */
export function sar(v, bits, noise = 0, settle = 99, seed = 1) { const g = gauss(rng(seed)), N = 2 ** bits, T = []; let code = 0, out = 0; for (let i = bits - 1; i >= 0; i--) { const t = code | (1 << i), goal = t / N; out = goal + (out - goal) * Math.exp(-settle); if (v + (noise * g()) / N >= out) code = t; T.push(out); } return { T, code }; }
export function sarSteps(config, state) {
  const v = num(state, config, "v", 0.635), b = int(state, config, "bits", 8), r = sar(v, b, num(state, config, "noise", 0), num(state, config, "settle", 10)), right = Math.min(2 ** b - 1, Math.floor(v * 2 ** b + 1e-9));
  return [stairs(`trials. Result ${r.code} of ${2 ** b}${r.code === right ? "" : `, should be ${right}`}`, r.T, 0, 1, 0.5), path("input", [0.5, b + 0.5], [v, v]), marks(`result as a voltage: ${(r.code / 2 ** b).toFixed(4)}`, [[b + 0.4, r.code / 2 ** b]], 0.1, 0.025)];
}
export const residue = (v, three, off, gain = 2) => (three ? gain * v - (v > 0.25 + off ? 1 : v < -0.25 + off ? -1 : 0) : gain * v - (v > off ? 1 : -1));
export function pipelineResidue(config, state) {
  const three = str(state, config, "kind", "1 bit") === "1.5 bits", off = num(state, config, "off", 0) / 100, g = num(state, config, "gain", 2), x = lin(-1, 1, 801), y = x.map((v) => residue(v, three, off, g)), over = Math.max(...y.map(Math.abs)) - 1, P = x.map((v, i) => ({ x: v, y: y[i], move: i > 0 && Math.abs(y[i] - y[i - 1]) > 0.5 }));
  return [{ label: over > 0.004 ? `leaves the range by ${(100 * over).toFixed(0)}%: lost for good` : "stays within range: nothing is lost", points: P }, segs("range of the next stage", [[-1, 1, 1, 1], [-1, -1, 1, -1]])];
}
/** Bits (±1) of a loop of order 1 or 2 for the inputs u. */
export function modulate(u, order) { let a = 0, b = 0; return u.map((v) => { const y = (order === 2 ? b : a) >= 0 ? 1 : -1; if (order === 2) { b += 0.5 * (a - y); a += 0.5 * (v - y); } else a += v - y; return y; }); }
export function sigmaDelta(config, state) {
  const A = num(state, config, "amp", 0.6), P = int(state, config, "per", 200), o = int(state, config, "order", 1), w = int(state, config, "win", 16), N = 2 * P, pad = 60, u = range(N + 2 * pad, (n) => A * Math.sin((2 * PI * (n - pad)) / P)), y = modulate(u, o), avg = range(N, (n) => { let s = 0, c = 0; for (let k = -w; k <= w; k++) { const h = w + 1 - Math.abs(k), v = y[n + pad + k + o]; s += h * v; c += h; } return s / c; }), err = Math.sqrt(avg.reduce((s, v, n) => s + (v - u[n + pad]) ** 2, 0) / N), x = range(N, (n) => n);
  return [path("input", x, x.map((n) => u[n + pad])), dots("the bits", x.map((n) => [n, y[n + pad]])), path(`smoothed bits: off by ${err.toFixed(3)} (rms)`, x, avg)];
}
export const jitterSnr = (f, s) => -20 * log10(2 * PI * f * s);
export function jitterSnrSim(config, state) {
  const b = int(state, config, "bits", 14), j = num(state, config, "jit", 1000), x = lin(-1, 4, 200), q = 6.02 * b + 1.76, J = (l) => jitterSnr(10 ** l * 1e6, j * 1e-15), both = (l) => -dB(un(-q) + un(-J(l))), h = (both(2) - 1.76) / 6.02;
  return [within(`${b} bits: ${q.toFixed(0)} dB`, x, x.map(() => q), 20, 110), within("the clock's jitter", x, x.map(J), 20, 110), within(`both. At 100 MHz ${h.toFixed(1)} honest bits`, x, x.map(both), 20, 110)];
}

// --- Radio ------------------------------------------------------------------

export function radioWaterfall(config, state) {
  const fm = num(state, config, "fm", 40), am = num(state, config, "am", 25), da = num(state, config, "data", 20), R = num(state, config, "rbw", 5), g = rng(7), x = lin(-300, 300, 601), line = (f, c, p) => un(p) * Math.exp(-(((f - c) / (0.6 * R)) ** 2)), wide = (f, c, w, p, k) => (un(p) * R / w) * Math.exp(-(Math.abs((f - c) / (w / 2)) ** k));
  const y = x.map((f) => dB((R / 5) * (0.5 + g()) + wide(f, -150, 150, fm, 3) * (0.5 + g()) + line(f, 70, am) + line(f, 74, am - 12) + line(f, 66, am - 12) + line(f, 78, am - 18) + line(f, 62, am - 18) + wide(f, 200, 40, da, 12) * (0.6 + 0.8 * g())));
  return [path("FM at −150 kHz, AM at 70, data at 200", x, y.map((v) => clamp(v, -10, 75)))];
}
const MSG = [1, 0, 1, 1, 0, 0, 1, 0];
export function modulationWave(config, state) {
  const k = str(state, config, "kind", "AM"), d = num(state, config, "depth", 70) / 100, fc = int(state, config, "fc", 10), n = 1601, x = lin(0, 4, n), bit = (t) => MSG[Math.min(7, Math.floor(t * 2))], ana = k === "AM" || k === "FM", m = (t) => (ana ? Math.sin(2 * PI * t * 0.5) : 2 * bit(t) - 1); let ph = 0;
  const y = x.map((t, i) => { const f = fc * (1 + (k === "FM" || k === "frequency shift" ? 0.6 * d * m(t) : 0)); if (i) ph += 2 * PI * f * (x[1] - x[0]); const A = k === "AM" ? (1 + d * m(t)) / 2 : k === "on-off" ? 1 - d * (1 - bit(t)) : 1; return A * Math.cos(ph + (k === "phase shift" && !bit(t) ? PI * d : 0)); });
  return [path(k, x, y), path("message", x, x.map((t) => 2.2 + 0.6 * m(t)))];
}
/** Points of a constellation with mean power 1, as [I, Q]. */
export function constellation(kind) { const n = { BPSK: 0, QPSK: 4, "8-PSK": 8 }[kind]; if (n === 0) return [[-1, 0], [1, 0]]; if (n) return range(n, (i) => [Math.cos((2 * PI * (i + 0.5)) / n), Math.sin((2 * PI * (i + 0.5)) / n)]); const m = kind === "16-QAM" ? 4 : 8, s = Math.sqrt((2 * (m * m - 1)) / 3); return range(m * m, (i) => [(2 * (i % m) - m + 1) / s, (2 * Math.floor(i / m) - m + 1) / s]); }
export function received(kind, snr, rot, seed, n = 500) { const C = constellation(kind), g = gauss(rng(seed)), r = rng(seed + 50), s = Math.sqrt(un(-snr) / 2), c = Math.cos(rot), q = Math.sin(rot); let wrong = 0; const P = range(n, () => { const i = Math.floor(r() * C.length), [a, b] = C[i], x = a * c - b * q + s * g(), y = a * q + b * c + s * g(); let k = 0, d = 99; C.forEach(([u, v], j) => { const e = (x - u) ** 2 + (y - v) ** 2; if (e < d) { d = e; k = j; } }); if (k !== i) wrong++; return [x, y]; }); return { C, P, wrong }; }
export function iqConstellation(config, state) {
  const k = str(state, config, "kind", "QPSK"), R = received(k, num(state, config, "snr", 18), (num(state, config, "rot", 0) * PI) / 180, int(state, config, "seed", 1));
  return [dots(`500 symbols, ${R.wrong} read wrongly`, R.P.map(([a, b]) => [clamp(a, -1.9, 1.9), clamp(b, -1.9, 1.9)])), marks("where they should be", R.C, 0.07, 0.07), segs("axes", [[-1.9, 0, 1.9, 0], [0, -1.9, 0, 1.9]])];
}
/** Gain (as a factor over evenly spread) of a thin wire of L waves at angle th. */
export function wireGain(L) { const U = (th) => { const s = Math.sin(th); return s < 1e-6 ? 0 : ((Math.cos(PI * L * Math.cos(th)) - Math.cos(PI * L)) / s) ** 2; }; let I = 0; const n = 2000; for (let i = 0; i < n; i++) { const t = (PI * (i + 0.5)) / n; I += U(t) * Math.sin(t); } const mean = (I * PI) / n / 2; return (th) => U(th) / mean; }
export function dipoleShape(config, state) {
  const L = num(state, config, "len", 0.5), G = wireGain(L), x = lin(0, 180, 361), y = x.map((a) => dB(Math.max(1e-9, G((a * PI) / 180)))), top = Math.max(...y), at = x[y.indexOf(top)], out = [within(`strongest at ${at.toFixed(0)}°: ${top.toFixed(1)} dBi`, x, y, -30, 12)];
  if (str(state, config, "view", "nothing") !== "nothing") out.push(within("a very short wire: 1.8 dBi", x, x.map((a) => dB(Math.max(1e-9, 1.5 * Math.sin((a * PI) / 180) ** 2))), -30, 12)); return out;
}
/** Path loss in dB over d km at f MHz. */
export const pathLoss = (d, f, env = "free space") => { const L0 = 20 * log10(d) + 20 * log10(f) + 32.448, k = env === "city" ? 0.1 : 0.005, n = env === "city" ? 3.8 : 3.3; return env === "free space" || d <= k ? L0 : 20 * log10(k) + 20 * log10(f) + 32.448 + 10 * n * log10(d / k); };
export function linkReach(config, state) {
  const p = num(state, config, "pt", 20), g = num(state, config, "g", 4), f = 10 ** num(state, config, "f", 3.4), B = num(state, config, "bw", 7.3), env = str(state, config, "env", "free space"), x = lin(-3, 6, 901), y = x.map((l) => p + g - pathLoss(10 ** l, f, env)), N = -174 + 10 * B + 6, i = y.findIndex((v) => v < N + 10), d = i < 0 ? null : 10 ** x[Math.max(0, i - 1)], t = d === null ? "beyond a million km" : d < 1 ? `${Number((d * 1000).toPrecision(2))} m` : `${Number(d.toPrecision(2)).toLocaleString("en")} km`;
  return [within(`arrives. 10 dB above the noise out to ${t}`, x, y, -170, 40), path(`noise of a receiver with 6 dB: ${N.toFixed(0)} dBm`, [-3, 6], [N, N])];
}
export function mixerImage(config, state) {
  const lo = num(state, config, "lo", 108.8), im = num(state, config, "img", 30), F = num(state, config, "filt", 0), after = str(state, config, "show", "before") === "after", S = [[98.1, 30, "wanted, 98.1 MHz"], [101.3, 35, "another station, 101.3 MHz"], [119.5, Math.max(0, im - F), "119.5 MHz"]];
  if (!after) return [...S.map(([f, p, l]) => segs(l, [[f, 0, f, p]])), segs(`oscillator, ${lo.toFixed(1)} MHz`, [[lo, 0, lo, 45]]), path("zero", [90, 125], [0, 0])];
  const w = Math.abs(98.1 - lo), i = Math.abs(119.5 - lo), clash = Math.abs(w - i) < 0.15 && S[2][1] > 0;
  return [...S.map(([f, p, l]) => { const x = Math.abs(f - lo) + (f > lo ? 0.04 : 0); return segs(`${l} is now at ${Math.abs(f - lo).toFixed(1)}`, [[x, 0, x, p]]); }), segs(clash ? "filter at 10.7: two signals, one on the other" : Math.abs(w - 10.7) < 0.1 ? "filter at 10.7: only the wanted one" : "filter at 10.7: not tuned to 98.1", [[10.55, 0, 10.55, 48], [10.55, 48, 10.85, 48], [10.85, 48, 10.85, 0]]), path("zero", [0, 25], [0, 0])];
}
/** Noise figure in dB of stages [figure dB, gain dB]. */
export const friis = (S) => { let F = 0, G = 1; S.forEach(([n, g], i) => { F += i ? (un(n) - 1) / G : un(n); G *= un(g); }); return dB(F); };
export function noiseOrder(config, state) {
  const nf = num(state, config, "nf", 0.8), g = num(state, config, "g", 20), rx = num(state, config, "rx", 6), first = str(state, config, "order", "amplifier at the antenna") === "amplifier at the antenna", x = lin(0, 12, 121), S = (L, a) => (a ? [[nf, g], [L, -L], [rx, 0]] : [[L, -L], [nf, g], [rx, 0]]), c = (a) => x.map((L) => friis(S(L, a)));
  return [within(`${first ? "at the antenna" : "at the receiver"}: ${friis(S(3, first)).toFixed(1)} dB with 3 dB of cable`, x, c(first), 0, 15), within("the other order", x, c(!first), 0, 15), within("no amplifier", x, x.map((L) => friis([[L, -L], [rx, 0]])), 0, 15)];
}
const BAND = [[400, 90, 30], [-500, 90, 42], [150, 12, 22]];
/** Power (as a factor) of the invented band at f kHz; it repeats every 2400. */
export const bandPower = (f) => { const w = ((((f + 1200) % 2400) + 2400) % 2400) - 1200; return 1 + BAND.reduce((s, [c, h, p]) => s + un(p) * Math.exp(-(Math.abs((w - c) / h) ** 4)), 0); };
export function sdrTuning(config, state) {
  const sh = num(state, config, "shift", 0), cut = num(state, config, "cut", 1200), D = int(state, config, "dec", 1), half = 1200 / D, x = lin(-half, half, 601), H = (f) => { const a = Math.abs(f); return un(-Math.min(60, a <= cut ? 0 : ((a - cut) / 40) * 60)); }, one = (f) => { const w = ((((f + 1200) % 2400) + 2400) % 2400) - 1200; return bandPower(w - sh) * H(w); };
  const y = x.map((f) => dB(range(D, (k) => one(f + k * 2 * half)).reduce((a, b) => a + b, 0) + 1e-5)), a = one(0), folded = range(D - 1, (k) => one((k + 1) * 2 * half)).reduce((s, v) => s + v, 0);
  return [path(`${(2400 / D).toFixed(0)} thousand samples a second${D > 1 ? (folded > a / 10 ? ": neighbours folded in" : ": clean at the centre") : ""}`, x, y.map((v) => clamp(v, -20, 60)))];
}
