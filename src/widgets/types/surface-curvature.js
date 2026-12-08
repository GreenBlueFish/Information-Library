// src/widgets/types/surface-curvature.js
//
// `surface-curvature` — how a surface bends at a point:
//
//   - the surface in a turnable 3D view, coloured by Gaussian curvature K
//     (blue negative, teal zero, amber positive), with the point, its normal n,
//     the chosen tangent direction, the two principal directions and the
//     geodesic leaving in the chosen direction;
//   - the chart (u, v) coloured the same way, with the point and the
//     geodesic's track; the normal curvature κₙ against the direction θ
//     (Euler's formula); and the shape operator acting on unit directions.
//
// Params keys, in order: surface (select: SURFACE_OPTIONS from
// ../sims/diffgeo.js), a, b (range 0…1: the point as fractions of the chart),
// theta (range, degrees from the u direction), length (geodesic length),
// azimuth, elevation (degrees). No config.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import { SURFACE_OPTIONS, surface, uvOf, fracOf, surfacePoint, eulerCurve, gaussAt, normal, geodesic, add, mul, sub, dot, norm } from "../sims/diffgeo.js";
import { W, H3, HP, poly, drawPlot, mountShell } from "./green-common.js";
import { view3, arrow } from "./curve-frame.js";

export const DEFAULT_PARAMS = [
  { key: "surface", label: "Surface", control: "select", options: SURFACE_OPTIONS, default: "torus" },
  { key: "a", label: "Point u (0 to 1 across the chart)", control: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
  { key: "b", label: "Point v (0 to 1 up the chart)", control: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
  { key: "theta", label: "Direction θ (degrees)", control: "range", min: 0, max: 355, step: 5, default: 30 },
  { key: "length", label: "Geodesic length", control: "range", min: 0, max: 12, step: 0.1, default: 3 },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -30 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 10, max: 85, step: 5, default: 35 },
];

const RAD = Math.PI / 180;
const f = (v) => sfmt(v, 3);
const vec = (a) => `(${a.map((x) => sfmt(x, 3)).join(", ")})`;
const deg = (r) => `${sfmt(r / RAD, 1)}°`;
/** Principal angle in degrees, folded into [0, 180). */
const fold = (r) => { let d = (r / RAD) % 180; if (d < 0) d += 180; if (d > 179.95) d = 0; return d; };

/** The coordinate values as text: angles in degrees. */
export function coordText(S, uv) {
  const u = S.angular || S.angularU ? deg(uv[0]) : f(uv[0]);
  const v = S.angular ? deg(uv[1]) : f(uv[1]);
  return `${S.uName} = ${u}, ${S.vName} = ${v}`;
}

/** The kind of point, from the principal curvatures. */
export function pointKind(sp) {
  const z = (v) => Math.abs(v) < 1e-9;
  if (z(sp.k1) && z(sp.k2)) return "a flat (planar) point: the shape operator is zero";
  if (z(sp.K)) return "a parabolic point: K = 0 with one direction bending and the other not";
  if (sp.K > 0) return Math.abs(sp.k1 - sp.k2) < 1e-9 ? "an umbilic, elliptic point: it bends the same way in every direction, like a ball" : "an elliptic point: it bends the same way in every direction, like a bowl";
  return "a hyperbolic point: it bends up in some directions and down in others, like a saddle";
}

// The mesh of each surface (points, normals and K at the quad centres), computed once.
const meshCache = new Map();
function mesh(S) {
  if (meshCache.has(S.name)) return meshCache.get(S.name);
  const [nu, nv] = S.n, pts = [];
  for (let i = 0; i <= nu; i++) {
    const row = [];
    for (let k = 0; k <= nv; k++) row.push(S.pt(S.meshU[0] + (i / nu) * (S.meshU[1] - S.meshU[0]), S.meshV[0] + (k / nv) * (S.meshV[1] - S.meshV[0])));
    pts.push(row);
  }
  const quads = [];
  for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) {
    const c = S.pt(S.meshU[0] + ((i + 0.5) / nu) * (S.meshU[1] - S.meshU[0]), S.meshV[0] + ((k + 0.5) / nv) * (S.meshV[1] - S.meshV[0]));
    quads.push({ corners: [pts[i][k], pts[i + 1][k], pts[i + 1][k + 1], pts[i][k + 1]], c, n: normal(S, c), K: gaussAt(S, c) });
  }
  const all = pts.flat();
  const m = { quads, all };
  meshCache.set(S.name, m);
  return m;
}

