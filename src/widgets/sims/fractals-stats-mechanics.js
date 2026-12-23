// src/widgets/sims/fractals-stats-mechanics.js
//
// Simulators for fractals, statistics and classical mechanics.
// Pure functions (config, state) -> PlotSeries[], deterministic for a seed.
// `dots` draws separate points and `segments` separate lines, both by lifting
// the pen (`move: true`) between marks.

import { num, str, rng, gauss, series } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
const path = (label, xs, ys, { dots = false, segments = false } = {}) => {
  const P = xs.map((x, i) => ({ x, y: ys[i] }));
  if (dots) return { label, dots: true, points: P.flatMap((p) => [{ ...p, move: true }, p]) };
  return { label, points: segments ? P.map((p, i) => (i % 2 ? p : { ...p, move: true })) : P };
};
/** Pen lifts at the corners of a box round the points, so both axes get the same scale. */
const PLOT_SHAPE = 1.86; // width over height of the plotting area
export function sameScale(list) {
  const P = list.flatMap((s) => s.points), X = P.map((p) => p.x), Y = P.map((p) => p.y), [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)];
  const h = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / PLOT_SHAPE) || 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, corner = (a) => ({ x: cx + a * h * PLOT_SHAPE, y: cy + a * h, move: true });
  const [first, ...rest] = list, pts = first.points.map((p, i) => (i ? p : { ...p, move: true }));
  return [{ ...first, points: [corner(-1), corner(1), ...pts] }, ...rest];
}
const int = (s, c, k, d) => Math.round(num(s, c, k, d));

// --- Fractals ---------------------------------------------------------------

const L_SYSTEMS = {
  Koch: { start: "F", rules: { F: "F+F--F+F" }, angle: 60, dim: Math.log(4) / Math.log(3), max: 6 },
  Sierpinski: { start: "A", rules: { A: "B-A-B", B: "A+B+A" }, angle: 60, dim: Math.log(3) / Math.log(2), max: 8, draw: "AB" },
  dragon: { start: "FX", rules: { X: "X+YF+", Y: "-FX-Y" }, angle: 90, dim: 2, max: 12, extra: 4 },
  Hilbert: { start: "A", rules: { A: "+BF-AFA-FB+", B: "-AF+BFB+FA-" }, angle: 90, dim: 2, max: 6 },
};
/** Points of an L-system curve, scaled so that its larger side is 1. */
export function lCurve(name, depth) {
  const L = L_SYSTEMS[name] ?? L_SYSTEMS.Koch; let s = L.start;
  const n = Math.min(L.max, depth + (depth ? L.extra ?? 0 : 0));
  for (let k = 0; k < n; k++) s = s.replace(/[A-Z]/g, (c) => L.rules[c] ?? c);
  const draw = L.draw ?? "F"; let x = 0, y = 0, a = name === "Sierpinski" && n % 2 ? 60 : 0; const P = [[0, 0]];
  for (const c of s) {
    if (draw.includes(c)) { x += Math.cos((a * Math.PI) / 180); y += Math.sin((a * Math.PI) / 180); P.push([x, y]); }
    else if (c === "+") a += L.angle; else if (c === "-") a -= L.angle;
  }
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1;
  return P.map(([u, v]) => [(u - x0) / w, (v - y0) / w]);
}
export function fractalCurve(config, state) {
  const name = str(state, config, "rule", "Koch"), P = lCurve(name, int(state, config, "depth", 4));
  return sameScale([path(`${name}: ${P.length - 1} segments`, P.map((p) => p[0]), P.map((p) => p[1]))]);
}

