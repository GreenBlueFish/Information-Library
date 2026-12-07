// src/widgets/sims/diffgeo.js
//
// The maths behind the two Differential Geometry widgets (curve-frame and
// surface-curvature): space curves with their Frenet frame, curvature and
// torsion; surfaces given both as a parametrisation and as a level set
// F(x) = 0, with the normal, the shape operator, principal, Gaussian and mean
// curvature, the first fundamental form, and geodesics traced in space.
// Pure functions, no DOM.

// --- vectors ---------------------------------------------------------------
export const add = (a, b) => a.map((x, i) => x + b[i]);
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const mul = (a, s) => a.map((x) => x * s);
export const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => Math.sqrt(dot(a, a));
export const unit = (a) => { const n = norm(a); return n > 0 ? mul(a, 1 / n) : a.map(() => 0); };
const quad = (Hm, a, b) => dot(a, Hm.map((row) => dot(row, b)));

// --- curves ------------------------------------------------------------------
// Each curve gives r(t) and its first three derivatives exactly.
const { sin, cos, PI } = Math;
export const CURVES = [
  {
    name: "circle", t: [0, 2 * PI], closed: true,
    formula: "r(t) = (2 cos t, 2 sin t, 0)",
    r: (t) => [2 * cos(t), 2 * sin(t), 0], d1: (t) => [-2 * sin(t), 2 * cos(t), 0],
    d2: (t) => [-2 * cos(t), -2 * sin(t), 0], d3: (t) => [2 * sin(t), -2 * cos(t), 0],
    note: "A circle of radius 2 has curvature 1/2 everywhere and torsion 0: it bends by the same amount at every point and never leaves its plane. Its osculating circle is the circle itself.",
  },
  {
    name: "ellipse", t: [0, 2 * PI], closed: true,
    formula: "r(t) = (2 cos t, sin t, 0)",
    r: (t) => [2 * cos(t), sin(t), 0], d1: (t) => [-2 * sin(t), cos(t), 0],
    d2: (t) => [-2 * cos(t), -sin(t), 0], d3: (t) => [2 * sin(t), -cos(t), 0],
    note: "The ellipse bends most at the ends of the long axis (curvature 2) and least at the ends of the short axis (curvature 1/4). It lies in a plane, so the binormal never moves and the torsion is 0 everywhere. The speed |r′(t)| is not constant: t is not arc length.",
  },
  {
    name: "helix", t: [0, 4 * PI], closed: false,
    formula: "r(t) = (cos t, sin t, t/2)",
    r: (t) => [cos(t), sin(t), t / 2], d1: (t) => [-sin(t), cos(t), 0.5],
    d2: (t) => [-cos(t), -sin(t), 0], d3: (t) => [sin(t), -cos(t), 0],
    note: "The helix of radius 1 rising 1/2 per radian has constant curvature 1/(1 + 1/4) = 0.8 and constant torsion (1/2)/(1 + 1/4) = 0.4. Curvature and torsion fix a curve up to a rigid motion, so every curve with these two constants is this helix, moved.",
  },
  {
    name: "twisted cubic", t: [-1.2, 1.2], closed: false,
    formula: "r(t) = (t, t², t³)",
    r: (t) => [t, t * t, t ** 3], d1: (t) => [1, 2 * t, 3 * t * t],
    d2: (t) => [0, 2, 6 * t], d3: () => [0, 0, 6],
    note: "The twisted cubic bends and twists most at t = 0, where the curvature is 2 and the torsion 3; both fade towards the ends as the curve straightens out. The torsion is never 0, so no piece of it lies in a plane.",
  },
  {
    name: "Viviani's curve", t: [0, 4 * PI], closed: true,
    formula: "r(t) = (1 + cos t, sin t, 2 sin(t/2))",
    r: (t) => [1 + cos(t), sin(t), 2 * sin(t / 2)], d1: (t) => [-sin(t), cos(t), cos(t / 2)],
    d2: (t) => [-cos(t), -sin(t), -0.5 * sin(t / 2)], d3: (t) => [sin(t), -cos(t), -0.25 * cos(t / 2)],
    note: "Viviani's curve is where a sphere of radius 2 meets a cylinder of radius 1 that touches the sphere's axis. It crosses itself at (2, 0, 0), where the two passes meet at a right angle. The torsion changes sign twice on each lap, at the top and the bottom.",
  },
  {
    name: "trefoil knot", t: [0, 2 * PI], closed: true,
    formula: "r(t) = (sin t + 2 sin 2t, cos t − 2 cos 2t, −sin 3t)",
    r: (t) => [sin(t) + 2 * sin(2 * t), cos(t) - 2 * cos(2 * t), -sin(3 * t)],
    d1: (t) => [cos(t) + 4 * cos(2 * t), -sin(t) + 4 * sin(2 * t), -3 * cos(3 * t)],
    d2: (t) => [-sin(t) - 8 * sin(2 * t), -cos(t) + 8 * cos(2 * t), 9 * sin(3 * t)],
    d3: (t) => [-cos(t) - 16 * cos(2 * t), sin(t) - 16 * sin(2 * t), 27 * cos(3 * t)],
    note: "The trefoil knot cannot be untangled into a circle without cutting it. Its curvature and torsion repeat three times per lap, one repeat for each lobe: the knot's three-fold symmetry shows up in both graphs.",
  },
];
export const CURVE_OPTIONS = CURVES.map((c) => c.name);
export function curve(name) {
  const c = CURVES.find((x) => x.name === name);
  if (!c) throw new Error(`unknown curve: ${name}`);
  return c;
}

