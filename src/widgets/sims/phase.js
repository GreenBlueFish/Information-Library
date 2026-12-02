// src/widgets/sims/phase.js
//
// The maths behind the phase-space viewers (`phase-portrait`, `phase-3d`):
// preset systems x′ = f(x, y; μ) and three-state flows, RK4 integration, fixed
// points found by Newton's method and classified from the Jacobian, nullclines
// by marching squares, saddle manifolds, bifurcation sweeps, the largest
// Lyapunov exponent and Poincaré-style return points. Pure functions, no DOM,
// so the tests can check every number the widgets print.

import { eig2, sfmt } from "./eigen.js";

// --- two-state presets ------------------------------------------------------------
// f(x, y, m) = [x′, y′] and jac(x, y, m) = [[∂f/∂x, ∂f/∂y], [∂g/∂x, ∂g/∂y]].
// view = [xmin, xmax, ymin, ymax]; x0 = default start; mu = default parameter;
// tEnd = how long a path is followed.
export const FLOWS2 = [
  { name: "damped pendulum", mu: 0.25, muName: "damping", view: [-7, 7, -4, 4], x0: [2.5, 0], tEnd: 30,
    states: ["angle θ", "angular speed ω"], eq: "θ′ = ω, ω′ = −sin θ − μω",
    f: (x, y, m) => [y, -Math.sin(x) - m * y], jac: (x, y, m) => [[0, 1], [-Math.cos(x), -m]] },
  { name: "double well", mu: 0.2, muName: "damping", view: [-2.2, 2.2, -1.8, 1.8], x0: [1.5, 0.9], tEnd: 40,
    states: ["position x", "velocity y"], eq: "x′ = y, y′ = x − x³ − μy",
    f: (x, y, m) => [y, x - x * x * x - m * y], jac: (x, y, m) => [[0, 1], [1 - 3 * x * x, -m]] },
  { name: "Van der Pol oscillator", mu: 1, muName: "nonlinear damping", view: [-4, 4, -4, 4], x0: [0.2, 0], tEnd: 40,
    states: ["x", "y"], eq: "x′ = y, y′ = μ(1 − x²)y − x",
    f: (x, y, m) => [y, m * (1 - x * x) * y - x], jac: (x, y, m) => [[0, 1], [-2 * m * x * y - 1, m * (1 - x * x)]] },
  { name: "Hopf normal form", mu: 0.5, muName: "bifurcation parameter", view: [-2, 2, -2, 2], x0: [0.1, 0], tEnd: 30,
    states: ["x", "y"], eq: "x′ = μx − y − x(x² + y²), y′ = x + μy − y(x² + y²)",
    f: (x, y, m) => { const r = x * x + y * y; return [m * x - y - x * r, x + m * y - y * r]; },
    jac: (x, y, m) => [[m - 3 * x * x - y * y, -1 - 2 * x * y], [1 - 2 * x * y, m - x * x - 3 * y * y]] },
  { name: "saddle-node", mu: 1, muName: "bifurcation parameter", view: [-2.5, 2.5, -2, 2], x0: [0, 1.5], tEnd: 12,
    states: ["x", "y"], eq: "x′ = μ − x², y′ = −y",
    f: (x, y, m) => [m - x * x, -y], jac: (x) => [[-2 * x, 0], [0, -1]] },
  { name: "transcritical", mu: 1, muName: "bifurcation parameter", view: [-2.5, 2.5, -2, 2], x0: [0.1, 1.5], tEnd: 12,
    states: ["x", "y"], eq: "x′ = μx − x², y′ = −y",
    f: (x, y, m) => [m * x - x * x, -y], jac: (x, y, m) => [[m - 2 * x, 0], [0, -1]] },
  { name: "pitchfork", mu: 1, muName: "bifurcation parameter", view: [-2.2, 2.2, -2, 2], x0: [0.1, 1.5], tEnd: 12,
    states: ["x", "y"], eq: "x′ = μx − x³, y′ = −y",
    f: (x, y, m) => [m * x - x * x * x, -y], jac: (x, y, m) => [[m - 3 * x * x, 0], [0, -1]] },
  { name: "rabbits and sheep", mu: 2, muName: "pressure of sheep on rabbits", view: [-0.2, 3.6, -0.2, 2.6], x0: [0.5, 0.5], tEnd: 20,
    states: ["rabbits x", "sheep y"], eq: "x′ = x(3 − x − μy), y′ = y(2 − x − y)", positive: true,
    f: (x, y, m) => [x * (3 - x - m * y), y * (2 - x - y)], jac: (x, y, m) => [[3 - 2 * x - m * y, -m * x], [-y, 2 - x - 2 * y]] },
  { name: "predator and prey", mu: 0, muName: "prey crowding", view: [-0.2, 4, -0.2, 4], x0: [2, 1], tEnd: 30,
    states: ["prey x", "predators y"], eq: "x′ = x(1 − y − μx), y′ = y(x − 1)", positive: true,
    f: (x, y, m) => [x * (1 - y - m * x), y * (x - 1)], jac: (x, y, m) => [[1 - y - 2 * m * x, -x], [y, x - 1]] },
  { name: "FitzHugh–Nagumo neuron", mu: 0.5, muName: "input current", view: [-2.5, 2.5, -1.2, 2.4], x0: [-1.2, -0.6], tEnd: 150,
    states: ["voltage v", "recovery w"], eq: "v′ = v − v³/3 − w + μ, w′ = 0.08(v + 0.7 − 0.8w)",
    f: (v, w, m) => [v - (v * v * v) / 3 - w + m, 0.08 * (v + 0.7 - 0.8 * w)],
    jac: (v) => [[1 - v * v, -1], [0.08, -0.064]] },
  { name: "glycolysis oscillator", mu: 0.6, muName: "supply rate", view: [-0.1, 3, -0.1, 3], x0: [1, 1], tEnd: 150,
    states: ["ADP x", "F6P y"], eq: "x′ = −x + 0.08y + x²y, y′ = μ − 0.08y − x²y", positive: true,
    f: (x, y, m) => [-x + 0.08 * y + x * x * y, m - 0.08 * y - x * x * y],
    jac: (x, y) => [[-1 + 2 * x * y, 0.08 + x * x], [-2 * x * y, -0.08 - x * x]] },
];
export const FLOW2_OPTIONS = FLOWS2.map((p) => p.name);
export function flow2(name) {
  const p = FLOWS2.find((q) => q.name === name);
  if (!p) throw new Error(`unknown system: ${name}`);
  return p;
}

