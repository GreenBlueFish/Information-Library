// src/widgets/types/green-field.js
//
// `green-field` — a Green's function drawn as a surface:
//
//   - for −∇²G = δ in two dimensions, over the (x, y) plane, with image sources;
//   - for the heat and wave equations, over (x, t), on a line or half-line;
//   - a slice of it (at height y, or at time t) with the source's part and the
//     images' parts drawn separately;
//   - a map from above showing the boundary, the source and the images.
//
// Everything outside the physical region is drawn pale: the formula carries on
// there, and that is where the images live.
//
// Params keys, in order: fn (select: FIELD_OPTIONS from ../sims/greens.js), x0, y0
// (range, the source; y0 only for the plane cases), y (range, the slice of a plane
// case), t (range, the slice of a heat or wave case), px (range, probe x),
// azimuth, elevation (range, degrees). No config.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import { FIELD_OPTIONS, fieldCase, totalAt, XMAX, TMAX, TMIN, DISC_R } from "../sims/greens.js";
import { W, H3, HP, poly, drawSurface, drawPlot, mountShell } from "./green-common.js";

export const DEFAULT_PARAMS = [
  { key: "fn", label: "Case", control: "select", options: FIELD_OPTIONS, default: FIELD_OPTIONS[1] },
  { key: "x0", label: "Source x₀", control: "range", min: 0.2, max: 2, step: 0.1, default: 1 },
  { key: "y0", label: "Source y₀ (plane cases)", control: "range", min: 0.2, max: 2, step: 0.1, default: 1 },
  { key: "y", label: "Slice y (plane cases)", control: "range", min: -3, max: 3, step: 0.1, default: 1 },
  { key: "t", label: "Time t (heat, wave)", control: "range", min: 0.05, max: 3, step: 0.05, default: 0.5 },
  { key: "px", label: "Probe x", control: "range", min: -3, max: 3, step: 0.1, default: 2 },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -30 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 10, max: 85, step: 5, default: 35 },
];

const NX = 240;
const xs = Array.from({ length: NX + 1 }, (_, i) => -XMAX + (2 * XMAX * i) / NX);

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  const c = fieldCase(String(st.fn));
  const x0 = Number(st.x0), y0 = Number(st.y0), px = Number(st.px);
  const plane = c.family === "planar";
  const b = plane ? Number(st.y) : Number(st.t);
  const sources = c.sources(x0, y0);
  const total = xs.map((x) => c.value(x0, y0, x, b));
  const each = sources.map((_, j) => xs.map((x) => c.parts(x0, y0, x, b)[j]));
  const parts = c.parts(x0, y0, px, b);
  const value = c.value(x0, y0, px, b);
  return { c, plane, x0, y0, b, px, sources, total, each, parts, value, inside: c.inside(px, b) };
}

const at = (md, q) => (md.plane ? `(${sfmt(q.x, 2)}, ${sfmt(q.y, 2)})` : `x = ${sfmt(q.x, 2)}`);
const sign = (w) => (w > 0 ? "+1" : "−1");
const num = (v) => (Number.isFinite(v) ? sfmt(v, 4) : "infinite");

/** A point on the boundary of the case, for the walk-through and tests. */
export function boundaryPoint(md) {
  const { c, b } = md;
  if (!md.plane) return c.kind === "line" ? null : [0, b];
  if (c.kind === "free") return null;
  if (c.kind === "disc") return [DISC_R * Math.cos(2), DISC_R * Math.sin(2)];
  return [c.kind === "quad" ? 1.5 : -1, 0];
}

