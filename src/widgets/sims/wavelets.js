// src/widgets/sims/wavelets.js
//
// Maths for the two wavelet viewers (no DOM):
//   - the continuous wavelet transform W(a, b) = (1/√a) ∫ x(t) ψ*((t − b)/a) dt
//     of signals defined for every t (so there are no edge effects);
//   - the periodic orthogonal discrete wavelet transform of 256 samples.

const TAU = 2 * Math.PI;

// --- continuous transform ---------------------------------------------------------------

export const OMEGA0 = 6;
const C_MORLET = Math.PI ** -0.25;
const C_HAT = 2 / (Math.sqrt(3) * Math.PI ** 0.25);

/** Mother wavelets. psi(τ) → [re, im]; cuts: the points that split the support into smooth pieces. */
export const WAVELETS = [
  { name: "Morlet", cuts: [-5, 5], complex: true,
    psi: (u) => { const e = C_MORLET * Math.exp((-u * u) / 2); return [e * Math.cos(OMEGA0 * u), e * Math.sin(OMEGA0 * u)]; },
    formula: "ψ(t) = π^(−1/4) e^(6jt) e^(−t²/2)", note: "a wave inside a bell: complex, so |W| is smooth and shows how strong each frequency is" },
  { name: "Mexican hat", cuts: [-5, 5], complex: false,
    psi: (u) => [C_HAT * (1 - u * u) * Math.exp((-u * u) / 2), 0],
    formula: "ψ(t) = (2/(√3 π^(1/4))) (1 − t²) e^(−t²/2)", note: "minus the second derivative of a bell: real, sharp in time, broad in frequency" },
  { name: "Haar", cuts: [-0.5, 0, 0.5], complex: false,
    psi: (u) => [u >= -0.5 && u < 0 ? 1 : u >= 0 && u < 0.5 ? -1 : 0, 0],
    formula: "ψ(t) = 1 for −½ ≤ t < 0, −1 for 0 ≤ t < ½", note: "a square step down: the sharpest in time and the poorest in frequency" },
];
export const WAVELET_OPTIONS = WAVELETS.map((w) => w.name);
export const wavelet = (name) => WAVELETS.find((w) => w.name === name) ?? WAVELETS[0];

const bell = (t, c, s) => Math.exp(-(((t - c) / s) ** 2) / 2);

/** Signals on every t; the viewer shows 0 ≤ t ≤ 8 seconds. jumps: where x is not smooth. */
export const SIGNALS = [
  { name: "two tones, one after the other", f: (t) => Math.sin(TAU * (t < 4 ? 1 : 3) * t), jumps: [4],
    note: "A Fourier spectrum shows 1 Hz and 3 Hz but not which came first. Here the ridge sits at the large scale first and then moves to the small one." },
  { name: "two tones together", f: (t) => 0.7 * Math.sin(TAU * t) + 0.7 * Math.sin(TAU * 3 * t), jumps: [],
    note: "Two ridges run side by side, one near a = 0.97 and one near a = 0.32 for the Morlet wavelet." },
  { name: "rising chirp", f: (t) => Math.sin(TAU * (0.5 * t + 0.1875 * t * t)), jumps: [],
    note: "The frequency is 0.5 + 0.375 t hertz, so the ridge slides steadily towards smaller scales." },
  { name: "tone with a click", f: (t) => Math.sin(TAU * t) + 3 * bell(t, 5, 0.03), jumps: [],
    note: "At small scales only the click shows, as a narrow spike in b; at large scales the tone carries on almost undisturbed." },
  { name: "step", f: (t) => (t < 4 ? 0 : 1), jumps: [4],
    note: "A jump excites every scale at the same place: the cone narrows towards the jump as the scale shrinks." },
  { name: "corner", f: (t) => 1 - Math.min(1, Math.abs(t - 4) / 2), jumps: [2, 4, 6],
    note: "The corners fade faster than a jump as the scale shrinks: how fast measures how rough the signal is there." },
];
export const SIGNAL_OPTIONS = SIGNALS.map((s) => s.name);
export const signal = (name) => SIGNALS.find((s) => s.name === name) ?? SIGNALS[0];

export const TMAX = 8, AMIN = 0.1, AMAX = 2;

/**
 * W(a, b) → [re, im], by the midpoint rule in τ = (t − b)/a on each smooth piece
 * (split at the wavelet's own jumps and the signal's).
 */