/** Colour band 0…9 for a Gaussian curvature: 0–3 negative, 4 zero, 5–9 positive. */
export function bandOf(K) {
  if (Math.abs(K) < 1e-6) return 4;
  const t = Math.tanh(Math.abs(K) / 0.5);
  return K < 0 ? 3 - Math.min(3, Math.floor(4 * t)) : 5 + Math.min(4, Math.floor(5 * t));
}

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  let S;
  try { S = surface(String(st.surface)); } catch { S = surface("torus"); }
  const a = Math.max(0, Math.min(1, Number(st.a))), b = Math.max(0, Math.min(1, Number(st.b)));
  const uv = uvOf(S, a, b);
  const sp = surfacePoint(S, uv[0], uv[1]);
  const th = Number(st.theta) * RAD, w = sp.dir(th);
  const kn = eulerCurve(sp, th);
  const L = Math.max(0, Number(st.length));
  const geo = L > 0 ? geodesic(S, sp.x, w, L) : { pts: [sp.x], length: 0, end: sp.x };
  const track = geo.pts.map((q) => fracOf(S, S.inv(q)));
  return { S, a, b, uv, sp, th, w, kn, L, geo, track, stopped: L > 0 && geo.length < L - 0.011 };
}

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { S, uv, sp, th, kn, geo, L } = md;
  const umb = Math.abs(sp.k1 - sp.k2) < 1e-9;
  const t1 = fold(sp.a1), t2 = fold(sp.a2);
  const principal = umb
    ? `Here κₙ = ${f(sp.k1)} in every direction: the point is an umbilic and every direction is principal, κ₁ = κ₂ = ${f(sp.k1)}.`
    : `Its largest value is κ₁ = ${f(sp.k1)} at θ = ${sfmt(t1, 1)}° and its smallest κ₂ = ${f(sp.k2)} at θ = ${sfmt(t2, 1)}°, at right angles. In between it follows Euler's formula κₙ = κ₁ cos²(θ − θ₁) + κ₂ sin²(θ − θ₁).`;
  const geoText = L <= 0
    ? "Set Geodesic length above 0, or press Grow geodesic ▶, to trace the geodesic leaving in direction θ."
    : `The red path is the geodesic leaving in direction θ, traced for length ${f(geo.length)}${md.stopped ? " (it stops where it runs off the piece drawn)" : ""}. Within the surface it never turns: its acceleration points straight along the normal, so it is the straightest path the surface allows.`;
  return [
    { title: "The surface and its chart", text: `The ${S.name}, ${S.formula}. Each point has two coordinates, ${S.uName} and ${S.vName}; the bottom left panel is that chart. The point is at ${coordText(S, uv)}, which is ${vec(sp.x)} in space.` },
    { title: "Measuring on the surface", text: `A small step (du, dv) in the chart has length ds with ds² = E du² + 2F du dv + G dv². Here E = ${f(sp.E)}, F = ${f(sp.F)}, G = ${f(sp.G)}: the first fundamental form, which gives lengths, angles and areas without leaving the surface.` },
    { title: "Bending in one direction", text: `Head off in direction θ = ${sfmt(Number(th / RAD), 1)}° (red arrow, measured from the direction in which ${S.uName} increases). The surface bends towards the normal n (violet arrow) at the rate κₙ = ${f(kn)}, the normal curvature: the curvature of the slice through n and that direction.` },
    { title: "Turning the direction", text: `As θ turns, κₙ traces the middle panel. ${principal}` },
    { title: "The shape operator", text: `The right panel shows the shape operator, here the symmetric matrix (${f(sp.S[0][0])}, ${f(sp.S[0][1])}; ${f(sp.S[1][0])}, ${f(sp.S[1][1])}) in the frame of the u direction and the one at right angles to it. It takes a unit direction to the rate at which the normal tips. Its eigenvalues are κ₁ and κ₂ and its eigenvectors are the principal directions (blue and amber lines).` },
    { title: "Gaussian and mean curvature", text: `K = κ₁κ₂ = ${f(sp.K)} and H = (κ₁ + κ₂)/2 = ${f(sp.H)}. This is ${pointKind(sp)}. The colours show K everywhere: blue negative, teal zero, amber positive.` },
    { title: "Geodesics", text: geoText },
    { title: "What to notice", text: S.note },
  ];
}

