// src/widgets/types/phase-portrait.js
//
// `phase-portrait` — a two-state system x′ = f(x, y), y′ = g(x, y) seen three
// ways at once:
//
//   - the phase plane (left): arrows give the velocity at each point; the
//     nullclines (x′ = 0 and y′ = 0) cross at the fixed points, numbered and
//     marked by type; the path from the start (click the plane to move it);
//     the saddles' stable and unstable manifolds; optionally a whole portrait
//     of paths;
//   - the time plot (top right): the two states against time;
//   - bottom right: the trace–determinant plane with one point per fixed point,
//     or the bifurcation diagram (fixed points, and cycle extremes, against μ).
//
// "Next step ▶" walks through eight steps; "Play ▶" draws the path in time.
//
// Params keys, in order: system (select: FLOW2_OPTIONS from ../sims/phase.js),
// mu (range, the system's parameter), x0, y0 (range, the start), lines
// (select: LINE_OPTIONS), paths (select: PATH_OPTIONS), diagram (select:
// DIAGRAM_OPTIONS). Styled by the .zs-*, .ss-* and .ph-* classes.

import { registerWidget } from "../registry.js";
import { buildFrame, buildControlPanel, buildActions, buildReadout, buildStage, svgEl, makeTicker } from "../sim-kit.js";
import { sfmt } from "../sims/eigen.js";
import {
  FLOWS2, FLOW2_OPTIONS, flow2, field2, orbit, analyse, eigText, manifolds, nullclines, limitCycle, bifurcationSweep,
} from "../sims/phase.js";
import { niceStep } from "./state-plane.js";

export const LINE_OPTIONS = ["nullclines shown", "nullclines hidden"];
export const PATH_OPTIONS = ["one path from the start", "a whole portrait"];
export const DIAGRAM_OPTIONS = ["trace–determinant plane", "bifurcation diagram"];

export const DEFAULT_PARAMS = [
  { key: "system", label: "System", control: "select", options: FLOW2_OPTIONS, default: FLOWS2[0].name },
  { key: "mu", label: "Parameter μ", control: "range", min: -2, max: 2, step: 0.05, default: 0.25 },
  { key: "x0", label: "Start x", control: "range", min: -7, max: 7, step: 0.1, default: 2.5 },
  { key: "y0", label: "Start y", control: "range", min: -4, max: 4, step: 0.1, default: 0 },
  { key: "lines", label: "Nullclines", control: "select", options: LINE_OPTIONS, default: LINE_OPTIONS[0] },
  { key: "paths", label: "Paths", control: "select", options: PATH_OPTIONS, default: PATH_OPTIONS[0] },
  { key: "diagram", label: "Lower diagram", control: "select", options: DIAGRAM_OPTIONS, default: DIAGRAM_OPTIONS[0] },
];

const W = 760, HGT = 450;
const PW = 440;
const RX = PW + 10, RW = W - RX, RH = (HGT - 10) / 2;
const v2 = (p) => `(${sfmt(p[0], 2)}, ${sfmt(p[1], 2)})`;

const sweepCache = new Map();
/** Fixed points against μ, plus cycle extremes for the systems that oscillate. */
export function sweep(flow) {
  if (sweepCache.has(flow.name)) return sweepCache.get(flow.name);
  const fixed = bifurcationSweep(flow, -2, 2, 161);
  const cycles = [];
  if (["Van der Pol oscillator", "Hopf normal form", "FitzHugh–Nagumo neuron", "glycolysis oscillator"].includes(flow.name)) {
    for (let i = 0; i <= 40; i++) {
      const mu = -2 + i * 0.1;
      const a = analyse(flow, mu)[0];
      if (!a || a.stable) continue;
      const c = limitCycle(flow, mu, [a.p[0] + 0.1, a.p[1]]);
      if (c) cycles.push({ mu, xmin: c.xmin, xmax: c.xmax });
    }
  }
  const out = { fixed, cycles };
  sweepCache.set(flow.name, out);
  return out;
}

