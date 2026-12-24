// src/widgets/sims/wires-sound-algorithms.js
//
// Simulators for communication protocols, audio electronics, and algorithms and
// data structures. Pure functions (config, state) -> PlotSeries[],
// deterministic for a seed.

import { num, str, rng } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
const PI = Math.PI, log10 = Math.log10, log2 = Math.log2, dB = (r) => 20 * log10(Math.max(r, 1e-9)), sum = (a) => a.reduce((x, y) => x + y, 0);
const path = (label, xs, ys) => ({ label, points: xs.map((x, i) => ({ x, y: ys[i] })) });
/** Separate line segments, each [x1, y1, x2, y2]. */
const segs = (label, S) => ({ label, points: S.flatMap(([a, b, c, d]) => [{ x: a, y: b, move: true }, { x: c, y: d }]) });
/** Points marked with crosses of half width w and half height h. */
const marks = (label, P, w, h) => segs(label, P.flatMap(([x, y]) => [[x - w, y, x + w, y], [x, y - h, x, y + h]]));
/** Outlined boxes, each [x, y, width, height]. */
const boxes = (label, B) => ({ label, points: B.flatMap(([x, y, w, h]) => [{ x, y, move: true }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }]) });
/** The part of a curve between two heights. */
const within = (label, xs, ys, lo, hi) => { const points = []; let open = false; xs.forEach((x, i) => { const ok = ys[i] >= lo && ys[i] <= hi; if (ok) points.push(open ? { x, y: ys[i] } : { x, y: ys[i], move: true }); open = ok; }); return { label, points }; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (s, c, k, d) => Math.round(num(s, c, k, d));
const seeded = (s, c, base) => rng(base + 101 * int(s, c, "seed", 1));
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** A row of levels as a line that jumps, each `w` long, from x0, drawn at height y. */
const levels = (label, L, y = 0, w = 1, x0 = 0, h = 1) => ({ label, points: L.flatMap((v, i) => [{ x: x0 + i * w, y: y + h * v }, { x: x0 + (i + 1) * w, y: y + h * v }]) });
const lowFirst = (b) => range(8, (i) => (b >> i) & 1);

// --- Protocols --------------------------------------------------------------

/** Bits of one UART character: start, eight data bits, parity if any, stop. */
export function uartFrame(byte, parity = "none") { const d = lowFirst(byte), ones = sum(d); return [0, ...d, ...(parity === "none" ? [] : [(ones + (parity === "odd" ? 1 : 0)) % 2]), 1]; }
/** What a receiver reads whose bit time is (1 + err) of the sender's. */
export function uartRead(bits, err) { const at = bits.map((_, k) => (k + 0.5) * (1 + err)), see = at.map((t) => (t >= bits.length ? 1 : bits[Math.floor(t)])); return { at, see, byte: sum(range(8, (i) => see[1 + i] << i)), stop: see.at(-1) === 1 }; }
export function uartSim(config, state) {
  const byte = int(state, config, "byte", 65), par = str(state, config, "par", "none"), B = uartFrame(byte, par), R = uartRead(B, num(state, config, "err", 0) / 100), ch = R.byte > 32 && R.byte < 127 ? ` (${String.fromCharCode(R.byte)})` : "", okPar = par === "none" || (sum(R.see.slice(1, 10)) + (par === "odd" ? 1 : 0)) % 2 === 0;
  return [levels("line", [1, ...B, 1, 1], 0, 1, -1), marks(!R.stop ? "framing error" : !okPar ? `reads ${R.byte}, parity wrong` : `reads ${R.byte}${ch}${R.byte === byte ? "" : `, sent was ${byte}`}`, R.at.map((t, i) => [t, R.see[i]]), 0.12, 0.09)];
}
export function spiModes(config, state) {
  const mode = Number(str(state, config, "mode", "0")), byte = int(state, config, "byte", 166), cpol = mode >> 1, cpha = mode & 1, bits = range(8, (i) => (byte >> (7 - i)) & 1), clk = [{ x: -0.5, y: 2 + cpol }];
  for (let i = 0; i < 16; i++) { const x = 0.5 + i / 2, a = i % 2 ? 1 - cpol : cpol, b = 1 - a; clk.push({ x, y: 2 + a }, { x, y: 2 + b }); } clk.push({ x: 9, y: 2 + cpol });
  const off = cpha ? 0.5 : 0, data = [{ x: -0.5, y: 0 }, { x: off, y: 0 }]; bits.forEach((b, i) => data.push({ x: off + i, y: b }, { x: off + i + 1, y: b })); data.push({ x: off + 8, y: 0 }, { x: 9, y: 0 });
  const at = bits.map((b, i) => [off + i + 0.5, b]), rising = (cpol ^ cpha) === 0; return [{ label: `clock, rests ${cpol ? "high" : "low"}`, points: clk }, { label: `data ${bits.join("")}`, points: data }, marks(`read on the ${rising ? "rising" : "falling"} edge`, at, 0.12, 0.12), segs("moment of reading", at.map(([x]) => [x, 1.15, x, 1.9]))];
}
export function i2cRise(config, state) {
  const R = num(state, config, "r", 4.7) * 1e3, C = num(state, config, "c", 100) * 1e-12, m = str(state, config, "mode", "400 kHz"), [max, half] = { "100 kHz": [1000, 4000], "400 kHz": [300, 600], "1 MHz": [120, 260] }[m], tr = 0.8473 * R * C * 1e9, x = lin(0, Math.max(half * 2, tr * 2.5), 300), weak = 2.9 / R > 3.001e-3;
  return [path(`rises in ${tr.toFixed(0)} ns: ${tr <= max ? "good" : "too slow"}${weak ? ", but too strong to pull down" : ""}`, x, x.map((t) => 1 - Math.exp((-t * 1e-9) / R / C))), segs(`30% and 70%, at most ${max} ns apart`, [[0, 0.3, x.at(-1), 0.3], [0, 0.7, x.at(-1), 0.7]])];
}
export const stuffBits = (b) => { const o = []; let n = 0; for (const v of b) { o.push(v); n = v ? n + 1 : 0; if (n === 6) { o.push(0); n = 0; } } return o; };
export const nrzi = (b, l = 1) => b.map((v) => (v ? l : (l ^= 1)));
export function usbNrzi(config, state) {
  const d = [...lowFirst(int(state, config, "a", 63)), ...lowFirst(int(state, config, "b", 255))], on = str(state, config, "stuff", "yes") === "yes", s = on ? stuffBits(d) : d, w = nrzi(s); let run = 0, best = 0; w.forEach((v, i) => { run = i && v === w[i - 1] ? run + 1 : 1; best = Math.max(best, run); });
  const extra = []; let n = 0; if (on) s.forEach((v, i) => { if (n === 6) { extra.push(i); n = 0; return; } n = v ? n + 1 : 0; });
  return [levels(`wire: longest rest ${best} bits`, [1, ...w], 0, 1, -1), marks(`ones among the ${s.length} bits`, s.map((v, i) => [i + 0.5, v]).filter((p) => p[1]).map(([x]) => [x, 1.2]), 0.15, 0.05), marks(`slipped in: ${extra.length}`, extra.map((i) => [i + 0.5, -0.15]), 0.3, 0.08)];
}
/** Useful Mb/s for frames that carry `size` bytes. */
export const etherShare = (size, rate, headers) => { const s = Math.max(46, size); return (rate * Math.max(0, size - (headers ? 40 : 0))) / (s + 38); };
export function ethernetShare(config, state) {
  const rate = { "100 million": 100, "1 billion": 1000, "10 billion": 10000 }[str(state, config, "rate", "1 billion")], ip = str(state, config, "ip", "yes") === "yes", n = int(state, config, "size", 1500), x = lin(46, 1500, 300), y = etherShare(n, rate, ip);
  return [path("your data", x, x.map((s) => etherShare(s, rate, ip))), path("wire speed", [46, 1500], [rate, rate]), marks(`${n} bytes: ${y.toFixed(0)} Mb/s, ${((100 * y) / rate).toFixed(0)}%, ${Math.round((rate * 1e6) / 8 / (Math.max(46, n) + 38)).toLocaleString("en-CA")} frames a second`, [[n, y]], 25, rate * 0.03)];
}
export const PCIE = { 1: 0.25, 2: 0.5, 3: 8 * (128 / 130) / 8, 4: 16 * (128 / 130) / 8, 5: 32 * (128 / 130) / 8 };
export function pcieShare(config, state) {
  const g = str(state, config, "gen", "4"), L = Number(str(state, config, "lanes", "4")), raw = PCIE[g] * L, x = lin(2, 12, 200), n = int(state, config, "size", 8), f = (l) => (raw * 2 ** l) / (2 ** l + 24);
  return [path("your data", x, x.map(f)), path(`the link: ${raw.toFixed(1)} GB/s`, [2, 12], [raw, raw]), marks(`${2 ** n} bytes: ${f(n).toPrecision(3)} GB/s, ${((100 * f(n)) / raw).toFixed(0)}%`, [[n, f(n)]], 0.2, raw * 0.04)];
}
/** Eleven-bit arbitration: what each sends, when it gives up, and the bus. */
export function arbitrate(ids) { const lost = ids.map(() => 11), bus = []; for (let k = 0; k < 11; k++) { const on = ids.map((_, i) => i).filter((i) => lost[i] === 11), bit = (i) => (ids[i] >> (10 - k)) & 1, l = Math.min(...on.map(bit)); bus.push(l); on.forEach((i) => { if (bit(i) > l) lost[i] = k; }); } return { lost, bus }; }
export function canArbitration(config, state) {
  const ids = [int(state, config, "a", 1100), int(state, config, "b", 1090), int(state, config, "c", 1200)], { lost, bus } = arbitrate(ids), out = ids.map((id, i) => levels(lost[i] === 11 ? `${"ABC"[i]} wins` : `${"ABC"[i]} stops at bit ${lost[i] + 1}`, [0, ...range(lost[i] === 11 ? 11 : lost[i] + 1, (k) => (id >> (10 - k)) & 1)], 4.2 - 1.4 * i, 1, -1));
  return [...out, levels("bus: low if anyone pulls", [0, ...bus], 0, 1, -1)];
}
/** Longest bus in m: the signal must go there and back before the bit is read. */
export const canMetres = (kbps, delay, point) => Math.max(0, ((1e6 / kbps) * point - delay) / 10);
export function canLength(config, state) {
  const d = num(state, config, "delay", 250), at = num(state, config, "at", 500), p = num(state, config, "point", 80) / 100, x = lin(1, 3, 200), m = canMetres(at, d, p); return [within("longest bus, 5 ns for each metre", x, x.map((l) => log10(Math.max(1e-3, canMetres(10 ** l, d, p)))), 0, 4), marks(m >= 1 ? `${at} kb/s: ${Number(m.toPrecision(2))} m` : `${at} kb/s: impossible`, m >= 1 ? [[log10(at), log10(m)]] : [], 0.04, 0.09), marks("rules of thumb", [[3, log10(40)], [log10(500), 2], [log10(125), log10(500)]], 0.025, 0.06)];
}

// --- Audio ------------------------------------------------------------------

/** Pickup (R, L) into a cable (F) and a load (ohm): share of its voltage that arrives. */
export const pickupGain = (f, L, R, C, load) => { const w = 2 * PI * f; return 1 / Math.hypot(1 + R / load - w * w * L * C, w * (R * C + L / load)); };
export function pickupLoad(config, state) {
  const L = num(state, config, "l", 3), R = num(state, config, "r", 7) * 1e3, C = (num(state, config, "len", 5) * 100 + 200) * 1e-12, Z = num(state, config, "load", 200) * 1e3, x = lin(log10(50), log10(20000), 300), y = x.map((l) => dB(pickupGain(10 ** l, L, R, C, Z))), top = Math.max(...y), i = y.indexOf(top), low = y[0];
  return [within(top - low > 0.5 ? `peak of ${(top - low).toFixed(1)} dB at ${(10 ** x[i] / 1000).toFixed(1)} kHz` : `no peak, ${(-low).toFixed(1)} dB lost`, x, y, -30, 15), within("into 1 MΩ with 1 m of cable", x, x.map((l) => dB(pickupGain(10 ** l, L, R, 3e-10, 1e6))), -30, 15)];
}
export const stageGain = (f, g, gbw, R, C) => (g / Math.hypot(1, (f * g) / gbw)) * (1 / Math.hypot(1, 1 / (2 * PI * f * R * C)));
export function opampGain(config, state) {
  const g = num(state, config, "g", 11), B = num(state, config, "gbw", 3) * 1e6, C = num(state, config, "c", 100) * 1e-9, R = num(state, config, "r", 100) * 1e3, x = lin(0, 7, 351), hi = B / g, lo = 1 / (2 * PI * R * C), say = (f) => (f >= 1e6 ? `${(f / 1e6).toPrecision(2)} MHz` : f >= 1000 ? `${Number((f / 1000).toPrecision(3))} kHz` : `${Number(f.toPrecision(2))} Hz`);
  return [within(`from ${say(lo)} to ${say(hi)}`, x, x.map((l) => dB(stageGain(10 ** l, g, B, R, C))), -20, 70), within("the most the chip can give", x, x.map((l) => dB(B / 10 ** l)), -20, 70), segs("what you hear", [[log10(20), -20, log10(20), 70], [log10(20000), -20, log10(20000), 70]])];
}
/** Clip v: hard at 1, softly like diodes in feedback, or the upper side at `up`. */
export const clip = (v, kind, up = 1) => (kind === "soft" ? Math.tanh(v) : kind === "one side" ? clamp(v, -2, up) : clamp(v, -1, 1));
/** Strengths of harmonics 1 to n of a sine of height a after clipping. */
export function harmonics(a, kind, up, n = 15) { const N = 1024, y = range(N, (i) => clip(a * Math.sin((2 * PI * (i + 0.5)) / N), kind, up)); return range(n, (k) => { let c = 0, s = 0; y.forEach((v, i) => { const p = (2 * PI * (k + 1) * (i + 0.5)) / N; c += v * Math.cos(p); s += v * Math.sin(p); }); return (2 / N) * Math.hypot(c, s); }); }
const thd = (h) => (100 * Math.hypot(...h.slice(1))) / h[0];
export function clipWave(config, state) {
  const a = 0.5 * 10 ** (num(state, config, "drive", 12) / 20), kind = str(state, config, "kind", "hard"), up = num(state, config, "asym", 1), x = lin(0, 2, 801), clean = x.map((t) => a * Math.sin(2 * PI * t)); return [within("wanted", x, clean, -2.35, 2.35), path(`given: THD ${thd(harmonics(a, kind, up, 40)).toFixed(1)}%`, x, clean.map((v) => clip(v, kind, up)))];
}
export function clipHarmonics(config, state) {
  const a = 0.5 * 10 ** (num(state, config, "drive", 18) / 20), kind = str(state, config, "kind", "hard"), up = num(state, config, "asym", 1), h = harmonics(a, kind, up), y = h.map((v) => dB(v / h[0])), pick = (o) => y.map((v, i) => [i + 1, v]).filter(([k, v]) => k % 2 === o && v > -70).map(([k, v]) => [k, -70, k, v]); return [segs(pick(0).length ? "odd" : "odd only", pick(1)), ...(pick(0).length ? [segs("even", pick(0))] : [])];
}
/** Class B output stage: input v, each side open by b already; feedback of g. */
export function kink(v, b, g) { const dead = Math.max(0, 0.7 - b), out = (u) => (Math.abs(u) <= dead ? 0 : u - Math.sign(u) * dead); let lo = -20, hi = 20; const goal = v; for (let i = 0; i < 40; i++) { const y = (lo + hi) / 2; if (out(goal + g * (goal - y)) > y) lo = y; else hi = y; } return (lo + hi) / 2; }
export function crossoverKink(config, state) {
  const a = num(state, config, "amp", 2), b = num(state, config, "bias", 0), g = num(state, config, "fb", 0), N = 512, x = lin(0, 2, 601), wave = range(N, (i) => kink(a * Math.sin((2 * PI * (i + 0.5)) / N), b, g)), h = range(25, (k) => { let s = 0; wave.forEach((v, i) => (s += v * Math.sin((2 * PI * (k + 1) * (i + 0.5)) / N))); return (2 / N) * Math.abs(s); });
  return [path("wanted", x, x.map((t) => a * Math.sin(2 * PI * t))), path(h[0] < 1e-6 ? "given: nothing at all" : `given: THD ${Number(thd(h).toPrecision(2))}%`, x, x.map((t) => kink(a * Math.sin(2 * PI * t), b, g)))];
}
/** Share of power that becomes sound at a share v of the largest voltage; rest: idle power as a share of full output. */
export const classShare = (cls, v, rest) => { const out = v * v; return out / ((cls === "A" ? 2 : cls === "D" ? out * 1.06 + 0.01 : (4 / PI) * v) + rest); };
export function ampEfficiency(config, state) {
  const c = str(state, config, "cls", "A"), r = num(state, config, "rest", 1) / 100, x = lin(0.005, 1, 200), at = (k) => 100 * classShare(k, 0.1, r); return [path(`class AB: ${at("B").toFixed(1)}% at a tenth, ${(100 * classShare("B", 1, r)).toFixed(0)}% at most`, x, x.map((v) => 100 * classShare("B", v, r))), path(`class ${c}: ${at(c).toFixed(1)}% at a tenth, ${(100 * classShare(c, 1, r)).toFixed(0)}% at most`, x, x.map((v) => 100 * classShare(c, v, r)))];
}
export function toneFilter(config, state) {
  const kind = str(state, config, "kind", "low pass"), f0 = 1 / (2 * PI * num(state, config, "r", 10) * 1e3 * num(state, config, "c", 10) * 1e-9), q = num(state, config, "q", 6), x = lin(1, 5, 400), H = (f) => { const u = f / f0; return kind === "low pass" ? 1 / Math.hypot(1, u) : kind === "high pass" ? u / Math.hypot(1, u) : kind === "both" ? u / (1 + u * u) : (u * q) / Math.hypot(q * (1 - u * u), u); };
  return [within(`${kind === "both" ? "low and high pass, " : ""}${kind === "wah" ? "peak" : "corner"} at ${f0 >= 1000 ? `${(f0 / 1000).toPrecision(3)} kHz` : `${f0.toPrecision(3)} Hz`}`, x, x.map((l) => dB(H(10 ** l))), -40, 25)];
}
export function combDelay(config, state) {
  const T = num(state, config, "ms", 1) / 1000, m = num(state, config, "mix", 90) / 100, g = num(state, config, "fb", 0) / 100, x = lin(0, 5000, 1201), H = (f) => { const p = 2 * PI * f * T, dr = 1 - g * Math.cos(p), di = g * Math.sin(p), nr = dr + m * Math.cos(p), ni = di - m * Math.sin(p); return Math.hypot(nr, ni) / Math.hypot(dr, di); };
  return [path(`teeth every ${(1 / T).toFixed(0)} Hz`, x, x.map((f) => clamp(dB(H(f)), -40, 25)))];
}
const WAVES = { saw: (n) => 1 / n, square: (n) => (n % 2 ? 1 / n : 0), triangle: (n) => (n % 2 ? 1 / n / n : 0) };
/** Ladder of `p` equal stages with feedback k at f over the cut-off. */
export const ladder = (u, k, p) => { const r = Math.hypot(1, u) ** p, a = p * Math.atan(u); return 1 / Math.hypot(r * Math.cos(a) + k, r * Math.sin(a)); };
export function synthVoice(config, state) {
  const w = WAVES[str(state, config, "wave", "saw")], f = num(state, config, "note", 110), c = num(state, config, "cut", 800), p = str(state, config, "poles", "four stages") === "four stages" ? 4 : 2, k = num(state, config, "q", 0), n = 24, x = lin(0.5, n, 300), keep = range(n, (i) => i + 1).filter((i) => w(i) > 0), y = (i) => dB(w(i) * ladder((i * f) / c, k, p)); return [segs(`${keep.filter((i) => y(i) > -40).length} harmonics above -40 dB`, keep.filter((i) => y(i) > -70).map((i) => [i, -70, i, Math.min(25, y(i))])), within("raw wave", keep, keep.map((i) => dB(w(i))), -70, 25), within("filter", x, x.map((i) => dB(ladder((i * f) / c, k, p))), -70, 25)];
}
/** Loudness at t: straight attack, then falls that slow down, as with a capacitor. */
export function envelope(t, a, d, s, r, hold) { const on = (u) => (u <= 0 ? 0 : u < a ? u / a : s + (1 - s) * Math.exp((-4 * (u - a)) / d)); return t <= hold ? on(t) : on(hold) * Math.exp((-4 * (t - hold)) / r); }
export function adsr(config, state) {
  const [a, d, s, r, h] = [num(state, config, "a", 0.05), num(state, config, "d", 0.3), num(state, config, "s", 60) / 100, num(state, config, "r", 0.5), num(state, config, "hold", 1.5)], x = lin(0, h + r * 1.3 + 0.1, 600); return [path("loudness", x, x.map((t) => envelope(t, a, d, s, r, h))), segs("key goes up", [[h, 0, h, 1.1]])];
}
/** Bessel function J_n(x) by its integral. */
export const bessel = (n, x) => { const N = 200; let s = 0; for (let i = 0; i < N; i++) { const t = (PI * (i + 0.5)) / N; s += Math.cos(n * t - x * Math.sin(t)); } return s / N; };
export function fmSpectrum(config, state) {
  const fc = num(state, config, "fc", 400), fm = num(state, config, "fm", 400), I = num(state, config, "i", 2), T = new Map(); for (let n = -20; n <= 20; n++) { const f = fc + n * fm, a = bessel(Math.abs(n), I) * (n < 0 && n % 2 ? -1 : 1), k = Math.round(Math.abs(f)); T.set(k, (T.get(k) ?? 0) + (f < 0 ? -a : a)); } T.delete(0);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a), g = gcd(Math.round(fc), Math.round(fm)), P = [...T].filter(([f, a]) => Math.abs(a) > 0.01 && f <= 8000); return [segs(g >= 50 ? `whole multiples of ${g} Hz` : "no common root that you could hear", P.map(([f, a]) => [f, 0, f, Math.abs(a)])), segs("first tone", [[fc, 0, fc, 0.04]])];
}
/** Closed box: strength in dB at f. */
export const boxLevel = (f, fs, q, vas, vb) => { const k = Math.sqrt(1 + vas / vb), Q = q * k, u = f / (fs * k); return dB((u * u) / Math.hypot(1 - u * u, u / Q)); };
export function speakerBox(config, state) {
  const fs = num(state, config, "fs", 38), q = num(state, config, "q", 0.38), V = num(state, config, "vas", 28), b = num(state, config, "vb", 12), k = Math.sqrt(1 + V / b), x = lin(1, 3, 400), y = x.map((l) => boxLevel(10 ** l, fs, q, V, b)), i = y.findIndex((v) => v >= -3); return [within(`Q of the box ${(q * k).toFixed(2)}, resonance ${(fs * k).toFixed(0)} Hz, -3 dB at ${(10 ** x[i]).toFixed(0)} Hz`, x, y, -30, 10), within("in a very large box", x, x.map((l) => boxLevel(10 ** l, fs, q, V, 1e6)), -30, 10)];
}
/** Low and high part [re, im] of a crossover at u = f / fc. */
export function crossParts(type, u) { const div = ([a, b], [c, d]) => [(a * c + b * d) / (c * c + d * d), (b * c - a * d) / (c * c + d * d)], mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c]; if (type.startsWith("one")) return [div([1, 0], [1, u]), div([0, u], [1, u])]; const Q = type.includes("two parts (Linkwitz") ? 0.5 : Math.SQRT1_2, D = [1 - u * u, u / Q], L = div([1, 0], D), H = div([-u * u, 0], D); return type.startsWith("four") ? [mul(L, L), mul(H, H)] : [L, H]; }
export function crossoverSum(config, state) {
  const fc = num(state, config, "fc", 2500), type = str(state, config, "type", "four parts (Linkwitz-Riley)"), sg = str(state, config, "pol", "normal") === "normal" ? 1 : -1, off = num(state, config, "off", 0) / 1000, x = lin(log10(100), log10(20000), 400), P = x.map((l) => { const f = 10 ** l, [L, H] = crossParts(type, f / fc), p = (-2 * PI * f * off) / 343, h = [H[0] * Math.cos(p) - H[1] * Math.sin(p), H[0] * Math.sin(p) + H[1] * Math.cos(p)]; return [dB(Math.hypot(...L)), dB(Math.hypot(...H)), dB(Math.hypot(L[0] + sg * h[0], L[1] + sg * h[1]))]; }), S = P.map((p) => p[2]);
  return [within("woofer", x, P.map((p) => p[0]), -40, 10), within("tweeter", x, P.map((p) => p[1]), -40, 10), path(`together: from ${Math.max(-40, Math.min(...S)).toFixed(0)} to ${Math.max(...S).toFixed(0)} dB`.replaceAll("-0 ", "0 "), x, S.map((v) => clamp(v, -40, 10)))];
}
export const safeHours = (L, rule) => (rule.startsWith("NIOSH") ? 8 * 2 ** ((85 - L) / 3) : (40 / 7) * 2 ** ((80 - L) / 3));
export function listeningTime(config, state) {
  const R = ["NIOSH, at work", "WHO, leisure"], r = str(state, config, "rule", R[0]), L = num(state, config, "level", 95), h = safeHours(L, r), x = lin(75, 115, 100), say = h >= 24 ? "all day" : h >= 1 ? `${h.toFixed(1)} hours` : h >= 1 / 60 ? `${Number((60 * h).toPrecision(2))} minutes` : `${(3600 * h).toFixed(0)} seconds`; return [...R.map((q) => within(q, x, x.map((l) => log10(safeHours(l, q))), -3, log10(24))), marks(`${L} dB: ${say} a day`, h <= 24 ? [[L, log10(h)]] : [], 0.8, 0.12)];
}

