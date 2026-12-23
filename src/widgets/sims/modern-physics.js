// src/widgets/sims/modern-physics.js
//
// Simulators for thermodynamics, relativity, particle and nuclear physics.
// Pure functions (config, state) -> PlotSeries[], deterministic for a seed.

import { num, str, rng, series } from "./util.js";
import { sameScale } from "./fractals-stats-mechanics.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
/** A line, separate `dots`, or `segments` (pairs of points joined two by two). */
const path = (label, xs, ys, { dots = false, segments = false } = {}) => {
  const P = xs.map((x, i) => ({ x, y: ys[i] }));
  if (dots) return { label, dots: true, points: P.flatMap((p) => [{ ...p, move: true }, p]) };
  return { label, points: segments ? P.map((p, i) => (i % 2 ? p : { ...p, move: true })) : P };
};
/** Only the part of a curve between two heights, cut cleanly at the edges. */
const within = (label, xs, ys, lo, hi) => {
  const points = []; let open = false;
  xs.forEach((x, i) => { const ok = ys[i] >= lo && ys[i] <= hi; if (ok) points.push(open ? { x, y: ys[i] } : { x, y: ys[i], move: true }); open = ok; });
  return { label, points };
};
const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (s, c, k, d) => Math.round(num(s, c, k, d));
const K = 1.380649e-23, U = 1.66053907e-27, R0 = 8.314462618, C = 299792458;
const rk4 = (f, y, h) => { const k1 = f(y), k2 = f(y.map((v, i) => v + (h / 2) * k1[i])), k3 = f(y.map((v, i) => v + (h / 2) * k2[i])), k4 = f(y.map((v, i) => v + h * k3[i])); return y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])); };

// --- Thermodynamics ---------------------------------------------------------

const logFact = [0]; const lf = (n) => { while (logFact.length <= n) logFact.push(logFact.at(-1) + Math.log(logFact.length)); return logFact[n]; };
/** ln of the ways to put q units of energy into N oscillators. */
export const lnWays = (N, q) => lf(q + N - 1) - lf(q) - lf(N - 1);
export function sharedEnergy(config, state) {
  const na = int(state, config, "na", 60), nb = int(state, config, "nb", 40), q = int(state, config, "q", 100);
  const L = range(q + 1, (k) => lnWays(na, k) + lnWays(nb, q - k)), top = Math.max(...L), W = L.map((v) => Math.exp(v - top)), sum = W.reduce((a, b) => a + b), mean = W.reduce((a, w, k) => a + w * k, 0) / sum / q, sd = Math.sqrt(W.reduce((a, w, k) => a + w * (k / q - mean) ** 2, 0) / sum);
  return [path(`most likely share ${(L.indexOf(top) / q).toFixed(2)}, spread ±${sd.toFixed(3)}`, range(q + 1, (k) => k / q), W), path("equal energy for each oscillator", [na / (na + nb), na / (na + nb)], [0, 1])];
}

const G = 1.4;
/** Corners and efficiency of an ideal air cycle that starts at 300 K and 1 atmosphere. */
export function cycle(name, r, hot) {
  const T1 = 300, ad = (v0, p0, v1) => { const V = lin(v0, v1, 60); return [V, V.map((v) => p0 * (v0 / v) ** G)]; };
  if (name === "Brayton") {
    const T2 = T1 * r ** ((G - 1) / G), v2 = 1, v1 = r ** (1 / G), v3 = hot / T2, v4 = v3 * r ** (1 / G), a = ad(v1, 1, v2), b = ad(v3, r, v4);
    return { ok: hot > T2, eff: 1 - r ** ((1 - G) / G), V: [...a[0], ...b[0], v1], P: [...a[1], ...b[1], 1], T2 };
  }
  const T2 = T1 * r ** (G - 1), P2 = r ** G, a = ad(r, 1, 1);
  if (name === "Diesel") { const v3 = hot / T2, b = ad(v3, P2, r); return { ok: hot > T2 && v3 < r, eff: 1 - (r ** (1 - G) * (v3 ** G - 1)) / (G * (v3 - 1)), V: [...a[0], ...b[0], r], P: [...a[1], ...b[1], 1], T2 }; }
  const P3 = (P2 * hot) / T2, b = ad(1, P3, r); return { ok: hot > T2, eff: 1 - r ** (1 - G), V: [...a[0], ...b[0], r], P: [...a[1], ...b[1], 1], T2 };
}
export function engineCycle(config, state) {
  const name = str(state, config, "cycle", "Otto"), hot = num(state, config, "t", 2200), c = cycle(name, num(state, config, "r", 10), hot);
  if (!c.ok) return [path(`${name}: squeezing alone reaches ${c.T2.toFixed(0)} K, so no useful cycle here`, [], [])];
  return [path(`${name}: ideal efficiency ${(100 * c.eff).toFixed(0)}% (Carnot limit ${(100 * (1 - 300 / hot)).toFixed(0)}%)`, c.V, c.P)];
}

