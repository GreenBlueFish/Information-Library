// src/widgets/types/phase-3d.js
//
// `phase-3d` — a three-state flow in space: the Lorenz, Rössler or Chen
// system. The path and the fixed points in a turnable 3D view; below, x(t) of
// the path and of a second one started a millionth away; the distance between
// them on a log scale; and the return map of successive maxima of z (each peak
// against the one before). "Next step ▶" walks through eight steps.
//
// Params keys, in order: system (select: FLOW3_OPTIONS), mu (range, the
// system's parameter), twin (select: TWIN_OPTIONS), azimuth, elevation
// (range, degrees). Styled by the .zs-*, .ss-* and .ph-* classes.

import { registerWidget } from "../registry.js";
import { buildFrame, buildControlPanel, buildActions, buildReadout, buildStage, svgEl, makeTicker } from "../sim-kit.js";
import { eig3, sfmt, fmt } from "../sims/eigen.js";
import { FLOWS3, FLOW3_OPTIONS, flow3, orbit, fixedPoints3, jac3, lyapunov, maxima } from "../sims/phase.js";
import { project3 } from "./z-surface.js";
import { niceStep } from "./state-plane.js";

export const TWIN_OPTIONS = ["one path", "two paths, starting 0.000001 apart"];
export const OFFSET = 1e-6;

export const DEFAULT_PARAMS = [
  { key: "system", label: "System", control: "select", options: FLOW3_OPTIONS, default: FLOWS3[0].name },
  { key: "mu", label: "Parameter", control: "range", min: 0, max: 40, step: 0.1, default: 28 },
  { key: "twin", label: "Paths", control: "select", options: TWIN_OPTIONS, default: TWIN_OPTIONS[0] },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -35 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 0, max: 85, step: 5, default: 15 },
];

const W = 760, H3 = 400, HB = 210, HGT = H3 + HB + 10;
const v3 = (p) => `(${p.map((x) => sfmt(x, 2)).join(", ")})`;

const cache = new Map();
/** The two paths, the fixed points and the exponent for a system and parameter. */
export function model3(state) {
  let flow;
  try { flow = flow3(String(state.system)); } catch { flow = FLOWS3[0]; }
  const mu = Number.isFinite(Number(state.mu)) ? Number(state.mu) : flow.mu;
  const key = `${flow.name}|${mu}`;
  if (cache.has(key)) return cache.get(key);
  const F = (s) => flow.f(s, mu);
  const opt = { tEnd: flow.tEnd, h: flow.h, bound: 1e4 };
  const path = orbit(F, flow.x0, opt);
  const twin = orbit(F, [flow.x0[0] + OFFSET, flow.x0[1], flow.x0[2]], opt);
  const n = Math.min(path.t.length, twin.t.length);
  const sep = [];
  for (let i = 0; i < n; i++) sep.push(Math.hypot(...path.x[i].map((v, k) => twin.x[i][k] - v)));
  const fps = fixedPoints3(flow, mu).map((p) => {
    const e = eig3(jac3(F, p));
    const reals = e.distinct.map((d) => d.value);
    const res = [...reals, ...e.complex.map((c) => c.re)];
    // A real part within 1e-6 of zero (Lorenz at ρ = 1, Chen at c = 17.5): the eigenvalues do not decide.
    const stable = res.every((r) => r < -1e-6);
    const word = stable ? "stable" : res.some((r) => r > 1e-6) ? "unstable" : "not decided by the eigenvalues, since one has zero real part";
    return { p, e, stable, word };
  });
  const le = lyapunov(F, flow.x0, { h: flow.h, transient: 30, time: 200 });
  // The return map needs many peaks: follow the path for four times as long.
  const long = orbit(F, flow.x0, { tEnd: 4 * flow.tEnd, h: flow.h, bound: 1e4 });
  const peaks = maxima(long.x.slice(Math.floor(long.x.length / 20)), 2);
  const md = { flow, mu, F, path, twin, sep, fps, le, peaks };
  if (cache.size > 40) cache.clear();
  cache.set(key, md);
  return md;
}

export const eigWords = (e) => [...e.distinct.map((d) => `${sfmt(d.value)}`), ...e.complex.map((c) => `${sfmt(c.re)} ± ${sfmt(Math.abs(c.im))}j`)].join(", ");