// --- integration ---------------------------------------------------------------------
/** One classical Runge–Kutta step for x′ = F(x) (x an array). */
export function rk4(F, x, h) {
  const k1 = F(x);
  const k2 = F(x.map((v, i) => v + (h / 2) * k1[i]));
  const k3 = F(x.map((v, i) => v + (h / 2) * k2[i]));
  const k4 = F(x.map((v, i) => v + h * k3[i]));
  return x.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/**
 * The path from x0: {t, x} sampled every h (dir = −1 runs time backwards).
 * Stops when the state leaves `bound` (an |x| limit) or stops being finite.
 */
export function orbit(F, x0, { tEnd = 20, h = 0.02, dir = 1, bound = 60 } = {}) {
  const t = [0], x = [x0.slice()];
  let s = x0.slice();
  const n = Math.ceil(tEnd / h);
  for (let i = 1; i <= n; i++) {
    s = rk4(F, s, dir * h);
    if (!s.every(Number.isFinite) || s.some((v) => Math.abs(v) > bound)) break;
    t.push(i * h); x.push(s);
  }
  return { t, x };
}

export const field2 = (flow, mu) => (s) => flow.f(s[0], s[1], mu);

// --- fixed points ---------------------------------------------------------------------
/** Newton's method on f = 0 from `seed`; null if it does not converge. */
export function newton(flow, mu, seed) {
  let [x, y] = seed;
  for (let i = 0; i < 60; i++) {
    const [a, b] = flow.f(x, y, mu);
    if (Math.hypot(a, b) < 1e-12) return [x, y];
    const [[p, q], [r, s]] = flow.jac(x, y, mu);
    const d = p * s - q * r;
    if (Math.abs(d) < 1e-14) break;
    let dx = (a * s - b * q) / d, dy = (p * b - r * a) / d;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    x -= dx; y -= dy;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  }
  const [a, b] = flow.f(x, y, mu);
  // A degenerate (double) root converges only linearly; accept a small residual.
  return Math.hypot(a, b) < 1e-8 ? [x, y] : null;
}

/** Every fixed point in the view (a margin beyond it too), sorted by x then y. */
export function fixedPoints(flow, mu, view = flow.view) {
  const [x0, x1, y0, y1] = view;
  const found = [];
  const n = 12;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const p = newton(flow, mu, [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n]);
    if (!p) continue;
    const clean = p.map((v) => (Math.abs(v) < 1e-6 ? 0 : v));
    if (clean[0] < x0 - 0.5 || clean[0] > x1 + 0.5 || clean[1] < y0 - 0.5 || clean[1] > y1 + 0.5) continue;
    if (flow.positive && (clean[0] < -1e-9 || clean[1] < -1e-9)) continue;
    if (!found.some((q) => Math.hypot(q[0] - clean[0], q[1] - clean[1]) < 2e-3)) found.push(clean);
  }
  return found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/**
 * Type of a fixed point from the Jacobian's trace and determinant. A centre or
 * a zero eigenvalue means the linearisation does not decide the nonlinear
 * behaviour (`decided` false).
 */
export function classify(J) {
  const tr = J[0][0] + J[1][1];
  const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
  const disc = tr * tr - 4 * det;
  const tiny = 1e-6;
  // A double root is found by Newton only to about 1e-4, so its determinant is
  // tested against a looser, scale-aware tolerance (no preset has a genuine
  // |det| below 0.01 on the slider grid).
  const detTiny = 1e-4 * Math.max(1, tr * tr);
  let kind, stable = false, decided = true;
  if (det < -detTiny) kind = "saddle";
  else if (Math.abs(det) <= detTiny) { kind = "non-hyperbolic (a zero eigenvalue)"; decided = false; }
  else if (Math.abs(tr) <= tiny) { kind = "centre of the linearisation"; decided = false; }
  else {
    stable = tr < 0;
    const shape = disc < -tiny ? "spiral" : disc > tiny ? "node" : "degenerate node";
    kind = `${stable ? "stable" : "unstable"} ${shape}`;
  }
  return { tr, det, disc, kind, stable, decided, e: eig2(J) };
}

/** Fixed points with their Jacobians and types. */
export function analyse(flow, mu) {
  return fixedPoints(flow, mu).map((p) => {
    const J = flow.jac(p[0], p[1], mu);
    return { p, J, ...classify(J) };
  });
}

/** Eigenvalues as text: "−1, −2" or "−0.125 ± 0.992j". */
export function eigText(e) {
  if (e.kind === "complex") return `${sfmt(e.re)} ± ${sfmt(Math.abs(e.im))}j`;
  if (e.kind === "real") return `${sfmt(e.values[0])}, ${sfmt(e.values[1])}`;
  return `${sfmt(e.values[0])} (twice)`;
}

/**
 * The stable and unstable manifolds of a saddle: paths started a hair off the
 * point along each eigenvector, forwards for the unstable one and backwards
 * for the stable one.
 */
export function manifolds(flow, mu, fp, { tEnd = 30, h = 0.02 } = {}) {
  if (fp.kind !== "saddle") return [];
  const { values, vectors } = fp.e;
  const F = field2(flow, mu);
  const [x0, x1, y0, y1] = flow.view;
  const bound = 3 * Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1));
  const out = [];
  values.forEach((l, i) => {
    const u = vectors[i], n = Math.hypot(u[0], u[1]);
    for (const sg of [-1, 1]) {
      const start = [fp.p[0] + (sg * 1e-3 * u[0]) / n, fp.p[1] + (sg * 1e-3 * u[1]) / n];
      const dir = l > 0 ? 1 : -1;
      out.push({ unstable: l > 0, x: orbit(F, start, { tEnd, h, dir, bound }).x });
    }
  });
  return out;
}

