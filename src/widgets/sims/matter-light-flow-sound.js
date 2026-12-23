// src/widgets/sims/matter-light-flow-sound.js
//
// Simulators for solid state physics, optics, fluid dynamics and acoustics.
// Pure functions (config, state) -> PlotSeries[], deterministic for a seed.

import { num, str, rng } from "./util.js";
import { sameScale } from "./fractals-stats-mechanics.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
const PI = Math.PI, KB = 8.617333e-5, log10 = Math.log10;
const path = (label, xs, ys) => ({ label, points: xs.map((x, i) => ({ x, y: ys[i] })) });
/** Separate dots from pairs [x, y]. */
const dots = (label, P) => ({ label, dots: true, points: P.flatMap(([x, y]) => [{ x, y, move: true }, { x, y }]) });
/** Separate line segments, each [x1, y1, x2, y2]. */
const segs = (label, S) => ({ label, points: S.flatMap(([a, b, c, d]) => [{ x: a, y: b, move: true }, { x: c, y: d }]) });
/** The part of a curve between two heights. */
const within = (label, xs, ys, lo, hi) => { const points = []; let open = false; xs.forEach((x, i) => { const ok = ys[i] >= lo && ys[i] <= hi; if (ok) points.push(open ? { x, y: ys[i] } : { x, y: ys[i], move: true }); open = ok; }); return { label, points }; };
const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (s, c, k, d) => Math.round(num(s, c, k, d));
const pow10 = (v, d = 1) => { let p = Math.floor(log10(v)); if (Number((v / 10 ** p).toFixed(d)) >= 10) p++; return `${(v / 10 ** p).toFixed(d)}e${p}`; };
const bisect = (f, lo, hi, n = 80) => { const s = f(lo) > 0; for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if (f(m) > 0 === s) lo = m; else hi = m; } return (lo + hi) / 2; };

// --- Solid state ------------------------------------------------------------

