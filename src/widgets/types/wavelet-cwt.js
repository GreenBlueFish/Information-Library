// src/widgets/types/wavelet-cwt.js
//
// `wavelet-cwt` — the continuous wavelet transform of a signal:
//
//   - a 3D surface of |W(a, b)| over position b and scale a (log axis), with the
//     slice at the chosen scale drawn in red;
//   - the signal, with the stretched and shifted wavelet laid over it;
//   - |W| against b at the chosen scale, and |W| against a at the chosen position.
//
// Params keys, in order: signal (select: SIGNAL_OPTIONS from ../sims/wavelets.js),
// wavelet (select: WAVELET_OPTIONS), a (range, scale), b (range, position),
// azimuth, elevation (range, degrees). No config.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import {
  SIGNAL_OPTIONS, WAVELET_OPTIONS, signal, wavelet, cwt, mag, scaleAt, scaleFrac, freqForScale, scaleForFreq, TMAX, AMIN, AMAX,
} from "../sims/wavelets.js";
import { W, H3, HP, poly, drawSurface, drawPlot, mountShell } from "./green-common.js";

export const DEFAULT_PARAMS = [
  { key: "signal", label: "Signal", control: "select", options: SIGNAL_OPTIONS, default: SIGNAL_OPTIONS[0] },
  { key: "wavelet", label: "Wavelet", control: "select", options: WAVELET_OPTIONS, default: WAVELET_OPTIONS[0] },
  { key: "a", label: "Scale a (seconds)", control: "range", min: 0.1, max: 2, step: 0.01, default: 0.97 },
  { key: "b", label: "Position b (seconds)", control: "range", min: 0, max: 8, step: 0.05, default: 2 },
  { key: "azimuth", label: "Turn (degrees)", control: "range", min: -180, max: 180, step: 5, default: -20 },
  { key: "elevation", label: "Tilt (degrees)", control: "range", min: 10, max: 85, step: 5, default: 45 },
];

export const NS = 64; // quads per side of the surface
const cache = new Map();

/** |W| on the surface's grid: rows by scale (log), columns by position. Cached. */
export function field(sig, wav) {
  const key = `${sig.name}|${wav.name}`;
  let f = cache.get(key);
  if (!f) {
    let top = 0;
    const rows = [];
    for (let i = 0; i <= NS; i++) {
      const a = scaleAt(i / NS);
      const row = [];
      for (let k = 0; k <= NS; k++) {
        const v = mag(cwt(sig, wav, a, (TMAX * k) / NS, 0.02));
        top = Math.max(top, v);
        row.push(v);
      }
      rows.push(row);
    }
    f = { rows, top };
    cache.set(key, f);
  }
  return f;
}

const NB = 320, NA = 80;
const times = Array.from({ length: 801 }, (_, i) => (TMAX * i) / 800);

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  const sig = signal(String(st.signal)), wav = wavelet(String(st.wavelet));
  const a = Number(st.a), b = Number(st.b);
  const here = cwt(sig, wav, a, b);
  const surf = field(sig, wav);
  const alongB = Array.from({ length: NB + 1 }, (_, i) => { const bb = (TMAX * i) / NB; return [bb, mag(cwt(sig, wav, a, bb))]; });
  const alongA = Array.from({ length: NA + 1 }, (_, i) => { const aa = scaleAt(i / NA); return [aa, mag(cwt(sig, wav, aa, b))]; });
  let best = alongA[0], peakB = alongB[0];
  for (const q of alongA) if (q[1] > best[1]) best = q;
  for (const q of alongB) if (q[1] > peakB[1]) peakB = q;
  return { sig, wav, a, b, here, size: mag(here), surf, alongB, alongA, bestA: best[0], bestSize: best[1], peakB: peakB[0], peakSize: peakB[1] };
}

// The sign of the imaginary part is taken from the rounded value, so a tiny negative number reads "+ 0j", not "− 0j".
export const wText = (md) => (md.wav.complex
  ? `W = ${sfmt(md.here[0], 3)} ${sfmt(md.here[1], 3).startsWith("−") ? "−" : "+"} ${sfmt(Math.abs(md.here[1]), 3)}j, |W| = ${sfmt(md.size, 3)}`
  : `W = ${sfmt(md.here[0], 3)}, |W| = ${sfmt(md.size, 3)}`);

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { sig, wav, a, b, bestA, bestSize, peakB, peakSize } = md;
  return [
    { title: "The signal", text: `The bottom left panel shows the signal (${sig.name}) over 0 to 8 seconds. We want to know which frequencies are present, and when.` },
    { title: "The wavelet", text: `${wav.formula}: ${wav.note}. It lasts a short while and its area is zero${wav.name === "Morlet" ? " (for this Morlet wavelet, without the correction term, only to within 3 × 10⁻⁸)" : ""}.` },
    { title: "Stretch and shift", text: `ψ((t − b)/a)/√a is the same shape stretched by a = ${sfmt(a, 2)} and moved to b = ${sfmt(b, 2)}. It is drawn over the signal (real part, height scaled to fit). A large a looks for slow changes, a small a for fast ones.` },
    { title: "One number", text: `Multiply the signal by that wavelet (its complex conjugate, if complex) and integrate: ${wText(md)}. It is large when the signal near b wiggles the way the wavelet does.` },
    { title: "Slide along", text: `Moving b with the scale fixed gives the red slice and the middle panel. At a = ${sfmt(a, 2)} its largest value is ${sfmt(peakSize, 3)}, at b = ${sfmt(peakB, 3)}.` },
    { title: "Change the scale", text: `At the fixed position b = ${sfmt(b, 2)}, the right panel runs through the scales. |W| is largest at a = ${sfmt(bestA, 3)} (value ${sfmt(bestSize, 3)}). A pure tone of ${sfmt(freqForScale(wav, bestA), 3)} Hz would peak at that scale for this wavelet.` },
    { title: "The whole map", text: `The surface puts every b and a together: the scalogram |W(a, b)|, with the scale on a logarithmic axis. For this wavelet, 1 Hz peaks at a = ${sfmt(scaleForFreq(wav, 1), 3)} and 3 Hz at a = ${sfmt(scaleForFreq(wav, 3), 3)}.` },
    { title: "What to notice", text: sig.note },
  ];
}