/** What the long-run motion looks like, judged from the exponent and the peaks. */
export function behaviour(md) {
  const { le, peaks, path, flow } = md;
  const far = path.x.slice(-500).some((p) => p.some((v) => Math.abs(v) > 20 * flow.radius));
  if (path.t[path.t.length - 1] < flow.tEnd - 2 * flow.h || far) return "running off to values far outside the picture";
  const last = path.x.slice(Math.floor(path.x.length * 0.8));
  const spread = Math.max(...[0, 1, 2].map((k) => Math.max(...last.map((p) => p[k])) - Math.min(...last.map((p) => p[k]))));
  if (le !== null && le > 0.02) return "chaotic: nearby paths separate exponentially fast";
  if (spread < 0.5) return "settling to a fixed point";
  if (peaks.length > 3 && le !== null && le < 0.02) return "periodic: the path repeats on a closed loop";
  return "still settling";
}

export function walkSteps3(md) {
  const { flow, mu, fps, le, peaks, sep, path } = md;
  const dist = [...new Set(peaks.slice(-30).map((v) => v.toFixed(1)))].length;
  const reach = sep.findIndex((d) => d > 1);
  const how = behaviour(md);
  return [
    { title: "Three states, a point in space", text: `This system has three states, with ${flow.eq}; the ${flow.muName} is ${sfmt(mu)}. Its state is a point in space, starting at ${v3(flow.x0)}. Drag the view, or use Turn and Tilt.` },
    { title: "The path", text: `The path is followed for t = ${sfmt(flow.tEnd, 0)}. In three dimensions paths can pass over and under each other without crossing, so they can fold and twist in ways a plane forbids. Press Play ▶ to watch it grow.` },
    { title: "Fixed points", text: fps.length ? `The crosses are the fixed points: ${fps.map((q) => `${v3(q.p)} with eigenvalues ${eigWords(q.e)} (${q.word})`).join("; ")}.` : "There is no fixed point at this parameter value." },
    { title: "Where it ends up", text: `At this value the motion is ${how}. A set that paths are drawn onto is an attractor; when it is chaotic and has a fractal structure it is called a strange attractor.` },
    { title: "Two paths a millionth apart", text: `The second path (red) starts ${OFFSET} away in x. Lower middle shows their distance on a log scale. ${reach >= 0 ? `It first exceeds 1 at t = ${sfmt(path.t[reach], 1)}: from about then on the first path tells you nothing about the second.` : `By t = ${sfmt(flow.tEnd, 0)} it is still below 1 (it ends at ${sep[sep.length - 1].toPrecision(2)})${le > 0.02 ? ": the exponent is positive, so the gap keeps growing, but it needs longer than this run" : ""}.`}` },
    { title: "The Lyapunov exponent", text: le === null ? "The exponent could not be measured here." : `The average rate at which a tiny gap grows is the largest Lyapunov exponent, about ${fmt(le, 3)} per time unit here. ${le > 0.02 ? `A gap grows tenfold about every ${sfmt(Math.LN10 / le, 1)} time units: predicting 10 times further ahead needs far more than 10 times the accuracy.` : le < -0.02 ? "It is negative: nearby paths close in on each other, so there is no sensitive dependence." : "It is close to zero, as for motion on a closed loop: small gaps neither grow nor shrink on average, so there is no sensitive dependence."}` },
    { title: "The return map", text: `Bottom right, each maximum of z is plotted against the one before. ${peaks.length < 4 ? "There are too few peaks here to show a pattern." : how.startsWith("running off") ? "The path runs off, so the peaks just keep growing." : le !== null && le > 0.02 ? "The points fall close to a curve: although the motion is chaotic, the next peak is nearly determined by the last one." : dist <= 3 ? `Here the recent peaks take only about ${dist} value${dist === 1 ? "" : "s"}: a periodic or settled motion.` : how.startsWith("periodic") ? `Here the recent peaks take about ${dist} values in turn: a periodic motion that closes only after several loops.` : "The peaks are still changing from loop to loop: the motion has not settled yet."}` },
    { title: "Change the parameter", text: `Slide the parameter. ${flow.name === "Lorenz system" ? "Small ρ gives a fixed point; at ρ = 28 you see the butterfly." : flow.name === "Rössler system" ? "As c grows from 2 to 5.7 a simple loop doubles, and doubles again, into chaos." : "Small c gives a fixed point; c = 28 is the chaotic double scroll."} Each change of behaviour is a bifurcation.` },
  ];
}

