// src/widgets/sims/complex.js
//
// The maths behind the `complex-map` and `contour-3d` widgets (Math › Complex
// Analysis). Pure functions, no DOM, so the tests can check them against closed
// forms: every residue listed here is compared with a numerical contour
// integral round a small circle.
//
// A complex number is [re, im].

export const Z = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
  div: (a, b) => {
    const d = b[0] * b[0] + b[1] * b[1];
    return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
  },
  scale: (a, k) => [a[0] * k, a[1] * k],
  conj: (a) => [a[0], -a[1]],
  abs: (a) => Math.hypot(a[0], a[1]),
  arg: (a) => Math.atan2(a[1], a[0]),
  polar: (r, t) => [r * Math.cos(t), r * Math.sin(t)],
  exp: (a) => Z.polar(Math.exp(a[0]), a[1]),
  log: (a) => [Math.log(Math.hypot(a[0], a[1])), Math.atan2(a[1], a[0])],
  sqrt: (a) => Z.polar(Math.sqrt(Math.hypot(a[0], a[1])), Math.atan2(a[1], a[0]) / 2),
  sin: (a) => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])],
  cos: (a) => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])],
  pow: (a, n) => {
    let out = [1, 0];
    for (let i = 0; i < Math.abs(n); i++) out = Z.mul(out, a);
    return n < 0 ? Z.div([1, 0], out) : out;
  },
};
const ONE = [1, 0];
const I = [0, 1];
const minus = (z, p) => [z[0] - p[0], z[1] - p[1]];

// ---------------------------------------------------------------------------
// The map viewer: w = f(z).
// ---------------------------------------------------------------------------

/**
 * The functions the `complex-map` widget can draw. `f` maps z to w, `df` is the
 * exact derivative (null where f is not analytic), `wview` the half-width of the
 * w-plane window, `cut` marks a branch cut along the negative real axis, and
 * `note` is one sentence on what to look for.
 */
export const MAP_FUNCS = [
  { name: "z²", eq: "w = z²", f: (z) => Z.mul(z, z), df: (z) => Z.scale(z, 2), wview: 4, note: "Angles double and lengths square: the right-angle crossings of the grid stay right angles everywhere except at z = 0, where f′ = 0." },
  { name: "z³", eq: "w = z³", f: (z) => Z.pow(z, 3), df: (z) => Z.scale(Z.mul(z, z), 3), wview: 8, note: "Angles triple. At z = 0, f′ = 0 and the map is not conformal." },
  { name: "1/z", eq: "w = 1/z", f: (z) => Z.div(ONE, z), df: (z) => Z.scale(Z.div(ONE, Z.mul(z, z)), -1), wview: 4, singular: [[0, 0]], note: "Inversion: the inside of the unit circle goes outside, and z = 0 is a pole, sent to infinity." },
  { name: "eᶻ", eq: "w = eᶻ", f: (z) => Z.exp(z), df: (z) => Z.exp(z), wview: 8, note: "Vertical lines wrap onto circles and horizontal lines onto rays: a rectangular grid becomes a polar one." },
  { name: "sin z", eq: "w = sin z", f: (z) => Z.sin(z), df: (z) => Z.cos(z), wview: 4, note: "Near z = 0, sin z ≈ z, so the grid is barely changed; farther out, f′ = cos z shrinks to zero at z = ±π/2 ≈ ±1.57, where the map folds the grid." },
  { name: "Möbius (z − 1)/(z + 1)", eq: "w = (z − 1)/(z + 1)", f: (z) => Z.div(minus(z, [1, 0]), Z.add(z, ONE)), df: (z) => Z.div([2, 0], Z.mul(Z.add(z, ONE), Z.add(z, ONE))), wview: 4, singular: [[-1, 0]], note: "A Möbius map sends circles and lines to circles and lines. Here the imaginary axis goes to the unit circle and the right half-plane to the inside of the unit disc." },
  { name: "√z (principal)", eq: "w = √z", f: (z) => Z.sqrt(z), df: (z) => Z.div([0.5, 0], Z.sqrt(z)), wview: 2, cut: true, singular: [[0, 0]], note: "Angles halve. The principal branch is cut along the negative real axis; paths that cross it jump to the other side." },
  { name: "log z (principal)", eq: "w = Log z", f: (z) => Z.log(z), df: (z) => Z.div(ONE, z), wview: 4, cut: true, singular: [[0, 0]], note: "Circles about 0 become vertical lines and rays become horizontal lines: a polar grid becomes a rectangular one. The cut is along the negative real axis." },
  { name: "Joukowski z + 1/z", eq: "w = z + 1/z", f: (z) => Z.add(z, Z.div(ONE, z)), df: (z) => Z.sub(ONE, Z.div(ONE, Z.mul(z, z))), wview: 4, singular: [[0, 0]], note: "The unit circle is flattened onto the segment from −2 to 2; circles of other sizes become ellipses. f′ = 0 at z = ±1." },
  { name: "z̄ (not analytic)", eq: "w = z̄", f: (z) => Z.conj(z), df: null, wview: 2.5, note: "A mirror image: lengths are kept but angles are reversed, so it is not conformal in the complex sense and has no derivative." },
  { name: "z·|z| (not analytic)", eq: "w = z|z|", f: (z) => Z.scale(z, Z.abs(z)), df: null, wview: 4, note: "Rays are kept and circles are kept, but the stretch along a ray is twice the stretch round a circle, so squares become longer than they are wide." },
];
export const MAP_OPTIONS = MAP_FUNCS.map((m) => m.name);
export const GRID_OPTIONS = ["square grid", "polar grid"];
export const WASH_OPTIONS = ["colour wash on", "colour wash off"];

