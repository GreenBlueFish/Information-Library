// src/widgets/sims/discrete-math.js
//
// Simulators for number theory, topology, graph theory and optimisation.
// Pure functions (config, state) -> PlotSeries[], deterministic for a seed.

import { num, str, rng, gauss, series } from "./util.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
/** A series that keeps every point in order (for curves that double back). */
const path = (label, xs, ys) => ({ label, points: xs.map((x, i) => ({ x, y: ys[i] })) });
export const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

// --- Number theory ---------------------------------------------------------

/** Partial sums of exp(2πi a k²/n). */
export function gaussSum(config, state) {
  const n = Math.round(num(state, config, "n", 29)), a = Math.round(num(state, config, "a", 1));
  let x = 0, y = 0; const xs = [0], ys = [0];
  for (let k = 0; k < n; k++) { const t = (2 * Math.PI * ((a * k * k) % n)) / n; x += Math.cos(t); y += Math.sin(t); xs.push(x); ys.push(y); }
  const size = Math.hypot(x, y), c = lin(0, 2 * Math.PI, 121), R = Math.sqrt(n);
  return [path(`path: ends ${size.toFixed(3)} from the start`, xs, ys), path("start to end", [0, x], [0, y]), path(`circle of radius √${n} = ${R.toFixed(3)}`, c.map((t) => R * Math.cos(t)), c.map((t) => R * Math.sin(t)))];
}

const NUMBERS = { "π": [3, 7, 15, 1, 292, 1, 1, 1, 2, 1, 3, 1, 14, 2], e: [2, 1, 2, 1, 1, 4, 1, 1, 6, 1, 1, 8, 1, 1], "√2": [1, ...Array(13).fill(2)], "golden ratio": Array(14).fill(1) };
/** Denominators and errors of the convergents: |x − p/q| = 1/(q(q·t + q′)), t the next complete quotient. */
export function convergents(name, count) {
  const a = NUMBERS[name] ?? NUMBERS["π"], tail = (i) => { let t = a.at(-1) + 0.5; for (let j = a.length - 2; j >= i; j--) t = a[j] + 1 / t; return t; };
  let [p0, q0, p, q] = [1, 0, a[0], 1]; const out = [];
  for (let k = 0; k < Math.min(count, a.length - 1); k++) { out.push({ p, q, err: 1 / (q * (q * tail(k + 1) + q0)) }); [p0, q0, p, q] = [p, q, a[k + 1] * p + p0, a[k + 1] * q + q0]; }
  return out;
}
export function cfError(config, state) {
  const name = str(state, config, "number", "π"), c = convergents(name, Math.round(num(state, config, "terms", 9))), xs = c.map((v) => Math.log10(v.q));
  const last = c.at(-1);
  return [path(`${name}: last shown ${last.p}/${last.q}`, xs, c.map((v) => Math.log10(v.err))), path("1/q²", [xs[0], xs.at(-1)], [-2 * xs[0], -2 * xs.at(-1)])];
}