export function cwt(sig, wav, a, b, step = 0.01) {
  const lo = wav.cuts[0], hi = wav.cuts[wav.cuts.length - 1];
  const cuts = [...wav.cuts];
  for (const j of sig.jumps) { const u = (j - b) / a; if (u > lo && u < hi) cuts.push(u); }
  cuts.sort((p, q) => p - q);
  const du = Math.min(0.05, step / a);
  let re = 0, im = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const w = cuts[i + 1] - cuts[i];
    if (w < 1e-12) continue;
    const n = Math.max(4, Math.ceil(w / du));
    const h = w / n;
    for (let k = 0; k < n; k++) {
      const u = cuts[i] + (k + 0.5) * h;
      const p = wav.psi(u);
      const x = sig.f(b + a * u) * h;
      re += x * p[0];
      im -= x * p[1];
    }
  }
  const s = Math.sqrt(a);
  return [s * re, s * im];
}

export const mag = (z) => Math.hypot(z[0], z[1]);

/** Scale at fraction f of the log axis from AMIN to AMAX, and back. */
export const scaleAt = (f) => AMIN * (AMAX / AMIN) ** f;
export const scaleFrac = (a) => Math.log(a / AMIN) / Math.log(AMAX / AMIN);

/**
 * Where |W| of a pure tone of frequency f is largest over the scale: a = peakProduct / (2π f),
 * the maximiser of √a |ψ̂(2πfa)|.
 */
export function peakProduct(wav) {
  if (wav.name === "Morlet") return (OMEGA0 + Math.sqrt(OMEGA0 * OMEGA0 + 2)) / 2;
  if (wav.name === "Mexican hat") return Math.sqrt(2.5);
  // Haar: |ψ̂(w)| = 4 sin²(w/4)/w, so maximise sin²(w/4)/√w: tan(w/4) = w.
  let lo = Math.PI, hi = 1.999 * Math.PI;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    const d = m * Math.cos(m / 4) - Math.sin(m / 4);
    if (d > 0) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}
export const scaleForFreq = (wav, f) => peakProduct(wav) / (TAU * f);
export const freqForScale = (wav, a) => peakProduct(wav) / (TAU * a);

// --- discrete transform -----------------------------------------------------------------

const R2 = Math.SQRT2, R3 = Math.sqrt(3);
export const FILTERS = [
  { name: "Haar (2 taps)", h: [1 / R2, 1 / R2], moments: 1 },
  { name: "Daubechies (4 taps)", h: [(1 + R3) / (4 * R2), (3 + R3) / (4 * R2), (3 - R3) / (4 * R2), (1 - R3) / (4 * R2)], moments: 2 },
  { name: "Daubechies (8 taps)", h: [0.23037781330885523, 0.7148465705525415, 0.6308807679295904, -0.02798376941698385, -0.18703481171888114, 0.030841381835986965, 0.032883011666982945, -0.010597401784997278], moments: 4 },
];
export const FILTER_OPTIONS = FILTERS.map((f) => f.name);
export const filter = (name) => FILTERS.find((f) => f.name === name) ?? FILTERS[0];

/** The high-pass (wavelet) filter g[n] = (−1)ⁿ h[L − 1 − n]. */
export const highpass = (h) => h.map((_, n) => (n % 2 ? -1 : 1) * h[h.length - 1 - n]);

/** One level, periodic: s (even length) → [approximation, detail], each half as long. */
export function analyse(s, h) {
  const g = highpass(h), N = s.length, a = [], d = [];
  for (let k = 0; k < N / 2; k++) {
    let x = 0, y = 0;
    for (let n = 0; n < h.length; n++) { const v = s[(2 * k + n) % N]; x += h[n] * v; y += g[n] * v; }
    a.push(x); d.push(y);
  }
  return [a, d];
}

/** The inverse of analyse. */
export function synthesise(a, d, h) {
  const g = highpass(h), N = 2 * a.length, s = new Array(N).fill(0);
  for (let k = 0; k < a.length; k++) for (let n = 0; n < h.length; n++) s[(2 * k + n) % N] += h[n] * a[k] + g[n] * d[k];
  return s;
}

/** J levels: { a: coarsest approximation, d: [d1 (finest), …, dJ] }. */
export function dwt(s, h, J) {
  let a = s.slice();
  const d = [];
  for (let j = 0; j < J; j++) { const [x, y] = analyse(a, h); a = x; d.push(y); }
  return { a, d };
}
export function idwt(c, h) {
  let a = c.a;
  for (let j = c.d.length - 1; j >= 0; j--) a = synthesise(a, c.d[j], h);
  return a;
}

export const N = 256;

