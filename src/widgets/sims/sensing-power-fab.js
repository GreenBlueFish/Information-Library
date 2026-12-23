// src/widgets/sims/sensing-power-fab.js
//
// Simulators for radio sensing, circuit boards, power electronics, motors, the
// grid, batteries, solar and chip making. Pure functions (config, state) ->
// PlotSeries[], deterministic for a seed.

import { num, str, rng } from "./util.js";
import { diesPerWafer } from "./chips-and-radio.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
const PI = Math.PI, RAD = PI / 180, log10 = Math.log10, C0 = 299792458, dB = (r) => 10 * log10(r), un = (d) => 10 ** (d / 10), sum = (a) => a.reduce((x, y) => x + y, 0);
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
const sci = (v, d = 1) => { const p = Math.floor(log10(Math.abs(v))); return `${(v / 10 ** p).toFixed(d)}e${p}`; };

// --- Radio sensing ----------------------------------------------------------

/** Echo in dBm: sent dBm, antenna dBi, size m², GHz, metres. */
export const echo = (pt, g, s, f, R) => pt + 2 * g + dB(((C0 / f / 1e9) ** 2 * s) / ((4 * PI) ** 3 * R ** 4));
export function radarReach(config, state) {
  const pt = num(state, config, "pt", 12), g = num(state, config, "g", 20), s = 10 ** num(state, config, "s", 0), f = num(state, config, "f", 77), t = num(state, config, "t", 1), N = -174 + dB(1000 / 10 ** t) + 12, x = lin(0, 5, 251), y = x.map((l) => echo(pt, g, s, f, 10 ** l)), far = 10 ** ((echo(pt, g, s, f, 1) - N - 13) / 40);
  return [within(`echo. Safely seen to ${far < 1000 ? `${Number(far.toPrecision(2))} m` : `${(far / 1000).toPrecision(2)} km`} (13 dB over the noise)`, x, y, -180, 0), path(`noise after listening for ${10 ** t < 1 ? (10 ** t).toPrecision(1) : (10 ** t).toFixed(0)} ms`, [0, 5], [N, N])];
}
/** Strength (dB) of the sum of tones [cycles, amplitude] at q cycles, N samples. */
function toneSpectrum(tones, qs, N, hann) { const w = range(N, (n) => (hann ? 0.5 - 0.5 * Math.cos((2 * PI * n) / N) : 1)), W = sum(w), re = range(N, (n) => w[n] * sum(tones.map(([k, a, p]) => a * Math.cos((2 * PI * k * n) / N + (p ?? 0))))), im = range(N, (n) => w[n] * sum(tones.map(([k, a, p]) => a * Math.sin((2 * PI * k * n) / N + (p ?? 0))))); return qs.map((q) => { let x = 0, y = 0; for (let n = 0; n < N; n++) { const c = Math.cos((2 * PI * q * n) / N), s = -Math.sin((2 * PI * q * n) / N); x += re[n] * c - im[n] * s; y += re[n] * s + im[n] * c; } return 20 * log10(Math.hypot(x, y) / W + 1e-6); }); }
export function fmcwRange(config, state) {
  const B = num(state, config, "b", 1) * 1e9, r1 = num(state, config, "r1", 6), gap = num(state, config, "gap", 40) / 100, weak = num(state, config, "weak", 6), hann = str(state, config, "win", "Hann") === "Hann", x = lin(Math.max(0, r1 - 1.2), r1 + 3.2, 441), k = (R) => (2 * B * R) / C0, y = toneSpectrum([[k(r1), 1, 0], [k(r1 + gap), 10 ** (-weak / 20), 1.6]], x.map(k), 512, hann), dr = C0 / 2 / B;
  return [path(`cells of ${(100 * dr).toPrecision(3)} cm`, x, y.map((v) => clamp(v, -80, 5))), segs("where they are", [[r1, -80, r1, 0], [r1 + gap, -80, r1 + gap, -weak]])];
}
/** The speed that is seen for a true speed v and a fastest speed m. */
export const folded = (v, m) => ((((v + m) % (2 * m)) + 2 * m) % (2 * m)) - m;
export function dopplerFold(config, state) {
  const v = num(state, config, "v", 12), lam = C0 / (num(state, config, "f", 77) * 1e9), T = num(state, config, "t", 50) * 1e-6, M = int(state, config, "m", 128), m = lam / 4 / T, x = lin(-m, m, 601), y = toneSpectrum([[(2 * v * T * M) / lam, 1]], x.map((s) => (2 * s * T * M) / lam), M, true), seen = folded(v, m);
  return [path(`seen at ${seen.toFixed(1)} m/s${Math.abs(seen - v) > 0.01 ? `, true is ${v}` : ""}`, x, y.map((q) => clamp(q, -60, 5))), segs(`limit ${m.toFixed(1)} m/s, steps of ${(lam / 2 / M / T).toPrecision(2)} m/s`, [[-m, -60, -m, 5], [m, -60, m, 5]])];
}
export function vitalPhase(config, state) {
  const lam = 299.792 / num(state, config, "f", 60), b = num(state, config, "b", 4), h = num(state, config, "h", 0.3), n = num(state, config, "n", 0.01), move = str(state, config, "fidget", "sits still") !== "sits still", g = gauss(rng(5)), t = lin(0, 20, 801), chest = (s) => (b / 2) * Math.sin(2 * PI * 0.25 * s) + (h / 2) * (Math.sin(2 * PI * 1.15 * s) + 0.4 * Math.sin(4 * PI * 1.15 * s)) + (move ? 30 / (1 + Math.exp(-(s - 11) * 4)) : 0);
  return [path(`breath ${((2 * b) / lam).toPrecision(2)} turns, heart ${((720 * h) / lam).toPrecision(2)} degrees`, t, t.map((s) => (2 * chest(s)) / lam + n * g()))];
}
export function csiRipple(config, state) {
  const lam = 0.299792 / num(state, config, "f", 5.2), v = num(state, config, "v", 1), a = num(state, config, "a", 0.3), y = num(state, config, "y", 1), n = num(state, config, "n", 0.2), g = gauss(rng(8)), t = lin(0, 6, 1201), extra = (s) => { const x = v * (s - 3); return Math.hypot(x + 2, y) + Math.hypot(x - 2, y) - 4; }, H = t.map((s) => { const p = (2 * PI * extra(s)) / lam; return 20 * log10(Math.max(0.02, Math.hypot(1 + a * Math.cos(p), a * Math.sin(p)))) + n * g(); });
  return [path(`wave of ${(100 * lam).toFixed(1)} cm, about ${Math.round((2 * Math.abs(extra(0) - extra(3))) / lam)} ripples in all`, t, H.map((q) => clamp(q, -14, 8)))];
}
export function angleFind(config, state) {
  const N = int(state, config, "n", 8), d = num(state, config, "d", 0.5), a = num(state, config, "a1", -10), b = a + num(state, config, "sep", 20), noise = un(num(state, config, "noise", -20)), x = lin(-90, 90, 721), AF = (t, s) => { const u = PI * d * (Math.sin(t * RAD) - Math.sin(s * RAD)); return Math.abs(Math.sin(u)) < 1e-9 ? 1 : (Math.sin(N * u) / (N * Math.sin(u))) ** 2; }, y = x.map((t) => dB(AF(t, a) + (b <= 90 ? AF(t, b) : 0) + noise));
  return [path(`tells apart about ${Math.min(180, 2 * Math.asin(Math.min(1, 0.5 / N / d)) / RAD).toFixed(0)} degrees${d > 0.5 ? ", with ghosts" : ""}`, x, y.map((v) => clamp(v, -35, 3))), segs("where they are", [[a, -35, a, 0], ...(b <= 90 ? [[b, -35, b, 0]] : [])])];
}