/** Boxes of side 2^-k touched by a shape sampled finely. */
export function boxCounts(name, kMax = 8) {
  let P;
  if (name === "circle") P = range(20000, (i) => [0.5 + 0.4999 * Math.cos((2 * Math.PI * i) / 20000), 0.5 + 0.4999 * Math.sin((2 * Math.PI * i) / 20000)]);
  else if (name === "filled square") return range(kMax, (i) => 4 ** (i + 1));
  else {
    const C = lCurve(name, 99); P = [];
    for (let i = 1; i < C.length; i++) { const [a, b] = C[i - 1], [c, d] = C[i], m = Math.max(2, Math.ceil(Math.hypot(c - a, d - b) * 2 ** kMax * 2)); for (let j = 0; j < m; j++) P.push([a + ((c - a) * (j + 0.5)) / m, b + ((d - b) * (j + 0.5)) / m]); }
  }
  return range(kMax, (i) => { const n = 2 ** (i + 1); return new Set(P.map(([x, y]) => Math.min(n - 1, Math.floor(x * n * 0.99999)) * 65536 + Math.min(n - 1, Math.floor(y * n * 0.99999)))).size; });
}
const boxCache = new Map();
const EXACT_DIM = { Koch: "1.262", Sierpinski: "1.585", dragon: "2", circle: "1", "filled square": "2" };
export function slope(xs, ys) { const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length; let u = 0, v = 0; xs.forEach((x, i) => { u += (x - mx) * (ys[i] - my); v += (x - mx) ** 2; }); return [u / v, my - (u / v) * mx]; }
export function boxCount(config, state) {
  const name = str(state, config, "rule", "Koch"); if (!boxCache.has(name)) boxCache.set(name, boxCounts(name));
  const N = boxCache.get(name), a = int(state, config, "from", 2), b = int(state, config, "to", 7), ks = range(8, (i) => i + 1), ys = N.map(Math.log2), use = ks.filter((k) => k >= a && k <= b), [m, c] = slope(use, use.map((k) => ys[k - 1]));
  return [path("boxes counted", ks, ys, { dots: true }), path(`slope ${m.toFixed(2)} (exact dimension ${EXACT_DIM[name] ?? "1.262"})`, [a, b], [m * a + c, m * b + c])];
}

/** Orbit of 0 under z² + c, stopped on escape, and its period if it settles. */
export function orbit(re, im, n) {
  let x = 0, y = 0; const xs = [0], ys = [0];
  for (let k = 0; k < n; k++) { [x, y] = [x * x - y * y + re, 2 * x * y + im]; if (Math.hypot(x, y) > 2) { xs.push(x); ys.push(y); return { xs, ys, escaped: k + 1 }; } xs.push(x); ys.push(y); }
  return { xs, ys, escaped: 0 };
}
export function period(re, im, max = 32) {
  let x = 0, y = 0; for (let k = 0; k < 20000; k++) { [x, y] = [x * x - y * y + re, 2 * x * y + im]; if (x * x + y * y > 4) return 0; }
  const u = x, v = y; for (let p = 1; p <= max; p++) { [x, y] = [x * x - y * y + re, 2 * x * y + im]; if (Math.hypot(x - u, y - v) < 1e-7) return p; } return -1;
}
export function quadraticOrbit(config, state) {
  const re = num(state, config, "re", -0.12), im = num(state, config, "im", 0.74), o = orbit(re, im, int(state, config, "n", 60)), p = period(re, im);
  const what = p === 0 ? "escapes: c is outside the set" : p > 0 ? `settles on ${p === 1 ? "one point" : `a cycle of ${p}`}` : "stays bounded, no short cycle found";
  const clip = (v) => Math.max(-2, Math.min(2, v));
  return sameScale([path(what, o.xs.map(clip), o.ys.map(clip)), path("points visited", o.xs.map(clip), o.ys.map(clip), { dots: true })]);
}

/** Midpoint displacement: heights at 2^depth + 1 points. */
export function ridge(H, depth, seed) {
  let h = [0, 0], s = 0.5; const r = rng(seed + 77);
  for (let k = 0; k < depth; k++) { const out = []; for (let i = 0; i < h.length - 1; i++) out.push(h[i], (h[i] + h[i + 1]) / 2 + s * gauss(r)); out.push(h.at(-1)); h = out; s *= 2 ** -H; }
  return h;
}
export function midpointRidge(config, state) {
  const H = num(state, config, "h", 0.8), h = ridge(H, int(state, config, "depth", 9), int(state, config, "seed", 4));
  return [path(`dimension 2 − H = ${(2 - H).toFixed(2)}`, lin(0, 1, h.length), h)];
}

// --- Statistics -------------------------------------------------------------

