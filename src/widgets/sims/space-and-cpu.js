// src/widgets/sims/space-and-cpu.js
//
// Simulators for cosmology, astronomy, orbital mechanics and the Tiny CPU.
// Pure functions (config, state) -> PlotSeries[], deterministic for a seed.

import { num, str, rng } from "./util.js";
import { sameScale } from "./fractals-stats-mechanics.js";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (a, b, n) => range(n, (i) => a + ((b - a) * i) / (n - 1));
const PI = Math.PI, RAD = PI / 180, log10 = Math.log10;
const path = (label, xs, ys) => ({ label, points: xs.map((x, i) => ({ x, y: ys[i] })) });
/** Separate dots from pairs [x, y]. */
const dots = (label, P) => ({ label, dots: true, points: P.flatMap(([x, y]) => [{ x, y, move: true }, { x, y }]) });
/** Separate line segments, each [x1, y1, x2, y2]. */
const segs = (label, S) => ({ label, points: S.flatMap(([a, b, c, d]) => [{ x: a, y: b, move: true }, { x: c, y: d }]) });
/** The part of a curve between two heights. */
const within = (label, xs, ys, lo, hi) => { const points = []; let open = false; xs.forEach((x, i) => { const ok = ys[i] >= lo && ys[i] <= hi; if (ok) points.push(open ? { x, y: ys[i] } : { x, y: ys[i], move: true }); open = ok; }); return { label, points }; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (s, c, k, d) => Math.round(num(s, c, k, d));
const pow10 = (v, d = 1) => { let p = Math.floor(log10(v)); if (Number((v / 10 ** p).toFixed(d)) >= 10) p++; return `${(v / 10 ** p).toFixed(d)}e${p}`; };
/** Straight-line interpolation in a table of rising xs. */
const table = (xs, ys, x) => { let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++; return ys[i] + ((ys[i + 1] - ys[i]) * (x - xs[i])) / (xs[i + 1] - xs[i]); };

// --- Cosmology --------------------------------------------------------------

export function hubbleLaw(config, state) {
  const h = num(state, config, "h0", 70), s = num(state, config, "pec", 300), far = num(state, config, "far", 100), r = rng(5), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * PI * r()), P = range(60, () => { const d = far * Math.cbrt(r()); return [d, h * d + s * g()]; });
  const fit = P.reduce((a, [d, v]) => a + d * v, 0) / P.reduce((a, [d]) => a + d * d, 0);
  return [dots("galaxies", P), path(`best line through the dots: ${fit.toFixed(1)} km/s per Mpc`, [0, far], [0, fit * far])];
}
/** Size against time from now in Gyr, for matter, Λ and curvature. */
export function expansion(om, ol, h0) {
  const T = 977.8 / h0, acc = (a) => -om / (2 * a * a) + ol * a, go = (sgn) => { let a = 1, v = 1, t = 0; const P = [[0, 1]]; while (Math.abs(t) < 6 && a < 3.2 && P.length < 60000) { const h = sgn * Math.min(0.002, 0.02 * a ** 1.5 + 2e-7), k1 = acc(a), am = a + (h / 2) * v, vm = v + (h / 2) * k1, k2 = acc(am); if (am <= 0) return { P, end: true, t }; a += h * vm; v += h * k2; t += h; if (a <= 3e-4) return { P, end: true, t }; P.push([t, a]); } return { P, end: false, t }; };
  const past = go(-1), next = go(1), all = [...past.P.reverse(), ...next.P.slice(1)]; return { x: all.map((p) => p[0] * T), a: all.map((p) => p[1]), age: past.end ? -past.t * T : null, crunch: next.end ? next.t * T : null };
}
export function scaleFactor(config, state) {
  const om = num(state, config, "om", 0.3), ol = num(state, config, "ol", 0.7), h0 = num(state, config, "h0", 67.5), e = expansion(om, ol, h0), keep = Math.max(1, Math.floor(e.x.length / 500)), idx = e.x.map((_, i) => i).filter((i) => i % keep === 0 || i === e.x.length - 1);
  return [within(e.age === null ? "no Big Bang in this one" : `age ${e.age.toFixed(1)} billion years${e.crunch === null ? "" : `, falls together ${e.crunch.toFixed(0)} billion years from now`}`, idx.map((i) => e.x[i]), idx.map((i) => e.a[i]), 0, 3), dots("today", [[0, 1]]), path("today's speed all the way", [-977.8 / h0, 2 * 977.8 / h0], [0, 3])];
}
/** Share of neutrons against time, in Bernstein's simple form of the weak rates. */
export function neutrons(tau, g, tEnd) {
  const H1 = 1.13 * Math.sqrt(g / 10.75), P = [], f = (t, X) => { const x = Math.sqrt(2 * H1 * t), l = (255 / tau / x ** 5) * (12 + 6 * x + x * x), e = Math.exp(-x); return [l * (1 + e) + 1 / tau, l * e]; };
  const L = lin(-2, log10(tEnd), 1200); let X = 1 / (1 + Math.exp(Math.sqrt(2 * H1 * 0.01))); for (let i = 0; i < L.length; i++) { if (i) { const a = 10 ** L[i - 1], b = 10 ** L[i], [k, s] = f((a + b) / 2, X); X = s / k + (X - s / k) * Math.exp(-k * (b - a)); } P.push([L[i], X]); } return P;
}
export function heliumYield(config, state) {
  const tau = num(state, config, "tau", 878), w = num(state, config, "wait", 250), g = num(state, config, "g", 10.75), P = neutrons(tau, g, w), X = P.at(-1)[1], x = P.map((p) => p[0]);
  return [path(`at ${w} s: ${(100 * X).toFixed(1)}% neutrons, so ${(200 * X).toFixed(0)}% helium`, x, P.map((p) => p[1])), path("if reactions kept up", x, x.map((l) => 1 / (1 + Math.exp(Math.sqrt(2 * 1.13 * Math.sqrt(g / 10.75) * 10 ** l))))), segs("nuclei form", [[log10(w), 0, log10(w), 0.5]])];
}
/** Free share of electrons at redshift z (Saha). */
export function sahaX(z, obh, E) { const T = 2.7255 * (1 + z), nb = 11.23 * obh * (1 + z) ** 3, S = (2.4146e21 * T ** 1.5 * Math.exp(-E / (8.617333e-5 * T))) / nb; return S > 1e8 ? 1 : (-S + Math.sqrt(S * S + 4 * S)) / 2; }
export function saha(config, state) {
  const o = num(state, config, "obh", 0.0225), E = num(state, config, "e", 13.6), mid = (1400 * E) / 13.6, x = lin(mid * 0.75, mid * 1.3, 300), y = x.map((z) => sahaX(z, o, E)), i = y.findIndex((v) => v > 0.5), z = x[Math.max(0, i)];
  return [path(`half joined at redshift ${z.toFixed(0)}, at ${(2.7255 * (1 + z)).toFixed(0)} K`, x, y)];
}
const besI = (n, y) => { let s = 0; for (let i = 0; i < 40; i++) { const t = (PI * (i + 0.5)) / 40; s += Math.exp(y * Math.cos(t)) * Math.cos(n * t); } return s / 40; };
const besK = (n, y) => { let s = 0; const top = Math.acosh(1 + 40 / y); for (let i = 0; i < 80; i++) { const t = (top * (i + 0.5)) / 80; s += Math.exp(-y * Math.cosh(t)) * Math.cosh(n * t); } return (s * top) / 80; };
/** Speeds [disc, halo] in km/s at r thousand light years. */
export function rotation(r, disc, size, halo, core) { const y = r / (2 * size), GMR = (4.30092e-6 * disc * 1e10) / (size * 0.3066); return [Math.sqrt(Math.max(0, 2 * GMR * y * y * (besI(0, y) * besK(0, y) - besI(1, y) * besK(1, y)))), halo * Math.sqrt(1 - (core / r) * Math.atan(r / core))]; }
export function rotationCurve(config, state) {
  const a = ["disc", "size", "halo", "core"].map((k, i) => num(state, config, k, [6, 9, 220, 25][i])), x = lin(1, 130, 130), V = x.map((r) => rotation(r, ...a)), t = V.map(([u, v]) => Math.hypot(u, v));
  return [path(`together: ${Math.hypot(...rotation(27, ...a)).toFixed(0)} km/s where the Sun would be`, x, t), path("stars and gas alone", x, V.map((v) => v[0])), path("dark halo alone", x, V.map((v) => v[1]))];
}
/** Distance modulus minus that of an empty universe, flat with dark energy w0, wa. */
export function deltaMu(z, om, w0, wa) { const n = 60; let s = 0; for (let i = 0; i < n; i++) { const q = 1 + (z * (i + 0.5)) / n; s += 1 / Math.sqrt(om * q ** 3 + (1 - om) * q ** (3 * (1 + w0 + wa)) * Math.exp((-3 * wa * (q - 1)) / q)); } return 5 * log10(((1 + z) * s * z) / n / (z * (1 + z / 2))); }
export function darkEnergy(config, state) {
  const om = num(state, config, "om", 0.32), w = num(state, config, "w0", -1), wa = num(state, config, "wa", 0), x = lin(0.02, 2, 160), y = x.map((z) => deltaMu(z, om, w, wa)), q = 0.5 + 1.5 * (1 - om) * w;
  return [within(`your universe: ${q < 0 ? "speeding up" : "slowing down"} today`, x, y, -0.6, 0.3), within("matter only", x, x.map((z) => deltaMu(z, 1, -1, 0)), -0.6, 0.3), within("matter 32%, constant Λ", x, x.map((z) => deltaMu(z, 0.32, -1, 0)), -0.6, 0.3), path("empty", [0, 2], [0, 0])];
}
/** Transfer function without wiggles (Eisenstein and Hu 1998), ordinary matter fixed at Ωb h² = 0.0224. */
const smooth = (k, om, h) => { const w = om * h * h, f = Math.min(0.9, 0.0224 / w), s = (44.5 * Math.log(9.83 / w)) / Math.sqrt(1 + 10 * 0.0224 ** 0.75), a = 1 - 0.328 * Math.log(431 * w) * f + 0.38 * Math.log(22.3 * w) * f * f, G = om * h * (a + (1 - a) / (1 + (0.43 * k * h * s) ** 4)), q = (k * 1.0195) / Math.max(0.01, G), L = Math.log(2 * Math.E + 1.8 * q); return L / (L + (14.2 + 731 / (1 + 62.5 * q)) * q * q); };
/** Linear power in (Mpc/h)^3 with sigma8 = 0.81 before any cut-off. */
export function power(om, h, n) { const P = (k) => k ** n * smooth(k, om, h) ** 2, W = (y) => (3 * (Math.sin(y) - y * Math.cos(y))) / y ** 3; let s = 0; const N = 600; for (let i = 0; i < N; i++) { const l = -4 + (6 * (i + 0.5)) / N, k = 10 ** l; s += ((k ** 3 * P(k) * W(8 * k) ** 2) / (2 * PI * PI)) * ((6 / N) * Math.LN10); } return (k) => (0.81 ** 2 / s) * P(k); }
export function matterPower(config, state) {
  const om = num(state, config, "om", 0.32), h = num(state, config, "h", 0.67), n = num(state, config, "n", 0.965), w = num(state, config, "warm", 0), P = power(om, h, n), P0 = power(0.32, 0.67, 0.965), x = lin(-3.5, 1, 260), y = x.map((l) => log10(P(10 ** l)) - (2 * (10 ** l * w) ** 2 / Math.LN10) / 4), top = x[y.indexOf(Math.max(...y))];
  return [within(`strongest for waves ${((2 * PI) / 10 ** top).toFixed(0)} Mpc/h long`, x, y, -2, 5), within("standard model", x, x.map((l) => log10(P0(10 ** l))), -2, 5)];
}
export function inflationModels(config, state) {
  const n = num(state, config, "n", 2), N = num(state, config, "efolds", 55), at = (p, m) => [1 - (p + 2) / (2 * m), (4 * p) / m], [a, b] = at(n, N), M = lin(45, 65, 30), line = (p) => M.map((m) => at(p, m));
  return [dots(`your hill: n_s = ${a.toFixed(3)}, r = ${b.toFixed(3)}${b > 0.036 ? ", ruled out" : ", allowed by r"}`, [[a, b]]), segs("powers 1, 2, 3 and 4, for growths of 45 to 65", [1, 2, 3, 4].map((p) => [...line(p)[0], ...line(p).at(-1)])), segs("upper limit on r", [[0.92, 0.036, 1, 0.036]]), segs("tilt from Planck", [[0.961, 0, 0.961, 0.35], [0.969, 0, 0.969, 0.35]]), dots("Starobinsky's plateau", [[1 - 2 / N, 12 / (N * N)]])];
}
/** Radii in GM/c² for spin a (negative = against the spin): horizon, light circle, last stable orbit. */
export function kerr(a) { const s = Math.abs(a), Z1 = 1 + Math.cbrt(1 - s * s) * (Math.cbrt(1 + s) + Math.cbrt(1 - s)), Z2 = Math.sqrt(3 * s * s + Z1 * Z1), g = a >= 0 ? 1 : -1; return { horizon: 1 + Math.sqrt(1 - s * s), photon: 2 * (1 + Math.cos((2 / 3) * Math.acos(-a))), isco: 3 + Z2 - g * Math.sqrt((3 - Z1) * (3 + Z1 + 2 * Z2)) }; }
export function kerrRadii(config, state) {
  const back = str(state, config, "side", "with the spin").startsWith("against"), x = lin(0, 1, 401).map((v) => 1 - (1 - v) ** 2), K = x.map((a) => kerr(back ? -a : a)), eff = 100 * (1 - Math.sqrt(1 - 2 / 3 / kerr(back ? -0.998 : 0.998).isco));
  return [path(`last stable orbit (gas there has shone off ${eff.toFixed(0)}% at spin 0.998)`, x, K.map((k) => k.isco)), path("light can circle", x, K.map((k) => k.photon)), path("horizon", x, K.map((k) => k.horizon)), path("edge of the ergosphere, at the equator", [0, 1], [2, 2])];
}
export const holeLife = (M) => (5120 * PI * 6.6743e-11 ** 2 * M ** 3) / (1.054572e-34 * 2.99792458e8 ** 4);
export function hawkingEvaporation(config, state) {
  const M = 10 ** num(state, config, "m", 11), t = holeLife(M), x = lin(0, 1, 900).map((v) => 1 - (1 - v) ** 3).slice(0, -1), m = x.map((v) => Math.cbrt(1 - v)), life = t < 3e3 ? `${t.toPrecision(2)} s` : t < 3e7 ? `${(t / 86400).toPrecision(2)} days` : `${pow10(t / 3.15576e7)} years`;
  return [path(`mass: gone after ${life} (by light alone)`, x, m), within(`temperature: ${pow10(1.2269e23 / M)} K at the start`, x, m.map((v) => 1 / v), 0, 10)];
}