// --- Circuit boards ---------------------------------------------------------

/** Current in A by IPC-2221 for a trace w mm wide, oz thick, warming by dT. */
export const traceAmps = (w, oz, dT, inside) => (inside ? 0.024 : 0.048) * dT ** 0.44 * ((w / 0.0254) * oz * 1.37) ** 0.725;
export function traceHeat(config, state) {
  const dT = num(state, config, "dt", 10), oz = num(state, config, "oz", 1), ins = str(state, config, "where", "outside") === "inside", x = lin(0.1, 5, 200), y = x.map((w) => traceAmps(w, oz, dT, ins)), w1 = ((1 / ((ins ? 0.024 : 0.048) * dT ** 0.44)) ** (1 / 0.725) / (oz * 1.37)) * 0.0254;
  return [within(`1 A needs ${w1.toFixed(2)} mm`, x, y, 0, 12), within("resistance of 10 cm (Ω × 10)", x, x.map((w) => (10 * 1.72e-8 * 0.1) / (w * 1e-3 * oz * 34.8e-6)), 0, 12)];
}
const cx = { add: (a, b) => [a[0] + b[0], a[1] + b[1]], inv: (a) => { const m = a[0] ** 2 + a[1] ** 2; return [a[0] / m, -a[1] / m]; } };
/** Impedance (Ω) of branches [R, L, C] side by side at f; C = 0 means none in line. */
export const parallel = (B, f) => { const w = 2 * PI * f, Y = B.reduce((s, [R, L, C]) => cx.add(s, cx.inv([R, w * L - (C ? 1 / (w * C) : 0)])), [0, 0]); return 1 / Math.hypot(...Y); };
export function decouplingZ(config, state) {
  const n = int(state, config, "n1", 4), L = num(state, config, "l", 1) * 1e-9, bulk = num(state, config, "bulk", 10) * 1e-6, pl = num(state, config, "plane", 0.5) * 1e-9, tgt = num(state, config, "tgt", 100) / 1000, B = [[0.02, 1e-8, 0]]; if (n) B.push([0.02 / n, L / n, n * 1e-7]); if (bulk) B.push([0.02, 2e-9, bulk]); if (pl) B.push([0.003, 5e-12, pl]);
  const x = lin(4, 9, 501), y = x.map((l) => parallel(B, 10 ** l)), over = x.filter((_, i) => y[i] > tgt)[0], mhz = (f) => (f >= 1e6 ? `${(f / 1e6).toPrecision(2)} MHz` : `${(f / 1e3).toPrecision(2)} kHz`);
  return [within(over === undefined ? "below the goal everywhere" : `keeps the goal up to ${mhz(10 ** over)}`, x, y.map(log10), -3, 2), path("goal", [4, 9], [log10(tgt), log10(tgt)])];
}
/** Microstrip impedance (Hammerstad): width, height, copper in mm. */
export function microstrip(w, h, t, er) { const we = w + (t / PI) * (1 + Math.log((4 * Math.E) / Math.sqrt((t / h) ** 2 + (1 / PI / (w / t + 1.1)) ** 2))) * ((1 + 1 / er) / 2), u = we / h, ee = (er + 1) / 2 + ((er - 1) / 2) * ((1 + 12 / u) ** -0.5 + (u < 1 ? 0.04 * (1 - u) ** 2 : 0)); return u <= 1 ? (60 / Math.sqrt(ee)) * Math.log(8 / u + u / 4) : (120 * PI) / Math.sqrt(ee) / (u + 1.393 + 0.667 * Math.log(u + 1.444)); }
export function traceZ0(config, state) {
  const h = num(state, config, "h", 0.2), er = num(state, config, "er", 4.3), t = num(state, config, "t", 35) / 1000, want = num(state, config, "want", 50), x = lin(0.08, 4, 393), y = x.map((w) => microstrip(w, h, t, er)); let a = 0.03, b = 20; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (microstrip(m, h, t, er) > want) a = m; else b = m; }
  return [within("impedance", x, y, 0, 200), path(a < 0.031 ? `${want} Ω would need a trace under 0.03 mm` : `${want} Ω: ${a.toFixed(a < 1 ? 2 : 1)} mm wide`, [0.08, 4], [want, want])];
}
/** Voltage at the far end of a trace after a step of 1. Times in ns. */
export function lineEnd(t, rs, rt, z0, td, tr) { const gs = (rs - z0) / (rs + z0), gl = rt >= 1e4 ? 1 : (rt - z0) / (rt + z0); let v = 0, a = (z0 / (z0 + rs)) * (1 + gl); for (let n = 0; n < 400; n++) { const s = t - (2 * n + 1) * td; if (s <= 0) break; v += a * Math.min(1, s / tr); a *= gs * gl; } return v; }
export function traceRinging(config, state) {
  const rs = num(state, config, "rs", 15), k = num(state, config, "rt", 10), rt = k >= 10 ? 1e4 : k * 1000, len = num(state, config, "len", 20), tr = num(state, config, "tr", 0.5), z0 = num(state, config, "z0", 50), td = len / 15, end = Math.max(12 * td, 3 * tr), x = lin(0, end, 600), y = x.map((t) => lineEnd(t, rs, rt, z0, td, tr)), top = Math.max(...y), last = rt >= 1e4 ? 1 : rt / (rt + rs);
  return [path(`overshoots by ${Math.max(0, 100 * (top / last - 1)).toFixed(0)}%${len > 2.5 * tr ? "" : ". Short for this edge"}`, x, y), path("where it ends up", [0, end], [last, last])];
}
const LIMIT = (f) => (f < 88 ? 40 : f < 216 ? 43.5 : f < 960 ? 46 : 54);
/** Field in dBµV/m at 3 m of harmonic n of a clock (MHz) in a loop of A cm² with I mA and edges of tr ns. */
export function loopField(n, f, A, I, tr) { const q = PI * n * f * tr * 1e-3, amp = ((2 * I * 1e-3) / (n * PI)) * Math.abs(Math.sin((n * PI) / 2)) * Math.abs(q < 1e-6 ? 1 : Math.sin(q) / q), F = n * f * 1e6; return 20 * log10((1.316e-14 * F * F * A * 1e-4 * amp) / 3 / 1e-6 + 1e-9); }
export function loopNoise(config, state) {
  const f = num(state, config, "f", 24), A = num(state, config, "a", 5), I = num(state, config, "i", 25), tr = num(state, config, "tr", 1), H = range(Math.floor(1000 / f), (i) => i + 1).filter((n) => n % 2 && n * f >= 30).map((n) => [n * f, loopField(n, f, A, I, tr)]), worst = H.reduce((m, [x, y]) => Math.max(m, y - LIMIT(x)), -99);
  return [segs(worst > 0 ? `too loud by ${worst.toFixed(0)} dB` : `${(-worst).toFixed(0)} dB below the limit`, H.filter((h) => h[1] > -20).map(([x, y]) => [x, -20, x, Math.min(80, y)])), path("limit", [30, 88, 88, 216, 216, 960, 960, 1000], [40, 40, 43.5, 43.5, 46, 46, 54, 54])];
}

// --- Power electronics and motors -------------------------------------------

