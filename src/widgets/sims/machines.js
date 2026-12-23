// src/widgets/sims/machines.js
//
// Electric machines as solid parts, for the `machine-3d` widget. Pure: no DOM.
// Each machine is a list of parts (name, what it does, how it comes off) and
// of pieces (a triangle mesh that belongs to a part). A piece may carry a
// current, a function of the running state, from -1 (away from you) to 1
// (towards you) as seen from the shaft end, +z. Angles are in radians,
// anticlockwise as seen from +z; the machine's outer radius is about 1.

const PI = Math.PI, TAU = 2 * PI, DEG = PI / 180;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pol = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// --- Solids -----------------------------------------------------------------

/** An empty mesh: positions and normals, three numbers a corner. */
const mesh = () => ({ p: [], n: [] });
const push = (m, a, n) => { m.p.push(...a); m.n.push(...n); };
/** A four-sided face. Normals are given for each corner, or worked out. */
function quad(m, a, b, c, d, na, nb, nc, nd) { const f = na ? null : unit(cross(sub(b, a), sub(d, a))), N = f ? [f, f, f, f] : [na, nb ?? na, nc ?? na, nd ?? na]; for (const [v, n] of [[a, N[0]], [b, N[1]], [c, N[2]], [a, N[0]], [c, N[2]], [d, N[3]]]) push(m, v, n); }
export const join = (...ms) => { const o = mesh(); for (const m of ms) { for (let i = 0; i < m.p.length; i++) { o.p.push(m.p[i]); o.n.push(m.n[i]); } } return o; };

/** Part of a tube: from radius r0 to r1, angle a0 to a1, height z0 to z1. */
export function sector(r0, r1, a0, a1, z0, z1, skew = 0) {
  const m = mesh(), full = a1 - a0 > TAU - 1e-6, n = Math.max(1, Math.ceil((a1 - a0) / (5 * DEG)));
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n, u = pol(1, a, 0), v = pol(1, b, 0), P = (r, t, z) => pol(r, t + (z === z1 ? skew : 0), z);
    quad(m, P(r1, a, z0), P(r1, b, z0), P(r1, b, z1), P(r1, a, z1), u, v, v, u);
    if (r0 > 1e-6) { const w = u.map((x) => -x), x = v.map((q) => -q); quad(m, P(r0, b, z0), P(r0, a, z0), P(r0, a, z1), P(r0, b, z1), x, w, w, x); }
    quad(m, P(r0, a, z1), P(r1, a, z1), P(r1, b, z1), P(r0, b, z1), [0, 0, 1]); quad(m, P(r1, a, z0), P(r0, a, z0), P(r0, b, z0), P(r1, b, z0), [0, 0, -1]);
  }
  if (!full) for (const [t, s] of [[a0, -1], [a1, 1]]) quad(m, pol(r0, t, z0), pol(r1, t, z0), pol(r1, t + skew, z1), pol(r0, t + skew, z1), [-s * Math.sin(t), s * Math.cos(t), 0]);
  return m;
}
const ring = (r0, r1, z0, z1) => sector(r0, r1, 0, TAU, z0, z1);
/** A block with its middle at radius r, angle a, height z: sizes along the radius, across it, and along the shaft. */
export function block(r, a, z, dr, dw, dz) {
  const m = mesh(), e = pol(1, a, 0), t = [-e[1], e[0], 0], k = [0, 0, 1], c = add([0, 0, z], e, r), at = (x, y, h) => add(add(add(c, e, (x * dr) / 2), t, (y * dw) / 2), k, (h * dz) / 2);
  for (const s of [-1, 1]) { quad(m, at(s, -1, -1), at(s, 1, -1), at(s, 1, 1), at(s, -1, 1), e.map((x) => s * x)); quad(m, at(-1, s, -1), at(1, s, -1), at(1, s, 1), at(-1, s, 1), t.map((x) => s * x)); quad(m, at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s), [0, 0, s]); }
  return m;
}
/** A wire along points, closed or open, with a round section of radius w. */
export function wire(P, w, closed = false, sides = 6) {
  const m = mesh(), n = P.length, R = []; let up = [0, 0, 1];
  for (let i = 0; i < n; i++) { const a = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = unit(sub(b, a)); let s = cross(t, up); if (Math.hypot(...s) < 0.05) s = cross(t, [t[1], -t[0], 0.3]); s = unit(s); const u = unit(cross(s, t)); up = u; R.push(range(sides, (k) => { const q = (TAU * k) / sides, d = add([s[0] * Math.cos(q), s[1] * Math.cos(q), s[2] * Math.cos(q)], u, Math.sin(q)); return [add(P[i], d, w), d]; })); }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < sides; k++) { const A = R[i], B = R[(i + 1) % n], l = (k + 1) % sides; quad(m, A[k][0], A[l][0], B[l][0], B[k][0], A[k][1], A[l][1], B[l][1], B[k][1]); }
  if (!closed) for (const [r, s] of [[R[0], 0], [R[n - 1], n - 1]]) for (let k = 1; k < sides - 1; k++) { const f = unit(sub(P[s], P[s ? s - 1 : 1])); push(m, r[0][0], f); push(m, r[k][0], f); push(m, r[k + 1][0], f); }
  return m;
}
/** A shape turned round the shaft from points [radius, height]. */
export function turned(prof) { const m = mesh(), n = 48; for (let j = 0; j < prof.length - 1; j++) { const [r, z] = prof[j], [s, w] = prof[j + 1], l = Math.hypot(s - r, w - z) || 1, nr = (w - z) / l, nz = -(s - r) / l; for (let i = 0; i < n; i++) { const a = (TAU * i) / n, b = (TAU * (i + 1)) / n, u = [nr * Math.cos(a), nr * Math.sin(a), nz], v = [nr * Math.cos(b), nr * Math.sin(b), nz]; quad(m, pol(r, a, z), pol(r, b, z), pol(s, b, w), pol(s, a, w), u, v, v, u); } } return m; }
const ball = (c, r) => { const m = mesh(), n = 8; for (let j = 0; j < n / 2; j++) for (let i = 0; i < n; i++) { const f = (x, y) => { const t = (PI * y) / (n / 2), a = (TAU * x) / n, d = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)]; return [add(c, d, r), d]; }, A = f(i, j), B = f(i, j + 1), C = f(i + 1, j + 1), D = f(i + 1, j); quad(m, A[0], B[0], C[0], D[0], A[1], B[1], C[1], D[1]); } return m; };