function boundaryText(md) {
  const { c, x0, y0 } = md;
  const q = boundaryPoint(md);
  if (!q) return "There is no boundary here, so one source is the whole answer.";
  const parts = c.parts(x0, y0, q[0], q[1]);
  const where = md.plane ? `the boundary point (${sfmt(q[0], 3)}, ${sfmt(q[1], 3)})` : `x = 0 at t = ${sfmt(q[1], 2)}`;
  const insulated = c.kind === "half+" || (!md.plane && c.kind === "free");
  const e = 1e-5;
  const slope = md.plane ? (c.value(x0, y0, q[0], e) - c.value(x0, y0, q[0], -e)) / (2 * e) : (c.value(x0, y0, e, q[1]) - c.value(x0, y0, -e, q[1])) / (2 * e);
  return insulated
    ? `The condition is ${c.boundary}. At ${where} the pieces are equal, ${parts.map(num).join(" and ")}, and by symmetry their slopes across the boundary are equal and opposite, so the slope of G across it is ${num(slope)}.`
    : `The condition is ${c.boundary}. At ${where} the pieces are ${parts.map(num).join(", ")}, and their sum is ${num(c.value(x0, y0, q[0], q[1]))}.`;
}

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { c, plane, x0, y0, b, px, sources, value } = md;
  const real = sources[0], images = sources.slice(1);
  const free = md.parts[0];
  return [
    { title: "The equation", text: `${c.eq}. The surface plots G above ${plane ? "the (x, y) plane" : "the (x, t) plane"}; the pale part lies outside the region of the problem.` },
    { title: "One source", text: plane
      ? `A unit source at ${at(md, real)} on its own gives −ln r/(2π), where r is the distance to it. At the probe (${sfmt(px, 2)}, ${sfmt(b, 2)}) that is ${num(free)}.`
      : `A unit ${c.family === "heat" ? "amount of heat" : "kick"} at x₀ = ${sfmt(x0, 2)} on an endless line gives ${c.family === "heat" ? "exp(−(x − x₀)²/4t)/√(4πt)" : "½ wherever |x − x₀| < t, and 0 elsewhere"}. At the probe (x = ${sfmt(px, 2)}, t = ${sfmt(b, 2)}) that is ${num(free)}.` },
    { title: "The boundary", text: images.length ? `The problem has a boundary: ${c.boundary}. The single source does not satisfy it by itself.` : "This case has no boundary: nothing needs correcting." },
    { title: "The images", text: images.length ? `Add ${images.length} image source${images.length > 1 ? "s" : ""} outside the region: ${images.map((q) => `${sign(q.w)} at ${at(md, q)}`).join(", ")}. Outside the region they change nothing in the equation inside it.${c.kind === "disc" ? " A constant is added with the disc's image." : ""}` : "No images are needed." },
    { title: "The check", text: boundaryText(md) },
    { title: "The slice", text: `The left panel cuts the surface at ${plane ? "y" : "t"} = ${sfmt(b, 2)}: the solid curve is the sum${images.length ? " and the dotted curves are the pieces" : ""}. At the probe x = ${sfmt(px, 2)}, G = ${num(value)}${md.inside ? "" : " (that point is outside the region)"}.` },
    { title: plane ? "Reciprocity" : "How much is there", text: plane
      ? (md.inside && Number.isFinite(value) ? `Swap source and probe: with the source at (${sfmt(px, 2)}, ${sfmt(b, 2)}), G at (${sfmt(x0, 2)}, ${sfmt(y0, 2)}) is ${num(c.value(px, b, x0, y0))}, the same ${num(value)}.` : "Put the probe inside the region, away from the source, to compare G with the source and probe swapped.")
      : `The integral of G over the region at t = ${sfmt(b, 2)} is ${num(totalAt(c, x0, b))}. ${c.family === "heat" ? "That is the heat still on the line." : "For a wave this is the area under the shelf."}` },
    { title: "What to notice", text: c.note },
  ];
}

export function readoutText(md) {
  const { c, plane, b, px, value, sources } = md;
  return [
    `${c.eq}.`,
    `Source at ${at(md, sources[0])}${sources.length > 1 ? `; images ${sources.slice(1).map((q) => `${sign(q.w)} at ${at(md, q)}`).join(", ")}` : ""}.`,
    `G at ${plane ? `(${sfmt(px, 2)}, ${sfmt(b, 2)})` : `x = ${sfmt(px, 2)}, t = ${sfmt(b, 2)}`} = ${num(value)}${md.inside ? "" : " (outside the region)"}.`,
    plane ? "" : `Integral of G over the region: ${num(totalAt(c, md.x0, b))}.`,
  ].filter(Boolean).join(" ");
}