export function mapFunc(name) {
  return MAP_FUNCS.find((m) => m.name === name) ?? MAP_FUNCS[0];
}

/** Limit on |w| beyond which a point is treated as "at infinity" and not drawn. */
export const W_CLIP = 60;

/**
 * The Jacobian [[u_x, u_y], [v_x, v_y]] of w = u + iv at z, by central
 * differences. For an analytic f it is |f′|·(a rotation): u_x = v_y, u_y = −v_x.
 */
export function jacobian(m, z, h = 1e-5) {
  const a = m.f([z[0] + h, z[1]]), b = m.f([z[0] - h, z[1]]);
  const c = m.f([z[0], z[1] + h]), d = m.f([z[0], z[1] - h]);
  return [
    [(a[0] - b[0]) / (2 * h), (c[0] - d[0]) / (2 * h)],
    [(a[1] - b[1]) / (2 * h), (c[1] - d[1]) / (2 * h)],
  ];
}

/** Singular values (large, small) of a 2×2 matrix. Equal when f is conformal. */
export function singularValues(J) {
  const a = J[0][0], b = J[0][1], c = J[1][0], d = J[1][1];
  const s1 = a * a + b * b + c * c + d * d;
  const det = a * d - b * c;
  const disc = Math.sqrt(Math.max(0, s1 * s1 - 4 * det * det));
  return [Math.sqrt((s1 + disc) / 2), Math.sqrt(Math.max(0, (s1 - disc) / 2))];
}

/** Everything the readout of the map viewer needs at the probe. */
export function probeInfo(m, z) {
  const w = m.f(z);
  const J = jacobian(m, z);
  const [s1, s2] = singularValues(J);
  const d = m.df ? m.df(z) : null;
  return {
    z, w, J, s1, s2,
    ratio: s2 > 1e-12 ? s1 / s2 : Infinity,
    cr: [J[0][0] - J[1][1], J[0][1] + J[1][0]], // both 0 when Cauchy–Riemann holds
    d,
    scale: d ? Z.abs(d) : Math.sqrt(Math.abs(J[0][0] * J[1][1] - J[0][1] * J[1][0])),
    turn: d ? Z.arg(d) : null,
  };
}

/** Hue (0–360) of the colour wash from the argument of w; lightness bands from log₂|w|. */
export function washColour(w) {
  if (!Number.isFinite(w[0]) || !Number.isFinite(w[1])) return null;
  const hue = ((Z.arg(w) * 180) / Math.PI + 360) % 360;
  const r = Z.abs(w);
  if (r === 0) return { hue, light: 100 };
  const band = Math.log2(r) - Math.floor(Math.log2(r)); // 0…1, one band per doubling of |w|
  return { hue, light: 42 + 24 * band };
}