function mergeParams(params) {
  return Array.isArray(params) && params.length > 0 ? params : DEFAULT_PARAMS;
}

function mountPhase3d(ctx, uid) {
  const spec = ctx.spec ?? {};
  const { doc, root } = buildFrame(ctx.container, spec);
  const params = mergeParams(spec.params);
  let stepIndex = -1, play = null, actions = null;
  const panel = buildControlPanel(doc, root, params, (state, key) => {
    if (key === "system") { panel.update({ mu: flow3(String(state.system)).mu }); stepIndex = -1; play = null; stopPlay(); }
    schedule();
  });
  const setPressed = (on) => { if (actions) actions.buttons[2].setAttribute("aria-pressed", on ? "true" : "false"); };
  const ticker = makeTicker(() => {
    play = play === null ? 0 : play + 1 / 300;
    if (play >= 1) { play = null; stopPlay(); }
    schedule();
  }, 40);
  const startPlay = () => { play = 0; ticker.start(); setPressed(true); };
  const stopPlay = () => { ticker.stop(); setPressed(false); };
  const go = (i) => {
    stepIndex = i;
    if (i < 4) panel.update({ twin: TWIN_OPTIONS[0] });
    if (i === 4) panel.update({ twin: TWIN_OPTIONS[1] });
    if (i === 1 || i === 4) startPlay(); else { play = null; stopPlay(); }
    redraw();
  };
  actions = buildActions(doc, root, [
    { label: "◀ Back", secondary: true, onClick: () => go(Math.max(0, stepIndex - 1)) },
    { label: "Next step ▶", onClick: () => go(Math.min(7, stepIndex + 1)) },
    { label: "Play ▶", secondary: true, onClick: () => { if (ticker.running()) { stopPlay(); play = null; schedule(); } else startPlay(); } },
  ]);
  const stage = buildStage(doc, root, W, HGT,
    "A three-state flow: its path and fixed points in space, two nearby paths against time, the distance between them, and the return map of successive peaks");
  const walk = doc.createElement("p");
  walk.className = "zs-walk";
  root.appendChild(walk);
  const readout = buildReadout(doc, root);
  const svg = stage.svg;
  let destroyed = false, pending = false, drag = null;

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
    const el = Math.max(0, Math.min(85, drag.el + (ev.clientY - drag.y) * 0.3));
    panel.update({ azimuth: Math.round(az / 5) * 5, elevation: Math.round(el / 5) * 5 });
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
  const shownCount = (md) => {
    const n = md.path.t.length;
    return play === null ? n : Math.max(1, Math.min(n, Math.floor(play * (n - 1)) + 1));
  };
  const thin = (arr, k) => arr.slice(0, k).filter((_, i) => i % 2 === 0 || i === k - 1);

  function draw3d(md, s) {
    const g = add(svg, "g", { class: `zs-panel${stepIndex >= 0 && stepIndex < 5 ? " zs-focus" : ""}` });
    add(g, "rect", { x: 0, y: 0, width: W, height: H3, class: "zs-frame" });
    const az = (Number(s.azimuth) * Math.PI) / 180, el = (Number(s.elevation) * Math.PI) / 180;
    const c = md.flow.centre, R = md.flow.radius;
    const sc = H3 / 2 - 40;
    const S = (v) => { const p = project3((v[0] - c[0]) / R, (v[1] - c[1]) / R, (v[2] - c[2]) / R, az, el); return [W / 2 + sc * p.u, H3 / 2 + 10 - sc * p.v]; };
    const clip = add(g, "clipPath", { id: `ph3-clip-${uid}` });
    add(clip, "rect", { x: 1, y: 1, width: W - 2, height: H3 - 2 });
    const body = add(g, "g", { "clip-path": `url(#ph3-clip-${uid})` });
    const fz = 0;
    const st = niceStep(2 * R);
    for (let v = -R; v <= R + 1e-9; v += st) {
      add(body, "path", { d: poly([S([v, -R, fz]), S([v, R, fz])]), class: "zs-grid" });
      add(body, "path", { d: poly([S([-R, v, fz]), S([R, v, fz])]), class: "zs-grid" });
    }
    const axes = [[[-R, 0, 0], [R, 0, 0], "x"], [[0, -R, 0], [0, R, 0], "y"], [[0, 0, 0], [0, 0, c[2] + R], "z"]];
    for (const [a, b, name] of axes) { add(body, "path", { d: poly([S(a), S(b)]), class: "zs-axis" }); const t = S(b); text(body, t[0], t[1] - 4, name, "sim-label zs-hint"); }
    const k = shownCount(md);
    const two = String(s.twin) === TWIN_OPTIONS[1];
    if (two) add(body, "path", { d: poly(md.twin.x.slice(0, Math.min(k, md.twin.x.length)).map(S)), class: "ph-attractor ph-attractor--twin" });
    add(body, "path", { d: poly(md.path.x.slice(0, k).map(S)), class: "ph-attractor" });
    for (const q of md.fps) {
      const p = S(q.p);
      add(body, "path", { d: `M${p[0] - 5} ${p[1] - 5} L${p[0] + 5} ${p[1] + 5} M${p[0] - 5} ${p[1] + 5} L${p[0] + 5} ${p[1] - 5}`, class: `ph-fp ${q.stable ? "ph-fp--stable" : "ph-fp--saddle"}` });
    }
    const x0p = S(md.flow.x0);
    add(body, "circle", { cx: x0p[0].toFixed(1), cy: x0p[1].toFixed(1), r: 4.5, class: "ss-x0" });
    if (play !== null) {
      const a = S(md.path.x[Math.min(k, md.path.x.length) - 1]);
      add(body, "circle", { cx: a[0].toFixed(1), cy: a[1].toFixed(1), r: 5, class: "ss-now" });
      if (two) { const b = S(md.twin.x[Math.min(k, md.twin.x.length) - 1]); add(body, "circle", { cx: b[0].toFixed(1), cy: b[1].toFixed(1), r: 5, class: "ph-now2" }); }
    }
    text(g, 10, 18, "dark: the path · ✕ fixed points" + (two ? " · red: the second path" : ""), "sim-label", "start");
    text(g, 10, H3 - 10, `grid: ${sfmt(st)} · drag to turn`, "sim-label zs-hint", "start");
  }

  function axesPanel(x, w, title, focus) {
    const y = H3 + 10;
    const g = add(svg, "g", { class: `zs-panel${focus ? " zs-focus" : ""}` });
    add(g, "rect", { x, y, width: w, height: HB, class: "zs-frame" });
    text(g, x + w / 2, y + 16, title);
    return { g, left: x + 34, right: x + w - 8, topY: y + 26, botY: y + HB - 22 };
  }

  function drawTime(md, s) {
    const p = axesPanel(0, 270, "x against time", stepIndex === 4);
    const { g, left, right, topY, botY } = p;
    const end = md.flow.tEnd;
    const vals = md.path.x.map((q) => q[0]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const X = (u) => left + (u / end) * (right - left);
    const Y = (v) => botY - ((v - lo) / (hi - lo)) * (botY - topY);
    const ts = niceStep(end);
    for (let u = 0; u <= end + 1e-9; u += ts) text(g, X(u), botY + 14, sfmt(u, 2), "sim-label zs-hint");
    const ys = niceStep(hi - lo);
    for (let v = Math.ceil(lo / ys) * ys; v <= hi; v += ys) text(g, left - 4, Y(v) + 4, sfmt(v, 2), "sim-label zs-hint", "end");
    const k = shownCount(md);
    const line = (o, n) => poly(thin(o.x, n).map((q, i) => [X(o.t[Math.min(n - 1, i * 2)]), Y(q[0])]));
    if (String(s.twin) === TWIN_OPTIONS[1]) add(g, "path", { d: line(md.twin, Math.min(k, md.twin.x.length)), class: "ss-line ph-twin ph-twin--under" });
    add(g, "path", { d: line(md.path, k), class: "ss-line ss-x1" });
  }

  function drawSep(md, s) {
    const p = axesPanel(280, 240, "distance apart (log₁₀)", [4, 5].includes(stepIndex));
    const { g, left, right, topY, botY } = p;
    if (String(s.twin) !== TWIN_OPTIONS[1]) { text(g, (left + right) / 2, (topY + botY) / 2, "choose two paths to compare", "sim-label zs-hint"); return; }
    const end = md.flow.tEnd;
    const lg = md.sep.map((d) => Math.log10(Math.max(d, 1e-12)));
    const lo = -8, hi = 2;
    const X = (u) => left + (u / end) * (right - left);
    const Y = (v) => botY - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (botY - topY);
    for (let v = lo; v <= hi; v += 2) { add(g, "path", { d: `M${left} ${Y(v).toFixed(1)} H${right}`, class: "zs-grid" }); text(g, left - 4, Y(v) + 4, String(v), "sim-label zs-hint", "end"); }
    const ts = niceStep(end);
    for (let u = 0; u <= end + 1e-9; u += ts) text(g, X(u), botY + 14, sfmt(u, 2), "sim-label zs-hint");
    const k = Math.min(shownCount(md), lg.length);
    add(g, "path", { d: poly(thin(lg, k).map((v, i) => [X(md.path.t[Math.min(k - 1, i * 2)]), Y(v)])), class: "ss-line ph-twin" });
  }

  function drawReturn(md) {
    const p = axesPanel(530, 230, "next peak of z vs this one", stepIndex === 6);
    const { g, left, right, topY, botY } = p;
    const pk = md.peaks;
    if (pk.length < 2) { text(g, (left + right) / 2, (topY + botY) / 2, "fewer than two peaks here", "sim-label zs-hint"); return; }
    let lo = Math.min(...pk), hi = Math.max(...pk);
    const pad = Math.max(0.5, 0.08 * (hi - lo)); lo -= pad; hi += pad;
    const X = (v) => left + ((v - lo) / (hi - lo)) * (right - left);
    const Y = (v) => botY - ((v - lo) / (hi - lo)) * (botY - topY);
    add(g, "path", { d: `M${X(lo)} ${Y(lo)} L${X(hi)} ${Y(hi)}`, class: "zs-grid" });
    const st = niceStep(hi - lo);
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) { text(g, X(v), botY + 14, sfmt(v, 1), "sim-label zs-hint"); text(g, left - 4, Y(v) + 4, sfmt(v, 1), "sim-label zs-hint", "end"); }
    for (let i = 0; i + 1 < pk.length; i++) add(g, "circle", { cx: X(pk[i]).toFixed(1), cy: Y(pk[i + 1]).toFixed(1), r: 1.8, class: "ph-peak" });
  }

  function redraw() {
    if (destroyed) return;
    const s = panel.state;
    const md = model3(s);
    stage.clear();
    draw3d(md, s);
    drawTime(md, s);
    drawSep(md, s);
    drawReturn(md);
    const steps = walkSteps3(md);
    walk.textContent = stepIndex < 0
      ? "Press Next step ▶ to walk through the system one idea at a time."
      : `Step ${stepIndex + 1} of ${steps.length}: ${steps[stepIndex].title}. ${steps[stepIndex].text}`;
    actions.buttons[0].disabled = stepIndex <= 0;
    actions.buttons[1].disabled = stepIndex >= steps.length - 1;
    const end = md.path.x[md.path.x.length - 1];
    readout.textContent = [
      `${md.flow.name}: ${md.flow.eq}, ${md.flow.muName} = ${sfmt(md.mu)}.`,
      md.fps.length ? `Fixed points: ${md.fps.map((q) => v3(q.p)).join(", ")}.` : "No fixed points.",
      md.le === null ? "" : `Largest Lyapunov exponent ≈ ${fmt(md.le, 3)}: ${behaviour(md)}.`,
      `At t = ${sfmt(md.path.t[md.path.t.length - 1], 1)} the state is ${v3(end)}.`,
    ].filter(Boolean).join(" ");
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
registerWidget("phase-3d", (ctx) => mountPhase3d(ctx, ++uidCounter));
