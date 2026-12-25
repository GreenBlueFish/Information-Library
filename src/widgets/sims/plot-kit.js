// src/widgets/sims/plot-kit.js
//
// Small helpers shared by plot simulators: building series, marking points,
// drawing outlines, formatting. All pure.

import { num, rng } from "./util.js";

export const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const mean = (a) => sum(a) / a.length;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const int = (s, c, k, d) => Math.round(num(s, c, k, d));
export const seeded = (s, c, base) => rng(base + 101 * int(s, c, "seed", 1));
export const fig = (v, n = 2) => Number(v.toPrecision(n)).toLocaleString("en-CA");
/** Standard normal numbers from a uniform generator. */
export const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
export const path = (label, xs, ys) => ({ label, points: xs.map((x, i) => ({ x, y: ys[i] })) });
/** A curve y = f(x). */
export const curve = (label, xs, f) => path(label, xs, xs.map(f));
/** Separate line segments, each [x1, y1, x2, y2]. */
export const segs = (label, S) => ({ label, points: S.flatMap(([a, b, c, d]) => [{ x: a, y: b, move: true }, { x: c, y: d }]) });
/** Points marked with crosses of half width w and half height h. */
export const marks = (label, P, w, h) => segs(label, P.flatMap(([x, y]) => [[x - w, y, x + w, y], [x, y - h, x, y + h]]));
/** Outlined boxes, each [x, y, width, height]. */
export const boxes = (label, B) => ({ label, points: B.flatMap(([x, y, w, h]) => [{ x, y, move: true }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }]) });
/** Several polylines in one series, each a list of [x, y]. */
export const strokes = (label, L) => ({ label, points: L.flatMap((l) => l.map(([x, y], i) => (i ? { x, y } : { x, y, move: true }))) });
/** Points of a circle or ellipse. */
export const ring = (x, y, rx, ry = rx, n = 48) => range(n + 1, (i) => [x + rx * Math.cos((2 * Math.PI * i) / n), y + ry * Math.sin((2 * Math.PI * i) / n)]);
/** The part of a curve between two heights. */
export const within = (label, xs, ys, lo, hi) => { const points = []; let open = false; xs.forEach((x, i) => { const ok = ys[i] >= lo && ys[i] <= hi; if (ok) points.push(open ? { x, y: ys[i] } : { x, y: ys[i], move: true }); open = ok; }); return { label, points }; };
export const keep = (S) => S.filter((s) => s && s.points.length);
/** Invisible points that keep a stretch of the axes in view. */
export const pad = (series, x0, y0, x1, y1) => ({ ...series, points: [{ x: x0, y: y0, move: true }, { x: x1, y: y1, move: true }, ...series.points.map((p, i) => (i ? p : { ...p, move: true }))] });
/** A length of time in words. */
export const span = (s) => (s < 1e-3 ? `${fig(s * 1e6)} µs` : s < 1 ? `${fig(s * 1000)} ms` : s < 100 ? `${fig(s)} s` : s < 6000 ? `${fig(s / 60)} min` : s < 172800 ? `${fig(s / 3600)} h` : s < 6.3e7 ? `${fig(s / 86400)} days` : `${fig(s / 3.156e7)} years`);