/** Peak, valley and mode of a buck converter's coil current. L in H, f in Hz. */
export function buck(vi, vo, L, f, I) { const D = vo / vi, d = (vo * (1 - D)) / (L * f); if (I >= d / 2) return { D, d, lo: I - d / 2, hi: I + d / 2, cont: true }; const Dd = Math.sqrt((2 * L * f * I * vo) / (vi * (vi - vo))), hi = ((vi - vo) * Dd) / (L * f); return { D: Dd, d: hi, lo: 0, hi, cont: false, off: (Dd * vi) / vo }; }
export function buckWaves(config, state) {
  const vi = num(state, config, "vin", 12), vo = num(state, config, "vout", 5), L = num(state, config, "l", 10) * 1e-6, f = num(state, config, "f", 500) * 1e3, I = num(state, config, "load", 1), T = 1e6 / f; if (vo >= vi) return [path("a buck converter can only go down", [0, 3 * T], [I, I])];
  const b = buck(vi, vo, L, f, I), P = []; for (let k = 0; k < 3; k++) { P.push([k * T, b.lo], [(k + b.D) * T, b.hi]); if (b.cont) P.push([(k + 1) * T, b.lo]); else P.push([(k + Math.min(1, b.off)) * T, 0], [(k + 1) * T, 0]); } const fine = lin(0, 3 * T, 601), y = fine.map((x) => { const i = P.findIndex((p, j) => j && p[0] >= x - 1e-9), [a, u] = P[Math.max(0, i - 1)], [c, v] = P[Math.max(0, i)]; return c > a ? u + ((v - u) * (x - a)) / (c - a) : v; });
  return [within(`ripple ${b.d.toFixed(2)} A, on for ${(100 * b.D).toFixed(0)}%${b.cont ? "" : ". The current stops in between"}`, fine, y, -1, 7), path("load", [0, 3 * T], [I, I])];
}
export const boostRatio = (D, r) => 1 / (1 - D) / (1 + r / (1 - D) ** 2);
export function boostGain(config, state) {
  const r = num(state, config, "r", 1) / 100, d = num(state, config, "d", 0.5), x = lin(0, 0.98, 197), best = r ? 0.5 / Math.sqrt(r) : Infinity, g = boostRatio(d, r);
  return [within("without losses", x, x.map((D) => 1 / (1 - D)), 0, 11), within(r ? `real: at most ${best.toFixed(1)} times, at D = ${Math.max(0, 1 - Math.sqrt(r)).toFixed(2)}` : "real: no resistance", x, x.map((D) => boostRatio(D, r)), 0, 11), ...(g <= 11 ? [marks(`yours: ${g.toFixed(2)} times, efficiency ${(100 * g * (1 - d)).toFixed(0)}%`, [[d, g]], 0.02, 0.3)] : [])];
}
export function pwmSine(config, state) {
  const m = num(state, config, "m", 0.8), n = int(state, config, "n", 21), after = str(state, config, "show", "pulses") !== "pulses", lc = num(state, config, "lc", 3), N = 6000, x = lin(0, 1, N + 1), tri = (t) => 2 * Math.abs(2 * ((((n * t + 0.25) % 1) + 1) % 1) - 1) - 1, out = (t) => (m * Math.sin(2 * PI * t) > tri(t) ? 1 : -1), want = path("the sine that is wanted", x.filter((_, i) => i % 20 === 0), x.filter((_, i) => i % 20 === 0).map((t) => m * Math.sin(2 * PI * t)));
  if (!after) { const P = [{ x: 0, y: out(0) }]; let last = out(0); for (let i = 1; i <= N; i++) { const v = out(x[i]); if (v !== last) { P.push({ x: x[i], y: last }, { x: x[i], y: v }); last = v; } } P.push({ x: 1, y: last }); return [{ label: `${n} pulses`, points: P }, want]; }
  const w = 2 * PI * lc; let v = 0, s = 0; const y = [], h = 1 / N; for (let k = 0; k < 4 * N; k++) { s += h * (w * w * (out((k / N) % 1) - v) - 1.4 * w * s); v += h * s; if (k >= 3 * N && k % 10 === 0) y.push(v); } const xs = y.map((_, i) => (i * 10) / N), a = (2 / y.length) * sum(y.map((q, i) => q * Math.sin(2 * PI * xs[i]))), c = (2 / y.length) * sum(y.map((q, i) => q * Math.cos(2 * PI * xs[i]))), rest = Math.sqrt(Math.max(0, sum(y.map((q) => q * q)) / y.length - (a * a + c * c) / 2));
  return [path(`after the coil: rest of the pulses ${((100 * rest) / Math.sqrt((a * a + c * c) / 2)).toFixed(1)}%`, xs, y), want];
}
const DEVICE = { IGBT: [0.9, 0.022, 260e-9, 0], "silicon carbide": [0, 0.06, 40e-9, 100e-12], "gallium nitride": [0, 0.07, 14e-9, 60e-12] };
/** Loss in W of a device at V, I, f, on half of the time. */
export const deviceLoss = (k, V, I, f) => { const [v0, r, t, c] = DEVICE[k]; return 0.5 * (v0 * I + r * I * I) + (0.5 * V * I * 2 * t + 0.5 * c * V * V) * f; };
export function deviceLossSim(config, state) {
  const V = num(state, config, "v", 400), I = num(state, config, "i", 15), all = str(state, config, "show", "all three") === "all three", x = lin(0, 3.3, 200); return Object.keys(DEVICE).filter((k) => all || k === "silicon carbide").map((k) => within(`${k}: ${deviceLoss(k, V, I, 1e5).toFixed(0)} W at 100 kHz${k === "gallium nitride" && V > 650 ? " (not made for this voltage)" : ""}`, x, x.map((l) => deviceLoss(k, V, I, 10 ** l * 1e3)), 0, 120));
}
export function motorLine(config, state) {
  const V = num(state, config, "v", 12), R = num(state, config, "r", 0.5), k = num(state, config, "k", 20) / 1000, i0 = num(state, config, "i0", 0.3), L = num(state, config, "load", 60) / 1000, w0 = (V - i0 * R) / k; if (w0 <= 0) return [path("does not turn", [0, 1], [0, 0])]; const x = lin(0, w0, 101), T = (w) => k * ((V - k * w) / R - i0), w = (V - (L / k + i0) * R) / k, rpm = (q) => (q * 60) / 2 / PI / 1000, ok = w > 0, eff = (L * w) / (V * (L / k + i0));
  return [path("torque (mNm)", x.map(rpm), x.map((q) => 1000 * T(q))), path("power at the shaft (W)", x.map(rpm), x.map((q) => q * T(q))), ...(ok ? [marks(`with this load: ${(1000 * rpm(w)).toFixed(0)} rpm, ${(L / k + i0).toFixed(1)} A, ${(100 * eff).toFixed(0)}%`, [[rpm(w), 1000 * L]], rpm(w0) / 40, 25 * k * (V / R))] : [marks("too much: it stalls", [[0, Math.min(1000 * L, 1000 * T(0))]], rpm(w0) / 40, 25 * k * (V / R))])];
}
/** Speed and torque (rated = 1) at current I of a DC motor whose series coil gives `mix` of the field. */
export function dcPoint(I, r, mix, sat, v = 1) { const f = sat ? (2 * I) / (1 + I) : I, phi = 1 - mix + mix * f; return [phi * I, (v - I * r) / (1 - r) / phi]; }
export function dcKinds(config, state) {
  const r = num(state, config, "r", 6) / 100, mix = num(state, config, "mix", 40) / 100, sat = str(state, config, "sat", "yes") === "yes", v = num(state, config, "v", 100) / 100, I = lin(0.02, 4, 400); return [["shunt", 0], [`compound, ${(100 * mix).toFixed(0)}% series`, mix], ["series", 1]].map(([n, m]) => { const P = I.map((i) => dcPoint(i, r, m, sat, v)).filter(([t, w]) => t <= 3 && w >= 0 && w <= 2.5), half = dcPoint(0.5, r, m, sat, v)[1]; return path(`${n}: speed ${half.toFixed(2)} at half current`, P.map((p) => p[0]), P.map((p) => p[1])); });
}
/** Power (rated = 1) of a synchronous machine at angle d (radians). */
export const syncPower = (d, e, x, q) => (e / x) * Math.sin(d) + 0.5 * (1 / (q * x) - 1 / x) * Math.sin(2 * d);
export function loadAngle(config, state) {
  const e = num(state, config, "e", 1.4), X = num(state, config, "x", 1.2), q = num(state, config, "sal", 1), p = num(state, config, "p", 0.8), x = lin(0, 180, 361), y = x.map((d) => syncPower(d * RAD, e, X, q)), top = Math.max(...y), i = y.findIndex((v) => v >= p), at = top >= p ? x[i] : null;
  return [within(`most: ${top.toFixed(2)} at ${x[y.indexOf(top)].toFixed(0)} degrees`, x, y, -0.2, 3), path(at === null ? "load: too much, it falls out of step" : `load: leans by ${at.toFixed(0)} degrees`, [0, 180], [p, p]), ...(at === null ? [] : [marks("works here", [[at, p]], 3, 0.1)])];
}
/** Torque (rated = 1) of an induction motor at slip s. */
export const slipTorque = (s, r, x, v = 1) => (v * v * (r / s)) / ((r / s) ** 2 + x * x);
export function inductionSlip(config, state) {
  const r = num(state, config, "r", 3) / 100, X = num(state, config, "x", 20) / 100, v = num(state, config, "v", 100) / 100, L = num(state, config, "load", 1), n = lin(0, 99.9, 1000), y = n.map((q) => slipTorque(1 - q / 100, r, X, v)), top = Math.max(...y); let run = null; for (let i = n.length - 1; i > 0; i--) if (y[i] >= L) { run = n[i]; break; }
  return [within(`start ${y[0].toFixed(2)}, peak ${top.toFixed(2)}`, n, y, 0, 4), path(run === null ? "load: too much, it stops" : `load: runs at ${run.toFixed(1)}%${y[0] < L ? ", but cannot start with it" : ""}`, [0, 100], [L, L]), within("current (rated = 1), a fifth of its size", n, n.map((q) => v / Math.hypot(r / (1 - q / 100), X) / 5), 0, 4)];
}
/** Speed of a small motor (0.5 Ω, 20 mNm/A) under a PI controller. */
export function piMotor(kp, ki, set, load, lim, guard) { const R = 0.5, k = 0.02, J = 4e-5, h = 1e-4, out = []; let w = 0, I = 0; for (let n = 0; n <= 12000; n++) { const t = n * h, e = set - w, raw = kp * e + ki * I, u = clamp(raw, -lim, lim); if (!guard || raw === u || raw * e < 0) I += e * h; const T = (k * (u - k * w)) / R; w += (h * (T - (t >= 0.5 && t < 0.8 ? load : 0) - 1e-5 * w)) / J; if (n % 24 === 0) out.push([t, w]); } return out; }
export function speedLoop(config, state) {
  const s = num(state, config, "set", 300), P = piMotor(num(state, config, "kp", 0.02), num(state, config, "ki", 0.4), s, num(state, config, "load", 60) / 1000, num(state, config, "lim", 12), str(state, config, "aw", "yes") === "yes"), top = Math.max(...P.map((p) => p[1])), end = P.at(-1)[1];
  return [path(`overshoot ${Math.max(0, (100 * (top - s)) / s).toFixed(0)}%, at the end ${end.toFixed(0)}`, P.map((p) => p[0]), P.map((p) => clamp(p[1], 0, 600))), path("wanted", [0, 1.2], [s, s]), segs("load comes and goes", [[0.5, 0, 0.5, 600], [0.8, 0, 0.8, 600]])];
}

