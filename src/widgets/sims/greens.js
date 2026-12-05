// src/widgets/sims/greens.js
//
// Maths for the Green's Functions pages (/math/greens-functions). Pure functions,
// no DOM. Two families:
//
//   1. STRING_FUNCS: two-point boundary value problems L u = f on 0 < x < 1, with
//      L u = −u″ + q u. G(x, s) solves L G = δ(x − s) with the same boundary
//      conditions; u(x) = ∫₀¹ G(x, s) f(s) ds.
//   2. FIELD_CASES: Green's functions drawn as a surface over a plane: point sources
//      for −∇²G = δ in two dimensions (method of images), and the heat equation
//      G_t = G_xx and the wave equation G_tt = G_xx on a line or half-line.

export const STRING_FUNCS = [
  {
    name: "string, ends fixed", eq: "−u″ = f, u(0) = 0, u(1) = 0", ends: "DD", q: () => 0, usesK: false,
    note: "This is a stretched string under a sideways load: G is the triangle a string makes when you pull it at one point.",
  },
  {
    name: "one end free", eq: "−u″ = f, u(0) = 0, u′(1) = 0", ends: "DN", q: () => 0, usesK: false,
    note: "With a free right end, everything beyond the load moves by the same amount: G(x, s) is the smaller of x and s.",
  },
  {
    name: "string on springs", eq: "−u″ + k²u = f, u(0) = 0, u(1) = 0", ends: "DD", q: (k) => k * k, usesK: true,
    note: "Springs pull the string back everywhere, so the effect of a load dies away over a distance of about 1/k. Raise k and the triangle sharpens into a spike.",
  },
  {
    name: "vibrating string", eq: "−u″ − k²u = f, u(0) = 0, u(1) = 0", ends: "DD", q: (k) => -k * k, usesK: true,
    note: "k is the wavenumber of the drive. As k nears nπ the factor 1/sin k blows up: resonance. At k = nπ exactly there is no Green's function.",
  },
];
export const STRING_OPTIONS = STRING_FUNCS.map((c) => c.name);
export const stringFunc = (name) => STRING_FUNCS.find((c) => c.name === name) ?? STRING_FUNCS[0];

/** True when q makes the homogeneous problem solvable, so no Green's function exists. */
export function isResonant(p, k) {
  return p.q(k) < 0 && Math.abs(Math.sin(k)) < 1e-6;
}

/** G(x, s) in closed form. */
export function green(p, k, x, s) {
  const lo = Math.min(x, s), hi = Math.max(x, s);
  const q = p.q(k);
  if (p.ends === "DN") return lo;
  if (q === 0) return lo * (1 - hi);
  const m = Math.sqrt(Math.abs(q));
  if (q > 0) return (Math.sinh(m * lo) * Math.sinh(m * (1 - hi))) / (m * Math.sinh(m));
  return (Math.sin(m * lo) * Math.sin(m * (1 - hi))) / (m * Math.sin(m));
}

/** ∂G/∂x just left (side −1) or just right (side +1) of x = s. */
export function slopeAt(p, k, s, side) {
  const q = p.q(k);
  if (p.ends === "DN") return side < 0 ? 1 : 0;
  if (q === 0) return side < 0 ? 1 - s : -s;
  const m = Math.sqrt(Math.abs(q));
  const S = q > 0 ? Math.sinh : Math.sin, Co = q > 0 ? Math.cosh : Math.cos;
  return side < 0 ? (Co(m * s) * S(m * (1 - s))) / S(m) : (-S(m * s) * Co(m * (1 - s))) / S(m);
}

/** Eigenvalue and normalised eigenfunction number n (from 1) of L with these ends. */
export function eigenvalue(p, k, n) {
  const w = (p.ends === "DN" ? n - 0.5 : n) * Math.PI;
  return w * w + p.q(k);
}
export function eigenfunction(p, n, x) {
  const w = (p.ends === "DN" ? n - 0.5 : n) * Math.PI;
  return Math.SQRT2 * Math.sin(w * x);
}
/** The first N terms of G(x, s) = Σ φₙ(x) φₙ(s) / λₙ. */
export function modalSum(p, k, x, s, N) {
  let sum = 0;
  for (let n = 1; n <= N; n++) sum += (eigenfunction(p, n, x) * eigenfunction(p, n, s)) / eigenvalue(p, k, n);
  return sum;
}

