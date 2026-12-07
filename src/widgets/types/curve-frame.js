// src/widgets/types/curve-frame.js
//
// `curve-frame` — a curve in space with its moving Frenet frame:
//
//   - the curve in a turnable 3D view with its shadow on the floor, the point
//     at the chosen fraction of the arc length, the tangent T, normal N and
//     binormal B, and the osculating circle (radius 1/κ);
//   - curvature κ and torsion τ against arc length s, and the speed |r′(t)|
//     against the parameter t.
//
// Params keys, in order: curve (select: CURVE_OPTIONS from ../sims/diffgeo.js),
// pos (range 0…1, the fraction of the length), azimuth, elevation (degrees).
// Also exports view3 and arrow, shared with surface-curvature.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import { CURVE_OPTIONS, curve, frenet, arcTable, tAtFraction, add, mul, sub, norm, dot } from "../sims/diffgeo.js";
import { project3 } from "./z-surface.js";
import { W, H3, HP, poly, drawPlot, mountShell } from "./green-common.js";

export const DEFAULT_PARAMS = [
  { key: "curve", label: "Curve", control: "select", options: CURVE_OPTIONS, default: "helix" },
  { key: "pos", label: "Position s/L along the curve", control: "range", min: 0, max: 1, step: 0.005, default: 0.25 },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -30 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 10, max: 85, step: 5, default: 25 },
];

/**
 * A 3D view fitted to a set of points: S(x) gives [screenX, screenY, depth]
 * (bigger depth is nearer). The scale depends only on the points' bounding
 * sphere, so turning does not zoom. box: { x, y, w, h } of the panel.
 */
export function view3(pts, azDeg, elDeg, box, margin = 30) {
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
  const c = lo.map((v, i) => (v + hi[i]) / 2);
  const R = Math.max(1e-9, ...pts.map((p) => norm(sub(p, c))));
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  const scale = Math.min(box.w - 2 * margin, box.h - 2 * margin) / (2 * R);
  const ox = box.x + box.w / 2, oy = box.y + box.h / 2 + 8;
  const S = (p) => {
    const q = project3(p[0] - c[0], p[1] - c[1], p[2] - c[2], az, el);
    return [ox + scale * q.u, oy - scale * q.v, q.depth];
  };
  return { S, c, R, lo, hi, scale };
}

/** An arrow from screen point a to b with a small head. */
export function arrow(p, g, a, b, cls) {
  p.add(g, "path", { d: poly([a, b]), class: cls });
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  if (l < 4) return;
  const ux = dx / l, uy = dy / l, s = 7;
  const h1 = [b[0] - s * ux + 0.5 * s * uy, b[1] - s * uy - 0.5 * s * ux];
  const h2 = [b[0] - s * ux - 0.5 * s * uy, b[1] - s * uy + 0.5 * s * ux];
  p.add(g, "path", { d: `${poly([h1, b, h2])}`, class: cls });
}

