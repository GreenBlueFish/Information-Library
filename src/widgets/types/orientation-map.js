// src/widgets/types/orientation-map.js
//
// The `orientation-map` widget type: a synthetic map of preferred orientation
// (or ocular dominance) over a square patch of visual cortex, with its
// pinwheels found and counted.
//
// Model: a complex field z(x) = sum over 60 plane waves with random directions
// and phases whose wavelengths scatter around one value (the column spacing).
// Preferred orientation is arg(z)/2, so z = 0 is a pinwheel. A real field built
// the same way, thresholded at zero, gives ocular dominance stripes. For a
// thin ring of wavelengths a random (Gaussian) field has pi pinwheels per
// wavelength squared, the density Kaschube et al. (2010) report in three
// species. "Salt and pepper" shuffles the cells, as in rodent V1.
//
// Params, in order: `view`, `layout`, `wavelength` (mm), `bandwidth` (%), `seed`.
// Exports (pure): orientationField(opts), findPinwheels(field).

import { registerWidget } from "../registry.js";
import { buildFrame, buildControlPanel, buildReadout, buildStage, svgEl, makeRng } from "../sim-kit.js";

const DEFAULT_PARAMS = [
  { key: "view", label: "Show", control: "select", options: ["preferred orientation", "ocular dominance"], default: "preferred orientation" },
  { key: "layout", label: "Layout", control: "select", options: ["columns (cat, ferret, primate)", "salt and pepper (rodent)"], default: "columns (cat, ferret, primate)" },
  { key: "wavelength", label: "Column spacing (mm)", control: "range", min: 0.4, max: 1.6, step: 0.1, default: 0.8 },
  { key: "bandwidth", label: "Spread of spacing (%)", control: "range", min: 0, max: 50, step: 5, default: 10 },
  { key: "seed", label: "Random seed", control: "number", min: 1, max: 9999, step: 1, default: 1 },
];
const SIZE_MM = 4;
const N = 48;

/** Sample the complex field on an N x N grid. Returns { re, im, n, mm }. */
export function orientationField({ wavelength = 0.8, bandwidth = 10, seed = 1, n = N, mm = SIZE_MM } = {}) {
  const rand = makeRng(seed);
  const waves = Array.from({ length: 60 }, () => {
    const a = 2 * Math.PI * rand(), l = wavelength * Math.max(0.3, 1 + (bandwidth / 100) * (2 * rand() - 1));
    const k = (2 * Math.PI) / l;
    return [k * Math.cos(a), k * Math.sin(a), 2 * Math.PI * rand()];
  });
  const re = new Float64Array(n * n), im = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) * mm) / n, y = ((j + 0.5) * mm) / n;
    let a = 0, b = 0;
    for (const [kx, ky, p] of waves) { const t = kx * x + ky * y + p; a += Math.cos(t); b += Math.sin(t); }
    re[j * n + i] = a; im[j * n + i] = b;
  }
  return { re, im, n, mm };
}

/** Pinwheels: grid cells whose four corners wind the phase once round. */
export function findPinwheels({ re, im, n, mm }) {
  const out = [], ph = (i, j) => Math.atan2(im[j * n + i], re[j * n + i]);
  const wrap = (d) => (d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d);
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
    const a = ph(i, j), b = ph(i + 1, j), c = ph(i + 1, j + 1), d = ph(i, j + 1);
    const w = wrap(b - a) + wrap(c - b) + wrap(d - c) + wrap(a - d);
    if (Math.abs(w) > Math.PI) out.push({ x: ((i + 1) * mm) / n, y: ((j + 1) * mm) / n, sign: Math.sign(w) });
  }
  return out;
}

const W = 480;

registerWidget("orientation-map", (ctx) => {
  const spec = ctx.spec ?? {};
  const params = Array.isArray(spec.params) && spec.params.length ? spec.params : DEFAULT_PARAMS;
  const { doc, root } = buildFrame(ctx.container, spec);
  const panel = buildControlPanel(doc, root, params, () => { draw(); ctx.onState?.({ ...panel.state }); });
  const stage = buildStage(doc, root, W, W, "Map of a 4 by 4 mm patch of visual cortex");
  const readout = buildReadout(doc, root);

  function draw() {
    const s = panel.state, wl = Number(s.wavelength), seed = Number(s.seed);
    const f = orientationField({ wavelength: wl, bandwidth: Number(s.bandwidth), seed });
    const orientation = s.view !== "ocular dominance", salt = String(s.layout).startsWith("salt");
    const idx = Array.from({ length: N * N }, (_, i) => i);
    if (salt) {
      const r = makeRng(seed + 1);
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    }
    const c = W / N;
    stage.clear();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = idx[j * N + i];
      const at = { x: i * c, y: j * c, width: c, height: c };
      // Orientation is cyclic, so it needs a hue wheel rather than the series tokens.
      if (orientation) at.fill = `hsl(${Math.round(((Math.atan2(f.im[q], f.re[q]) * 180) / Math.PI + 360) % 360)} 65% 55%)`;
      else at.class = f.re[q] > 0 ? "sim-cell" : "sim-cell sim-cell--active";
      stage.svg.appendChild(svgEl(doc, "rect", at));
    }
    if (!orientation) {
      readout.textContent = salt ? "Eye preference shuffled: no stripes."
        : `Ocular dominance: one left-plus-right pair of stripes about every ${wl.toFixed(1)} mm. Filled cells prefer one eye, plain cells the other.`;
      return;
    }
    if (salt) {
      readout.textContent = "The same cells, shuffled: neighbours no longer share a preference, so there are no columns and no pinwheels, yet every orientation is still represented.";
      return;
    }
    const pins = findPinwheels(f);
    for (const p of pins) stage.svg.appendChild(svgEl(doc, "circle", { cx: (p.x / SIZE_MM) * W, cy: (p.y / SIZE_MM) * W, r: 4.5, class: p.sign > 0 ? "sim-cell" : "sim-cell sim-cell--highlight" }));
    const density = (pins.length / (SIZE_MM * SIZE_MM)) * wl ** 2;
    readout.textContent = `${pins.length} pinwheels in 16 mm²: ${density.toFixed(2)} per spacing² (π is 3.14). Hue is preferred orientation, 0 to 180°. Plain and outlined dots turn in opposite directions.`;
  }
  draw();
  return {
    update(partial) { if (panel.update(partial)) draw(); },
    destroy() { panel.destroy(); },
  };
});
