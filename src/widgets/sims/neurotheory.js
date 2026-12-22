// src/widgets/sims/neurotheory.js
//
// Simulators for the Computational Neuroscience topic and the newer cortical
// column pages: membrane biophysics, spike statistics, network dynamics,
// synaptic learning and memory. Each is a pure (config, state) -> PlotSeries[]
// function, deterministic for the same inputs. Units are in each comment.

import { num, str, rng, gauss, series, curve } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const relu = (x) => (x > 0 ? x : 0);
const cap = (x, m) => (x > m ? m : x);

/** Nernst potential of K+ and the GHK resting potential against [K]out (mM). T = 37 C, [K]in 140, Na 145/12, Cl 110/10. */
export function nernstGhk(config, state) {
  const pNa = num(state, config, "pNa", 0.05), pCl = num(state, config, "pCl", 0.45);
  const RTF = 26.73; // mV at 310.15 K
  const ek = (k) => RTF * Math.log(k / 140);
  const ghk = (k) => RTF * Math.log((k + pNa * 145 + pCl * 10) / (140 + pNa * 12 + pCl * 110));
  return [curve("E_K (Nernst)", (l) => ek(10 ** l), 0, 2), curve("V rest (GHK)", (l) => ghk(10 ** l), 0, 2)];
}

/** Steady-state cable: V(x)/V(0) for an infinite cable and a finite one with sealed or killed end. d in um, Rm in kOhm cm2, Ri in Ohm cm, L in um. */
export function cableAttenuation(config, state) {
  const d = num(state, config, "diameter", 2), Rm = num(state, config, "Rm", 20);
  const Ri = num(state, config, "Ri", 150), len = num(state, config, "length", 600);
  const lam = 1e4 * Math.sqrt(((d * 1e-4) / 4) * ((Rm * 1e3) / Ri)); // um
  const L = len / lam;
  return [
    curve(`infinite cable (λ = ${Math.round(lam)} µm)`, (x) => Math.exp(-x / lam), 0, len),
    curve("sealed end", (x) => Math.cosh(L - x / lam) / Math.cosh(L), 0, len),
    curve("killed end", (x) => Math.sinh(L - x / lam) / Math.sinh(L), 0, len),
  ];
}

/** Tsodyks-Markram synapse: relative PSC u*x for 10 regular spikes plus a recovery spike 500 ms later. Times in ms. */
export function tsodyksMarkram(config, state) {
  const U = num(state, config, "U", 0.5), tD = num(state, config, "tauD", 700), tF = num(state, config, "tauF", 20);
  const dt = 1000 / num(state, config, "rate", 20);
  const times = range(10, (i) => 50 + i * dt);
  times.push(times[9] + 500);
  let u = 0, x = 1, last = null;
  const pts = [{ x: 0, y: 0 }], res = [];
  for (const t of times) {
    if (last !== null) { x = 1 - (1 - x) * Math.exp(-(t - last) / tD); u *= Math.exp(-(t - last) / tF); }
    u += U * (1 - u);
    const a = u * x;
    pts.push({ x: t, y: 0 }, { x: t, y: a }, { x: t, y: 0 });
    res.push({ x: t, y: x });
    x -= a; last = t;
  }
  pts.push({ x: last + 50, y: 0 });
  return [{ label: "released fraction u·x", points: pts }, { label: "resources x before the spike", points: res }];
}

function gammaFn(z) { // Lanczos
  const c = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gammaFn(1 - z));
  z -= 1; let x = 0.99999999999980993;
  c.forEach((ci, i) => { x += ci / (z + i + 1); });
  const t = z + 7.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
}

/** ISI density (per s) of a gamma renewal process of integer order k with a dead time (ms) at a fixed mean rate (Hz): 4000 samples against theory. */
export function isiDistribution(config, state) {
  const k = Math.round(num(state, config, "order", 1)), rate = num(state, config, "rate", 20), dead = num(state, config, "dead", 2);
  const rand = rng(num(state, config, "seed", 3)), mean = Math.max(1000 / rate - dead, 1), b = mean / k;
  const max = 4 * (1000 / rate), bins = 40, w = max / bins, h = new Array(bins).fill(0), n = 4000;
  let s = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    let x = dead;
    for (let j = 0; j < k; j++) x -= b * Math.log(Math.max(rand(), 1e-12));
    s += x; s2 += x * x;
    if (x < max) h[Math.floor(x / w)]++;
  }
  const cv = Math.sqrt(s2 / n - (s / n) ** 2) / (s / n);
  const pts = [];
  h.forEach((c, i) => { const y = (1000 * c) / (n * w); pts.push({ x: i * w, y }, { x: (i + 1) * w, y }); });
  return [{ label: `sampled ISIs (CV = ${cv.toFixed(2)})`, points: pts },
    curve("theory", (x) => (x <= dead ? 0 : (1000 * ((x - dead) / b) ** (k - 1) * Math.exp(-(x - dead) / b)) / (b * gammaFn(k))), 0, max, 300)];
}

