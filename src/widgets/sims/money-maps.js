// src/widgets/sims/money-maps.js
//
// Simulators for personal finance in Canada and for maps.
// Pure functions (config, state) -> PlotSeries[]. Tax figures are for 2026 (federal and Ontario), without the smaller credits.

import { num, str } from "./util.js";
import { range, lin, sum, mean, clamp, int, seeded, fig, path, curve, segs, marks, boxes, strokes, ring, keep } from "./plot-kit.js";

const { sin, cos, tan, sqrt, log, log10, exp, PI, abs, floor, ceil, min, max, round, asin, acos, atan2, hypot } = Math;
const yes = (s, c, k, d = "no") => str(s, c, k, d) === "yes";
const RAD = PI / 180, R_EARTH = 6371;
const money = (v) => { const r = abs(v) < 1000 ? round(v) : round(v / 10) * 10; return String(r).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };

// --- Money ------------------------------------------------------------------

export function budgetYear(config, state) {
  const w = num(state, config, "w", 4000), l = num(state, config, "l", 1700), t = num(state, config, "t", 9000), s = num(state, config, "s", 4000), o = num(state, config, "o", 6000), first = str(state, config, "p", "work");
  const P = [[0, s]]; let c = s, work = 0, low = s, lowAt = 0;
  for (let m = 1; m <= 24; m++) { const term = floor((m - 1) / 4), on = (term % 2 === 0) === (first === "work"); if (on) { c += w; work++; } else if ((m - 1) % 4 === 0) { c += o - t; P.push([m - 1, c]); if (c < low) { low = c; lowAt = m - 1; } } c -= l; P.push([m, c]); if (c < low) { low = c; lowAt = m; } }
  const need = (3 * (t - o) + 24 * l) / 12;
  return [strokes(`after two years: ${money(c)} dollars`, [P]), marks(low < 0 ? `lowest: ${money(-low)} short in month ${lowAt}` : `lowest: ${money(low)} in month ${lowAt}`, [[lowAt, low]], 0.35, max(1, ...P.map((p) => abs(p[1]))) * 0.03), segs(`to come out even you would need ${money(need)} a month in co-op`, [[0, 0, 24, 0]])];
}
export const FED = [[0, 58523, 0.14], [58523, 117045, 0.205], [117045, 181440, 0.26], [181440, 258482, 0.29], [258482, Infinity, 0.33]];
export const ONT = [[0, 53891, 0.0505], [53891, 107785, 0.0915], [107785, 150000, 0.1116], [150000, 220000, 0.1216], [220000, Infinity, 0.1316]];
export const steps = (x, S) => sum(S.map(([a, b, r]) => max(0, min(x, b) - a) * r));
const HEALTH = [[20000, 0, 0.06, 300], [36000, 300, 0.06, 450], [48000, 450, 0.25, 600], [72000, 600, 0.25, 750], [200000, 750, 0.25, 900]];
export const healthPremium = (x) => { let v = 0; for (const [a, base, r, cap] of HEALTH) if (x > a) v = min(cap, base + r * (x - a)); return v; };
export const payroll = (e) => ({ cpp: max(0, min(e, 74600) - 3500) * 0.0595, ei: min(e, 68900) * 0.0163 });
/** Income tax 2026 on a wage e in Ontario, with deductions and federal tuition credits used. */
export function incomeTax(e, ded = 0, tuition = 0) {
  const x = max(0, e - ded), { cpp, ei } = payroll(e), extra = min(1501, e) + cpp + ei, bpa = 16452 - (1623 * clamp((x - 181440) / 77042, 0, 1));
  const fed = max(0, steps(x, FED) - 0.14 * (bpa + extra + tuition)), basic = max(0, steps(x, ONT) - 0.0505 * (12989 + cpp + ei));
  const sur = 0.2 * max(0, basic - 5818) + 0.36 * max(0, basic - 7446), red = min(basic + sur, max(0, 2 * 300 - basic - sur));
  return { fed, ont: basic + sur - red + healthPremium(x), cpp, ei };
}
export const taxAll = (e, d = 0, t = 0) => { const q = incomeTax(e, d, t); return q.fed + q.ont; };
export function taxSteps(config, state) {
  const i = num(state, config, "i", 40), r = min(i, num(state, config, "r", 0)), t = num(state, config, "t", 0), show = str(state, config, "s", "tax"), x = lin(0, 250, 251), T = (q) => taxAll(q * 1000, min(q, r) * 1000, t * 1000) / 1000, v = T(i), P = payroll(i * 1000), avg = i ? (100 * v) / i : 0, mar = 100 * (T(i + 1) - T(i)), kept = i - v - (P.cpp + P.ei) / 1000;
  if (show === "rates (%)") return [curve(`from the next dollar: ${mar.toFixed(0)}%`, x, (q) => 100 * (T(q + 1) - T(q))), curve(`of all: ${avg.toFixed(1)}%`, x, (q) => (q ? (100 * T(q)) / q : 0)), segs(`you, at ${money(i * 1000)}`, [[i, 0, i, 55]])];
  if (show === "what is left") return [curve("left after tax, CPP and EI", x, (q) => { const p = payroll(q * 1000); return q - T(q) - (p.cpp + p.ei) / 1000; }), curve("earned", x, (q) => q), marks(`${money(kept * 1000)} dollars, ${money((kept * 1000) / 12)} a month`, [[i, kept]], 3, 4)];
  const Q = incomeTax(i * 1000, r * 1000, t * 1000), saved = taxAll(i * 1000) - v * 1000;
  return [curve("federal and Ontario", x, T), curve("federal alone", x, (q) => incomeTax(q * 1000, min(q, r) * 1000, t * 1000).fed / 1000), marks(`${money(v * 1000)} dollars, ${avg.toFixed(1)}% of all, ${mar.toFixed(0)}% of the next dollar${saved > 1 ? `. ${money(saved)} saved` : ""}`, [[i, v]], 3, 2)];
}
/** Quarterly benefit for one adult, July 2026 to June 2027, a rough shape: at most 679. */
export const groceries = (x) => max(0, 445 + clamp(0.02 * (x - 11500), 0, 234) - 0.05 * max(0, x - 46500));
export function refundGuess(config, state) {
  const e = num(state, config, "e", 14000), m = int(state, config, "m", 4), t = num(state, config, "t", 9000), c = num(state, config, "c", 0), old = yes(state, config, "a", "yes"), held = (m / 12) * taxAll((e * 12) / m), bare = taxAll(e), used = min(t + c, incomeTax(e).fed / 0.14), due = bare - 0.14 * used, back = held - due, ben = old ? groceries(e) : 0;
  return [boxes("a guess, without the smaller credits", [held, due, max(0, back), ben].map((v, i) => [i + 0.7, 0, 0.6, v])), segs(back >= 0 ? `refund about ${money(back)} dollars, benefit up to ${money(ben)}` : `still to pay: about ${money(-back)} dollars`, [[0.5, max(0, back), 4.5, max(0, back)]]), segs(`tuition used now: ${money(used)}. Carried forward: ${money(t + c - used)}`, [[0.5, 0, 4.5, 0]])];
}
export function threeBoxes(config, state) {
  const m = num(state, config, "m", 3000), n = num(state, config, "n", 19) / 100, l = num(state, config, "l", 30) / 100, r = num(state, config, "r", 5) / 100, y = int(state, config, "y", 30), G = (q) => (r ? (((1 + r) ** q - 1) / r) * (1 + r) : q) * m, A = [G(y) * (1 - n), G(y) * (1 - l), G(y)], x = lin(0, y, 60), w = abs(n - l) < 0.005 ? "the same as the RRSP" : n < l ? "beats the RRSP: tax is low now" : "behind the RRSP: tax is high now";
  return [curve(`TFSA: ${money(A[0])}, ${w}`, x, (q) => G(q) * (1 - n)), curve(`RRSP: ${money(A[1])}`, x, (q) => G(q) * (1 - l)), curve(`FHSA, spent on a home: ${money(A[2])}`, x, G)];
}
export function cardRun(b, rate, pay, minimum) { const L = [[0, b]]; let paid = 0, m = 0; while (b > 0.005 && m < 600) { const i = (b * rate) / 1200, p = min(b + i, minimum ? max(10, 0.03 * b) : pay); b += i - p; paid += p; m++; L.push([m, b]); if (b > 1e6) break; } return { L, paid, m, done: b <= 0.005 }; }
export function cardDebt(config, state) {
  const b = num(state, config, "b", 2000), r = num(state, config, "r", 20.5), p = num(state, config, "p", 60), q = str(state, config, "m", "the same each month") === "only the minimum", A = cardRun(b, r, p, q), B = cardRun(b, r, 2 * p, false), T = A.done ? A.m : 120, S = A.L.filter((v) => v[0] <= T), when = (m) => (m < 24 ? `${m} months` : `${fig(m / 12)} years`);
  return keep([strokes(A.done ? `gone after ${when(A.m)}, ${money(A.paid - b)} dollars of interest` : `never gone: interest alone is ${money((b * r) / 1200)} a month`, [S]), B.done ? strokes(`${money(2 * p)} a month: ${when(B.m)}, ${money(B.paid - b)} of interest`, [B.L.filter((v) => v[0] <= T)]) : null]);
}
/** Three debts; the least on each (interest plus 1%), the rest on one after the other. */
export function debtRun(D, pay, order) { let d = D.map(([b, r]) => ({ b, r })).filter((q) => q.b > 0), cost = 0; const L = [[0, sum(d.map((q) => q.b))]], first = []; for (let m = 1; m <= 360 && d.length; m++) { let left = pay; d.forEach((q) => { const i = (q.b * q.r) / 1200; q.b += i; cost += i; }); d.forEach((q) => { const p = min(q.b, q.b * (q.r / 1200 + 0.01), left); q.b -= p; left -= p; }); const o = [...d].sort(order === "dearest first" ? (a, b) => b.r - a.r : (a, b) => a.b - b.b); for (const q of o) { const p = min(q.b, left); q.b -= p; left -= p; } const n = d.length; d = d.filter((q) => q.b > 0.005); if (d.length < n) first.push(m); L.push([m, sum(d.map((q) => q.b))]); } return { L, cost, done: !d.length, first }; }
export function debtOrder(config, state) {
  const D = [[num(state, config, "a", 3000), 21], [num(state, config, "b", 6000), 8], [num(state, config, "c", 900), 12]], p = num(state, config, "p", 400), o = str(state, config, "o", "dearest first"), other = o === "dearest first" ? "smallest first" : "dearest first", A = debtRun(D, p, o), B = debtRun(D, p, other), T = (q, n) => (q.done ? `${n}: free after ${q.L.at(-1)[0]} months, ${money(q.cost)} of interest${q.first.length > 1 ? `, first one gone in month ${q.first[0]}` : ""}` : `${n}: not enough to get free in 30 years`);
  return [strokes(T(A, o), [A.L]), strokes(T(B, other), [B.L])];
}