// --- Astronomy --------------------------------------------------------------

export function skyAltitude(config, state) {
  const p = num(state, config, "lat", 43.5) * RAD, d = num(state, config, "dec", 20) * RAD, x = lin(-12, 12, 289), y = x.map((h) => Math.asin(clamp(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h * 15 * RAD), -1, 1)) / RAD), c = -Math.tan(p) * Math.tan(d), up = c <= -1 ? 24 : c >= 1 ? 0 : (2 * Math.acos(c)) / RAD / 15;
  return [path(up === 24 ? "never sets" : up === 0 ? "never rises" : `up for ${up.toFixed(1)} hours, ${Math.max(...y).toFixed(0)}° high at best`, x, y), path("horizon", [-12, 12], [0, 0])];
}
export function telescopeDetail(config, state) {
  const l = 10 ** num(state, config, "lam", -0.25) * 1e-6, s = num(state, config, "see", 1), x = lin(-2, 3, 200), a = x.map((d) => ((1.22 * l) / 10 ** d) * 206265), t = a.map((v) => Math.hypot(v, s)), D = (1.22 * l * 206265) / Math.max(s, 1e-9);
  return [path(s > 0 ? `with the air: no gain beyond about ${D < 1 ? `${(D * 100).toPrecision(2)} cm` : `${D.toPrecision(2)} m`}` : "no air", x, t.map(log10)), path("limit from diffraction", x, a.map(log10))];
}
const MS = { m: [0.1, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.5, 2, 3, 5, 8, 10, 15, 20, 40], T: [2850, 3200, 3550, 4000, 5000, 5772, 6300, 7000, 8800, 10900, 15700, 21000, 24000, 30500, 34500, 42000], L: [-3.08, -2.27, -1.6, -1.06, -0.45, 0, 0.35, 0.75, 1.3, 1.95, 2.75, 3.5, 3.8, 4.35, 4.7, 5.4] };
/** Temperature (K) and log brightness of a star on the main sequence. */
export const mainSequence = (m) => { const l = log10(m), x = MS.m.map(log10); return [10 ** table(x, MS.T.map(log10), l), table(x, MS.L, l)]; };
const STARS = [[2990, -2.8], [3195, -2.45], [9900, 1.4], [25200, -1.59], [9600, 1.6], [6550, 0.84], [7740, -3.3], [5790, 0.18], [5260, -0.3], [4290, 2.23], [3900, 2.64], [3600, 5], [12100, 5.08], [3660, 4.88], [8500, 5.3], [25300, 4.3], [11700, 2.5], [7700, 1.03], [4970, 1.9], [6000, 3.1], [16500, -1.9], [4526, -0.82], [7400, 4.03], [8590, 1.22], [29500, 5.28]];
export function hrDiagram(config, state) {
  const m = num(state, config, "m", 1), r = num(state, config, "r", 1), [T, L] = mainSequence(m), g = lin(-1, log10(40), 80).map((l) => mainSequence(10 ** l)), t = lin(2.6, 42, 120), life = (1e10 * m) / 10 ** L;
  return [path("main sequence", g.map((v) => -v[0] / 1000), g.map((v) => v[1])), dots("well-known stars", STARS.map(([a, b]) => [-a / 1000, b])), dots(`${m} Suns: ${T.toFixed(0)} K, lasts ${life > 1e12 ? "over a trillion" : life >= 1e9 ? `${(life / 1e9).toPrecision(2)} billion` : `${(life / 1e6).toPrecision(2)} million`} years`, [[-T / 1000, L]]), within(`${r} times the Sun's size`, t.map((v) => -v), t.map((v) => 2 * log10(r) + 4 * log10((v * 1000) / 5772)), -5, 6.5)];
}
/** Power per kg of the proton chain and the CNO cycle at T million K (relative to the first at 15.7). */
export const burn = (T, z) => { const q = T / 1000, pp = (u) => ((2.4e4 * 0.49) / u ** (2 / 3)) * Math.exp(-3.38 / Math.cbrt(u)), n = pp(0.0157); return [pp(q) / n, ((4.4e25 * 0.7 * 0.014 * z) / q ** (2 / 3)) * Math.exp(-15.228 / Math.cbrt(q)) / n]; };
export function starBurning(config, state) {
  const z = num(state, config, "z", 1), x = lin(5, 40, 200), B = x.map((t) => burn(t, z)), i = B.findIndex(([a, b]) => b > a);
  return [within("proton chain", x, B.map((b) => log10(b[0])), -4, 5), within(i > 0 ? `with helpers: wins above ${x[i].toFixed(0)} million K` : "with helpers", x, B.map((b) => log10(b[1] + 1e-30)), -4, 5), segs("centre of the Sun", [[15.7, -4, 15.7, 5]])];
}
/** Radius of a white dwarf in Earth radii (Nauenberg's fit). */
export const dwarfR = (M, mu) => { const q = M / (5.816 / (mu * mu)); return q >= 1 ? 0 : (109.1 * 0.0225 * Math.sqrt(1 - q ** (4 / 3))) / mu / Math.cbrt(q); };
export function whiteDwarf(config, state) {
  const mu = num(state, config, "mu", 2), top = 5.816 / (mu * mu), x = lin(0.1, top, 200);
  return [within(`no white dwarf above ${top.toFixed(2)} Suns`, x, x.map((m) => dwarfR(m, mu)), 0, 4), dots("Sirius B and 40 Eridani B, measured", [[1.018, 0.0081 * 109.1], [0.573, 0.0131 * 109.1]]), path("the Earth", [0.1, top], [1, 1])];
}
const BODIES = { planets: [[57.9, 87.97], [108.2, 224.7], [149.6, 365.26], [227.9, 686.98], [778.5, 4332.6], [1432, 10759], [2867, 30685], [4515, 60190]], "moons of Jupiter": [[0.4218, 1.769], [0.6711, 3.551], [1.0704, 7.155], [1.8827, 16.689]], "moons of Saturn": [[0.1855, 0.942], [0.238, 1.37], [0.2947, 1.888], [0.3774, 2.737], [0.5271, 4.518], [1.2219, 15.945], [3.5608, 79.32]] };
export const keplerDays = (Gm, m) => 365.25 * Math.sqrt((Gm / 149.5979) ** 3 / m);
export function keplerThird(config, state) {
  const m = 10 ** num(state, config, "m", 0), who = str(state, config, "who", "planets"), B = BODIES[who] ?? BODIES.planets, x = [B[0][0] / 1.6, B.at(-1)[0] * 1.6];
  return [dots(who, B.map(([a, p]) => [log10(a), log10(p)])), path(`P² = a³/M with M = ${m < 0.01 ? pow10(m) : m.toPrecision(3)} Suns`, x.map(log10), x.map((a) => log10(keplerDays(a, m))))];
}
/** Share of starlight left with a planet of radius k at distance z from the centre (star = 1). */
export function transitFlux(z, k, u) { if (z >= 1 + k) return 1; let s = 0; const n = 26; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const r = k * Math.sqrt((i + 0.5) / n), t = (2 * PI * (j + 0.5)) / n, q = (z + r * Math.cos(t)) ** 2 + (r * Math.sin(t)) ** 2; if (q < 1) s += 1 - u * (1 - Math.sqrt(1 - q)); } return 1 - ((s / (n * n)) * k * k) / (1 - u / 3); }
export function transitCurve(config, state) {
  const rs = num(state, config, "rs", 1), k = (num(state, config, "rp", 11.2) * 6371) / (rs * 695700), b = num(state, config, "b", 0.2), P = num(state, config, "p", 4), u = num(state, config, "u", 0.44), a = 215.03 * Math.cbrt(rs * (P / 365.25) ** 2) / rs, v = (2 * PI * a) / (P * 24), half = Math.sqrt(Math.max(0, (1 + k) ** 2 - b * b)) / v, W = Math.max(half * 1.5, 1 / v), x = lin(-W, W, 241), y = x.map((t) => 100 * transitFlux(Math.hypot(b, v * t), k, u));
  return [path(half > 0 ? `${(100 - Math.min(...y)).toPrecision(2)}% deep, ${(2 * half).toFixed(1)} hours long` : "it misses the star", x, y)];
}
const eccentric = (M, e) => { let E = e > 0.8 ? PI : M; for (let i = 0; i < 60; i++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; } return E; };
export const trueAnomaly = (M, e) => { const m = M % (2 * PI), E = eccentric(m < 0 ? m + 2 * PI : m, e); return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)); };
export const wobble = (m, days, e, ms) => (28.4329 * m * ms ** (-2 / 3) * (days / 365.25) ** (-1 / 3)) / Math.sqrt(1 - e * e);
export function radialVelocity(config, state) {
  const P = num(state, config, "p", 4.23), e = num(state, config, "e", 0), K = wobble(num(state, config, "m", 0.46), P, e, num(state, config, "ms", 1.05)), w = 1, x = lin(0, 2.5 * P, 400);
  return [path(`swings by ${K < 1 ? `${(100 * K).toPrecision(2)} cm/s` : `${K.toPrecision(3)} m/s`} each way`, x, x.map((t) => K * (Math.cos(trueAnomaly((2 * PI * t) / P, e) + w) + e * Math.cos(w)))), path("no planet", [0, 2.5 * P], [0, 0])];
}
export function starOrbit(config, state) {
  const a = num(state, config, "a", 970), P = num(state, config, "p", 16.05), e = num(state, config, "e", 0.885), at = (f) => { const r = (a * (1 - e * e)) / (1 + e * Math.cos(f)); return [r * Math.cos(f), r * Math.sin(f)]; }, F = lin(0, 2 * PI, 300).map(at), M = a ** 3 / P ** 2, rp = a * (1 - e), v = 29.785 * Math.sqrt(M * (2 / rp - 1 / a));
  return sameScale([path(`mass inside: ${(M / 1e6).toPrecision(3)} million Suns`, F.map((p) => p[0]), F.map((p) => p[1])), dots(`one dot a year, ${v.toFixed(0)} km/s at the closest`, range(Math.floor(P), (i) => at(trueAnomaly((2 * PI * i) / P, e)))), dots("black hole", [[0, 0]])]);
}
export function moonPhase(config, state) {
  const d = num(state, config, "day", 7.5), S = 29.530588, lit = (t) => 50 * (1 - Math.cos((2 * PI * t) / S)), h = (12 + (24 * d) / S) % 24, x = lin(0, S, 200), hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return [path(`day ${d}: ${lit(d).toFixed(0)}% lit, highest near ${hh}:${String(mm).padStart(2, "0")}`, x, x.map(lit)), dots("this day", [[d, lit(d)]])];
}