// --- Common parts -----------------------------------------------------------

const C = { steel: [0.62, 0.65, 0.7], dark: [0.36, 0.39, 0.45], iron: [0.5, 0.53, 0.6], copper: [0.8, 0.5, 0.26], brass: [0.88, 0.68, 0.32], carbon: [0.2, 0.21, 0.24], body: [0.35, 0.5, 0.68], bell: [0.45, 0.58, 0.72], alu: [0.78, 0.8, 0.84], north: [0.85, 0.3, 0.26], south: [0.25, 0.42, 0.85], insul: [0.85, 0.8, 0.66], shunt: [0.86, 0.62, 0.3], series: [0.7, 0.36, 0.2] };

function builder() {
  const parts = [], pieces = [];
  return {
    parts, pieces,
    /** A part: how far it slides along the shaft when taken apart, and how far outwards. */
    part(id, name, text, z, out = 0) { parts.push({ id, name, text, z, out }); },
    /** A piece of a part. `turn`: it turns with the rotor. `dir`: the way it moves outwards. */
    add(id, m, color, o = {}) { pieces.push({ part: id, mesh: m, color, turn: !!o.turn, dir: o.dir ?? 0, amp: o.amp ?? null, lam: !!o.lam }); },
  };
}
const TXT = {
  housing: "Holds everything and leads heat away. In a DC machine it is also part of the magnetic circuit, so it is made of steel and is called the yoke.",
  bell: "The two ends carry the bearings and keep the rotor exactly in the middle. The air gap is often less than a millimetre.",
  bearing: "Balls between two rings. In a motor without brushes this is the only part that wears.",
  shaft: "Takes the torque out. The slot at its end holds a key that locks a pulley or gear.",
  fan: "Turns with the shaft and blows air over the machine. At low speed it hardly blows, which is why slow motors need a fan of their own.",
};
function shell(b, L, o = {}) {
  const R = 1.08, mat = o.color ?? C.body;
  b.part("housing", o.yoke ? "Yoke" : "Housing", TXT.housing, o.hz ?? -2.6); b.add("housing", ring(0.99, R, -L, L), mat);
  if (o.fins) b.add("housing", join(...range(28, (i) => (i + 0.5) / 28).filter((q) => Math.abs(q - 0.75) > 0.12).map((q) => block(R + 0.045, q * TAU, 0, 0.1, 0.035, 2 * L))), mat);
  if (o.feet !== false) b.add("housing", join(...[-1, 1].flatMap((s) => [-1, 1].map((e) => join(block(1.12, -PI / 2 + s * 0.62, e * (L - 0.18), 0.2, 0.16, 0.26))))), mat);
  if (o.box !== false) b.add("housing", block(1.2, PI / 2, 0, 0.26, 0.5, 0.5), mat);
  b.part("front", "Front end", TXT.bell, 2.6 + (o.more ?? 0.8)); b.part("back", "Back end", TXT.bell, -3.6);
  for (const [id, s] of [["front", 1], ["back", -1]]) { const z = (v) => s * v, P = [[0.27, z(L - 0.04)], [0.27, z(L + 0.12)], [0.38, z(L + 0.12)], [1.04, z(L + 0.06)], [R, z(L + 0.02)], [R, z(L)], [0.27, z(L - 0.04)]]; b.add(id, turned(s > 0 ? P.reverse() : P), C.bell); }
  b.part("bearings", "Bearings", TXT.bearing, 0);
  for (const s of [1, -1]) { const id = s > 0 ? "bearings" : "bearing2"; if (s < 0) b.part("bearing2", "Back bearing", TXT.bearing, -3.05); const z = s * (L + 0.04); b.add(id, join(ring(0.12, 0.155, z - 0.06, z + 0.06), ring(0.225, 0.265, z - 0.06, z + 0.06)), C.steel); b.add(id, join(...range(9, (i) => ball(pol(0.19, (TAU * i) / 9, z), 0.034))), C.alu); }
  b.parts.find((p) => p.id === "bearings").z = 2.2 + (o.more ?? 0.8); b.parts.find((p) => p.id === "bearings").name = "Front bearing";
}
function shaft(b, L, r = 0.115, z = 0.7) { b.part("shaft", "Shaft", TXT.shaft, z); b.add("shaft", turned([[0, -L - 0.22], [r, -L - 0.22], [r, L + 0.65], [r - 0.02, L + 0.68], [0, L + 0.68]]), C.steel, { turn: true }); b.add("shaft", block(r, 0, L + 0.42, 0.05, 0.05, 0.3), C.dark, { turn: true }); }
function fan(b, L) { b.part("fan", "Fan", TXT.fan, -4.3); b.add("fan", join(ring(0.115, 0.3, -L - 0.32, -L - 0.2), ...range(7, (i) => sector(0.28, 0.85, (TAU * i) / 7, (TAU * i) / 7 + 0.12, -L - 0.32, -L - 0.17, 0.3))), C.dark, { turn: true }); }
/** Iron with slots. Teeth point outwards (rotor) or inwards (stator); tips are a little wider. */
function toothed(rIn, rOut, rRoot, n, share, h, inward, tip = 0.045, off = 0) { const w = (TAU / n) * share, k = Math.min(0.96, share * 1.45) * (TAU / n), M = [inward ? ring(rRoot, rOut, -h, h) : ring(rIn, rRoot, -h, h)]; for (let i = 0; i < n; i++) { const a = off + (TAU * i) / n; if (inward) M.push(sector(rIn + tip, rRoot, a - w / 2, a + w / 2, -h, h), sector(rIn, rIn + tip, a - k / 2, a + k / 2, -h, h)); else M.push(sector(rRoot, rOut - tip, a - w / 2, a + w / 2, -h, h), sector(rOut - tip, rOut, a - k / 2, a + k / 2, -h, h)); } return join(...M); }
/** The half of a coil that lies in one slot, with half of each end turn. */
function coilSide(r, a, span, h, bulge, w, lean) { const s = (k) => a + (span / 2) * k, q = [0, 0.25, 0.55, 0.85, 1]; return wire([...q.slice().reverse().map((k) => pol(r + lean * k, s(k), h + 0.04 + bulge * Math.sin((k * PI) / 2))), ...q.map((k) => pol(r + lean * k, s(k), -h - 0.04 - bulge * Math.sin((k * PI) / 2)))], w, false, 6); }
/** Coils spread over the slots of an iron core: two layers, each slot half of two coils. */
function spread(b, id, n, r, span, h, w, turn, amp, color, off = 0, bulge = 0.16) { const d = w * 1.9; for (let i = 0; i < n; i++) { const a = off + (TAU * i) / n; b.add(id, join(coilSide(r + (turn ? 0 : -0) + d / 2, a, span, h, bulge, w, 0), coilSide(r - d / 2, a, -span, h, bulge, w, 0)), color, { turn, amp: (s) => amp(a, s) }); } }
/** Turns wound round one tooth or pole that points along angle a. */
function round(a, r0, r1, halfW, h, turns, w, layers = 1) { const M = []; for (let l = 0; l < layers; l++) for (let i = 0; i < turns; i++) { const r = r0 + ((r1 - r0) * (i + 0.5)) / turns, x = halfW + w * (1 + 1.9 * l), z = h + w * (1 + 1.9 * l), c = Math.min(0.07, x * 0.6), e = pol(1, a, 0), t = [-e[1], e[0], 0], at = (u, v) => add(add([0, 0, v], e, r), t, u); M.push(wire([[x, z - c], [x - c, z], [c - x, z], [-x, z - c], [-x, c - z], [c - x, -z], [x - c, -z], [x, c - z]].map(([u, v]) => at(u, v)), w, true, 5)); } return join(...M); }