/** The Frenet frame, curvature and torsion of a curve at parameter t. */
export function frenet(c, t) {
  const d1 = c.d1(t), d2 = c.d2(t), d3 = c.d3(t);
  const speed = norm(d1), b = cross(d1, d2), nb = norm(b);
  const T = mul(d1, 1 / speed);
  const kappa = nb / speed ** 3;
  if (nb < 1e-12) return { r: c.r(t), T, N: null, B: null, kappa: 0, tau: 0, speed };
  const B = mul(b, 1 / nb);
  return { r: c.r(t), T, N: cross(B, T), B, kappa, tau: dot(b, d3) / (nb * nb), speed };
}

const ARC_N = 4000;
const arcCache = new Map();
/** Arc length table: ts and cumulative s (Simpson on each pair of steps, trapezoid between). */
export function arcTable(c) {
  if (arcCache.has(c.name)) return arcCache.get(c.name);
  const [t0, t1] = c.t, h = (t1 - t0) / ARC_N;
  const ts = [], s = [0];
  for (let i = 0; i <= ARC_N; i++) ts.push(t0 + i * h);
  for (let i = 1; i <= ARC_N; i++) {
    const a = ts[i - 1], m = a + h / 2, b = ts[i];
    s.push(s[i - 1] + (h / 6) * (norm(c.d1(a)) + 4 * norm(c.d1(m)) + norm(c.d1(b))));
  }
  const tab = { ts, s, length: s[ARC_N] };
  arcCache.set(c.name, tab);
  return tab;
}

/** The parameter t at which the arc length from the start is `frac` of the whole. */
export function tAtFraction(c, frac) {
  const { ts, s, length } = arcTable(c);
  const target = Math.max(0, Math.min(1, frac)) * length;
  let lo = 0, hi = ARC_N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= target) lo = m; else hi = m; }
  if (hi === lo) return ts[lo];
  // One Newton step on s(t) = target from the linear guess.
  let t = ts[lo] + ((target - s[lo]) / (s[hi] - s[lo] || 1)) * (ts[hi] - ts[lo]);
  const sAt = s[lo] + (() => { const a = ts[lo], m = (a + t) / 2; return ((t - a) / 6) * (norm(c.d1(a)) + 4 * norm(c.d1(m)) + norm(c.d1(t))); })();
  t -= (sAt - target) / norm(c.d1(t));
  return t;
}