/** Fano factor against counting window (ms) for a Poisson process whose rate fluctuates (OU-like, sd = `modulation` x mean, correlation time tau ms). Theory for exponential autocovariance. */
export function fanoWindow(config, state) {
  const r = num(state, config, "rate", 10) / 1000, m = num(state, config, "modulation", 0.5), tau = num(state, config, "tau", 200);
  const f = (T) => 1 + r * m * m * 2 * tau * (1 - (tau / T) * (1 - Math.exp(-T / tau)));
  return [curve("fluctuating rate", (l) => f(10 ** l), 0.5, 4), curve("constant-rate Poisson", () => 1, 0.5, 4, 2)];
}

/** exp(u^2)(1+erf u), stable for u << 0. */
function erfcxNeg(u) {
  if (u < -4) { const x = -u; return (1 / (x * Math.sqrt(Math.PI))) * (1 - 1 / (2 * x * x) + 3 / (4 * x ** 4)); }
  const x = Math.abs(u), t = 1 / (1 + 0.5 * x);
  const y = t * Math.exp(-1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return u <= 0 ? y : 2 * Math.exp(u * u) - y;
}

/** Siegert rate (Hz) of an LIF neuron: mean mu and noise sigma in mV above rest, threshold th, reset vr (mV), tau and ref in ms. */
export function siegertRate(mu, sigma, th = 15, vr = 0, tau = 10, ref = 2) {
  const a = (vr - mu) / sigma, b = (th - mu) / sigma;
  if (b > 12) return 0;
  const n = 200, h = (b - a) / n;
  let s = 0;
  for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * erfcxNeg(a + i * h);
  return 1000 / (ref + tau * Math.sqrt(Math.PI) * ((s * h) / 3));
}

/** LIF transfer function with and without noise. */
export function siegert(config, state) {
  const sigma = num(state, config, "sigma", 4), tau = num(state, config, "tau", 10), ref = num(state, config, "refractory", 2);
  const det = (mu) => (mu <= 15 ? 0 : 1000 / (ref + tau * Math.log(mu / (mu - 15))));
  return [curve(`noise σ = ${sigma} mV`, (m) => siegertRate(m, sigma, 15, 0, tau, ref), 0, 30, 120), curve("no noise", det, 0, 30, 400)];
}

/** Brunel (2000) model A self-consistent rate: CE = 1000, gamma = 0.25, tau = 20 ms, th = 20, reset 10, ref 2, J in mV. Against external drive / threshold drive. */
export function brunelRate(config, state) {
  const J = num(state, config, "J", 0.1), g = num(state, config, "g", 5), CE = 1000, tau = 20;
  const nuThr = 20 / (CE * J * tau); // per ms
  const solve = (ratio, gg) => {
    let nu = 0.001; const ext = ratio * nuThr;
    for (let i = 0; i < 400; i++) {
      const mu = CE * J * tau * (ext + nu * (1 - 0.25 * gg)), sg = J * Math.sqrt(CE * tau * (ext + nu * (1 + 0.25 * gg * gg)));
      nu += 0.05 * (siegertRate(mu, sg, 20, 10, tau, 2) / 1000 - nu);
    }
    return 1000 * nu;
  };
  const xs = range(28, (i) => 0.5 + i * 0.13);
  return [series(`recurrent network, g = ${g}`, xs, xs.map((x) => cap(solve(x, g), 500))),
    series("uncoupled neurons, same external input", xs, xs.map((x) => siegertRate(20 * x, J * Math.sqrt(20000 * x * nuThr), 20, 10, 20, 2)))];
}

/** Wilson-Cowan 1972: sigmoids aE=1.3 thE=4, aI=2 thI=3.7; tauE=tauI=8 ms; rates as fractions. */
export function wilsonCowan(config, state) {
  const c1 = num(state, config, "wEE", 16), c2 = num(state, config, "wEI", 12), c3 = num(state, config, "wIE", 15), c4 = num(state, config, "wII", 3), P = num(state, config, "P", 1.25);
  const S = (x, a, th) => 1 / (1 + Math.exp(-a * (x - th))) - 1 / (1 + Math.exp(a * th));
  const dt = 0.1, t = [], E = [], I = [];
  let e = 0.1, i = 0.05;
  for (let n = 0; n < 2500; n++) {
    t.push(n * dt); E.push(e); I.push(i);
    const de = -e + (1 - e) * S(c1 * e - c2 * i + P, 1.3, 4), di = -i + (1 - i) * S(c3 * e - c4 * i, 2, 3.7);
    e += (dt / 8) * de; i += (dt / 8) * di;
  }
  return [series("E", t, E), series("I", t, I)];
}

/** Steady E and I of a threshold-linear pair against extra drive to I. wEE > 1 is inhibition-stabilised. */
export function isnParadox(config, state) {
  const a = num(state, config, "wEE", 2), b = num(state, config, "wEI", 1.5), c = num(state, config, "wIE", 2), d = num(state, config, "wII", 0.5);
  const hE = 10, hI = 2, E = [], I = [], xs = range(61, (k) => (k * 8) / 60);
  let e = 1, i = 1;
  for (const x of xs) {
    for (let n = 0; n < 3000; n++) {
      e += 0.02 * (-e + relu(a * e - b * i + hE)); i += 0.04 * (-i + relu(c * e - d * i + hI + x));
      e = cap(e, 200); i = cap(i, 200);
    }
    E.push(e); I.push(i);
  }
  return [series("E rate", xs, E), series("I rate", xs, I)];
}

/** Stabilised supralinear network (one E, one I, r = k[input]^2, Ahmadian et al. 2013 style weights): response to one stimulus of strength c, to two together, and the linear sum. */
export function ssn(config, state) {
  const s = num(state, config, "weight", 1), k = 0.04;
  const W = [1.25 * s, 0.65 * s, 1.2 * s, 0.5 * s];
  const run = (c) => {
    let e = 0, i = 0;
    for (let n = 0; n < 1500; n++) {
      const fe = k * relu(W[0] * e - W[1] * i + c) ** 2, fi = k * relu(W[2] * e - W[3] * i + c) ** 2;
      e += 0.02 * (cap(fe, 1e4) - e); i += 0.04 * (cap(fi, 1e4) - i);
    }
    return cap(e, 400);
  };
  const xs = range(41, (n) => n), one = xs.map(run), two = xs.map((c) => run(2 * c));
  return [series("one stimulus", xs, one), series("two stimuli together", xs, two), series("sum of the separate responses", xs, one.map((y) => 2 * y))];
}

/** Ring model of orientation tuning (Ben-Yishai et al. 1995): threshold-linear, W = J0 + J2 cos 2(a-b), input c(1 - e + e cos 2a). Angles in degrees. */
export function ringModel(config, state) {
  const J0 = num(state, config, "J0", -7.3), J2 = num(state, config, "J2", 11), eps = num(state, config, "eps", 0.1), c = num(state, config, "contrast", 1);
  const n = 90, a = range(n, (i) => -90 + i * 2), rad = a.map((x) => (x * Math.PI) / 180);
  const inp = rad.map((x) => c * (1 - eps + eps * Math.cos(2 * x)) + 0);
  let r = inp.map(relu);
  for (let t = 0; t < 1200; t++) {
    let m0 = 0, cc = 0, ss = 0;
    r.forEach((x, i) => { m0 += x; cc += x * Math.cos(2 * rad[i]); ss += x * Math.sin(2 * rad[i]); });
    m0 /= n; cc /= n; ss /= n;
    r = r.map((x, i) => cap(x + 0.05 * (-x + relu(inp[i] + J0 * m0 + J2 * (cc * Math.cos(2 * rad[i]) + ss * Math.sin(2 * rad[i])))), 100));
  }
  const peakIn = Math.max(...inp.map(Math.abs), 1e-9), peak = Math.max(...r, 1e-9);
  return [series(`network response (peak ${peak.toFixed(2)})`, a, r.map((x) => x / peak)), series("feedforward input", a, inp.map((x) => x / peakIn))];
}

/** Amari field: a 60 ms Gaussian cue at x = 0, then nothing. Activity u at cue end and 400 ms later. */
export function neuralField(config, state) {
  const A = num(state, config, "excitation", 2), B = num(state, config, "inhibition", 0.6), h = num(state, config, "threshold", 0.4);
  const n = 121, dx = 0.1667, xs = range(n, (i) => (i - 60) * dx);
  const K = range(2 * n - 1, (i) => { const d = (i - n + 1) * dx; return A * Math.exp(-(d * d) / 2) - B; });
  let u = xs.map(() => 0), cue = null;
  for (let t = 0; t < 230; t++) {
    const on = u.map((v) => (v > h ? 1 : 0));
    const next = u.map((v, i) => {
      let s = 0;
      for (let j = 0; j < n; j++) if (on[j]) s += K[i - j + n - 1];
      return v + 0.2 * (-v + s * dx + (t < 30 ? 1.2 * Math.exp(-(xs[i] ** 2)) : 0));
    });
    u = next;
    if (t === 29) cue = u.slice();
  }
  return [series("at the end of the cue", xs, cue), series("400 ms after the cue", xs, u), series("threshold", [xs[0], xs[n - 1]], [h, h])];
}

/** Wong & Wang (2006) two-variable decision model; motion on from 500 ms. Rates in Hz, time in ms. */
export function decision(config, state) {
  const coh = num(state, config, "coherence", 12.8), mu0 = num(state, config, "strength", 30), rand = rng(num(state, config, "seed", 4));
  const a = 270, b = 108, d = 0.154, g = 0.641, tS = 100, tN = 2, JN = 0.2609, Jc = 0.0497, I0 = 0.3255, Jx = 0.00052, sg = 0.02, dt = 0.5;
  const f = (x) => { const z = a * x - b; return Math.abs(z) < 1e-6 ? 1 / d : z / (1 - Math.exp(-d * z)); };
  let s1 = 0.1, s2 = 0.1, n1 = 0, n2 = 0; const T = [], R1 = [], R2 = [];
  let r1 = 0, r2 = 0;
  for (let k = 0; k < 5000; k++) {
    const t = k * dt, on = t >= 500 && t < 1500;
    n1 += (-n1 * dt) / tN + gauss(rand) * sg * Math.sqrt(dt / tN); n2 += (-n2 * dt) / tN + gauss(rand) * sg * Math.sqrt(dt / tN);
    const f1 = f(JN * s1 - Jc * s2 + I0 + n1 + (on ? Jx * mu0 * (1 + coh / 100) : 0));
    const f2 = f(JN * s2 - Jc * s1 + I0 + n2 + (on ? Jx * mu0 * (1 - coh / 100) : 0));
    s1 += dt * (-s1 / tS + ((1 - s1) * g * f1) / 1000); s2 += dt * (-s2 / tS + ((1 - s2) * g * f2) / 1000);
    r1 += (dt / 20) * (f1 - r1); r2 += (dt / 20) * (f2 - r2);
    if (k % 10 === 0) { T.push(t); R1.push(r1); R2.push(r2); }
  }
  return [series("population for the shown direction", T, R1), series("population for the other direction", T, R2)];
}

/** Hopfield network: overlap after recall against stored patterns / N, from a cue with `noise`% of units flipped. */
export function hopfield(config, state) {
  const N = Math.round(num(state, config, "N", 200)), noise = num(state, config, "noise", 10) / 100, rand = rng(num(state, config, "seed", 2));
  const xs = [], ys = [];
  const maxP = Math.round(0.26 * N), pats = range(maxP, () => Int8Array.from({ length: N }, () => (rand() < 0.5 ? -1 : 1)));
  for (let j = 1; j <= 13; j++) {
    const P = Math.max(1, Math.round((j * maxP) / 13)); let tot = 0; const tests = Math.min(P, 4);
    for (let q = 0; q < tests; q++) {
      const s = Int8Array.from(pats[q], (v) => (rand() < noise ? -v : v));
      const m = new Float64Array(P);
      for (let p = 0; p < P; p++) for (let i = 0; i < N; i++) m[p] += pats[p][i] * s[i];
      for (let sweep = 0; sweep < 12; sweep++) for (let i = 0; i < N; i++) {
        let h = -P * s[i]; for (let p = 0; p < P; p++) h += pats[p][i] * m[p];
        const v = h >= 0 ? 1 : -1;
        if (v !== s[i]) { for (let p = 0; p < P; p++) m[p] += pats[p][i] * (v - s[i]); s[i] = v; }
      }
      tot += m[q] / N;
    }
    xs.push(P / N); ys.push(tot / tests);
  }
  return [series("overlap with the stored pattern", xs, ys), series("theory limit 0.138", [0.138, 0.138], [0, 1])];
}

/** Jansen-Rit column: y1 - y2 (mV) for 2 s after a 1 s warm-up. Standard constants. p in pulses/s. */
export function jansenRit(config, state) {
  const p0 = num(state, config, "p", 220), C = num(state, config, "C", 135), noise = num(state, config, "noise", 0), B = num(state, config, "B", 22);
  const rand = rng(num(state, config, "seed", 1)), A = 3.25, a = 100, b = 50, dt = 0.0005, y = [0, 0, 0, 0, 0, 0], T = [], Y = [];
  const S = (v) => 5 / (1 + Math.exp(0.56 * (6 - v)));
  for (let k = 0; k < 6000; k++) {
    const p = p0 + noise * gauss(rand);
    const d = [y[3], y[4], y[5], A * a * S(y[1] - y[2]) - 2 * a * y[3] - a * a * y[0],
      A * a * (p + 0.8 * C * S(C * y[0])) - 2 * a * y[4] - a * a * y[1], B * b * 0.25 * C * S(0.25 * C * y[0]) - 2 * b * y[5] - b * b * y[2]];
    for (let i = 0; i < 3; i++) y[i + 3] += dt * d[i + 3];
    for (let i = 0; i < 3; i++) y[i] += dt * y[i + 3];
    if (k >= 2000 && k % 2 === 0) { T.push((k - 2000) * dt); Y.push(y[1] - y[2]); }
  }
  return [series("pyramidal potential y₁ − y₂ (mV)", T, Y)];
}

/** Montbrio-Pazo-Roxin (2015) exact QIF mean field, tau = 1: rate for a current step I between t = 10 and 30. Time in units of tau. */
export function montbrio(config, state) {
  const eta = num(state, config, "eta", -5), J = num(state, config, "J", 15), D = num(state, config, "delta", 1), I = num(state, config, "step", 3);
  const dt = 0.002, T = [], R = [], V = []; let r = 0.02, v = -2;
  for (let k = 0; k < 25000; k++) {
    const t = k * dt, x = t >= 10 && t < 30 ? I : 0;
    const dr = D / Math.PI + 2 * r * v, dv = v * v + eta + J * r + x - (Math.PI * r) ** 2;
    r = relu(r + dt * dr); v += dt * dv;
    if (k % 25 === 0) { T.push(t); R.push(r); V.push(v); }
  }
  return [series("rate r", T, R), series("mean voltage v", T, V)];
}

/** Random rate network x' = -x + g J tanh(x), J ~ N(0, 1/N), N = 100: four units. */
export function randomRnn(config, state) {
  const g = num(state, config, "g", 1.5), N = 100, rand = rng(num(state, config, "seed", 6));
  const J = Float64Array.from({ length: N * N }, () => (g * gauss(rand)) / Math.sqrt(N));
  let x = Float64Array.from({ length: N }, () => gauss(rand)); const T = [], out = [[], [], [], []];
  for (let k = 0; k < 800; k++) {
    const r = x.map(Math.tanh), n = new Float64Array(N);
    for (let i = 0; i < N; i++) { let s = 0; const o = i * N; for (let j = 0; j < N; j++) s += J[o + j] * r[j]; n[i] = x[i] + 0.1 * (s - x[i]); }
    x = n;
    if (k % 2 === 0) { T.push(k * 0.1); out.forEach((o, i) => o.push(x[i])); }
  }
  return out.map((o, i) => series(`unit ${i + 1}`, T, o));
}

/** Branching process avalanches: log10 P(size >= s) against log10 s for branching ratio sigma, with the critical -1/2 slope of the tail. */
export function avalanches(config, state) {
  const sig = num(state, config, "sigma", 1), rand = rng(num(state, config, "seed", 8)), n = 4000, sizes = [];
  for (let k = 0; k < n; k++) {
    let active = 1, size = 1;
    while (active > 0 && size < 1e4) {
      let next = 0;
      for (let i = 0; i < active * 2; i++) if (rand() < sig / 2) next++;
      active = next; size += next;
    }
    sizes.push(Math.min(size, 1e4));
  }
  sizes.sort((a, b) => a - b);
  const pts = [];
  for (let l = 0; l <= 4; l += 0.1) { const s = 10 ** l; const c = sizes.filter((z) => z >= s).length; if (c > 0) pts.push({ x: l, y: Math.log10(c / n) }); }
  return [{ label: `branching ratio ${sig}`, points: pts }, curve("slope −1/2 (critical, exponent 3/2 for the density)", (l) => -0.15 - 0.5 * l, 0, 4, 2)];
}

/** Spiking E-I network (200 E, 50 I LIF, conductance-free): share of E and I cells firing per 1 ms. PING when E drives I; ING when I is driven alone. */
export function gammaNetwork(config, state) {
  const IE = num(state, config, "driveE", 1.4), II = num(state, config, "driveI", 0.8), tI = num(state, config, "tauGABA", 9), wEI = num(state, config, "wIE", 0.5);
  const rand = rng(5), nE = 200, nI = 50, N = 250, dt = 0.25;
  const v = Float64Array.from({ length: N }, () => rand()), ref = new Float64Array(N), h = Float64Array.from({ length: N }, (_, i) => (i < nE ? IE : II) * (1 + 0.05 * gauss(rand)));
  let sE = 0, sI = 0; const T = [], RE = [], RI = []; let cE = 0, cI = 0;
  for (let k = 0; k < 1200; k++) {
    let fE = 0, fI = 0;
    for (let i = 0; i < N; i++) {
      if (ref[i] > 0) { ref[i] -= dt; continue; }
      const e = i < nE, tau = e ? 20 : 10, syn = e ? 0.05 * sE - 1.6 * sI : wEI * 4 * sE - 0.8 * sI;
      v[i] += (dt / tau) * (-v[i] + h[i] + syn) + (e ? 0.12 : 0.08) * Math.sqrt(dt / tau) * gauss(rand);
      if (v[i] >= 1) { v[i] = 0; ref[i] = 2; if (e) fE++; else fI++; }
    }
    sE += (-dt / 3) * sE + (fE / nE) * 3; sI += (-dt / tI) * sI + (fI / nI) * 3;
    cE += fE; cI += fI;
    if (k % 4 === 3) { T.push(Math.floor(k / 4)); RE.push((100 * cE) / nE); RI.push((100 * cI) / nI); cE = 0; cI = 0; }
  }
  return [series("E cells firing (% per ms)", T, RE), series("I cells firing (% per ms)", T, RI)];
}

/** Divisive normalisation: response (spikes/s) against test contrast (%) with and without a mask. */
export function normalization(config, state) {
  const n = num(state, config, "n", 2), s = num(state, config, "sigma", 15), m = num(state, config, "mask", 30), R = 60;
  const f = (c, k) => (R * c ** n) / (s ** n + c ** n + k ** n);
  return [curve("test alone", (l) => f(10 ** l, 0), 0, 2), curve(`with a ${m}% mask`, (l) => f(10 ** l, m), 0, 2)];
}

/** Bayesian decoding of a Poisson population: 'cells' Gaussian tuning curves (20 deg) over 0-180, one trial. */
export function bayesDecode(config, state) {
  const n = Math.round(num(state, config, "cells", 24)), gain = num(state, config, "gain", 10), s0 = num(state, config, "stimulus", 80), rand = rng(num(state, config, "seed", 3));
  const c = range(n, (i) => ((i + 0.5) * 180) / n);
  const f = (i, s) => { let d = Math.abs(s - c[i]); d = Math.min(d, 180 - d); return gain * Math.exp(-(d * d) / 800) + 0.2; };
  const r = c.map((_, i) => { const L = Math.exp(-f(i, s0)); let k = 0, p = rand(); while (p > L && k < 200) { k++; p *= rand(); } return k; });
  const xs = range(181, (i) => i), ll = xs.map((s) => r.reduce((a, k, i) => a + k * Math.log(f(i, s)) - f(i, s), 0)), mx = Math.max(...ll);
  const post = ll.map((l) => Math.exp(l - mx)), top = Math.max(...r, 1);
  return [series("posterior over the stimulus (peak 1)", xs, post), series("spike counts (scaled to 1)", c, r.map((k) => k / top)), series("true stimulus", [s0, s0], [0, 1])];
}

/** Weight-dependent behavioural-timescale plasticity (after Milstein et al. 2021, simplified): change in weight against presynaptic time relative to a plateau (s). */
export function btsp(config, state) {
  const w = num(state, config, "weight", 0.2), tr = num(state, config, "tauPre", 1.3), tf = num(state, config, "tauPost", 0.7);
  const k = (t) => (t < 0 ? Math.exp(t / tr) : Math.exp(-t / tf));
  return [curve(`starting weight ${w}`, (t) => { const o = k(t), p = o / (o + 0.25), d = (4 * o * 0.12) / (o + 0.12) ** 2; return (1 - w) * p * 0.9 - w * d * 0.9; }, -5, 5, 240),
    curve("no change", () => 0, -5, 5, 2)];
}

/** Calcium-threshold plasticity (Graupner & Brunel 2012): net drive gp*(time above thP) - gd*(time above thD) per pair, against post-minus-pre delay (ms). tauCa = 20 ms, pre delay 13.7 ms. */
export function calciumPlasticity(config, state) {
  const cp = num(state, config, "cPre", 1), cq = num(state, config, "cPost", 2), tp = num(state, config, "thetaP", 1.3), td = num(state, config, "thetaD", 1);
  const xs = range(161, (i) => -80 + i), gp = 321.808, gd = 200;
  const ys = xs.map((d) => {
    const a = 13.7, b = d; let p = 0, q = 0;
    for (let t = Math.min(a, b); t < 160; t += 0.25) {
      const c = (t >= a ? cp * Math.exp(-(t - a) / 20) : 0) + (t >= b ? cq * Math.exp(-(t - b) / 20) : 0);
      if (c > tp) p += 0.25; if (c > td) q += 0.25;
    }
    return (gp * p * 0.5 - gd * q * 0.5) / 1000;
  });
  return [series("net change (a.u.)", xs, ys), series("no change", [-80, 80], [0, 0])];
}

/** Inhibitory plasticity (Vogels et al. 2011) on a threshold-linear cell: rate (Hz) settles at the target rho0 whatever the excitation; excitation doubles half-way. */
export function inhibitoryPlasticity(config, state) {
  const r0 = num(state, config, "target", 5), eta = num(state, config, "eta", 1), pre = 10;
  let w = 0; const T = [], R = [], W = [];
  for (let t = 0; t < 400; t++) {
    const exc = t < 200 ? 30 : 60, r = relu(exc - w * pre);
    T.push(t); R.push(r); W.push(w * pre);
    w = relu(w + eta * 1e-3 * pre * (r - r0));
  }
  return [series("output rate (Hz)", T, R), series("inhibitory input (Hz-equivalent)", T, W), series("target", [0, 399], [r0, r0])];
}

/** TD(0) with a complete-serial-compound cue at t = 5 and reward at t = 15 (steps): prediction error on trial n. */
export function tdLearning(config, state) {
  const n = Math.round(num(state, config, "trial", 100)), al = num(state, config, "alpha", 0.2), gm = num(state, config, "gamma", 0.98), omit = str(state, config, "last", "reward given") === "reward omitted";
  const V = new Float64Array(26), xs = range(25, (i) => i); let d = [];
  for (let k = 1; k <= n; k++) {
    d = xs.map((t) => {
      const r = t === 15 && !(omit && k === n) ? 1 : 0, v = (u) => (u >= 5 && u <= 15 ? V[u] : 0);
      const e = r + gm * v(t + 1) - v(t);
      if (t >= 5 && t <= 15) V[t] += al * e;
      return e;
    });
  }
  return [series(`prediction error on trial ${n}`, xs, d), series("value V(t)", xs, xs.map((t) => (t >= 5 && t <= 15 ? V[t] : 0)))];
}

/** Dendritic prediction of somatic spiking (after Urbanczik & Senn 2014): a dendrite learns to predict a nudged soma; its error decays. Rates 0-1. */
export function dendriticPrediction(config, state) {
  const eta = num(state, config, "eta", 0.3), nudge = num(state, config, "nudge", 0.3), target = num(state, config, "target", 0.8);
  const f = (u) => 1 / (1 + Math.exp(-4 * (u - 0.5))), x = [1, 0.6, 0.3], w = [0, 0, 0], T = [], S = [], D = [];
  for (let t = 0; t < 300; t++) {
    const vd = w.reduce((s, wi, i) => s + wi * x[i], 0), taught = t < 220, U = taught ? (1 - nudge) * vd + nudge * target : vd;
    T.push(t); S.push(f(U)); D.push(f(vd));
    if (taught) for (let i = 0; i < 3; i++) w[i] += eta * (f(U) - f(vd)) * x[i];
  }
  return [series("somatic rate", T, S), series("rate the dendrite predicts", T, D), series("target rate", [0, 299], [f(target), f(target)])];
}

/** Synaptic memory trace against log10 time: a simple exponential synapse and a Benna-Fusi chain of m hidden variables. */
export function bennaFusi(config, state) {
  const m = Math.round(num(state, config, "m", 6)), tau = num(state, config, "tau", 10);
  const u = new Float64Array(m), C = range(m, (k) => 2 ** k), g = range(m, (k) => 2 ** (-k - 2)); u[0] = 1;
  const xs = [], ys = []; let t = 0, next = 0;
  while (t < 1e4) {
    const lt = Math.log10(Math.max(t, 1));
    if (lt >= next) { xs.push(lt); ys.push(Math.max(u[0], 1e-6)); next += 0.05; }
    const h = t < 200 ? 0.2 : 0.5, n = Float64Array.from(u);
    for (let k = 0; k < m; k++) {
      const up = k > 0 ? g[k - 1] * (u[k - 1] - u[k]) : 0, dn = g[k] * (u[k] - (k < m - 1 ? u[k + 1] : 0));
      n[k] += (h * (up - dn)) / C[k];
    }
    u.set(n); t += h;
  }
  return [series(`chain of ${m} variables`, xs, ys.map((y) => Math.log10(y))), curve(`one variable, τ = ${tau}`, (l) => Math.max((-(10 ** l) / tau) * Math.LOG10E, -4), 0, 4), curve("power law t^−1/2", (l) => -0.5 * l, 0, 4, 2)];
}

/** Lognormal synapses: share of total strength carried by the strongest x% of connections, against equal weights. */
export function lognormalShare(config, state) {
  const s = num(state, config, "sigma", 1), Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const pts = [{ x: 0, y: 0 }];
  for (let i = 1; i < 200; i++) { const z = 4 - (8 * i) / 200; pts.push({ x: 100 * (1 - Phi(z)), y: 100 * (1 - Phi(z - s)) }); }
  pts.push({ x: 100, y: 100 });
  return [{ label: `lognormal, σ = ${s}`, points: pts }, series("all synapses equal", [0, 100], [0, 100])];
}
function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }

