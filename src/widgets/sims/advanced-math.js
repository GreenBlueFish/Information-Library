// src/widgets/sims/advanced-math.js
//
// Simulators for vector calculus, differential equations, real analysis and
// abstract algebra. Pure functions (config, state) -> PlotSeries[].

import { num, str, series } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));

// --- Vector calculus -------------------------------------------------------

/** Slope of a surface in every compass direction, from its two partials. */
export function directionalSlope(config, state) {
  const fx = num(state, config, "fx", 1.5), fy = num(state, config, "fy", 1), xs = lin(0, 360, 181), rad = Math.PI / 180;
  const size = Math.hypot(fx, fy), dir = ((Math.atan2(fy, fx) / rad) + 360) % 360;
  return [
    series("slope", xs, xs.map((d) => fx * Math.cos(d * rad) + fy * Math.sin(d * rad))),
    series(`steepest: ${size.toFixed(2)} at ${dir.toFixed(0)}° (the gradient)`, [dir, dir], [0, size]),
    series("level", [0, 360], [0, 0]),
  ];
}

/** The line x + 2y = level against the circle x² + y² = r², and the level that just touches. */
export function lagrangeContour(config, state) {
  const level = num(state, config, "level", 2), r = num(state, config, "r", 2), best = r * Math.sqrt(5);
  const a = lin(0, 2 * Math.PI, 121), xs = lin(-3, 3, 61);
  const line = (c) => { const p = xs.filter((x) => Math.abs((c - x) / 2) <= 3); return [p, p.map((x) => (c - x) / 2)]; };
  return [
    series("allowed points", a.map((t) => r * Math.cos(t)), a.map((t) => r * Math.sin(t))),
    series(`level ${level.toFixed(2)}${Math.abs(level) > best ? ": out of reach" : ""}`, ...line(level)),
    series(`highest level that touches: ${best.toFixed(2)}`, ...line(best)),
  ];
}

const MAPS = {
  polar: { u: [0, 1.5], v: [0, Math.PI], f: (u, v) => [u * Math.cos(v), u * Math.sin(v)] },
  shear: { u: [0, 1.5], v: [0, 1.5], f: (u, v, k) => [u + k * v, v] },
  squeeze: { u: [0, 1.5], v: [0, 1.5], f: (u, v, k) => [u * (1 + k), v / (1 + k)] },
  "complex square": { u: [0, 1.4], v: [0, 1.4], f: (u, v) => [u * u - v * v, 2 * u * v] },
};
/** One unbroken path that covers every line of an n-by-n grid, walking only along grid lines. */
function gridPath(U, V, n, f) {
  const x = [], y = [], S = 24, put = (u, v) => { const [a, b] = f(U[0] + (U[1] - U[0]) * u, V[0] + (V[1] - V[0]) * v); x.push(a); y.push(b); };
  for (let i = 0; i <= n; i++) for (let s = 0; s <= S; s++) put(i / n, (i % 2 ? S - s : s) / S);
  const top = n % 2 ? 0 : 1;
  for (let j = 0; j <= n; j++) { const v = top ? 1 - j / n : j / n; for (let s = 0; s <= S; s++) put((j % 2 ? s : S - s) / S, v); }
  return [x, y];
}
/** A square grid and its image under a change of variables. */
export function gridMap(config, state) {
  const m = MAPS[str(state, config, "map", "polar")] ?? MAPS.polar, k = num(state, config, "amount", 1), n = Math.round(num(state, config, "lines", 8));
  return [
    { label: "after", points: zip(gridPath(m.u, m.v, n, (u, v) => m.f(u, v, k))) },
    { label: "before (drawn to the left)", points: zip(gridPath(m.u, m.v, n, (u, v) => [u - 4, v])) },
  ];
}
const zip = ([x, y]) => x.map((v, i) => ({ x: v, y: y[i] }));

// --- Differential equations ------------------------------------------------

/** Classic Runge-Kutta step for a state vector. */
export function rk4(f, y, h) {
  const add = (a, b, c) => a.map((v, i) => v + c * b[i]);
  const k1 = f(y), k2 = f(add(y, k1, h / 2)), k3 = f(add(y, k2, h / 2)), k4 = f(add(y, k3, h));
  return y.map((v, i) => v + (h * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])) / 6);
}