// --- surfaces -----------------------------------------------------------------
// Each surface is a level set F(x) = 0 with its gradient and Hessian exact, and
// a parametrisation pt(u, v) over the probe ranges (radians or plain lengths).
// The unit normal is n = −∇F/|∇F|: the surface curves towards n where the
// normal curvature is positive.
const { cosh, sinh, sqrt, atan2, asin } = Math;
const D = (Math.PI / 180);
const graph = (name, f, fx, fy, fxx, fxy, fyy, ext, note, formula) => ({
  name, formula, note, kind: "graph",
  F: (x) => f(x[0], x[1]) - x[2],
  grad: (x) => [fx(x[0], x[1]), fy(x[0], x[1]), -1],
  hess: (x) => [[fxx(x[0], x[1]), fxy(x[0], x[1]), 0], [fxy(x[0], x[1]), fyy(x[0], x[1]), 0], [0, 0, 0]],
  pt: (u, v) => [u, v, f(u, v)], inv: (x) => [x[0], x[1]],
  u: [-ext, ext], v: [-ext, ext], meshU: [-ext, ext], meshV: [-ext, ext], n: [32, 32],
  uName: "x", vName: "y", angular: false,
  inside: (x) => Math.abs(x[0]) <= ext + 1e-9 && Math.abs(x[1]) <= ext + 1e-9,
});
export const SURFACES = [
  {
    name: "sphere", kind: "sphere", formula: "x² + y² + z² = 1",
    F: (x) => dot(x, x) - 1, grad: (x) => mul(x, 2), hess: () => [[2, 0, 0], [0, 2, 0], [0, 0, 2]],
    pt: (u, v) => [cos(v) * cos(u), cos(v) * sin(u), sin(v)],
    inv: (x) => [atan2(x[1], x[0]), asin(Math.max(-1, Math.min(1, x[2] / norm(x))))],
    u: [-PI, PI], v: [-80 * D, 80 * D], meshU: [-PI, PI], meshV: [-PI / 2, PI / 2], n: [40, 24],
    uName: "longitude", vName: "latitude", angular: true, periodU: true, inside: () => true,
    note: "Every point of the unit sphere is the same: both principal curvatures are 1 in every direction (every point is an umbilic), so K = 1 and the shape operator is the identity. Geodesics are great circles; one started anywhere comes back to its start after a length of 2π ≈ 6.283.",
  },
  {
    name: "cylinder", kind: "cylinder", formula: "x² + y² = 1",
    F: (x) => x[0] * x[0] + x[1] * x[1] - 1, grad: (x) => [2 * x[0], 2 * x[1], 0], hess: () => [[2, 0, 0], [0, 2, 0], [0, 0, 0]],
    pt: (u, v) => [cos(u), sin(u), v], inv: (x) => [atan2(x[1], x[0]), x[2]],
    u: [-PI, PI], v: [-1.5, 1.5], meshU: [-PI, PI], meshV: [-1.5, 1.5], n: [40, 16],
    uName: "angle", vName: "height", angular: false, angularU: true, periodU: true,
    inside: (x) => Math.abs(x[2]) <= 1.5 + 1e-9,
    note: "The cylinder bends around (curvature 1) but not along its length (curvature 0), so K = 0 everywhere: it can be unrolled onto a flat sheet without stretching. Its geodesics are helices, circles and straight lines, which become straight lines on the unrolled sheet.",
  },
  graph("bowl", (x, y) => x * x / 2 + y * y / 4, (x) => x, (x, y) => y / 2, () => 1, () => 0, () => 0.5, 1.5,
    "At the bottom of the bowl the surface bends by 1 along x and 1/2 along y, so K = 1/2 there. The normal curvature swings between those two as the direction turns, following Euler's formula; away from the bottom both curvatures fall and K shrinks.",
    "z = x²/2 + y²/4"),
  graph("saddle", (x, y) => (x * x - y * y) / 2, (x) => x, (x, y) => -y, () => 1, () => 0, () => -1, 1.5,
    "At the centre of the saddle the surface bends up along x (curvature 1) and down along y (curvature −1), so K = −1 and H = 0. In the two directions at 45° between them the normal curvature is 0: those are the straight lines lying on the saddle.",
    "z = (x² − y²)/2"),
  graph("monkey saddle", (x, y) => (x ** 3 - 3 * x * y * y) / 3, (x, y) => x * x - y * y, (x, y) => -2 * x * y, (x) => 2 * x, (x, y) => -2 * y, (x) => -2 * x, 1,
    "The monkey saddle has three valleys (two for the legs, one for a tail). At the centre the shape operator is zero, so K = 0 there although the surface is not flat around it: a flat point. Everywhere else K is negative.",
    "z = (x³ − 3xy²)/3"),
  {
    name: "torus", kind: "torus", formula: "(√(x² + y²) − 2)² + z² = 1",
    F: (x) => (sqrt(x[0] * x[0] + x[1] * x[1]) - 2) ** 2 + x[2] * x[2] - 1,
    grad: (x) => { const r = sqrt(x[0] * x[0] + x[1] * x[1]), k = 2 * (r - 2) / r; return [k * x[0], k * x[1], 2 * x[2]]; },
    hess: (x) => {
      const r = sqrt(x[0] * x[0] + x[1] * x[1]), a = 1 - 2 / r, b = 2 / r ** 3;
      return [[2 * (a + b * x[0] * x[0]), 2 * b * x[0] * x[1], 0], [2 * b * x[0] * x[1], 2 * (a + b * x[1] * x[1]), 0], [0, 0, 2]];
    },
    pt: (u, v) => [(2 + cos(v)) * cos(u), (2 + cos(v)) * sin(u), sin(v)],
    inv: (x) => { const r = sqrt(x[0] * x[0] + x[1] * x[1]); return [atan2(x[1], x[0]), atan2(x[2], r - 2)]; },
    u: [-PI, PI], v: [-PI, PI], meshU: [-PI, PI], meshV: [-PI, PI], n: [48, 24],
    uName: "angle around the axis", vName: "angle around the tube", angular: true, periodU: true, periodV: true, inside: () => true,
    note: "On the torus (tube radius 1 around a circle of radius 2) the outside is shaped like a ball, K = 1/3 on the outer equator, and the inside like a saddle, K = −1 on the inner equator. Positive and negative cancel: the total curvature ∬K dA over the whole torus is 0, as Gauss–Bonnet requires for a surface with one hole.",
  },
  {
    name: "catenoid", kind: "catenoid", formula: "x² + y² = cosh² z",
    F: (x) => x[0] * x[0] + x[1] * x[1] - cosh(x[2]) ** 2,
    grad: (x) => [2 * x[0], 2 * x[1], -sinh(2 * x[2])], hess: (x) => [[2, 0, 0], [0, 2, 0], [0, 0, -2 * cosh(2 * x[2])]],
    pt: (u, v) => [cosh(v) * cos(u), cosh(v) * sin(u), v], inv: (x) => [atan2(x[1], x[0]), x[2]],
    u: [-PI, PI], v: [-1.2, 1.2], meshU: [-PI, PI], meshV: [-1.2, 1.2], n: [40, 16],
    uName: "angle", vName: "height", angular: false, angularU: true, periodU: true,
    inside: (x) => Math.abs(x[2]) <= 1.2 + 1e-9,
    note: "The catenoid is the shape of a soap film between two rings. Its two principal curvatures are equal and opposite everywhere, ±1/cosh²z, so the mean curvature H is 0: a minimal surface. K = −1 at the waist and close to 0 near the rims.",
  },
];
export const SURFACE_OPTIONS = SURFACES.map((s) => s.name);
export function surface(name) {
  const s = SURFACES.find((x) => x.name === name);
  if (!s) throw new Error(`unknown surface: ${name}`);
  return s;
}