/** Extracellular potential (mV) down a cortical depth (um) from a synaptic sink and a return source, each a disc of current; and the CSD that made it. */
export function lfpDepth(config, state) {
  const sink = num(state, config, "sink", 500), src = num(state, config, "source", 900), R = num(state, config, "radius", 250), sg = 0.3;
  const csd = (z) => 30 * (Math.exp(-((z - src) ** 2) / 5000) - Math.exp(-((z - sink) ** 2) / 5000)); // uA/mm3
  const zs = range(76, (i) => i * 20), dz = 10;
  const phi = zs.map((z) => { let s = 0; for (let q = 0; q <= 1500; q += dz) s += csd(q) * (Math.sqrt((z - q) ** 2 + R * R) - Math.abs(z - q)) * 1e-3 * dz * 1e-3; return s / (2 * sg); });
  const m1 = Math.max(...phi.map(Math.abs), 1e-9);
  return [series(`LFP (peak ${m1.toFixed(2)} mV), scaled`, zs, phi.map((p) => p / m1)), series("current source density, scaled", zs, zs.map((z) => csd(z) / 30))];
}

/** Activity-silent memory (Mongillo, Barak & Tsodyks 2008): u, x and efficacy u*x around a 0.5 s, 40 Hz cue that starts at 0.5 s, over a 0.5 Hz background (mean-field, time in s). */
export function synapticMemory(config, state) {
  const U = num(state, config, "U", 0.2), tF = num(state, config, "tauF", 1.5), tD = num(state, config, "tauD", 0.2);
  let u = U, x = 1; const T = [], A = [], X = [], Uu = [], dt = 0.001;
  for (let k = 0; k < 5000; k++) {
    const t = k * dt, r = t >= 0.5 && t < 1.0 ? 40 : 0.5;
    const du = (U - u) / tF + U * (1 - u) * r, dx = (1 - x) / tD - u * x * r;
    u += dt * du; x += dt * dx;
    if (k % 10 === 0) { T.push(t); A.push((u * x) / U); X.push(x); Uu.push(u); }
  }
  return [series("efficacy u·x relative to rest", T, A), series("utilisation u", T, Uu), series("resources x", T, X)];
}