// --- Growth, arrays, hashing ------------------------------------------------

export function growth(config, state) {
  const s = num(state, config, "step", 9), c = num(state, config, "c", 1), n = num(state, config, "n", 6), x = lin(0.5, 9, 300), F = [["n log n", (l) => l + log10(Math.max(1, l * log2(10)))], ["n", (l) => l], ["n²", (l) => 2 * l + log10(c)], ["2ⁿ", (l) => 10 ** l * log10(2)]], say = (e) => (e > 17.6 ? "longer than the age of the universe" : e > 7.5 ? `${Number((10 ** e / 3.156e7).toPrecision(2)).toLocaleString("en-CA")} years` : e > 4.94 ? `${Number((10 ** e / 86400).toPrecision(2))} days` : e > 3.56 ? `${Number((10 ** e / 3600).toPrecision(2))} h` : e > 1.78 ? `${Number((10 ** e / 60).toPrecision(2))} min` : e > -0.3 ? `${Number((10 ** e).toPrecision(2))} s` : e > -3.3 ? `${Number((10 ** e * 1e3).toPrecision(2))} ms` : e > -6.3 ? `${Number((10 ** e * 1e6).toPrecision(2))} µs` : "under 1 µs");
  return [...F.map(([k, f]) => within(`${k}: ${say(f(n) - s)}`, x, x.map((l) => f(l) - s), -10, 20)), segs("one day", [[0.5, 4.94, 9, 4.94]])];
}
export function masterLevels(config, state) {
  const a = int(state, config, "a", 2), b = int(state, config, "b", 2), d = num(state, config, "d", 1), D = 10, q = a / b ** d, W = range(D + 1, (k) => q ** k), S = sum(W), e = log2(a) / log2(b), near = Math.abs(q - 1) < 1e-9, p = (v) => Number(v.toFixed(2)), pow = (v) => (v === 0 ? "1" : v === 1 ? "n" : `n^${p(v)}`); return [boxes(near ? `equal: ${d === 0 ? "" : `${pow(d)} · `}log n` : q < 1 ? `at the root: ${pow(d)}` : `at the leaves: ${pow(e)}`, W.map((w, k) => [k - 0.35, 0, 0.7, (100 * w) / S]))];
}
/** Copies made by n appends to an array that grows by g. */
export function appendCopies(n, g) { let size = 0, cap = 1; return range(n, () => { let c = 0; if (size === cap) { c = size; cap = Math.max(cap + 1, Math.floor(cap * g)); } size++; return c; }); }
export function amortisedArray(config, state) {
  const g = num(state, config, "g", 2), n = int(state, config, "n", 100), c = appendCopies(n, g), one = str(state, config, "show", "all copies so far, per append").startsWith("each"), x = range(n, (i) => i + 1), tot = sum(c); let s = 0; const run = c.map((v, i) => (s += v) / (i + 1));
  return one ? [segs(`single appends, largest ${Math.max(...c)}${Math.max(...c) > 20 ? " (cut off at 20)" : ""}`, x.map((k, i) => [k, 0, k, Math.min(20, c[i])]).filter((q) => q[3] > 0))] : [within(`so far ${(tot / n).toFixed(2)} for each append`, x, run, 0, 20), within(`never above ${(g / (g - 1)).toFixed(1)}`, [1, n], [g / (g - 1), g / (g - 1)], 0, 20)];
}
/** Time in ns of one step through data of `bytes`: a chain of random jumps, and a plain walk. */
export function memoryStep(bytes, mem) { const L = [[48e3, 1], [2e6, 4], [32e6, 14]]; let left = 1, t = 0; for (const [size, ns] of L) { const hit = Math.min(1, size / bytes), here = Math.max(0, hit - (1 - left)); t += here * ns; left -= here; } return t + left * mem; }
export function cacheWalk(config, state) {
  const nodes = num(state, config, "node", 24), mem = num(state, config, "mem", 90), far = str(state, config, "kind", "list, nodes scattered") === "list, nodes scattered", x = lin(3, 9, 300), arr = () => 0.35, list = (b) => (far ? memoryStep(b * (nodes / 8), mem) : Math.max(1, (0.35 * nodes) / 8)), r = list(1e9) / arr(1e9);
  return [path("array of 8-byte numbers", x, x.map(() => log10(arr()))), path(`${far ? "list, scattered" : "list, in order"}: ${r.toFixed(0)} times slower at 1 GB`, x, x.map((l) => log10(list(10 ** l))))];
}
/** Fill a table of m places with n random keys; returns places and the looks each key needs. */
export function fillTable(m, n, kind, r) { const gcd = (a, b) => (b ? gcd(b, a % b) : a), step = () => { for (;;) { const q = 1 + Math.floor(r() * (m - 1)); if (gcd(m, q) === 1) return q; } }; const slot = new Array(m).fill(-1), looks = [], chain = new Array(m).fill(0); for (let k = 0; k < n; k++) { const h = Math.floor(r() * m), s = kind === "linear probing" ? 1 : step(); if (kind === "chaining") { looks.push(++chain[h]); continue; } let i = h, c = 1; while (slot[i] >= 0) { i = (i + s) % m; c++; } slot[i] = k; looks.push(c); } return { slot, looks, chain }; }
export const looksMiss = (a, kind) => (kind === "chaining" ? 1 + a : kind === "linear probing" ? 0.5 * (1 + 1 / (1 - a) ** 2) : 1 / (1 - a));
export const looksHit = (a, kind) => (kind === "chaining" ? 1 + a / 2 : kind === "linear probing" ? 0.5 * (1 + 1 / (1 - a)) : Math.log(1 / (1 - a)) / a);
export function hashLoad(config, state) {
  const kind = str(state, config, "kind", "linear probing"), m = int(state, config, "m", 512), r = seeded(state, config, 9), x = lin(0.02, 0.97, 190), n = Math.floor(0.95 * m), { looks } = fillTable(m, n, kind, r), step = Math.max(1, Math.floor(n / 40)), P = []; let s = 0; looks.forEach((v, i) => { s += v; if ((i + 1) % step === 0) P.push([(i + 1) / m, s / (i + 1)]); });
  return [within("key is not there", x, x.map((a) => looksMiss(a, kind)), 0, 12), within("key is there", x, x.map((a) => looksHit(a, kind)), 0, 12), marks("measured, key is there", P.filter((p) => p[1] <= 12), 0.006, 0.12)];
}
export function hashClusters(config, state) {
  const load = num(state, config, "load", 70) / 100, kind = str(state, config, "kind", "linear probing"), W = 32, H = 8, m = W * H, { slot, looks } = fillTable(m, Math.round(load * m), kind, seeded(state, config, 9)), full = slot.map((v) => v >= 0); let best = 0, run = 0; for (let i = 0; i < 2 * m; i++) { run = full[i % m] ? run + 1 : 0; best = Math.max(best, Math.min(m, run)); }
  const at = (i) => [i % W, H - 1 - Math.floor(i / W), 0.8, 0.8], home = range(m, (i) => i).filter((i) => full[i] && looks[slot[i]] === 1), late = range(m, (i) => i).filter((i) => full[i] && looks[slot[i]] > 1); return [boxes(`at home: ${home.length}`, home.map(at)), boxes(`had to move on: ${late.length}. Longest full stretch ${best}`, late.map(at)), segs("free", range(m, (i) => i).filter((i) => !full[i]).map((i) => { const [x, y] = at(i); return [x + 0.3, y + 0.4, x + 0.5, y + 0.4]; }))];
}
export const bloom = (bits, k) => (1 - Math.exp(-k / bits)) ** k;
export function bloomRate(config, state) {
  const b = num(state, config, "b", 10), n = 10 ** num(state, config, "n", 6), g = num(state, config, "goal", -2), x = range(20, (i) => i + 1), y = x.map((k) => log10(bloom(b, k))), i = y.indexOf(Math.min(...y)), bytes = (n * b) / 8; return [within(`best ${x[i]} functions: 1 in ${Math.round(10 ** -y[i]).toLocaleString("en-CA")}. Memory ${bytes >= 1e6 ? `${Number((bytes / 1e6).toPrecision(3)).toLocaleString("en-CA")} MB` : `${Number((bytes / 1e3).toPrecision(3))} kB`}`, x, y, -7, 0), segs(`wanted: ${(-g * 1.4427 * Math.LN10 / Math.LN2).toFixed(1)} bits for each key would do`, [[1, g, 20, g]])];
}