// --- Currents ---------------------------------------------------------------

/** The three phase currents at electrical angle e. */
export const phases = (e) => [0, 1, 2].map((k) => Math.cos(e - (k * TAU) / 3));
/** Which phase, and which way, fills the slot at mechanical angle a in a machine of p pole pairs. */
export function belt(a, p) { const k = Math.floor((((a * p + 1e-9) % TAU) + TAU) % TAU / (PI / 3)); return [[1, -1], [0, 1], [2, -1], [1, 1], [0, -1], [2, 1]][k]; }
/** Current in an armature conductor at angle f in space. Poles: north at 0, then alternating. */
export const armature = (f, p = 1) => -clamp(5 * Math.cos(p * f), -1, 1);
/** For coils on teeth: where the p-pole-pair wave of the stator has its peak. */
export function toothWave(plan, p, e) { const i = phases(e); let x = 0, y = 0; plan.forEach(([k, s], j) => { const a = (TAU * j * p) / plan.length; x += s * i[k] * Math.cos(a); y += s * i[k] * Math.sin(a); }); return Math.atan2(y, x); }

// --- DC machines ------------------------------------------------------------

const ARM = {
  core: "Thin sheets of silicon steel, stacked and slotted. A solid block would be heated by eddy currents, because the field in the turning iron reverses at every pole.",
  winding: "The coils that make the torque. Watch the colours while it runs: the coils move on, but the pattern stands still in space. That is what the commutator does.",
  comm: "Copper bars, insulated from each other, each joined to a coil. It switches the current in each coil round as that coil passes between the poles.",
  brush: "Blocks of carbon, pressed on by springs. They carry the current to the turning part. They wear down and must be replaced.",
};
function armatureParts(b, L, h, slots = 12, p = 1) {
  b.part("core", "Armature core", ARM.core, 1.1); b.add("core", toothed(0.115, 0.6, 0.36, slots, 0.5, h, false), C.iron, { turn: true, lam: true });
  b.part("winding", "Armature winding", ARM.winding, 2.05); spread(b, "winding", slots, 0.46, PI / p, h, 0.043, true, (a, s) => s.on * armature(a + s.rot, p), C.copper, PI / slots);
  const z = h + 0.27, c = 2 * slots; b.part("comm", "Commutator", ARM.comm, 2.55); b.add("comm", join(...range(c, (i) => sector(0.16, 0.27, (TAU * i) / c + 0.02, (TAU * (i + 1)) / c - 0.02, z, z + 0.2))), C.brass, { turn: true }); b.add("comm", ring(0.115, 0.16, z - 0.02, z + 0.22), C.insul, { turn: true });
  b.part("brushes", "Brushes", ARM.brush, 2.55, 0.35); for (let i = 0; i < 2 * p; i++) { const a = (PI * (i + 0.5)) / p; b.add("brushes", block(0.34, a, z + 0.1, 0.13, 0.11, 0.15), C.carbon, { dir: a }); b.add("brushes", wire(range(40, (k) => { const e = pol(0.41 + (0.16 * k) / 39, a, z + 0.1), t = (k / 39) * TAU * 5; return add(add(e, [-Math.sin(a), Math.cos(a), 0], 0.035 * Math.cos(t)), [0, 0, 1], 0.035 * Math.sin(t)); }), 0.008, false, 4), C.steel, { dir: a }); }
}
function poleSet(b, h, field) {
  b.part("poles", "Field poles", "Iron cores bolted to the yoke. The wide shoe spreads the field evenly over the armature and holds the coil.", -1.35, 0.45);
  for (let i = 0; i < 2; i++) { const a = i * PI; b.add("poles", join(sector(0.7, 1.0, a - 0.3, a + 0.3, -h, h), sector(0.635, 0.72, a - 0.95, a + 0.95, -h, h)), i ? C.south.map((v) => v * 0.75 + 0.15) : C.north.map((v) => v * 0.75 + 0.15), { dir: a, lam: true }); }
  for (const f of field) { b.part(f.id, f.name, f.text, f.z ?? -0.75, 0.75); for (let i = 0; i < 2; i++) { const a = i * PI; b.add(f.id, round(a, f.r0, f.r1, 0.29, h, f.turns, f.w, f.layers ?? 1), f.color, { dir: a, amp: (s) => 0.75 * s.on }); } }
}
function interpoles(b, h) { b.part("inter", "Interpoles", "Small poles between the large ones, with a few turns that carry the armature current. They turn the current round in the coil that is just being switched, so that the brushes do not spark. Larger machines have them.", -1.35, 0.6); for (const a of [PI / 2, 1.5 * PI]) { b.add("inter", sector(0.65, 1.0, a - 0.085, a + 0.085, -h, h), C.iron, { dir: a, lam: true }); b.add("inter", round(a, 0.74, 0.97, 0.085, h, 4, 0.026), C.series, { dir: a, amp: (s) => 0.75 * s.on }); } }
const dcState = (t) => ({ rot: t * 1.2 }), DCF = { stator: () => PI, rotor: () => PI / 2, note: "Red: current towards you. Blue: away. The field of the poles (green) and that of the armature (purple) stay at right angles, the best angle for torque." };