/** Powder lines [hkl, 2θ in degrees, strength] of a cubic crystal. */
export function braggLines(type, a, lam) {
  const L = new Map();
  for (let h = 0; h < 9; h++) for (let k = 0; k <= h; k++) for (let l = 0; l <= k; l++) {
    const s = h * h + k * k + l * l; if (!s) continue;
    const odd = [h, k, l].filter((v) => v % 2).length, mixed = odd === 1 || odd === 2, sum = h + k + l;
    let F = 1; if (type === "body-centred") F = sum % 2 ? 0 : 4; else if (type === "face-centred") F = mixed ? 0 : 16; else if (type === "diamond") F = mixed ? 0 : odd ? 32 : sum % 4 ? 0 : 64;
    const sn = (lam * Math.sqrt(s)) / (2 * a); if (!F || sn >= 0.996) continue;
    const perms = h === k && k === l ? 1 : h === k || k === l ? 3 : 6, m = perms * 2 ** [h, k, l].filter(Boolean).length, t = Math.asin(sn), lp = (1 + Math.cos(2 * t) ** 2) / (Math.sin(t) ** 2 * Math.cos(t)), o = L.get(s) ?? [`${h}${k}${l}`, (2 * t * 180) / PI, 0];
    o[2] += F * m * lp; L.set(s, o);
  }
  return [...L.values()].sort((x, y) => x[1] - y[1]);
}
export function braggPowder(config, state) {
  const L = braggLines(str(state, config, "type", "face-centred"), num(state, config, "a", 0.3615), num(state, config, "lam", 0.1541)), top = Math.max(1e-9, ...L.map((l) => l[2]));
  return [segs(L.length ? L.slice(0, 4).map((l) => `${l[0]} at ${l[1].toFixed(1)}°`).join(", ") : "wavelength too long: no lines", [[10, 0, 175, 0], ...L.map((l) => [l[1], 0, l[1], l[2] / top])])];
}
/** Two branches (acoustic, optical) of an alternating chain; x runs 0..1 across the zone. */
export function chainBands(x, ratio, stiff = 1) { const S = ((1 + stiff) * (1 + 1 / ratio)) / 2, r = Math.sqrt(Math.max(0, S * S - (4 * stiff * Math.sin((PI * x) / 2) ** 2) / ratio)); return [Math.sqrt(Math.max(0, S - r)), Math.sqrt(S + r)]; }
export function phononBands(config, state) {
  const r = num(state, config, "ratio", 2), s = num(state, config, "stiff", 1), x = lin(-1, 1, 161), Y = x.map((k) => chainBands(k, r, s)), top = chainBands(0, r, s)[1], e = chainBands(1, r, s), gap = (e[1] - e[0]) / top;
  return [path("acoustic", x, Y.map((y) => y[0] / top)), path(gap < 1e-6 ? "optical (no gap: really one branch, folded)" : `optical, above a gap of ${(100 * gap).toFixed(0)}% of the top`, x, Y.map((y) => y[1] / top))];
}
/** cos(ka) for energy E (units ħ²π²/2ma²) and barrier strength P. */
export const kronig = (E, P) => { const z = PI * Math.sqrt(Math.max(E, 1e-12)); return Math.cos(z) + (P * Math.sin(z)) / z; };
export function kpBands(P, top = 17, n = 6800) { const B = []; let cur = null; for (let i = 1; i <= n; i++) { const E = (top * i) / n, c = kronig(E, P); if (Math.abs(c) <= 1) { if (!cur) B.push((cur = [])); const last = cur.at(-1), k = Math.acos(c) / PI; if (last && cur.length > 1 && (k - last[0]) * (last[0] - cur.at(-2)[0]) < 0) B.push((cur = [[...last]])); cur.push([k, E]); } else cur = null; } return B; }
export function kronigPenney(config, state) {
  const P = num(state, config, "p", 3), B = kpBands(P).filter((b) => b.length > 2);
  return B.slice(0, 5).map((b, i) => { const L = b.filter((_, j) => j % 6 === 0 || j === b.length - 1).sort((u, v) => u[0] - v[0]), pts = [...L.map(([k, E]) => [-k, E]).reverse(), ...L], next = B[i + 1]; const hi = Math.max(...b.map((q) => q[1])), lo = next ? Math.min(...next.map((q) => q[1])) : NaN; return path(`band ${i + 1}${next && i < 4 ? `, gap above ${Math.max(0, lo - hi).toFixed(2)}` : ""}`, pts.map((q) => q[0]), pts.map((q) => q[1])); });
}
const SEMI = { germanium: [1.04e19, 6e18, 0.742, 4.8e-4, 235, 0.012], silicon: [2.86e19, 3.1e19, 1.17, 4.73e-4, 636, 0.045], "gallium arsenide": [4.7e17, 7e18, 1.519, 5.405e-4, 204, 0.006] };
/** Electrons and intrinsic density per cm³ at T with Nd donors. */
export function carriers(mat, T, Nd) {
  const [c, v, g0, a, b, Ed] = SEMI[mat] ?? SEMI.silicon, s = (T / 300) ** 1.5, Nc = c * s, Nv = v * s, ni2 = Nc * Nv * Math.exp(-(g0 - (a * T * T) / (T + b)) / (KB * T)), q = (2 / Nc) * Math.exp(Ed / (KB * T));
  const n = 10 ** bisect((x) => { const e = 10 ** x; return e - ni2 / e - Nd / (1 + q * e); }, -30, 21, 100); return { n, ni: Math.sqrt(ni2) };
}
export function carrierDensity(config, state) {
  const mat = str(state, config, "mat", "silicon"), d = num(state, config, "dope", 16), x = lin(1, 40, 260), Y = x.map((q) => carriers(mat, 1000 / q, 10 ** d));
  return [within(`${mat}: ${pow10(carriers(mat, 300, 10 ** d).n)} per cm³ at 300 K`, x, Y.map((y) => log10(y.n)), 8, 20), within("without donors", x, Y.map((y) => log10(y.ni)), 8, 20), segs("300 K", [[1000 / 300, 8, 1000 / 300, 20]])];
}
export function cellCurve(sun, i0, tC) {
  const T = tC + 273.15, vt = KB * T, I0 = 10 ** i0 * (T / 298.15) ** 3 * Math.exp((1.12 / KB) * (1 / 298.15 - 1 / T)), IL = 0.042 * sun, I = (V) => (I0 * Math.expm1(V / vt) - IL) * 1000, Voc = vt * Math.log(IL / I0 + 1); let best = [0, 0];
  for (let i = 0; i < 1000; i++) { const V = (Voc * i) / 1000, P = -V * I(V); if (P > best[1]) best = [V, P]; } return { I, Voc, V: best[0], P: best[1] };
}
export function diodeCurve(config, state) {
  const sun = num(state, config, "sun", 1), i0 = num(state, config, "i0", -12.5), t = num(state, config, "t", 25), c = cellCurve(sun, i0, t), dark = cellCurve(0, i0, t), v = lin(-0.3, 1, 500), out = [within("dark", v, v.map(dark.I), -45, 20)];
  if (sun > 0) out.push(within(`lit: ${c.Voc.toFixed(2)} V open, best ${c.P.toFixed(1)} mW per cm² = ${(c.P / sun).toFixed(1)}% at ${c.V.toFixed(2)} V`, v, v.map(c.I), -90, 20), dots("best point", [[c.V, c.I(c.V)]])); return out;
}
/** Stoner-Wohlfarth: magnetisation along a field swept from +1.5 to -1.5 and back. */
export function stonerSweep(deg, n = 150) {
  const th = (deg * PI) / 180, H = [...lin(1.5, -1.5, n), ...lin(-1.5, 1.5, n)]; let p = 0.001; const M = H.map((h) => { for (let i = 0; i < 600; i++) { const g = 0.5 * Math.sin(2 * (p - th)) + h * Math.sin(p); p -= 0.3 * g + (Math.abs(g) < 1e-9 ? 1e-7 : 0); if (Math.abs(g) < 1e-8 && i > 40) break; } return Math.cos(p); }); return { H, M };
}
export function stonerLoop(config, state) {
  const a = num(state, config, "angle", 20), { H, M } = stonerSweep(a), t = Math.tan((a * PI) / 180) ** (1 / 3), sw = Math.sqrt(1 - t * t + t ** 4) / (1 + t * t);
  return [path(`flips at ${sw.toFixed(2)}, keeps ${Math.cos((a * PI) / 180).toFixed(2)} at zero field`, H, M)];
}
export function bcsGap(config, state) {
  const Tc = num(state, config, "tc", 9.25), r = num(state, config, "r", 3.53), T = lin(0.01, Tc, 200), g0 = r * KB * Tc * 1000;
  return [path(`2Δ = ${g0.toFixed(2)} meV at zero, breaks pairs above ${((g0 * 1e-3) / 4.135667e-15 / 1e9).toFixed(0)} GHz`, T, T.map((t) => g0 * Math.tanh(1.74 * Math.sqrt(Math.max(0, Tc / t - 1))))), path("normal metal above", [Tc, Tc * 1.3], [0, 0])];
}
/** Eigenvalues of a symmetric tridiagonal matrix with zero diagonal (QL). */
export function chainLevels(off) {
  const n = off.length + 1, d = new Float64Array(n), e = Float64Array.from([...off, 0]);
  for (let l = 0; l < n; l++) for (let it = 0; it < 60; it++) {
    let m = l; for (; m < n - 1; m++) { const dd = Math.abs(d[m]) + Math.abs(d[m + 1]); if (Math.abs(e[m]) <= 1e-14 * dd + 1e-300) break; } if (m === l) break;
    let g = (d[l + 1] - d[l]) / (2 * e[l]), r = Math.hypot(g, 1); g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r)); let s = 1, c = 1, p = 0, i = m - 1;
    for (; i >= l; i--) { let f = s * e[i]; const b = c * e[i]; r = Math.hypot(f, g); e[i + 1] = r; if (r === 0) { d[i + 1] -= p; e[m] = 0; break; } s = f / r; c = g / r; g = d[i + 1] - p; r = (d[i] - g) * s + 2 * c * b; p = s * r; d[i + 1] = g + p; g = c * r - b; }
    if (r === 0 && i >= l) continue; d[l] -= p; e[l] = g; e[m] = 0;
  }
  return [...d].sort((a, b) => a - b);
}
export function sshChain(config, state) {
  const n = int(state, config, "n", 20), dis = num(state, config, "dis", 0) / 100, r = rng(7), J = range(2 * n - 1, () => 1 + dis * (2 * r() - 1)), bulk = [], edge = [];
  for (const t of lin(0, 2, 49)) { const E = chainLevels(J.map((j, i) => (i % 2 ? j : t * j))); E.forEach((v, i) => (i === n || i === n - 1 ? edge : bulk).push([t, v])); }
  return [dots("levels", bulk), dots("the two middle levels", edge)];
}