// --- Trees, heaps, sorting --------------------------------------------------

const height = (t) => (t ? t.h : 0), renew = (t) => { t.h = 1 + Math.max(height(t.l), height(t.r)); return t; };
const turnR = (y) => { const x = y.l; y.l = x.r; x.r = renew(y); return renew(x); }, turnL = (x) => { const y = x.r; x.r = y.l; y.l = renew(x); return renew(y); };
/** Search tree of the keys in this order; balanced as an AVL tree if asked. */
export function searchTree(keys, avl) { const put = (t, k) => { if (!t) return { k, l: null, r: null, h: 1 }; if (k < t.k) t.l = put(t.l, k); else t.r = put(t.r, k); renew(t); if (!avl) return t; const d = height(t.l) - height(t.r); if (d > 1) { if (height(t.l.l) < height(t.l.r)) t.l = turnL(t.l); return turnR(t); } if (d < -1) { if (height(t.r.r) < height(t.r.l)) t.r = turnR(t.r); return turnL(t); } return t; }; return keys.reduce(put, null); }
const treeDraw = (t, f) => { const go = (n, d) => { if (!n) return; f(n, d); go(n.l, d + 1); go(n.r, d + 1); }; go(t, 0); };
export function bstShape(config, state) {
  const n = int(state, config, "n", 31), order = str(state, config, "order", "shuffled"), avl = str(state, config, "bal", "plain") === "AVL", base = range(n, (i) => i + 1), keys = order === "sorted" ? base : order === "zigzag" ? range(n, (i) => (i % 2 ? n - (i - 1) / 2 : i / 2 + 1)) : shuffle(base.slice(), seeded(state, config, 3)), t = searchTree(keys, avl), E = [], N = []; let tot = 0;
  treeDraw(t, (v, d) => { N.push([v.k, -d]); tot += d; for (const c of [v.l, v.r]) if (c) E.push([v.k, -d, c.k, -d - 1]); }); return [segs(`height ${t.h - 1}, best possible ${Math.floor(log2(n))}`, E), marks(`average depth ${(tot / n).toFixed(1)}`, N, n * 0.006, t.h * 0.012)];
}
export function heapify(a) { const n = a.length; for (let i = (n >> 1) - 1; i >= 0; i--) siftDown(a, i, n); return a; }
function siftDown(a, i, n) { for (;;) { let c = 2 * i + 1; if (c >= n) return; if (c + 1 < n && a[c + 1] < a[c]) c++; if (a[i] <= a[c]) return; [a[i], a[c]] = [a[c], a[i]]; i = c; } }
export const heapPop = (a) => { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; siftDown(a, 0, a.length); } return top; };
/** Seven-segment strokes for a whole number, centred at (x, y), digits w wide and h high. */
const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
function digits(v, x, y, w, h) { const s = String(v), W = s.length * w + (s.length - 1) * w * 0.45; return [...s].flatMap((c, k) => { const a = x - W / 2 + k * w * 1.45, b = a + w, t = y + h / 2, m = y, u = y - h / 2, S = { a: [a, t, b, t], b: [b, t, b, m], c: [b, m, b, u], d: [a, u, b, u], e: [a, m, a, u], f: [a, t, a, m], g: [a, m, b, m] }; return [...SEG[c]].map((q) => S[q]); }); }
export function heapView(config, state) {
  const n = int(state, config, "n", 15), pops = Math.min(int(state, config, "pops", 0), n - 1), r = seeded(state, config, 4), a = heapify(shuffle(range(99, (i) => i + 1), r).slice(0, n)), out = range(pops, () => heapPop(a)), at = (i) => { const d = Math.floor(log2(i + 1)), w = 64 / 2 ** d; return [w * (i + 1 - 2 ** d) + w / 2, -d]; }, L = Math.floor(log2(n)), w = Math.min(1.3, 64 / 2 ** L / 4.2), h = 0.3;
  return [segs(`${a.length} items, smallest on top: ${a[0]}`, a.slice(1).map((_, i) => { const [x, y] = at(i + 1), [u, v] = at(i >> 1); return [x, y + 0.24, u, v - 0.24]; })), segs(pops ? `taken out: ${out.slice(-6).join(", ")}` : "values", a.flatMap((v, i) => digits(v, ...at(i), w, h)))];
}
/** Run a sort on v, calling see(array) after each write; returns { comparisons, frames }. */
export function sortTrace(v, kind) {
  const a = v.slice(), F = [a.slice()], n = a.length; let c = 0; const snap = () => F.push(a.slice()), less = (x, y) => (c++, x < y), swap = (i, j) => { [a[i], a[j]] = [a[j], a[i]]; snap(); };
  if (kind === "insertion" || kind === "shell") { for (const g of kind === "shell" ? [301, 132, 57, 23, 10, 4, 1].filter((q) => q < n) : [1]) for (let i = g; i < n; i++) for (let j = i; j >= g && less(a[j], a[j - g]); j -= g) swap(j, j - g); }
  if (kind === "selection") for (let i = 0; i < n - 1; i++) { let m = i; for (let j = i + 1; j < n; j++) if (less(a[j], a[m])) m = j; if (m !== i) swap(i, m); else snap(); }
  if (kind === "heap") { const down = (i, e) => { for (;;) { let k = 2 * i + 1; if (k >= e) return; if (k + 1 < e && less(a[k], a[k + 1])) k++; if (!less(a[i], a[k])) return; swap(i, k); i = k; } }; for (let i = (n >> 1) - 1; i >= 0; i--) down(i, n); for (let e = n - 1; e > 0; e--) { swap(0, e); down(0, e); } }
  if (kind === "merge") { const go = (l, h) => { if (h - l < 2) return; const m = (l + h) >> 1; go(l, m); go(m, h); const L = a.slice(l, m), R = a.slice(m, h); let i = 0, j = 0; for (let k = l; k < h; k++) { a[k] = i < L.length && (j >= R.length || !less(R[j], L[i])) ? L[i++] : R[j++]; snap(); } }; go(0, n); }
  if (kind === "quick") { const r = rng(5), go = (l, h) => { if (l >= h) return; const p = l + Math.floor(r() * (h - l + 1)); swap(p, h); const q = a[h]; let i = l; for (let j = l; j < h; j++) if (less(a[j], q)) { if (i !== j) swap(i, j); i++; } swap(i, h); go(l, i - 1); go(i + 1, h); }; go(0, n - 1); }
  return { comparisons: c, frames: F };
}
export function sortSteps(config, state) {
  const n = int(state, config, "n", 40), start = str(state, config, "start", "shuffled"), kind = str(state, config, "kind", "insertion"), r = rng(12), v = range(n, (i) => (i + 1) / n); if (start === "shuffled") shuffle(v, r); if (start === "backwards") v.reverse(); if (start === "few different") { shuffle(v, r); v.forEach((x, i) => (v[i] = Math.ceil(x * 4) / 4)); } if (start === "nearly sorted") for (let i = 0; i < Math.max(1, n / 8); i++) { const j = Math.floor(r() * (n - 2)); [v[j], v[j + 2]] = [v[j + 2], v[j]]; }
  const T = sortTrace(v, kind), k = Math.round(((T.frames.length - 1) * num(state, config, "done", 50)) / 100), a = T.frames[k], end = T.frames.at(-1), ok = a.map((x, i) => x === end[i]), bar = (g) => a.map((x, i) => [i + 0.12, 0, 0.76, x]).filter((_, i) => ok[i] === g); const cost = `In all ${T.comparisons} comparisons, n² / 2 is ${Math.round((n * n) / 2)}`, k1 = ok.filter(Boolean).length; return [...(k1 < n ? [boxes(`not yet at home. ${cost}`, bar(false))] : []), ...(k1 ? [boxes(`at home: ${k1} of ${n}${k1 < n ? "" : `. ${cost}`}`, bar(true))] : [])];
}
/** log2 of n! by Stirling's series. */
export const lgFact = (n) => (n < 2 ? 0 : (n * Math.log(n) - n + 0.5 * Math.log(2 * PI * n) + 1 / (12 * n)) / Math.LN2);
export function sortCost(config, state) {
  const k = str(state, config, "show", "quick"), l0 = num(state, config, "n", 6), x = lin(1, 8, 200), F = { quick: (n) => (2 * (n + 1) * (Math.log(n) + 0.5772 + 1 / (2 * n)) - 4 * n) / n, merge: (n) => log2(n) - 1.25, heap: (n) => 2 * log2(n) - 2.3, insertion: (n) => n / 4 }, f = F[k], w = (n) => lgFact(n) / n, say = (v) => (v < 1000 ? v.toFixed(1) : `${Number(v.toPrecision(2)).toLocaleString("en-CA")}`); return [within(`${k}: ${say(f(10 ** l0))}`, x, x.map((l) => f(10 ** l)), 0, 60), path(`the wall: ${w(10 ** l0).toFixed(1)}`, x, x.map((l) => w(10 ** l))), segs("here", [[l0, 0, l0, 60]])];
}