export function readoutText(md) {
  const { S, uv, sp, th, kn, geo, L } = md;
  const g = L <= 0 ? "No geodesic traced." : `Geodesic traced for ${f(geo.length)}${md.stopped ? " (stopped at the edge)" : ""}, ending at ${vec(geo.end)}.`;
  return `${S.name} at ${coordText(S, uv)}: point ${vec(sp.x)}, normal ${vec(sp.n)}. E = ${f(sp.E)}, F = ${f(sp.F)}, G = ${f(sp.G)}. κ₁ = ${f(sp.k1)}, κ₂ = ${f(sp.k2)}, K = ${f(sp.K)}, H = ${f(sp.H)}. Direction θ = ${sfmt(th / RAD, 1)}°: κₙ = ${f(kn)}. ${g}`;
}

function drawChart(p, md, x, y, w, h, uid, focus) {
  const g = p.panel(x, y, w, h, focus);
  const { S } = md;
  p.text(g, x + w / 2, y + 16, "the chart (u, v), coloured by K");
  const side = Math.min(w - 70, h - 76), left = x + (w - side) / 2 + 10, top = y + 24;
  const X = (a) => left + a * side, Y = (b) => top + (1 - b) * side;
  p.add(g, "rect", { x: left, y: top, width: side, height: side, class: "zs-frame" });
  const n = 24;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const uv = uvOf(S, (i + 0.5) / n, (k + 0.5) / n);
    const K = gaussAt(S, S.pt(uv[0], uv[1]));
    p.add(g, "rect", { x: X(i / n).toFixed(1), y: Y((k + 1) / n).toFixed(1), width: (side / n + 0.4).toFixed(1), height: (side / n + 0.4).toFixed(1), class: `dg-cell zs-band-${bandOf(K)}` });
  }
  p.add(g, "rect", { x: left, y: top, width: side, height: side, class: "dg-edge" });
  const clip = p.add(g, "clipPath", { id: `sc-clip-${uid}-c` });
  p.add(clip, "rect", { x: left, y: top, width: side, height: side });
  const body = p.add(g, "g", { "clip-path": `url(#sc-clip-${uid}-c)` });
  if (md.track.length > 1) {
    let d = "", prev = null;
    for (const q of md.track) {
      const jump = prev && (Math.abs(q[0] - prev[0]) > 0.5 || Math.abs(q[1] - prev[1]) > 0.5);
      d += `${!prev || jump ? "M" : "L"}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)} `;
      prev = q;
    }
    p.add(body, "path", { d: d.trim(), class: "dg-geo" });
  }
  p.add(body, "circle", { cx: X(md.a).toFixed(1), cy: Y(md.b).toFixed(1), r: 4.5, class: "zs-probe" });
  const ends = (r, ang) => (ang ? [`${sfmt(r[0] / RAD, 0)}°`, `${sfmt(r[1] / RAD, 0)}°`] : [sfmt(r[0], 2), sfmt(r[1], 2)]);
  const [u0, u1] = ends(S.u, S.angular || S.angularU), [v0, v1] = ends(S.v, S.angular);
  p.text(g, left, top + side + 12, u0, "sim-label zs-hint", "start");
  p.text(g, left + side, top + side + 12, u1, "sim-label zs-hint", "end");
  p.text(g, left - 3, top + side, v0, "sim-label zs-hint", "end");
  p.text(g, left - 3, top + 8, v1, "sim-label zs-hint", "end");
  p.text(g, x + w / 2, top + side + 12, "u →", "sim-label zs-hint");
  p.text(g, x + w / 2, y + h - 18, `u: ${S.uName}`, "sim-label zs-hint");
  p.text(g, x + w / 2, y + h - 5, `v: ${S.vName}`, "sim-label zs-hint");
}