const GASES = { hydrogen: 2.016, helium: 4.0026, nitrogen: 28.014, xenon: 131.29 };
export function speeds(gas, T) { const m = (GASES[gas] ?? GASES.nitrogen) * U; return { m, likely: Math.sqrt((2 * K * T) / m), mean: Math.sqrt((8 * K * T) / (Math.PI * m)), rms: Math.sqrt((3 * K * T) / m) }; }
export function maxwellSpeeds(config, state) {
  const gas = str(state, config, "gas", "nitrogen"), T = num(state, config, "t", 300), s = speeds(gas, T), f = (v) => 4 * Math.PI * v * v * (s.m / (2 * Math.PI * K * T)) ** 1.5 * Math.exp((-s.m * v * v) / (2 * K * T)) * 1e4, v = lin(0, 4 * speeds(gas, Math.max(T, 300)).likely, 400);
  const mark = (l, x) => path(`${l} ${x.toFixed(0)} m/s`, [x, x], [0, f(x)]);
  return [path(`${gas} at ${T} K`, v, v.map(f)), mark("most likely", s.likely), mark("mean", s.mean), mark("root mean square", s.rms)];
}

/** Heat capacity over 3R: Einstein's and Debye's models at t = T/θ. */
export const einsteinC = (t) => { const x = 1 / t; return x > 500 ? 0 : (x * x * Math.exp(x)) / (Math.exp(x) - 1) ** 2; };
export function debyeC(t) { const X = Math.min(1 / t, 60), n = 200, h = X / n, f = (x) => (x < 1e-6 ? x * x : (x ** 4 * Math.exp(x)) / (Math.exp(x) - 1) ** 2); let s = f(0) + f(X); for (let i = 1; i < n; i++) s += f(i * h) * (i % 2 ? 4 : 2); return 3 * t ** 3 * ((s * h) / 3); }
export function heatCapacity(config, state) {
  const th = num(state, config, "theta", 428), model = str(state, config, "model", "Debye"), T = lin(1, num(state, config, "tmax", 600), 200), e = (Math.PI / 6) ** (1 / 3), c = (x) => (model === "Einstein" ? einsteinC(x / (th * e)) : debyeC(x / th));
  return [path(`${model}: ${(c(300) * 3 * R0).toFixed(1)} J/(mol K) at 300 K`, T, T.map(c)), path("Dulong and Petit: 3R = 24.9", [T[0], T.at(-1)], [1, 1])];
}

export function quantumOccupancy(config, state) {
  const t = num(state, config, "t", 0.3), x = lin(-1.5, 3, 600), top = 3;
  return [path("fermions", x, x.map((e) => 1 / (Math.exp(e / t) + 1))), within("bosons", x, x.map((e) => (e > 1e-9 ? 1 / Math.expm1(e / t) : NaN)), 0, top), within("Boltzmann", x, x.map((e) => Math.exp(-e / t)), 0, top)];
}