// --- Orbits and rockets -----------------------------------------------------

const MU = 398600.4418, RE = 6378.137, G0 = 9.80665;
export function equalTimes(config, state) {
  const e = num(state, config, "e", 0.6), n = int(state, config, "n", 24), at = (E) => [Math.cos(E) - e, Math.sqrt(1 - e * e) * Math.sin(E)], C = lin(0, 2 * PI, 240).map(at), D = range(n, (i) => at(eccentric((2 * PI * i) / n, e))), ratio = (1 + e) / (1 - e);
  return sameScale([path(`fastest is ${ratio.toFixed(1)} times the slowest`, C.map((p) => p[0]), C.map((p) => p[1])), dots("equal times apart", D), segs("lines to the centre of pull", D.map(([x, y]) => [0, 0, x, y]))]);
}
export function groundTrack(config, state) {
  const h = num(state, config, "h", 420), i = num(state, config, "i", 51.6) * RAD, e = num(state, config, "e", 0), n = int(state, config, "n", 3), a = RE + h, P = 2 * PI * Math.sqrt(a ** 3 / MU), w = -PI / 2, points = []; let last = null;
  for (let k = 0; k <= 240 * n; k++) { const t = (P * k) / 240, u = w + trueAnomaly((2 * PI * t) / P, e), lat = Math.asin(Math.sin(i) * Math.sin(u)) / RAD, raw = Math.atan2(Math.cos(i) * Math.sin(u), Math.cos(u)) / RAD - (360 * t) / 86164.1 + 90, lon = ((((raw + 180) % 360) + 360) % 360) - 180; points.push(last !== null && Math.abs(lon - last) > 180 ? { x: lon, y: lat, move: true } : { x: lon, y: lat }); last = lon; }
  const step = (360 * P) / 86164.1; return [{ label: `${(P / 60).toFixed(0)} min a round, each ${step.toFixed(0)}° further west${a * (1 - e) < RE + 100 ? " (but it would hit the ground)" : ""}`, points }, segs("equator", [[-180, 0, 180, 0]])];
}
export const speed = (r, a) => Math.sqrt(MU * (2 / r - 1 / a));
export function orbitSpeed(config, state) {
  const p = num(state, config, "hp", 200), q = num(state, config, "ha", 35800), r1 = RE + Math.min(p, q), r2 = RE + Math.max(p, q), a = (r1 + r2) / 2, e = (r2 - r1) / (r2 + r1), x = lin(0, 1, 300), v = x.map((t) => speed(a * (1 - e * Math.cos(eccentric(2 * PI * t, e))), a)), P = (2 * PI * Math.sqrt(a ** 3 / MU)) / 3600;
  return [path(`${v[0].toFixed(2)} km/s low, ${speed(r2, a).toFixed(2)} high, ${P.toFixed(1)} hours a round`, x, v), path("escape speed at the low point", [0, 1], [speed(r1, Infinity), speed(r1, Infinity)])];
}
/** Total price of a two-burn transfer to ratio R, inner circular speed = 1. */
export const hohmann = (R) => Math.sqrt((2 * R) / (1 + R)) - 1 + Math.sqrt(1 / R) * (1 - Math.sqrt(2 / (1 + R)));
/** The same by way of radius B, in three burns. */
export const detour = (R, B) => Math.sqrt((2 * B) / (1 + B)) - 1 + Math.abs(Math.sqrt((2 * R) / (B * (R + B))) - Math.sqrt(2 / (B * (1 + B)))) + Math.abs(Math.sqrt((2 * B) / (R * (R + B))) - Math.sqrt(1 / R));
export function transferCost(config, state) {
  const w = num(state, config, "way", 4), top = num(state, config, "top", 30), x = lin(1.01, top, 300);
  return [path("two burns", x, x.map(hohmann)), within(`three burns, out to ${w} times the goal first`, x, x.map((r) => detour(r, Math.max(1.0001, w * r))), 0, 0.65), path("just escaping", [1, top], [Math.SQRT2 - 1, Math.SQRT2 - 1])];
}
export function rocketBudget(config, state) {
  const I = num(state, config, "isp", 350), p = num(state, config, "pay", 3) / 100, s = num(state, config, "s", 6) / 100, need = num(state, config, "need", 9.4), ve = (I * G0) / 1000, R = 1 / (p + s * (1 - p)), x = lin(1, 40, 240), want = Math.exp(need / ve);
  return [path(`needs a ratio of ${want.toFixed(1)}`, x, x.map((r) => ve * Math.log(r))), dots(`this stage: ratio ${R.toFixed(1)}, ${(ve * Math.log(R)).toFixed(1)} km/s${ve * Math.log(R) >= need ? ", enough" : ", not enough"}`, [[Math.min(R, 40), ve * Math.log(Math.min(R, 40))]]), path("wanted", [1, 40], [need, need])];
}
/** Vacuum specific impulse of an ideal nozzle that ends at pressure p0 / N. */
export function idealIsp(T, M, g, N) { const v = Math.sqrt(((2 * g) / (g - 1)) * (8314.46 / M) * T * (1 - N ** (-(g - 1) / g))), Te = T * N ** (-(g - 1) / g); return (v + ((8314.46 / M) * Te) / v) / G0; }
export function engineIsp(config, state) {
  const T = num(state, config, "t", 3500), M = num(state, config, "m", 13.6), g = num(state, config, "g", 1.2), x = lin(0.5, 4.5, 200), top = Math.sqrt(((2 * g) / (g - 1)) * (8314.46 / M) * T) / G0;
  return [path(`${idealIsp(T, M, g, 1000).toFixed(0)} s at a ratio of 1000`, x, x.map((l) => idealIsp(T, M, g, 10 ** l))), path(`never more than ${top.toFixed(0)} s`, [0.5, 4.5], [top, top])];
}
/** Cargo share with n equal stages. */
export const stagedShare = (n, dv, isp, s) => { const r = Math.exp((dv * 1000) / n / isp / G0), l = (1 - s * r) / (r * (1 - s)); return l > 0 ? l ** n : 0; };
export function staging(config, state) {
  const I = num(state, config, "isp", 350), s = num(state, config, "s", 8) / 100, x = lin(1, 18, 300);
  return [1, 2, 3, 4].map((n) => { const at = 100 * stagedShare(n, 9.4, I, s); return within(`${n} stage${n > 1 ? "s" : ""}: ${at > 0 ? `${at.toPrecision(2)}% at 9.4` : "nothing at 9.4"}`, x, x.map((d) => { const v = stagedShare(n, d, I, s); return v > 0 ? log10(100 * v) : -9; }), -2, 1.5); });
}
/** Two-stage launch that always points along its path. Returns track and outcome. */
export function launch(twr, kick, up, pay) {
  const k = (1 - pay) / 0.97, m1p = 0.727 * k, m1d = 0.043 * k, m2p = 0.192 * k, m2d = 0.008 * k; let r = RE * 1e3, th = 0, vr = 0, vt = 0, m = 1, t = 0, stage = 1, left = m1p, kicked = false, coast = 0, note = ""; const P = [[0, 0]], R0 = r, mu = MU * 1e9, dt = 0.25, F1 = twr * G0; let aMax = 0;
  for (let i = 0; i < 6000; i++) {
    const h = r - R0, rho = h > 1.4e5 ? 0 : 1.225 * Math.exp(-h / 7800), v = Math.hypot(vr, vt), D = (0.5 * rho * v * v * 0.3 * 10.8) / 565000 / 1; let T = 0, I = 1;
    if (coast > 0) coast -= dt; else if (stage === 1) { const pa = rho / 1.225; I = 311 - 29 * pa; T = F1 * (I / 282); } else { I = 348; T = up * G0 * (1 - m1p - m1d); }
    if (!kicked && v > 60) { const s = kick * RAD; vt = v * Math.sin(s); vr = v * Math.cos(s); kicked = true; }
    const ux = v > 1 ? vt / v : 0, ur = v > 1 ? vr / v : 1, a = (T - (v > 1 ? D : 0)) / m; const ar = a * ur - mu / (r * r) + (vt * vt) / r, at = a * ux - (vr * vt) / r;
    vr += ar * dt; vt += at * dt; r += vr * dt; th += (vt / r) * dt; t += dt; if (T > 0) { const dm = (T / (I * G0)) * dt; m -= dm; left -= dm; }
    if (left <= 0 && stage === 1) { m -= m1d; stage = 2; left = m2p; coast = 4; } else if (left <= 0) { note = "out of fuel"; }
    aMax = Math.max(aMax, r - R0); if (i % 8 === 0) P.push([(th * R0) / 1e3, (r - R0) / 1e3]); if (r < R0) return { P, orbit: false, note: `hits the ground after ${(t / 60).toFixed(1)} min` };
    const E = (vr * vr + vt * vt) / 2 - mu / r, sma = -mu / (2 * E), L = r * vt, ecc = Math.sqrt(Math.max(0, 1 + (2 * E * L * L) / (mu * mu))), pe = sma > 0 ? (sma * (1 - ecc) - R0) / 1e3 : (((L * L) / mu / (1 + ecc)) - R0) / 1e3, ap = E < 0 ? (sma * (1 + ecc) - R0) / 1e3 : Infinity;
    if (stage === 2 && pe > 150) { P.push([(th * R0) / 1e3, (r - R0) / 1e3]); return { P, orbit: true, pe, ap, spare: left / m2p, t, note: `in orbit after ${(t / 60).toFixed(1)} min, ${pe.toFixed(0)} to ${ap === Infinity ? "∞" : ap.toFixed(0)} km` }; }
    if (note) { P.push([(th * R0) / 1e3, (r - R0) / 1e3]); return { P, orbit: false, note: `runs out of fuel at ${(v / 1000).toFixed(1)} km/s, ${((r - R0) / 1e3).toFixed(0)} km up: ${pe < 150 ? "its low point is too low" : "in orbit"}` }; }
  }
  return { P, orbit: false, note: "still climbing" };
}
export function launchPath(config, state) { const L = launch(num(state, config, "twr", 1.4), num(state, config, "kick", 2), num(state, config, "up", 0.85), num(state, config, "pay", 3) / 100); return [path(L.note, L.P.map((p) => p[0]), L.P.map((p) => p[1]))]; }
/** Hill's equations: position [up, ahead] in m after t seconds. */
export function hill(t, x0, y0, vx, vy, n) { const s = Math.sin(n * t), c = Math.cos(n * t); return [(4 - 3 * c) * x0 + (s / n) * vx + (2 / n) * (1 - c) * vy, 6 * (s - n * t) * x0 + y0 + (2 / n) * (c - 1) * vx + ((4 * s) / n - 3 * t) * vy]; }
export function rendezvous(config, state) {
  const v = ["x", "y", "vx", "vy"].map((k) => num(state, config, k, { x: 0, y: -2, vx: 0, vy: 0.3 }[k])), r = num(state, config, "n", 1.5), n = Math.sqrt(MU / (RE + 420) ** 3), P = (2 * PI) / n, pos = (t) => hill(t, v[0] * 1000, v[1] * 1000, v[2], v[3], n).map((q) => q / 1000), T = lin(0, r * P, 300).map(pos), one = pos(P);
  return [path(`after one round: ${Math.abs(one[1]).toFixed(1)} km ${one[1] < 0 ? "behind" : "ahead"}`, T.map((p) => p[1]), T.map((p) => p[0])), dots("the station", [[0, 0]]), dots("you, at the start", [[v[1], v[0]]])];
}
export function flyby(vp, vin, ang, turn) { const a = ang * RAD, t = turn * RAD, x = vin * Math.cos(a) - vp, y = vin * Math.sin(a); return { rel: Math.hypot(x, y), in: [vin * Math.cos(a), vin * Math.sin(a)], out: [vp + x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)] }; }
export function slingshot(config, state) {
  const vp = num(state, config, "vp", 13), vi = num(state, config, "vin", 10), F = flyby(vp, vi, num(state, config, "ang", 60), num(state, config, "turn", -90)), c = lin(0, 2 * PI, 120), o = Math.hypot(...F.out);
  return sameScale([segs("before", [[0, 0, ...F.in]]), segs(`after: ${o.toFixed(1)} km/s, ${o >= vi ? "gained" : "lost"} ${Math.abs(o - vi).toFixed(1)}`, [[0, 0, ...F.out]]), segs("the planet", [[0, 0, vp, 0]]), path("all you could leave with", c.map((t) => vp + F.rel * Math.cos(t)), c.map((t) => F.rel * Math.sin(t)))]);
}
/** Turning of the node and of perigee, degrees a day. */
export function j2Drift(h, e, inc) { const a = RE + h, n = Math.sqrt(MU / a ** 3), k = 1.5 * 1.08263e-3 * (RE / (a * (1 - e * e))) ** 2 * ((n * 86400) / RAD), c = Math.cos(inc * RAD); return [-k * c, (k / 2) * (5 * c * c - 1)]; }
export function nodeDrift(config, state) {
  const h = num(state, config, "h", 600), e = num(state, config, "e", 0), x = lin(0, 180, 181), D = x.map((i) => j2Drift(h, e, i)), k = j2Drift(h, e, 0)[0], c = 0.98565 / k, sun = Math.abs(c) <= 1 ? `follows the Sun at ${(Math.acos(c) / RAD).toFixed(1)}°` : "too high to follow the Sun";
  return [within(`node: ${sun}`, x, D.map((d) => d[0]), -10, 18), within("perigee: still at 63.4° and 116.6°", x, D.map((d) => d[1]), -10, 18), path("the Sun's own pace", [0, 180], [0.9856, 0.9856])];
}
const AIR_H = [100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900], AIR = [5.3e-7, 2.07e-9, 2.789e-10, 7.248e-11, 2.418e-11, 9.518e-12, 3.725e-12, 1.585e-12, 6.967e-13, 1.454e-13, 3.614e-14, 1.17e-14, 5.245e-15].map(log10);
/** Density of the upper air, kg/m³, for solar activity s = -1, 0 or 1. */
export const upperAir = (h, s) => 10 ** (table(AIR_H, AIR, h) + s * 0.6 * clamp((h - 150) / 350, 0, 1));
/** Days for a circular orbit to sink from h to 100 km, with its track [days, km]. */
export function decay(h, b, s) { const P = [[0, h]]; let t = 0, x = h; while (x > 100 && P.length < 5000) { const a = (RE + x) * 1e3, rate = ((upperAir(x, s) * 2.2) / b) * Math.sqrt(MU * 1e9 * a) * 86400 / 1e3, st = Math.min(1, x - 100 + 1e-9); t += st / rate; x -= st; P.push([t, x]); } return P; }
export function orbitDecay(config, state) {
  const h = num(state, config, "h", 420), b = num(state, config, "b", 100), sun = str(state, config, "sun", "medium"), P = decay(h, b, sun === "quiet" ? -1 : sun === "active" ? 1 : 0), d = P.at(-1)[0], say = d < 60 ? `${d.toPrecision(2)} days` : d < 730 ? `${(d / 30.44).toPrecision(2)} months` : `${(d / 365.25).toPrecision(2)} years`;
  return [path(`down after ${say}`, P.map((p) => p[0] / 365.25), P.map((p) => p[1]))];
}

