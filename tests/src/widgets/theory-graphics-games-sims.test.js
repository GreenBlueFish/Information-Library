// tests/src/widgets/theory-graphics-games-sims.test.js
//
// The simulators behind theory of computation, computer graphics and game
// development give known values.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";
import * as m from "../../../src/widgets/sims/theory-graphics-games.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st).at(i).label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };
const yes = (v) => expect(v).toBe(true);

describe("theory simulators", () => {
  it("the automaton divides", () => { for (let w = 0; w < 60; w++) has("dfa-walk", -1, { word: w, m: 7 }, w % 7 ? `leaves ${w % 7}` : "accepted"); });
  it("random bracket texts are correct and fair", () => { const r = rng(1), C = {}; for (let i = 0; i < 5000; i++) { const H = m.dyck(3, r); yes(H.every((h) => h >= 0) && H.at(-1) === 0 && H.length === 7); C[H.join("")] = (C[H.join("")] ?? 0) + 1; } expect(Object.keys(C).length).toBe(5); for (const k in C) near(C[k], 1000, 150); expect(m.catalan(4)).toBe(14); expect(m.catalan(10)).toBe(16796); });
  it("busy beavers stop after 6, 21 and 107 steps", () => { for (const [k, s, o] of [["2 states", 6, 4], ["3 states", 21, 5], ["4 states", 107, 13]]) has("beaver-tape", -1, { m: k, steps: 400 }, `Stops after ${s} steps with ${o} ones`); });
  it("27 takes 111 steps and rises to 9232", () => { const a = m.collatz(27); expect(a.length).toBe(112); expect(Math.max(...a)).toBe(9232); });
  it("solver agrees with trying everything", () => { const r = rng(2); for (let t = 0; t < 60; t++) { const n = 5, C = m.randomSat(n, 3, 5 + Math.floor(r() * 25), r); let any = false; for (let v = 0; v < 32; v++) if (C.every((c) => c.some((l) => ((v >> (Math.abs(l) - 1)) & 1) === (l > 0 ? 1 : 0)))) any = true; expect(m.solveSat(C, n)[0]).toBe(any); } });
  it("majority: 7/27 for three runs with a third", () => { near(10 ** m.majorityWrong(1 / 3, 3), 7 / 27, 1e-9); near(10 ** m.majorityWrong(0.33, 1), 0.33, 1e-9); });
  it("Grover: 25 questions for 1024", () => { near(m.groverChance(1024, 1, 25), 0.9995, 1e-4); near(m.groverChance(4, 1, 1), 1, 1e-9); });
});

describe("graphics simulators", () => {
  it("128 is 21.6% of the light", () => near(m.toLight(128 / 255), 0.2158, 1e-3));
  it("order of transforms: (2, 1) and (0, 3) as in the exercise", () => { has("transform-order", -1, { a: 90, t: 2 }, "(2, 0)"); has("transform-order", -1, { a: 90, t: 2, o: "move then turn" }, "(0, 2)"); });
  it("coverage adds up to the area", () => { const T = [[1, 1], [9, 2], [4, 7]]; let s = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) s += m.coverage(T, i, j, 1, 64); near(s, 22.5, 0.5); });
  it("Fresnel: straight on and at a flat angle", () => { near(m.schlick(0.02, 1), 0.02, 1e-12); near(m.schlick(0.02, 0), 1, 1e-12); near(m.schlick(0.02, 0.174), 0.4, 0.01); });
  it("no material sends out more than it gets", () => { for (const mat of ["plastic", "matt"]) for (const r of [0.3, 0.6, 1]) { let s = 0; for (let b = -89; b < 90; b++) s = Math.max(s, m.shade((b * Math.PI) / 180, 0, r, mat)[0]); yes(s <= 0.7001); } });
  it("rays through glass: symmetric, and near the axis they meet at the focus", () => { const P = m.throughBall(0.01, 1.5), [p, q] = P.slice(-2), x = p[0] + (p[1] / (p[1] - q[1])) * (q[0] - p[0]); near(x, 1.5, 0.01); near(m.throughBall(0.4, 1.5)[3][1], -m.throughBall(-0.4, 1.5)[3][1], 1e-9); near(m.throughBall(0.4, 1)[3][1], 0.4, 1e-9); });
  it("all three ways of throwing dice agree, the last scatters least", () => { const c = 0.95, S = ["at random", "by the cosine", "towards the lamp"].map((h) => { const r = rng(4), a = Array.from({ length: 40000 }, () => m.lampSample(c, h, r)), u = a.reduce((x, y) => x + y) / a.length; near(u, 1 - c * c, 0.01); return a.reduce((x, y) => x + (y - u) ** 2, 0); }); yes(S[0] > S[1] && S[1] > 1000 * S[2]); });
  it("groups in step: 81% for 5% of 32", () => near(m.groupTime(0.05, 32, 0), 0.806, 0.001));
  it("the arm reaches what is in reach, bones keep their length", () => { const P = m.fabrik([[0, 0], [1, 0.01], [2, 0]], [1, 1], 60); near(P[2][0], 1, 1e-3); near(P[2][1], 1, 1e-3); near(Math.hypot(P[1][0], P[1][1]), Math.hypot(1, 0.01), 1e-9); });
  it("a rope: corrections hold, stiff springs explode", () => { near(m.rope(10, 40, 2, false).len, 3, 0.05); yes(m.rope(12, 60, 2, true).bad); yes(!m.rope(12, 10, 2, true).bad); });
});