export function normCdf(z) { // series for small |z|, continued fraction for the tail
  const a = Math.abs(z); if (a > 38) return z > 0 ? 1 : 0;
  const phi = Math.exp((-a * a) / 2) / Math.sqrt(2 * Math.PI); let up;
  if (a < 3) { let t = a, s = a; for (let k = 1; k < 100; k++) { t *= (a * a) / (2 * k + 1); s += t; } up = 0.5 - phi * s; }
  else { let f = 0; for (let k = 60; k > 0; k--) f = k / (a + f); up = phi / (a + f); }
  return z > 0 ? 1 - up : up;
}
export function bisect(f, lo, hi, n = 80) { for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; }
export const normQ = (p) => bisect((z) => normCdf(z) - p, -10, 10);
/** Two-sided t probability P(|T| < t), by Simpson's rule on θ with t = √ν tan θ. */
export function tInside(t, nu) {
  const g = (th) => Math.cos(th) ** (nu - 1), S = (b, n = 400) => { let s = g(0) + g(b); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * g((b * i) / n); return (s * b) / (3 * n); };
  return S(Math.atan(t / Math.sqrt(nu))) / S(Math.PI / 2);
}
export const tStar = (level, nu) => bisect((t) => tInside(t, nu) - level, 0, 1000);
export function intervals(n, level, seed, count = 40) {
  const r = rng(seed + 31), t = tStar(level, n - 1);
  return range(count, () => { const v = range(n, () => gauss(r)), m = v.reduce((a, b) => a + b) / n, s = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)), w = (t * s) / Math.sqrt(n); return [m - w, m + w]; });
}
export function ciCoverage(config, state) {
  const I = intervals(int(state, config, "n", 10), num(state, config, "level", 95) / 100, int(state, config, "seed", 1));
  const seg = (keep) => ({ xs: I.flatMap((v, i) => (keep(v) ? v : [])), ys: I.flatMap((v, i) => (keep(v) ? [i + 1, i + 1] : [])) }), hit = seg(([a, b]) => a <= 0 && b >= 0), miss = seg(([a, b]) => a > 0 || b < 0);
  return [path(`contain the truth: ${hit.xs.length / 2}`, hit.xs, hit.ys, { segments: true }), path(`miss it: ${miss.xs.length / 2}`, miss.xs, miss.ys, { segments: true }), path("the truth", [0, 0], [0, 41])];
}
export function falseAlarms(config, state) {
  const a = num(state, config, "alpha", 5) / 100, bon = str(state, config, "correct", "none") === "Bonferroni", ms = range(100, (i) => i + 1), P = (m) => 1 - (1 - (bon ? a / m : a)) ** m;
  return [series(`20 tests: ${(100 * P(20)).toFixed(0)}%, 100 tests: ${(100 * P(100)).toFixed(0)}%`, ms, ms.map(P))];
}
/** Pairs of standard normals with correlation r. */
export function pairs(r, seed, n = 400) { const g = rng(seed + 901); return range(n, () => { const a = gauss(g), b = gauss(g); return [a, r * a + Math.sqrt(1 - r * r) * b]; }); }
export function regressionToMean(config, state) {
  const r = num(state, config, "r", 0.6), cut = num(state, config, "cut", 1.5), P = pairs(r, int(state, config, "seed", 1)), top = P.filter((p) => p[0] > cut), rest = P.filter((p) => p[0] <= cut), mean = (k) => (top.length ? top.reduce((a, b) => a + b[k], 0) / top.length : NaN);
  return [path("everyone else", rest.map((p) => p[0]), rest.map((p) => p[1]), { dots: true }), path(top.length ? `top group: first ${mean(0).toFixed(2)}, second ${mean(1).toFixed(2)}` : "nobody above the cut", top.map((p) => p[0]), top.map((p) => p[1]), { dots: true }), path("equal scores", [-3.5, 3.5], [-3.5, 3.5]), path(`best prediction, slope ${r.toFixed(2)}`, [-3.5, 3.5], [-3.5 * r, 3.5 * r])];
}
export function power(d, n, alpha) { const z = normQ(1 - alpha / 2), s = d * Math.sqrt(n / 2); return 1 - normCdf(z - s) + normCdf(-z - s); }
export function powerCurve(config, state) {
  const d = num(state, config, "d", 0.5), a = num(state, config, "alpha", 5) / 100, goal = num(state, config, "target", 80) / 100, need = Math.ceil(2 * ((normQ(1 - a / 2) + normQ(goal)) / d) ** 2 - 1e-9), top = Math.max(20, Math.ceil(need * 2)), ns = [...new Set(lin(2, top, 150).map(Math.round))];
  return [series(`${(goal * 100).toFixed(0)}% power needs ${need} in each group`, ns, ns.map((n) => power(d, n, a))), path("target", [2, top], [goal, goal])];
}
export function correl(P) { const n = P.length, mx = P.reduce((a, p) => a + p[0], 0) / n, my = P.reduce((a, p) => a + p[1], 0) / n; let xy = 0, xx = 0, yy = 0; for (const [x, y] of P) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; } return xy / Math.sqrt(xx * yy); }
export function colliderStars(config, state) {
  const cut = num(state, config, "cut", 1), P = pairs(0, int(state, config, "seed", 1), 500), In = P.filter(([x, y]) => x + y > cut), Out = P.filter(([x, y]) => x + y <= cut), show = (Q) => (Q.length > 2 ? correl(Q).toFixed(2) : "–");
  return [path(`not selected (everyone together: r = ${show(P)})`, Out.map((p) => p[0]), Out.map((p) => p[1]), { dots: true }), path(`selected: r = ${show(In)}`, In.map((p) => p[0]), In.map((p) => p[1]), { dots: true })];
}
/** Beta density on a grid, normalised numerically. */
export function betaPdf(a, b, xs) { const l = xs.map((x) => (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x)), m = Math.max(...l), y = l.map((v) => Math.exp(v - m)), h = xs[1] - xs[0], S = y.reduce((s, v) => s + v, 0) * h; return y.map((v) => v / S); }
export function betaUpdate(config, state) {
  const a = num(state, config, "a", 2), b = num(state, config, "b", 2), n = int(state, config, "n", 10), k = Math.round((n * num(state, config, "k", 70)) / 100), xs = range(400, (i) => (i + 0.5) / 400), A = a + k, B = b + n - k;
  return [series(`prior: mean ${(a / (a + b)).toFixed(2)}`, xs, betaPdf(a, b, xs)), series(`after ${k} of ${n}: mean ${(A / (A + B)).toFixed(2)}`, xs, betaPdf(A, B, xs))];
}