/** Polylines of the input grid, as arrays of [x, y] in the z-plane. */
export function gridLines(kind, half = 2) {
  const lines = [];
  const N = 120;
  if (kind === "polar grid") {
    for (const r of [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].filter((v) => v <= half + 1e-9)) {
      const pts = [];
      for (let k = 0; k <= N; k++) pts.push(Z.polar(r, (2 * Math.PI * k) / N));
      lines.push({ pts, kind: "circle" });
    }
    for (let a = 0; a < 360; a += 15) {
      const pts = [];
      for (let k = 0; k <= 60; k++) pts.push(Z.polar((half * k) / 60, (a * Math.PI) / 180));
      lines.push({ pts, kind: "ray" });
    }
  } else {
    for (let v = -half; v <= half + 1e-9; v += 0.25) {
      const h = [], w = [];
      for (let k = 0; k <= N; k++) { const s = -half + (2 * half * k) / N; h.push([s, v]); w.push([v, s]); }
      lines.push({ pts: h, kind: "horizontal" }, { pts: w, kind: "vertical" });
    }
  }
  return lines;
}

/**
 * Image of a polyline, split into drawable runs: points with |w| above W_CLIP
 * or not finite are dropped, and a run is cut where the segment crosses the
 * negative real axis of the z-plane for a function with a branch cut.
 */