export const vdwP = (v, t) => (8 * t) / (3 * v - 1) - 3 / (v * v);
/** Pressure and volumes of liquid and vapour from equal areas, for t < 1. */
export function coexistence(t) {
  let a = 1 / 3 + 1e-6, b = 1; const d = (v) => (-24 * t) / (3 * v - 1) ** 2 + 6 / v ** 3, root = (f, lo, hi) => { const s = f(lo) > 0; for (let i = 0; i < 90; i++) { const m = (lo + hi) / 2; if (f(m) > 0 === s) lo = m; else hi = m; } return (lo + hi) / 2; };
  const v1 = root(d, a, b), v2 = root(d, b, 60), pLo = Math.max(vdwP(v1, t), 1e-9), pHi = vdwP(v2, t), F = (v) => (8 * t * Math.log(3 * v - 1)) / 3 + 3 / v;
  const at = (p) => [root((v) => vdwP(v, t) - p, a, v1), root((v) => vdwP(v, t) - p, v2, 1e7)];
  const p = root((q) => { const [l, g] = at(q); return F(g) - F(l) - q * (g - l); }, pLo, pHi), [l, g] = at(p); return { p, l, g };
}
export function vdwIsotherm(config, state) {
  const t = num(state, config, "t", 0.9), v = lin(0.45, 5, 900), out = [within(`T = ${t.toFixed(2)} of critical`, v, v.map((x) => vdwP(x, t)), 0, 2)];
  if (t < 0.9995) { const c = coexistence(t); out.push(path(`liquid and vapour together at ${c.p.toFixed(2)} of critical pressure`, [c.l, Math.min(5, c.g)], [c.p, c.p])); } else out.push(path("no split at or above the critical temperature", [], []));
  out.push(within("critical temperature", v, v.map((x) => vdwP(x, 1)), 0, 2)); return out;
}

export const onsagerM = (T) => (T >= 2 / Math.log(1 + Math.SQRT2) ? 0 : (1 - Math.sinh(2 / T) ** -4) ** 0.125);
/** Mean |m| on an L × L periodic grid by Metropolis sweeps, from all up. */
export function isingRun(L, T, sweeps, seed) {
  const s = new Int8Array(L * L).fill(1), r = rng(seed), p4 = Math.exp(-4 / T), p8 = Math.exp(-8 / T), skip = Math.floor(sweeps / 4); let M = L * L, sum = 0;
  for (let k = 0; k < sweeps; k++) {
    for (let c = 0; c < 2; c++) for (let i = 0; i < L; i++) { const up = ((i + L - 1) % L) * L, dn = ((i + 1) % L) * L, row = i * L; for (let j = (i + c) & 1; j < L; j += 2) { const v = s[row + j], d = v * (s[up + j] + s[dn + j] + s[row + ((j + 1) % L)] + s[row + ((j + L - 1) % L)]); if (d <= 0 || r() < (d === 2 ? p4 : p8)) { s[row + j] = -v; M -= 2 * v; } } }
    if (k >= skip) sum += Math.abs(M);
  }
  return sum / (sweeps - skip) / (L * L);
}
const isingCache = new Map();
export function isingLattice(config, state) {
  const L = Number(str(state, config, "size", "16")) || 16, n = int(state, config, "sweeps", 400), seed = int(state, config, "seed", 1), key = `${L},${n},${seed}`, Ts = lin(1.4, 3.6, 12), t = lin(1.2, 3.8, 1200);
  if (!isingCache.has(key)) { if (isingCache.size > 40) isingCache.clear(); isingCache.set(key, Ts.map((T, i) => isingRun(L, T, n, seed * 100 + i))); }
  return [path("infinite lattice, exact", t, t.map(onsagerM)), path(`${L} × ${L}, simulated`, Ts, isingCache.get(key), { dots: true })];
}

// --- Relativity -------------------------------------------------------------