function drawShape(p, md, x, y, w, h, focus) {
  const g = p.panel(x, y, w, h, focus);
  const { sp, th } = md;
  p.text(g, x + w / 2, y + 16, "shape operator on unit directions");
  const cx = x + w / 2, cy = y + 26 + (h - 80) / 2;
  const m = Math.max(1, Math.abs(sp.k1), Math.abs(sp.k2));
  const r = (Math.min(w - 40, h - 80) / 2) / m;
  const T = (v) => [cx + r * v[0], cy - r * v[1]];
  const ring = [], img = [];
  for (let i = 0; i <= 96; i++) {
    const ph = (2 * Math.PI * i) / 96, c = Math.cos(ph), s = Math.sin(ph);
    ring.push(T([c, s]));
    img.push(T([sp.S[0][0] * c + sp.S[0][1] * s, sp.S[1][0] * c + sp.S[1][1] * s]));
  }
  p.add(g, "path", { d: `M${cx - r * m} ${cy} H${cx + r * m} M${cx} ${cy - r * m} V${cy + r * m}`, class: "zs-grid" });
  p.add(g, "path", { d: `${poly(ring)} Z`, class: "dg-ring" });
  p.add(g, "path", { d: `${poly(img)} Z`, class: "dg-image" });
  for (const [ang, cls] of [[sp.a1, "dg-pdir dg-pdir--1"], [sp.a2, "dg-pdir dg-pdir--2"]]) {
    const e = [Math.cos(ang) * m * 1.05, Math.sin(ang) * m * 1.05];
    p.add(g, "path", { d: poly([T(e), T([-e[0], -e[1]])]), class: cls });
  }
  const wv = [Math.cos(th), Math.sin(th)];
  const sw = [sp.S[0][0] * wv[0] + sp.S[0][1] * wv[1], sp.S[1][0] * wv[0] + sp.S[1][1] * wv[1]];
  arrow(p, g, T([0, 0]), T(wv), "dg-vec dg-vec--w");
  arrow(p, g, T([0, 0]), T(sw), "dg-vec dg-vec--sw");
  p.text(g, x + w / 2, y + h - 34, "dashed: unit circle · solid: its image", "sim-label zs-hint");
  p.text(g, x + w / 2, y + h - 20, "red: w · violet: S w", "sim-label zs-hint");
  p.text(g, x + w / 2, y + h - 6, "dashed lines: eigenvectors", "sim-label zs-hint");
}