export function mapPolyline(m, pts) {
  const runs = [];
  let run = [];
  let prev = null;
  for (const z of pts) {
    const w = m.f(z);
    const bad = !Number.isFinite(w[0]) || !Number.isFinite(w[1]) || Z.abs(w) > W_CLIP;
    const crossed = m.cut && prev && prev[0] < 0 && z[0] < 0 && (prev[1] >= 0) !== (z[1] >= 0);
    if (bad || crossed) {
      if (run.length > 1) runs.push(run);
      run = [];
      if (bad) { prev = z; continue; }
    }
    run.push(w);
    prev = z;
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

/** The corners of a small square (side s) about z, and their images, for the probe. */
export function probeSquare(m, z, s = 0.3, n = 8) {
  const h = s / 2, pts = [];
  const side = (a, b) => { for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); };
  const c = [[z[0] - h, z[1] - h], [z[0] + h, z[1] - h], [z[0] + h, z[1] + h], [z[0] - h, z[1] + h]];
  for (let i = 0; i < 4; i++) side(c[i], c[(i + 1) % 4]);
  pts.push(c[0]);
  return { z: pts, w: pts.map((p) => m.f(p)) };
}

// ---------------------------------------------------------------------------
// The contour viewer: ∮ f(z) dz round a circle.
// ---------------------------------------------------------------------------

/**
 * The functions of the `contour-3d` widget. Each has its `poles` with order and
 * exact residue, so the residue theorem can be shown against the numerical
 * integral. `f` must return [Infinity, 0] (not NaN) at a pole.
 */
const pole = (at, order, res) => ({ at, order, res });
const safe = (g) => (z) => {
  const w = g(z);
  return Number.isFinite(w[0]) && Number.isFinite(w[1]) ? w : [Infinity, 0];
};
const sq = (z) => Z.mul(z, z);
const rootOfUnity = (k) => Z.polar(1, (Math.PI * (2 * k + 1)) / 4); // the four roots of z⁴ = −1

export const CONTOUR_FUNCS = [
  { name: "1/z", eq: "f(z) = 1/z", f: safe((z) => Z.div(ONE, z)), poles: [pole([0, 0], 1, [1, 0])], note: "A single simple pole at 0 with residue 1." },
  { name: "1/z²", eq: "f(z) = 1/z²", f: safe((z) => Z.div(ONE, sq(z))), poles: [pole([0, 0], 2, [0, 0])], note: "A double pole at 0, but the residue is 0: the integral is zero for any circle." },
  { name: "eᶻ/z", eq: "f(z) = eᶻ/z", f: safe((z) => Z.div(Z.exp(z), z)), poles: [pole([0, 0], 1, [1, 0])], note: "The pole at 0 has residue e⁰ = 1: Cauchy's integral formula for the value of eᶻ at 0." },
  { name: "1/(z² + 1)", eq: "f(z) = 1/(z² + 1)", f: safe((z) => Z.div(ONE, Z.add(sq(z), ONE))), poles: [pole([0, 1], 1, [0, -0.5]), pole([0, -1], 1, [0, 0.5])], note: "Simple poles at ±i with residues ∓i/2: each is 1/(derivative of the denominator) = 1/(2z) at the pole." },
  { name: "1/(z² − 1)", eq: "f(z) = 1/(z² − 1)", f: safe((z) => Z.div(ONE, Z.sub(sq(z), ONE))), poles: [pole([1, 0], 1, [0.5, 0]), pole([-1, 0], 1, [-0.5, 0])], note: "Simple poles at ±1 with residues ±½. A circle round both has total residue 0." },
  { name: "1/(z² + 2z + 2)", eq: "f(z) = 1/(z² + 2z + 2)", f: safe((z) => Z.div(ONE, Z.add(Z.add(sq(z), Z.scale(z, 2)), [2, 0]))), poles: [pole([-1, 1], 1, [0, -0.5]), pole([-1, -1], 1, [0, 0.5])], note: "The denominator is (z + 1)² + 1, so the poles are −1 ± i, with residues ∓i/2." },
  { name: "1/(z(z − 1)(z − 2))", eq: "f(z) = 1/(z(z − 1)(z − 2))", f: safe((z) => Z.div(ONE, Z.mul(Z.mul(z, minus(z, [1, 0])), minus(z, [2, 0])))), poles: [pole([0, 0], 1, [0.5, 0]), pole([1, 0], 1, [-1, 0]), pole([2, 0], 1, [0.5, 0])], note: "Three simple poles with residues ½, −1 and ½; they add to 0, as they must for a function that falls like 1/z³." },
  { name: "1/(z⁴ + 1)", eq: "f(z) = 1/(z⁴ + 1)", f: safe((z) => Z.div(ONE, Z.add(Z.mul(sq(z), sq(z)), ONE))), poles: [0, 1, 2, 3].map((k) => { const p = rootOfUnity(k); return pole(p, 1, Z.scale(p, -0.25)); }), note: "Four simple poles on the unit circle, at the angles 45°, 135°, 225° and 315°, each with residue −p/4." },
  { name: "eᶻ/(z − 1)²", eq: "f(z) = eᶻ/(z − 1)²", f: safe((z) => Z.div(Z.exp(z), sq(minus(z, [1, 0])))), poles: [pole([1, 0], 2, [Math.E, 0])], note: "A double pole at 1: the residue is the derivative of eᶻ there, e = 2.718…" },
  { name: "sin z / z", eq: "f(z) = sin z / z", f: safe((z) => (Math.hypot(z[0], z[1]) < 1e-12 ? [1, 0] : Z.div(Z.sin(z), z))), poles: [], note: "No pole: sin z / z → 1 at z = 0, so the singularity can be removed and every closed contour integrates to 0." },
  { name: "eᶻ/((z + 1)(z + 2))", eq: "f(z) = eᶻ/((z + 1)(z + 2))", f: safe((z) => Z.div(Z.exp(z), Z.mul(Z.add(z, ONE), Z.add(z, [2, 0])))), poles: [pole([-1, 0], 1, [Math.exp(-1), 0]), pole([-2, 0], 1, [-Math.exp(-2), 0])], note: "The inverse Laplace integrand F(s)eˢᵗ at t = 1 for F(s) = 1/((s + 1)(s + 2)): the residues add to e⁻¹ − e⁻² = 0.2325, the value of e⁻ᵗ − e⁻²ᵗ at t = 1." },
  { name: "z³/(z − ½)", eq: "f(z) = z³/(z − ½)", f: safe((z) => Z.div(Z.pow(z, 3), minus(z, [0.5, 0]))), poles: [pole([0.5, 0], 1, [0.125, 0])], note: "The inverse z-transform integrand X(z)zⁿ⁻¹ for X(z) = z/(z − ½) at n = 3: the residue is (½)³ = 0.125, the sample x[3]." },
];
export const CONTOUR_OPTIONS = CONTOUR_FUNCS.map((c) => c.name);
export const DIR_OPTIONS = ["anticlockwise", "clockwise"];

export function contourFunc(name) {
  return CONTOUR_FUNCS.find((c) => c.name === name) ?? CONTOUR_FUNCS[0];
}

/** Half-width of the square of the plane the 3D surface covers. */
export const CEXTENT = 2.5;
/** Heights: log₁₀|f| from −1.5 to 1.5 maps to 0…1. */
export const LOG_LO = -1.5, LOG_HI = 1.5;
/** Surface height 0…1 at z (poles reach 1). */
export function heightOf(c, z) {
  const w = c.f(z);
  const a = Z.abs(w);
  if (!Number.isFinite(a)) return 1;
  if (a <= 0) return 0;
  return Math.max(0, Math.min(1, (Math.log10(a) - LOG_LO) / (LOG_HI - LOG_LO)));
}

/** The circle z(t) = centre + ρe^(±it), t in radians. */
export function circlePoint(centre, rho, ccw, t) {
  return [centre[0] + rho * Math.cos(ccw ? t : -t), centre[1] + rho * Math.sin(ccw ? t : -t)];
}
/** z′(t) for the same circle. */
export function circleVelocity(rho, ccw, t) {
  const s = ccw ? 1 : -1;
  return [-s * rho * Math.sin(ccw ? t : -t), s * rho * Math.cos(ccw ? t : -t)];
}

/** The poles of f strictly inside the circle. */
export function polesInside(c, centre, rho) {
  return c.poles.filter((p) => Math.hypot(p.at[0] - centre[0], p.at[1] - centre[1]) < rho);
}
/** Smallest distance from a pole to the circle itself (0 means the contour runs through it). */
export function clearance(c, centre, rho) {
  if (!c.poles.length) return Infinity;
  return Math.min(...c.poles.map((p) => Math.abs(Math.hypot(p.at[0] - centre[0], p.at[1] - centre[1]) - rho)));
}

/**
 * The integrand f(z(t))·z′(t) at N+1 points t = 2πk/N, and the running value of
 * (1/2πi)∫₀ᵗ f dz (trapezoid rule). The last running value is (1/2πi)∮ f dz.
 */
export function contourRun(c, centre, rho, ccw, N = 720) {
  const t = [], integrand = [], running = [];
  let acc = [0, 0];
  let prev = null;
  const h = (2 * Math.PI) / N;
  for (let k = 0; k <= N; k++) {
    const tk = k * h;
    const z = circlePoint(centre, rho, ccw, tk);
    const g = Z.mul(c.f(z), circleVelocity(rho, ccw, tk));
    t.push(tk);
    integrand.push(g);
    if (prev) acc = Z.add(acc, Z.scale(Z.add(prev, g), h / 2));
    prev = g;
    // (1/2πi)·acc = acc·(−i)/(2π)
    running.push([acc[1] / (2 * Math.PI), -acc[0] / (2 * Math.PI)]);
  }
  return { t, integrand, running, total: running[N] };
}

/**
 * contourRun with N + 1 output points, but integrated on a finer mesh when a
 * pole lies close to the circle. The trapezoid rule on a circle converges like
 * (1 − d/ρ)^N for a pole at distance d from it, so N = 360 is badly wrong when
 * d is a few hundredths (a total of 1.21 for 1/z where the answer is 1). The fine
 * mesh has at least 40ρ/d points, a multiple of N, and is sampled back to N.
 */
export function contourRunAccurate(c, centre, rho, ccw, N = 360) {
  const d = clearance(c, centre, rho);
  const k = Number.isFinite(d) && d > 0 ? Math.min(200, Math.max(1, Math.ceil((40 * rho) / d / N))) : 1;
  if (k === 1) return contourRun(c, centre, rho, ccw, N);
  const fine = contourRun(c, centre, rho, ccw, N * k);
  const pick = (list) => list.filter((_, j) => j % k === 0);
  const t = pick(fine.t), integrand = pick(fine.integrand), running = pick(fine.running);
  return { t, integrand, running, total: running[N] };
}

/** Σ Res over the poles inside, times −1 for a clockwise circle. */
export function residueSum(c, centre, rho, ccw) {
  let s = [0, 0];
  for (const p of polesInside(c, centre, rho)) s = Z.add(s, p.res);
  return ccw ? s : Z.scale(s, -1);
}

/** The most extreme |integrand| along the run, for scaling the panel. */
export function peak(list) {
  let m = 1e-9;
  for (const g of list) m = Math.max(m, Math.abs(g[0]), Math.abs(g[1]));
  return m;
}