// --- nullclines -----------------------------------------------------------------------
/** Line segments of g(x, y) = 0 over the view, by marching squares. */
export function contour(g, view, n = 80) {
  const [x0, x1, y0, y1] = view;
  const dx = (x1 - x0) / n, dy = (y1 - y0) / n;
  const V = [];
  for (let i = 0; i <= n; i++) {
    V.push([]);
    for (let j = 0; j <= n; j++) V[i].push(g(x0 + i * dx, y0 + j * dy));
  }
  const segs = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const hits = [];
    for (let k = 0; k < 4; k++) {
      const [a, b] = corners[k], [c, d] = corners[(k + 1) % 4];
      const u = V[a][b], v = V[c][d];
      if ((u < 0) !== (v < 0)) {
        const s = u / (u - v);
        hits.push([x0 + (a + s * (c - a)) * dx, y0 + (b + s * (d - b)) * dy]);
      }
    }
    if (hits.length >= 2) segs.push([hits[0], hits[1]]);
    if (hits.length === 4) segs.push([hits[2], hits[3]]);
  }
  return segs;
}

export const nullclines = (flow, mu, n = 80) => ({
  x: contour((a, b) => flow.f(a, b, mu)[0] || 1e-300, flow.view, n),
  y: contour((a, b) => flow.f(a, b, mu)[1] || 1e-300, flow.view, n),
});