function draw(uid) {
  return (p, md, st, step) => {
    const { c, plane, x0, y0, b, px } = md;
    const [lo, hi] = c.height;
    const H = (v) => (v - lo) / (hi - lo);
    const X = (a) => -XMAX + 2 * XMAX * a;
    const B = (f) => c.range[0] + (c.range[1] - c.range[0]) * f;
    const A = (x) => (x + XMAX) / (2 * XMAX);
    const Bf = (v) => (v - c.range[0]) / (c.range[1] - c.range[0]);
    const { g, S } = drawSurface(p, {
      height: (a, f) => H(c.value(x0, y0, X(a), B(f))), inside: (a, f) => c.inside(X(a), B(f)),
      az: Number(st.azimuth), el: Number(st.elevation), focus: [0, 7].includes(step), aLabel: "x", bLabel: c.second,
    });
    const slice = xs.map((x, i) => S(A(x), Bf(b), H(md.total[i])));
    p.add(g, "path", { d: poly(slice), class: "ct-ring" });
    const probe = S(A(px), Bf(b), H(md.value));
    p.add(g, "circle", { cx: probe[0].toFixed(1), cy: probe[1].toFixed(1), r: 5, class: "zs-probe" });
    p.text(g, 12, 20, `height: G, shown from ${sfmt(lo, 2)} to ${sfmt(hi, 2)} (clipped beyond)`, "sim-label", "start");
    p.text(g, 12, 38, "red: the slice · dot: the probe · pale: outside the region", "sim-label zs-hint", "start");

    const y = H3 + 10, wl = 500;
    drawPlot(p, {
      x: 0, y, w: wl, h: HP, id: `gf-clip-${uid}-s`, title: `slice at ${c.second} = ${sfmt(b, 2)}`, xr: [-XMAX, XMAX], cap: c.family === "planar" ? 1 : 2.2,
      focus: [1, 4, 5].includes(step),
      curves: [
        ...(md.sources.length > 1 ? md.each.map((e, j) => ({ pts: xs.map((x, i) => [x, e[i]]), cls: `ct-target ct-curve--${j ? 1 : 0}` })) : []),
        { pts: xs.map((x, i) => [x, md.total[i]]), cls: "ct-curve ct-curve--0" },
      ],
      marks: [{ x: px }], dots: [{ x: px, y: md.value }],
      foot: md.sources.length > 1 ? "solid: G · dotted: source and images separately" : "solid: G",
    });

    // The map from above.
    const mx = wl + 10, mw = W - mx;
    const m = p.panel(mx, y, mw, HP, [2, 3, 6].includes(step));
    p.text(m, mx + mw / 2, y + 16, plane ? "from above: sources" : "from above: x and t");
    const side = Math.min(mw - 20, HP - 62), left = mx + (mw - side) / 2, top = y + 28;
    const R = XMAX;
    const M = (a, v) => [left + (side * (a + R)) / (2 * R), plane ? top + (side * (R - v)) / (2 * R) : top + side - (side * v) / TMAX];
    const clip = p.add(m, "clipPath", { id: `gf-clip-${uid}-m` });
    p.add(clip, "rect", { x: left, y: top, width: side, height: side });
    const body = p.add(m, "g", { "clip-path": `url(#gf-clip-${uid}-m)` });
    p.add(m, "rect", { x: left, y: top, width: side, height: side, class: "cm-box" });
    const line = (pts, cls) => p.add(body, "path", { d: poly(pts.map((q) => M(q[0], q[1]))), class: cls });
    if (plane) {
      line([[-R, 0], [R, 0]], c.kind.startsWith("half") || c.kind === "quad" ? "ct-tangent" : "zs-axis");
      line([[0, -R], [0, R]], c.kind === "quad" ? "ct-tangent" : "zs-axis");
      if (c.kind === "disc") p.add(body, "circle", { cx: M(0, 0)[0].toFixed(1), cy: M(0, 0)[1].toFixed(1), r: (side / 2).toFixed(1), class: "ct-disc" });
    } else {
      line([[0, 0], [0, TMAX]], c.kind === "line" ? "zs-axis" : "ct-tangent");
      for (const q of md.sources) { // the fronts of a wave, or one width √(2t) of the heat
        const pts = (d) => Array.from({ length: 41 }, (_, i) => { const t = (TMAX * i) / 40; return [q.x + d * (c.family === "wave" ? t : Math.sqrt(2 * t)), t]; });
        line(pts(1), "ct-floor-ring"); line(pts(-1), "ct-floor-ring");
      }
    }
    line([[-R, b], [R, b]], "zs-probe-line");
    md.sources.forEach((q, j) => {
      const s = M(q.x, plane ? q.y : 0);
      p.add(body, "circle", { cx: s[0].toFixed(1), cy: (plane ? s[1] : s[1] - 4).toFixed(1), r: 5, class: `ct-pole${j ? "" : " ct-pole--in"}` });
      p.text(body, s[0] + 8, s[1] - 8, sign(q.w), "sim-label ct-res", "start");
    });
    const pr = M(px, b);
    p.add(body, "circle", { cx: pr[0].toFixed(1), cy: pr[1].toFixed(1), r: 4, class: "zs-probe" });
    p.text(m, mx + mw / 2, top + side + 14, "filled: source · open: image", "sim-label zs-hint");
    p.text(m, mx + mw / 2, top + side + 28, plane ? "line y: the slice" : c.family === "wave" ? "dashed: wave fronts" : "dashed: width √(2t)", "sim-label zs-hint");
  };
}

let uidCounter = 0;
registerWidget("green-field", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "A Green's function with its image sources: a 3D surface, a slice through it, and the sources seen from above",
  idle: "Press Next step ▶ to walk through this case one idea at a time.",
  playLabel: "Play ▶",
  play: (st) => (fieldCase(String(st.fn)).family === "planar"
    ? { key: "y", start: -3, next: (v) => (v >= 3 - 1e-9 ? null : Math.round((v + 0.1) * 10) / 10) }
    : { key: "t", start: TMIN, next: (v) => (v >= TMAX - 1e-9 ? null : Math.round((v + 0.05) * 100) / 100) }),
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