// --- Optics -----------------------------------------------------------------

/** Power reflected [s, p] at an angle in radians; 1 beyond the critical angle. */
export function fresnelR(n1, n2, a) { const s = (n1 / n2) * Math.sin(a); if (s >= 1) return [1, 1]; const c = Math.cos(a), t = Math.sqrt(1 - s * s); return [((n1 * c - n2 * t) / (n1 * c + n2 * t)) ** 2, ((n1 * t - n2 * c) / (n1 * t + n2 * c)) ** 2]; }
export function fresnel(config, state) {
  const n1 = num(state, config, "n1", 1), n2 = num(state, config, "n2", 1.52), x = lin(0, 90, 361), Y = x.map((d) => fresnelR(n1, n2, (Math.min(d, 89.999) * PI) / 180)), B = (Math.atan(n2 / n1) * 180) / PI, tir = n1 > n2 ? `, all reflected beyond ${((Math.asin(n2 / n1) * 180) / PI).toFixed(1)}°` : "";
  return [path(`s${tir}`, x, Y.map((y) => 100 * y[0])), path(`p, none at ${B.toFixed(1)}°`, x, Y.map((y) => 100 * y[1])), path("unpolarised", x, Y.map((y) => 50 * (y[0] + y[1])))];
}
export function lensRays(config, state) {
  let f = num(state, config, "f", 10); if (Math.abs(f) < 2) f = f < 0 ? -2 : 2; const s = num(state, config, "s", 25), h = num(state, config, "h", 2), si = Math.abs(s - f) < 1e-6 ? Infinity : (s * f) / (s - f), M = -si / s, far = Number.isFinite(si) && si > 0 ? Math.min(60, si * 1.15 + 3) : 40, lh = Math.max(h, 4) * 1.3;
  const top = 12, clip = (y0, k) => (Math.abs(y0 + k * far) > top ? (Math.sign(k) * top - y0) / k : far), out = (y0, k) => { const x = clip(y0, k); return [0, y0, x, y0 + k * x]; };
  const k1 = -h / f, k2 = -h / s, R = [[-s, h, 0, h], out(h, k1), [-s, h, 0, 0], out(0, k2)]; if (Math.abs(s - f) > 0.5) { const y3 = h - (h / (s - f)) * s; if (Math.abs(y3) < top) R.push([-s, h, 0, y3], [0, y3, far, y3]); }
  const S = [segs(!Number.isFinite(si) ? "rays leave parallel: image at infinity" : `image ${Math.abs(si).toFixed(1)} cm ${si > 0 ? "beyond the lens, real" : "on the object's side, not real"}, ${Math.abs(M).toFixed(2)}× ${M < 0 ? "upside down" : "upright"}`, R), segs("object", [[-s, 0, -s, h]])];
  if (Number.isFinite(si) && Math.abs(si) < 61 && Math.abs(M * h) < top) S.push(segs("image", [[si, 0, si, M * h]])); S.push(segs("lens, axis and foci", [[0, -lh, 0, lh], [Math.min(-s, si < 0 && si > -61 ? si : 0) - 2, 0, far, 0], [f, -0.4, f, 0.4], [-f, -0.4, -f, 0.4]])); return S;
}
const sinc = (x) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x);
export function slits(x, n, w) { const q = Math.sin(PI * x), a = Math.abs(q) < 1e-7 ? 1 : (Math.sin(n * PI * x) / (n * q)) ** 2; return sinc(PI * w * x) ** 2 * a; }
export function multiSlit(config, state) {
  const n = int(state, config, "n", 2), w = num(state, config, "w", 0.25), x = lin(-4, 4, 1601);
  return [path(n === 1 ? "one slit" : `${n} slits: main lines ${(2 / n).toFixed(2)} wide`, x, x.map((v) => slits(v, n, w))), path("one slit alone", x, x.map((v) => sinc(PI * w * v) ** 2))];
}
/** Power reflected straight on from a film of index nf on ns, from air. */
export function filmR(nf, ns, t, lam) { const a = (1 - nf) / (1 + nf), b = (nf - ns) / (nf + ns), c = Math.cos((4 * PI * nf * t) / lam); return (a * a + b * b + 2 * a * b * c) / (1 + a * a * b * b + 2 * a * b * c); }
export function thinFilm(config, state) {
  const nf = num(state, config, "nf", 1.38), ns = num(state, config, "ns", 1.52), t = num(state, config, "t", 100), x = lin(380, 750, 371), y = x.map((l) => 100 * filmR(nf, ns, t, l)), i = y.indexOf(Math.min(...y)), bare = 100 * ((1 - ns) / (1 + ns)) ** 2;
  return [path(`least ${y[i].toFixed(1)}% at ${x[i].toFixed(0)} nm`, x, y), path(`bare surface ${bare.toFixed(1)}%`, [380, 750], [bare, bare])];
}
export const J1 = (z) => { let s = 0; const n = 64; for (let i = 0; i < n; i++) { const t = (PI * (i + 0.5)) / n; s += Math.cos(t - z * Math.sin(t)); } return s / n; };
export const airy = (x) => (Math.abs(x) < 1e-6 ? 1 : ((2 * J1(PI * x)) / (PI * x)) ** 2);
export function airyPair(config, state) {
  const d = num(state, config, "sep", 1.22), r = num(state, config, "ratio", 100) / 100, x = lin(-3.5, 3.5, 351), a = x.map((v) => airy(v + d / 2)), b = x.map((v) => r * airy(v - d / 2)), S = a.map((v, i) => v + b[i]), P1 = S[x.findIndex((v) => v >= -d / 2)], P2 = S[x.findIndex((v) => v >= d / 2)], mid = Math.min(...S.filter((_, i) => Math.abs(x[i]) <= d / 2)), dip = 1 - mid / Math.min(P1, P2);
  return [path(dip > 0.01 ? `together: dip of ${(100 * dip).toFixed(0)}% between them` : "together: no dip", x, S), path("first alone", x, a), path("second alone", x, b)];
}
export const stackT = (n, loss, turn) => 0.5 * Math.cos((turn * PI) / 180 / (n + 1)) ** (2 * (n + 1)) * (1 - loss) ** (n + 2);
export function polariserStack(config, state) {
  const l = num(state, config, "loss", 0) / 100, a = num(state, config, "angle", 90), P = range(31, (n) => [n, 100 * stackT(n, l, a)]), b = P.reduce((u, v) => (v[1] > u[1] ? v : u));
  return [dots(b[0] === 30 ? `one sheet between gives ${P[1][1].toFixed(1)}%, thirty give ${P[30][1].toFixed(1)}%` : `best with ${b[0]}: ${b[1].toFixed(1)}%`, P)];
}
/** Brightness of a grating image keeping orders up to M. */
export function abbe(x, M, duty, stop) { let a = stop ? 0 : duty; for (let m = 1; m <= M; m++) a += ((2 * Math.sin(PI * m * duty)) / (PI * m)) * Math.cos(2 * PI * m * x); return a * a; }
export function abbeImage(config, state) {
  const M = int(state, config, "m", 3), d = num(state, config, "duty", 0.5), stop = str(state, config, "stop", "no") === "yes", x = lin(-1.5, 1.5, 601), on = (v) => (Math.abs(v - Math.round(v)) < d / 2 ? 1 : 0);
  return [path(M === 0 ? (stop ? "nothing gets through" : "even grey: no lines") : `orders up to ${M}${stop ? ", centre blocked" : ""}`, x, x.map((v) => abbe(v, M, d, stop))), path("the grating", x, x.map(on))];
}
/** Photons in the mode for pump x (threshold = 1) and share beta. */
export const photons = (x, b) => (x - 1 + Math.sqrt((1 - x) ** 2 + 4 * b * x)) / (2 * b);
export function laserPump(config, state) {
  const e = num(state, config, "beta", -5), b = 10 ** e, top = num(state, config, "top", 3), x = lin(0.02, top, 400), at = (v) => photons(v, b);
  return [path(`from ${pow10(at(0.9))} photons at 0.9 to ${pow10(at(1.1))} at 1.1`, x, x.map((v) => log10(at(v)))), path("threshold", [1, 1], [log10(at(0.02)), log10(at(top))])];
}
export function gaussianBeam(config, state) {
  const w0 = num(state, config, "w0", 1), lam = num(state, config, "lam", 633), far = num(state, config, "far", 50), zr = (PI * (w0 * 1e-3) ** 2) / (lam * 1e-9), z = lin(-far, far, 300), w = z.map((v) => w0 * Math.sqrt(1 + (v / zr) ** 2));
  return [path(`stays narrow for ±${zr < 1 ? `${(zr * 100).toFixed(1)} cm` : `${zr.toFixed(1)} m`}, then ${((lam * 1e-9) / (PI * w0 * 1e-3) * 1000).toFixed(2)} mm more per metre`, z, w), path("other edge", z, w.map((v) => -v))];
}
/** Width of a Gaussian pulse (FWHM, ps) after L km with dispersion D at 1550 nm. */
export const spread = (t0, L, D) => { const b2 = (-D * 1.55 ** 2) / (2 * PI * 0.299792458); return t0 * Math.sqrt(1 + ((4 * Math.LN2 * b2 * L) / t0 ** 2) ** 2); };
export function fibrePulse(config, state) {
  const L = num(state, config, "len", 10), t0 = num(state, config, "t0", 25), D = num(state, config, "disp", 17), a = num(state, config, "loss", 0), T = spread(t0, L, D), k = 10 ** ((-a * L) / 10), W = Math.min(1.6 * T, 60 * t0), x = lin(-W, W, 500), g = (t, w) => Math.exp((-4 * Math.LN2 * t * t) / (w * w));
  return [path("at the start", x, x.map((t) => g(t, t0))), path(`after ${L} km: ${T.toFixed(0)} ps wide, ${(100 * k).toFixed(1)}% of the energy`, x, x.map((t) => ((k * t0) / T) * g(t, T)))];
}
export function doubling(z, dk, flip) { if (!flip || dk < 1e-9) return z * z * sinc((dk * z) / 2) ** 2; const Lc = PI / dk, n = Math.floor(z / Lc), r = z - n * Lc, A = n * (2 / dk), u = (1 - Math.cos(dk * r)) / dk, v = Math.sin(dk * r) / dk; return (A + u) ** 2 + v ** 2; }
export function phaseMatch(config, state) {
  const dn = num(state, config, "dn", 0.01), lam = num(state, config, "lam", 1064) / 1000, dk = (4 * PI * dn) / lam, f = str(state, config, "flip", "no") === "yes", x = lin(0, 200, 501);
  return [path(dn < 1e-6 ? "in step all the way" : `turns back after ${(PI / dk).toFixed(1)} µm${f ? ", but the crystal is flipped there" : ""}`, x, x.map((z) => doubling(z, dk, f)))];
}