const f = (v) => sfmt(v, 3);
const vec = (a) => `(${a.map((x) => sfmt(x, 3)).join(", ")})`;
const SAMPLES = 600;

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  let c;
  try { c = curve(String(st.curve)); } catch { c = curve("helix"); }
  const tab = arcTable(c);
  const pos = Math.max(0, Math.min(1, Number(st.pos)));
  const t = tAtFraction(c, pos), s = pos * tab.length;
  const fr = frenet(c, t);
  const pts = [], alongS = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const fi = i / SAMPLES, ti = tAtFraction(c, fi), q = frenet(c, ti);
    pts.push(q.r);
    alongS.push({ s: fi * tab.length, t: ti, kappa: q.kappa, tau: q.tau, speed: q.speed });
  }
  const speedT = [];
  for (let i = 0; i <= 200; i++) { const ti = c.t[0] + (i / 200) * (c.t[1] - c.t[0]); speedT.push([ti, norm(c.d1(ti))]); }
  // The osculating circle is drawn only when its radius is under four times the
  // radius of the curve's bounding sphere (the same R as view3 uses).
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
  const ctr = lo.map((v, i) => (v + hi[i]) / 2);
  const R = Math.max(1e-9, ...pts.map((p) => norm(sub(p, ctr))));
  const oscFits = !!fr.N && 1 / fr.kappa < 4 * R;
  return { c, t, s, L: tab.length, pos, fr, pts, alongS, speedT, oscFits };
}

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { c, t, s, L, fr } = md;
  const straight = fr.kappa < 1e-9;
  return [
    { title: "The curve", text: `The ${c.name} is ${c.formula} for t from ${f(c.t[0])} to ${f(c.t[1])}. Its length is L = ${f(L)}. The point is at t = ${f(t)}, a distance s = ${f(s)} along the curve from its start.` },
    { title: "Speed and arc length", text: `Here the curve moves at speed |r′(t)| = ${f(fr.speed)} per unit of t (right panel). Arc length adds up the speed: s = ∫|r′(t)| dt. Measuring by s instead of t gives every curve speed 1.` },
    { title: "The tangent", text: `The blue arrow is the unit tangent T = r′/|r′| = ${vec(fr.T)}, the direction of travel.` },
    { title: "Curvature", text: straight ? "Here the tangent is not turning: the curvature is 0 and the normal is not defined." : `The curvature κ = |dT/ds| = |r′ × r″| / |r′|³ = ${f(fr.kappa)} is how fast T turns per unit length. The red arrow N = ${vec(fr.N)} points the way T is turning.` },
    { title: "The osculating circle", text: straight ? "With no curvature there is no osculating circle: the best-fitting circle has grown into a straight line." : `${md.oscFits ? "The amber circle" : "The osculating circle (too large to draw here)"} has radius 1/κ = ${f(1 / fr.kappa)} and centre r + N/κ. It is the circle that hugs the curve best at this point: same tangent, same curvature.` },
    { title: "The binormal", text: straight ? "The binormal B = T × N needs N, so it is not defined here either." : `The green arrow B = T × N = ${vec(fr.B)} is perpendicular to the plane of T and N, the osculating plane, in which the circle lies.` },
    { title: "Torsion", text: straight ? "Torsion needs a binormal, so it is not defined where κ = 0." : `The torsion τ = (r′ × r″)·r‴ / |r′ × r″|² = ${f(fr.tau)} is how fast the osculating plane twists about T as the point moves (middle panel). A curve with τ = 0 everywhere stays in one plane.` },
    { title: "What to notice", text: c.note },
  ];
}

export function readoutText(md) {
  const { c, t, s, L, fr } = md;
  const k = fr.kappa < 1e-9 ? "curvature κ = 0 (no N, B or circle)" : `curvature κ = ${f(fr.kappa)} (radius 1/κ = ${f(1 / fr.kappa)}), torsion τ = ${f(fr.tau)}, N = ${vec(fr.N)}, B = ${vec(fr.B)}`;
  return `${c.name}: t = ${f(t)}, s = ${f(s)} of L = ${f(L)}, point ${vec(fr.r)}, speed |r′(t)| = ${f(fr.speed)}. T = ${vec(fr.T)}, ${k}.`;
}