function dcMachine(kind) {
  const b = builder(), h = 0.52, L = 1.12, sh = { id: "shunt", name: "Shunt field winding", text: "Many turns of thin wire, joined across the supply. Its resistance is high, so it takes only a few per cent of the current. The field stays the same whatever the load, and so does the speed, nearly.", turns: 9, w: 0.0145, layers: 3, r0: 0.735, r1: 0.985, color: C.shunt }, se = { id: "series", name: "Series field winding", text: "A few turns of thick wire that carry the whole armature current. More load means more current and a stronger field, so the torque at standstill is huge. Without load the field fades and the motor races.", turns: 4, w: 0.034, layers: 1, r0: 0.735, r1: 0.985, color: C.series };
  shell(b, L, { yoke: true, color: [0.42, 0.48, 0.58], more: 1.1 });
  if (kind === "magnet") { b.part("poles", "Permanent magnets", "Two curved magnets in place of field coils. No current is needed for the field, and nothing can be adjusted. Too much current or heat can weaken them for good.", -1.2, 0.5); for (let i = 0; i < 2; i++) b.add("poles", sector(0.64, 0.98, i * PI - 1.15, i * PI + 1.15, -h, h), i ? C.south : C.north, { dir: i * PI }); }
  else if (kind === "shunt") { poleSet(b, h, [sh]); interpoles(b, h); }
  else if (kind === "series") poleSet(b, h, [se]);
  else if (kind === "compound") { poleSet(b, h, [{ ...sh, r0: 0.84, r1: 0.985, turns: 6 }, { ...se, r0: 0.73, r1: 0.83, turns: 2, w: 0.03, z: -0.15 }]); interpoles(b, h); }
  else { poleSet(b, h, [{ ...se, text: "The same as in a series motor, and in series with the armature. When the mains current reverses, field and armature current reverse together, so the torque keeps its direction. That is why it runs on AC and DC.", color: C.series }]); b.parts.find((q) => q.id === "poles").text = "Thin sheets here too, not solid iron: on AC the field changes a hundred or more times a second and would heat a solid block."; }
  armatureParts(b, L, h); shaft(b, L); if (kind !== "magnet") fan(b, L);
  const ac = kind === "universal"; if (ac) for (const q of b.pieces) if (q.amp) { const f = q.amp; q.amp = (s) => f(s) * s.ac; }
  return { ...b, state: (t) => ({ ...dcState(t), ac: ac ? Math.cos(t * 0.9) : 1 }), fields: ac ? { stator: (s) => (s.ac < 0 ? 0 : PI), rotor: (s) => (s.ac < 0 ? -PI / 2 : PI / 2), note: "On AC both currents reverse together, and so do both fields. The push stays the same way round, though it pulses twice in each period." } : DCF };
}

// --- AC machines ------------------------------------------------------------