// --- Mechanics --------------------------------------------------------------

export function rk4(f, y, h) { const add = (u, v, s) => u.map((q, i) => q + s * v[i]), a = f(y), b = f(add(y, a, h / 2)), c = f(add(y, b, h / 2)), d = f(add(y, c, h)); return y.map((q, i) => q + (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i])); }
const G = 9.8;
/** Flight with drag ∝ v²; returns points and the range. */
export function flight(v, deg, vt) {
  const f = ([, , u, w]) => { const s = Math.hypot(u, w), k = Number.isFinite(vt) ? (G * s) / (vt * vt) : 0; return [u, w, -k * u, -G - k * w]; }, a = (deg * Math.PI) / 180, h = (2 * v * Math.sin(a)) / G / 400;
  let y = [0, 0, v * Math.cos(a), v * Math.sin(a)]; const P = [[0, 0]];
  for (let i = 0; i < 2000; i++) { const z = rk4(f, y, h); if (z[1] < 0) { const t = y[1] / (y[1] - z[1]); P.push([y[0] + t * (z[0] - y[0]), 0]); break; } y = z; P.push([y[0], y[1]]); }
  return { P, range: P.at(-1)[0] };
}
export function projectileDrag(config, state) {
  const v = num(state, config, "speed", 40), a = num(state, config, "angle", 45), vt = num(state, config, "vt", 40), A = flight(v, a, vt), B = flight(v, a, Infinity), g = (F, l) => series(`${l}: ${F.range.toFixed(0)} m`, F.P.map((p) => p[0]), F.P.map((p) => p[1]));
  return [g(A, "with air"), g(B, "without air")];
}
/** Exact pendulum period over 2π√(ℓ/g), by the arithmetic-geometric mean. */
export function pendulumPeriod(deg) { let a = 1, b = Math.cos((deg * Math.PI) / 360); for (let i = 0; i < 40; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)]; return 1 / a; }
export function pendulumPhase(config, state) {
  const amp = num(state, config, "amp", 90), over = num(state, config, "over", 20) / 100, deg = 180 / Math.PI, loop = (E, lo, hi) => { const t = range(241, (i) => { const u = (i / 240) * 2 * Math.PI; return (lo + hi) / 2 + ((hi - lo) / 2) * Math.cos(u); }), v = t.map((th, i) => (i <= 120 ? -1 : 1) * Math.sqrt(Math.max(0, 2 * (E + Math.cos(th))))); return [t.map((x) => x * deg), v]; };
  const A = amp / deg, s = loop(-Math.cos(A), -A, A), x = loop(1, -Math.PI, Math.PI), th = lin(-Math.PI, Math.PI, 161), E = 1 + 2 * over;
  return [path(`swinging to ${amp}°: period ${pendulumPeriod(amp).toFixed(3)} T₀`, ...s), path("separatrix", ...x), path("spinning round", th.map((q) => q * deg), th.map((q) => Math.sqrt(2 * (E + Math.cos(q)))))];
}
export function coupledPendulums(config, state) {
  const k = num(state, config, "k", 0.1), how = str(state, config, "start", "one displaced"), w1 = 1, w2 = Math.sqrt(1 + 2 * k), [a, b] = how === "both together" ? [1, 0] : how === "opposite" ? [0, 1] : [0.5, 0.5], t = lin(0, 25, 1200), T = 2 * Math.PI, c = (w, u) => Math.cos(w * u * T);
  return [series("first pendulum", t, t.map((u) => a * c(w1, u) + b * c(w2, u))), series("second pendulum", t, t.map((u) => a * c(w1, u) - b * c(w2, u)))];
}
export function effectivePotential(config, state) {
  const L = num(state, config, "l", 1), E = num(state, config, "e", -0.3), r = lin(0.05, 8, 900), U = (q) => -1 / q + (L * L) / (2 * q * q), clip = (v) => Math.max(-1, Math.min(1, v)); let msg;
  if (L === 0) msg = E < 0 ? `falls in from at most r = ${(-1 / E).toFixed(2)}` : "falls in or escapes";
  else { const D = 1 + 2 * E * L * L; msg = D < -1e-12 ? "energy below the minimum: no motion" : E < 0 ? `between r = ${((-1 + Math.sqrt(Math.max(0, D))) / (2 * E)).toFixed(2)} and ${((-1 - Math.sqrt(Math.max(0, D))) / (2 * E)).toFixed(2)}` : `escapes, nearest r = ${E > 0 ? ((-1 + Math.sqrt(D)) / (2 * E)).toFixed(2) : ((L * L) / 2).toFixed(2)}`; }
  return [series("effective potential", r, r.map((q) => clip(U(q)))), series("gravity alone", r, r.map((q) => clip(-1 / q))), path(`energy: ${msg}`, [0.05, 8], [E, E])];
}
/** Orbit under a = −r̂/rⁿ from r = 1 with a sideways speed. */
export function forceOrbit(n, v, turns) {
  const f = ([x, y, u, w]) => { const r = Math.hypot(x, y), k = r ** (-n - 1); return [u, w, -k * x, -k * y]; }; let y = [1, 0, 0, v], t = 0; const xs = [1], ys = [0], end = turns * 2 * Math.PI;
  for (let i = 0; i < 40000 && t < end; i++) { const r = Math.hypot(y[0], y[1]), h = Math.min(0.02, 0.01 * r ** ((n + 1) / 2)); y = rk4(f, y, h); t += h; if (Math.hypot(y[0], y[1]) > 2.5 || Math.hypot(y[0], y[1]) < 0.02) break; if (i % 4 === 0) { xs.push(y[0]); ys.push(y[1]); } }
  return { xs, ys, last: y };
}
export function keplerOrbit(config, state) {
  const n = num(state, config, "n", 2), o = forceOrbit(n, num(state, config, "v", 0.8), num(state, config, "turns", 6)), c = lin(0, 2 * Math.PI, 100);
  return sameScale([path(`orbit, force ∝ 1/r^${n.toFixed(2)}`, o.xs, o.ys), path("circular orbit", c.map(Math.cos), c.map(Math.sin)), path("centre", [0], [0], { dots: true })]);
}
export function tumble(axis, wobble, mid, tEnd = 60) {
  const I = [1, mid, 3], f = (w) => [((I[1] - I[2]) * w[1] * w[2]) / I[0], ((I[2] - I[0]) * w[2] * w[0]) / I[1], ((I[0] - I[1]) * w[0] * w[1]) / I[2]]; let w = [wobble, wobble, wobble]; w[axis] = 1; const out = [w], n = 3000;
  for (let i = 0; i < n; i++) { w = rk4(f, w, tEnd / n); out.push(w); } return out;
}
export function tumblingBook(config, state) {
  const ax = { smallest: 0, middle: 1, largest: 2 }[str(state, config, "axis", "middle")] ?? 1, W = tumble(ax, num(state, config, "wobble", 0.02), num(state, config, "ratio", 2)), t = lin(0, 60, W.length);
  return ["about the axis of smallest moment", "about the middle axis", "about the axis of largest moment"].map((l, i) => series(l, t, W.map((w) => w[i]), 700));
}