/** A fixed, seeded set of standard normal numbers (so every visit draws the same noise). */
export function noise(n, seed = 7) {
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
  return Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(TAU * rnd()));
}

const blocks = (t) => (t < 0.15 ? 0 : t < 0.3 ? 1 : t < 0.55 ? -0.5 : t < 0.7 ? 0.75 : 0.25);
export const DATA = [
  { name: "blocks", f: blocks, sigma: 0,
    note: "Flat stretches with jumps: Haar needs only the few coefficients that straddle a jump." },
  { name: "smooth wave", f: (t) => Math.sin(TAU * 2 * t) + 0.5 * Math.cos(TAU * 5 * t), sigma: 0,
    note: "On a smooth signal the longer filters, with more vanishing moments, leave much smaller details than Haar." },
  { name: "wave with a spike", f: (t) => Math.sin(TAU * 2 * t) + 2.5 * bell(t, 0.62, 0.006), sigma: 0,
    note: "The spike lives in a handful of fine-level coefficients at one place; the wave lives in the coarse ones." },
  { name: "noisy blocks", f: blocks, sigma: 0.15,
    note: "The jumps give a few large coefficients and the noise many small ones, so dropping the small ones removes mostly noise." },
  { name: "noisy smooth wave", f: (t) => Math.sin(TAU * 2 * t) + 0.5 * Math.cos(TAU * 5 * t), sigma: 0.25,
    note: "Keep too much and the noise stays; keep too little and the wave itself is damaged." },
];
export const DATA_OPTIONS = DATA.map((s) => s.name);
export const data = (name) => DATA.find((s) => s.name === name) ?? DATA[0];

/** The 256 samples at t = n/256: { clean, x }. */
export function samples(src) {
  const clean = Array.from({ length: N }, (_, n) => src.f(n / N));
  const e = noise(N);
  return { clean, x: clean.map((v, i) => v + src.sigma * e[i]) };
}

export const MODES = ["hard threshold", "soft threshold"];

/**
 * Keep the largest `percent` % of the detail coefficients (all approximation
 * coefficients are kept; zero details are not counted). Soft mode also pulls the kept ones towards zero by the
 * threshold, the size of the largest dropped one.
 */
export function compress(c, percent, mode = MODES[0]) {
  const all = [];
  c.d.forEach((row, j) => row.forEach((v, k) => all.push([Math.abs(v), j, k])));
  all.sort((p, q) => q[0] - p[0] || p[1] - q[1] || p[2] - q[2]);
  const wanted = Math.max(0, Math.min(all.length, Math.round((percent / 100) * all.length)));
  // Coefficients that are zero (to rounding) are never counted as kept.
  let K = wanted;
  while (K > 0 && all[K - 1][0] < 1e-9) K--;
  const threshold = wanted < all.length && all[wanted][0] >= 1e-9 ? all[wanted][0] : 0;
  const kept = c.d.map((row) => row.map(() => false));
  for (let i = 0; i < K; i++) kept[all[i][1]][all[i][2]] = true;
  const d = c.d.map((row, j) => row.map((v, k) => {
    if (!kept[j][k]) return 0;
    return mode === MODES[1] ? Math.sign(v) * Math.max(0, Math.abs(v) - threshold) : v;
  }));
  return { a: c.a, d, kept, K, total: all.length, threshold };
}

export const energy = (v) => v.reduce((s, x) => s + x * x, 0);
export const rms = (u, v) => Math.sqrt(u.reduce((s, x, i) => s + (x - v[i]) ** 2, 0) / u.length);

/**
 * Where the basis function of coefficient 0 of level j (a detail, or the approximation if
 * detail is false) has the centre of its energy, in samples from its first sample, without
 * wrapping. Coefficient k of that level sits 2^j k samples later.
 */
export function atomCentre(h, j, detail = true) {
  let c = detail ? highpass(h) : h.slice();
  for (let i = 1; i < j; i++) {
    const out = new Array(2 * c.length - 1 + h.length - 1).fill(0);
    c.forEach((v, m) => h.forEach((w, n) => { out[2 * m + n] += v * w; }));
    c = out;
  }
  let e = 0, t = 0;
  c.forEach((v, n) => { e += v * v; t += n * v * v; });
  return t / e;
}

/** The basis function of one detail coefficient (level j ≥ 1, place k), as N samples. */
export function atom(h, j, k) {
  const d = Array.from({ length: j }, (_, i) => new Array(N >> (i + 1)).fill(0));
  d[j - 1][k] = 1;
  return idwt({ a: new Array(N >> j).fill(0), d }, h);
}