// --- Graphs -----------------------------------------------------------------

/** A map W by H with walls and mud; start left, goal right. */
export function mazeMap(walls, mud, seed) { const W = 34, H = 16, r = rng(77 + 13 * seed), g = range(W * H, () => (r() < walls ? 0 : 1)), r2 = rng(991 + seed), blobs = range(5, () => [6 + r2() * 22, r2() * H, 2 + r2() * 3]); for (let i = 0; i < W * H; i++) if (g[i] && blobs.some(([x, y, q]) => Math.hypot((i % W) - x, Math.floor(i / W) - y) < q)) g[i] = mud; const s = Math.floor(H / 2) * W + 1, t = Math.floor(H / 2) * W + W - 2; g[s] = g[t] = 1; return { W, H, g, s, t }; }
/** Search the map; returns the order of exploring, the way and its cost. */
export function mapSearch(M, kind) {
  const { W, H, g, s, t } = M, h = (i) => Math.abs((i % W) - (t % W)) + Math.abs(Math.floor(i / W) - Math.floor(t / W)), dist = new Map([[s, 0]]), from = new Map(), done = new Set(), open = [[0, 0, s]], order = []; let tick = 1;
  while (open.length) { let k = 0; if (kind === "depth first") k = open.length - 1; else if (kind !== "breadth first") for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0] || (open[i][0] === open[k][0] && open[i][1] > open[k][1])) k = i; const [, , u] = open.splice(k, 1)[0]; if (done.has(u)) continue; done.add(u); order.push(u); if (u === t) break;
    const x = u % W, y = Math.floor(u / W); for (const [a, b] of [[-1, 0], [0, 1], [0, -1], [1, 0]]) { const X = x + a, Y = y + b, v = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || !g[v] || done.has(v)) continue; const d = dist.get(u) + g[v], blind = kind === "breadth first" || kind === "greedy"; if (kind === "depth first" || !dist.has(v) || (!blind && d < dist.get(v))) { dist.set(v, d); from.set(v, u); open.push([kind === "greedy" ? h(v) : kind === "A star" ? d + h(v) : d, tick++, v]); } } }
  const way = []; if (done.has(t)) for (let u = t; u !== undefined; u = from.get(u)) way.push(u); way.reverse(); return { order, way, cost: way.length ? sum(way.slice(1).map((i) => g[i])) : null };
}
export function graphSearch(config, state) {
  const M = mazeMap(num(state, config, "walls", 28) / 100, num(state, config, "mud", 5), int(state, config, "seed", 3)), R = mapSearch(M, str(state, config, "kind", "breadth first")), k = Math.ceil((R.order.length * num(state, config, "done", 100)) / 100), xy = (i) => [i % M.W, M.H - 1 - Math.floor(i / M.W)], cells = range(M.W * M.H, (i) => i), full = k >= R.order.length;
  return [boxes("walls", cells.filter((i) => !M.g[i]).map((i) => { const [x, y] = xy(i); return [x - 0.4, y - 0.4, 0.8, 0.8]; })), marks(`explored: ${k}`, R.order.slice(0, k).map(xy), 0.16, 0.16), segs("mud", cells.filter((i) => M.g[i] > 1).map((i) => { const [x, y] = xy(i); return [x - 0.3, y - 0.36, x + 0.3, y - 0.36]; })), path(!full ? "still looking" : R.cost === null ? "there is no way" : `way of ${R.way.length - 1} steps, cost ${R.cost}`, full && R.way.length ? R.way.map((i) => xy(i)[0]) : [xy(M.s)[0], xy(M.s)[0]], full && R.way.length ? R.way.map((i) => xy(i)[1]) : [xy(M.s)[1], xy(M.s)[1]])];
}
export function kruskal(P) { const up = P.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, E = []; P.forEach((p, i) => { for (let j = 0; j < i; j++) E.push([Math.hypot(p[0] - P[j][0], p[1] - P[j][1]), i, j]); }); E.sort((a, b) => a[0] - b[0]); return E.map(([d, i, j]) => { const a = find(i), b = find(j), take = a !== b; if (take) up[a] = b; return { d, i, j, take }; }); }
export function spanningTree(config, state) {
  const n = int(state, config, "n", 30), r = seeded(state, config, 21), P = range(n, () => [r(), r()]), E = kruskal(P), k = Math.round((E.length * num(state, config, "done", 100)) / 100), T = E.slice(0, k).filter((e) => e.take), bad = E.slice(0, k).filter((e) => !e.take).slice(-1), L = (e) => [...P[e.i], ...P[e.j]]; return [segs(`${T.length} of ${n - 1} edges, length ${sum(T.map((e) => e.d)).toFixed(2)}, ${n - T.length} piece${n - T.length === 1 ? "" : "s"}`, T.map(L)), marks("points", P, 0.008, 0.012), ...(T.length < n - 1 && bad.length ? [segs("last edge refused: would close a circle", bad.map(L))] : [])];
}