/** Parameter values (u, v) for the fractions a, b ∈ [0, 1] of the probe ranges. */
export const uvOf = (S, a, b) => [S.u[0] + a * (S.u[1] - S.u[0]), S.v[0] + b * (S.v[1] - S.v[0])];
/** Fractions of the probe ranges for parameter values (may be outside 0…1). */
export const fracOf = (S, uv) => [(uv[0] - S.u[0]) / (S.u[1] - S.u[0]), (uv[1] - S.v[0]) / (S.v[1] - S.v[0])];

export const normal = (S, x) => unit(mul(S.grad(x), -1));

/** Normal curvature of unit tangent w at x: wᵀ(Hess F)w / |∇F|. */
export const normalCurvature = (S, x, w) => quad(S.hess(x), w, w) / norm(S.grad(x));

/** The symmetric 2×2 eigen-decomposition [[a, b], [b, c]]: values big first, angle of the first (radians). */
export function sym2(a, b, c) {
  const m = (a + c) / 2, d = Math.hypot((a - c) / 2, b);
  const ang = d < 1e-12 ? 0 : 0.5 * atan2(2 * b, a - c);
  return { k1: m + d, k2: m - d, ang };
}

/**
 * Everything about the surface at parameters (u, v): point, normal, tangent
 * frame e1 (along u) and e2 (the v direction made perpendicular), the first
 * fundamental form E, F, G, the shape operator in the frame, principal
 * curvatures and directions, K and H.
 */