// --- Maps -------------------------------------------------------------------

export const mercY = (lat) => log(tan(PI / 4 + (clamp(lat, -89, 89) * RAD) / 2)) / RAD;
export function project(p, lon, lat) {
  const f = clamp(lat, -90, 90) * RAD;
  if (p === "Mercator") return [lon, mercY(lat)];
  if (p === "equal area (cylinder)") return [lon, sin(f) / RAD];
  if (p === "sinusoidal") return [lon * cos(f), lat];
  if (p === "Mollweide") { let t = f; for (let i = 0; i < 30; i++) { const c = 2 + 2 * cos(2 * t); if (c < 1e-9) break; t -= (2 * t + sin(2 * t) - PI * sin(f)) / c; } return [((2 * sqrt(2)) / PI) * lon * cos(t), (sqrt(2) * sin(t)) / RAD]; }
  return [lon, lat];
}
/** Point at bearing b (radians) and angular distance a (radians) from lon, lat. */
export function go(lon, lat, b, a) { const f = lat * RAD, s = asin(sin(f) * cos(a) + cos(f) * sin(a) * cos(b)); return [lon + atan2(sin(b) * sin(a) * cos(f), cos(a) - sin(f) * sin(s)) / RAD, s / RAD]; }
const areaOf = (P) => abs(sum(P.map((a, i) => { const b = P[(i + 1) % P.length]; return a[0] * b[1] - b[0] * a[1]; }))) / 2;
export function tissotCircles(config, state) {
  const p = str(state, config, "p", "Mercator"), every = num(state, config, "s", 30), a = num(state, config, "r", 700) / R_EARTH, top = p === "Mercator" ? 80 : 90;
  const circle = (lo, la) => range(37, (i) => { const [x, y] = go(lo, la, (i / 36) * 2 * PI, a); return project(p, x, y); });
  const lats = range(13, (i) => (i - 6) * every).filter((q) => abs(q) + a / RAD < min(top, 86)), lons = range(25, (i) => (i - 12) * every).filter((q) => abs(q) + every / 2 <= 180);
  const C = lats.flatMap((la) => lons.map((lo) => circle(lo, la))), hi = max(...lats), A = areaOf(circle(0, hi)) / areaOf(circle(0, 0)), Q = circle(0, hi), wd = (max(...Q.map((q) => q[0])) - min(...Q.map((q) => q[0]))) / (max(...Q.map((q) => q[1])) - min(...Q.map((q) => q[1])));
  const grid = [...range(7, (i) => (i - 3) * 60).map((lo) => range(41, (i) => project(p, lo, -top + (i * top) / 20))), ...range(7, (i) => (i - 3) * 30).filter((q) => abs(q) <= top).map((la) => range(41, (i) => project(p, -180 + i * 9, la)))];
  return [strokes("degrees, every 60 and 30", grid), strokes(`equal circles of ${fig(a * R_EARTH)} km. At ${hi} degrees: ${abs(A - 1) < 0.04 ? "same area" : `${fig(A)} times the area`}, ${abs(wd - 1) < 0.1 ? "still round" : `${fig(wd)} times as wide as high`}`, C)];
}
const LANDS = { Greenland: [2.17, 12, 72], Canada: [9.98, 17, 62], Africa: [30.4, 36, 1], Brazil: [8.52, 19, -14], Finland: [0.338, 5, 65] };
export function mercFactor(lat, half) { const u = lin(-1, 1, 41), W = u.map((q) => cos((q * PI) / 2.2)), V = u.map((q) => 1 / cos(clamp(lat + q * half, -84, 84) * RAD) ** 2); return sum(V.map((v, i) => v * W[i])) / sum(W); }
export function mercatorSize(config, state) {
  const c = str(state, config, "c", "Greenland"), l = num(state, config, "l", 72), [A, h, home] = LANDS[c], f = (q) => A * mercFactor(q, h), af = 30.4 * mercFactor(1, 36), v = f(l);
  return [curve(`${c} on the Mercator map`, lin(0, 80, 81), f), segs(`true size: ${fig(A, 3)} million km²`, [[0, A, 80, A]]), marks(`middle at ${l}: ${fig(v / A)} times too large${c === "Africa" ? "" : `, looks as large as ${fig(v / af)} Africas. Truly ${fig(A / 30.4)}`}`, [[l, v]], 1.2, f(80) * 0.02), segs(`where it lies: about ${abs(home)} degrees ${home < 0 ? "south" : "north"}`, [[abs(home), 0, abs(home), f(80)]])];
}
const TOWNS = { Tokyo: [139.7, 35.7], London: [-0.1, 51.5], Sydney: [151.2, -33.9], Delhi: [77.2, 28.6], Vancouver: [-123.1, 49.3] }, TORONTO = [-79.4, 43.7];
export function greatCircle(config, state) {
  const n = str(state, config, "a", "Tokyo"), m = str(state, config, "m", "Mercator") === "Mercator", v = ([lo, la]) => [cos(la * RAD) * cos(lo * RAD), cos(la * RAD) * sin(lo * RAD), sin(la * RAD)], A = v(TORONTO), B = v(TOWNS[n]), w = acos(clamp(sum(A.map((q, i) => q * B[i])), -1, 1)), Y = (la) => (m ? mercY(la) : la);
  let last = TORONTO[0]; const P = range(121, (i) => { const t = i / 120, a = sin((1 - t) * w) / sin(w), b = sin(t * w) / sin(w), [x, y, z] = A.map((q, k) => a * q + b * B[k]); let lo = atan2(y, x) / RAD; while (lo - last > 180) lo -= 360; while (last - lo > 180) lo += 360; last = lo; return [lo, asin(clamp(z, -1, 1)) / RAD]; });
  let end = TOWNS[n][0]; while (end - TORONTO[0] > 180) end -= 360; const y0 = mercY(TORONTO[1]), y1 = mercY(TOWNS[n][1]), rh = range(61, (i) => { const y = y0 + ((y1 - y0) * i) / 60; return [TORONTO[0] + ((end - TORONTO[0]) * i) / 60, atan2(Math.sinh(y * RAD), 1) / RAD]; });
  let rl = 0; for (let i = 1; i < rh.length; i++) rl += R_EARTH * RAD * hypot(rh[i][1] - rh[i - 1][1], (rh[i][0] - rh[i - 1][0]) * cos(((rh[i][1] + rh[i - 1][1]) / 2) * RAD));
  const far = P.reduce((a, q) => (q[1] > a[1] ? q : a)), draw = (S) => S.map(([x, y]) => [x, Y(y)]);
  return [strokes(`shortest: ${fig(w * R_EARTH, 3)} km, up to ${far[1].toFixed(0)}° north`, [draw(P)]), strokes(`same compass course all the way: ${fig(rl, 3)} km`, [draw(rh)]), marks(`Toronto and ${n}`, [[TORONTO[0], Y(TORONTO[1])], [end, Y(TOWNS[n][1])]], 2, 2)];
}
export function degreeSize(config, state) { const l = num(state, config, "l", 43), n = int(state, config, "n", 4), E = (q) => 111.32 * cos(q * RAD), m = 1000 * 10 ** -n, t = (v) => (v >= 1000 ? `${fig(v / 1000)} km` : v >= 1 ? `${fig(v)} m` : `${fig(v * 100)} cm`); return [curve("a degree of longitude", lin(0, 90, 91), E), segs("a degree of latitude", [[0, 111.2, 90, 111.2]]), marks(`${E(l).toFixed(0)} km. With ${n} decimal${n === 1 ? "" : "s"}: ${t(111.2 * m)} north, ${t(E(l) * m)} east`, [[l, E(l)]], 1.5, 2.5)]; }
export function utmRef(config, state) {
  const e = num(state, config, "e", 536800), n = num(state, config, "n", 4813400), f = int(state, config, "f", 6), s = { 4: 1000, 6: 100, 8: 10 }[f], k = f / 2, part = (v) => String(floor((v % 100000) / s)).padStart(k, "0"), x0 = floor(e / s) * s, y0 = floor(n / s) * s;
  return [segs("lines on the map, 1 km", [...range(8, (i) => [533 + i, 4809, 533 + i, 4817]), ...range(9, (i) => [533, 4809 + i, 540, 4809 + i])]), boxes(`${part(e)} ${part(n)}: a square of ${s === 1000 ? "1 km" : `${s} m`}`, [[x0 / 1000, y0 / 1000, max(s, 40) / 1000, max(s, 40) / 1000]]), marks(`right to ${String(floor(e / 1000) % 100).padStart(2, "0")}, then up to ${String(floor(n / 1000) % 100).padStart(2, "0")}`, [[floor(e / 1000), floor(n / 1000)]], 0.06, 0.07)];
}
/** Least squares for lines a·x + b·y (+ clock) = d. Null if too few. */
export function solveFix(L, clock) { const k = clock ? 3 : 2; if (L.length < k) return null; const M = range(k, () => Array(k + 1).fill(0)); for (const [a, b, d] of L) { const r = [a, b, 1].slice(0, k); r.forEach((q, i) => { r.forEach((p, j) => (M[i][j] += q * p)); M[i][k] += q * d; }); } for (let i = 0; i < k; i++) { let p = i; for (let j = i; j < k; j++) if (abs(M[j][i]) > abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; if (abs(M[i][i]) < 1e-9) return null; for (let j = 0; j < k; j++) if (j !== i) { const f = M[j][i] / M[i][i]; M[j] = M[j].map((v, c) => v - f * M[i][c]); } } return M.map((r, i) => r[k] / r[i]); }
export function gpsFix(config, state) {
  const n = int(state, config, "n", 3), e = num(state, config, "e", 0), r = num(state, config, "r", 10), k = yes(state, config, "k"), rnd = seeded(7), L = range(n, (i) => { const a = 0.5 + i * 2.4, g = sqrt(-2 * log(max(1e-9, rnd()))) * cos(2 * PI * rnd()); return [cos(a), sin(a), e * 0.2998 + g * r]; }), S = solveFix(L, k), W = 300;
  const lines = L.map(([a, b, d]) => [a * d - b * W, b * d + a * W, a * d + b * W, b * d - a * W]), off = S ? hypot(S[0], S[1]) : 0;
  return keep([segs("one line from each satellite", lines), marks("where you are", [[0, 0]], 7, 7), S ? marks(`where it says you are: ${fig(off)} m out${k ? `. Clock found: ${fig(S[2] / 0.2998)} ns wrong` : ""}`, [[S[0], S[1]]], 7, 7) : segs("too few satellites: one more, please", [[-20, -20, 20, 20]])]);
}
export function landHeight(k, x) { if (k === "drumlins") return 330 + 25 * max(0, sin(x * 2.1)) ** 1.5 + 12 * max(0, sin(x * 3.7 + 1)) + 0.8 * x; if (k === "the Escarpment") return 200 + 6 * x + 95 / (1 + exp(-(x - 5.2) * 5)) + 18 * exp(-((x - 7.5) ** 2) / 0.6) + 3 * sin(x * 4); if (k === "river valley") return 310 - 62 * exp(-((x - 4.6) ** 2) / 1.1) + 5 * sin(x * 1.7); return 280 + 45 * sin(x * 0.9 + 0.5) + 28 * sin(x * 1.9) + 9 * sin(x * 4.3); }
export function profileCut(config, state) {
  const k = str(state, config, "k", "the Escarpment"), i = num(state, config, "i", 10), s = num(state, config, "s", 1), H = (x) => landHeight(k, x), X = lin(0, 10, 401), h = X.map(H), lo = min(...h), hi = max(...h), T = [];
  for (let j = 1; j < X.length; j++) { const a = floor(h[j - 1] / i), b = floor(h[j] / i); if (a !== b) T.push([X[j], lo - (hi - lo) * 0.16, X[j], lo - (hi - lo) * 0.06]); }
  const eye = H(s) + 1.7, seen = new Set(); for (const d of [1, -1]) { let best = -Infinity; const J = X.map((x, j) => j).filter((j) => (X[j] - s) * d > 0.02); if (d < 0) J.reverse(); for (const j of J) { const D = abs(X[j] - s), a = (h[j] - (D * D) / 12.7 - eye) / D; if (a >= best) { best = a; seen.add(j); } } }
  const S = []; let run = []; X.forEach((x, j) => { if (seen.has(j)) run.push([x, h[j]]); else { if (run.length > 1) S.push(run); run = []; } }); if (run.length > 1) S.push(run);
  let g = 0; for (let j = 4; j < X.length; j++) g = max(g, abs(h[j] - h[j - 4]) / ((X[j] - X[j - 4]) * 10));
  return keep([path(`the land, ${fig(hi - lo)} m from lowest to highest`, X, h), S.length ? strokes(`you can see ${((100 * seen.size) / X.length).toFixed(0)}% of it`, S) : null, segs(`${T.length} lines on the map. Steepest: ${fig(g)}%`, T), marks("you", [[s, H(s)]], 0.08, (hi - lo) * 0.025)]);
}
export function townPeople(seed, n = 400) { const r = seeded(100 + seed), g = () => sqrt(-2 * log(max(1e-9, r()))) * cos(2 * PI * r()), C = range(5, () => [0.6 + 3.8 * r(), 0.6 + 3.8 * r(), 0.25 + 0.35 * r()]); return { C, P: range(n, () => { if (r() < 0.2) return [5 * r(), 5 * r()]; const [x, y, s] = C[floor(r() * 5)]; return [clamp(x + g() * s, 0, 5), clamp(y + g() * s, 0, 5)]; }) }; }
export function stopBuffer(config, state) {
  const s = int(state, config, "s", 6), R = num(state, config, "r", 400) / 1000, how = str(state, config, "p", "at random"), { P } = townPeople(int(state, config, "seed", 1)), r = seeded(55 + int(state, config, "seed", 1)); let S;
  if (how === "on a grid") { const c = ceil(sqrt(s)), rows = ceil(s / c); S = range(s, (i) => [(5 * ((i % c) + 0.5)) / c, (5 * (floor(i / c) + 0.5)) / rows]); }
  else if (how === "where people live") { S = []; let left = P; for (let i = 0; i < s; i++) { let best = P[0], b = -1; for (const p of P) { const n = left.filter((q) => hypot(p[0] - q[0], p[1] - q[1]) <= R).length; if (n > b) { b = n; best = p; } } S.push(best); left = left.filter((q) => hypot(best[0] - q[0], best[1] - q[1]) > R); } }
  else S = range(s, () => [5 * r(), 5 * r()]);
  const inn = P.filter((p) => S.some((q) => hypot(p[0] - q[0], p[1] - q[1]) <= R)), out = P.filter((p) => !inn.includes(p)), pc = (100 * inn.length) / P.length;
  return keep([strokes(`${fig(R * 1000)} m round ${s} stop${s > 1 ? "s" : ""}`, S.map((q) => ring(q[0], q[1], R))), inn.length ? marks(`${pc.toFixed(0)}% have a stop`, inn, 0.03, 0.03) : null, out.length ? marks(`${(100 - pc).toFixed(0)}% have none`, out, 0.03, 0.03) : null]);
}
export const idw = (x, S, p) => { let a = 0, b = 0; for (const [q, v] of S) { const d = abs(x - q); if (d < 1e-9) return v; const w = d ** -p; a += w * v; b += w; } return a / b; };
export function idwRain(config, state) { const p = num(state, config, "p", 2), n = int(state, config, "n", 6), x = num(state, config, "x", 42), r = seeded(200 + int(state, config, "seed", 1)), S = range(n, (i) => [(100 * (i + 0.15 + 0.7 * r())) / n, 2 + 28 * r()]), v = idw(x, S, p), near = S.reduce((a, q) => (abs(q[0] - x) < abs(a[0] - x) ? q : a)); return [curve("reckoned in between", lin(0, 100, 201), (q) => idw(q, S, p)), marks("stations", S, 1.2, 0.6), marks(`here: about ${fig(v)} mm. The nearest station says ${fig(near[1])}`, [[x, v]], 1.2, 0.6)]; }

const W = 10, H = 5, NB = range(50, (i) => { const x = i % W, y = floor(i / W); return [x > 0 && i - 1, x < W - 1 && i + 1, y > 0 && i - W, y < H - 1 && i + W].filter((q) => q !== false); });
const joined = (D, d) => { const C = range(50, (i) => i).filter((i) => D[i] === d), seen = new Set([C[0]]), Q = [C[0]]; while (Q.length) for (const j of NB[Q.pop()]) if (D[j] === d && !seen.has(j)) { seen.add(j); Q.push(j); } return seen.size === C.length; };
export function voters(share, how, seed) { const r = seeded(300 + seed), key = range(50, (i) => (how === "mixed" ? r() : hypot(i % W, floor(i / W) * 1.2) / 8 + r() * 0.25)), o = range(50, (i) => i).sort((a, b) => key[a] - key[b]), B = Array(50).fill(0); o.slice(0, round(share / 2)).forEach((i) => (B[i] = 1)); return B; }
/** Swap squares between neighbouring districts, all kept in one piece, to win as many as possible for blue. */
export function slyLines(B, seed) { const r = seeded(400 + seed), D = range(50, (i) => floor((i % W) / 2)), score = () => { const n = Array(5).fill(0); D.forEach((d, i) => (n[d] += B[i])); return sum(n.map((q) => (q >= 6 ? 40 - 2 * (q - 6) : 0.5 * q * q))); }; let s = score(), best = s, keepD = [...D]; for (let t = 0; t < 14000; t++) { const a = floor(r() * 50), N = NB[a].filter((j) => D[j] !== D[a]); if (!N.length) continue; const db = D[N[floor(r() * N.length)]], da = D[a], C = range(50, (i) => i).filter((j) => D[j] === db && j !== a && NB[j].some((q) => D[q] === da)); if (!C.length) continue; const b = C[floor(r() * C.length)]; D[a] = db; D[b] = da; const q = score(); if ((q >= s || r() < exp((q - s) / (6 * (1 - t / 14000) + 0.05))) && joined(D, da) && joined(D, db)) { s = q; if (s > best) { best = s; keepD = [...D]; } } else { D[a] = da; D[b] = db; } } return keepD; }
export function lineDraw(config, state) {
  const seed = int(state, config, "seed", 1), B = voters(num(state, config, "v", 40), str(state, config, "m", "in one quarter"), seed), d = str(state, config, "d", "across"), D = d === "along" ? range(50, (i) => floor(i / W)) : d === "across" ? range(50, (i) => floor((i % W) / 2)) : slyLines(B, seed), n = Array(5).fill(0); D.forEach((q, i) => (n[q] += B[i]));
  const won = n.filter((q) => q > 5).length, tie = n.filter((q) => q === 5).length, E = [[0, 0, W, 0], [0, H, W, H], [0, 0, 0, H], [W, 0, W, H]]; range(50, (i) => i).forEach((i) => { const x = i % W, y = floor(i / W); if (x < W - 1 && D[i] !== D[i + 1]) E.push([x + 1, y, x + 1, y + 1]); if (y < H - 1 && D[i] !== D[i + W]) E.push([x, y + 1, x + 1, y + 1]); });
  const cell = (v) => range(50, (i) => i).filter((i) => B[i] === v).map((i) => [(i % W) + 0.15, floor(i / W) + 0.15, 0.7, 0.7]), t = sum(B);
  return keep([boxes(`blue: ${2 * t}% of the votes`, cell(1)), boxes("the others", cell(0)), strokes(`5 districts: blue wins ${won}${tie ? `, ${tie} tied` : ""}. Votes in each: ${n.join(", ")}`, E.map(([a, b, c, e]) => [[a, b], [c, e]]))]);
}
/** Upper borders of k classes by equal steps, equal counts, or least spread inside (Jenks). */
export function breaks(V, k, how) { const v = [...V].sort((a, b) => a - b), n = v.length; if (how === "equal steps") return range(k, (i) => v[0] + ((v[n - 1] - v[0]) * (i + 1)) / k); if (how === "equal counts") return range(k, (i) => v[ceil(((i + 1) * n) / k) - 1]); const S = [0], Q = [0]; v.forEach((q, i) => { S.push(S[i] + q); Q.push(Q[i] + q * q); }); const c = (a, b) => Q[b] - Q[a] - (S[b] - S[a]) ** 2 / (b - a); let F = range(n + 1, (i) => (i ? c(0, i) : 0)); const back = []; for (let j = 2; j <= k; j++) { const G = Array(n + 1).fill(Infinity), K = Array(n + 1).fill(0); for (let i = j; i <= n; i++) for (let m = j - 1; m < i; m++) { const q = F[m] + c(m, i); if (q < G[i]) { G[i] = q; K[i] = m; } } back.push(K); F = G; } const out = [v[n - 1]]; let i = n; for (let j = k - 2; j >= 0; j--) { i = back[j][i]; out.unshift(v[i - 1]); } return out; }
export function classBreaks(config, state) {
  const m = str(state, config, "m", "equal steps"), k = int(state, config, "k", 4), d = str(state, config, "d", "skewed"), r = seeded(500 + int(state, config, "seed", 1)), V = range(24, (i) => (d === "even" ? 5 + 90 * r() : d === "skewed" ? 4 + 96 * r() ** 4 : i % 2 ? 15 + 14 * r() : 68 + 22 * r())).sort((a, b) => a - b), B = breaks(V, k, m), cls = (v) => B.findIndex((b) => v <= b + 1e-9), C = range(k, (i) => V.filter((v) => cls(v) === i).length), dark = V.map((v, i) => [i + 0.6, 0, 0.8, v]);
  return keep([boxes(`24 regions. In each colour, light to dark: ${C.join(", ")}`, dark.filter((q, i) => cls(V[i]) < k - 1)), C[k - 1] ? boxes(`darkest colour: ${C[k - 1]} region${C[k - 1] > 1 ? "s" : ""}, from ${fig(V[24 - C[k - 1]])} to ${fig(V[23])}`, dark.filter((q, i) => cls(V[i]) === k - 1)) : null, segs(`borders, ${m}`, B.slice(0, -1).map((b) => [0.5, b, 24.5, b]))]);
}
/** How many names fit without touching, most important first. scale z in thousands, letters s mm, map piece 100 km wide. */
export function placed(P, z, s) { const u = z / 1000, w = 7 * 0.55 * s * u, h = 1.15 * s * u, B = []; for (const [x, y] of P) for (const [a, b] of [[0.6 * u, 0], [-w - 0.6 * u, 0], [-w / 2, h], [-w / 2, -h]]) { const q = [x + a, y + b - h / 2]; if (q[0] < 0 || q[0] + w > 100 || q[1] < 0 || q[1] + h > 100) continue; if (B.some((c) => q[0] < c[0] + w && c[0] < q[0] + w && q[1] < c[1] + h && c[1] < q[1] + h)) continue; B.push(q); break; } return B.length; }
export function labelRoom(config, state) { const n = int(state, config, "n", 200), s = num(state, config, "s", 3), z = num(state, config, "z", 250), r = seeded(600 + int(state, config, "seed", 1)), P = range(n, () => [100 * r(), 100 * r()]), X = lin(1, 3, 21), v = placed(P, z, s); return [path("names that fit", X, X.map((q) => placed(P, 10 ** q, s))), segs(`all ${n} places`, [[1, n, 3, n]]), marks(`1 to ${money(z * 1000)}: ${v}, ${v < n ? `${n - v} must go` : "all of them"}`, [[log10(z), v]], 0.03, n * 0.02)]; }