const STAT = { core: "Thin steel sheets with slots on the inside. The field in them turns, so solid iron would overheat.", winding: "Three windings, a third of a turn apart. Fed with three-phase current they make a field that turns, though no wire moves. Run it and follow the colours round." };
function threePhaseStator(b, n, p, h, zc = -1.6, zw = -0.55) { b.part("score", "Stator core", STAT.core, zc); b.add("score", toothed(0.66, 0.99, 0.86, n, 0.5, h, true), C.iron, { lam: true }); b.part("swind", "Stator winding", STAT.winding, zw); spread(b, "swind", n, 0.775, PI / p, h, 0.034, false, (a, s) => { const [k, g] = belt(a, p); return s.on * g * s.i[k]; }, C.copper, PI / n, 0.15); }
/** p pole pairs, electrical angle e: the rotor lags the field by `lag` electrical radians. */
const syncState = (p, w, lag) => (t) => { const e = w * t; return { e, i: phases(e), rot: (e - lag) / p }; };

function salient() {
  const b = builder(), h = 0.52, L = 0.98, p = 2; shell(b, L, { fins: false }); threePhaseStator(b, 24, p, h);
  b.part("rpoles", "Rotor poles", "The rotor of a slow machine, with poles that stick out: here four. Generators in hydro plants have dozens. North and south take turns.", 1.15); for (let i = 0; i < 4; i++) { const a = (i * PI) / 2; b.add("rpoles", join(sector(0.2, 0.52, a - 0.24, a + 0.24, -h, h), sector(0.51, 0.63, a - 0.52, a + 0.52, -h, h)), (i % 2 ? C.south : C.north).map((v) => v * 0.8 + 0.1), { turn: true, lam: true }); } b.add("rpoles", ring(0.115, 0.24, -h, h), C.iron, { turn: true });
  b.part("rfield", "Rotor field winding", "Fed with steady current, which makes the rotor an electromagnet. More current makes the machine give reactive power to the grid, less makes it take some.", 2.05); for (let i = 0; i < 4; i++) b.add("rfield", round((i * PI) / 2, 0.3, 0.5, 0.115, h, 6, 0.018, 2), C.shunt, { turn: true, amp: (s) => 0.75 * s.on });
  b.part("cage", "Damper bars", "Bars in the pole faces, joined at both ends. At steady speed no current flows in them. They start the machine as an induction motor and calm it when it swings.", 2.55); b.add("cage", join(...range(4, (i) => i).flatMap((i) => [-0.36, -0.12, 0.12, 0.36].map((d) => wire([pol(0.615, (i * PI) / 2 + d, -h - 0.05), pol(0.615, (i * PI) / 2 + d, h + 0.05)], 0.014))), ...[-1, 1].map((s) => ring(0.6, 0.63, s * (h + 0.05) - 0.012, s * (h + 0.05) + 0.012))), C.brass, { turn: true });
  slipRings(b, h + 0.24, 2, "Two smooth rings bring the steady current to the rotor. Unlike a commutator they switch nothing. Large generators do without: a small generator on the same shaft, with diodes, feeds the rotor.");
  shaft(b, L); return { ...b, state: syncState(p, 1.8, 0.6), fields: { p, stator: (s) => s.e / p, rotor: (s) => s.rot, note: "The rotor turns exactly as fast as the field (green) and lags it by a small angle. More load, more angle. Beyond 90 electrical degrees it falls out of step." } };
}
function slipRings(b, z, n, text) { b.part("rings", "Slip rings", text, 2.95); b.add("rings", ring(0.115, 0.17, z - 0.05, z + 0.1 * n + 0.02), C.insul, { turn: true }); b.add("rings", join(...range(n, (i) => ring(0.17, 0.225, z + 0.1 * i - 0.03, z + 0.1 * i + 0.03))), C.brass, { turn: true }); b.part("brushes", "Brushes", "Carbon blocks that slide on the rings. They carry little current and never break it, so they last long.", 2.95, 0.4); for (let i = 0; i < n; i++) b.add("brushes", block(0.3, PI / 2, z + 0.1 * i, 0.15, 0.07, 0.05), C.carbon, { dir: PI / 2 }); }
function roundRotor() {
  const b = builder(), h = 0.85, L = 1.35, p = 1; shell(b, L, { feet: true, hz: -3.2, more: 1.5 }); threePhaseStator(b, 24, p, h, -2.0, -0.7);
  b.part("rcore", "Rotor body", "One solid piece of forged steel. At 3600 turns a minute the surface of a large one moves faster than sound, and poles that stick out would be torn off. Solid is allowed, since the field in it does not change.", 1.3);
  const S = range(16, (i) => (TAU * (i + 0.5)) / 16).filter((a) => Math.abs(Math.sin(a)) > 0.45); b.add("rcore", join(ring(0.115, 0.44, -h, h), ...(() => { const M = [], w = 0.07; const e = S.flatMap((a) => [a - w, a + w]).sort((x, y) => x - y); for (let i = 1; i < e.length; i += 2) M.push(sector(0.44, 0.62, e[i], e[i + 1] ?? e[0] + TAU, -h, h)); return M; })()), C.iron, { turn: true });
  b.part("rfield", "Rotor field winding", "Coils in slots, held in by strong wedges. Steady current makes one north and one south pole.", 2.45); for (const a of S) b.add("rfield", wire([pol(0.53, a, -h - 0.02), pol(0.53, a, h + 0.02)], 0.034), C.shunt, { turn: true, amp: (s) => 0.75 * s.on * Math.sign(Math.sin(a)) }); for (const s of [-1, 1]) for (const g of [0, PI]) for (const [k, r] of [0.36, 0.42, 0.48, 0.54].entries()) { const lim = [1.05, 0.78, 0.5, 0.2][3 - k]; b.add("rfield", wire(range(9, (i) => pol(0.53, g + (-1 + i / 4) * lim, s * (h + 0.05 + 0.045 * (3 - k)))), 0.018), C.shunt, { turn: true }); }
  b.part("caps", "Retaining rings", "Tubes of very strong steel that keep the ends of the coils from flying off. They are among the most highly stressed parts in a power station.", 2.95); b.add("caps", join(ring(0.57, 0.62, h + 0.01, h + 0.25), ring(0.57, 0.62, -h - 0.25, -h - 0.01)), C.steel, { turn: true });
  slipRings(b, h + 0.34, 2, "They bring the steady current to the rotor. Many new machines use a small generator with turning diodes instead."); shaft(b, L); return { ...b, state: syncState(p, 1.2, 0.6), fields: { p, stator: (s) => s.e, rotor: (s) => s.rot, note: "One pair of poles: one turn for each period, 3600 a minute on a 60 Hz grid. The rotor (purple) follows the field (green) at a fixed angle." } };
}
function induction(wound) {
  const b = builder(), h = 0.55, L = wound ? 1.12 : 0.95, p = 2, slip = 0.2; shell(b, L, { fins: true, more: wound ? 1.1 : 0.6 }); threePhaseStator(b, 24, p, h);
  const nb = wound ? 18 : 22, amp = (a, s) => s.on * 0.9 * Math.cos(p * (a + s.rot) - s.e);
  b.part("core", "Rotor core", "Steel sheets with slots. No magnet and no wire from outside.", 1.15); b.add("core", toothed(0.115, 0.63, 0.5, nb, 0.6, h, false, 0.03), C.iron, { turn: true, lam: true });
  if (!wound) { b.part("cage", "Squirrel cage", "Bars of aluminium or copper joined by a ring at each end, cast in one go. The turning field sweeps over the bars and drives currents in them, and these feel a force. The bars are set at a slant so that the motor runs quietly.", 2.15); for (let i = 0; i < nb; i++) { const a = (TAU * (i + 0.5)) / nb; b.add("cage", wire([pol(0.565, a - 0.09, -h - 0.04), pol(0.565, a + 0.09, h + 0.04)], 0.04), C.alu, { turn: true, amp: (s) => amp(a, s) }); } b.add("cage", join(ring(0.46, 0.62, h + 0.01, h + 0.11), ring(0.46, 0.62, -h - 0.11, -h - 0.01), ...range(8, (i) => join(block(0.54, (TAU * i) / 8, h + 0.17, 0.12, 0.03, 0.14), block(0.54, (TAU * i) / 8, -h - 0.17, 0.12, 0.03, 0.14)))), C.alu, { turn: true }); }
  else { b.part("rwind", "Rotor winding", "Three windings like those of the stator. Through the rings you can put resistors in their path. That gives full torque from standstill with less current: cranes and mills used it. Large wind turbines feed this winding from an inverter.", 2.1); spread(b, "rwind", nb, 0.56, PI / p, h, 0.03, true, amp, C.copper, PI / nb, 0.13); slipRings(b, h + 0.24, 3, "One ring for each of the three rotor windings."); }
  shaft(b, L); fan(b, L);
  return { ...b, state: (t) => { const e = 1.8 * t; return { e, i: phases(e), rot: ((1 - slip) * e) / p }; }, fields: { p, stator: (s) => s.e / p, rotor: (s) => (s.e - PI / 2) / p, note: "The rotor is slower than the field. This is slip, drawn here as 20% so that you see it. Real motors slip by 1 to 5%. Without slip there is no current in the rotor, and no torque." } };
}

