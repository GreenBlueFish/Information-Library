// src/widgets/types/green-common.js
//
// Drawing shared by the two Green's-function widgets (green-string, green-field):
// the 3D surface with a lit slice, line plots, and the walk-through / drag shell.
// Registers nothing.

import { buildFrame, buildControlPanel, buildActions, buildReadout, buildStage, svgEl, makeTicker } from "../sim-kit.js";
import { sfmt } from "../sims/eigen.js";
import { project3 } from "./z-surface.js";
import { niceStep } from "./state-plane.js";

export const W = 760, H3 = 360, HP = 240, HGT = H3 + HP + 10;
const BANDS = 10, LIFT = 1.1;

/**
 * The surface as quads over a unit square [−1, 1]², sorted far to near.
 * `height(a, b)` takes fractions 0…1 along each axis and returns a fraction 0…1
 * (clamped here); `inside(a, b)` marks the physical region. Pure, for the tests.
 */
export function surfaceQuads(height, azDeg, elDeg, n = 40, inside = () => true) {
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  const clamp = (h) => (Number.isNaN(h) ? 0 : Math.max(0, Math.min(1, h)));
  const hs = [];
  for (let i = 0; i <= n; i++) {
    const row = [];
    for (let k = 0; k <= n; k++) row.push(clamp(height(k / n, i / n)));
    hs.push(row);
  }
  const quads = [];
  const step = 2 / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x = -1 + k * step, y = -1 + i * step;
    const corners = [
      [x, y, hs[i][k]], [x + step, y, hs[i][k + 1]],
      [x + step, y + step, hs[i + 1][k + 1]], [x, y + step, hs[i + 1][k]],
    ];
    const pts = corners.map(([a, b, h]) => project3(a, b, LIFT * h, az, el));
    const mean = (corners[0][2] + corners[1][2] + corners[2][2] + corners[3][2]) / 4;
    quads.push({
      pts,
      depth: pts.reduce((s, p) => s + p.depth, 0) / 4,
      band: Math.max(0, Math.min(BANDS - 1, Math.floor(mean * BANDS))),
      inside: inside((k + 0.5) / n, (i + 0.5) / n),
    });
  }
  quads.sort((p, q) => p.depth - q.depth);
  return quads;
}

export const poly = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");

/** Drawing helpers bound to one document and svg. */
export function pen(doc, svg) {
  const add = (parent, name, attrs) => { const el = svgEl(doc, name, attrs); parent.appendChild(el); return el; };
  const text = (parent, x, y, s, cls = "sim-label", anchor = "middle") => {
    const t = add(parent, "text", { x: x.toFixed(1), y: y.toFixed(1), class: cls, "text-anchor": anchor });
    t.textContent = s;
    return t;
  };
  const panel = (x, y, w, h, focus) => {
    const g = add(svg, "g", { class: `zs-panel${focus ? " zs-focus" : ""}` });
    add(g, "rect", { x, y, width: w, height: h, class: "zs-frame" });
    return g;
  };
  return { add, text, panel };
}

/**
 * Draw the 3D surface in the top part of the stage. Returns S(a, b, h), the
 * screen point of fractions (a, b) at height fraction h (clamped).
 * o: { height, inside, az, el, focus, aLabel, bLabel, n (quads per side, default 40) }.
 */