// --- Dynamic programming and greedy -----------------------------------------

export function coins(set, top) { const best = [0]; for (let a = 1; a <= top; a++) best.push(1 + Math.min(...set.filter((c) => c <= a).map((c) => best[a - c]))); const greedy = range(top + 1, (a) => { let n = 0; for (const c of [...set].sort((x, y) => y - x)) { n += Math.floor(a / c); a %= c; } return n; }); return { best, greedy }; }
export function coinChange(config, state) {
  const set = str(state, config, "set", "1, 10, 25").split(",").map(Number), n = int(state, config, "top", 60), { best, greedy } = coins(set, n), bad = range(n + 1, (a) => a).filter((a) => greedy[a] > best[a]), x = range(n + 1, (a) => a); return [path("fewest", x, best), path("always the largest first", x, greedy), marks(bad.length ? `greedy is worse at ${bad.length} amounts, first at ${bad[0]}` : "greedy is always right here", bad.map((a) => [a, greedy[a]]), n * 0.005, 0.15)];
}
export function editTable(a, b, ins, sub) { const D = range(a.length + 1, (i) => range(b.length + 1, (j) => (i && j ? 0 : (i + j) * ins))), from = {}; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { D[i][j] = Math.min(D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : sub), D[i - 1][j] + ins, D[i][j - 1] + ins); } const way = [[a.length, b.length]]; for (let i = a.length, j = b.length; i || j; ) { if (i && j && Math.abs(D[i][j] - D[i - 1][j - 1] - (a[i - 1] === b[j - 1] ? 0 : sub)) < 1e-9) { i--; j--; } else if (i && Math.abs(D[i][j] - D[i - 1][j] - ins) < 1e-9) i--; else j--; way.push([i, j]); } return { D, way: way.reverse(), from }; }
export function editGrid(config, state) {
  const [a, b] = str(state, config, "pair", "kitten, sitting").split(", "), T = editTable(a, b, num(state, config, "ins", 1), num(state, config, "sub", 1)), A = a.length, B = b.length, at = ([i, j]) => [j, A - i], free = []; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) if (a[i] === b[j]) free.push([j, A - i, j + 1, A - i - 1]);
  const grid = [...range(A + 1, (i) => [0, i, B, i]), ...range(B + 1, (j) => [j, 0, j, A])], W = T.way.map(at); return [segs("grid", grid), segs("equal letters: free", free), path(`${a} to ${b}: cost ${T.D[A][B]}`, W.map((p) => p[0]), W.map((p) => p[1]))];
}
export function pack(items, W) { let V = new Array(W + 1).fill(0); for (const [w, v] of items) for (let c = W; c >= w; c--) V[c] = Math.max(V[c], V[c - w] + v); const order = [...items].sort((x, y) => y[1] / y[0] - x[1] / x[0]), greedy = range(W + 1, (c) => { let s = 0; for (const [w, v] of order) if (w <= c) { c -= w; s += v; } return s; }); return { best: V, greedy }; }
export function knapsack(config, state) {
  const n = int(state, config, "n", 8), big = int(state, config, "big", 15), r = seeded(state, config, 31), I = range(n, () => { const w = 1 + Math.floor(r() * big); return [w, Math.max(1, Math.round(w * (0.6 + r() * 0.8) + r() * 4))]; }), W = sum(I.map((i) => i[0])), { best, greedy } = pack(I, W), x = range(W + 1, (c) => c), worst = Math.max(...x.slice(1).map((c) => (best[c] ? 1 - greedy[c] / best[c] : 0))); return [levels("best", best), levels(`best value for each kg first: up to ${(100 * worst).toFixed(0)}% worse`, greedy)];
}
export const chooseIntervals = (I, rule) => { const key = { "ends first": (q) => q[1], "starts first": (q) => q[0], "is shortest": (q) => q[1] - q[0] }[rule], got = []; I.map((q, i) => [...q, i]).sort((a, b) => key(a) - key(b)).forEach((q) => { if (got.every((p) => q[1] <= p[0] || q[0] >= p[1])) got.push(q); }); return got.map((q) => q[2]); };
export function intervalGreedy(config, state) {
  const n = int(state, config, "n", 16), rule = str(state, config, "rule", "ends first"), r = seeded(state, config, 41), I = range(n, () => { const s = r() * 21, l = 0.6 + 7 * r() ** 2; return [s, Math.min(24, s + l)]; }).sort((a, b) => a[1] - b[1]), got = new Set(chooseIntervals(I, rule)), best = chooseIntervals(I, "ends first").length, bar = (f) => I.map((q, i) => [q[0], i + 0.2, q[1] - q[0], 0.6]).filter((_, i) => f(i)); return [boxes(`accepted: ${got.size}, the best is ${best}`, bar((i) => got.has(i))), segs("refused", I.map((q, i) => [q[0], i + 0.5, q[1], i + 0.5]).filter((_, i) => !got.has(i)))];
}