function draw(uid) {
  return (p, md, st, step) => {
    const { fr, pts } = md;
    const g = p.panel(0, 0, W, H3, step === 0 || step === 7);
    const V = view3(pts, Number(st.azimuth), Number(st.elevation), { x: 0, y: 34, w: W, h: H3 - 34 }, 34);
    const { S, lo, hi, R } = V;
    // The floor (bottom of the bounding box, a little below the curve) and the curve's shadow on it.
    const z0 = lo[2] - 0.15 * R;
    const fl = [[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]].map(([x, y]) => S([x, y, z0]));
    p.add(g, "path", { d: `${poly(fl)} Z`, class: "zs-floor" });
    p.add(g, "path", { d: poly(pts.map((q) => S([q[0], q[1], z0]))), class: "dg-shadow" });
    // The curve, far parts fainter.
    const sc = pts.map(S);
    const mid = S(V.c)[2];
    let back = "", front = "";
    for (let i = 1; i < sc.length; i++) {
      const seg = `M${sc[i - 1][0].toFixed(1)} ${sc[i - 1][1].toFixed(1)} L${sc[i][0].toFixed(1)} ${sc[i][1].toFixed(1)} `;
      if ((sc[i - 1][2] + sc[i][2]) / 2 < mid) back += seg; else front += seg;
    }
    if (back) p.add(g, "path", { d: back.trim(), class: "dg-curve dg-curve--back" });
    if (front) p.add(g, "path", { d: front.trim(), class: "dg-curve" });
    const r = fr.r, a = 0.32 * R;
    if (fr.N && step !== 0 && step !== 1) {
      const ctr = add(r, mul(fr.N, 1 / fr.kappa));
      if (md.oscFits && (step === -1 || step >= 4)) {
        const circ = [];
        for (let i = 0; i <= 96; i++) {
          const ph = (2 * Math.PI * i) / 96;
          circ.push(S(add(ctr, add(mul(fr.N, -Math.cos(ph) / fr.kappa), mul(fr.T, Math.sin(ph) / fr.kappa)))));
        }
        p.add(g, "path", { d: `${poly(circ)} Z`, class: `dg-osc${step === 4 ? " dg-osc--focus" : ""}` });
        const cc = S(ctr);
        p.add(g, "circle", { cx: cc[0].toFixed(1), cy: cc[1].toFixed(1), r: 3, class: "dg-osc-centre" });
      }
    }
    const P0 = S(r);
    if (step === -1 || step >= 2) arrow(p, g, P0, S(add(r, mul(fr.T, a))), "dg-vec dg-vec--T");
    if (fr.N && (step === -1 || step >= 3)) arrow(p, g, P0, S(add(r, mul(fr.N, a))), "dg-vec dg-vec--N");
    if (fr.B && (step === -1 || step >= 5)) arrow(p, g, P0, S(add(r, mul(fr.B, a))), "dg-vec dg-vec--B");
    const lab = (v, s, cls) => { if (!v) return; const q = S(add(r, mul(v, a * 1.18))); p.text(g, q[0], q[1] + 4, s, `sim-label ${cls}`); };
    if (step === -1 || step >= 2) lab(fr.T, "T", "dg-key--T");
    if (step === -1 || step >= 3) lab(fr.N, "N", "dg-key--N");
    if (step === -1 || step >= 5) lab(fr.B, "B", "dg-key--B");
    p.add(g, "circle", { cx: P0[0].toFixed(1), cy: P0[1].toFixed(1), r: 5, class: "zs-probe" });
    p.text(g, 12, 20, `${md.c.name}: ${md.c.formula}`, "sim-label", "start");
    p.text(g, 12, 38, "blue T: tangent · red N: normal · green B: binormal · amber: osculating circle", "sim-label zs-hint", "start");
    p.text(g, W - 12, H3 - 10, "drag to turn", "sim-label zs-hint", "end");

    const y = H3 + 10, w1 = 250, w2 = 250, w3 = W - w1 - w2 - 20;
    const kap = md.alongS.map((q) => [q.s, q.kappa]), tau = md.alongS.map((q) => [q.s, q.tau]);
    drawPlot(p, { x: 0, y, w: w1, h: HP, id: `cf-clip-${uid}-k`, title: "curvature κ", xr: [0, md.L], focus: step === 3 || step === 4,
      curves: [{ pts: kap, cls: "ct-curve ct-curve--0" }], marks: [{ x: md.s }], dots: [{ x: md.s, y: fr.kappa }], foot: "against arc length s" });
    drawPlot(p, { x: w1 + 10, y, w: w2, h: HP, id: `cf-clip-${uid}-t`, title: "torsion τ", xr: [0, md.L], focus: step === 5 || step === 6,
      curves: [{ pts: tau, cls: "ct-curve ct-curve--1" }], marks: [{ x: md.s }], dots: [{ x: md.s, y: fr.tau }], foot: "against arc length s", cap: 20 });
    drawPlot(p, { x: w1 + w2 + 20, y, w: w3, h: HP, id: `cf-clip-${uid}-v`, title: "speed |r′(t)|", xr: md.c.t, focus: step === 1,
      curves: [{ pts: md.speedT, cls: "ct-curve ct-curve--0" }], marks: [{ x: md.t }], dots: [{ x: md.t, y: fr.speed }], foot: "against the parameter t" });
  };
}

let uidCounter = 0;
registerWidget("curve-frame", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "A curve in space with its moving Frenet frame (tangent, normal, binormal) and osculating circle, and plots of curvature and torsion against arc length and of the speed against the parameter",
  idle: "Press Next step ▶ to build the moving frame one idea at a time.",
  playLabel: "Move along ▶",
  play: (s) => ({ key: "pos", start: Number(s.pos) >= 0.999 ? 0 : Number(s.pos), next: (v) => (v >= 1 - 1e-9 ? null : Math.min(1, Math.round((v + 0.005) * 1000) / 1000)) }),
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
