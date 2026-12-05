// src/widgets/types/green-string.js
//
// `green-string` — the Green's function of a two-point boundary value problem on
// 0 < x < 1:
//
//   - a 3D surface of G(x, s) over the square of observation points x and source
//     points s, with the slice at the chosen s drawn in red;
//   - that slice against x, with the sum of the first N eigenfunction terms;
//   - the load f and the solution u(x) = ∫ G(x, s) f(s) ds, built from slices.
//
// "Next step ▶" walks through eight steps; "Sweep s ▶" moves the source along.
//
// Params keys, in order: problem (select: STRING_OPTIONS from ../sims/greens.js),
// load (select: LOAD_OPTIONS), s (range, source point), k (range, used by the
// springs and vibrating problems), N (range, number of terms), azimuth,
// elevation (range, degrees). No config. Styled by the .zs-*, .ct-* classes.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import {
  STRING_OPTIONS, LOAD_OPTIONS, stringFunc, loadFunc, green, slopeAt, eigenvalue, modalSum, solve, pieces, isResonant,
} from "../sims/greens.js";
import { W, H3, HP, poly, drawSurface, drawPlot, mountShell } from "./green-common.js";

export const DEFAULT_PARAMS = [
  { key: "problem", label: "Problem", control: "select", options: STRING_OPTIONS, default: STRING_OPTIONS[0] },
  { key: "load", label: "Load f(x)", control: "select", options: LOAD_OPTIONS, default: LOAD_OPTIONS[0] },
  { key: "s", label: "Source point s", control: "range", min: 0.05, max: 0.95, step: 0.05, default: 0.3 },
  { key: "k", label: "k (springs, vibrating)", control: "range", min: 0.5, max: 12, step: 0.1, default: 4 },
  { key: "N", label: "Terms N", control: "range", min: 1, max: 40, step: 1, default: 3 },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -30 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 10, max: 85, step: 5, default: 30 },
];

const NX = 200;
const grid = Array.from({ length: NX + 1 }, (_, i) => i / NX);

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  const p = stringFunc(String(st.problem)), load = loadFunc(String(st.load));
  const s = Number(st.s), k = Number(st.k), N = Math.round(Number(st.N));
  const resonant = isResonant(p, k);
  const G = grid.map((x) => green(p, k, x, s));
  const partial = grid.map((x) => modalSum(p, k, x, s, N));
  const u = grid.map((x) => solve(p, k, load, s, x));
  const parts = pieces(load, s);
  const approx = grid.map((x) => parts.reduce((a, [at, w]) => a + w * green(p, k, x, at), 0));
  const err = Math.max(...G.map((g, i) => Math.abs(g - partial[i])));
  let peak = 0;
  for (let i = 1; i <= NX; i++) if (Math.abs(u[i]) > Math.abs(u[peak])) peak = i;
  // The height range of the surface: the largest |G| over the square.
  let big = 1e-9, low = 0;
  for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
    const v = green(p, k, i / 40, j / 40);
    big = Math.max(big, v); low = Math.min(low, v);
  }
  return { p, load, s, k, N, resonant, G, partial, u, parts, approx, err, peak: grid[peak], uPeak: u[peak], lo: low, hi: big };
}

const kText = (md) => (md.p.usesK ? `, k = ${sfmt(md.k, 2)}` : "");

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { p, load, s, k, N } = md;
  const gss = green(p, k, s, s), L = slopeAt(p, k, s, -1), R = slopeAt(p, k, s, 1);
  const x = s < 0.5 ? 0.7 : 0.2;
  const lam1 = eigenvalue(p, k, 1), lam2 = eigenvalue(p, k, 2);
  return [
    { title: "The problem", text: `${p.eq}${kText(md)}. We want u for any load f, without solving the equation again for each one.` },
    { title: "Push at one point", text: `First solve the problem for the sharpest load there is: a unit point load δ(x − s) at s = ${sfmt(s, 2)}. The answer is the Green's function G(x, s). It is the red slice on the surface and the solid curve in the left panel.` },
    { title: "Its shape", text: `Away from x = s there is no load, so each side solves the equation with f = 0 and obeys the boundary condition at its own end. The two pieces meet at x = s with the same height, G(s, s) = ${sfmt(gss, 4)}.` },
    { title: "The kink", text: `At x = s the slope jumps: ∂G/∂x = ${sfmt(L, 4)} just left and ${sfmt(R, 4)} just right, a jump of ${sfmt(R - L, 4)}. Integrating −u″ + q u = δ across the point shows that the jump must be −1.` },
    { title: "The surface and reciprocity", text: `The surface holds one slice for every source point s. It is unchanged when x and s swap: G(${sfmt(x, 2)}, ${sfmt(s, 2)}) = ${sfmt(green(p, k, x, s), 4)} = G(${sfmt(s, 2)}, ${sfmt(x, 2)}). A load here moves that point as much as a load there moves this one.` },
    { title: "A sum of eigenfunctions", text: `G is also Σ φₙ(x) φₙ(s)/λₙ. The first eigenvalues are λ₁ = ${sfmt(lam1, 3)} and λ₂ = ${sfmt(lam2, 3)}. The dashed curve keeps N = ${N} term${N === 1 ? "" : "s"}; its largest distance from G is ${sfmt(md.err, 4)}. The terms shrink like 1/n², and the kink is the last thing to appear.` },
    { title: "Superposition", text: load.points
      ? `This load is made of point loads (${md.parts.map(([at, w]) => `${w > 0 ? "+" : "−"}1 at ${sfmt(at, 2)}`).join(", ")}), so u is that same sum of slices of G. Choose another Load f(x) to see a spread load built the same way.`
      : `Cut the load (${load.name}) into 8 slices and treat each as a point load of strength f × width: the faint curves are their responses and the dashed curve their sum. In the limit of thin slices the sum is u(x) = ∫ G(x, s′) f(s′) ds′, the solid curve.` },
    { title: "What to notice", text: p.note },
  ];
}