// --- Strings, chance, hard problems -----------------------------------------

/** Letters looked at by the simple search, KMP and Boyer-Moore-Horspool. */
export function searchLooks(t, p) { const n = t.length, m = p.length; let a = 0, b = 0, c = 0; for (let i = 0; i <= n - m; i++) for (let j = 0; j < m; j++) { a++; if (t[i + j] !== p[j]) break; } const B = [0]; for (let i = 1, k = 0; i < m; i++) { while (k && p[i] !== p[k]) k = B[k - 1]; if (p[i] === p[k]) k++; B.push(k); } for (let i = 0, k = 0; i < n; i++) { for (;;) { b++; if (t[i] === p[k]) { k++; break; } if (!k) break; k = B[k - 1]; } if (k === m) k = B[k - 1]; } const S = new Map(); for (let j = 0; j < m - 1; j++) S.set(p[j], m - 1 - j); for (let i = 0; i <= n - m; ) { let j = m - 1; while (j >= 0) { c++; if (t[i + j] !== p[j]) break; j--; } i += S.get(t[i + m - 1]) ?? m; } return [a / n, b / n, c / n]; }
export function stringLooks(config, state) {
  const s = int(state, config, "sigma", 26), same = str(state, config, "text", "random") !== "random", r = seeded(state, config, 51), N = 3000, t = range(N, () => (same ? 0 : Math.floor(r() * s))), M = [1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 30], R = M.map((m) => { const p = same ? [1, ...range(m - 1, () => 0)] : t.slice(1500, 1500 + m).map((v, i) => (i === m - 1 ? (v + 1) % s : v)); return searchLooks(t, same && m > 1 ? [...range(m - 1, () => 0), 1] : p); }), names = ["simple", "KMP", "from the end (Horspool)"]; return names.map((k, i) => within(`${k}: ${R.at(-1)[i].toFixed(2)} at 30 letters`, M, R.map((q) => q[i]), 0, 3));
}
export function fullestBin(n, d, r) { const b = new Array(n).fill(0); for (let i = 0; i < n; i++) { let k = Math.floor(r() * n); for (let j = 1; j < d; j++) { const q = Math.floor(r() * n); if (b[q] < b[k]) k = q; } b[k]++; } return Math.max(...b); }
export function twoChoices(config, state) {
  const d = int(state, config, "d", 2), r = seeded(state, config, 61), x = range(12, (i) => i + 5), f = (k) => x.map((l) => { let s = 0; const T = l < 10 ? 20 : l < 13 ? 6 : 2; for (let i = 0; i < T; i++) s += fullestBin(2 ** l, k, r); return s / T; }), one = f(1), y = d === 1 ? one : f(d); return [path(`one random bin: ${one.at(-1).toFixed(1)} for 65,536 balls`, x, one), path(`emptiest of ${d}: ${y.at(-1).toFixed(1)}`, x, y)];
}
/** Share of random formulas with n variables and m clauses of k literals that can be satisfied. */
export function satShare(n, m, k, T, r) { let yes = 0; const A = 1 << n; for (let t = 0; t < T; t++) { const C = range(m, () => { const v = new Set(); while (v.size < k) v.add(Math.floor(r() * n)); let mask = 0, bad = 0; for (const i of v) { mask |= 1 << i; if (r() < 0.5) bad |= 1 << i; } return [mask, bad]; }); for (let a = 0; a < A; a++) if (C.every(([q, b]) => (a & q) !== b)) { yes++; break; } } return yes / T; }
export function satThreshold(config, state) {
  const n = int(state, config, "n", 12), k = int(state, config, "k", 3), r = seeded(state, config, 71), top = { 2: 3, 3: 9, 4: 18 }[k], x = lin(top / 15, top, 15), y = x.map((q) => 100 * satShare(n, Math.round(q * n), k, 24, r)), edge = { 2: 1, 3: 4.27, 4: 9.93 }[k]; return [path(`${n} variables, 24 formulas for each point`, x, y), segs(`edge for very many variables: ${edge}`, [[edge, 0, edge, 105]])];
}
export const tourLength = (P, t) => sum(t.map((k, i) => { const a = P[k], b = P[t[(i + 1) % t.length]]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }));
export function improveTour(P, t, limit) { const n = t.length, D = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]); t = t.slice(); let used = 0; while (used < limit) { let best = -1e-9, at = null; for (let i = 0; i < n - 1; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = t[i], b = t[i + 1], c = t[j], d = t[(j + 1) % n], g = D(a, c) + D(b, d) - D(a, b) - D(c, d); if (g < best) { best = g; at = [i, j]; } } if (!at) return { t, used, done: true }; const [i, j] = at; t = [...t.slice(0, i + 1), ...t.slice(i + 1, j + 1).reverse(), ...t.slice(j + 1)]; used++; } return { t, used, done: false }; }
export function tspLocal(config, state) {
  const n = int(state, config, "n", 40), r = seeded(state, config, 81), P = range(n, () => [r(), r()]), near = str(state, config, "start", "always the nearest") === "always the nearest", t = [0], left = new Set(range(n - 1, (i) => i + 1)); while (left.size) { const a = P[t.at(-1)]; let b = null, bd = 9; for (const k of left) { const d = near ? Math.hypot(P[k][0] - a[0], P[k][1] - a[1]) : 0; if (b === null || d < bd) { b = k; bd = d; } } left.delete(b); t.push(b); }
  const R = improveTour(P, t, int(state, config, "steps", 0)), L = [...R.t, R.t[0]]; return [path(`length ${tourLength(P, R.t).toFixed(2)}, at the start ${tourLength(P, t).toFixed(2)}`, L.map((k) => P[k][0]), L.map((k) => P[k][1])), marks(R.done ? `nothing more to gain after ${R.used} swaps` : `${R.used} swaps`, P, 0.008, 0.012)];
}
