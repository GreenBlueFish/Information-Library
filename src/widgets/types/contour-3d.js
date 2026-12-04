// src/widgets/types/contour-3d.js
//
// `contour-3d` — the contour integral ∮ f(z) dz round a circle, and the residue
// theorem, as a landscape:
//
//   - a 3D surface of log₁₀|f(z)| over the complex plane (drag it, or use the
//     two view sliders): each pole is a tall funnel, each zero a pit; the
//     circle is traced on the floor and lifted onto the surface, with a probe
//     that you move round it;
//   - the plane from above: the circle, the poles (filled when inside, open
//     when outside) with their residues, and the probe with its tangent;
//   - f(z(t))·z′(t) along the circle, real and imaginary parts, against the
//     angle t: the area under these curves is the integral;
//   - the running total of (1/2πi)∫ f dz up to t, ending at the sum of the
//     residues of the poles inside (times −1 if the circle is run clockwise).
//
// "Next step ▶" walks through eight steps; "Trace ▶" runs the probe round.
//
// Params keys, in order: fn (select: CONTOUR_OPTIONS from ../sims/complex.js),
// cx, cy (range, the circle's centre), rho (range, its radius), dir (select:
// DIR_OPTIONS), t (range, degrees, the probe's angle), azimuth, elevation
// (range, degrees). No config. Styled by the .zs-*, .cm-* and .ct-* classes.

import { registerWidget } from "../registry.js";
import { buildFrame, buildControlPanel, buildActions, buildReadout, buildStage, svgEl, makeTicker } from "../sim-kit.js";
import { sfmt } from "../sims/eigen.js";
import {
  CONTOUR_FUNCS, CONTOUR_OPTIONS, DIR_OPTIONS, CEXTENT, contourFunc, heightOf, circlePoint, circleVelocity, polesInside,
  clearance, contourRunAccurate, residueSum, Z,
} from "../sims/complex.js";
import { project3 } from "./z-surface.js";
import { cx as ctext } from "./complex-map.js";
import { niceStep } from "./state-plane.js";

export const DEFAULT_PARAMS = [
  { key: "fn", label: "Function", control: "select", options: CONTOUR_OPTIONS, default: CONTOUR_OPTIONS[0] },
  { key: "cx", label: "Circle centre Re", control: "range", min: -2, max: 2, step: 0.1, default: 0 },
  { key: "cy", label: "Circle centre Im", control: "range", min: -2, max: 2, step: 0.1, default: 0 },
  { key: "rho", label: "Circle radius", control: "range", min: 0.1, max: 3, step: 0.05, default: 1 },
  { key: "dir", label: "Direction", control: "select", options: DIR_OPTIONS, default: DIR_OPTIONS[0] },
  { key: "t", label: "Probe angle t (degrees)", control: "range", min: 0, max: 360, step: 5, default: 360 },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -35 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 10, max: 85, step: 5, default: 35 },
];

const GRID = 49; // odd, so no vertex falls on a pole at the origin
const BANDS = 10;
const LIFT = 1.6;
const W = 760, H3 = 380, HP = 230, HGT = H3 + HP + 10;
const RUN_N = 360;