function draw(uid) {
  return (p, md, st, step) => {
    const { S, sp, w } = md;
    const g = p.panel(0, 0, W, H3, step === 0 || step === 5 || step === 7);
    const M = mesh(S);
    const az = Number(st.azimuth), el = Number(st.elevation);
    const V = view3(M.all, az, el, { x: 0, y: 34, w: W, h: H3 - 34 }, 16);
    const Sx = V.S;
    const azr = az * RAD, elr = el * RAD;
    const eye = [-Math.sin(azr) * Math.cos(elr), -Math.cos(azr) * Math.cos(elr), Math.sin(elr)];
    const right = [Math.cos(azr), -Math.sin(azr), 0], up = [Math.sin(azr) * Math.sin(elr), Math.cos(azr) * Math.sin(elr), Math.cos(elr)];
    const light = (() => { const l = add(add(mul(eye, 0.55), mul(right, -0.45)), mul(up, 0.7)); return mul(l, 1 / norm(l)); })();
    const items = [];
    for (const q of M.quads) {
      const sc = q.corners.map(Sx);
      const shade = 0.3 + 0.7 * Math.abs(dot(q.n, light));
      items.push({ depth: (sc[0][2] + sc[1][2] + sc[2][2] + sc[3][2]) / 4, el: ["path", { d: `${poly(sc)} Z`, class: `zs-face dg-face zs-band-${bandOf(q.K)}`, style: `fill-opacity:${shade.toFixed(2)}` }] });
    }
    const lift = 0.012 * V.R, out = (q) => sub(q, mul(normal(S, q), lift * (S.kind === "sphere" || S.kind === "torus" ? 1 : 0)));
    if (md.geo.pts.length > 1 && (step === -1 || step >= 6)) {
      const gp = md.geo.pts;
      for (let i = 1; i < gp.length; i += 2) {
        const j = Math.min(gp.length - 1, i + 1);
        const a = Sx(out(gp[i - 1])), b = Sx(out(gp[j]));
        items.push({ depth: (a[2] + b[2]) / 2 + 0.03, el: ["path", { d: poly([a, b]), class: "dg-geo" }] });
      }
    }
    items.sort((p1, p2) => p1.depth - p2.depth);
    for (const it of items) p.add(g, ...it.el);
    // The point and its vectors, on top (fainter when on the hidden side of a closed surface).
    const outward = mul(sp.n, -1);
    const hidden = (S.kind === "sphere" || S.kind === "torus") && dot(outward, eye) < -0.05;
    const og = p.add(g, "g", { class: hidden ? "dg-hidden" : "dg-shown" });
    const R = V.R, a = 0.22 * R, x0 = sp.x, P0 = Sx(x0);
    if (step === -1 || step >= 3) for (const [ang, cls] of [[sp.a1, "dg-pdir dg-pdir--1"], [sp.a2, "dg-pdir dg-pdir--2"]]) {
      const d = sp.dir(ang);
      p.add(og, "path", { d: poly([Sx(add(x0, mul(d, a))), Sx(sub(x0, mul(d, a)))]), class: cls });
    }
    if (step === -1 || step >= 2) arrow(p, og, P0, Sx(add(x0, mul(sp.n, a))), "dg-vec dg-vec--n");
    if (step === -1 || step >= 2) arrow(p, og, P0, Sx(add(x0, mul(w, a * 1.2))), "dg-vec dg-vec--w");
    p.add(og, "circle", { cx: P0[0].toFixed(1), cy: P0[1].toFixed(1), r: 5, class: "zs-probe" });
    p.text(g, 12, 20, `${S.name}: ${S.formula}`, "sim-label", "start");
    p.text(g, 12, 38, "colour: Gaussian curvature K (blue < 0, teal 0, amber > 0) · red: direction and geodesic · violet: normal", "sim-label zs-hint", "start");
    p.text(g, W - 12, H3 - 10, "drag to turn", "sim-label zs-hint", "end");

    const y = H3 + 10, w1 = 250, w2 = 250, w3 = W - w1 - w2 - 20;
    drawChart(p, md, 0, y, w1, HP, uid, step === 0 || step === 1 || step === 6);
    const curve = [];
    for (let i = 0; i <= 180; i++) curve.push([i, eulerCurve(sp, i * RAD)]);
    const tdeg = (Number(st.theta) % 180 + 180) % 180;
    const marks = Math.abs(sp.k1 - sp.k2) < 1e-9 ? [] : [{ x: fold(sp.a1) }, { x: fold(sp.a2) }];
    drawPlot(p, { x: w1 + 10, y, w: w2, h: HP, id: `sc-clip-${uid}-k`, title: "normal curvature κₙ", xr: [0, 180], focus: step === 2 || step === 3,
      curves: [{ pts: curve, cls: "ct-curve ct-curve--0" }], marks, dots: [{ x: tdeg, y: md.kn }],
      ticks: [[0, "0°"], [45, "45°"], [90, "90°"], [135, "135°"], [180, "180°"]], foot: "against direction θ (lines: principal)" });
    drawShape(p, md, w1 + w2 + 20, y, w3, HP, step === 4);
  };
}

let uidCounter = 0;
registerWidget("surface-curvature", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "A surface coloured by Gaussian curvature with a point, its normal, a tangent direction, the principal directions and a geodesic; below, the chart, the normal curvature against direction, and the shape operator",
  idle: "Press Next step ▶ to see how the surface bends at the point, one idea at a time.",
  playLabel: "Grow geodesic ▶",
  play: () => ({ key: "length", start: 0, next: (v) => (v >= 12 - 1e-9 ? null : Math.round((v + 0.1) * 10) / 10) }),
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