// --- long-run behaviour -----------------------------------------------------------------
/**
 * If the path from x0 ends on a closed loop, its period and size; null if it
 * settles to a point or runs off. Looks at successive upward crossings of the
 * mean of x in the last half of a long run.
 */
export function limitCycle(flow, mu, x0, { tEnd = 400, h = 0.02 } = {}) {
  const o = orbit(field2(flow, mu), x0, { tEnd, h });
  if (o.t[o.t.length - 1] < tEnd - 1) return null;
  const from = Math.floor(o.x.length / 2);
  const tail = o.x.slice(from);
  const xs = tail.map((p) => p[0]);
  const lo = Math.min(...xs), hi = Math.max(...xs);
  if (hi - lo < 0.02) return null;
  const mid = (lo + hi) / 2;
  const ups = [];
  for (let i = 1; i < tail.length; i++) if (tail[i - 1][0] < mid && tail[i][0] >= mid) {
    ups.push((from + i - 1 + (mid - tail[i - 1][0]) / (tail[i][0] - tail[i - 1][0])) * h);
  }
  if (ups.length < 3) return null;
  const periods = ups.slice(1).map((t, i) => t - ups[i]);
  const period = periods[periods.length - 1];
  // A decaying spiral still has crossings: require the swing to hold its size.
  const swing = (a, b) => { const s = xs.slice(a, b); return Math.max(...s) - Math.min(...s); };
  const half = Math.floor(xs.length / 2);
  const early = swing(0, half), late = swing(half);
  if (late < 0.97 * early || late > 1.03 * early) return null;
  const ys = tail.map((p) => p[1]);
  return { period, xmin: lo, xmax: hi, ymin: Math.min(...ys), ymax: Math.max(...ys) };
}

/** Fixed points against the parameter: [{mu, x, y, stable, kind}] for the bifurcation diagram. */
export function bifurcationSweep(flow, from = -2, to = 2, n = 161) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const mu = from + ((to - from) * i) / (n - 1);
    for (const q of analyse(flow, mu)) out.push({ mu, x: q.p[0], y: q.p[1], stable: q.stable, kind: q.kind });
  }
  return out;
}