const PLAN = { q12p4: range(12, (j) => [j % 3, 1]), q12p7: "AabBCcaABbcC".split("").map((c) => ["abc".indexOf(c.toLowerCase()), c < "a" ? 1 : -1]) };
/** Electronic timing: the rotor's south pole trails the peak of the stator wave by a quarter period. */
function brushless(plan, p, w) { const step = 0.01, a0 = toothWave(plan, p, 0), d = Math.sign(Math.sin(toothWave(plan, p, step) - a0)); return (t) => { const e = w * t * d; return { e, i: phases(e), rot: (a0 + d * e - PI / 2) / p, wave: (a0 + d * e) / p }; }; }
function inrunner() {
  const b = builder(), h = 0.55, L = 0.92, p = 4, P = PLAN.q12p4; shell(b, L, { feet: false, more: 0.7 });
  b.part("score", "Stator core", "Twelve teeth of stacked steel sheets.", -1.6); b.add("score", toothed(0.6, 0.99, 0.88, 12, 0.42, h, true, 0.06), C.iron, { lam: true });
  b.part("swind", "Stator coils", "One coil on each tooth, joined in three groups. Short end turns save copper. Six transistors switch the current from group to group.", -0.55); P.forEach(([k, s], j) => b.add("swind", round((TAU * j) / 12, 0.68, 0.87, 0.135, h, 5, 0.018, 2), C.copper, { amp: (q) => q.on * s * q.i[k] }));
  b.part("core", "Rotor core", "Steel that carries the field from magnet to magnet.", 1.15); b.add("core", ring(0.115, 0.48, -h, h), C.iron, { turn: true, lam: true });
  b.part("magnets", "Magnets", "Eight magnets of neodymium, iron and boron, north and south in turn. They need no current, which is why these motors are so efficient. In electric cars they are buried inside the iron.", 2.1); for (let i = 0; i < 2 * p; i++) b.add("magnets", sector(0.48, 0.575, (PI * (i - 0.42)) / p, (PI * (i + 0.42)) / p, -h, h), i % 2 ? C.north : C.south, { turn: true });
  b.part("sleeve", "Sleeve", "A thin tube of steel or carbon fibre that keeps the magnets on at high speed.", 2.6); b.add("sleeve", ring(0.577, 0.588, -h, h), C.carbon, { turn: true });
  b.part("sensor", "Position sensor", "Three small Hall sensors tell the electronics where the magnets are. Many motors do without and work it out from the voltages.", -0.1, 0.0); b.add("sensor", sector(0.5, 0.92, -0.9, 0.9, h + 0.22, h + 0.25), [0.16, 0.45, 0.3]); b.add("sensor", join(...[-0.5, 0, 0.5].map((a) => block(0.56, a, h + 0.2, 0.07, 0.07, 0.05))), C.carbon);
  shaft(b, L); return { ...b, state: brushless(P, p, 2.4), fields: { p, stator: (s) => s.wave, rotor: (s) => s.rot + PI / p, note: "Four pairs of poles: four electrical periods for each turn. The electronics keep the stator field (green) a quarter period ahead of the rotor (purple)." } };
}
function outrunner() {
  const b = builder(), h = 0.34, p = 7, P = PLAN.q12p7, z = -0.55;
  b.part("base", "Mount", "Screwed to the arm of the drone. Holds the tube with the bearings, and the coils.", -2.1); b.add("base", join(ring(0.2, 0.55, z - 0.08, z), ...range(4, (i) => sector(0.5, 0.92, (i * PI) / 2 - 0.12, (i * PI) / 2 + 0.12, z - 0.08, z)), ring(0.165, 0.235, z, h)), C.dark);
  b.part("score", "Stator core", "Twelve teeth that point outwards. The sheets are only 0.2 mm thin, since the field changes over a thousand times a second.", -1.2); b.add("score", toothed(0.235, 0.8, 0.36, 12, 0.36, h, false, 0.06), C.iron, { lam: true });
  b.part("swind", "Stator coils", "One coil on each tooth. Neighbours of the same phase are wound in opposite directions.", -0.3); P.forEach(([k, s], j) => b.add("swind", round((TAU * j) / 12, 0.4, 0.71, 0.075, h, 6, 0.02, 1), C.copper, { amp: (q) => q.on * s * q.i[k] }));
  b.part("bearings", "Bearings", TXT.bearing, 0.35); for (const s of [-0.42, 0.22]) b.add("bearings", join(ring(0.075, 0.095, s, s + 0.08), ring(0.14, 0.163, s, s + 0.08), ...range(8, (i) => ball(pol(0.117, (TAU * i) / 8, s + 0.04), 0.021))), C.steel);
  b.part("magnets", "Magnets", "Fourteen magnets on the inside of the bell. The force acts far from the middle, so the torque is large for the weight.", 1.0); for (let i = 0; i < 14; i++) b.add("magnets", sector(0.83, 0.92, (PI * (i - 0.44)) / 7, (PI * (i + 0.44)) / 7, -h - 0.04, h + 0.04), i % 2 ? C.north : C.south, { turn: true });
  b.part("bell", "Bell", "The outside turns. The propeller sits right on it, and the spokes work as a fan.", 1.75); b.add("bell", join(ring(0.92, 1.0, -h - 0.08, h + 0.12), ...range(8, (i) => sector(0.2, 0.95, (TAU * i) / 8 - 0.09, (TAU * i) / 8 + 0.09, h + 0.1, h + 0.16, 0.05)), ring(0.075, 0.24, h + 0.1, h + 0.22)), C.body, { turn: true });
  b.part("shaft", "Shaft", TXT.shaft, 2.5); b.add("shaft", turned([[0, -0.6], [0.075, -0.6], [0.075, h + 0.75], [0, h + 0.75]]), C.steel, { turn: true });
  return { ...b, state: brushless(P, p, 3), fields: { p, stator: (s) => s.wave, rotor: (s) => s.rot + PI / p, note: "Seven pairs of poles: the bell turns once for seven electrical periods. A gear made of magnetism." } };
}
function stepper() {
  const b = builder(), h = 0.5, L = 0.78, nt = 50; b.part("housing", "Stator core", "Eight poles, each with small teeth on its face. The sheets are the housing as well.", -1.5);
  const M = [ring(0.84, 0.98, -h, h)]; for (let j = 0; j < 8; j++) { const a = (j * PI) / 4; M.push(sector(0.66, 0.86, a - 0.13, a + 0.13, -h, h), sector(0.635, 0.68, a - 0.29, a + 0.29, -h, h)); for (let k = -2; k <= 2; k++) { const c = a + (k * TAU) / nt; M.push(sector(0.605, 0.64, c - 0.031, c + 0.031, -h, h)); } } b.add("housing", join(...M), C.iron, { lam: true });
  b.part("swind", "Coils", "Two windings, A and B, on every second pole. The driver switches them in the order A, B, A reversed, B reversed.", -0.45); for (let j = 0; j < 8; j++) b.add("swind", round((j * PI) / 4, 0.7, 0.83, 0.095, h, 5, 0.017, 2), C.copper, { amp: (s) => s.on * (j % 2 ? s.b : s.a) * (Math.floor(j / 2) % 2 ? -1 : 1) });
  for (const [id, s, name] of [["cup1", 1, "Rotor cup, north"], ["cup2", -1, "Rotor cup, south"]]) { b.part(id, name, "Fifty small teeth. The second cup is turned by half a tooth against the first. So each step moves the rotor by a quarter of a tooth: 1.8 degrees, 200 steps to a turn.", s > 0 ? 2.0 : 0.95); const off = s > 0 ? 0 : TAU / 100; b.add(id, join(ring(0.115, 0.56, s > 0 ? 0.04 : -h, s > 0 ? h : -0.04), ...range(nt, (i) => sector(0.555, 0.597, (TAU * i) / nt + off - 0.031, (TAU * i) / nt + off + 0.031, s > 0 ? 0.04 : -h, s > 0 ? h : -0.04))), (s > 0 ? C.north : C.south).map((v) => v * 0.6 + 0.25), { turn: true }); }
  b.part("magnet", "Magnet", "A disk magnetised along the shaft. It makes one cup north and the other south. It also holds the rotor a little when the current is off.", 1.48); b.add("magnet", ring(0.115, 0.5, -0.035, 0.035), C.dark, { turn: true });
  for (const [id, s] of [["front", 1], ["back", -1]]) { b.part(id, s > 0 ? "Front end" : "Back end", TXT.bell, s > 0 ? 2.75 : -2.4); b.add(id, join(ring(0.27, 0.98, s > 0 ? h + 0.18 : -L, s > 0 ? L : -h - 0.18), ring(0.9, 0.98, s > 0 ? h : -h - 0.2, s > 0 ? h + 0.2 : -h)), C.bell); b.add(id, join(ring(0.115, 0.15, s * (L - 0.05) - 0.05, s * (L - 0.05) + 0.05), ring(0.22, 0.265, s * (L - 0.05) - 0.05, s * (L - 0.05) + 0.05)), C.steel); }
  shaft(b, L, 0.115, 3.1);
  const move = (x) => { const n = Math.floor(x), f = x - n; return n + (f < 0.3 ? (1 - Math.cos((PI * f) / 0.3)) / 2 : 1); };
  return { ...b, state: (t) => { const n = Math.floor(t * 1.6), k = ((n % 4) + 4) % 4; return { a: [0, -1, 0, 1][k], b: [1, 0, -1, 0][k], n: n + 1, rot: move(t * 1.6) * 1.8 * DEG }; }, fields: { note: "One step at a time: only 1.8 degrees, so look closely at the teeth. Those of the energised poles line up with the rotor, the others sit half or a quarter of a tooth off." } };
}
function reluctance() {
  const b = builder(), h = 0.55, L = 0.92; shell(b, L, { more: 0.5 });
  b.part("score", "Stator core", "Six poles, opposite ones belong together.", -1.6); b.add("score", join(ring(0.87, 0.99, -h, h), ...range(6, (j) => sector(0.6, 0.88, (j * PI) / 3 - 0.26, (j * PI) / 3 + 0.26, -h, h))), C.iron, { lam: true });
  b.part("swind", "Stator coils", "Three pairs of coils, switched on one after the other. The direction of the current does not matter: iron is always pulled.", -0.55); for (let j = 0; j < 6; j++) b.add("swind", round((j * PI) / 3, 0.66, 0.86, 0.175, h, 6, 0.018, 2), C.copper, { amp: (s) => s.on * s.i[j % 3] * (j < 3 ? 1 : -1) });
  b.part("core", "Rotor", "Nothing but iron with four teeth. No magnets, no copper, no cage. Cheap and tough, and it bears heat. The price is noise and a torque that pulses.", 1.4); b.add("core", join(ring(0.115, 0.36, -h, h), ...range(4, (i) => sector(0.35, 0.585, (i * PI) / 2 - 0.28, (i * PI) / 2 + 0.28, -h, h))), C.steel, { turn: true, lam: true });
  shaft(b, L); fan(b, L); const seq = [0, 2, 1];
  return { ...b, state: (t) => { const x = t * 1.3, n = Math.floor(x), f = x - n, i = [0, 0, 0]; i[seq[(((n + 1) % 3) + 3) % 3]] = 1; return { i, n: n + 1, rot: (n + (1 - Math.cos(PI * Math.min(1, f / 0.85))) / 2) * 30 * DEG }; }, fields: { note: "The iron teeth are drawn to the pair of poles that is switched on. Just before they arrive, the next pair takes over. Note that the rotor turns one way while the switching goes round the other way." } };
}

