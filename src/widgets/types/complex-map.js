// src/widgets/types/complex-map.js
//
// `complex-map` — a function of a complex variable, w = f(z), seen as a map
// from one plane to another:
//
//   - the z-plane (left): a grid (square or polar), a probe point z you can
//     move (sliders, or click the plane) and a small square round it;
//   - the w-plane (right): the image of the grid, of the probe, and of the
//     small square under f;
//   - optionally a colour wash on both planes: the colour of a point of the
//     z-plane is the colour of its image in the w-plane (hue from the angle of
//     w, a lightness band for each doubling of |w|), so the wash on the right
//     is the colour key.
//
// The readout gives f(z), the local scale and turn |f′|, arg f′ (or, for a
// function that is not analytic, the Jacobian), the ratio of the largest to the
// smallest stretch (1 when the map is conformal) and the Cauchy–Riemann
// differences. "Next step ▶" walks through eight ideas.
//
// Params keys, in order: fn (select: MAP_OPTIONS from ../sims/complex.js),
// re, im (range, the probe), grid (select: GRID_OPTIONS), wash (select:
// WASH_OPTIONS). No config. Styled by the .zs-* and .cm-* classes.

import { registerWidget } from "../registry.js";
import { buildFrame, buildControlPanel, buildActions, buildReadout, buildStage, svgEl } from "../sim-kit.js";
import { sfmt } from "../sims/eigen.js";
import {
  MAP_FUNCS, MAP_OPTIONS, GRID_OPTIONS, WASH_OPTIONS, mapFunc, probeInfo, gridLines, mapPolyline, probeSquare,
  washColour, Z,
} from "../sims/complex.js";
import { niceStep } from "./state-plane.js";

export const DEFAULT_PARAMS = [
  { key: "fn", label: "Function", control: "select", options: MAP_OPTIONS, default: MAP_OPTIONS[0] },
  { key: "re", label: "Probe Re z", control: "range", min: -2, max: 2, step: 0.05, default: 0.8 },
  { key: "im", label: "Probe Im z", control: "range", min: -2, max: 2, step: 0.05, default: 0.6 },
  { key: "grid", label: "Grid", control: "select", options: GRID_OPTIONS, default: GRID_OPTIONS[0] },
  { key: "wash", label: "Colour wash", control: "select", options: WASH_OPTIONS, default: WASH_OPTIONS[0] },
];

/** Half-width of the z-plane window. */
export const ZVIEW = 2;
const W = 760, HGT = 400;
const PW = 370, PX2 = W - PW, TOP = 30, SIDE = PW - 12;
const WASH_N = 36;
const SQUARE = 0.2;

/** A complex number as text: a + bi. */
export function cx(z, d = 2) {
  if (!Number.isFinite(z[0]) || !Number.isFinite(z[1])) return "∞";
  const re = sfmt(z[0], d), im = sfmt(Math.abs(z[1]), d);
  if (Math.abs(z[1]) < 0.5 * 10 ** -d) return re;
  const unit = (t) => (t === "1" ? "i" : t === "−1" ? "−i" : `${t}i`);
  if (Math.abs(z[0]) < 0.5 * 10 ** -d) return unit(sfmt(z[1], d));
  return `${re} ${z[1] < 0 ? "−" : "+"} ${unit(im)}`;
}

/** The numbers the readout and the walk-through quote, for the chosen state. */
export function model(s) {
  const m = mapFunc(String(s.fn));
  // "+ 0" turns −0 (a click just below the axis rounds to −0) into +0, so that on the
  // cut the principal value (Arg = +π) is used, not atan2(−0, x) = −π.
  const z = [Number(s.re) + 0, Number(s.im) + 0];
  const info = probeInfo(m, z);
  const singular = (m.singular ?? []).some((p) => Math.hypot(z[0] - p[0], z[1] - p[1]) < 1e-9);
  const onCut = !singular && !!m.cut && z[0] < 0 && Math.abs(z[1]) < 1e-4;
  // A critical point: f′ = 0 (analytic), or both stretches vanish (z·|z| at 0). The
  // turn and the stretch ratio are not defined there (the finite differences give noise).
  const critical = !singular && !onCut && (m.df ? info.scale < 1e-9 : info.s1 < 1e-4);
  return { m, z, info, singular, onCut, critical };
}