/** Four-population motif (E, PV, SST, VIP), threshold-linear, wiring after Pfeffer et al. 2013: VIP is driven from 100 ms (locomotion-like). */
export function interneuronMotif(config, state) {
  const vip = num(state, config, "vip", 3), sv = num(state, config, "wSV", 1), es = num(state, config, "wES", 1), ee = num(state, config, "wEE", 0.8);
  const W = [[ee, 1.0, es, 0], [1.0, 0.8, 0.4, 0], [0.8, 0, 0, sv], [0.4, 0, 0.3, 0]], h = [6, 3, 1.5, 0.5], r = [1, 1, 1, 1], T = [], R = [[], [], [], []], tau = [20, 10, 20, 15];
  for (let k = 0; k < 3000; k++) {
    const t = k * 0.1 - 100;
    if (k >= 1000 && k % 5 === 0) { T.push(t); r.forEach((x, i) => R[i].push(x)); }
    const inp = W.map((w, i) => w[0] * r[0] - w[1] * r[1] - w[2] * r[2] - w[3] * r[3] + h[i] + (i === 3 && t >= 80 ? vip : 0));
    inp.forEach((x, i) => { r[i] += (0.1 / tau[i]) * (-r[i] + cap(relu(x), 100)); });
  }
  return ["E", "PV", "SST", "VIP"].map((l, i) => series(l, T, R[i]));
}