/** Logistic growth with constant harvest, population in % of capacity. */
export function logisticHarvest(config, state) {
  const r = num(state, config, "r", 1), h = num(state, config, "h", 10), p0 = num(state, config, "p0", 30), T = 30, n = 600;
  let p = [p0]; const xs = [0], ys = [p0];
  for (let i = 1; i <= n; i++) { p = p[0] > 0 ? rk4(([P]) => [r * P * (1 - P / 100) - h], p, T / n) : [0]; p[0] = Math.max(0, p[0]); xs.push((i * T) / n); ys.push(p[0]); }
  const out = [series("population", xs, ys)], disc = 1 - (4 * h) / (100 * r);
  if (disc >= 0) {
    const s = 50 * Math.sqrt(disc);
    out.push(series(`stable level ${(50 + s).toFixed(0)}%`, [0, T], [50 + s, 50 + s]), series(`tipping point ${(50 - s).toFixed(0)}%`, [0, T], [50 - s, 50 - s]));
  } else out.push(series(`no steady level: harvest above ${(25 * r).toFixed(0)}`, [0, T], [0, 0]));
  return out;
}

/** Steady amplitude of a driven damped oscillator, relative to the static deflection. */
export function oscillatorResponse(config, state) {
  const z = num(state, config, "zeta", 0.1), xs = lin(0, 3, 601), A = (w) => 1 / Math.hypot(1 - w * w, 2 * z * w);
  return [series(`response, ζ = ${z}`, xs, xs.map(A)), series("static deflection", [0, 3], [1, 1])];
}

/** Bessel function of the first kind and integer order, from its integral. */
export function besselJ(n, x) {
  const N = 160; let s = 0;
  for (let k = 0; k < N; k++) { const t = (Math.PI * (k + 0.5)) / N; s += Math.cos(n * t - x * Math.sin(t)); }
  return s / N;
}
export function besselDrum(config, state) {
  const n = Math.round(num(state, config, "n", 0)), m = Math.round(num(state, config, "m", 1)), xs = lin(0, num(state, config, "xmax", 20), 301);
  return [series(`J${n}`, xs, xs.map((x) => besselJ(n, x))), series(`J${m}`, xs, xs.map((x) => besselJ(m, x))), series("zero", [0, xs.at(-1)], [0, 0])];
}

/** x″ = −x by Euler, RK4 and leapfrog. Curves stop when they leave |x| ≤ 3. */
export function odeSteppers(config, state) {
  const h = num(state, config, "h", 0.5), T = num(state, config, "tmax", 30), n = Math.floor(T / h);
  const run = (step) => { let s = [1, 0]; const x = [0], y = [1]; for (let i = 1; i <= n; i++) { s = step(s); if (Math.abs(s[0]) > 3) break; x.push(i * h); y.push(s[0]); } return [x, y]; };
  const leap = ([x, v]) => { const m = v - (h / 2) * x, q = x + h * m; return [q, m - (h / 2) * q]; };
  const xs = lin(0, T, 400);
  return [
    series("Euler", ...run(([x, v]) => [x + h * v, v - h * x])),
    series("RK4", ...run((s) => rk4(([x, v]) => [v, -x], s, h))),
    series("leapfrog", ...run(leap)),
    series("exact", xs, xs.map(Math.cos)),
  ];
}

/** Explicit finite differences for heat in a rod of length 1 (D = 1). */
export function heatRod(config, state) {
  const T = num(state, config, "time", 0.01), r = num(state, config, "r", 0.4), held = str(state, config, "ends", "held cold") === "held cold";
  const N = 40, dx = 1 / N, dt = r * dx * dx, xs = lin(0, 1, N + 1), start = xs.map((x) => (x > 0.299 && x < 0.501 ? 1 : 0));
  let u = [...start], steps = Math.round(T / dt), t = 0, blown = false;
  for (let k = 0; k < steps; k++) {
    const w = u.map((v, i) => { const L = i > 0 ? u[i - 1] : u[1], R = i < N ? u[i + 1] : u[N - 1]; return v + r * (L - 2 * v + R); });
    if (held) { w[0] = 0; w[N] = 0; }
    u = w; t += dt;
    if (u.some((v) => Math.abs(v) > 1.5)) { blown = true; break; }
  }
  return [series(blown ? `computed: blew up by t = ${t.toFixed(4)}` : `computed at t = ${t.toFixed(3)}`, xs, u), series("start", xs, start)];
}