describe("game simulators", () => {
  it("one millisecond too many halves the rate", () => { near(m.shownRate(17, 60, true), 30, 1e-9); near(m.shownRate(16, 60, true), 60, 1e-9); });
  it("shadows: overlap 0.5 along x", () => { const B = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], r = m.leastOverlap(B(0, 0, 2, 2), B(1.5, 1, 4, 3), [[1, 0], [0, 1]]); near(r.o, 0.5, 1e-12); expect(r.n[0]).toBe(1); yes(m.leastOverlap(B(0, 0, 1, 1), B(2, 0, 3, 1), [[1, 0], [0, 1]]).o < 0); });
  it("tunnelling needs 150 steps a second in the exercise", () => { yes(m.tunnels(30, 149, 0.1, 0.1)); yes(!m.tunnels(30, 151, 0.1, 0.1)); });
  it("a jump reaches the height that was asked for", () => { for (const h of [1, 3, 5]) near(Math.max(...m.jumpRun(h, 0.4, 2, 1).map((p) => p[1])), h, 0.05); yes(Math.max(...m.jumpRun(3, 0.4, 2, 0.2).map((p) => p[1])) < 2); });
  it("A star finds a way as short as Dijkstra's with less looking", () => { const r = rng(9); for (let t = 0; t < 20; t++) { const wall = new Set(); for (let i = 0; i < 400; i++) if (r() < 0.25 && i !== 0 && i !== 399) wall.add(i); const a = m.gridSearch(wall, 20, 20, [0, 0], [19, 19], 1, 1), d = m.gridSearch(wall, 20, 20, [0, 0], [19, 19], 1, 0); expect(a.path?.length).toBe(d.path?.length); yes(a.done.size <= d.done.size); } });
  it("birds that follow each other line up", () => { yes(m.flock(40, 1, 2, 0.5, 150, rng(3)).order > 0.8); yes(m.flock(40, 0, 0, 0, 150, rng(3)).order < 0.5); });
  it("caves: all rock stays rock, all air keeps its walls", () => { yes(m.caves(20, 10, 1, 3, rng(1)).flat().every((v) => v)); yes(!m.caves(20, 10, 0, 3, rng(1))[5][10]); });
  it("a client shows the truth of the past", () => { const N = m.netShown(60, 50, 0, 0, 120, rng(1)); for (const t of [300, 700, 1200]) near(N.shown(t), N.truth(t - 120), 0.05); });
  it("a stronger rock: play paper", () => { const [r, s, p] = m.rpsBalance(2); near(p, 0.5, 1e-12); near(2 * s - p, 0, 1e-12); near(p - 2 * r, 0, 1e-12); near(r - s, 0, 1e-12); });
  it("armour by subtraction and by division", () => { expect(m.hurt(20, 19, "subtract")).toBe(1); near(m.hurt(20, 15, "divide"), 17.39, 0.01); });
});