/** The eight walk-through steps for the chosen function and probe. */
export function walkSteps(md, s) {
  const { m, z, info, singular, onCut } = md;
  const analytic = !!m.df;
  const grid = String(s.grid);
  const gridText = grid === "polar grid"
    ? "circles about the origin (radii ¼ to 2) and rays every 15°"
    : "horizontal and vertical lines a quarter of a unit apart";
  if (singular) {
    return [
      { title: "Two planes", text: `The left plane holds z, the right plane holds w = f(z) for ${m.eq}.` },
      { title: "The probe is at a singularity", text: `The probe sits at z = ${cx(z)}, where ${m.name} is not defined or has no derivative. Move the probe off this point with Probe Re z or Probe Im z to read the rest of the walk-through.` },
    ];
  }
  if (onCut) {
    return [
      { title: "Two planes", text: `The left plane holds z, the right plane holds w = f(z) for ${m.eq}.` },
      { title: "The probe is on the branch cut", text: `The probe sits at z = ${cx(z)}, on the cut along the negative real axis. The principal value there is w = ${cx(info.w, 3)}, but just below the axis the values are far away from it, so f jumps and has no derivative here. Move Probe Im z off zero to read the rest of the walk-through.` },
    ];
  }
  const stretch = info.ratio;
  const mirror = info.J[0][0] * info.J[1][1] - info.J[0][1] * info.J[1][0] < 0;
  const flat = !analytic && info.s1 < 1e-4;
  const confText = analytic
    ? (info.s1 < 1e-9
      ? "Here f′(z) = 0: to first order the little square is crushed to a point, and only much smaller higher-order terms are left. At a point where f′ = 0 the map is not conformal and angles are not kept."
      : `The largest and smallest stretches are ${sfmt(info.s1, 3)} and ${sfmt(info.s2, 3)}, a ratio of ${sfmt(stretch, 3)}: the square keeps its shape (a square), only turned and scaled. That is what conformal means: angles between curves are kept.`)
    : flat
      ? "At this single point both stretches vanish: the derivative exists here and is 0, though it exists nowhere else. The map is not conformal."
      : Math.abs(stretch - 1) < 1e-4 && mirror
        ? "The largest and smallest stretches are equal, so the little square stays a square of the same shape, but it is turned over: angles keep their size and reverse their sense, as in a mirror. That is not conformal in the complex sense."
        : `The largest and smallest stretches are ${sfmt(info.s1, 3)} and ${sfmt(info.s2, 3)}, a ratio of ${Number.isFinite(stretch) ? sfmt(stretch, 3) : "∞"}: the square is stretched unequally, so angles are not kept.`;
  return [
    { title: "Two planes", text: `The left plane holds the input z and the right plane holds the output w = f(z), here ${m.eq}. A complex function is a map from one plane to the other.` },
    { title: "The grid", text: `The left plane shows ${gridText}. The right plane shows where each of them goes under f. Watch which lines bend, which stay straight and where the grid is stretched or squeezed.` },
    { title: "One point", text: `The probe z = ${cx(z)} goes to w = f(z) = ${cx(info.w)}. Move the probe with the two sliders (or click the left plane) and its image moves on the right.` },
    { title: "A small square", text: `Round the probe is a small square, ${SQUARE} wide. Its image under f is the small shape beside w. If the square is small enough, f acts on it almost like a simple stretch, turn or reflection.` },
    { title: "Scale and turn", text: analytic && md.critical
      ? `Here f′(z) = 0, so the scale |f′(z)| is 0 and there is no turn: arg 0 is not defined. To first order the small square is crushed to a point.`
      : analytic
      ? `For an analytic function the small square is scaled by |f′(z)| = ${sfmt(info.scale, 3)} and turned by arg f′(z) = ${sfmt((info.turn * 180) / Math.PI, 1)}°, where f′(z) = ${cx(info.d, 3)}. One complex number, f′(z), says both.`
      : md.critical
      ? `${m.name} has a complex derivative at this one point only, and it is 0: the Jacobian is the zero matrix, so to first order the small square is crushed to a point.`
      : `${m.name} has no complex derivative, so there is no single scale and turn. Its Jacobian at the probe is the matrix with rows (${sfmt(info.J[0][0], 3)}, ${sfmt(info.J[0][1], 3)}) and (${sfmt(info.J[1][0], 3)}, ${sfmt(info.J[1][1], 3)}).` },
    { title: "Conformal", text: confText },
    { title: "Cauchy–Riemann", text: `Write f = u + iv. For an analytic function, u_x = v_y and u_y = −v_x. At the probe, u_x − v_y = ${sfmt(info.cr[0], 4)} and u_y + v_x = ${sfmt(info.cr[1], 4)}${analytic ? ", both zero up to rounding in the finite differences." : md.critical ? ", both zero at this single point, where the derivative exists; at every other point they fail." : ", at least one of them not zero: the Cauchy–Riemann equations fail, which is why this function is not analytic."}` },
    { title: "What to look for", text: m.note },
  ];
}