/** d'Alembert's solution on a string of length 1 with fixed or free ends (c = 1), by reflection. */
export function stringShape(x, t, sl, sr, width) {
  const u0 = (y) => { let s = 1; for (let i = 0; i < 20 && (y < 0 || y > 1); i++) { if (y < 0) { y = -y; s *= sl; } if (y > 1) { y = 2 - y; s *= sr; } } return s * Math.exp(-(((y - 0.35) / (width / 2)) ** 2)); };
  return (u0(x - t) + u0(x + t)) / 2;
}
export function pluckedString(config, state) {
  const t = num(state, config, "time", 0.15), w = num(state, config, "width", 0.12), xs = lin(0, 1, 301);
  const sign = (k) => (str(state, config, k, "fixed") === "fixed" ? -1 : 1), a = sign("left"), b = sign("right");
  return [series("now", xs, xs.map((x) => stringShape(x, t, a, b, w))), series("start", xs, xs.map((x) => stringShape(x, 0, a, b, w)))];
}

/** Burgers' equation from sin(πx) on a periodic domain [0, 2]: Godunov flux with explicit viscosity. */
export function burgers(T, nu, N = 200) {
  const dx = 2 / N, xs = range(N, (i) => (i + 0.5) * dx), steps = Math.max(1, Math.ceil(T / Math.min(0.4 * dx, (0.4 * dx * dx) / nu))), dt = T / steps;
  let u = xs.map((x) => Math.sin(Math.PI * x));
  const flux = (a, b) => Math.max(Math.max(a, 0) ** 2, Math.min(b, 0) ** 2) / 2;
  for (let k = 0; k < steps && T > 0; k++) {
    const F = u.map((v, i) => { const q = u[(i + 1) % N]; return flux(v, q) - (nu * (q - v)) / dx; });
    u = u.map((v, i) => v - (dt / dx) * (F[i] - F[(i + N - 1) % N]));
  }
  return { xs, u };
}
export function burgersShock(config, state) {
  const t = num(state, config, "time", 0.3), nu = num(state, config, "nu", 0.01), { xs, u } = burgers(t, nu), s = lin(0, 2, 301);
  return [
    series("with viscosity", xs, u),
    series(t > 1 / Math.PI ? "without: folds over, so not a real wave" : "without viscosity", s.map((x) => x + t * Math.sin(Math.PI * x)), s.map((x) => Math.sin(Math.PI * x))),
    series("start", s, s.map((x) => Math.sin(Math.PI * x))),
  ];
}

// --- Real analysis ---------------------------------------------------------

export function seriesPartialSums(config, state) {
  const kind = str(state, config, "series", "p-series"), p = num(state, config, "p", 1), n = Math.round(num(state, config, "n", 100));
  const term = kind === "geometric" ? (k) => Math.min(p, 0.99) ** (k - 1) : kind === "alternating p-series" ? (k) => (k % 2 ? 1 : -1) / k ** p : (k) => 1 / k ** p;
  let s = 0; const xs = range(n, (i) => i + 1), ys = xs.map((k) => (s += term(k)));
  return [series(`partial sums (${s.toFixed(3)} after ${n})`, xs, ys), series("terms", xs, xs.map(term))];
}