// --- three-state flows ------------------------------------------------------------------
export const FLOWS3 = [
  { name: "Lorenz system", mu: 28, muName: "Rayleigh number ρ", eq: "x′ = 10(y − x), y′ = x(ρ − z) − y, z′ = xy − 8z/3",
    states: ["x", "y", "z"], x0: [1, 1, 1], h: 0.01, tEnd: 40, centre: [0, 0, 25], radius: 30,
    f: ([x, y, z], r) => [10 * (y - x), x * (r - z) - y, x * y - (8 / 3) * z] },
  { name: "Rössler system", mu: 5.7, muName: "parameter c", eq: "x′ = −y − z, y′ = x + 0.2y, z′ = 0.2 + z(x − c)",
    states: ["x", "y", "z"], x0: [1, 1, 0], h: 0.02, tEnd: 150, centre: [0, 0, 8], radius: 14,
    f: ([x, y, z], c) => [-y - z, x + 0.2 * y, 0.2 + z * (x - c)] },
  { name: "Chen system", mu: 28, muName: "parameter c", eq: "x′ = 35(y − x), y′ = (c − 35)x − xz + cy, z′ = xy − 3z",
    states: ["x", "y", "z"], x0: [-3, 2, 20], h: 0.004, tEnd: 20, centre: [0, 0, 22], radius: 30,
    f: ([x, y, z], c) => [35 * (y - x), (c - 35) * x - x * z + c * y, x * y - 3 * z] },
];
export const FLOW3_OPTIONS = FLOWS3.map((p) => p.name);
export function flow3(name) {
  const p = FLOWS3.find((q) => q.name === name);
  if (!p) throw new Error(`unknown system: ${name}`);
  return p;
}

/** Numerical Jacobian of a three-state field. */
export function jac3(F, p) {
  const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let j = 0; j < 3; j++) {
    const d = 1e-6 * Math.max(1, Math.abs(p[j]));
    const a = p.slice(), b = p.slice();
    a[j] += d; b[j] -= d;
    const fa = F(a), fb = F(b);
    for (let i = 0; i < 3; i++) J[i][j] = (fa[i] - fb[i]) / (2 * d);
  }
  return J;
}

/** Fixed points of a three-state flow, in closed form for the presets. */
export function fixedPoints3(flow, mu) {
  if (flow.name === "Lorenz system") {
    const out = [[0, 0, 0]];
    if (mu > 1) { const q = Math.sqrt((8 / 3) * (mu - 1)); out.push([q, q, mu - 1], [-q, -q, mu - 1]); }
    return out;
  }
  if (flow.name === "Rössler system") {
    // y = −x/0.2, z = x/0.2, and x² − cx + 0.04 = 0.
    const D = mu * mu - 4 * 0.04;
    if (D < 0) return [];
    return [(mu - Math.sqrt(D)) / 2, (mu + Math.sqrt(D)) / 2].map((x) => [x, -x / 0.2, x / 0.2]);
  }
  // Chen: y = x, z = x²/3, and x(2c − 35 − x²/3) = 0.
  const out = [[0, 0, 0]];
  const q = 3 * (2 * mu - 35);
  if (q > 0) { const x = Math.sqrt(q); out.push([x, x, x * x / 3], [-x, -x, x * x / 3]); }
  return out;
}

/** Largest Lyapunov exponent (natural log per time unit) by Benettin's two-path method. */
export function lyapunov(F, x0, { h = 0.01, transient = 30, time = 300, d0 = 1e-8 } = {}) {
  let a = x0.slice();
  for (let i = 0; i < transient / h; i++) a = rk4(F, a, h);
  let b = a.map((v, i) => (i === 0 ? v + d0 : v));
  const every = 10;
  let sum = 0;
  const n = Math.floor(time / h);
  for (let i = 1; i <= n; i++) {
    a = rk4(F, a, h); b = rk4(F, b, h);
    if (i % every === 0) {
      const d = Math.hypot(...a.map((v, k) => b[k] - v));
      if (!Number.isFinite(d) || d === 0) return null;
      sum += Math.log(d / d0);
      b = a.map((v, k) => v + ((b[k] - v) * d0) / d);
    }
  }
  return sum / (Math.floor(n / every) * every * h);
}

/** Successive local maxima of coordinate k along a sampled path (refined by a parabola). */
export function maxima(path, k = 2) {
  const out = [];
  for (let i = 1; i + 1 < path.length; i++) {
    const a = path[i - 1][k], b = path[i][k], c = path[i + 1][k];
    if (b > a && b >= c) {
      const d = a - 2 * b + c;
      out.push(d === 0 ? b : b - ((a - c) * (a - c)) / (8 * d));
    }
  }
  return out;
}
