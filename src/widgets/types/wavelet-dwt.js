// src/widgets/types/wavelet-dwt.js
//
// `wavelet-dwt` — the discrete wavelet transform of 256 samples, for compression
// and noise removal:
//
//   - the samples and the signal rebuilt from the kept coefficients;
//   - the time–scale tiling: one box per coefficient, coloured by its size,
//     pale if it has been dropped;
//   - the approximation at level J and the part the kept details add;
//   - the basis function of one level.
//
// Params keys, in order: data (select: DATA_OPTIONS from ../sims/wavelets.js),
// filter (select: FILTER_OPTIONS), J (range, levels), keep (range, percent of the
// detail coefficients kept), mode (select: MODES), look (range, the level whose
// basis function is shown). No config.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import { DATA_OPTIONS, FILTER_OPTIONS, MODES, N, data, filter, samples, dwt, idwt, compress, energy, rms, atom, atomCentre } from "../sims/wavelets.js";
import { W, drawPlot, mountShell } from "./green-common.js";

export const DEFAULT_PARAMS = [
  { key: "data", label: "Signal", control: "select", options: DATA_OPTIONS, default: DATA_OPTIONS[0] },
  { key: "filter", label: "Wavelet", control: "select", options: FILTER_OPTIONS, default: FILTER_OPTIONS[0] },
  { key: "J", label: "Levels J", control: "range", min: 1, max: 6, step: 1, default: 4 },
  { key: "keep", label: "Details kept (percent)", control: "range", min: 0, max: 100, step: 1, default: 100 },
  { key: "mode", label: "Thresholding", control: "select", options: MODES, default: MODES[0] },
  { key: "look", label: "Show the wavelet of level", control: "range", min: 1, max: 6, step: 1, default: 4 },
];

const ROW = 24, TOP1 = 0, H1 = 200, TOP2 = TOP1 + H1 + 10, H2 = 46 + 7 * ROW, TOP3 = TOP2 + H2 + 10, H4 = 190;
export const HEIGHT = TOP3 + H4;

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  const src = data(String(st.data)), f = filter(String(st.filter)), mode = String(st.mode);
  const J = Math.round(Number(st.J)), keep = Number(st.keep), look = Math.min(J, Math.round(Number(st.look)));
  const { clean, x } = samples(src);
  const c = dwt(x, f.h, J);
  const cut = compress(c, keep, mode);
  const y = idwt(cut, f.h);
  const smooth = idwt({ a: c.a, d: c.d.map((r) => r.map(() => 0)) }, f.h);
  const details = y.map((v, i) => v - smooth[i]);
  const total = energy(x);
  const coeffEnergy = energy(c.a) + c.d.reduce((s, r) => s + energy(r), 0);
  const keptEnergy = energy(cut.a) + cut.d.reduce((s, r) => s + energy(r), 0);
  const k = (N >> look) >> 1;
  const shape = atom(f.h, look, k);
  const kept = cut.a.length + cut.K;
  // Tiling: how far (in samples) each row's boxes move so that a box is centred on the energy of its basis
  // function rather than placed at the start of its support. Zero for Haar. shifts[j − 1] for d_j, shifts[J] for a_J.
  const shifts = [...c.d.map((_, j) => atomCentre(f.h, j + 1) - (2 ** (j + 1) - 1) / 2), atomCentre(f.h, J, false) - (2 ** J - 1) / 2];
  return {
    src, f, mode, J, keep, look, k, clean, x, c, cut, y, smooth, details, shape, total, coeffEnergy, shifts,
    share: total > 0 ? keptEnergy / total : 1, kept, err: rms(y, x), errClean: rms(y, clean), noiseErr: rms(x, clean),
    big: Math.max(...c.a.map(Math.abs), ...c.d.flat().map(Math.abs), 1e-12),
  };
}

const levelCounts = (md) => md.c.d.map((r, j) => `${md.cut.kept[j].filter(Boolean).length} of ${r.length}`).join(", ");

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { src, f, J, c, cut, kept, share, err, errClean, noiseErr, look } = md;
  return [
    { title: "The samples", text: `${N} samples of the signal (${src.name}). The transform will rewrite them as ${N} other numbers that carry the same information.` },
    { title: "Averages and differences", text: `One level runs a low-pass filter and a high-pass filter of ${f.h.length} numbers each along the samples, keeping every second output: ${N / 2} approximations and ${N / 2} details. This wavelet is ${f.name}.` },
    { title: "Repeat on the averages", text: `${J === 1 ? "With Levels J = 1 the split is done once and not repeated" : `The approximations are split again and again, ${J} splits in all`}, leaving ${c.a.length} approximations and ${c.d.map((r) => r.length).join(" + ")} details: still ${N} numbers.` },
    { title: "The tiling", text: `In the middle panel each box is one coefficient: its row is the level (d1 is the finest) and its place is where in time it looks. The sum of the squares of all ${N} coefficients is ${sfmt(md.coeffEnergy, 4)}, and of the samples ${sfmt(md.total, 4)}.` },
    { title: "One building block", text: `The bottom right panel shows the wavelet that one coefficient of level ${look} multiplies. The signal is a sum of such blocks, plus the blocks of the approximation.` },
    { title: "Coarse and fine", text: `The bottom left panel splits the rebuilt signal into the part from the ${c.a.length} approximations (solid) and the part from the kept details (dotted).` },
    { title: "Throw the small ones away", text: `Keeping ${md.keep} percent of the details (zeros not counted) keeps ${cut.K} of ${cut.total} (by level: ${levelCounts(md)}), ${kept} numbers with the approximations. They hold ${sfmt(100 * share, 2)} percent of the energy${md.mode === MODES[1] ? " after soft shrinking" : ""}. The root-mean-square difference from the samples is ${sfmt(err, 4)}${src.sigma ? `; from the clean signal it is ${sfmt(errClean, 4)}, against ${sfmt(noiseErr, 4)} for the noisy samples` : ""}.` },
    { title: "What to notice", text: src.note },
  ];
}