// --- Fluids -----------------------------------------------------------------

/** Darcy friction factor: laminar below 2300, Colebrook above. */
export function friction(Re, e) { if (Re < 2300) return 64 / Re; let q = 7; for (let i = 0; i < 60; i++) q = -2 * log10(e / 3.7 + (2.51 * q) / Re); return 1 / (q * q); }
export function pipeFriction(config, state) {
  const e = num(state, config, "rough", 0), a = lin(2.7, log10(2299), 80), b = lin(log10(4000), 8, 160);
  return [within("laminar: 64/Re", a, a.map((x) => friction(10 ** x, e)), 0, 0.1), path(`turbulent: ${friction(1e5, e).toFixed(4)} at Re = 100,000`, b, b.map((x) => friction(10 ** x, e))), path("smooth pipe", b, b.map((x) => friction(10 ** x, 0)))];
}
/** Drag coefficient of a smooth sphere (Morrison's fit, 2013). */
export const sphereCd = (R) => 24 / R + (2.6 * (R / 5)) / (1 + (R / 5) ** 1.52) + (0.411 * (R / 2.63e5) ** -7.94) / (1 + (R / 2.63e5) ** -8) + (0.25 * (R / 1e6)) / (1 + R / 1e6);
export function dragSphere(config, state) {
  const d = num(state, config, "d", 4.3) / 100, u = num(state, config, "u", 60), Re = (u * d) / 1.5e-5, x = lin(-1.5, 6.3, 400), c = sphereCd(Re);
  return [within("all smooth spheres", x, x.map((v) => log10(sphereCd(10 ** v))), -1.5, 3), dots(`this ball in air: Re = ${pow10(Re)}, C_D = ${c.toFixed(2)}, drag ${(0.6 * u * u * ((PI * d * d) / 4) * c).toPrecision(2)} N`, [[log10(Re), log10(c)]]), within("Stokes: 24/Re", x, x.map((v) => log10(24) - v), -1.5, 3)];
}
const BL = (() => { const h = 0.02, f = ([a, b, c]) => [b, c, -0.5 * a * c]; let y = [0, 0, 0.332057336]; const T = [0]; for (let i = 0; i < 500; i++) { const k1 = f(y), k2 = f(y.map((v, j) => v + (h / 2) * k1[j])), k3 = f(y.map((v, j) => v + (h / 2) * k2[j])), k4 = f(y.map((v, j) => v + h * k3[j])); y = y.map((v, j) => v + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])); T.push(y[1]); } return T; })();
/** Blasius profile u/U at eta = y sqrt(U / nu x). */
export const blasiusU = (e) => { const i = clampTo(e / 0.02, 0, 499.999), j = Math.floor(i); return BL[j] + (i - j) * (BL[j + 1] - BL[j]); };
export function blasius(config, state) {
  const x = num(state, config, "x", 0.5), U = num(state, config, "u", 10), turb = str(state, config, "kind", "laminar") === "turbulent", Re = (U * x) / 1.5e-5, d = turb ? (0.37 * x) / Re ** 0.2 : 4.91 * x / Math.sqrt(Re), s = Math.sqrt((1.5e-5 * x) / U), Y = lin(0, 1.6 * d, 200);
  return [path(`99% of the stream at ${(d * 1000).toFixed(1)} mm (Re = ${pow10(Re)}${!turb && Re > 5e5 ? ", probably turbulent in fact" : ""})`, Y.map((y) => (turb ? Math.min(1, (y / d) ** (1 / 7)) : blasiusU(y / s))), Y.map((y) => y * 1000))];
}
/** Model spectrum (Pope), with the large size and the energy rate set to 1. */
export function spectrum(k, Re) { const eta = Re ** -0.75, L = (k / Math.sqrt(k * k + 6.78)) ** (11 / 3), q = k * eta; return 1.5 * k ** (-5 / 3) * L * Math.exp(-5.2 * ((q ** 4 + 0.4 ** 4) ** 0.25 - 0.4)); }
export function energyCascade(config, state) {
  const r = num(state, config, "re", 5), x = lin(-1, 7, 500);
  return [within(`Re = ${pow10(10 ** r, 0)}: smallest whirls ${pow10(10 ** (0.75 * r), 0)} times smaller than the largest`, x, x.map((v) => log10(spectrum(10 ** v, 10 ** r))), -14, 1), within("slope −5/3", x, x.map((v) => log10(1.5) - (5 / 3) * v), -14, 1)];
}
/** Level lines of f on a grid, as segments. */
export function contour(f, [x0, x1, y0, y1], nx, ny, levels) {
  const X = lin(x0, x1, nx), Y = lin(y0, y1, ny), Z = X.map((x) => Y.map((y) => f(x, y))), S = [];
  for (let i = 0; i + 1 < nx; i++) for (let j = 0; j + 1 < ny; j++) { const c = [[X[i], Y[j], Z[i][j]], [X[i + 1], Y[j], Z[i + 1][j]], [X[i + 1], Y[j + 1], Z[i + 1][j + 1]], [X[i], Y[j + 1], Z[i][j + 1]]]; if (c.some((q) => Number.isNaN(q[2]))) continue; const lo = Math.min(...c.map((q) => q[2])), hi = Math.max(...c.map((q) => q[2]));
    for (const L of levels) { if (L < lo || L > hi) continue; const P = []; for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; if ((a[2] - L) * (b[2] - L) < 0) { const t = (L - a[2]) / (b[2] - a[2]); P.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); } } for (let k = 0; k + 1 < P.length; k += 2) S.push([...P[k], ...P[k + 1]]); } }
  return S;
}
export function cylinderFlow(config, state) {
  const g = num(state, config, "g", 0.5), psi = (x, y) => { const r = Math.hypot(x, y); return r < 1 ? NaN : (y / r) * (r - 1 / r) + 2 * g * Math.log(r); }, S = contour(psi, [-5, 5, -3, 3], 111, 67, range(41, (i) => -5 + i * 0.35 + 0.01)), a = lin(0, 2 * PI, 80), still = g <= 1 ? [[Math.sqrt(1 - g * g), -g], [-Math.sqrt(1 - g * g), -g]] : [[0, -(g + Math.sqrt(g * g - 1))]];
  return sameScale([segs(`fastest over the top: ${(2 + 2 * g).toFixed(1)} × the wind, below ${Math.abs(2 - 2 * g).toFixed(1)} ×`, S), path("cylinder", a.map(Math.cos), a.map(Math.sin)), dots("still points", still)]);
}
/** Air density at a height in km (standard atmosphere, up to 20 km), and speed of sound. */
export function air(h) { const T = Math.max(216.65, 288.15 - 6.5 * h), p = h <= 11 ? 101325 * (T / 288.15) ** 5.2559 : 22632 * Math.exp((-9.80665 * (h - 11) * 1000) / (287.05 * 216.65)); return { rho: p / (287.05 * T), c: Math.sqrt(1.4 * 287.05 * T) }; }
export function flight(m, b, S, h) { const { rho, c } = air(h), W = m * 9806.65, k = 1 / (PI * 0.8 * ((b * b) / S)), D0 = (V) => 0.5 * rho * V * V * S * 0.02, Di = (V) => (k * W * W) / (0.5 * rho * V * V * S), best = Math.sqrt((2 * W) / (rho * S)) * (k / 0.02) ** 0.25, stall = Math.sqrt((2 * W) / (rho * S * 1.6)); return { D0, Di, best, stall, ld: W / (D0(best) + Di(best)), c }; }
export function flightDrag(config, state) {
  const F = flight(num(state, config, "m", 65), num(state, config, "b", 35.8), num(state, config, "s", 122.6), num(state, config, "alt", 10)), V = lin(F.stall, Math.max(F.best, F.stall) * 1.9, 240);
  return [path(`total: least at ${F.best.toFixed(0)} m/s (Ma ${(F.best / F.c).toFixed(2)}), lift/drag ${F.ld.toFixed(1)}`, V, V.map((v) => (F.D0(v) + F.Di(v)) / 1000)), path("friction and shape", V, V.map((v) => F.D0(v) / 1000)), path("price of lift", V, V.map((v) => F.Di(v) / 1000))];
}
export const areaRatio = (M) => ((1 + 0.2 * M * M) / 1.2) ** 3 / M;
export const machFor = (A, sup) => (A <= 1 + 1e-12 ? 1 : bisect((M) => areaRatio(M) - A, sup ? 1 : 1e-4, sup ? 30 : 1));
export function areaMach(config, state) {
  const out = num(state, config, "out", 4), sup = !str(state, config, "branch", "faster").startsWith("slower"), press = str(state, config, "show", "Mach number").startsWith("press"), x = lin(-1, 1, 241), A = x.map((v) => (v < 0 ? 1 + 2 * v * v : 1 + (out - 1) * v * v)), M = A.map((a, i) => machFor(a, sup && x[i] > 0)), e = M.at(-1), wall = A.map((a) => Math.sqrt(a) / 2);
  if (press) return [path(`pressure: ${(1 + 0.2 * e * e) ** -3.5 < 0.01 ? pow10((1 + 0.2 * e * e) ** -3.5) : ((1 + 0.2 * e * e) ** -3.5).toFixed(3)} of the tank's at the end`, x, M.map((m) => (1 + 0.2 * m * m) ** -3.5)), path(`temperature: ${(1 / (1 + 0.2 * e * e)).toFixed(2)}`, x, M.map((m) => 1 / (1 + 0.2 * m * m)))];
  return [path(`Mach number: ${e.toFixed(2)} at the end`, x, M), path("wall (radius)", x, wall)];
}
/** One trip round a ring of n cells. */
export function advect(scheme, cfl, n) {
  const x = range(n, (i) => (i + 0.5) / n), f0 = x.map((v) => (v > 0.15 && v < 0.4 ? 1 : Math.exp(-(((v - 0.7) / 0.07) ** 2)))); let u = f0.slice(); const at = (a, i) => a[(i + n) % n];
  for (let s = 0; s < Math.round(n / cfl); s++) {
    const F = range(n, (i) => { const L = u[i], R = at(u, i + 1); if (scheme === "upwind") return L; if (scheme === "centred") return (L + R) / 2; let p = 1; if (scheme === "limited") { const d = R - L, r = Math.abs(d) < 1e-14 ? 1 : (L - at(u, i - 1)) / d; p = (r + Math.abs(r)) / (1 + Math.abs(r)); } return L + 0.5 * p * (1 - cfl) * (R - L); });
    u = u.map((v, i) => clampTo(v - cfl * (F[i] - at(F, i - 1)), -1e9, 1e9));
  }
  return { x, u, f0 };
}
export function advectionScheme(config, state) {
  const sc = str(state, config, "scheme", "upwind"), c = num(state, config, "cfl", 0.5), { x, u, f0 } = advect(sc, c, int(state, config, "n", 100)), worst = Math.max(...u.map(Math.abs)), err = u.reduce((s, v, i) => s + Math.abs(v - f0[i]), 0) / u.length;
  return [path("right answer", x, f0), within(worst > 10 ? `${sc}: has blown up` : `${sc}: mean error ${err.toFixed(3)}`, x, u, -0.6, 1.6)];
}