export const gamma = (b) => 1 / Math.sqrt(1 - b * b);
export function boostDiagram(config, state) {
  const b = num(state, config, "v", 0.5), g = gamma(b), H = 2.2, h = lin(-1.95, 1.95, 160);
  return sameScale([path(`her time axis (γ = ${g.toFixed(3)})`, [0, b * H], [0, H]), path("her line of now", [-H, H], [-b * H, b * H]), path("light", [-H, 0, H], [H, 0, H]), path("one unit of time or length, for everyone", [...h, ...h].map((x, i) => (i < 160 ? x : Math.cosh(h[i - 160] * 0.72))), h.map((x) => Math.sqrt(1 + x * x)).concat(h.map((y) => Math.sinh(y * 0.72)))), path("units on her axes", [b * g, g], [g, b * g], { dots: true }), path("your axes", [0, 0, -H, H], [0, H, 0, 0], { segments: true })].map((s, i) => (i === 3 ? { ...s, points: s.points.map((p, k) => (k === 160 ? { ...p, move: true } : p)) } : s)));
}
export function kineticEnergy(config, state) {
  const top = num(state, config, "top", 0.95), b = lin(0, top, 300);
  return [path(`relativity: ${(gamma(top) - 1).toFixed(2)} mc² at ${top}c`, b, b.map((x) => gamma(x) - 1)), path(`½mv²: ${((top * top) / 2).toFixed(2)} mc²`, b, b.map((x) => (x * x) / 2))];
}
/** Years on board and at home for a trip of d light years at a steady push of a g. */
export function trip(d, a, stop = true) { const k = 0.9697 / a, n = stop ? 2 : 1, y = d / n / k + 1; return { ship: n * k * Math.acosh(y), home: n * k * Math.sqrt(y * y - 1) }; }
export function starTrip(config, state) {
  const a = num(state, config, "g", 1), stop = !str(state, config, "stop", "stop").startsWith("fly"), x = lin(0, 5, 200), T = x.map((e) => trip(10 ** e, a, stop)), c = trip(26000, a, stop);
  return [path(`on board (26,000 light years: ${c.ship.toFixed(1)} years)`, x, T.map((t) => Math.log10(t.ship))), path("at home", x, T.map((t) => Math.log10(t.home)))];
}
/** Effective potential for r in GM/c², l in GM/c. */
export const grV = (r, l) => -1 / r + (l * l) / (2 * r * r) - (l * l) / r ** 3;
export function grPotential(config, state) {
  const l = num(state, config, "l", 4), r = lin(2, 40, 1200), D = l * l - 12, msg = D < 0 ? "no orbit possible, everything falls in" : D < 1e-9 ? "one circle, at r = 6" : `stable circle at r = ${((l * l + l * Math.sqrt(D)) / 2).toFixed(1)}, top of the hill at ${((l * l - l * Math.sqrt(D)) / 2).toFixed(1)}`;
  return [within(`Einstein: ${msg}`, r, r.map((q) => grV(q, l)), -0.08, 0.06), within("Newton", r, r.map((q) => -1 / q + (l * l) / (2 * q * q)), -0.08, 0.06)];
}
/** Path of light aimed b (in GM/c²) from the centre of a non-spinning hole. */
export function lightPath(b, far = 20) {
  let y = [0, 1 / b], a = 0; const xs = [], ys = [], f = ([u, w]) => [w, 3 * u * u - u], h = 0.004;
  for (let i = 0; i < 20000; i++) {
    y = rk4(f, y, h); a += h; const u = y[0]; if (u <= 0) { const t = y[1] ? u / y[1] : 0; return { xs, ys, bend: a - t - Math.PI, caught: false }; }
    if (u > 1 / far) { xs.push(-Math.cos(a) / u); ys.push(Math.sin(a) / u); } if (u >= 0.5) return { xs, ys, bend: NaN, caught: true };
  }
  return { xs, ys, bend: a, caught: false };
}
export function lightBending(config, state) {
  const b = num(state, config, "b", 6), p = lightPath(b), c = lin(0, 2 * Math.PI, 90), ring = (l, r) => path(l, c.map((q) => r * Math.cos(q)), c.map((q) => r * Math.sin(q)));
  return sameScale([path(p.caught ? "caught" : `turned by ${((p.bend * 180) / Math.PI).toFixed(0)}° (far-away formula: ${((4 / b) * (180 / Math.PI)).toFixed(0)}°)`, p.xs, p.ys), ring("horizon", 2), ring("where light can circle", 3), path("aim, with no gravity", [-20, 20], [b, b])]);
}
const TSUN = 4.925491e-6, LY = 9.4607e15;
export const chirpMass = (a, b) => (a * b) ** 0.6 / (a + b) ** 0.2;
/** Strain of an inspiral in the simplest approximation, up to the last stable circle. */
export function chirp(m1, m2, mly, span = 0.5, n = 6000) {
  const tc = chirpMass(m1, m2) * TSUN, fEnd = 1 / (6 ** 1.5 * Math.PI * (m1 + m2) * TSUN), tEnd = (5 / 256) * tc ** (-5 / 3) * (Math.PI * fEnd) ** (-8 / 3), D = mly * 1e6 * LY;
  const freq = (t) => ((5 / (256 * t)) ** 0.375 * tc ** -0.625) / Math.PI, T = lin(span, tEnd, n), amp = (f) => ((4 * C) / D) * tc ** (5 / 3) * (Math.PI * f) ** (2 / 3);
  return { t: T.map((x) => -x), h: T.map((x) => amp(freq(x)) * Math.cos(-2 * (x / (5 * tc)) ** 0.625)), fEnd, peak: amp(fEnd) };
}
export function gwChirp(config, state) {
  const a = num(state, config, "m1", 36), b = num(state, config, "m2", 29), g = chirp(a, b, num(state, config, "d", 1300));
  return [series(`chirp mass ${chirpMass(a, b).toFixed(1)} Suns, ends near ${g.fEnd.toFixed(0)} Hz`, g.t, g.h.map((v) => v * 1e21), 3000)];
}