export function readoutText(md) {
  return [
    `${md.src.name}; ${md.f.name}; ${md.J} level${md.J === 1 ? "" : "s"}; ${md.mode}.`,
    `${md.kept} of ${N} numbers kept (${md.cut.K} details, ${md.c.a.length} approximations), threshold ${sfmt(md.cut.threshold, 4)}.`,
    `Energy kept: ${sfmt(100 * md.share, 2)} percent. RMS difference from the samples: ${sfmt(md.err, 4)}.`,
    md.src.sigma ? `RMS difference from the clean signal: ${sfmt(md.errClean, 4)} (noisy samples: ${sfmt(md.noiseErr, 4)}).` : "",
  ].filter(Boolean).join(" ");
}

const pts = (arr) => arr.map((v, i) => [i / N, v]);

function draw(uid) {
  return (p, md, st, step) => {
    drawPlot(p, {
      x: 0, y: TOP1, w: W, h: H1, id: `wd-clip-${uid}-x`, title: "samples and the rebuilt signal", xr: [0, 1], focus: [0, 6, 7].includes(step),
      curves: [{ pts: pts(md.x), cls: "ct-curve ct-curve--1 ct-curve--faint" }, { pts: pts(md.y), cls: "ct-curve ct-curve--0" }],
      foot: "faint: the samples · solid: rebuilt from the kept coefficients",
    });
    const g = p.panel(0, TOP2, W, H2, [1, 2, 3].includes(step));
    p.text(g, W / 2, TOP2 + 16, "coefficients: colour shows size, pale boxes are dropped");
    const left = 40, width = W - 50;
    const rows = [...md.c.d.map((r, j) => ({ name: `d${j + 1}`, r, kept: md.cut.kept[j], shift: md.shifts[j] })),
      { name: `a${md.J}`, r: md.c.a, kept: md.c.a.map(() => true), shift: md.shifts[md.J] }];
    rows.forEach((row, i) => {
      const y = TOP2 + 28 + i * ROW, w = width / row.r.length;
      p.text(g, left - 6, y + ROW / 2 + 3, row.name, "sim-label zs-hint", "end");
      row.r.forEach((v, k) => {
        const band = Math.min(9, Math.floor(10 * Math.sqrt(Math.abs(v) / md.big)));
        const cls = `zs-face zs-band-${band}${row.kept[k] ? "" : " zs-face--outside"}`;
        // The box is centred where its basis function has its energy; a box that runs past the right end wraps round.
        const x0 = ((((k * N) / row.r.length + row.shift) % N) + N) % N / N * width;
        const a = Math.min(w, width - x0);
        p.add(g, "rect", { x: (left + x0).toFixed(1), y, width: a.toFixed(2), height: ROW - 3, class: cls });
        if (a < w - 1e-6) p.add(g, "rect", { x: left.toFixed(1), y, width: (w - a).toFixed(2), height: ROW - 3, class: cls });
      });
    });
    p.text(g, W / 2, TOP2 + H2 - 6, "time runs left to right; d1 is the finest level", "sim-label zs-hint");
    const w = (W - 10) / 2;
    drawPlot(p, {
      x: 0, y: TOP3, w, h: H4, id: `wd-clip-${uid}-c`, title: "coarse part and detail part", xr: [0, 1], focus: step === 5,
      curves: [{ pts: pts(md.smooth), cls: "ct-curve ct-curve--0" }, { pts: pts(md.details), cls: "ct-target ct-curve--1" }],
      foot: `solid: from a${md.J} · dotted: from kept details`,
    });
    drawPlot(p, {
      x: w + 10, y: TOP3, w, h: H4, id: `wd-clip-${uid}-p`, title: `one wavelet of level ${md.look}`, xr: [0, 1], focus: step === 4,
      curves: [{ pts: pts(md.shape), cls: "ct-curve ct-curve--0" }],
      foot: `coefficient ${md.k} of d${md.look}${Number(st.look) > md.J ? " (J limits the level)" : ""}`,
    });
  };
}

let uidCounter = 0;
registerWidget("wavelet-dwt", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "A discrete wavelet transform: the signal and its reconstruction, every coefficient as a box in time and level, and one wavelet",
  idle: "Press Next step ▶ to walk through the transform one idea at a time.",
  playLabel: "Keep more ▶",
  play: () => ({ key: "keep", start: 0, next: (v) => (v >= 100 ? null : Math.min(100, v + (v < 20 ? 1 : 5))) }),
  height: HEIGHT, drag: false,
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