// --- The grid ---------------------------------------------------------------

export function phaseSum(config, state) {
  const A = ["a", "b", "c"].map((k) => num(state, config, k, 10)), pw = str(state, config, "show", "currents") === "power", t = lin(0, 33.33, 401), wave = (k) => (s) => Math.cos((2 * PI * 60 * s) / 1000 - (k * 2 * PI) / 3), f = (k) => (s) => A[k] * (pw ? wave(k)(s) ** 2 : wave(k)(s)), S = t.map((s) => sum([0, 1, 2].map((k) => f(k)(s)))), lo = Math.min(...S), hi = Math.max(...S);
  return [...[0, 1, 2].map((k) => path(`phase ${"ABC"[k]}`, t, t.map(f(k)))), path(pw ? `all together: from ${lo.toFixed(1)} to ${hi.toFixed(1)}` : `sum, in the neutral wire: up to ${hi.toFixed(1)} A`, t, S)];
}
export function powerFactor(config, state) {
  const phi = num(state, config, "phi", 40) * RAD, c = num(state, config, "comp", 0) / 100, p = num(state, config, "i", 0.8), q = p * Math.tan(phi) * (1 - c), t = lin(0, 33.33, 401), a = (s) => (2 * PI * 60 * s) / 1000, v = t.map((s) => Math.cos(a(s))), i = t.map((s) => p * Math.cos(a(s)) + q * Math.sin(a(s))), S = Math.hypot(p, q);
  return [path("voltage", t, v), path(`current ${S.toFixed(2)}, power factor ${(p / S).toFixed(2)}`, t, i), path(`power: ${p.toFixed(1)} on average, sloshing ${Math.abs(q).toFixed(2)}`, t, v.map((x, k) => 2 * x * i[k]))];
}
/** Power in MW at wind speed v; and the share of full power over a year with mean wind m. */
export const windPower = (v, d, cp, rated) => (v < 3 || v > 25 ? 0 : Math.min(rated, (0.5 * cp * 1.225 * PI * (d / 2) ** 2 * v ** 3) / 1e6));
export const windShare = (d, cp, rated, m) => { const h = 0.05; let s = 0; for (let v = h / 2; v < 30; v += h) s += windPower(v, d, cp, rated) * ((PI * v) / (2 * m * m)) * Math.exp((-PI / 4) * (v / m) ** 2) * h; return s / rated; };
export function windTurbine(config, state) {
  const d = num(state, config, "d", 130), cp = num(state, config, "cp", 44) / 100, r = num(state, config, "rated", 4), m = num(state, config, "mean", 7), x = lin(0, 28, 561), cf = windShare(d, cp, r, m); return [within(`full power ${(100 * cf).toFixed(0)}% of the time on average, ${(cf * r * 8.76).toFixed(1)} GWh a year`, x, x.map((v) => windPower(v, d, cp, r)), 0, 18), within("all that blows through", x, x.map((v) => (0.5 * 1.225 * PI * (d / 2) ** 2 * v ** 3) / 1e6), 0, 18)];
}
/** Share lost on a three-phase line: P in MW, V in kV, R in Ω for each wire. */
export const lineShare = (P, V, R) => (P * R) / (V * V);
export function lineLoss(config, state) {
  const P = num(state, config, "p", 100), R = (num(state, config, "r", 5) * num(state, config, "d", 100)) / 100, x = lin(0.6, 3, 241), V = [25, 115, 230, 500]; return [within(`lost on ${R.toFixed(1)} Ω in each wire`, x, x.map((l) => 100 * lineShare(P, 10 ** l, R)), 0, 100), marks(V.map((v) => `${v} kV: ${100 * lineShare(P, v, R) > 100 ? "impossible" : `${(100 * lineShare(P, v, R)).toPrecision(2)}%`}`).join(", "), V.map((v) => [log10(v), 100 * lineShare(P, v, R)]).filter((q) => q[1] <= 100), 0.03, 3)];
}
/** Frequency after a loss. All powers in shares of the grid; H in s; droop as a share. Governors as in a reheat steam turbine: 30% of the push comes at once, the rest over 8 s. */
export function gridFall(loss, H, droop, res, bat, shedding) { const h = 0.02, out = []; let f = 60, g = 0, slow = 0, b = 0, cut = 0, steps = 0; for (let n = 0; n <= 3000; n++) { const t = n * h; if (n % 10 === 0) out.push([t, f]); const d = (60 - f) / 60, on = t >= 2 ? loss : 0, want = clamp(d / droop, -0.3, res); slow += (h * (want - slow)) / 8; g += (h * (0.3 * want + 0.7 * slow - g)) / 0.3; b += (h * (clamp((60 - f - 0.05) / 0.45, 0, 1) * bat - b)) / 0.3; if (shedding && f < 59.3 - 0.2 * steps && steps < 5) { cut += 0.05; steps++; } f += (h * 60 * (g + b + cut - on + 1.2 * d)) / (2 * H); if (f < 57.5) { out.push([t, 57.5]); return { out, low: f, cut, dark: true }; } } return { out, low: Math.min(...out.map((p) => p[1])), cut, dark: false }; }
export function gridFrequency(config, state) {
  const L = num(state, config, "loss", 3) / 100, H = num(state, config, "h", 4), G = gridFall(L, H, num(state, config, "drp", 5) / 100, num(state, config, "res", 8) / 100, num(state, config, "bat", 0) / 100, str(state, config, "shed", "yes") === "yes");
  return [path(G.dark ? "blackout: below 57.5 Hz the plants leave" : `lowest ${G.low.toFixed(2)} Hz${G.cut ? `, ${(100 * G.cut).toFixed(0)}% of customers cut off` : ""}. First fall ${((60 * L) / 2 / H).toFixed(2)} Hz/s`, G.out.map((p) => p[0]), G.out.map((p) => clamp(p[1], 57.5, 60.3))), path("60 Hz", [0, 60], [60, 60]), path("cutting off begins", [0, 60], [59.3, 59.3])];
}
/** Seconds to trip (IEC normal inverse curve). */
export const relayTime = (I, set, dial) => (I <= set ? Infinity : (dial * 0.14) / ((I / set) ** 0.02 - 1));
export function relayTimes(config, state) {
  const A = [num(state, config, "i1", 200), num(state, config, "t1", 0.1)], B = [num(state, config, "i2", 500), num(state, config, "t2", 0.25)], F = num(state, config, "fault", 4000), x = lin(1.7, 4.3, 400), c = ([s, d]) => x.map((l) => log10(relayTime(10 ** l, s, d))), a = relayTime(F, ...A), b = relayTime(F, ...B), say = (t) => (t === Infinity ? "never" : `${t.toFixed(2)} s`);
  return [within(`street: ${say(a)}`, x, c(A), -1.5, 2), within(`substation: ${say(b)}`, x, c(B), -1.5, 2), segs(b - a >= 0.3 ? "this fault: right order" : b > a || a === Infinity ? "this fault: too close" : "this fault: the wrong one goes first", [[log10(F), -1.5, log10(F), 2]])];
}
/** Use a store of power p and energy e to level a day (quarter hours); 88% comes back. */
export function level(r, p, e) { if (p <= 0) return r.slice(); const q = 0.25, out = (u) => q * sum(r.map((v) => clamp(v - u, 0, p))), into = (l) => q * sum(r.map((v) => clamp(l - v, 0, p))), solve = (f, goal, up) => { let a = Math.min(...r) - 1, b = Math.max(...r) + 1; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (f(m) > goal === up) b = m; else a = m; } return (a + b) / 2; }; let u = solve(out, e, false), l = solve(into, e / 0.88, true); if (l > u) { let a = Math.min(...r), b = Math.max(...r); for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (into(m) * 0.88 > out(m)) b = m; else a = m; } u = l = (a + b) / 2; } return r.map((v) => v - clamp(v - u, 0, p) + clamp(l - v, 0, p)); }
export function dayBalance(config, state) {
  const win = str(state, config, "season", "summer") === "winter", sun = num(state, config, "sun", 12), wind = num(state, config, "wind", 2) * (win ? 1.25 : 0.8), base = num(state, config, "base", 8), bat = num(state, config, "bat", 0), hrs = num(state, config, "hrs", 4), x = lin(0, 24, 97), g = (t, m, w) => Math.exp(-(((t - m) / w) ** 2)), use = x.map((t) => (win ? 15 + 3 * g(t, 8.5, 2.5) + 5 * g(t, 18, 3) + 1.5 * g(t, 13, 4) - 1.5 * g(t, 3.5, 3) : 14 + 6.5 * g(t, 16.5, 5) + 2 * g(t, 20, 2.5) + 1 * g(t, 9, 3) - 1.5 * g(t, 4, 3))), half = win ? 4.5 : 7.4, S = x.map((t) => (Math.abs(t - 13) < half ? sun * (win ? 0.42 : 0.8) * Math.cos((PI * (t - 13)) / 2 / half) ** 1.3 : 0)), W = x.map((t) => wind * (1 + 0.25 * Math.sin((2 * PI * (t - 16)) / 24))), rest = use.map((v, i) => v - S[i] - W[i] - base), flat = level(rest, bat, bat * hrs), ramp = Math.max(...flat.slice(12).map((v, i) => v - flat[i])) / 3;
  return [path("demand", x, use.map((v) => clamp(v, -8, 26))), path("sun and wind", x, S.map((v, i) => clamp(v + W[i], -8, 26))), path(`left for others: ${Math.min(...flat).toFixed(1)} to ${Math.max(...flat).toFixed(1)} GW, climbs ${Math.max(0, ramp).toFixed(1)} GW an hour${Math.min(...flat) < 0 ? ". Below zero: too much" : ""}`, x, flat.map((v) => clamp(v, -8, 26)))];
}