export function readoutText(md) {
  return [
    `${md.sig.name}; ${md.wav.name} wavelet.`,
    `At a = ${sfmt(md.a, 2)}, b = ${sfmt(md.b, 2)}: ${wText(md)}.`,
    `At this b, |W| is largest at a = ${sfmt(md.bestA, 3)} (a tone of ${sfmt(freqForScale(md.wav, md.bestA), 3)} Hz peaks there).`,
    `At this a, |W| is largest at b = ${sfmt(md.peakB, 3)}.`,
  ].join(" ");
}

function draw(uid) {
  return (p, md, st, step) => {
    const { sig, wav, a, b, surf } = md;
    const top = surf.top || 1;
    const at = (fb, fa) => {
      const i = Math.round(fa * NS), k = Math.round(fb * NS);
      return surf.rows[i][k] / top;
    };
    const { g, S } = drawSurface(p, {
      height: at, n: NS, az: Number(st.azimuth), el: Number(st.elevation), focus: [6, 7].includes(step), aLabel: "b", bLabel: "log a",
    });
    const fa = scaleFrac(a);
    const slice = md.alongB.map((q) => S(q[0] / TMAX, fa, q[1] / top));
    p.add(g, "path", { d: poly(slice), class: "ct-ring" });
    const dot = S(b / TMAX, fa, md.size / top);
    p.add(g, "circle", { cx: dot[0].toFixed(1), cy: dot[1].toFixed(1), r: 5, class: "zs-probe" });
    p.text(g, 12, 20, `height: |W(a, b)|, from 0 to ${sfmt(top, 3)}`, "sim-label", "start");
    p.text(g, 12, 38, `red: the slice at the chosen a · a from ${AMIN} to ${AMAX} (log)`, "sim-label zs-hint", "start");

    const y = H3 + 10, w1 = 300, w2 = 225, w3 = W - w1 - w2 - 20;
    // The wavelet over the signal, scaled so that its largest value is 1.
    const peak = Math.abs(wav.name === "Haar" ? 1 : wav.psi(0)[0]);
    const over = times.map((t) => { const u = (t - b) / a; return [t, u < wav.cuts[0] || u > wav.cuts[wav.cuts.length - 1] ? 0 : wav.psi(u)[0] / peak]; });
    drawPlot(p, {
      x: 0, y, w: w1, h: HP, id: `wc-clip-${uid}-x`, title: "signal and wavelet", xr: [0, TMAX], focus: [0, 1, 2, 3].includes(step),
      curves: [{ pts: times.map((t) => [t, sig.f(t)]), cls: "ct-curve ct-curve--0" }, { pts: over, cls: "ct-curve ct-curve--1" }],
      marks: [{ x: b }], foot: "signal and ψ at (a, b), t in s",
    });
    drawPlot(p, {
      x: w1 + 10, y, w: w2, h: HP, id: `wc-clip-${uid}-b`, title: `|W| at a = ${sfmt(a, 2)}`, xr: [0, TMAX], focus: step === 4,
      curves: [{ pts: md.alongB, cls: "ct-curve ct-curve--0" }], marks: [{ x: b }], dots: [{ x: b, y: md.size }], foot: "against position b",
    });
    const lg = (v) => Math.log10(v);
    drawPlot(p, {
      x: w1 + w2 + 20, y, w: w3, h: HP, id: `wc-clip-${uid}-a`, title: `|W| at b = ${sfmt(b, 2)}`, xr: [lg(AMIN), lg(AMAX)], focus: step === 5,
      curves: [{ pts: md.alongA.map((q) => [lg(q[0]), q[1]]), cls: "ct-curve ct-curve--0" }], marks: [{ x: lg(a) }], dots: [{ x: lg(a), y: md.size }],
      foot: "against a (log axis)", ticks: [0.1, 0.2, 0.5, 1, 2].map((v) => [lg(v), String(v)]),
    });
  };
}

let uidCounter = 0;
registerWidget("wavelet-cwt", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "A continuous wavelet transform: a 3D surface of its size over position and scale, the wavelet laid over the signal, and slices along position and scale",
  idle: "Press Next step ▶ to walk through the transform one idea at a time.",
  playLabel: "Slide b ▶",
  play: () => ({ key: "b", start: 0, next: (v) => (v >= 8 - 1e-9 ? null : Math.round((v + 0.1) * 100) / 100) }),
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
