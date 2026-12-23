// src/widgets/sims/general.js
//
// Simulators for the general-knowledge topics: linear algebra,
// electromagnetism, digital logic, cryptography and rock climbing. Each is a
// pure function (config, state) -> PlotSeries[], like the rest of this folder.

import { num, str, rng, gauss, series } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));

// --- Linear algebra --------------------------------------------------------

/** Points used by the least-squares widget; the last one can be lifted. */
export function linePoints(outlier = 0) {
  const t = [0, 1, 2, 3, 4, 5, 6, 7];
  const y = [1.2, 1.7, 3.3, 3.4, 5.1, 5.4, 7.2, 7.6];
  y[7] += outlier;
  return { t, y };
}

/** Least-squares slope and intercept. */
export function fitLine(t, y) {
  const n = t.length, mt = t.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (t[i] - mt) * (y[i] - my); sxx += (t[i] - mt) ** 2; }
  const m = sxy / sxx;
  return { m, c: my - m * mt };
}

/** Hand-placed line against the least-squares line, with the errors drawn. */
export function leastSquaresLine(config, state) {
  const { t, y } = linePoints(num(state, config, "outlier", 0));
  const m = num(state, config, "m", 0.5), c = num(state, config, "c", 2);
  const best = fitLine(t, y);
  const rms = (a, b) => Math.sqrt(t.reduce((s, ti, i) => s + (y[i] - b - a * ti) ** 2, 0) / t.length);
  const zig = { x: [], y: [] };
  t.forEach((ti, i) => { zig.x.push(ti, ti, ti); zig.y.push(c + m * ti, y[i], c + m * ti); });
  return [
    series(`your line, RMS error ${rms(m, c).toFixed(2)}`, [0, 7], [c, c + 7 * m]),
    series("your errors (tips are the data points)", zig.x, zig.y),
    series(`least squares, RMS error ${rms(best.m, best.c).toFixed(2)}`, [0, 7], [best.c, best.c + 7 * best.m]),
  ];
}

/** Eigenvalues of a small symmetric matrix by cyclic Jacobi rotations. */
function symmetricEigenvalues(A) {
  const n = A.length, M = A.map((r) => [...r]);
  for (let sweep = 0; sweep < 12; sweep++) {
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(M[p][q]) < 1e-13) continue;
      const th = 0.5 * Math.atan2(2 * M[p][q], M[q][q] - M[p][p]), c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < n; k++) { const a = M[k][p], b = M[k][q]; M[k][p] = c * a - s * b; M[k][q] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = M[p][k], b = M[q][k]; M[p][k] = c * a - s * b; M[q][k] = s * a + c * b; }
    }
  }
  return M.map((r, i) => r[i]).sort((a, b) => b - a);
}

/** Singular values of a 40×40 matrix. */
export function singularValues(A) {
  const n = A[0].length;
  const G = range(n, (i) => range(n, (j) => A.reduce((s, r) => s + r[i] * r[j], 0)));
  return symmetricEigenvalues(G).map((v) => Math.sqrt(Math.max(0, v)));
}

/** Spectrum of a smooth low-rank pattern with noise added. */
export function svdSpectrum(config, state) {
  const k = Math.round(num(state, config, "rank", 3)), noise = num(state, config, "noise", 0.1);
  const rand = rng(num(state, config, "seed", 1) + 100), n = 40;
  const wave = (f, i) => Math.sin(((i + 0.5) * f * Math.PI) / n);
  const clean = range(n, (i) => range(n, (j) => {
    let v = 0;
    for (let r = 1; r <= k; r++) v += (wave(r, i) * wave(r, j)) / Math.sqrt(r);
    return v;
  }));
  const noisy = clean.map((r) => r.map((v) => v + noise * gauss(rand)));
  const xs = range(20, (i) => i + 1);
  return [
    series("pattern with noise", xs, singularValues(noisy).slice(0, 20)),
    series("pattern alone", xs, singularValues(clean).slice(0, 20)),
    series("size expected from the noise alone", [1, 20], [2 * noise * Math.sqrt(n), 2 * noise * Math.sqrt(n)]),
  ];
}

// --- Electromagnetism ------------------------------------------------------

/** Potential (kV) along a line parallel to the axis of two point charges. */
export function dipolePotential(config, state) {
  const q1 = num(state, config, "q1", 3), q2 = num(state, config, "q2", -3), h = num(state, config, "offset", 1) / 100;
  const V = (q, dx) => (8.9875e9 * q * 1e-9) / Math.hypot(dx, h) / 1000;
  const xs = lin(-15, 15, 241);
  const a = xs.map((x) => V(q1, (x + 5) / 100)), b = xs.map((x) => V(q2, (x - 5) / 100));
  return [series("total", xs, a.map((v, i) => v + b[i])), series("left charge alone", xs, a), series("right charge alone", xs, b)];
}

const METALS = { copper: [1.68e-8, 1], aluminium: [2.65e-8, 1], gold: [2.44e-8, 1], "iron (µr = 1000)": [9.7e-8, 1000] };