// --- Batteries and solar ----------------------------------------------------

const CHEM = { NMC: [[0, 3.0], [0.05, 3.4], [0.2, 3.58], [0.5, 3.7], [0.8, 3.98], [1, 4.2]], LFP: [[0, 2.6], [0.04, 3.1], [0.12, 3.22], [0.5, 3.29], [0.9, 3.33], [0.97, 3.36], [1, 3.5]], "lead-acid": [[0, 1.92], [0.2, 1.98], [0.5, 2.05], [1, 2.13]], "sodium-ion": [[0, 1.9], [0.1, 2.4], [0.3, 2.8], [0.6, 3.1], [0.9, 3.4], [1, 3.75]] }, EMPTY = { NMC: 2.8, LFP: 2.5, "lead-acid": 1.75, "sodium-ion": 1.8 };
/** Resting voltage at charge s (0 to 1). */
export const restVolts = (k, s) => { const T = CHEM[k]; let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; return T[i][1] + ((T[i + 1][1] - T[i][1]) * (s - T[i][0])) / (T[i + 1][0] - T[i][0]); };
export function cellDischarge(config, state) {
  const k = str(state, config, "chem", "NMC"), cap = num(state, config, "cap", 3), c = num(state, config, "c", 1), T = num(state, config, "temp", 25), r = (num(state, config, "r", 90) / 1000) * Math.exp(0.045 * (25 - T)), x = lin(0, 1, 401), y = x.map((q) => restVolts(k, 1 - q) - c * r), i = y.findIndex((v) => v < EMPTY[k]), n = i < 0 ? 400 : i, V = sum(y.slice(0, Math.max(1, n))) / Math.max(1, n);
  return [path(n < 2 ? "gives nothing at this current" : `gives ${(100 * x[n]).toFixed(0)}% in ${((60 * x[n]) / c).toFixed(0)} min, ${(V * cap * x[n]).toPrecision(3)} Wh`, x.slice(0, n + 1).map((q) => q * cap), y.slice(0, n + 1).map((v) => clamp(v, 1.5, 4.4))), path("at rest", x.map((q) => q * cap), x.map((q) => restVolts(k, 1 - q)))];
}
/** Charging an NMC cell: rows of [hours, volts, C, charge]. */
export function charge(c, vmax, r, s0) { const h = 0.002, P = []; let s = s0, t = 0; while (t < 30 && P.length < 20000) { const o = restVolts("NMC", Math.min(1, s)), i = Math.min(c, (vmax - o) / r); if (i < Math.min(0.05, c / 2) || s >= 1) break; P.push([t, o + i * r, i, s]); s += i * h; t += h; } return P; }
export function cellCharge(config, state) {
  const P = charge(num(state, config, "c", 0.7), num(state, config, "vmax", 4.2), num(state, config, "r", 90) / 1000, num(state, config, "start", 5) / 100); if (P.length < 2) return [path("already full for this limit", [0, 1], [0, 0])]; const k = Math.max(1, Math.floor(P.length / 400)), Q = P.filter((_, i) => i % k === 0 || i === P.length - 1), at = P.find((p) => p[3] >= 0.8), x = Q.map((p) => p[0]);
  return [path("voltage", x, Q.map((p) => p[1])), path("current (C)", x, Q.map((p) => p[2])), path(`charge: ${at ? `80% after ${(60 * at[0]).toFixed(0)} min, ` : ""}ends at ${(100 * P.at(-1)[3]).toFixed(0)}% after ${(60 * P.at(-1)[0]).toFixed(0)} min`, x, Q.map((p) => p[3]))];
}
/** Charge of four cells (share of each one's own size) when the pack must stop. */
export function packStop(spread, small, cycles, balance, full) { const cap = [1, 1, 1 - small, 1], gap = spread * (balance ? Math.max(0, 1 - cycles / 60) : 1 + cycles / 400), have = [0, -gap, -gap * 0.3, -gap * 0.6], top = Math.min(...cap.map((c, i) => c - (c + have[i]))), q = cap.map((c, i) => c + have[i] + top), low = Math.min(...q); return { bars: q.map((v, i) => (full ? v : v - low) / cap[i]), gives: low }; }
export function packBalance(config, state) {
  const P = packStop(num(state, config, "spread", 12) / 100, num(state, config, "cap", 10) / 100, num(state, config, "cyc", 0), str(state, config, "bal", "on") === "on", str(state, config, "state", "full") === "full"), box = (i, h) => [[i - 0.3, 0, i - 0.3, h], [i - 0.3, h, i + 0.3, h], [i + 0.3, h, i + 0.3, 0]];
  return [segs(`the pack gives ${(100 * P.gives).toFixed(0)}% of one good cell`, P.bars.flatMap((b, i) => box(i + 1, 100 * b))), path("full", [0.5, 4.5], [100, 100]), path("empty", [0.5, 4.5], [0, 0])];
}
/** Best efficiency of one layer with gap g (eV) under a glowing Sun of temperature T, light gathered `conc` times. */
export function gapEfficiency(g, T = 6000, conc = 1) { const k = 8.617333e-5, geo = Math.min(1, 2.165e-5 * conc), N = (t, mu = 0) => { let s = 0; const h = 0.01; for (let e = g + h / 2; e < g + 60 * k * t && e < 12; e += h) s += (e * e * h) / (Math.exp((e - mu) / (k * t)) - 1); return s; }, sun = geo * N(T), dark = N(300), P = (geo * (PI * k * T) ** 4) / 15; let best = 0; const voc = k * 300 * Math.log(sun / dark + 1); for (let i = 1; i < 60; i++) { const v = voc * (1 - i / 200); best = Math.max(best, v * (sun - dark * (Math.exp(v / (k * 300)) - 1))); } return best / P; }
const GAPS = { silicon: 1.12, perovskite: 1.6, "gallium arsenide": 1.42, germanium: 0.66 };
export function gapLimit(config, state) {
  const T = num(state, config, "t", 6000), c = 10 ** num(state, config, "conc", 0), n = str(state, config, "mat", "silicon"), x = lin(0.3, 3.2, 117), y = x.map((g) => 100 * gapEfficiency(g, T, c)), at = 100 * gapEfficiency(GAPS[n], T, c), top = Math.max(...y); return [within(`best ${top.toFixed(1)}% at ${x[y.indexOf(top)].toFixed(2)} eV`, x, y, 0, 45), ...(at <= 45 ? [marks(`${n}: ${at.toFixed(1)}%`, [[GAPS[n], at]], 0.05, 1.5)] : [])];
}
/** Voltage of a panel of 60 cells at current I; one cell has only `lit` of the light. */
export function panelVolts(I, sun, T, lit, bypass) { const Vt = 1.1 * 8.617e-5 * (T + 273.15), Iph = ((10 * sun) / 1000) * (1 + 0.0005 * (T - 25)), voc = 0.685 - 0.0019 * (T - 25), I0 = (10 * (1 + 0.0005 * (T - 25))) / (Math.exp(voc / Vt) - 1), cell = (p) => (I < p ? Vt * Math.log((p - I) / I0 + 1) - I * 0.004 : -(I - p) * 12 - I * 0.004), good = cell(Iph), bad = cell(Iph * lit), row = 19 * good + bad; return 40 * good + (bypass ? Math.max(row, -0.5) : Math.max(row, -900)); }
export function panelIv(config, state) {
  const sun = num(state, config, "sun", 1000), T = num(state, config, "temp", 25), lit = 1 - num(state, config, "shade", 0) / 100, by = str(state, config, "byp", "yes") === "yes", top = ((10 * sun) / 1000) * (1 + 0.0005 * (T - 25)), I = lin(0, top * 0.99999, 1500), P = I.map((i) => [panelVolts(i, sun, T, lit, by), i]).filter((p) => p[0] >= 0), m = P.reduce((a, p) => (p[0] * p[1] > a[0] * a[1] ? p : a), [0, 0]), V = P.map((p) => p[0]);
  return [path("current (A)", V, P.map((p) => p[1])), path(`power: ${(m[0] * m[1]).toFixed(0)} W at ${m[0].toFixed(0)} V`, V, P.map((p) => (p[0] * p[1]) / 40)), marks("best point", [[m[0], m[1]]], 0.8, 0.3)];
}
/** Sun on a slope in kWh/m² for the middle day of month m (0 to 11). */
export function sunOn(m, lat, tilt, az, kt0) {
  const n = 30.4 * m + 15, dec = 23.45 * RAD * Math.sin((2 * PI * (284 + n)) / 365), L = lat * RAD, b = tilt * RAD, g = az * RAD, G = 1.367 * (1 + 0.033 * Math.cos((2 * PI * n) / 365)), kt = clamp(kt0 * (1 - 0.26 * Math.cos((2 * PI * (n - 10)) / 365) * Math.sign(lat || 1) * Math.min(1, Math.abs(lat) / 30)), 0.1, 0.8); let s = 0; const steps = 96;
  for (let i = 0; i < steps; i++) { const w = ((i + 0.5) / steps - 0.5) * 2 * PI, sh = Math.sin(L) * Math.sin(dec) + Math.cos(L) * Math.cos(dec) * Math.cos(w); if (sh <= 0.02) continue; const flat = G * kt * sh, kd = 1 - 1.13 * kt, D = kd * flat, B = flat - D, inc = Math.sin(dec) * (Math.sin(L) * Math.cos(b) - Math.cos(L) * Math.sin(b) * Math.cos(g)) + Math.cos(dec) * Math.cos(w) * (Math.cos(L) * Math.cos(b) + Math.sin(L) * Math.sin(b) * Math.cos(g)) + Math.cos(dec) * Math.sin(b) * Math.sin(g) * Math.sin(w); s += (B * Math.max(0, inc)) / Math.max(sh, 0.06) + (D * (1 + Math.cos(b))) / 2 + (0.2 * flat * (1 - Math.cos(b))) / 2; } return (s * 24) / steps;
}
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const sunYear = (lat, tilt, az, kt) => sum(DAYS.map((d, m) => d * sunOn(m, lat, tilt, az, kt)));
export function tiltYear(config, state) {
  const lat = num(state, config, "lat", 43), tilt = num(state, config, "tilt", 35), az = num(state, config, "az", 0), kt = num(state, config, "clear", 0.48), sn = num(state, config, "snow", 0) / 100, x = range(12, (m) => m + 1), y = x.map((m) => sunOn(m - 1, lat, tilt, az, kt) * (m <= 2 || m === 12 ? 1 - sn : 1)), all = sum(y.map((v, m) => v * DAYS[m]));
  return [path(`${all.toFixed(0)} kWh/m² in the year, about ${(0.76 * all).toFixed(0)} kWh for each kW of panels`, x, y), path("the same panel lying flat", x, x.map((m) => sunOn(m - 1, lat, 0, 0, kt)))];
}
/** A cabin near Toronto through a year: charge at each day's end, in shares. */
export function cabin(load, pv, kwh, tilt, gen, seed) { const r = rng(seed), g = gauss(r), base = range(12, (m) => sunOn(m, 43.7, tilt, 0, 0.48)), out = []; let e = kwh, w = 0, dark = 0, runs = 0, spill = 0; for (let d = 0; d < 365; d++) { const m = Math.min(11, Math.floor(d / 30.42)); w = 0.45 * w + 0.89 * g(); const sun = base[m] * clamp(1 + 0.55 * w, 0.08, 1.7), got = (pv / 1000) * sun * 0.75; e += got - load / 1000; if (e > kwh) { spill += e - kwh; e = kwh; } if (gen && e < 0.2 * kwh) { runs++; e = 0.8 * kwh; } if (e < 0) { dark++; e = 0; } out.push([d + 1, (100 * e) / kwh]); } return { out, dark, runs, spill }; }
export function cabinYear(config, state) {
  const gen = str(state, config, "gen", "no") === "yes", c = cabin(num(state, config, "load", 1900), num(state, config, "pv", 1400), num(state, config, "bat", 6.5), num(state, config, "tilt", 60), gen, int(state, config, "seed", 1));
  return [path(gen ? `generator runs on ${c.runs} days` : c.dark ? `empty on ${c.dark} days` : "never empty", c.out.map((p) => p[0]), c.out.map((p) => p[1])), path("20%", [1, 365], [20, 20])];
}