export function readoutText(md) {
  if (md.resonant) return `${md.p.eq}: k is a multiple of π, so there is no Green's function.`;
  return [
    `${md.p.eq}${kText(md)}; source at s = ${sfmt(md.s, 2)}.`,
    `G(s, s) = ${sfmt(green(md.p, md.k, md.s, md.s), 4)}; slope jump ${sfmt(slopeAt(md.p, md.k, md.s, 1) - slopeAt(md.p, md.k, md.s, -1), 4)}.`,
    `With ${md.N} term${md.N === 1 ? "" : "s"} the sum is within ${sfmt(md.err, 4)} of G.`,
    `Load: ${md.load.name}; u is largest in size at x = ${sfmt(md.peak, 3)}, where u = ${sfmt(md.uPeak, 4)}.`,
  ].join(" ");
}

function draw(uid) {
  return (p, md, st, step) => {
    const span = md.hi - md.lo || 1;
    const H = (v) => (v - md.lo) / span;
    const { g, S } = drawSurface(p, {
      height: (a, b) => H(green(md.p, md.k, a, b)), az: Number(st.azimuth), el: Number(st.elevation),
      focus: [0, 4].includes(step), aLabel: "x", bLabel: "s",
    });
    const slice = grid.map((x, i) => S(x, md.s, H(md.G[i])));
    p.add(g, "path", { d: poly(slice), class: "ct-ring" });
    p.add(g, "path", { d: poly([S(0, md.s, H(0)), S(1, md.s, H(0))]), class: "ct-floor-ring" });
    const peak = S(md.s, md.s, H(green(md.p, md.k, md.s, md.s)));
    p.add(g, "circle", { cx: peak[0].toFixed(1), cy: peak[1].toFixed(1), r: 5, class: "zs-probe" });
    p.text(g, 12, 20, `height: G(x, s), from ${sfmt(md.lo, 3)} to ${sfmt(md.hi, 3)}`, "sim-label", "start");
    p.text(g, 12, 38, "red: the slice at the chosen s · dot: x = s", "sim-label zs-hint", "start");
    const w = (W - 10) / 2, y = H3 + 10;
    const pts = (arr) => grid.map((x, i) => [x, arr[i]]);
    drawPlot(p, {
      x: 0, y, w, h: HP, id: `gs-clip-${uid}-g`, title: "G(x, s) against x", xr: [0, 1], focus: [1, 2, 3, 5].includes(step),
      curves: [{ pts: pts(md.G), cls: "ct-curve ct-curve--0" }, { pts: pts(md.partial), cls: "ct-target ct-curve--1" }],
      marks: [{ x: md.s }], dots: [{ x: md.s, y: green(md.p, md.k, md.s, md.s) }],
      foot: `solid: G · dotted: first ${md.N} term${md.N === 1 ? "" : "s"}`,
    });
    const faint = md.load.points ? [] : md.parts.map(([at, wt]) => ({
      pts: grid.map((x) => [x, wt * green(md.p, md.k, x, at)]), cls: "ct-curve ct-curve--1 ct-curve--faint",
    }));
    drawPlot(p, {
      x: w + 10, y, w, h: HP, id: `gs-clip-${uid}-u`, title: "solution u(x) for the load", xr: [0, 1], focus: step === 6,
      curves: [...faint, { pts: pts(md.u), cls: "ct-curve ct-curve--0" }, ...(md.load.points ? [] : [{ pts: pts(md.approx), cls: "ct-target ct-curve--1" }])],
      marks: md.load.points ? md.parts.map(([at]) => ({ x: at })) : [],
      foot: md.load.points ? "dashed lines: where the point loads act" : "faint: 8 slices · dotted: their sum · solid: u",
    });
  };
}

let uidCounter = 0;
registerWidget("green-string", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "The Green's function of a boundary value problem: a 3D surface of G over x and s, one slice of it with its eigenfunction sum, and the solution for a chosen load",
  idle: "Press Next step ▶ to walk through this problem one idea at a time.",
  playLabel: "Sweep s ▶",
  play: () => ({ key: "s", start: 0.05, next: (v) => (v >= 0.95 - 1e-9 ? null : Math.round((v + 0.05) * 100) / 100) }),
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