export function drawSurface(p, o) {
  const g = p.panel(0, 0, W, H3, o.focus);
  const az = (o.az * Math.PI) / 180, el = (o.el * Math.PI) / 180;
  const P = (x, y, h) => project3(x, y, h, az, el);
  const corners = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const h of [0, LIFT]) corners.push(P(x, y, h));
  const us = corners.map((q) => q.u), vs = corners.map((q) => q.v);
  const uMin = Math.min(...us), uMax = Math.max(...us), vMin = Math.min(...vs), vMax = Math.max(...vs);
  const scale = Math.min((W - 80) / (uMax - uMin), (H3 - 76) / (vMax - vMin));
  const ox = W / 2 - (scale * (uMin + uMax)) / 2, oy = H3 / 2 + 14 + (scale * (vMin + vMax)) / 2;
  const scr = (q) => [ox + scale * q.u, oy - scale * q.v];
  const clamp = (h) => (Number.isNaN(h) ? 0 : Math.max(0, Math.min(1, h)));
  const S = (a, b, h) => scr(P(2 * a - 1, 2 * b - 1, LIFT * clamp(h)));
  const floor = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => S(a, b, 0));
  p.add(g, "path", { d: `${poly(floor)} Z`, class: "zs-floor" });
  for (const q of surfaceQuads(o.height, o.az, o.el, o.n ?? 40, o.inside)) {
    p.add(g, "path", { d: `${poly(q.pts.map(scr))} Z`, class: `zs-face zs-band-${q.band}${q.inside ? "" : " zs-face--outside"}` });
  }
  const la = scr(P(1.14, -1, 0)), lb = scr(P(-1.14, 0.3, 0));
  p.text(g, la[0], la[1] + 4, o.aLabel);
  p.text(g, lb[0], lb[1] + 4, o.bLabel);
  p.text(g, W - 12, H3 - 10, "drag to turn", "sim-label zs-hint", "end");
  return { g, S };
}

/**
 * A line plot. o: { x, y, w, h, title, xr: [lo, hi], curves: [{ pts: [[x, y]], cls }],
 * marks: [{ x, label }], dots: [{ x, y }], foot, focus, id, cap, ticks: [[x, text]] }.
 */
export function drawPlot(p, o) {
  const g = p.panel(o.x, o.y, o.w, o.h, o.focus);
  p.text(g, o.x + o.w / 2, o.y + 16, o.title);
  const left = o.x + 40, right = o.x + o.w - 10, top = o.y + 28, bot = o.y + o.h - 36;
  const vals = o.curves.flatMap((c) => c.pts.map((q) => q[1])).filter(Number.isFinite);
  let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  if (o.cap) { lo = Math.max(lo, -o.cap); hi = Math.min(hi, o.cap); }
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = 0.1 * (hi - lo); lo -= pad; hi += pad;
  const X = (v) => left + ((v - o.xr[0]) / (o.xr[1] - o.xr[0])) * (right - left);
  const Y = (v) => bot - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (bot - top);
  const clip = p.add(g, "clipPath", { id: o.id });
  p.add(clip, "rect", { x: left, y: top, width: right - left, height: bot - top });
  const ys = niceStep(hi - lo);
  for (let v = Math.ceil(lo / ys) * ys; v <= hi + 1e-9; v += ys) {
    p.add(g, "path", { d: `M${left} ${Y(v).toFixed(1)} H${right}`, class: Math.abs(v) < ys / 2 ? "zs-axis" : "zs-grid" });
    p.text(g, left - 4, Y(v) + 4, sfmt(v, 3), "sim-label zs-hint", "end");
  }
  const xs = niceStep(o.xr[1] - o.xr[0]);
  if (o.ticks) for (const [v, s] of o.ticks) p.text(g, X(v), bot + 14, s, "sim-label zs-hint");
  else for (let v = Math.ceil(o.xr[0] / xs - 1e-9) * xs; v <= o.xr[1] + 1e-9; v += xs) p.text(g, X(v), bot + 14, sfmt(v, 2), "sim-label zs-hint");
  const body = p.add(g, "g", { "clip-path": `url(#${o.id})` });
  for (const m of o.marks ?? []) p.add(body, "path", { d: `M${X(m.x).toFixed(1)} ${top} V${bot}`, class: "zs-probe-line" });
  for (const c of o.curves) {
    let d = "", down = false;
    for (const [a, b] of c.pts) {
      if (!Number.isFinite(b)) { down = false; continue; }
      d += `${down ? "L" : "M"}${X(a).toFixed(1)} ${Y(b).toFixed(1)} `;
      down = true;
    }
    if (d) p.add(body, "path", { d: d.trim(), class: c.cls });
  }
  for (const q of o.dots ?? []) if (Number.isFinite(q.y)) p.add(body, "circle", { cx: X(q.x).toFixed(1), cy: Y(q.y).toFixed(1), r: 4.5, class: "zs-probe" });
  if (o.foot) p.text(g, o.x + o.w / 2, o.y + o.h - 6, o.foot, "sim-label zs-hint");
}