// --- Particle physics -------------------------------------------------------

const MZ = 91.1876;
export function inverseCouplings(logE, susyAt) {
  const a = [59.0, 29.6, 8.47], sm = [41 / 10, -19 / 6, -7], su = [33 / 5, 1, -3], L = logE * Math.LN10, z = Math.log(MZ), s = susyAt * Math.LN10;
  return a.map((v, i) => v - (sm[i] * (Math.min(L, Math.max(s, z)) - z) + su[i] * Math.max(0, L - Math.max(s, z))) / (2 * Math.PI));
}
export function runningCouplings(config, state) {
  const susy = str(state, config, "model", "Standard Model").startsWith("with"), at = susy ? num(state, config, "start", 3) : 99, x = lin(2, 18, 160), Y = x.map((e) => inverseCouplings(e, at));
  return ["U(1)", "weak, SU(2)", "strong, SU(3)"].map((l, i) => path(l, x, Y.map((v) => v[i])));
}
export function zPeak(E, n) { const G3 = 2.4952, w = G3 + (n - 3) * 0.1672, s = E * E, m = MZ * MZ; return (s * G3 * G3) / ((s - m) ** 2 + m * w * w); }
export function zResonance(config, state) {
  const n = int(state, config, "n", 3), E = lin(87, 96, 300), out = [path(`${n} kinds: width ${(2.4952 + (n - 3) * 0.1672).toFixed(2)} GeV, peak ${zPeak(MZ, n).toFixed(2)}`, E, E.map((e) => zPeak(e, n)))];
  if (n !== 3) out.push(path("3 kinds, as measured", E, E.map((e) => zPeak(e, 3)))); return out;
}
const PMNS = (() => {
  const s = [0.307, 0.022, 0.56].map(Math.sqrt), c = s.map((v) => Math.sqrt(1 - v * v)), [s12, s13, s23] = s, [c12, c13, c23] = c, d = 1.08 * Math.PI, e = [Math.cos(d), Math.sin(d)], z = (re, k) => [re + k * e[0], k * e[1]];
  return [[[c12 * c13, 0], [s12 * c13, 0], [s13 * e[0], -s13 * e[1]]], [z(-s12 * c23, -c12 * s23 * s13), z(c12 * c23, -s12 * s23 * s13), [s23 * c13, 0]], [z(s12 * s23, -c12 * c23 * s13), z(-c12 * s23, -s12 * c23 * s13), [c23 * c13, 0]]];
})();
/** Chance that a neutrino sent out as type a is found as type b (0 e, 1 μ, 2 τ), in empty space. */
export function oscillate(a, b, L, E) {
  const m2 = [0, 7.5e-5, 2.5e-3]; let re = 0, im = 0;
  for (let i = 0; i < 3; i++) { const [p, q] = PMNS[a][i], [r, s] = PMNS[b][i], x = p * r + q * s, y = p * s - q * r, f = (-2 * 1.26693 * m2[i] * L) / E; re += x * Math.cos(f) - y * Math.sin(f); im += x * Math.sin(f) + y * Math.cos(f); }
  return re * re + im * im;
}
export function neutrinoOscillation(config, state) {
  const E = num(state, config, "e", 0.6), a = str(state, config, "start", "muon type").startsWith("e") ? 0 : 1, far = num(state, config, "far", 1500), L = lin(0, far, 1400);
  return ["electron type", "muon type", "tau type"].map((l, b) => series(`seen as ${l}`, L, L.map((x) => 100 * oscillate(a, b, x, E)), 2800));
}
export function higgsPotential(config, state) {
  const lam = num(state, config, "lam", 0.13), mu2 = num(state, config, "mu", -1) * 0.129 * 246.2 ** 2, x = lin(-300, 300, 301), V = (f) => (mu2 * f * f + lam * f ** 4) / 1e8, m = mu2 < 0 ? Math.sqrt(-mu2 / (2 * lam)) : 0;
  return [path(m ? `lowest at ±${m.toFixed(0)} GeV, so v = ${(m * Math.SQRT2).toFixed(0)} GeV` : "lowest at zero: no masses", x, x.map(V)), path("resting places", m ? [-m, m] : [0], m ? [V(m), V(m)] : [0], { dots: true })];
}
const MASS = { muon: 0.105658, pion: 0.13957, kaon: 0.493677, proton: 0.938272 };
/** Bethe's formula in silicon, simplified as on the page, MeV cm²/g. */
export function bethe(p, m) { const bg = p / m, b2 = (bg * bg) / (1 + bg * bg); return ((0.307075 * 0.49848) / b2) * (Math.log((2 * 510998.95 * bg * bg) / 173) - b2); }
export function energyLoss(config, state) {
  const two = !str(state, config, "what", "muon, pion").includes("pion"), x = lin(-1.1, 1.3, 400);
  return (two ? ["muon", "proton"] : ["muon", "pion", "kaon", "proton"]).map((k) => within(k, x, x.map((e) => bethe(10 ** e, MASS[k])), 0, 10));
}