const DARBOUX = { "x²": (x) => x * x, sin: (x) => Math.sin(Math.PI * x), step: (x) => (x < 0.4 ? 0.2 : 0.9), "sin(1⁄x)": (x) => (x === 0 ? 0 : Math.sin(1 / x)) };
/** Infimum and supremum of f on each of n equal pieces of [0, 1], by dense sampling. */
export function darboux(name, n) {
  const f = DARBOUX[name] ?? DARBOUX["x²"], lo = [], hi = [];
  for (let i = 0; i < n; i++) {
    const v = lin(i / n, (i + 1) / n, 301).map(f);
    if (name === "sin(1⁄x)" && i === 0) v.push(-1, 1);
    lo.push(Math.min(...v)); hi.push(Math.max(...v));
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / n;
  return { f, lo, hi, L: mean(lo), U: mean(hi) };
}
export function darbouxSums(config, state) {
  const n = Math.round(num(state, config, "n", 8)), { f, lo, hi, L, U } = darboux(str(state, config, "f", "x²"), n), xs = lin(0, 1, 801);
  const stairs = (a) => [a.flatMap((_, i) => [i / n, (i + 1) / n]), a.flatMap((v) => [v, v])];
  return [series(`upper sum ${U.toFixed(4)}`, ...stairs(hi)), series(`lower sum ${L.toFixed(4)}`, ...stairs(lo)), series("f", xs, xs.map(f))];
}

/** Sequences of functions on [0, 1], with the greatest distance from their limit. */
export const SEQS = {
  "xⁿ": { f: (x, n) => x ** n, lim: (x) => (x < 1 ? 0 : 1), sup: () => 1 },
  "moving bump": { f: (x, n) => Math.max(0, 1 - Math.abs(n * x - 1)), lim: () => 0, sup: () => 1 },
  "sin(nx)⁄n": { f: (x, n) => Math.sin(n * x) / n, lim: () => 0, sup: (n) => (n >= 2 ? 1 / n : Math.sin(1)) },
  "x⁄(1+nx²)": { f: (x, n) => x / (1 + n * x * x), lim: () => 0, sup: (n) => 1 / (2 * Math.sqrt(n)) },
};
export function uniformLimit(config, state) {
  const s = SEQS[str(state, config, "seq", "xⁿ")] ?? SEQS["xⁿ"], n = Math.round(num(state, config, "n", 5)), xs = lin(0, 1, 601);
  return [series(`n = ${n}: greatest distance ${s.sup(n).toFixed(3)}`, xs, xs.map((x) => s.f(x, n))), series("n = 1", xs, xs.map((x) => s.f(x, 1))), series("limit", xs, xs.map(s.lim))];
}

/** Cobweb picture of iterating a map. */
export function cobweb(config, state) {
  const kind = str(state, config, "map", "cos x"), a = num(state, config, "a", 2.8), steps = Math.round(num(state, config, "steps", 20));
  const newton = kind === "x⁄2 + 1⁄x", f = newton ? (x) => x / 2 + 1 / x : kind === "a·x·(1−x)" ? (x) => a * x * (1 - x) : Math.cos;
  let x = num(state, config, "x0", 0.1); if (newton) x = Math.max(x, 0.6);
  const lo = newton ? 0.6 : 0, hi = newton ? 2.3 : kind === "cos x" ? 1.5 : 1, xs = lin(lo, hi, 201), wx = [x], wy = [lo];
  for (let i = 0; i < steps; i++) { const y = f(x); wx.push(x, y); wy.push(y, y); x = y; }
  return [{ label: `after ${steps} steps: ${x.toFixed(4)}`, points: zip([wx, wy]) }, series("the map", xs, xs.map(f)), series("next x = x", [lo, hi], [lo, hi])];
}

// --- Abstract algebra ------------------------------------------------------

/** Multiples of k on an n-hour clock, joined in order until they return to 0. */
export function clockStar(config, state) {
  const n = Math.round(num(state, config, "n", 12)), k = Math.round(num(state, config, "k", 5)) % n;
  const at = (j) => [Math.sin((2 * Math.PI * j) / n), Math.cos((2 * Math.PI * j) / n)];
  const x = [0], y = [1]; let j = 0, order = 0;
  do { j = (j + k) % n; order++; const [a, b] = at(j); x.push(a); y.push(b); } while (j !== 0);
  const c = lin(0, 2 * Math.PI, 121), ticks = { x: [], y: [] };
  for (let i = 0; i <= n; i++) { const [a, b] = at(i); for (const s of [1, 1.07, 1]) { ticks.x.push(a * s); ticks.y.push(b * s); } const m = lin(i, Math.min(i + 1, n), 6); for (const q of m) { const [u, v] = at(q); ticks.x.push(u); ticks.y.push(v); } }
  return [{ label: `step ${k}: order ${order}${order === n ? ", generates the group" : ""}`, points: zip([x, y]) }, { label: `${n} hours`, points: zip([ticks.x, ticks.y]) }];
}
