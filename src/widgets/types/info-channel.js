// src/widgets/types/info-channel.js
//
// `info-channel` — a channel with input 0 or 1:
//
//   - a 3D surface of the mutual information I(X; Y) over the input probability
//     p = P(X = 1) and the channel's noise e, with the slice at the chosen e in
//     red and the best input for every e (the capacity ridge) dashed;
//   - the channel drawn with its transition probabilities;
//   - I against p at the chosen e, and the capacity C against e.
//
// Params keys, in order: channel (select: CHANNEL_OPTIONS from
// ../sims/information.js), p (range), e (range), azimuth, elevation (range,
// degrees). No config.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import { CHANNEL_OPTIONS, channel, channelStats } from "../sims/information.js";
import { W, H3, HP, poly, drawSurface, drawPlot, mountShell } from "./green-common.js";

export const DEFAULT_PARAMS = [
  { key: "channel", label: "Channel", control: "select", options: CHANNEL_OPTIONS, default: CHANNEL_OPTIONS[0] },
  { key: "p", label: "Input probability p = P(X = 1)", control: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
  { key: "e", label: "Noise e", control: "range", min: 0, max: 1, step: 0.01, default: 0.11 },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -30 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 10, max: 85, step: 5, default: 35 },
];

const grid = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
const FINE = grid(200);

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  const c = channel(String(st.channel)), p = Number(st.p), e = Number(st.e);
  const s = channelStats(c, p, e);
  const C = Math.max(0, c.capacity(e)), best = c.best(e);
  return { c, p, e, s, C, best, alongP: FINE.map((q) => [q, channelStats(c, q, e).I]), alongE: FINE.map((q) => [q, Math.max(0, c.capacity(q))]) };
}

const f = (v) => sfmt(v, 3);
/** A value with its unit: "1 bit", "0.5 bits". */
const bits = (v) => `${f(v)} ${f(v) === "1" ? "bit" : "bits"}`;
const title = (c) => (c.name.endsWith("channel") ? c.name : `${c.name} channel`);
/** With no capacity every input is as good as any other, so no best p is quoted. */
const bestText = (md) => (md.C < 1e-9 ? "every input gives 0" : `reached at p = ${f(md.best)}`);

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { c, p, e, s, C } = md;
  return [
    { title: "The channel", text: `The bottom left panel shows the ${title(c)}: input 0 or 1 on the left, what arrives on the right. The noise e = ${f(e)} is the ${c.noise}.` },
    { title: "The input", text: `We send 1 with probability p = ${f(p)}. The input then carries H(X) = ${bits(s.HX)} per symbol.` },
    { title: "The output", text: `Weighting the arrows by the input gives the output probabilities ${c.outputs.map((y, i) => `P(Y = ${y}) = ${f(s.py[i])}`).join(", ")}, with H(Y) = ${bits(s.HY)}.` },
    { title: "Noise adds uncertainty", text: `Even when the input is known the output varies: H(Y | X) = ${bits(s.HYgX)}. That part of H(Y) is noise.` },
    { title: "What gets through", text: `I(X; Y) = H(Y) − H(Y | X) = ${bits(s.I)} per symbol. Seen from the other side it is H(X) − H(X | Y), with ${bits(s.HXgY)} still unknown about the input after receiving.` },
    { title: "Choose the input", text: `The middle panel varies p with the noise fixed. The top of that curve is the capacity C = ${bits(C)} per symbol, ${bestText(md)}.` },
    { title: "Every noise level", text: `The right panel is the capacity for each e. On the surface, the dashed ridge follows the best input as the noise changes and the red curve is the slice at the chosen e.` },
    { title: "What to notice", text: c.note },
  ];
}

export function readoutText(md) {
  const { c, p, e, s, C } = md;
  return `${title(c)}, p = ${f(p)}, e = ${f(e)}. H(X) = ${f(s.HX)}, H(Y) = ${f(s.HY)}, H(Y | X) = ${f(s.HYgX)}, H(X | Y) = ${f(s.HXgY)}, I(X; Y) = ${bits(s.I)}. Capacity C = ${bits(C)}, ${bestText(md)}.`;
}