/** Everything the panels, the readout and the walk-through need. */
export function model(state) {
  let flow;
  try { flow = flow2(String(state.system)); } catch { flow = FLOWS2[0]; }
  const mu = Number.isFinite(Number(state.mu)) ? Number(state.mu) : flow.mu;
  const x0 = [Number(state.x0) || 0, Number(state.y0) || 0];
  const F = field2(flow, mu);
  const [a, b, c, d] = flow.view;
  const bound = 3 * Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
  const path = orbit(F, x0, { tEnd: flow.tEnd, h: 0.02, bound });
  const fps = analyse(flow, mu);
  const cycle = limitCycle(flow, mu, x0);
  const end = path.x[path.x.length - 1];
  const near = fps.findIndex((q) => Math.hypot(q.p[0] - end[0], q.p[1] - end[1]) < 0.12);
  const escaped = path.t[path.t.length - 1] < flow.tEnd - 0.03;
  return { flow, mu, x0, F, path, fps, cycle, end, near, escaped, bound };
}

/** True when the closed loop found is one of a family round a centre, not an isolated limit cycle. */
export const isNeutral = (md) => !!md.cycle && md.fps.some((q) => q.kind === "centre of the linearisation");

export const saddlesOf = (md) => md.fps.map((q, i) => ({ q, i })).filter((o) => o.q.kind === "saddle");

/** Where the path from the start ends up, in words. */
export function fate(md) {
  if (md.escaped) {
    const [a, b, c, d] = md.flow.view;
    const i = md.path.x.findIndex((p) => p[0] < a || p[0] > b || p[1] < c || p[1] > d);
    return `the path leaves the picture at t = ${sfmt(md.path.t[Math.max(i, 0)], 1)} and runs off`;
  }
  if (isNeutral(md)) return `the path is a closed orbit of period ${sfmt(md.cycle.period, 2)}, x running from ${sfmt(md.cycle.xmin, 2)} to ${sfmt(md.cycle.xmax, 2)}; neighbouring starts give neighbouring loops, so no loop attracts`;
  if (md.cycle) return `the path settles onto a closed loop (a limit cycle) of period ${sfmt(md.cycle.period, 2)}, x running from ${sfmt(md.cycle.xmin, 2)} to ${sfmt(md.cycle.xmax, 2)}`;
  if (md.near >= 0) return `by t = ${sfmt(md.flow.tEnd, 0)} the path ends next to fixed point ${md.near + 1}, ${v2(md.fps[md.near].p)}`;
  return `by t = ${sfmt(md.flow.tEnd, 0)} the path is at ${v2(md.end)}, still moving`;
}

const fpList = (md) => md.fps.length
  ? md.fps.map((q, i) => `${i + 1} at ${v2(q.p)}: ${q.kind}, eigenvalues ${eigText(q.e)}`).join("; ")
  : "none in the picture";