/** The surface as quads, sorted far to near, each with its colour band. Pure, for the tests. */
export function surfaceQuads(fn, azDeg, elDeg, n = GRID) {
  const c = typeof fn === "string" ? contourFunc(fn) : fn;
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  const step = (2 * CEXTENT) / n;
  const hs = [];
  for (let i = 0; i <= n; i++) {
    const row = [];
    for (let k = 0; k <= n; k++) row.push(LIFT * heightOf(c, [-CEXTENT + k * step, -CEXTENT + i * step]));
    hs.push(row);
  }
  const quads = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x0 = -CEXTENT + k * step, y0 = -CEXTENT + i * step;
    const corners = [
      [x0, y0, hs[i][k]], [x0 + step, y0, hs[i][k + 1]],
      [x0 + step, y0 + step, hs[i + 1][k + 1]], [x0, y0 + step, hs[i + 1][k]],
    ];
    const pts = corners.map(([x, y, h]) => project3(x, y, h, az, el));
    const hMean = (corners[0][2] + corners[1][2] + corners[2][2] + corners[3][2]) / 4;
    quads.push({
      pts,
      depth: pts.reduce((s, p) => s + p.depth, 0) / 4,
      band: Math.max(0, Math.min(BANDS - 1, Math.floor((hMean / LIFT) * BANDS))),
    });
  }
  quads.sort((a, b) => a.depth - b.depth);
  return quads;
}

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(s) {
  const c = contourFunc(String(s.fn));
  const centre = [Number(s.cx), Number(s.cy)];
  const rho = Number(s.rho);
  const ccw = String(s.dir) !== DIR_OPTIONS[1];
  const inside = polesInside(c, centre, rho);
  const near = clearance(c, centre, rho);
  const through = near < 0.01;
  const run = contourRunAccurate(c, centre, rho, ccw, RUN_N);
  const sum = residueSum(c, centre, rho, ccw);
  return { c, centre, rho, ccw, inside, near, through, run, sum, total: run.total, tDeg: Number(s.t) };
}

const poleText = (p) => `${ctext(p.at)} (${p.order === 1 ? "simple" : p.order === 2 ? "double" : `order ${p.order}`} pole, residue ${ctext(p.res, 3)})`;

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { c, centre, rho, ccw, inside, through, total, sum, tDeg } = md;
  const t = (tDeg * Math.PI) / 180;
  const z = circlePoint(centre, rho, ccw, t);
  const dz = circleVelocity(rho, ccw, t);
  const fz = c.f(z);
  const prod = Z.mul(fz, dz);
  const dirText = ccw ? "anticlockwise" : "clockwise";
  const poles = c.poles.length ? c.poles.map(poleText).join("; ") : "none";
  const insideText = inside.length
    ? `${inside.length} pole${inside.length > 1 ? "s" : ""} inside (${inside.map((p) => ctext(p.at)).join(", ")})`
    : "no pole inside";
  const sumText = inside.length ? inside.map((p) => ctext(p.res, 3)).join(" + ") : "0";
  return [
    { title: "The function", text: `${c.eq}. The 3D surface plots log₁₀|f(z)| above each point of the plane, from −1.5 (|f| = 0.03, the floor) to +1.5 (|f| = 32, the top of the view). Where f blows up the surface climbs to the top; where f = 0 it sinks to the floor. Drag the view or use Turn and Tilt.` },
    { title: "Poles and residues", text: `Poles of f: ${poles}. ${c.poles.length ? "A pole is a point where |f| → ∞; the residue is the coefficient of 1/(z − p) in the expansion of f about the pole, and it is the only part of f that survives an integral round it." : "With no pole, f is analytic everywhere in the view: the surface has no funnel."}` },
    { title: "The contour", text: `The contour is the circle of radius ${sfmt(rho, 2)} centred on ${ctext(centre, 2)}, run ${dirText}. It is the ring on the floor, lifted onto the surface. ${through ? "It passes through a pole, so the integral is not defined: move the circle off it." : `It has ${insideText}.`}` },
    { title: "One step along it", text: `The probe is at t = ${tDeg}°, z(t) = ${ctext(z, 3)}. A small step dt along the circle moves z by dz = z′(t) dt, with z′(t) = ${ctext(dz, 3)}. There f(z) = ${ctext(fz, 3)}, so f(z)·z′(t) = ${ctext(prod, 3)}. The integral adds up these products over the whole circle.` },
    { title: "The integrand", text: `The middle panel plots the real and imaginary parts of f(z(t))·z′(t) against t from 0° to 360°. The integral ∮ f dz is the area under the two curves (the imaginary part's area is multiplied by i).` },
    { title: "The running total", text: `The right panel plots (1/2πi)∫ f dz from t = 0 up to t. It only reaches a final value at the full circle, 360°. This step runs the probe round from t = 0; press Trace ▶ to run it again.` },
    { title: "The residue theorem", text: through ? "With the circle through a pole, nothing converges: move the circle." : `At 360° the running total is ${ctext(total, 4)}. The residue theorem says it equals the sum of the residues inside, ${ccw ? "" : "with a minus sign for the clockwise direction, "}${sumText}${ccw ? "" : ", times −1"} = ${ctext(sum, 4)}. So ∮ f dz = 2πi × ${ctext(sum, 4)}.` },
    { title: "Move the circle", text: `Poles outside the circle add nothing: only the residues of the poles inside count, and the shape of the circle does not matter as long as it encloses the same poles. Drag the radius across a pole and the total jumps by that pole's residue${ccw ? "" : " (times −1, since the circle runs clockwise)"}. ${c.note}` },
  ];
}