export function primesUpTo(n) {
  const s = new Uint8Array(n + 1), out = [];
  for (let i = 2; i <= n; i++) if (!s[i]) { out.push(i); for (let j = i * i; j <= n; j += i) s[j] = 1; }
  return out;
}
/** Li(x) = ∫₂ˣ dt/ln t by Simpson's rule in u = ln t. */
export function Li(x) {
  if (x <= 2) return 0;
  const a = Math.log(2), n = 400, h = (Math.log(x) - a) / n; let s = 0;
  for (let i = 0; i <= n; i++) { const u = a + i * h; s += ((i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.exp(u)) / u; }
  return (s * h) / 3;
}
export function primeCount(config, state) {
  const X = Math.round(num(state, config, "xmax", 300)), P = primesUpTo(X), sx = [0], sy = [0], xs = lin(2, X, 120);
  P.forEach((p, i) => { sx.push(p, p); sy.push(i, i + 1); }); sx.push(X); sy.push(P.length);
  return [series(`π(x): ${P.length} primes`, sx, sy), series(`Li(x): ${Li(X).toFixed(1)}`, xs, xs.map(Li)), series(`x/ln x: ${(X / Math.log(X)).toFixed(1)}`, xs.filter((x) => x > 4), xs.filter((x) => x > 4).map((x) => x / Math.log(x)))];
}

/** Imaginary parts of the first 60 nontrivial zeros of the zeta function. */
export const ZETA_ZEROS = [
  14.134725142, 21.022039639, 25.010857580, 30.424876126, 32.935061588, 37.586178159,
  40.918719012, 43.327073281, 48.005150881, 49.773832478, 52.970321478, 56.446247697,
  59.347044003, 60.831778525, 65.112544048, 67.079810529, 69.546401711, 72.067157674,
  75.704690699, 77.144840069, 79.337375020, 82.910380854, 84.735492981, 87.425274613,
  88.809111208, 92.491899271, 94.651344041, 95.870634228, 98.831194218, 101.317851006,
  103.725538040, 105.446623052, 107.168611184, 111.029535543, 111.874659177, 114.320220915,
  116.226680321, 118.790782866, 121.370125002, 122.946829294, 124.256818554, 127.516683880,
  129.578704200, 131.087688531, 133.497737203, 134.756509753, 138.116042055, 139.736208952,
  141.123707404, 143.111845808, 146.000982487, 147.422765343, 150.053520421, 150.925257612,
  153.024693811, 156.112909294, 157.597591818, 158.849988171, 161.188964138, 163.030709687,
];
/** Riemann's explicit formula for ψ(x) with the first n pairs of zeros. */
export function psiFromZeros(x, n) {
  let s = x - Math.log(2 * Math.PI) - 0.5 * Math.log(1 - 1 / (x * x)); const L = Math.log(x), r = Math.sqrt(x);
  for (let k = 0; k < n; k++) { const g = ZETA_ZEROS[k], c = Math.cos(g * L), d = Math.sin(g * L); s -= (2 * r * (0.5 * c + g * d)) / (0.25 + g * g); }
  return s;
}
/** Chebyshev's ψ(x): the sum of ln p over prime powers up to x. */
export function psi(x) {
  let s = 0; for (const p of primesUpTo(Math.floor(x))) for (let q = p; q <= x; q *= p) s += Math.log(p);
  return s;
}
export function zetaWaves(config, state) {
  const n = Math.round(num(state, config, "zeros", 10)), X = num(state, config, "xmax", 40), xs = lin(2, X, 700), sx = [2], sy = [psi(2)];
  for (let k = 3; k <= X; k++) { sx.push(k, k); sy.push(sy.at(-1), psi(k)); } sx.push(X); sy.push(sy.at(-1));
  return [series(`from ${n} pairs of zeros`, xs, xs.map((x) => psiFromZeros(x, n))), series("true ψ(x)", sx, sy)];
}

// --- Topology --------------------------------------------------------------

/** Winding number of a closed polygon round a point. */
export function windingNumber(xs, ys, px, py) {
  let s = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i] - px, b = ys[i] - py, c = xs[i + 1] - px, d = ys[i + 1] - py;
    s += Math.atan2(a * d - b * c, a * c + b * d);
  }
  return Math.round(s / (2 * Math.PI));
}
export function windingPlot(config, state) {
  const w = Math.round(num(state, config, "wraps", 2)), r = num(state, config, "loop", 0.6), cx = num(state, config, "cx", 0.3), t = lin(0, 2 * Math.PI, 721);
  const xs = t.map((a) => 1.1 * Math.cos(w * a) + r * Math.cos(a)), ys = t.map((a) => 1.1 * Math.sin(w * a) + r * Math.sin(a)), d = 0.12;
  return [path("the curve", xs, ys), path(`the point: winding number ${windingNumber(xs, ys, cx, 0)}`, [cx - d, cx + d, cx, cx, cx], [0, 0, 0, d, -d])];
}

/** Torus knot or link T(p, q) seen from above, one series per loop. */
export function torusKnot(config, state) {
  const p = Math.round(num(state, config, "p", 2)), q = Math.round(num(state, config, "q", 3)), d = gcd(p, q), a = p / d, b = q / d, t = lin(0, 2 * Math.PI, 721);
  const name = d > 1 ? `${d} linked loops, each T(${a}, ${b})` : p === 1 || q === 1 ? "unknot" : `knot with ${Math.min(p * (q - 1), q * (p - 1))} crossings at least`;
  return range(Math.min(d, 6), (k) => { const s = (2 * Math.PI * k) / (d * a); return path(k === 0 ? `T(${p}, ${q}): ${name}` : `loop ${k + 1}`, t.map((u) => (2 + Math.cos(b * u + s * a)) * Math.cos(a * u)), t.map((u) => (2 + Math.cos(b * u + s * a)) * Math.sin(a * u))); });
}

// --- Graphs ----------------------------------------------------------------