/** The eight walk-through steps for the current controls. */
export function walkSteps(md) {
  const { flow, mu, x0, fps } = md;
  const f0 = md.F(x0);
  const sads = saddlesOf(md);
  const focus = sads.length ? sads[0] : (fps.length ? { q: fps[0], i: 0 } : null);
  const centreCount = fps.filter((q) => !q.decided).length;
  let six;
  if (!focus) six = "There is no fixed point in the picture for this μ, so every path just flows through. Change μ to bring fixed points back.";
  else {
    const q = focus.q, J = q.J;
    const dirs = q.e.kind === "real" ? ` Its eigen-directions are drawn as straight dashed lines through the point: λ = ${sfmt(q.e.values[0])} and λ = ${sfmt(q.e.values[1])}.` : "";
    const sad = q.kind === "saddle" ? " For a saddle, the green curves are its manifolds: paths that run into the point (stable manifold, dashed) and paths that run out of it (unstable, solid). The stable manifold often splits the plane into regions with different fates." : "";
    six = `Close to a fixed point the system behaves like its linearisation, x′ = J·(x − x*), where J holds the partial derivatives. At point ${focus.i + 1}, ${v2(q.p)}, J = [[${sfmt(J[0][0])}, ${sfmt(J[0][1])}], [${sfmt(J[1][0])}, ${sfmt(J[1][1])}]] with eigenvalues ${eigText(q.e)}: ${q.kind}.${dirs}${sad}${!q.decided ? " Here the linearisation cannot decide: the nonlinear terms do." : ""}`;
  }
  return [
    { title: "The state is a point", text: `This system has two states, ${flow.states.join(" and ")}, with ${flow.eq}. Its state is a point in this plane, the phase plane (the circle marks the start ${v2(x0)}). The parameter μ is the ${flow.muName}: now ${sfmt(mu)}.` },
    { title: "The rule is a field of arrows", text: `At every point the equations give a velocity. At the start ${v2(x0)} it is ${v2(f0)}${Math.hypot(f0[0], f0[1]) < 1e-9 ? ": zero, so the start is itself a fixed point" : ""}. The arrows show the direction everywhere; darker arrows are faster. Nothing depends on the clock, only on where the state is.` },
    { title: "Nullclines and fixed points", text: `On the blue nullcline x′ = 0, so paths cross it vertically; on the amber one y′ = 0, so they cross it horizontally. Where the two curves cross both vanish: a fixed point, where the state stays for ever. Here: ${fpList(md)}.` },
    { title: "Follow the arrows", text: `The dark curve is the path from the start, tangent to the arrows. The time plot shows the two states along it. Here ${fate(md)}. Two paths of this system can never cross: from one point there is only one velocity.` },
    { title: "The kinds of fixed point", text: `Each point is classified by its linearisation: the trace and determinant of J, plotted bottom right. Below the axis (det < 0) is a saddle; above it, left of the vertical axis is stable and right is unstable; above the parabola det = tr²/4 the paths spiral, below it they do not. Filled markers are stable, open markers unstable or undecided, crosses saddles.${centreCount ? ` ${centreCount === 1 ? "One point sits" : "Some points sit"} on a borderline where the linearisation does not decide.` : ""}` },
    { title: "Zoom in: linearisation", text: six },
    { title: "The whole portrait", text: `Paths started all over the plane give the phase portrait: the long-run behaviour of every start at a glance. ${isNeutral(md) ? "Here the paths round the centre are closed loops, one inside another: each start stays on its own loop." : md.cycle ? "Here paths wind onto a closed loop, a limit cycle." : fps.filter((q) => q.stable).length > 1 ? "Here there are several stable points, and each one collects the starts in its own basin of attraction." : fps.filter((q) => q.stable).length === 1 ? "Here one stable point collects the starts near it." : fps.some((q) => !q.decided) ? "Here the linearisation cannot say whether the borderline point is stable: look at the paths." : "Here no fixed point is stable."}` },
    { title: "Change the parameter", text: `Now the bifurcation diagram, bottom right: the x-coordinate of each fixed point for every μ from −2 to 2 (filled stable, open unstable or undecided)${["Van der Pol oscillator", "Hopf normal form", "FitzHugh–Nagumo neuron", "glycolysis oscillator"].includes(flow.name) ? ", and the highest and lowest x of the cycle where there is one (bars)" : ""}. Slide μ: the vertical line follows. A value of μ where points appear, vanish or change stability is a bifurcation.` },
  ];
}

function mergeParams(params) {
  return Array.isArray(params) && params.length > 0 ? params : DEFAULT_PARAMS;
}