/** Every machine by the name that is shown. Built when first asked for. */
export const MACHINES = {
  "DC, permanent magnet": () => dcMachine("magnet"), "DC, shunt": () => dcMachine("shunt"), "DC, series": () => dcMachine("series"), "DC, compound": () => dcMachine("compound"), "Universal (AC and DC)": () => dcMachine("universal"),
  "Synchronous, salient poles": salient, "Synchronous, round rotor": roundRotor, "Induction, squirrel cage": () => induction(false), "Induction, wound rotor": () => induction(true), "Brushless, magnets inside": inrunner, "Brushless, bell outside": outrunner, "Stepper, hybrid": stepper, "Switched reluctance": reluctance,
};
const built = new Map();
export function machine(name) { if (!MACHINES[name]) throw new Error(`no machine called ${name}`); if (!built.has(name)) built.set(name, MACHINES[name]()); return built.get(name); }
/** The running state at time t. `on` is 0 when the machine stands without current. */
export const running = (m, t, on = 1) => ({ on, ...m.state(t) });
/** Where a piece is moved to when the machine is taken apart by share x (0 to 1). */
export function moved(m, piece, x) { const p = m.parts.find((q) => q.id === piece.part), out = p.out * clamp(2 * x, 0, 1); return [out * Math.cos(piece.dir), out * Math.sin(piece.dir), p.z * x]; }