/** Eigenvalues and eigenvectors of a symmetric matrix by Jacobi rotations, smallest first. */
export function eigenSymmetric(A) {
  const n = A.length, M = A.map((r) => [...r]), V = range(n, (i) => range(n, (j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      off += M[p][q] ** 2; if (Math.abs(M[p][q]) < 1e-14) continue;
      const th = 0.5 * Math.atan2(2 * M[p][q], M[q][q] - M[p][p]), c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < n; k++) { const a = M[k][p], b = M[k][q]; M[k][p] = c * a - s * b; M[k][q] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = M[p][k], b = M[q][k]; M[p][k] = c * a - s * b; M[q][k] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
    }
    if (off < 1e-20) break;
  }
  return range(n, (i) => ({ value: M[i][i], vector: V.map((r) => r[i]) })).sort((a, b) => a.value - b.value);
}
export function laplacianModes(config, state) {
  const n = Math.round(num(state, config, "n", 20)), m = Math.min(n, Math.round(num(state, config, "mode", 2))), w = num(state, config, "weak", 1), mid = Math.floor(n / 2) - 1;
  const L = range(n, () => new Array(n).fill(0));
  for (let i = 0; i < n - 1; i++) { const k = i === mid ? w : 1; L[i][i] += k; L[i + 1][i + 1] += k; L[i][i + 1] -= k; L[i + 1][i] -= k; }
  const E = eigenSymmetric(L), e = E[m - 1], sign = e.vector[0] < 0 ? -1 : 1, xs = range(n, (i) => i + 1);
  return [series(`mode ${m}, eigenvalue ${Math.max(0, e.value).toFixed(4)}`, xs, e.vector.map((v) => sign * v)), series("zero", [1, n], [0, 0])];
}

/** Share of vertices in the giant component of a large random graph with mean degree c. */
export function giantShare(c) { if (c <= 1) return 0; let s = 1; for (let i = 0; i < 2000; i++) s = 1 - Math.exp(-c * s); return s; }
export function giantComponent(config, state) {
  const n = Math.round(num(state, config, "n", 500)), rand = rng(num(state, config, "seed", 1) + 40), up = range(n, (i) => i), size = new Array(n).fill(1);
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  let big = 1; const xs = [0], ys = [1 / n];
  for (let e = 1; e <= 2 * n; e++) {
    let a = find(Math.floor(rand() * n)), b = find(Math.floor(rand() * n));
    if (a !== b) { if (size[a] < size[b]) [a, b] = [b, a]; up[b] = a; size[a] += size[b]; big = Math.max(big, size[a]); }
    xs.push((2 * e) / n); ys.push(big / n);
  }
  const c = lin(0, 4, 201);
  return [series(`largest cluster of ${n}`, xs, ys), series("theory for endless n", c, c.map(giantShare))];
}

// --- Optimisation ----------------------------------------------------------

/** Gradient descent with momentum on (x² + κy²)/2 from (−2, 1.2). */
export function descentPath(config, state) {
  const eta = num(state, config, "rate", 0.15), beta = num(state, config, "momentum", 0), k = num(state, config, "cond", 10), n = Math.round(num(state, config, "steps", 40));
  let x = -2, y = 1.2, vx = 0, vy = 0, out = false; const xs = [x], ys = [y];
  for (let i = 0; i < n; i++) { vx = beta * vx - eta * x; vy = beta * vy - eta * k * y; x += vx; y += vy; if (Math.abs(x) > 2.2 || Math.abs(y) > 2.2) { out = true; break; } xs.push(x); ys.push(y); }
  const f = (x * x + k * y * y) / 2, t = lin(0, 2 * Math.PI, 97), ring = (c) => path(`level ${c}`, t.map((a) => Math.sqrt(2 * c) * Math.cos(a)), t.map((a) => Math.sqrt((2 * c) / k) * Math.sin(a)));
  return [path(out ? "path: left the picture" : `path: f = ${f.toExponential(1)} after ${n} steps`, xs, ys), ring(2), ring(0.5)];
}

/** Corners of {x + 2y ≤ h, 2x + y ≤ w, x, y ≥ 0} and the best one for profits (a, b). */
export function lpSolve(h, w, a, b) {
  const c = [[0, 0], [Math.min(h, w / 2), 0], [(2 * w - h) / 3, (2 * h - w) / 3], [0, Math.min(h / 2, w)]].filter(([x, y]) => x >= -1e-9 && y >= -1e-9);
  return { corners: c, best: c.reduce((p, q) => (a * q[0] + b * q[1] > a * p[0] + b * p[1] + 1e-9 ? q : p)) };
}
export function lpRegion(config, state) {
  const h = num(state, config, "hours", 40), w = num(state, config, "wood", 50), a = num(state, config, "px", 30), b = num(state, config, "py", 50), { corners, best } = lpSolve(h, w, a, b), z = a * best[0] + b * best[1];
  const X = Math.min(z / a, 45), loop = [...corners, corners[0]], d = 0.7;
  return [
    path("allowed region", loop.map((c) => c[0]), loop.map((c) => c[1])),
    path(`profit $${z.toFixed(0)}`, [Math.max(0, (z - b * 45) / a), X], [Math.min(z / b, 45), (z - a * X) / b]),
    path(`best corner (${best[0].toFixed(1)}, ${best[1].toFixed(1)})`, [best[0] - d, best[0] + d, best[0], best[0], best[0]], [best[1], best[1], best[1], best[1] + d, best[1] - d]),
  ];
}

/** Noisy gradient descent on a 10-dimensional quadratic with curvatures from 0.1 to 1. */
export function sgdRun(rate, batch, decay, seed, steps = 400) {
  const rand = rng(seed + 70), H = lin(0.1, 1, 10); let x = H.map(() => 3); const loss = [];
  for (let k = 0; k <= steps; k++) {
    loss.push(x.reduce((s, v, i) => s + (H[i] * v * v) / 2, 0));
    const eta = decay === "1 over k" ? rate / (1 + k / 30) : decay === "cosine" ? (rate * (1 + Math.cos((Math.PI * k) / steps))) / 2 : rate;
    x = x.map((v, i) => v - eta * (H[i] * v + gauss(rand) / Math.sqrt(batch)));
  }
  return loss;
}
export function sgdLoss(config, state) {
  const r = num(state, config, "rate", 0.3), b = num(state, config, "batch", 4), d = str(state, config, "decay", "constant"), L = sgdRun(r, b, d, num(state, config, "seed", 1)), clean = sgdRun(r, 1e12, d, 1), xs = L.map((_, i) => i);
  const tail = L.slice(-50).reduce((a, v) => a + v, 0) / 50;
  return [series(`batch ${b}: ends near ${tail.toPrecision(2)}`, xs, L.map((v) => Math.log10(v))), series("no noise", xs, clean.map((v) => Math.log10(Math.max(v, 1e-4))))];
}

/** Value iteration on a line of 21 places with the goal at the right end (value 1). */
export function bellman(sweeps, gamma, slip, n = 21) {
  let V = new Array(n).fill(0); V[n - 1] = 1;
  for (let k = 0; k < sweeps; k++) V = V.map((v, i) => { if (i === n - 1) return 1; const R = V[i + 1], L = V[Math.max(0, i - 1)]; return gamma * Math.max((1 - slip) * R + slip * L, (1 - slip) * L + slip * R); });
  return V;
}
export function bellmanSweep(config, state) {
  const k = Math.round(num(state, config, "sweeps", 5)), g = num(state, config, "gamma", 0.9), s = num(state, config, "slip", 0.1), xs = range(21, (i) => i);
  return [series(`after ${k} sweeps`, xs, bellman(k, g, s)), series("final answer", xs, bellman(5000, g, s))];
}

export const bumpy = (x) => 0.25 * (x - 1.6) ** 2 + 0.7 * Math.cos(3.6 * x) + 0.3 * Math.sin(1.3 * x);
/** Lowest point of the bumpy landscape on [−4, 4]. */
export const BUMPY_BEST = lin(-4, 4, 8001).reduce((a, b) => (bumpy(b) < bumpy(a) ? b : a));
export function annealRun(T0, cool, seed, steps = 1500) {
  const rand = rng(seed + 500); let x = -3.2, T = T0; const xs = [x];
  for (let k = 0; k < steps; k++) { const y = Math.max(-4, Math.min(4, x + 0.35 * gauss(rand))), d = bumpy(y) - bumpy(x); if (d <= 0 || (T > 1e-9 && rand() < Math.exp(-d / T))) x = y; T *= 1 - cool / 100; xs.push(x); }
  return xs;
}
export function annealingWalk(config, state) {
  const w = annealRun(num(state, config, "t0", 2), num(state, config, "cool", 1), num(state, config, "seed", 1)), e = w.at(-1), ok = Math.abs(e - BUMPY_BEST) < 0.5;
  return [series(`walk: ends at ${e.toFixed(2)}${ok ? ", in the deepest valley" : ", in a poorer valley"}`, w.map((_, i) => i), w), series(`deepest point ${BUMPY_BEST.toFixed(2)}`, [0, 1500], [BUMPY_BEST, BUMPY_BEST])];
}