// --- Acoustics --------------------------------------------------------------

const ISO_F = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500];
const ISO_A = [0.532, 0.506, 0.48, 0.455, 0.432, 0.409, 0.387, 0.367, 0.349, 0.33, 0.315, 0.301, 0.288, 0.276, 0.267, 0.259, 0.253, 0.25, 0.246, 0.244, 0.243, 0.243, 0.243, 0.242, 0.242, 0.245, 0.254, 0.271, 0.301];
const ISO_L = [-31.6, -27.2, -23, -19.1, -15.9, -13, -10.3, -8.1, -6.2, -4.5, -3.1, -2, -1.1, -0.4, 0, 0.3, 0.5, 0, -2.7, -4.1, -1, 1.7, 2.5, 1.2, -2.1, -7.1, -11.2, -10.7, -3.1];
const ISO_T = [78.5, 68.7, 59.5, 51.1, 44, 37.5, 31.5, 26.5, 22.1, 17.9, 14.4, 11.4, 8.6, 6.2, 4.4, 3, 2.2, 2.4, 3.5, 1.7, -1.3, -4.2, -6, -5.4, -1.5, 6, 12.6, 13.9, 12.3];
/** Levels of equal loudness (ISO 226:2003) at the standard frequencies. */
export const contourISO = (phon) => ISO_F.map((_, i) => { const B = (0.4 * 10 ** ((ISO_T[i] + ISO_L[i]) / 10 - 9)) ** ISO_A[i]; return (10 / ISO_A[i]) * log10(4.47e-3 * (10 ** (0.025 * phon) - 1.15) + B) - ISO_L[i] + 94; });
export const aWeight = (f) => { const q = f * f; return 2 + 20 * log10((12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2))); };
export function equalLoudness(config, state) {
  const p = num(state, config, "ph", 60), L = contourISO(p), x = ISO_F.map(log10), w = str(state, config, "w", "hearing threshold").startsWith("A");
  return [path(`${p} phon: needs ${L[4].toFixed(0)} dB at 50 Hz, ${L[23].toFixed(0)} dB at 4 kHz`, x, L), w ? path("A-weighting upside down", x, ISO_F.map((f) => p - aWeight(f))) : path("hearing threshold", x, ISO_T)];
}
export const soundSpeed = (t) => 331.3 * Math.sqrt(1 + t / 273.15);
export function airColumn(config, state) {
  const kind = str(state, config, "kind", "open, open"), n = int(state, config, "n", 1), L = num(state, config, "len", 0.66), half = kind.includes("open") && kind.includes("closed"), m = half ? n - 0.5 : n, f = (m * soundSpeed(num(state, config, "t", 20))) / (2 * L), x = lin(0, L, 240), leftClosed = kind.startsWith("closed"), a = (v) => (m * PI * v) / L, co = (v) => Math.cos(a(v)), si = (v) => Math.sin(a(v));
  return [path(`pressure: resonance ${n} at ${f.toFixed(0)} Hz`, x, x.map(leftClosed ? co : si)), path("motion of the air", x, x.map(leftClosed ? si : co))];
}
export function stringSpectrum(config, state) {
  const p = num(state, config, "p", 0.2), pick = str(state, config, "pick", "force").startsWith("pickup"), a = range(24, (i) => { const n = i + 1; return (Math.sin(n * PI * p) / n) * (pick ? Math.sin((n * PI) / 4) : 1); }), dB = a.map((v) => Math.max(-50, 20 * log10(Math.abs(v / a[0]) + 1e-9))), miss = dB.map((v, i) => (v <= -49 ? i + 1 : 0)).filter(Boolean);
  return [segs(miss.length ? `missing: ${miss.slice(0, 5).join(", ")}` : "none missing", [[0.3, -50, 24.7, -50], ...dB.map((v, i) => [i + 1, -50, i + 1, v])])];
}
/** Reverberation times by Sabine and Eyring for a 5 : 4 : 2.5 box. */
export function reverb(V, alpha, people) { const s = Math.cbrt(V / 50), S = 85 * s * s, A = alpha * S + 0.5 * people, m = Math.min(0.99, A / S); return { sabine: (0.161 * V) / A, eyring: (0.161 * V) / (-S * Math.log(1 - m)) }; }
export function reverbDecay(config, state) {
  const { sabine: a, eyring: b } = reverb(num(state, config, "v", 200), num(state, config, "a", 0.12), num(state, config, "n", 0));
  return [path(`Sabine: ${a.toFixed(2)} s for 60 dB`, [0, a * 1.1], [0, -66]), path(`Eyring: ${b.toFixed(2)} s`, [0, b * 1.1], [0, -66]), path("60 dB down", [0, a * 1.1], [-60, -60])];
}
/** Greenwood's map: pitch at a distance in mm from the window, and back. */
export const placeToPitch = (d) => 165.4 * (10 ** (2.1 * (1 - d / 35)) - 0.88);
export const pitchToPlace = (f) => 35 * (1 - log10(f / 165.4 + 0.88) / 2.1);
export function cochleaMap(config, state) {
  const f = num(state, config, "f", 440), cut = num(state, config, "loss", 20000), d = lin(0, 35, 200), p = clampTo(pitchToPlace(f), 0, 35), lost = clampTo(pitchToPlace(cut), 0, 35), out = [path(`${f} Hz lands ${p.toFixed(1)} mm from the window`, d, d.map((v) => log10(placeToPitch(v)))), dots("marked tone", [[p, log10(f)]])];
  if (cut < 19999) out.push(path(`lost: the first ${lost.toFixed(1)} mm`, [0, lost, lost], [log10(cut), log10(cut), log10(placeToPitch(0))])); return out;
}
export function closedBox(fs, q, vas, vb) { const k = Math.sqrt(1 + vas / vb), fc = fs * k, Q = q * k, x = 1 / (Q * Q) - 2, f3 = fc * Math.sqrt((x + Math.sqrt(x * x + 4)) / 2); return { fc, Q, f3, dB: (f) => { const r = (f / fc) ** 2; return 10 * log10((r * r) / ((r - 1) ** 2 + r / (Q * Q))); } }; }
export function speakerResponse(config, state) {
  const b = closedBox(num(state, config, "fs", 35), num(state, config, "qts", 0.35), num(state, config, "vas", 60), num(state, config, "vb", 20)), x = lin(1, 3, 300);
  return [within(`resonance ${b.fc.toFixed(0)} Hz, Q ${b.Q.toFixed(2)}, 3 dB down at ${b.f3.toFixed(0)} Hz`, x, x.map((v) => b.dB(10 ** v)), -30, 12), path("flat", [1, 3], [0, 0])];
}
/** Size of the response of a mixed microphone at an angle, near a source at 100 Hz. */
export const micR = (a, th, d) => { const g = (1 - a) * Math.cos(th); return Math.hypot(a + g, (g * 343) / (2 * PI * 100 * d)); };
export function micPattern(config, state) {
  const a = num(state, config, "a", 0.5), d = num(state, config, "dist", 1), t = lin(0, 2 * PI, 241), top = micR(a, 0, d), R = t.map((v) => micR(a, v, d) / top), far = t.map((v) => Math.abs(a + (1 - a) * Math.cos(v))), xy = (l, r) => path(l, t.map((v, i) => r[i] * Math.sin(v)), t.map((v, i) => r[i] * Math.cos(v)));
  return sameScale([xy(`at ${d} m: bass up by ${(20 * log10(top)).toFixed(1)} dB in front`, R), xy("far away", far), xy("same all round", t.map(() => 1))]);
}
export function arrayGain(n, d, steer, deg) { const u = PI * d * (Math.sin((deg * PI) / 180) - Math.sin((steer * PI) / 180)), q = Math.sin(u); return Math.abs(q) < 1e-9 ? 1 : (Math.sin(n * u) / (n * q)) ** 2; }
export function arrayBeam(config, state) {
  const n = int(state, config, "n", 16), d = num(state, config, "d", 0.5), s = num(state, config, "s", 20), x = lin(-90, 90, 1081), y = x.map((v) => Math.max(-40, 10 * log10(arrayGain(n, d, s, v) + 1e-9))), ghosts = [-3, -2, -1, 1, 2, 3].map((m) => Math.sin((s * PI) / 180) + m / d).filter((v) => Math.abs(v) <= 1).map((v) => (Math.asin(v) * 180) / PI);
  return [path(ghosts.length ? `false beams at ${ghosts.map((g) => `${g.toFixed(0)}°`).join(", ")}` : `one beam, about ${((102 / (n * d)) / Math.cos((s * PI) / 180)).toFixed(0)}° wide`, x, y)];
}
/** Transmission loss of one wall of mass m, or of two halves gap metres apart, with leaks. */
export function wallLoss(f, m, gap = 0, leak = 0) {
  const one = (x) => Math.max(0, 20 * log10(f * x) - 47); let T = one(m); if (gap > 0) { const f0 = 60 * Math.sqrt(4 / m / gap); if (f > f0) T = Math.max(T, 2 * one(m / 2) + Math.min(6, 20 * log10(f * gap) - 29)); }
  return leak > 0 ? -10 * log10((1 - leak) * 10 ** (-T / 10) + leak) : T;
}
export function massLaw(config, state) {
  const m = num(state, config, "m", 25), g = num(state, config, "gap", 0) / 100, l = num(state, config, "leak", 0) / 100, x = lin(1.7, 3.7, 300), at = (f) => wallLoss(f, m, g, l);
  const out = [path(`${g > 0 ? "two leaves" : "one wall"}: ${at(100).toFixed(0)} dB at 100 Hz, ${at(1000).toFixed(0)} at 1 kHz`, x, x.map((v) => Math.min(90, at(10 ** v))))]; if (g > 0 || l > 0) out.push(path("same weight in one wall, no gaps", x, x.map((v) => wallLoss(10 ** v, m)))); return out;
}
export const leftOver = (f, delay, err) => { const g = 1 - err; return 10 * log10(Math.max(1e-9, 1 + g * g - 2 * g * Math.cos(2 * PI * f * delay * 1e-6))); };
export function noiseCancel(config, state) {
  const d = num(state, config, "delay", 30), e = num(state, config, "gain", 5) / 100, x = lin(1.3, 4.3, 600), y = x.map((v) => Math.max(-40, leftOver(10 ** v, d, e))), i = y.findIndex((v) => v >= 0);
  return [path(i > 0 ? `helps below ${(10 ** x[i]).toFixed(0)} Hz, makes it worse just above` : "helps at every pitch shown", x, y), path("no change", [1.3, 4.3], [0, 0])];
}