export const LOADS = [
  { name: "point load at s", points: (s) => [[s, 1]] },
  { name: "uniform f = 1", f: () => 1 },
  { name: "half sine f = sin πx", f: (x) => Math.sin(Math.PI * x) },
  { name: "step: f = 1 for x < ½", f: (x) => (x < 0.5 ? 1 : 0), breaks: [0.5] },
  { name: "opposite loads at s and 1 − s", points: (s) => [[s, 1], [1 - s, -1]] },
];
export const LOAD_OPTIONS = LOADS.map((l) => l.name);
export const loadFunc = (name) => LOADS.find((l) => l.name === name) ?? LOADS[0];

function simpson(g, a, b, n = 40) {
  if (b <= a) return 0;
  const h = (b - a) / n;
  // Sample just inside the ends, so a jump in the load at an end of the piece takes its inner value.
  let sum = g(a + h * 1e-7) + g(b - h * 1e-7);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * g(a + i * h);
  return (sum * h) / 3;
}

/** u(x) = ∫ G(x, s′) f(s′) ds′ (a sum for point loads). Split at x and at jumps of f. */
export function solve(p, k, load, s, x) {
  if (load.points) return load.points(s).reduce((a, [at, w]) => a + w * green(p, k, x, at), 0);
  const cuts = [0, 1, x, ...(load.breaks ?? [])].filter((c) => c >= 0 && c <= 1).sort((a, b) => a - b);
  let sum = 0;
  for (let i = 1; i < cuts.length; i++) sum += simpson((t) => green(p, k, x, t) * load.f(t), cuts[i - 1], cuts[i]);
  return sum;
}

/** The superposition picture: M equal slices of the load, each acting at its midpoint. */
export function pieces(load, s, M = 8) {
  if (load.points) return load.points(s);
  const out = [];
  for (let i = 0; i < M; i++) {
    const at = (i + 0.5) / M;
    const w = load.f(at) / M;
    if (w !== 0) out.push([at, w]);
  }
  return out;
}

// --- surfaces over a plane ----------------------------------------------------

export const XMAX = 3, TMAX = 3, TMIN = 0.05, DISC_R = 3;
const TAU = 2 * Math.PI;

const logSource = (x, y, a, b) => -Math.log(Math.hypot(x - a, y - b)) / TAU;
const heatKernel = (x, t, a) => Math.exp(-((x - a) ** 2) / (4 * t)) / Math.sqrt(4 * Math.PI * t);
const waveKernel = (x, t, a) => (Math.abs(x - a) < t ? 0.5 : 0);

/** The image sources of a case, each { x, y, w }: position and strength. The first entry is the real source. */
function planarSources(kind, x0, y0) {
  const real = { x: x0, y: y0, w: 1 };
  if (kind === "half-") return [real, { x: x0, y: -y0, w: -1 }];
  if (kind === "half+") return [real, { x: x0, y: -y0, w: 1 }];
  if (kind === "quad") return [real, { x: -x0, y: y0, w: -1 }, { x: x0, y: -y0, w: -1 }, { x: -x0, y: -y0, w: 1 }];
  if (kind === "disc") {
    const r2 = x0 * x0 + y0 * y0, f = (DISC_R * DISC_R) / r2;
    if (r2 === 0) return [real]; // a source at the centre: the image has gone to infinity, leaving the constant ln R/(2π)
    return [real, { x: f * x0, y: f * y0, w: -1 }];
  }
  return [real];
}

function planar(name, kind, eq, boundary, note) {
  const inside = (x, y) => {
    if (kind === "half-" || kind === "half+") return y >= 0;
    if (kind === "quad") return x >= 0 && y >= 0;
    if (kind === "disc") return x * x + y * y <= DISC_R * DISC_R;
    return true;
  };
  const sources = (x0, y0) => planarSources(kind, x0, y0);
  /** Each source's own contribution at (x, y). */
  const parts = (x0, y0, x, y) => {
    const list = sources(x0, y0).map((q) => q.w * logSource(x, y, q.x, q.y));
    // The disc image's part is ln(|z₀| |z − z*| / R)/(2π): the logarithm of the distance plus a constant.
    if (kind === "disc") {
      if (list.length > 1) list[1] += Math.log(Math.hypot(x0, y0) / DISC_R) / TAU;
      else list.push(Math.log(DISC_R) / TAU);
    }
    return list;
  };
  const value = (x0, y0, x, y) => parts(x0, y0, x, y).reduce((a, b) => a + b, 0);
  return { name, kind, family: "planar", eq, boundary, note, inside, sources, parts, value, second: "y", range: [-XMAX, XMAX], height: [-0.3, 0.7] };
}