function mountPhasePortrait(ctx, uid) {
  const spec = ctx.spec ?? {};
  const { doc, root } = buildFrame(ctx.container, spec);
  const params = mergeParams(spec.params);
  let stepIndex = -1, play = null, actions = null;
  const panel = buildControlPanel(doc, root, params, (state, key) => {
    if (key === "system") {
      const f = flow2(String(state.system));
      panel.update({ mu: f.mu, x0: f.x0[0], y0: f.x0[1] });
      stepIndex = -1; play = null; stopPlay();
    }
    schedule();
  });
  const setPressed = (on) => { if (actions) actions.buttons[2].setAttribute("aria-pressed", on ? "true" : "false"); };
  const ticker = makeTicker(() => {
    play = play === null ? 0 : play + 1 / 150;
    if (play >= 1) { play = null; stopPlay(); }
    schedule();
  }, 40);
  const startPlay = () => { play = 0; ticker.start(); setPressed(true); };
  const stopPlay = () => { ticker.stop(); setPressed(false); };
  const go = (i) => {
    stepIndex = i;
    if (i === 1 || i === 0) panel.update({ paths: PATH_OPTIONS[0] });
    if (i === 2) panel.update({ lines: LINE_OPTIONS[0] });
    if (i === 3) { panel.update({ paths: PATH_OPTIONS[0] }); startPlay(); }
    if (i === 4) panel.update({ diagram: DIAGRAM_OPTIONS[0] });
    if (i === 6) panel.update({ paths: PATH_OPTIONS[1] });
    if (i === 7) panel.update({ diagram: DIAGRAM_OPTIONS[1] });
    if (i !== 3) { play = null; stopPlay(); }
    redraw();
  };
  actions = buildActions(doc, root, [
    { label: "◀ Back", secondary: true, onClick: () => go(Math.max(0, stepIndex - 1)) },
    { label: "Next step ▶", onClick: () => go(Math.min(7, stepIndex + 1)) },
    { label: "Play ▶", secondary: true, onClick: () => { if (ticker.running()) { stopPlay(); play = null; schedule(); } else startPlay(); } },
  ]);
  const stage = buildStage(doc, root, W, HGT,
    "A two-state nonlinear system: the phase plane with arrows, nullclines, fixed points and paths, the states against time, and a diagram of the fixed points");
  const walk = doc.createElement("p");
  walk.className = "zs-walk";
  root.appendChild(walk);
  const readout = buildReadout(doc, root);
  const svg = stage.svg;
  let destroyed = false, pending = false;

  let plane = null; // pixel ↔ state transform of the last drawing, for clicks

  const onClick = (ev) => {
    const box = svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
    if (!box || !box.width || !plane) return;
    const px = ((ev.clientX - box.left) * W) / box.width, py = ((ev.clientY - box.top) * HGT) / box.height;
    if (px > PW || px < 0 || py < 0 || py > HGT) return;
    const x = Math.max(-7, Math.min(7, Math.round(plane.invX(px) * 10) / 10));
    const y = Math.max(-4, Math.min(4, Math.round(plane.invY(py) * 10) / 10));
    panel.update({ x0: x, y0: y });
    play = null; stopPlay();
    schedule();
  };
  svg.addEventListener("click", onClick);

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
  const arrowPath = (a, b, head = 5) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1) return "";
    const ux = dx / len, uy = dy / len, s = Math.min(head, len / 2);
    const l = [b[0] - s * ux + 0.5 * s * uy, b[1] - s * uy - 0.5 * s * ux];
    const r = [b[0] - s * ux - 0.5 * s * uy, b[1] - s * uy + 0.5 * s * ux];
    return `${poly([a, b])} M${l[0].toFixed(1)} ${l[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)} L${r[0].toFixed(1)} ${r[1].toFixed(1)}`;
  };
  const shownCount = (md) => {
    const n = md.path.t.length;
    return play === null ? n : Math.max(1, Math.min(n, Math.floor(play * (n - 1)) + 1));
  };
  const marker = (parent, p, q, i, label = String(i + 1)) => {
    const cls = `ph-fp ${q.stable ? "ph-fp--stable" : q.kind === "saddle" ? "ph-fp--saddle" : "ph-fp--open"}`;
    if (q.kind === "saddle") add(parent, "path", { d: `M${p[0] - 5} ${p[1] - 5} L${p[0] + 5} ${p[1] + 5} M${p[0] - 5} ${p[1] + 5} L${p[0] + 5} ${p[1] - 5}`, class: cls });
    else add(parent, "circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 5.5, class: cls });
    text(parent, p[0] + 9, p[1] - 7, label, "sim-label ph-num", "start");
  };

  function drawPlane(md, s) {
    const [x0v, x1v, y0v, y1v] = md.flow.view;
    const g = add(svg, "g", { class: `zs-panel${[0, 1, 2, 3, 5, 6].includes(stepIndex) ? " zs-focus" : ""}` });
    add(g, "rect", { x: 0, y: 0, width: PW, height: HGT, class: "zs-frame" });
    const cap = 38;
    const sx = (PW - 12) / (x1v - x0v), sy = (HGT - cap - 24) / (y1v - y0v);
    const S = (p) => [6 + sx * (p[0] - x0v), cap + sy * (y1v - p[1])];
    plane = { invX: (px) => x0v + (px - 6) / sx, invY: (py) => y1v - (py - cap) / sy };
    const clip = add(g, "clipPath", { id: `ph-clip-${uid}` });
    add(clip, "rect", { x: 1, y: cap, width: PW - 2, height: HGT - cap - 24 });
    const body = add(g, "g", { "clip-path": `url(#ph-clip-${uid})` });
    const tx = niceStep(x1v - x0v), ty = niceStep(y1v - y0v);
    for (let v = Math.ceil(x0v / tx) * tx; v <= x1v + 1e-9; v += tx) {
      add(body, "path", { d: poly([S([v, y0v]), S([v, y1v])]), class: Math.abs(v) < tx / 2 ? "zs-axis" : "zs-grid" });
      text(g, S([v, y0v])[0], HGT - 10, sfmt(v, 2), "sim-label zs-hint");
    }
    for (let v = Math.ceil(y0v / ty) * ty; v <= y1v + 1e-9; v += ty) {
      add(body, "path", { d: poly([S([x0v, v]), S([x1v, v])]), class: Math.abs(v) < ty / 2 ? "zs-axis" : "zs-grid" });
      if (S([x0v, v])[1] < HGT - 40) text(body, 8, S([x0v, v])[1] - 3, sfmt(v, 2), "sim-label zs-hint", "start");
    }
    // Arrow field.
    const nx = 17, ny = 15;
    const arrows = [];
    let top = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const p = [x0v + ((i + 0.5) * (x1v - x0v)) / nx, y0v + ((j + 0.5) * (y1v - y0v)) / ny];
      const f = md.F(p);
      const v = [f[0] * sx, f[1] * sy], sp = Math.hypot(v[0], v[1]);
      top = Math.max(top, sp);
      arrows.push({ c: S(p), v, sp });
    }
    for (const q of arrows) {
      if (q.sp < 1e-9) continue;
      const len = 9, d = [q.v[0] / q.sp, -q.v[1] / q.sp];
      add(body, "path", { d: arrowPath([q.c[0] - d[0] * len, q.c[1] - d[1] * len], [q.c[0] + d[0] * len, q.c[1] + d[1] * len]), class: "ss-field", "stroke-opacity": (0.2 + 0.6 * Math.pow(q.sp / (top || 1), 0.35)).toFixed(2) });
    }
    if (String(s.lines) !== LINE_OPTIONS[1]) {
      const nc = nullclines(md.flow, md.mu, 90);
      const seg = (list) => list.map((e) => poly(e.map(S))).join(" ");
      add(body, "path", { d: seg(nc.x), class: "ph-null ph-null--x" });
      add(body, "path", { d: seg(nc.y), class: "ph-null ph-null--y" });
    }
    if (String(s.paths) === PATH_OPTIONS[1]) {
      const n = 6;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const p = [x0v + ((i + 0.5) * (x1v - x0v)) / n, y0v + ((j + 0.5) * (y1v - y0v)) / n];
        const o = orbit(md.F, p, { tEnd: md.flow.tEnd, h: 0.05, bound: md.bound });
        add(body, "path", { d: poly(o.x.map(S)), class: "ph-portrait" });
        const k = Math.min(o.x.length - 2, 4);
        if (k >= 0) { const a = S(o.x[k]), b = S(o.x[k + 1]); const d = arrowPath([2 * a[0] - b[0], 2 * a[1] - b[1]], b, 6); if (d) add(body, "path", { d, class: "ph-portrait ph-portrait--head" }); }
      }
    }
    // Saddle manifolds from step 6 on, or with the whole portrait.
    const showMan = stepIndex >= 5 || String(s.paths) === PATH_OPTIONS[1];
    const sads = saddlesOf(md);
    if (showMan) for (const { q } of sads) {
      for (const m of manifolds(md.flow, md.mu, q, { tEnd: md.flow.tEnd, h: 0.02 })) {
        add(body, "path", { d: poly(m.x.map(S)), class: `ph-manifold ${m.unstable ? "ph-manifold--out" : "ph-manifold--in"}` });
      }
    }
    // Eigen-directions at the walk-through's chosen point.
    if (stepIndex === 5 && md.fps.length) {
      const q = sads.length ? sads[0].q : md.fps[0];
      if (q.e.kind === "real") q.e.vectors.forEach((u, i) => {
        const L = 0.3 * (x1v - x0v), n = Math.hypot(u[0], u[1]);
        add(body, "path", { d: poly([S([q.p[0] - (L * u[0]) / n, q.p[1] - (L * u[1]) / n]), S([q.p[0] + (L * u[0]) / n, q.p[1] + (L * u[1]) / n])]), class: `eg-eigline eg-e${i}` });
      });
    }
    const k = shownCount(md);
    add(body, "path", { d: poly(md.path.x.slice(0, k).map(S)), class: "ss-traj" });
    md.fps.forEach((q, i) => marker(body, S(q.p), q, i));
    const st = S(md.x0);
    add(body, "circle", { cx: st[0].toFixed(1), cy: st[1].toFixed(1), r: 4.5, class: "ss-x0" });
    text(body, st[0] + 8, st[1] + 14, "start", "sim-label", "start");
    if (play !== null) { const q = S(md.path.x[k - 1]); add(body, "circle", { cx: q[0].toFixed(1), cy: q[1].toFixed(1), r: 6, class: "ss-now" }); }
    text(g, 10, 16, `→ ${md.flow.states[0]}   ↑ ${md.flow.states[1]}   (click to move the start)`, "sim-label", "start");
    text(g, 10, 32, "● stable  ○ unstable  ✕ saddle · blue x′ = 0 · amber y′ = 0", "sim-label zs-hint", "start");
  }

  function drawTime(md) {
    const g = add(svg, "g", { class: `zs-panel${stepIndex === 3 ? " zs-focus" : ""}` });
    add(g, "rect", { x: RX, y: 0, width: RW, height: RH, class: "zs-frame" });
    text(g, RX + RW / 2, 16, "the states along the path, against time");
    const { t, x } = md.path;
    const end = md.flow.tEnd;
    const [x0v, x1v, y0v, y1v] = md.flow.view;
    const vals = [0, ...x.flat()].map((v) => Math.max(1.5 * Math.min(x0v, y0v, -1), Math.min(1.5 * Math.max(x1v, y1v, 1), v)));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = 0.08 * (hi - lo); lo -= pad; hi += pad;
    const left = RX + 36, right = RX + RW - 10, topY = 26, botY = RH - 24;
    const X = (u) => left + (u / end) * (right - left);
    const Y = (v) => botY - ((v - lo) / (hi - lo)) * (botY - topY);
    const clip = add(g, "clipPath", { id: `ph-t-clip-${uid}` });
    add(clip, "rect", { x: left, y: topY, width: right - left, height: botY - topY });
    add(g, "path", { d: `M${left} ${Y(0).toFixed(1)} H${right}`, class: "zs-axis" });
    const ts = niceStep(end);
    for (let u = 0; u <= end + 1e-9; u += ts) {
      add(g, "path", { d: `M${X(u).toFixed(1)} ${botY} v3`, class: "zs-axis" });
      text(g, X(u), botY + 14, sfmt(u, 2), "sim-label zs-hint");
    }
    const ys = niceStep(hi - lo);
    for (let v = Math.ceil(lo / ys) * ys; v <= hi; v += ys) text(g, left - 4, Y(v) + 4, sfmt(v, 2), "sim-label zs-hint", "end");
    const k = shownCount(md);
    const body = add(g, "g", { "clip-path": `url(#ph-t-clip-${uid})` });
    for (const [i, cls] of [[0, "ss-x1"], [1, "ss-x2"]]) add(body, "path", { d: poly(x.slice(0, k).map((p, j) => [X(t[j]), Y(p[i])])), class: `ss-line ${cls}` });
    if (play !== null) add(g, "path", { d: `M${X(t[k - 1]).toFixed(1)} ${topY} V${botY}`, class: "zs-probe-line" });
    text(g, left + 4, topY + 10, md.flow.states[0], "sim-label ss-x1-text", "start");
    text(g, right - 4, topY + 10, md.flow.states[1], "sim-label ss-x2-text", "end");
  }

  function drawTraceDet(md) {
    const y0 = RH + 10;
    const g = add(svg, "g", { class: `zs-panel${[4, 5].includes(stepIndex) ? " zs-focus" : ""}` });
    add(g, "rect", { x: RX, y: y0, width: RW, height: RH, class: "zs-frame" });
    text(g, RX + RW / 2, y0 + 16, "trace (→) and determinant (↑) of J");
    const trs = md.fps.map((q) => q.tr), dets = md.fps.map((q) => q.det);
    const R = Math.min(8, Math.max(2.5, ...trs.map((v) => 1.2 * Math.abs(v)), ...dets.map((v) => 1.2 * Math.abs(v))));
    const left = RX + 8, right = RX + RW - 8, topY = y0 + 24, botY = y0 + RH - 8;
    const X = (v) => (left + right) / 2 + (v / R) * ((right - left) / 2);
    const Y = (v) => topY + ((R - v) / (1.6 * R)) * (botY - topY);
    const clip = add(g, "clipPath", { id: `ph-d-clip-${uid}` });
    add(clip, "rect", { x: left, y: topY, width: right - left, height: botY - topY });
    const body = add(g, "g", { "clip-path": `url(#ph-d-clip-${uid})` });
    add(body, "path", { d: `M${left} ${Y(0).toFixed(1)} H${right} M${X(0).toFixed(1)} ${topY} V${botY}`, class: "zs-axis" });
    const par = [];
    for (let i = 0; i <= 80; i++) { const tr = -R + (2 * R * i) / 80; par.push([X(tr), Y((tr * tr) / 4)]); }
    add(body, "path", { d: poly(par), class: "ph-parabola" });
    text(body, left + 6, botY - 6, "saddles (det < 0)", "sim-label zs-hint", "start");
    text(body, X(-R * 0.45), topY + 12, "stable spirals", "sim-label zs-hint");
    text(body, X(R * 0.45), topY + 12, "unstable spirals", "sim-label zs-hint");
    text(body, left + 4, Y(R * 0.12), "stable nodes", "sim-label zs-hint", "start");
    text(body, right - 4, Y(R * 0.12), "unstable nodes", "sim-label zs-hint", "end");
    // Points with the same trace and determinant share one marker and label.
    const groups = [];
    md.fps.forEach((q, i) => {
      const g0 = groups.find((o) => Math.abs(o.q.tr - q.tr) < 1e-3 && Math.abs(o.q.det - q.det) < 1e-3);
      if (g0) g0.ids.push(i + 1); else groups.push({ q, i, ids: [i + 1] });
    });
    for (const o of groups) marker(body, [Math.max(left + 6, Math.min(right - 30, X(o.q.tr))), Math.max(topY + 6, Math.min(botY - 6, Y(o.q.det)))], o.q, o.i, o.ids.join(", "));
  }

  function drawBifurcation(md) {
    const y0 = RH + 10;
    const g = add(svg, "g", { class: `zs-panel${stepIndex === 7 ? " zs-focus" : ""}` });
    add(g, "rect", { x: RX, y: y0, width: RW, height: RH, class: "zs-frame" });
    text(g, RX + RW / 2, y0 + 16, "fixed points' x against μ");
    const { fixed, cycles } = sweep(md.flow);
    const [x0v, x1v] = md.flow.view;
    const left = RX + 34, right = RX + RW - 10, topY = y0 + 24, botY = y0 + RH - 24;
    const X = (m) => left + ((m + 2) / 4) * (right - left);
    const Y = (v) => botY - ((v - x0v) / (x1v - x0v)) * (botY - topY);
    const clip = add(g, "clipPath", { id: `ph-b-clip-${uid}` });
    add(clip, "rect", { x: left, y: topY, width: right - left, height: botY - topY });
    const body = add(g, "g", { "clip-path": `url(#ph-b-clip-${uid})` });
    if (x0v < 0 && x1v > 0) add(body, "path", { d: `M${left} ${Y(0).toFixed(1)} H${right}`, class: "zs-axis" });
    for (let m = -2; m <= 2; m++) { add(g, "path", { d: `M${X(m)} ${botY} v3`, class: "zs-axis" }); text(g, X(m), botY + 14, sfmt(m, 0), "sim-label zs-hint"); }
    const ys = niceStep(x1v - x0v);
    for (let v = Math.ceil(x0v / ys) * ys; v <= x1v + 1e-9; v += ys) text(g, left - 4, Y(v) + 4, sfmt(v, 2), "sim-label zs-hint", "end");
    for (const c of cycles) add(body, "path", { d: `M${X(c.mu).toFixed(1)} ${Y(c.xmin).toFixed(1)} V${Y(c.xmax).toFixed(1)}`, class: "ph-cycle" });
    for (const p of fixed) add(body, "circle", { cx: X(p.mu).toFixed(1), cy: Y(p.x).toFixed(1), r: p.stable ? 1.8 : 1.3, class: p.stable ? "ph-branch" : "ph-branch ph-branch--open" });
    add(body, "path", { d: `M${X(md.mu).toFixed(1)} ${topY} V${botY}`, class: "zs-probe-line" });
    md.fps.forEach((q, i) => marker(body, [X(md.mu), Y(q.p[0])], q, i));
    text(g, X(1.5), botY + 14, "μ →", "sim-label zs-hint");
  }

  function redraw() {
    if (destroyed) return;
    const s = panel.state;
    const md = model(s);
    stage.clear();
    drawPlane(md, s);
    drawTime(md);
    if (String(s.diagram) === DIAGRAM_OPTIONS[1]) drawBifurcation(md); else drawTraceDet(md);
    const steps = walkSteps(md);
    walk.textContent = stepIndex < 0
      ? "Press Next step ▶ to walk through the system one idea at a time."
      : `Step ${stepIndex + 1} of ${steps.length}: ${steps[stepIndex].title}. ${steps[stepIndex].text}`;
    actions.buttons[0].disabled = stepIndex <= 0;
    actions.buttons[1].disabled = stepIndex >= steps.length - 1;
    readout.textContent = [
      `${md.flow.name}: ${md.flow.eq}, with μ = ${sfmt(md.mu)} (${md.flow.muName}).`,
      `Fixed points: ${fpList(md)}.`,
      `From ${v2(md.x0)}, ${fate(md)}.`,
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
      svg.removeEventListener("click", onClick);
    },
  };
}

let uidCounter = 0;
registerWidget("phase-portrait", (ctx) => mountPhasePortrait(ctx, ++uidCounter));