/**
 * The widget shell: controls, buttons, stage, walk-through, readout, dragging.
 * o: { params, label, idle, steps(md), model(state), draw(p, md, state, step), readout(md),
 *      playLabel, play: { key, next(value) → value | null, start }, height (stage, default HGT),
 *      drag (false: no surface to turn) }.
 */
export function mountShell(ctx, o) {
  const spec = ctx.spec ?? {};
  const params = Array.isArray(spec.params) && spec.params.length > 0 ? spec.params : o.params;
  const { doc, root } = buildFrame(ctx.container, spec);
  const panel = buildControlPanel(doc, root, params, () => schedule());
  let step = -1, actions = null, destroyed = false, pending = false;
  const setPressed = (on) => { if (actions) actions.buttons[2].setAttribute("aria-pressed", on ? "true" : "false"); };
  const stop = () => { ticker.stop(); setPressed(false); };
  const ticker = makeTicker(() => {
    const { key, next } = o.play(panel.state);
    const v = next(Number(panel.state[key]));
    if (v === null) { stop(); return; }
    panel.update({ [key]: v });
    schedule();
  }, 90);
  const go = (i) => { step = i; stop(); redraw(); };
  actions = buildActions(doc, root, [
    { label: "◀ Back", secondary: true, onClick: () => go(Math.max(0, step - 1)) },
    { label: "Next step ▶", onClick: () => go(Math.min(7, step + 1)) },
    { label: o.playLabel, secondary: true, onClick: () => {
      if (ticker.running()) { stop(); return; }
      const { key, start } = o.play(panel.state);
      panel.update({ [key]: start });
      ticker.start(); setPressed(true); schedule();
    } },
  ]);
  const high = o.height ?? HGT;
  const stage = buildStage(doc, root, W, high, o.label);
  const walk = doc.createElement("p");
  walk.className = "zs-walk";
  root.appendChild(walk);
  const readout = buildReadout(doc, root);
  const svg = stage.svg;

  let drag = null;
  const onDown = (ev) => {
    const box = svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
    if (!box || !box.width || ((ev.clientY - box.top) * HGT) / box.height > H3) return;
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
  const handlers = [["pointerdown", onDown], ["pointermove", onMove], ["pointerup", onUp], ["pointercancel", onUp]];
  if (o.drag !== false) {
    for (const [n, h] of handlers) svg.addEventListener(n, h);
    svg.classList?.add("zs-draggable");
  }

  function schedule() {
    if (pending || destroyed) return;
    const raf = globalThis.requestAnimationFrame;
    if (typeof raf !== "function") { redraw(); return; }
    pending = true;
    raf(() => { pending = false; redraw(); });
  }
  function redraw() {
    if (destroyed) return;
    const s = panel.state;
    const md = o.model(s);
    stage.clear();
    o.draw(pen(doc, svg), md, s, step);
    const steps = o.steps(md);
    walk.textContent = step < 0 ? o.idle : `Step ${step + 1} of ${steps.length}: ${steps[step].title}. ${steps[step].text}`;
    actions.buttons[0].disabled = step <= 0;
    actions.buttons[1].disabled = step >= steps.length - 1;
    readout.textContent = o.readout(md);
  }

  redraw();
  return {
    update(partial) { if (panel.update(partial)) redraw(); },
    destroy() {
      destroyed = true;
      ticker.stop();
      panel.destroy();
      actions.destroy();
      for (const [n, h] of handlers) svg.removeEventListener(n, h);
    },
  };
}