// --- The Tiny CPU -----------------------------------------------------------

/** Longest run a carry travels when adding a and b (arrays of bits, low first). */
export function carryRun(a, b) { let best = 0, run = 0; for (let i = 0; i < a.length; i++) { if (a[i] & b[i]) run = 1; else if ((a[i] ^ b[i]) && run) run++; else run = 0; best = Math.max(best, run); } return best; }
export function carryChain(config, state) {
  const worst = str(state, config, "kind", "random").startsWith("worst"), top = int(state, config, "top", 64), n = int(state, config, "trials", 300), r = rng(11), W = range(top - 3, (i) => i + 4), mean = W.map((w) => { if (worst) return w; let s = 0; for (let k = 0; k < n; k++) s += carryRun(range(w, () => (r() < 0.5 ? 1 : 0)), range(w, () => (r() < 0.5 ? 1 : 0))); return s / n; });
  return [path(worst ? `worst case: all ${top} bits` : `random numbers: ${mean.at(-1).toFixed(1)} bits at a width of ${top}`, W, mean), path("log₂ of the width", W, W.map(Math.log2))];
}
export function clockPath(config, state) {
  const m = num(state, config, "mem", 10), g = num(state, config, "gate", 1), S = [["fetch", m], ["decode and read registers", 4 * g], ["add", 18 * g], ["read memory", m], ["choose and store", 3 * g]], pipe = str(state, config, "style", "one").startsWith("pipe"), worst = Math.max(...S.map((s) => s[1])) + 2 * g, all = S.reduce((a, s) => a + s[1], 0); let t = 0; const L = [];
  S.forEach(([, d], i) => { const a = pipe ? 0 : t; t = a + d; L.push([i, a, i + 1, t]); }); const T = pipe ? worst : all, f = 1000 / T, slow = S.reduce((a, s) => (s[1] > a[1] ? s : a))[0];
  return [segs(`${f >= 1000 ? `${(f / 1000).toPrecision(3)} GHz` : `${f.toPrecision(3)} MHz`}${pipe ? `, set by "${slow}"` : ""}`, L), path("one tick", [0, 5], [T, T])];
}
const PROGRAMS = {
  "Fibonacci": "6200 6401 6CFF 9380 0650 C009 3290 34D8 A003 9580 F000",
  "13 × 11": "620D 640B 6600 6CFF 5480 C007 A008 06C8 0248 3090 B00C A004 9780 F000",
  "primes to 60": "6CFF 6202 6A3C 6402 1088 B00C 3648 16D0 B00D C007 7401 A004 9380 7201 1068 C011 A003 F000",
  "sort 8 numbers": "6210 644D 6E18 9440 745B 7201 1078 B009 A003 6210 6A00 6E17 8440 7201 8640 10D0 C016 9440 72FF 9640 7201 6A01 1078 B019 A00C 3B68 B01C A009 6CFF 6210 6E18 8440 9580 7201 1078 B025 A01F F000",
  "squares by calling": "6CFF 6205 DE08 9580 620C DE08 9580 F000 3648 6400 0488 76FF B00E A00A E1C0",
};
/** Run a Tiny program; trace holds [pc, registers] before each instruction. */
export function runTiny(code, limit = 20000) {
  const reg = new Array(8).fill(0), mem = new Array(256).fill(0), out = [], trace = []; let pc = 0, z = 0, c = 0;
  for (let k = 0; k < limit; k++) {
    const w = code[pc] ?? 0xf000, op = w >> 12, d = (w >> 9) & 7, a = (w >> 6) & 7, b = (w >> 3) & 7, n = w & 255; trace.push([pc, reg.slice()]); if (op === 15) break; pc = (pc + 1) & 255;
    if (op <= 5 || op === 7) { const x = op === 7 ? reg[d] : reg[a], y = op === 7 ? n : reg[b]; let t; if (op === 0 || op === 7) t = x + y; else if (op === 1) t = x + (y ^ 255) + 1; else if (op === 5) t = (x >> 1) | ((x & 1) << 8); else t = [x & y, x | y, x ^ y][op - 2] | ((x + y) & 256); reg[d] = t & 255; z = reg[d] === 0 ? 1 : 0; c = t >> 8; }
    else if (op === 6) reg[d] = n; else if (op === 8) reg[d] = mem[reg[a]]; else if (op === 9) { mem[reg[a]] = reg[d]; if (reg[a] === 255) out.push(reg[d]); }
    else if (op === 13) { reg[d] = pc; pc = n; } else if (op === 14) pc = reg[a]; else if (op === 10 || (op === 11 && z) || (op === 12 && c)) pc = n;
  }
  return { out, trace };
}
export const tinyProgram = (name) => (PROGRAMS[name] ?? PROGRAMS.Fibonacci).split(" ").map((w) => parseInt(w, 16));
export function cpuTrace(config, state) {
  const R = runTiny(tinyProgram(str(state, config, "prog", "Fibonacci"))), show = str(state, config, "show", "r2"), n = int(state, config, "n", 80), last = R.trace.length - 1, from = Math.min(int(state, config, "from", 0), Math.max(0, last - 5)), T = R.trace.slice(from, from + n + 1), v = T.map(([pc, r]) => (show.startsWith("p") ? pc : r[Number(show[1])])), points = [];
  v.forEach((y, i) => { if (i) points.push({ x: from + i, y: v[i - 1] }); points.push({ x: from + i, y }); });
  return [{ label: `${show}; the program prints ${R.out.slice(0, 6).join(", ")}${R.out.length > 6 ? ", ..." : ""} and stops after ${last}`, points }];
}