function timed(name, kind, wave, eq, boundary, note) {
  const kernel = wave ? waveKernel : heatKernel;
  const sources = (x0) => {
    const real = { x: x0, w: 1 };
    if (kind === "line") return [real];
    return [real, { x: -x0, w: kind === "fixed" ? -1 : 1 }];
  };
  const inside = (x) => (kind === "line" ? true : x >= 0);
  const parts = (x0, y0, x, t) => sources(x0).map((q) => q.w * kernel(x, t, q.x));
  const value = (x0, y0, x, t) => parts(x0, y0, x, t).reduce((a, b) => a + b, 0);
  return {
    name, kind, family: wave ? "wave" : "heat", eq, boundary, note, inside, sources, parts, value, second: "t",
    range: [TMIN, TMAX], height: wave ? [-0.55, 1.05] : [-0.5, 1.3],
  };
}

export const FIELD_CASES = [
  planar("point source in the plane", "free", "−∇²G = δ in the whole plane", "none",
    "G = −ln r/(2π). In two dimensions the potential keeps falling with distance and never levels off, so its zero has to be chosen; here it is the circle r = 1."),
  planar("half-plane, grounded edge", "half-", "−∇²G = δ for y > 0, G = 0 on y = 0", "G = 0 on y = 0",
    "An image of opposite sign behind the edge cancels the source exactly on the line y = 0."),
  planar("half-plane, insulated edge", "half+", "−∇²G = δ for y > 0, ∂G/∂y = 0 on y = 0", "∂G/∂y = 0 on y = 0",
    "An image of the same sign behind the edge makes the two flows across y = 0 cancel. The potential is still fixed only up to a constant."),
  planar("quarter-plane, grounded edges", "quad", "−∇²G = δ for x > 0 and y > 0, G = 0 on both edges", "G = 0 on x = 0 and on y = 0",
    "Two mirrors need three images: one in each edge, and a third, of the original sign, opposite the corner."),
  planar("disc, grounded rim", "disc", "−∇²G = δ in the disc r < 3, G = 0 on r = 3", "G = 0 on r = 3",
    "The image sits at the inverse point, R²/r₀ from the centre on the same ray, and needs an added constant."),
  timed("heat on a line", "line", false, "G_t = G_xx, a unit of heat put at x₀ at t = 0", "none",
    "A bell curve whose width grows like √(2t) and whose area stays 1."),
  timed("heat, end held at zero", "fixed", false, "G_t = G_xx for x > 0, G(0, t) = 0", "G = 0 at x = 0",
    "A negative image drains heat through the end: the total heat left falls as erf(x₀/(2√t))."),
  timed("heat, insulated end", "free", false, "G_t = G_xx for x > 0, ∂G/∂x = 0 at x = 0", "∂G/∂x = 0 at x = 0",
    "A positive image reflects the heat back: the total on x > 0 stays 1."),
  timed("wave on a line", "line", true, "G_tt = G_xx, a unit kick at x₀ at t = 0", "none",
    "The kick leaves a flat shelf of height ½ that spreads at speed 1 both ways. Nothing is felt before the front arrives."),
  timed("wave, fixed end", "fixed", true, "G_tt = G_xx for x > 0, G(0, t) = 0", "G = 0 at x = 0",
    "The front reaching the end comes back upside down, and cancels the shelf behind it."),
  timed("wave, free end", "free", true, "G_tt = G_xx for x > 0, ∂G/∂x = 0 at x = 0", "∂G/∂x = 0 at x = 0",
    "The front comes back the right way up, so the height doubles where the two overlap."),
];
export const FIELD_OPTIONS = FIELD_CASES.map((c) => c.name);
export const fieldCase = (name) => FIELD_CASES.find((c) => c.name === name) ?? FIELD_CASES[0];

/** The error function, to about 1e-12, by its series and continued fraction. */
export function erf(x) {
  if (x < 0) return -erf(-x);
  if (x < 3) {
    let term = x, sum = x;
    for (let n = 1; n < 80; n++) {
      term *= (-x * x) / n;
      sum += term / (2 * n + 1);
    }
    return (2 / Math.sqrt(Math.PI)) * sum;
  }
  let f = 0;
  for (let n = 60; n >= 1; n--) f = (n / 2) / (x + f);
  return 1 - Math.exp(-x * x) / ((x + f) * Math.sqrt(Math.PI));
}

/** ∫ G dx over the physical region at time t (heat and wave cases). */
export function totalAt(c, x0, t) {
  if (c.family === "heat") {
    if (c.kind === "fixed") return erf(x0 / (2 * Math.sqrt(t)));
    return 1;
  }
  if (c.kind === "line") return t;
  if (c.kind === "free") return t;
  // Fixed end: the shelf [x0 − t, x0 + t] ∩ (0, ∞) less its mirror [0, t − x0].
  return t < x0 ? t : x0;
}