function mergeParams(params) {
  return Array.isArray(params) && params.length > 0 ? params : DEFAULT_PARAMS;
}

function mountContour3d(ctx, uid) {
  const spec = ctx.spec ?? {};
  const { doc, root } = buildFrame(ctx.container, spec);
  const panel = buildControlPanel(doc, root, mergeParams(spec.params), () => schedule());
  let stepIndex = -1;
  let actions = null;
  const ticker = makeTicker(() => {
    const next = Number(panel.state.t) + 5;
    if (next >= 360) { panel.update({ t: 360 }); stopTrace(); } else panel.update({ t: next });
    schedule();
  }, 40);
  const setPressed = (on) => { if (actions) actions.buttons[2].setAttribute("aria-pressed", on ? "true" : "false"); };
  const stopTrace = () => { ticker.stop(); setPressed(false); };
  const startTrace = () => { panel.update({ t: 0 }); ticker.start(); setPressed(true); schedule(); };
  const go = (i) => {
    stepIndex = i;
    if (i === 3) { stopTrace(); panel.update({ t: 90 }); }
    if (i === 4 || i === 6) { stopTrace(); panel.update({ t: 360 }); }
    if (i === 5) startTrace();
    redraw();
  };
  actions = buildActions(doc, root, [
    { label: "◀ Back", secondary: true, onClick: () => go(Math.max(0, stepIndex - 1)) },
    { label: "Next step ▶", onClick: () => go(Math.min(7, stepIndex + 1)) },
    { label: "Trace ▶", secondary: true, onClick: () => { if (ticker.running()) stopTrace(); else startTrace(); } },
  ]);
  const stage = buildStage(doc, root, W, HGT,
    "The contour integral of a complex function round a circle: a 3D surface of the size of f with the circle on it, the plane from above with the poles, the integrand along the circle and the running total");
  const walk = doc.createElement("p");
  walk.className = "zs-walk";
  root.appendChild(walk);
  const readout = buildReadout(doc, root);
  const svg = stage.svg;
  let destroyed = false, pending = false;

  // --- dragging the 3D view ---------------------------------------------------
  let drag = null;
  const toView = (ev) => {
    const box = svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
    if (!box || !box.width) return null;
    return { x: ((ev.clientX - box.left) * W) / box.width, y: ((ev.clientY - box.top) * HGT) / box.height };
  };
  const onDown = (ev) => {
    const p = toView(ev);
    if (!p || p.y > H3) return;
    drag = { x: ev.clientX, y: ev.clientY, az: Number(panel.state.azimuth), el: Number(panel.state.elevation) };
    if (svg.setPointerCapture && ev.pointerId !== undefined) svg.setPointerCapture(ev.pointerId);
    ev.preventDefault?.();
  };
  const onMove = (ev) => {
    if (!drag) return;
    let az = drag.az - (ev.clientX - drag.x) * 0.5;
    az = ((((az + 180) % 360) + 360) % 360) - 180;
    const el = Math.max(10, Math.min(85, drag.el + (ev.clientY - drag.y) * 0.3));
    panel.update({ azimuth: Math.round(az), elevation: Math.round(el) });
    schedule();
  };
  const onUp = () => { drag = null; };
  svg.addEventListener("pointerdown", onDown);
  svg.addEventListener("pointermove", onMove);
  svg.addEventListener("pointerup", onUp);
  svg.addEventListener("pointercancel", onUp);
  svg.classList?.add("zs-draggable");

  function schedule() {
    if (pending || destroyed) return;
    const raf = globalThis.requestAnimationFrame;
    if (typeof raf !== "function") { redraw(); return; }
    pending = true;
    raf(() => { pending = false; redraw(); });
  }
  const add = (parent, name, attrs) => { const el = svgEl(doc, name, attrs); parent.appendChild(el); return el; };
  const text = (parent, x, y, s, cls = "sim-label", anchor = "middle") => {
    const t = add(parent, "text", { x: x.toFixed(1), y: y.toFixed(1), class: cls, "text-anchor": anchor });
    t.textContent = s;
    return t;
  };
  const poly = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");

  function draw3d(md, s) {
    const { c, centre, rho, ccw } = md;
    const g = add(svg, "g", { class: `zs-panel${[0, 1, 2].includes(stepIndex) ? " zs-focus" : ""}` });
    add(g, "rect", { x: 0, y: 0, width: W, height: H3, class: "zs-frame" });
    const az = (Number(s.azimuth) * Math.PI) / 180, el = (Number(s.elevation) * Math.PI) / 180;
    const P = (x, y, h) => project3(x, y, h, az, el);
    const corners = [];
    for (const x of [-CEXTENT, CEXTENT]) for (const y of [-CEXTENT, CEXTENT]) for (const h of [0, LIFT]) corners.push(P(x, y, h));
    const uMin = Math.min(...corners.map((q) => q.u)), uMax = Math.max(...corners.map((q) => q.u));
    const vMin = Math.min(...corners.map((q) => q.v)), vMax = Math.max(...corners.map((q) => q.v));
    const scale = Math.min((W - 40) / (uMax - uMin), (H3 - 40) / (vMax - vMin));
    const ox = W / 2 - (scale * (uMin + uMax)) / 2, oy = H3 / 2 + (scale * (vMin + vMax)) / 2;
    const S = (p) => [ox + scale * p.u, oy - scale * p.v];
    const floor = [[-CEXTENT, -CEXTENT], [CEXTENT, -CEXTENT], [CEXTENT, CEXTENT], [-CEXTENT, CEXTENT]].map(([x, y]) => S(P(x, y, 0)));
    add(g, "path", { d: `${poly(floor)} Z`, class: "zs-floor" });
    add(g, "path", { d: poly([S(P(-CEXTENT, 0, 0)), S(P(CEXTENT, 0, 0))]), class: "zs-axis" });
    add(g, "path", { d: poly([S(P(0, -CEXTENT, 0)), S(P(0, CEXTENT, 0))]), class: "zs-axis" });
    for (const q of surfaceQuads(c, Number(s.azimuth), Number(s.elevation))) {
      add(g, "path", { d: `${poly(q.pts.map(S))} Z`, class: `zs-face zs-band-${q.band}` });
    }
    // Circle on the floor, and lifted onto the surface (near half solid, far half lighter).
    const ringPt = (t, lifted) => {
      const z = circlePoint(centre, rho, ccw, t);
      if (Math.abs(z[0]) > CEXTENT || Math.abs(z[1]) > CEXTENT) return null;
      return S(P(z[0], z[1], lifted ? LIFT * heightOf(c, z) : 0));
    };
    const floorRing = [], front = [], back = [];
    const segs = (list, cls) => { if (list.length > 1) add(g, "path", { d: poly(list), class: cls }); };
    const N = 180;
    let cur = [], curFar = null;
    const flushRuns = [];
    for (let k = 0; k <= N; k++) {
      const t = (2 * Math.PI * k) / N;
      const fp = ringPt(t, false);
      if (fp) floorRing.push(fp); else { segs(floorRing.splice(0), "ct-floor-ring"); }
      const z = circlePoint(centre, rho, ccw, t);
      const q = P(z[0], z[1], LIFT * heightOf(c, z));
      const p = ringPt(t, true);
      if (!p) { if (cur.length) flushRuns.push({ far: curFar, pts: cur }); cur = []; curFar = null; continue; }
      const far = q.depth < 0;
      if (curFar !== null && far !== curFar) {
        cur.push(p);
        flushRuns.push({ far: curFar, pts: cur });
        cur = [];
      }
      cur.push(p);
      curFar = far;
    }
    if (cur.length) flushRuns.push({ far: curFar, pts: cur });
    segs(floorRing, "ct-floor-ring");
    for (const r of flushRuns) segs(r.pts, `ct-ring${r.far ? " ct-ring--back" : ""}`);
    void front; void back;
    const re = S(P(CEXTENT * 1.08, 0, 0)), im = S(P(0, CEXTENT * 1.08, 0));
    text(g, re[0], re[1] + 4, "Re z");
    text(g, im[0], im[1] + 4, "Im z");
    // Poles: a thin line from floor to the top, a marker on the floor (filled when inside).
    for (const p of c.poles) {
      if (Math.abs(p.at[0]) > CEXTENT || Math.abs(p.at[1]) > CEXTENT) continue;
      const a = S(P(p.at[0], p.at[1], 0)), b = S(P(p.at[0], p.at[1], LIFT));
      add(g, "path", { d: poly([a, b]), class: "zs-pole-line" });
      const inside = Math.hypot(p.at[0] - centre[0], p.at[1] - centre[1]) < rho;
      add(g, "circle", { cx: a[0].toFixed(1), cy: a[1].toFixed(1), r: 5, class: `ct-pole${inside ? " ct-pole--in" : ""}` });
    }
    const t = (Number(s.t) * Math.PI) / 180;
    const z = circlePoint(centre, rho, ccw, t);
    if (Math.abs(z[0]) <= CEXTENT && Math.abs(z[1]) <= CEXTENT) {
      const h = heightOf(c, z);
      const top = S(P(z[0], z[1], LIFT * h)), bot = S(P(z[0], z[1], 0));
      add(g, "path", { d: poly([bot, top]), class: "zs-probe-line" });
      add(g, "circle", { cx: top[0].toFixed(1), cy: top[1].toFixed(1), r: 5, class: "zs-probe" });
      add(g, "circle", { cx: bot[0].toFixed(1), cy: bot[1].toFixed(1), r: 3, class: "zs-probe" });
    }
    text(g, 12, 20, "height: log₁₀|f(z)|, from −1.5 (floor) to +1.5 (top)", "sim-label", "start");
    text(g, 12, 38, "filled dot: pole inside the circle · open dot: pole outside", "sim-label zs-hint", "start");
    text(g, W - 12, H3 - 12, "drag to turn", "sim-label zs-hint", "end");
  }

  function drawPlane(md, s, x0, y0, wd, ht) {
    const { c, centre, rho, ccw } = md;
    const g = add(svg, "g", { class: `zs-panel${[2, 3].includes(stepIndex) ? " zs-focus" : ""}` });
    add(g, "rect", { x: x0, y: y0, width: wd, height: ht, class: "zs-frame" });
    text(g, x0 + wd / 2, y0 + 16, "the plane from above");
    const R = CEXTENT, side = Math.min(wd - 12, ht - 50), k = side / (2 * R);
    const left = x0 + (wd - side) / 2, top = y0 + 26;
    const S = (p) => [left + k * (p[0] + R), top + k * (R - p[1])];
    const clip = add(g, "clipPath", { id: `ct-clip-${uid}-p` });
    add(clip, "rect", { x: left, y: top, width: side, height: side });
    const body = add(g, "g", { "clip-path": `url(#ct-clip-${uid}-p)` });
    add(g, "rect", { x: left, y: top, width: side, height: side, class: "cm-box" });
    add(body, "path", { d: `${poly([S([-R, 0]), S([R, 0])])} ${poly([S([0, -R]), S([0, R])])}`, class: "zs-axis" });
    const cc = S(centre);
    add(body, "circle", { cx: cc[0].toFixed(1), cy: cc[1].toFixed(1), r: (rho * k).toFixed(1), class: "ct-disc" });
    for (const p of c.poles) {
      const q = S(p.at);
      const inside = Math.hypot(p.at[0] - centre[0], p.at[1] - centre[1]) < rho;
      add(body, "circle", { cx: q[0].toFixed(1), cy: q[1].toFixed(1), r: 5, class: `ct-pole${inside ? " ct-pole--in" : ""}` });
      // Labels sit right of the pole, or left of it near the right edge so they are not clipped.
      const flip = q[0] > left + side - 34;
      if (c.poles.length <= 3) text(body, q[0] + (flip ? -8 : 8), q[1] - 7, ctext(p.res, 2), "sim-label ct-res", flip ? "end" : "start");
    }
    const t = (Number(s.t) * Math.PI) / 180;
    const z = circlePoint(centre, rho, ccw, t), v = circleVelocity(rho, ccw, t);
    const pz = S(z), vl = Math.hypot(v[0], v[1]) || 1;
    const tip = [pz[0] + (v[0] / vl) * 26, pz[1] - (v[1] / vl) * 26];
    add(body, "path", { d: poly([pz, tip]), class: "ct-tangent" });
    add(body, "circle", { cx: pz[0].toFixed(1), cy: pz[1].toFixed(1), r: 4.5, class: "zs-probe" });
    text(g, left + side / 2, top + side + 14, "numbers: residues", "sim-label zs-hint");
  }

  /** A pair of curves (real: series 1, imaginary: series 5) against t, with the probe marked. */
  function drawCurves(md, s, x0, y0, wd, ht, o) {
    const { run } = md;
    const g = add(svg, "g", { class: `zs-panel${o.focus ? " zs-focus" : ""}` });
    add(g, "rect", { x: x0, y: y0, width: wd, height: ht, class: "zs-frame" });
    text(g, x0 + wd / 2, y0 + 16, o.title);
    const left = x0 + 38, right = x0 + wd - 10, topY = y0 + 28, botY = y0 + ht - 34;
    // A circle through a pole gives values that are not finite: leave them out of the scale and break the line there.
    const vals = o.curves.flatMap((cv) => cv.filter(Number.isFinite));
    let lo = Math.min(0, ...vals, ...(o.extra ?? [])), hi = Math.max(0, ...vals, ...(o.extra ?? []));
    if (o.cap) { hi = Math.min(hi, o.cap); lo = Math.max(lo, -o.cap); }
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = 0.1 * (hi - lo); lo -= pad; hi += pad;
    const X = (deg) => left + (deg / 360) * (right - left);
    const Y = (v) => botY - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (botY - topY);
    const clip = add(g, "clipPath", { id: `ct-clip-${uid}-${o.id}` });
    add(clip, "rect", { x: left, y: topY, width: right - left, height: botY - topY });
    const body = add(g, "g", { "clip-path": `url(#ct-clip-${uid}-${o.id})` });
    add(body, "path", { d: `M${left} ${Y(0).toFixed(1)} H${right}`, class: "zs-axis" });
    const ys = niceStep(hi - lo);
    for (let v = Math.ceil(lo / ys) * ys; v <= hi + 1e-9; v += ys) {
      if (Math.abs(v) < ys / 2) continue;
      add(body, "path", { d: `M${left} ${Y(v).toFixed(1)} H${right}`, class: "zs-grid" });
      text(g, left - 4, Y(v) + 4, sfmt(v, 2), "sim-label zs-hint", "end");
    }
    text(g, left - 4, Y(0) + 4, "0", "sim-label zs-hint", "end");
    for (const d of [0, 90, 180, 270, 360]) text(g, X(d), botY + 14, `${d}°`, "sim-label zs-hint");
    const tDeg = Number(s.t);
    o.curves.forEach((cv, idx) => {
      const pts = cv.map((v, j) => (Number.isFinite(v) ? [X((j * 360) / RUN_N), Y(v)] : null));
      const path = (list) => {
        let d = "", pen = false;
        for (const q of list) { if (!q) { pen = false; continue; } d += `${pen ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)} `; pen = true; }
        return d.trim();
      };
      const upto = Math.floor((tDeg / 360) * RUN_N);
      if (o.progressive) {
        add(body, "path", { d: path(pts), class: `ct-curve ct-curve--${idx} ct-curve--faint` });
        add(body, "path", { d: path(pts.slice(0, upto + 1)), class: `ct-curve ct-curve--${idx}` });
      } else add(body, "path", { d: path(pts), class: `ct-curve ct-curve--${idx}` });
    });
    for (const [idx, v] of (o.targets ?? []).entries()) add(body, "path", { d: `M${left} ${Y(v).toFixed(1)} H${right}`, class: `ct-target ct-curve--${idx}` });
    add(body, "path", { d: `M${X(tDeg).toFixed(1)} ${topY} V${botY}`, class: "zs-probe-line" });
    text(g, left + 4, topY + 10, "real part", "sim-label ct-key ct-key--0", "start");
    text(g, right - 4, topY + 10, "imaginary part", "sim-label ct-key ct-key--1", "end");
    if (o.foot) text(g, x0 + wd / 2, y0 + ht - 6, o.foot, "sim-label zs-hint");
  }

  function redraw() {
    if (destroyed) return;
    const s = panel.state;
    const md = model(s);
    stage.clear();
    draw3d(md, s);
    const pw = (W - 20) / 3, y0 = H3 + 10;
    drawPlane(md, s, 0, y0, pw, HP);
    const ig = md.run.integrand;
    drawCurves(md, s, pw + 10, y0, pw, HP, {
      id: "i", title: "f(z(t))·z′(t) along the circle", focus: [3, 4].includes(stepIndex),
      curves: [ig.map((g) => g[0]), ig.map((g) => g[1])], cap: 12, foot: md.through ? "the circle runs through a pole" : "",
    });
    const targets = md.through ? [] : [md.sum[0], md.sum[1]];
    drawCurves(md, s, 2 * pw + 20, y0, pw, HP, {
      id: "r", title: "running total of (1/2πi)∫ f dz", focus: [5, 6].includes(stepIndex), progressive: true,
      curves: [md.run.running.map((g) => g[0]), md.run.running.map((g) => g[1])], targets, extra: targets,
      cap: 12, foot: md.through ? "" : "dotted: the sum of the residues inside",
    });

    const steps = walkSteps(md);
    walk.textContent = stepIndex < 0
      ? "Press Next step ▶ to walk through this contour one idea at a time."
      : `Step ${stepIndex + 1} of ${steps.length}: ${steps[stepIndex].title}. ${steps[stepIndex].text}`;
    actions.buttons[0].disabled = stepIndex <= 0;
    actions.buttons[1].disabled = stepIndex >= steps.length - 1;
    readout.textContent = md.through
      ? `${md.c.eq}. The circle runs through a pole, so the integral is not defined: change the centre or the radius.`
      : [
        `${md.c.eq}; circle of radius ${sfmt(md.rho, 2)} about ${ctext(md.centre, 2)}, ${md.ccw ? "anticlockwise" : "clockwise"}.`,
        `Poles inside: ${md.inside.length ? `at z = ${md.inside.map((p) => ctext(p.at)).join(", ")}` : "none"}.`,
        `(1/2πi)∮ f dz = ${ctext(md.total, 4)} by the integrand; sum of residues inside${md.ccw ? "" : " (times −1)"} = ${ctext(md.sum, 4)}.`,
      ].join(" ");
  }

  redraw();
  return {
    update(partial) { if (panel.update(partial)) redraw(); },
    destroy() {
      destroyed = true;
      ticker.stop();
      panel.destroy();
      actions.destroy();
      svg.removeEventListener("pointerdown", onDown);
      svg.removeEventListener("pointermove", onMove);
      svg.removeEventListener("pointerup", onUp);
      svg.removeEventListener("pointercancel", onUp);
    },
  };
}

let uidCounter = 0;
registerWidget("contour-3d", (ctx) => mountContour3d(ctx, ++uidCounter));
export { CONTOUR_FUNCS };