/** Skin depth in metres. */
export function skinDepthAt(metal, f) {
  const [rho, mur] = METALS[metal] ?? METALS.copper;
  return Math.sqrt((2 * rho) / (2 * Math.PI * f * 4e-7 * Math.PI * mur));
}

/** log-log skin depth from 10 Hz to 100 GHz against half a conductor's thickness. */
export function skinDepth(config, state) {
  const metal = str(state, config, "metal", "copper"), half = num(state, config, "thickness", 35) / 2;
  const xs = lin(1, 11, 101);
  return [
    series(`skin depth of ${metal}`, xs, xs.map((x) => Math.log10(skinDepthAt(metal, 10 ** x) * 1e6))),
    series(`half the conductor (${half} µm)`, [1, 11], [Math.log10(half), Math.log10(half)]),
  ];
}

/** Voltage at the load of a lossless line driven by a 1 V step, by bouncing waves. */
export function lineStep(config, state) {
  const zs = num(state, config, "zs", 20), zl = num(state, config, "zl", 500), z0 = num(state, config, "z0", 50), td = num(state, config, "delay", 1);
  const gl = (zl - z0) / (zl + z0), gs = (zs - z0) / (zs + z0), end = 20 * td;
  const steps = (first, at, gain) => {
    const x = [0], y = [0]; let v = 0, w = first;
    for (let n = 0, t = at; t <= end; n++, t += 2 * td) { x.push(t, t); y.push(v, v + w * gain); v += w * gain; w *= gl * gs; }
    x.push(end); y.push(v);
    return [x, y];
  };
  const launch = z0 / (z0 + zs), final = zl / (zl + zs);
  // at the source each round trip adds the returning wave and its re-reflection
  const sx = [0, 0], sy = [0, launch]; let v = launch, w = launch;
  for (let t = 2 * td; t <= end; t += 2 * td) { const add = w * gl * (1 + gs); sx.push(t, t); sy.push(v, v + add); v += add; w *= gl * gs; }
  sx.push(end); sy.push(v);
  return [series("at the load", ...steps(launch, td, 1 + gl)), series("at the source end", sx, sy), series("final value", [0, end], [final, final])];
}

// --- Digital logic ---------------------------------------------------------

/** Worst-case adder delay in gate delays: ripple carry against a tree of lookahead groups. */
export function adderDelay(config, state) {
  const g = Math.round(num(state, config, "group", 4)), max = num(state, config, "maxbits", 64);
  const xs = lin(1, max, max);
  const levels = (n) => { let l = 0, r = 1; while (r < n) { r *= g; l++; } return Math.max(1, l); };
  return [
    series("ripple carry", xs, xs.map((n) => 2 * n + 1)),
    series(`lookahead, groups of ${g}`, xs, xs.map((n) => 4 * levels(n))),
  ];
}

/** Average memory access time against the L1 miss rate. */
export function cacheAmat(config, state) {
  const l1 = num(state, config, "l1", 4), l2 = num(state, config, "l2", 15), m2 = num(state, config, "l2miss", 30) / 100, mem = num(state, config, "mem", 300);
  const xs = lin(0, 20, 81);
  return [
    series("with an L2 cache", xs, xs.map((x) => l1 + (x / 100) * (l2 + m2 * mem))),
    series("L1 straight to memory", xs, xs.map((x) => l1 + (x / 100) * mem)),
  ];
}

/** Amdahl's law. */
export function amdahl(config, state) {
  const p = num(state, config, "p", 90) / 100, max = num(state, config, "cores", 64), xs = lin(1, max, 200);
  return [
    series("speed-up", xs, xs.map((n) => 1 / (1 - p + p / n))),
    series("limit with endless cores", [1, max], [1 / (1 - p), 1 / (1 - p)]),
  ];
}

// --- Cryptography ----------------------------------------------------------

const SBOX = [12, 5, 6, 11, 9, 0, 10, 13, 3, 14, 15, 8, 4, 7, 1, 2]; // the PRESENT cipher's S-box

/** One toy substitution-permutation cipher (PRESENT's round, no real key schedule) on 64 bits. */
export function toyRounds(bits, keys, sbox, mix) {
  const out = [bits];
  let s = [...bits];
  for (const k of keys) {
    s = s.map((b, i) => b ^ k[i]);
    if (sbox) for (let n = 0; n < 16; n++) {
      const v = SBOX[s[4 * n] | (s[4 * n + 1] << 1) | (s[4 * n + 2] << 2) | (s[4 * n + 3] << 3)];
      for (let j = 0; j < 4; j++) s[4 * n + j] = (v >> j) & 1;
    }
    if (mix) { const t = new Array(64); for (let i = 0; i < 64; i++) t[i === 63 ? 63 : (16 * i) % 63] = s[i]; s = t; }
    out.push([...s]);
  }
  return out;
}