// --- Making chips -----------------------------------------------------------

/** Dies of a wafer as [x, y, good], and its faults. */
export function wafer(area, d0, clump, seed) { const r = rng(seed), g = gauss(r), a = Math.sqrt(area), R = 147, n = Math.floor(R / a) + 1, F = [], want = d0 * PI * 15 * 15; let count = Math.max(0, Math.round(want + Math.sqrt(want) * g())); while (count > 0) { const q = R * Math.sqrt(r()), t = 2 * PI * r(), k = clump ? Math.min(count, 1 + Math.floor(r() * 12)) : 1; for (let i = 0; i < k; i++) { const x = q * Math.cos(t) + (clump ? 5 * g() : 0), y = q * Math.sin(t) + (clump ? 5 * g() : 0); if (Math.hypot(x, y) < 150) F.push([x, y]); } count -= k; } const D = []; for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x = i * a, y = j * a; if (Math.max(Math.hypot(x, y), Math.hypot(x + a, y), Math.hypot(x, y + a), Math.hypot(x + a, y + a)) <= R) D.push([x, y, !F.some(([u, v]) => u >= x && u < x + a && v >= y && v < y + a)]); } return { D, F, a }; }
export function waferMap(config, state) {
  const A = num(state, config, "a", 120), d0 = num(state, config, "d0", 0.1), W = wafer(A, d0, str(state, config, "clump", "no") === "yes", int(state, config, "seed", 1)), good = W.D.filter((d) => d[2]).length, k = 0.08 * W.a, sq = ([x, y]) => [[x + k, y + k, x + W.a - k, y + k], [x + W.a - k, y + k, x + W.a - k, y + W.a - k], [x + W.a - k, y + W.a - k, x + k, y + W.a - k], [x + k, y + W.a - k, x + k, y + k]], c = lin(0, 2 * PI, 121);
  return [segs(`${good} of ${W.D.length} good: ${((100 * good) / W.D.length).toFixed(0)}% (formula ${(100 * Math.exp((-A * d0) / 100)).toFixed(0)}%)`, W.D.filter((d) => d[2]).flatMap(sq)), segs("lost", W.D.filter((d) => !d[2]).flatMap(([x, y]) => [[x + k, y + k, x + W.a - k, y + W.a - k], [x + W.a - k, y + k, x + k, y + W.a - k]])), dots(`${W.F.length} faults`, W.F), path("wafer", c.map((t) => 150 * Math.cos(t)), c.map((t) => 150 * Math.sin(t)))];
}
export function lithoCd(config, state) {
  const na = num(state, config, "na", 0.93), k = num(state, config, "k", 0.35), l = parseFloat(str(state, config, "lam", "193 nm (ArF)")), cd = (k * l) / na, x = [10, 450]; return [within(`${l} nm: ${cd.toFixed(cd < 20 ? 1 : 0)} nm`, lin(10, 450, 221), lin(10, 450, 221).map((q) => (k * q) / na), 0, 400), ...(cd <= 400 ? [marks("this light", [[l, cd]], 8, 10)] : []), within("limit of one exposure (k₁ = 0.25)", lin(...x, 221), lin(...x, 221).map((q) => (0.25 * q) / na), 0, 400)];
}
/** Light at x for equal lines and gaps of width h; sin of the first order is lam / 2h. */
export function image(x, h, lam, na, two) { const a = (n) => (n === 0 ? 0.5 : n % 2 ? ((n % 4 === 1 ? 1 : -1) * 1) / (n * PI) : 0), s = lam / (2 * h), one = (sh) => { let re = 0, im = 0; for (let n = -7; n <= 7; n++) if (Math.abs(n * s + sh) <= na + 1e-9) { const c = n === 0 ? 0.5 : a(Math.abs(n)); re += c * Math.cos((PI * n * x) / h); im += c * Math.sin((PI * n * x) / h); } return re * re + im * im; }; if (!two) return one(0); const sh = Math.min(s / 2, na); return (one(sh) + one(-sh)) / 2; }
export function lithoImage(config, state) {
  const h = num(state, config, "half", 50), l = parseFloat(str(state, config, "lam", "193 nm")), na = num(state, config, "na", 1.2), two = str(state, config, "ill", "straight") !== "straight", d = num(state, config, "dose", 0.3), x = lin(-3 * h, 3 * h, 601), y = x.map((q) => image(q, h, l, na, two)), hi = Math.max(...y), lo = Math.min(...y), con = (hi - lo) / (hi + lo), wide = (2 * h * y.filter((v) => v > d).length) / 601;
  return [path(con < 0.01 ? "only grey: no picture" : `contrast ${(100 * con).toFixed(0)}%. Gap comes out ${wide.toFixed(0)} nm wide, wanted ${h}`, x, y), path("resist dissolves above", [-3 * h, 3 * h], [d, d]), segs("gaps in the mask", [-2, 0, 2].map((k) => [k * h - h / 2, 1.4, k * h + h / 2, 1.4]))];
}
/** Oxide in µm after t hours at T °C (Deal and Grove, (100) silicon). */
export function oxide(t, T, steam, x0 = 0) { const k = 8.617e-5 * (T + 273.15), B = steam ? 386 * Math.exp(-0.78 / k) : 772 * Math.exp(-1.23 / k), BA = (steam ? 1.63e8 * Math.exp(-2.05 / k) : 6.23e6 * Math.exp(-2 / k)) / 1.68, A = B / BA, s = Math.max(x0, steam ? 0 : 0.025), tau = (s * s + A * s) / B; return (A / 2) * (Math.sqrt(1 + (t + tau) / (A * A / 4 / B)) - 1); }
export function oxideGrowth(config, state) {
  const T = num(state, config, "temp", 1000), st = str(state, config, "wet", "dry oxygen") === "steam", x0 = num(state, config, "x0", 0) / 1000, m = num(state, config, "tmax", 8), x = lin(0, m, 200); return [within(`${st ? "steam" : "dry oxygen"}: ${oxide(1, T, st, x0).toFixed(3)} µm after 1 h, ${oxide(m, T, st, x0).toFixed(3)} after ${m}`, x, x.map((t) => oxide(t, T, st, x0)), 0, 2), within(st ? "the same in dry oxygen" : "the same in steam", x, x.map((t) => oxide(t, T, !st, x0)), 0, 2)];
}
const ION = { boron: [3.35, 0.98, 7, 0.51], phosphorus: [1.2, 1, 0.9, 0.86], arsenic: [0.9, 0.91, 0.34, 0.9] };
export function implantDepth(config, state) {
  const n = str(state, config, "ion", "boron"), E = num(state, config, "e", 50), Q = 10 ** num(state, config, "dose", 14), an = num(state, config, "ann", 0), [a, p, b, q] = ION[n], R = a * E ** p, s0 = b * E ** q, s = Math.hypot(s0, an), x = lin(0, 1000, 501), peak = Q / (Math.sqrt(2 * PI) * s * 1e-7), y = x.map((d) => log10(peak * (Math.exp(-((d - R) ** 2) / 2 / s / s) + Math.exp(-((d + R) ** 2) / 2 / s / s)) + 1)); return [within(`${n}: ${R.toFixed(0)} nm deep, ± ${s.toFixed(0)}, up to ${sci(peak)} for each cm³`, x, y, 14, 22), path("silicon atoms", [0, 1000], [log10(5e22) > 22 ? 22 : log10(5e22), 22])];
}
const CHIPS = [[1971, 2.3e3], [1974, 4.5e3], [1978, 2.9e4], [1982, 1.34e5], [1985, 2.75e5], [1989, 1.2e6], [1993, 3.1e6], [1997, 7.5e6], [2000, 4.2e7], [2006, 2.91e8], [2012, 1.4e9], [2020, 1.6e10], [2023, 1.34e11]], GRAPHICS = [[1999, 1.7e7], [2006, 6.81e8], [2010, 3e9], [2016, 1.53e10], [2020, 5.42e10], [2022, 8e10], [2024, 2.08e11]];
export function mooreCount(config, state) {
  const t = num(state, config, "t", 2), y0 = num(state, config, "y0", 1971), g = str(state, config, "show", "processors and graphics chips") !== "processors", x = lin(1965, 2030, 66), P = (L) => L.map(([y, n]) => [y, log10(n)]); return [marks("processors", P(CHIPS), 0.6, 0.12), ...(g ? [marks("graphics chips", P(GRAPHICS), 0.6, 0.12)] : []), within(`doubling every ${t} years: ${sci(2300 * 2 ** ((2024 - y0) / t))} in 2024`, x, x.map((y) => log10(2300) + ((y - y0) / t) * Math.log10(2)), 2, 13)];
}
export function leakCurve(config, state) {
  const S = num(state, config, "s", 70) / 1000, vt = num(state, config, "vt", 0.3), vdd = num(state, config, "vdd", 0.7), v = vt - (num(state, config, "dibl", 30) / 1000) * vdd, x = lin(0, vdd, 241), I = (g) => { const n = S / 0.0259 / Math.LN10, u = Math.log(1 + Math.exp((g - v) / (2 * n * 0.0259))); return 1e-6 * u * u * 4 / (1 + 0.012 * u); }, off = I(0), on = I(vdd); return [within(`off ${sci(off)}, on ${sci(on)}: ratio ${sci(on / off, 0)}`, x, x.map((g) => log10(I(g))), -13, -2), segs("threshold", v > 0 && v < vdd ? [[v, -13, v, -2]] : [[0, -13, 0, -2]])];
}
/** Cost of n dies of total area A mm²; wafer in dollars. */
export function dieCost(A, n, d0, w, link, join) { const a = (A / n) * (n > 1 ? 1 + link : 1); return n * (w / diesPerWafer(a) / Math.exp((-a * d0) / 100) + (n > 1 ? join : 0)); }
export function chipletCost(config, state) {
  const n = int(state, config, "n", 4), d0 = num(state, config, "d0", 0.12), w = num(state, config, "wafer", 17) * 1000, l = num(state, config, "add", 10) / 100, j = num(state, config, "pack", 12), x = lin(50, 1600, 311), one = x.map((A) => (A > 858 ? NaN : dieCost(A, 1, d0, w, l, j))), many = x.map((A) => dieCost(A, n, d0, w, l, j)), i = x.findIndex((_, k) => many[k] < one[k]); return [within("one chip, to the limit of the machine", x, one.map((v) => (Number.isFinite(v) ? v : 1e9)), 0, 1500), within(i < 0 ? `${n} chiplets: never cheaper` : `${n} chiplets: cheaper above ${x[i].toFixed(0)} mm²`, x, many, 0, 1500)];
}
export function learningCost(config, state) {
  const l = num(state, config, "l", 28) / 100, k = num(state, config, "lead", 10), x = lin(0, 4, 161), c = (q) => 100 * (1 - l) ** Math.log2(q); return [path("cost", x, x.map((q) => c(10 ** q))), marks(`at 100 made: ${c(100).toFixed(0)}. The leader at ${100 * k}: ${c(100 * k).toFixed(0)}`, [[2, c(100)], ...(100 * k <= 1e4 ? [[2 + log10(k), c(100 * k)]] : [])], 0.05, 3)];
}