function mergeParams(params) {
  return Array.isArray(params) && params.length > 0 ? params : DEFAULT_PARAMS;
}

const washCache = new Map();
/** Fill strings for a WASH_N×WASH_N wash of a function over the z-plane window. */
function zWash(m) {
  if (washCache.has(m.name)) return washCache.get(m.name);
  const cells = [];
  for (let j = 0; j < WASH_N; j++) for (let i = 0; i < WASH_N; i++) {
    const z = [-ZVIEW + ((i + 0.5) * 2 * ZVIEW) / WASH_N, ZVIEW - ((j + 0.5) * 2 * ZVIEW) / WASH_N];
    cells.push(colourOf(m.f(z)));
  }
  washCache.set(m.name, cells);
  return cells;
}
const colourOf = (w) => {
  const c = washColour(w);
  return c ? `hsl(${c.hue.toFixed(0)} 70% ${c.light.toFixed(0)}%)` : "none";
};

function mountComplexMap(ctx, uid) {
  const spec = ctx.spec ?? {};
  const { doc, root } = buildFrame(ctx.container, spec);
  const params = mergeParams(spec.params);
  let stepIndex = -1;
  const panel = buildControlPanel(doc, root, params, () => schedule());
  const actions = buildActions(doc, root, [
    { label: "◀ Back", secondary: true, onClick: () => { stepIndex = Math.max(0, stepIndex - 1); redraw(); } },
    { label: "Next step ▶", onClick: () => { stepIndex = Math.min(maxStep(), stepIndex + 1); redraw(); } },
  ]);
  const maxStep = () => walkSteps(model(panel.state), panel.state).length - 1;
  const stage = buildStage(doc, root, W, HGT,
    "A function of a complex variable drawn as a map: the z-plane with a grid and a probe point, and the w-plane with the image of the grid and the probe");
  const walk = doc.createElement("p");
  walk.className = "zs-walk";
  root.appendChild(walk);
  const readout = buildReadout(doc, root);
  const svg = stage.svg;
  let destroyed = false, pending = false;
  let zmap = null; // pixel → z for clicks

  const onClick = (ev) => {
    const box = svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
    if (!box || !box.width || !zmap) return;
    const px = ((ev.clientX - box.left) * W) / box.width, py = ((ev.clientY - box.top) * HGT) / box.height;
    if (px > PW || px < 0 || py < TOP || py > TOP + SIDE) return;
    const x = Math.max(-ZVIEW, Math.min(ZVIEW, Math.round(zmap.invX(px) * 20) / 20));
    const y = Math.max(-ZVIEW, Math.min(ZVIEW, Math.round(zmap.invY(py) * 20) / 20));
    panel.update({ re: x, im: y });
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

  /** One square plane: frame, wash, axes, ticks. Returns the drawing helpers. */
  function plane(x0, half, title, focus, washFill) {
    const g = add(svg, "g", { class: `zs-panel${focus ? " zs-focus" : ""}` });
    add(g, "rect", { x: x0, y: 0, width: PW, height: HGT, class: "zs-frame" });
    text(g, x0 + PW / 2, 18, title);
    const left = x0 + 6, k = SIDE / (2 * half);
    const S = (p) => [left + k * (p[0] + half), TOP + k * (half - p[1])];
    const clip = add(g, "clipPath", { id: `cm-clip-${uid}-${x0}` });
    add(clip, "rect", { x: left, y: TOP, width: SIDE, height: SIDE });
    const body = add(g, "g", { "clip-path": `url(#cm-clip-${uid}-${x0})` });
    if (washFill) {
      const n = WASH_N, cell = SIDE / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const f = washFill(i, j);
        if (f !== "none") add(body, "rect", { x: (left + i * cell).toFixed(1), y: (TOP + j * cell).toFixed(1), width: (cell + 0.4).toFixed(1), height: (cell + 0.4).toFixed(1), fill: f, "fill-opacity": 0.36, class: "cm-wash" });
      }
    }
    add(g, "rect", { x: left, y: TOP, width: SIDE, height: SIDE, class: "cm-box" });
    add(body, "path", { d: `${poly([S([-half, 0]), S([half, 0])])} ${poly([S([0, -half]), S([0, half])])}`, class: "zs-axis" });
    const t = niceStep(2 * half);
    for (let v = Math.ceil(-half / t) * t; v <= half + 1e-9; v += t) {
      if (Math.abs(v) < t / 2) continue;
      text(g, S([v, -half])[0], TOP + SIDE + 13, sfmt(v, 2), "sim-label zs-hint");
      text(g, left + SIDE - 3, S([0, v])[1] + 4, sfmt(v, 2) + "i", "sim-label zs-hint", "end");
    }
    return { g, body, S, k, left };
  }

  function redraw() {
    if (destroyed) return;
    const s = panel.state;
    const md = model(s);
    const { m, z, info, singular, onCut } = md;
    stage.clear();
    const wash = String(s.wash) === WASH_OPTIONS[0];
    const fills = wash ? zWash(m) : null;
    const Z0 = plane(0, ZVIEW, "z-plane (input)", [0, 1, 2, 3].includes(stepIndex), fills ? (i, j) => fills[j * WASH_N + i] : null);
    zmap = { invX: (px) => (px - Z0.left) / Z0.k - ZVIEW, invY: (py) => ZVIEW - (py - TOP) / Z0.k };
    const wh = m.wview;
    const W0 = plane(PX2, wh, "w-plane (output w = f(z))", [1, 2, 3, 4, 5, 6].includes(stepIndex), wash ? (i, j) => colourOf([-wh + ((i + 0.5) * 2 * wh) / WASH_N, wh - ((j + 0.5) * 2 * wh) / WASH_N]) : null);
    // Grid and its image.
    for (const ln of gridLines(String(s.grid), ZVIEW)) {
      const cls = `cm-line cm-line--${ln.kind}`;
      add(Z0.body, "path", { d: poly(ln.pts.map(Z0.S)), class: cls });
      for (const run of mapPolyline(m, ln.pts)) add(W0.body, "path", { d: poly(run.map(W0.S)), class: cls });
    }
    // Probe, small square and images.
    if (!singular && !onCut) {
      const sq = probeSquare(m, z, SQUARE);
      add(Z0.body, "path", { d: `${poly(sq.z.map(Z0.S))} Z`, class: "cm-square" });
      const wpts = sq.w.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
      if (wpts.length === sq.w.length) add(W0.body, "path", { d: `${poly(wpts.map(W0.S))} Z`, class: "cm-square" });
      const pz = Z0.S(z), pw = W0.S(info.w);
      add(Z0.body, "circle", { cx: pz[0].toFixed(1), cy: pz[1].toFixed(1), r: 5, class: "zs-probe" });
      add(W0.body, "circle", { cx: pw[0].toFixed(1), cy: pw[1].toFixed(1), r: 5, class: "zs-probe" });
      text(Z0.g, pz[0] + 8, pz[1] - 8, "z", "sim-label cm-tag", "start");
      text(W0.g, Math.min(PX2 + PW - 14, pw[0] + 8), Math.max(TOP + 12, pw[1] - 8), "w", "sim-label cm-tag", "start");
    } else {
      const pz = Z0.S(z);
      add(Z0.body, "circle", { cx: pz[0].toFixed(1), cy: pz[1].toFixed(1), r: 5, class: "cm-bad" });
      if (onCut) { const pw = W0.S(info.w); add(W0.body, "circle", { cx: pw[0].toFixed(1), cy: pw[1].toFixed(1), r: 5, class: "zs-probe" }); }
    }
    for (const p of m.singular ?? []) {
      const q = Z0.S(p);
      add(Z0.body, "path", { d: `M${q[0] - 5} ${q[1] - 5} L${q[0] + 5} ${q[1] + 5} M${q[0] - 5} ${q[1] + 5} L${q[0] + 5} ${q[1] - 5}`, class: "zs-pole" });
    }
    text(Z0.g, Z0.left + 4, TOP + 12, "click to move the probe", "sim-label zs-hint", "start");
    if (wash) text(W0.g, W0.left + 4, TOP + 12, "hue = angle of w", "sim-label zs-hint", "start");

    const steps = walkSteps(md, s);
    if (stepIndex > steps.length - 1) stepIndex = steps.length - 1;
    walk.textContent = stepIndex < 0
      ? "Press Next step ▶ to walk through this map one idea at a time."
      : `Step ${stepIndex + 1} of ${steps.length}: ${steps[stepIndex].title}. ${steps[stepIndex].text}`;
    actions.buttons[0].disabled = stepIndex <= 0;
    actions.buttons[1].disabled = stepIndex >= steps.length - 1;

    readout.textContent = singular
      ? `${m.eq}: the probe z = ${cx(z)} is a singular point of ${m.name}: there is no value or no derivative here.`
      : onCut
        ? `${m.eq}. At z = ${cx(z)}, on the branch cut: principal value w = ${cx(info.w, 3)}. Values just below the axis jump away from it, so there is no derivative here.`
        : [
        `${m.eq}. At z = ${cx(z)}: w = ${cx(info.w, 3)}.`,
        m.df && md.critical
          ? "f′(z) = 0: scale |f′| = 0, no turn (a critical point)."
          : m.df
          ? `f′(z) = ${cx(info.d, 3)}: scale |f′| = ${sfmt(info.scale, 3)}, turn ${sfmt((info.turn * 180) / Math.PI, 1)}°.`
          : md.critical
          ? "Jacobian rows (0, 0) and (0, 0): a complex derivative exists at this point only, and it is 0."
          : `No complex derivative; Jacobian rows (${sfmt(info.J[0][0], 3)}, ${sfmt(info.J[0][1], 3)}) and (${sfmt(info.J[1][0], 3)}, ${sfmt(info.J[1][1], 3)}).`,
        `Stretch ratio ${md.critical ? "not defined (both stretches are 0)" : Number.isFinite(info.ratio) && info.ratio < 1e6 ? sfmt(info.ratio, 3) : "∞"}; u_x − v_y = ${sfmt(info.cr[0], 3)}, u_y + v_x = ${sfmt(info.cr[1], 3)}.`,
      ].join(" ");
  }

  redraw();
  return {
    update(partial) { if (panel.update(partial)) redraw(); },
    destroy() {
      destroyed = true;
      panel.destroy();
      actions.destroy();
      svg.removeEventListener("click", onClick);
    },
  };
}

let uidCounter = 0;
registerWidget("complex-map", (ctx) => mountComplexMap(ctx, ++uidCounter));
export { MAP_FUNCS, Z };