/** Bits that differ after each round when one input bit is flipped. */
export function avalanche(config, state) {
  const sbox = str(state, config, "sbox", "on") === "on", mix = str(state, config, "mix", "on") === "on";
  const bit = Math.round(num(state, config, "bit", 17)), rand = rng(7), R = 16, trials = 40;
  const total = new Array(R + 1).fill(0); let one = null;
  for (let q = 0; q < trials; q++) {
    const rb = () => range(64, () => (rand() < 0.5 ? 0 : 1)), m = rb(), keys = range(R, rb);
    const m2 = [...m]; m2[bit] ^= 1;
    const a = toyRounds(m, keys, sbox, mix), b = toyRounds(m2, keys, sbox, mix);
    const d = a.map((s, r) => s.reduce((c, v, i) => c + (v ^ b[r][i]), 0));
    d.forEach((v, r) => { total[r] += v / trials; }); one ??= d;
  }
  const xs = range(R + 1, (i) => i);
  return [series("average of 40 messages and keys", xs, total), series("one message", xs, one), series("half the bits (ideal)", [0, R], [32, 32])];
}

/** Probability of at least one collision among 2^x random n-bit values. */
export function birthday(config, state) {
  const n = num(state, config, "bits", 64), xs = lin(0, Math.min(n, 140), 281);
  const p = (x) => -Math.expm1(-(2 ** (2 * x - 1 - n)));
  return [series(`${n}-bit hash`, xs, xs.map(p)), series(`half the bits: 2^${n / 2} inputs`, [n / 2, n / 2], [0, 1])];
}

/** Distribution of the LWE decryption value for an encrypted 0 and 1, from 4000 simulated ciphertexts each. */
export function lweNoise(config, state) {
  const sigma = num(state, config, "sigma", 3), rows = Math.round(num(state, config, "rows", 60)), q = Number(str(state, config, "q", "769"));
  const rand = rng(11), N = 4000, bins = 64, half = Math.floor(q / 2);
  let wrong = 0;
  const hist = [0, 1].map((bit) => {
    const h = new Array(bins).fill(0);
    for (let i = 0; i < N; i++) {
      let e = 0;
      for (let r = 0; r < rows; r++) if (rand() < 0.5) e += Math.round(sigma * gauss(rand));
      const v = (((e + bit * half) % q) + q) % q;
      if ((v > q / 4 && v < (3 * q) / 4 ? 1 : 0) !== bit) wrong++;
      h[Math.min(bins - 1, Math.floor((v / q) * bins))]++;
    }
    return h.map((c) => c / N);
  });
  const xs = range(bins, (i) => ((i + 0.5) * q) / bins), top = Math.max(...hist[0], ...hist[1]);
  return [
    series("encrypted 0", xs, hist[0]), series("encrypted 1", xs, hist[1]),
    series(`read as 1 inside the box (${((100 * wrong) / (2 * N)).toFixed(1)}% wrong)`, [q / 4, q / 4, (3 * q) / 4, (3 * q) / 4], [0, top, top, 0]),
  ];
}

// --- Rock climbing ---------------------------------------------------------

/** Outward pull on the hands (% of body weight) as the hips move away from a vertical wall. */
export function hipDistance(config, state) {
  const h = num(state, config, "height", 160), feet = num(state, config, "feet", 5), xs = lin(10, 60, 51);
  return [series("pull on hands", xs, xs.map((x) => (100 * Math.max(0, x - feet)) / h))];
}

const G0 = 9.81;
/** Rope modulus k (N) from its rated impact force in the UIAA test: 80 kg, fall factor 1.77. */
export function ropeModulus(impactKN) {
  const W = 80 * G0, F = impactKN * 1000;
  return (F * F - 2 * F * W) / (2 * W * 1.77);
}
/** Peak force (kN) of a fall in the simple spring model. */
export function peakForce(mass, f, impactKN) {
  const W = mass * G0;
  return (W + Math.sqrt(W * W + 2 * W * ropeModulus(impactKN) * f)) / 1000;
}
/** Peak force on climber and on the top clip against fall factor. */
export function fallForce(config, state) {
  const m = num(state, config, "mass", 75), imp = num(state, config, "impact", 8.8), xs = lin(0, 2, 81);
  const F = xs.map((f) => peakForce(m, f, imp));
  return [series("on the climber", xs, F), series("on the top clip (1.66 times)", xs.filter((x) => x <= 1), F.filter((_, i) => xs[i] <= 1).map((v) => 1.66 * v))];
}

/** Load on each of two anchor legs (% of the load) against the angle between them. */
export function anchorAngle(config, state) {
  const W = num(state, config, "load", 5), off = (num(state, config, "offset", 0) * Math.PI) / 180;
  const xs = lin(1, 160, 160), rad = (d) => (d * Math.PI) / 180;
  const leg = (s) => xs.map((d) => { const v = (100 * Math.sin(rad(d) / 2 + s * off)) / Math.sin(rad(d)); return Math.max(0, v); });
  const a = leg(1), b = leg(-1);
  const at = (100 * Math.sin(rad(30) + off)) / Math.sin(rad(60));
  const out = [series(`more loaded point (${((at / 100) * W).toFixed(1)} kN at 60°)`, xs, a)];
  if (off > 0) out.push(series("less loaded point", xs, b));
  out.push(series("the whole load", [1, 160], [100, 100]));
  return out;
}