export function surfacePoint(S, u, v) {
  const x = S.pt(u, v), h = 1e-5;
  const xu = mul(sub(S.pt(u + h, v), S.pt(u - h, v)), 1 / (2 * h));
  const xv = mul(sub(S.pt(u, v + h), S.pt(u, v - h)), 1 / (2 * h));
  const n = normal(S, x);
  const e1 = unit(sub(xu, mul(n, dot(xu, n))));
  const e2 = unit(sub(sub(xv, mul(n, dot(xv, n))), mul(e1, dot(xv, e1))));
  const Hm = S.hess(x), g = norm(S.grad(x));
  const s11 = quad(Hm, e1, e1) / g, s12 = quad(Hm, e1, e2) / g, s22 = quad(Hm, e2, e2) / g;
  const eg = sym2(s11, s12, s22);
  const dir = (a) => add(mul(e1, cos(a)), mul(e2, sin(a)));
  return {
    x, n, e1, e2, xu, xv, E: dot(xu, xu), F: dot(xu, xv), G: dot(xv, xv),
    S: [[s11, s12], [s12, s22]], k1: eg.k1, k2: eg.k2, a1: eg.ang, a2: eg.ang + PI / 2,
    K: s11 * s22 - s12 * s12, H: (s11 + s22) / 2, dir,
  };
}

/** Normal curvature against the direction angle θ (radians from e1): Euler's formula. */
export const eulerCurve = (sp, th) => sp.k1 * cos(th - sp.a1) ** 2 + sp.k2 * sin(th - sp.a1) ** 2;

/** Gaussian curvature at a point of space on the surface (for colouring). */
export function gaussAt(S, x) {
  const n = normal(S, x);
  const t0 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = unit(sub(t0, mul(n, dot(t0, n)))), e2 = cross(n, e1);
  const Hm = S.hess(x), g = norm(S.grad(x));
  const a = quad(Hm, e1, e1) / g, b = quad(Hm, e1, e2) / g, c = quad(Hm, e2, e2) / g;
  return a * c - b * b;
}

/** Push a point back onto F = 0 along the gradient (Newton). */
function project(S, x) {
  for (let i = 0; i < 3; i++) {
    const g = S.grad(x), f = S.F(x), gg = dot(g, g);
    if (gg < 1e-14) break;
    x = sub(x, mul(g, f / gg));
  }
  return x;
}

/**
 * A geodesic from x in unit tangent direction w, traced for arc length L in
 * steps of ds: x″ = −(x′ᵀ(Hess F)x′ / |∇F|²) ∇F (RK4), then projected back onto
 * the surface. Stops early if it leaves the drawn piece. Returns points and
 * the length actually traced.
 */
export function geodesic(S, x, w, L, ds = 0.01) {
  const acc = (p, v) => { const g = S.grad(p); return mul(g, -quad(S.hess(p), v, v) / dot(g, g)); };
  const pts = [x];
  let p = x, v = unit(w), s = 0;
  const n = Math.round(L / ds);
  for (let i = 0; i < n; i++) {
    const k1x = v, k1v = acc(p, v);
    const k2x = add(v, mul(k1v, ds / 2)), k2v = acc(add(p, mul(k1x, ds / 2)), k2x);
    const k3x = add(v, mul(k2v, ds / 2)), k3v = acc(add(p, mul(k2x, ds / 2)), k3x);
    const k4x = add(v, mul(k3v, ds)), k4v = acc(add(p, mul(k3x, ds)), k4x);
    let q = add(p, mul(add(add(k1x, mul(k2x, 2)), add(mul(k3x, 2), k4x)), ds / 6));
    let vq = add(v, mul(add(add(k1v, mul(k2v, 2)), add(mul(k3v, 2), k4v)), ds / 6));
    q = project(S, q);
    const nq = normal(S, q);
    vq = unit(sub(vq, mul(nq, dot(vq, nq))));
    if (!S.inside(q)) break;
    p = q; v = vq; s += ds;
    pts.push(p);
  }
  return { pts, length: s, end: p, endDir: v };
}

/** Total curvature ∬ K dA over the drawn piece by the midpoint rule on an n × n grid of the mesh ranges. */
export function totalCurvature(S, n = 200) {
  let sum = 0;
  const du = (S.meshU[1] - S.meshU[0]) / n, dv = (S.meshV[1] - S.meshV[0]) / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const u = S.meshU[0] + (i + 0.5) * du, v = S.meshV[0] + (k + 0.5) * dv;
    const sp = surfacePoint(S, u, v);
    sum += sp.K * Math.sqrt(Math.max(0, sp.E * sp.G - sp.F * sp.F)) * du * dv;
  }
  return sum;
}