function drawChannel(p, md, x, y, w, h, focus) {
  const g = p.panel(x, y, w, h, focus);
  const { c, s } = md;
  p.text(g, x + w / 2, y + 16, "the channel: P(Y | X)");
  const xl = x + 62, xr = x + w - 62, top = y + 52, bot = y + h - 42;
  const iy = [top, bot];
  const oy = c.outputs.map((_, i) => top + ((bot - top) * i) / (c.outputs.length - 1));
  s.m.forEach((row, a) => row.forEach((v, b) => {
    if (v <= 0) return;
    p.add(g, "path", { d: `M${xl} ${iy[a]} L${xr} ${oy[b]}`, class: `ct-curve ct-curve--${a}`, style: `stroke-width:${(1 + 5 * s.joint[a][b]).toFixed(2)}` });
    // Labels sit nearer the input end, so those of crossing arrows stay apart.
    const t = 0.27;
    p.text(g, xl + t * (xr - xl), iy[a] + t * (oy[b] - iy[a]) - 5, sfmt(v, 2), "sim-label zs-hint");
  }));
  iy.forEach((v, a) => { p.add(g, "circle", { cx: xl, cy: v, r: 5, class: "zs-probe" }); p.text(g, xl - 10, v + 4, `X = ${a}`, "sim-label", "end"); });
  oy.forEach((v, b) => { p.add(g, "circle", { cx: xr, cy: v, r: 5, class: "zs-probe" }); p.text(g, xr + 10, v + 4, `Y = ${c.outputs[b]}`, "sim-label", "start"); });
  p.text(g, x + w / 2, y + h - 8, "thicker: happens more often", "sim-label zs-hint");
}

function draw(uid) {
  return (p, md, st, step) => {
    const { c, e, s, C, best } = md;
    const { g, S } = drawSurface(p, {
      height: (a, b) => channelStats(c, a, b).I, az: Number(st.azimuth), el: Number(st.elevation), focus: step === 6, aLabel: "p", bLabel: "noise e",
    });
    p.add(g, "path", { d: poly(grid(80).map((q) => S(c.best(q), q, Math.max(0, c.capacity(q))))), class: "ic-ridge" });
    p.add(g, "path", { d: poly(md.alongP.map((q) => S(q[0], e, q[1]))), class: "ct-ring" });
    const dot = S(md.p, e, s.I);
    p.add(g, "circle", { cx: dot[0].toFixed(1), cy: dot[1].toFixed(1), r: 5, class: "zs-probe" });
    p.text(g, 12, 20, "height: I(X; Y), from 0 to 1 bit", "sim-label", "start");
    p.text(g, 12, 38, "red: the slice at the chosen e · dashed: the best p for each e", "sim-label zs-hint", "start");
    const y = H3 + 10, w1 = 270, w2 = 240, w3 = W - w1 - w2 - 20;
    drawChannel(p, md, 0, y, w1, HP, step >= 0 && step <= 3);
    drawPlot(p, {
      x: w1 + 10, y, w: w2, h: HP, id: `ic-clip-${uid}-p`, title: `I(X; Y) at e = ${sfmt(e, 2)}`, xr: [0, 1], focus: [4, 5].includes(step),
      curves: [{ pts: md.alongP, cls: "ct-curve ct-curve--0" }], marks: C < 1e-9 ? [] : [{ x: best }], dots: [{ x: md.p, y: s.I }],
      foot: "against p (line: best p)",
    });
    drawPlot(p, {
      x: w1 + w2 + 20, y, w: w3, h: HP, id: `ic-clip-${uid}-e`, title: "capacity C", xr: [0, 1], focus: step === 6,
      curves: [{ pts: md.alongE, cls: "ct-curve ct-curve--0" }], marks: [{ x: e }], dots: [{ x: e, y: C }], foot: "against noise e",
    });
  };
}

let uidCounter = 0;
registerWidget("info-channel", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "A noisy channel: a 3D surface of mutual information over input probability and noise, the channel's transition probabilities, and curves of mutual information and capacity",
  idle: "Press Next step ▶ to walk through the channel one idea at a time.",
  playLabel: "Add noise ▶",
  play: () => ({ key: "e", start: 0, next: (v) => (v >= 1 - 1e-9 ? null : Math.round((v + 0.02) * 100) / 100) }),
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