// --- Nuclear physics --------------------------------------------------------

/** Measured binding energy per nucleon, MeV: [A, value]. */
export const MEASURED = [[2, 1.112], [3, 2.827], [4, 7.074], [6, 5.332], [7, 5.606], [9, 6.463], [11, 6.928], [12, 7.68], [14, 7.476], [16, 7.976], [19, 7.779], [20, 8.032], [24, 8.261], [28, 8.448], [32, 8.493], [40, 8.551], [56, 8.79], [62, 8.795], [84, 8.717], [90, 8.71], [120, 8.505], [132, 8.428], [138, 8.393], [152, 8.244], [174, 8.084], [184, 8.005], [197, 7.916], [208, 7.867], [235, 7.591], [238, 7.57]];
/** Liquid drop, without pairing: best Z for A, and energy per nucleon there. */
export function drop(A, as = 17.8, ac = 0.711) { const c = ac / A ** (1 / 3), Z = (4 * 23.7 + c) / (2 * (c + (4 * 23.7) / A)); return { Z, b: (15.75 * A - as * A ** (2 / 3) - c * Z * (Z - 1) - (23.7 * (A - 2 * Z) ** 2) / A) / A }; }
export function bindingCurve(config, state) {
  const s = num(state, config, "surf", 17.8), c = num(state, config, "coul", 0.711), a = int(state, config, "a", 56), A = range(237, (i) => i + 4), d = drop(a, s, c);
  return [within(`liquid drop: A = ${a} has ${d.b.toFixed(2)} MeV each, best with Z = ${Math.round(d.Z)}`, A, A.map((x) => drop(x, s, c).b), 0, 10), path("measured", MEASURED.map((m) => m[0]), MEASURED.map((m) => m[1]), { dots: true }), path("marked", [a, a], [0, clampTo(d.b, 0, 10)])];
}
export function chainActivity(ta, tb, t) { const a = Math.LN2 / ta, b = Math.LN2 / tb, p = Math.exp(-a * t); return [p, Math.abs(a - b) < 1e-9 ? b * t * p : (b / (b - a)) * (p - Math.exp(-b * t))]; }
export function decayChain(config, state) {
  const ta = num(state, config, "ta", 66), tb = num(state, config, "tb", 6), t = lin(0, num(state, config, "tmax", 150), 400), Y = t.map((x) => chainActivity(ta, tb, x)), a = Math.LN2 / ta, b = Math.LN2 / tb, peak = Math.abs(a - b) < 1e-9 ? 1 / a : Math.log(b / a) / (b - a);
  return [path("parent", t, Y.map((y) => y[0])), path(`daughter, greatest at ${peak.toFixed(1)}`, t, Y.map((y) => y[1]))];
}
/** Point kinetics with one group of delayed neutrons; rho in units of β. */
export function kinetics(rho, feedback, tEnd = 100, n = 5000) {
  const B = 0.0065, L = 2e-5, l = 0.08, h = tEnd / n; let p = 1, c = B / (L * l); const out = [1];
  for (let i = 0; i < n; i++) { const r = B * (rho - (feedback ? 0.5 * (p - 1) : 0)), k = 1 + h * l, q = (p + (h * l * c) / k) / (1 - (h * (r - B)) / L - (h * l * h * B) / (L * k)); c = (c + (h * B * q) / L) / k; p = q; out.push(p); }
  return out;
}
export function reactorStep(config, state) {
  const r = num(state, config, "rho", 10) / 100, fb = str(state, config, "fb", "none") !== "none", y = kinetics(r, fb), t = lin(0, 100, y.length);
  return [series(`jumps to about ${(1 / (1 - r)).toFixed(2)}, is ${y.at(-1).toPrecision(3)} after 100 s`, t, y, 1200)];
}
/** Xenon-135 after a change of power, relative to its steady level before. */
export function xenonAfter(phi13, level, hours, n = 600) {
  const f = phi13 * 1e13 * 3600, s = 2.6e-18, lI = Math.LN2 / 6.57, lX = Math.LN2 / 9.14, gI = 0.0639, gX = 0.0024, I0 = gI / lI, X0 = (gI + gX) / (lX + s * f), k = level / 100; let y = [I0, X0]; const out = [1];
  const g = ([I, X]) => [gI * k - lI * I, gX * k + lI * I - lX * X - s * f * k * X]; for (let i = 0; i < n; i++) { y = rk4(g, y, hours / n); out.push(y[1] / X0); } return out;
}
export function xenon(config, state) {
  const y = xenonAfter(num(state, config, "flux", 3), num(state, config, "level", 0), 72), t = lin(0, 72, y.length), top = Math.max(...y), i = y.indexOf(top);
  return [path(i ? `highest ${top.toFixed(2)} after ${t[i].toFixed(1)} hours` : "falls from the start", t, y), path("level before", [0, 72], [1, 1])];
}
const BH = {
  DT: [34.3827, 1124656, [1.17302e-9, 1.51361e-2, 7.51886e-2, 4.60643e-3, 1.35e-2, -1.0675e-4, 1.366e-5]],
  DHe3: [68.7508, 1124572, [5.51036e-10, 6.41918e-3, -2.02896e-3, -1.9108e-5, 1.35776e-4, 0, 0]],
  DDp: [31.397, 937814, [5.65718e-12, 3.41267e-3, 1.99167e-3, 0, 1.0506e-5, 0, 0]],
  DDn: [31.397, 937814, [5.4336e-12, 5.85778e-3, 7.68222e-3, 0, -2.964e-6, 0, 0]],
};
/** Bosch and Hale (1992) reactivity in m³/s at T keV. */
export function fusionRate(kind, T) {
  if (kind === "DD") return fusionRate("DDp", T) + fusionRate("DDn", T);
  const [bg, m, c] = BH[kind], th = T / (1 - (T * (c[1] + T * (c[3] + T * c[5]))) / (1 + T * (c[2] + T * (c[4] + T * c[6])))), xi = ((bg * bg) / (4 * th)) ** (1 / 3);
  return c[0] * th * Math.sqrt(xi / (m * T ** 3)) * Math.exp(-3 * xi) * 1e-6;
}
export function fusionRates(config, state) {
  const t = num(state, config, "t", 15), x = lin(0, 2, 200), e = (v) => { const p = Math.floor(Math.log10(v)); return `${(v / 10 ** p).toFixed(1)}e${p}`; };
  return [["DT", "D + T"], ["DD", "D + D"], ["DHe3", "D + ³He"]].map(([k, l]) => within(`${l}: ${e(fusionRate(k, t))} at ${t} keV`, x, x.map((q) => Math.log10(fusionRate(k, 10 ** q))), -27, -20)).concat(path("marked", [Math.log10(t), Math.log10(t)], [-27, -20]));
}
export const wayWigner = (t, T) => 0.0622 * (t ** -0.2 - (t + T) ** -0.2);
export function decayHeat(config, state) {
  const P = num(state, config, "p", 3000), T = num(state, config, "run", 500) * 86400, x = lin(0, 7.5, 200), y = (s) => P * wayWigner(s, T);
  return [path(`after 1 hour ${y(3600).toFixed(0)} MW, 1 day ${y(86400).toFixed(0)}, 30 days ${y(2592000).toFixed(1)}`, x, x.map((e) => y(10 ** e)))];
}
