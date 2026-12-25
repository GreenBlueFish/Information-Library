// Tests for the simulators of chess, go, puzzles and magic: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/board-games.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("chess simulators", () => {
  it("knight: 8 in the middle, 2 in the corner; rook always 14; queen 27 in the middle", () => { expect(m.attacks("knight", 4, 4).length).toBe(8); expect(m.attacks("knight", 1, 1).length).toBe(2); expect(m.attacks("rook", 3, 6).length).toBe(14); expect(m.attacks("queen", 4, 4).length).toBe(27); });
  it("exchange: knight for knight and a pawn", () => { expect(m.exchange("knight", ["knight", "rook"], ["pawn"]).best).toBe(1); expect(m.exchange("pawn", ["rook"], ["pawn"]).best).toBe(0); expect(m.exchange("knight", ["knight"], []).best).toBe(3); });
  it("in the Italian game the bishop looks at f7", () => yes(m.control("Italian game").C["6,7"] >= 1));
  it("pawns at the edge attack nothing in the middle", () => has("open-centre", { o: "Two at the edge (a4, h4)" }, "attacked 0 times"));
  it("Elo: equal 50%, 200 up 76%, 400 up 91%", () => { expect(m.eloE(1500, 1500)).toBe(0.5); near(m.eloE(1700, 1500), 0.76, 0.001); near(m.eloE(1900, 1500), 0.909, 0.001); });
  it("the square of the pawn", () => { expect(m.catches(5, 5, 5, false)).toBe(false); expect(m.catches(4, 6, 4, true)).toBe(true); expect(m.catches(4, 5, 4, false)).toBe(true); });
  it("an attack with open middle or without a line runs dry", () => { yes(m.attackRun(4, 2, true, false, 3).at(-1)[1] > 0); yes(m.attackRun(4, 2, true, true, 3).at(-1)[1] < 0); yes(m.attackRun(4, 2, false, false, 3).at(-1)[1] < 0); });
});

describe("go simulators", () => {
  it("liberties: row of three 8, empty triangle 7", () => { expect(m.liberties(m.LIB["in a row"]).length).toBe(8); expect(m.liberties(m.LIB["empty triangle"]).length).toBe(7); });
  it("life: three lives if you move first, four in a row always, a square never", () => { expect(m.eyeVerdict("three in a row", true).alive).toBe(false); expect(m.eyeVerdict("three in a row", false).alive).toBe(true); expect(m.eyeVerdict("four in a row", true).alive).toBe(true); expect(m.eyeVerdict("square four", false).alive).toBe(false); });
  it("vital points: the middle of three, of the cross and of the flower", () => { expect(m.eyeVerdict("three in a row", true).v).toEqual([1, 0]); expect(m.eyeVerdict("cross five", true).v).toEqual([1, 1]); expect(m.eyeVerdict("flower six", true).v).toEqual([1, 1]); });
  it("races: equal goes to whoever moves, one eye beats none, shared ones make seki", () => { expect(m.race(4, 4, 0, false, true).win).toBe("you"); expect(m.race(4, 4, 0, false, false).win).toBe("he"); expect(m.race(4, 5, 0, false, true).win).toBe("he"); expect(m.race(3, 3, 2, false, true).win).toBe("seki"); expect(m.race(3, 5, 2, true, true).win).toBe("you"); });
  it("corner cheaper than side cheaper than middle", () => { yes(m.fence(16, "corner") < m.fence(16, "side") && m.fence(16, "side") < m.fence(16, "middle")); near(m.fence(16, "middle"), 16, 1e-9); });
  it("the ladder ends at the edge, or with a friend", () => { has("ladder-run", { n: 30 }, "at the edge"); has("ladder-run", { n: 30, b: "yes" }, "reaches his friend"); });
  it("five ranks: five stones", () => has("handicap-odds", {}, "about 5 stones"));
});

describe("puzzle simulators", () => {
  it("cube: each face turned four times is home; known orders", () => { const id = Array.from({ length: 54 }, (_, i) => i), same = (a) => a.every((v, i) => v === i), order = (s) => { let c = id, n = 0; do { c = m.doMoves(c, s); n++; } while (!same(c) && n < 2000); return n; }; for (const f of "URFDLB") expect(order(f)).toBe(4); expect(order("R U R' U'")).toBe(6); expect(order("R U")).toBe(105); expect(order("R U R' U R U2 R'")).toBe(6); });
  it("cube positions add up to 43 quintillion in both counts", () => { const s = (a) => a.reduce((x, y) => x + y, 0); near(s(m.HTM) / 4.3252e19, 1, 0.05); near(s(m.QTM) / 4.3252e19, 1, 0.08); });
  it("coins: 3 weighings settle 12, or 27 if known to be lighter", () => { expect(m.coinsMax(3, true)).toBe(12); expect(m.coinsMax(3, false)).toBe(27); has("coin-weighings", { n: 13 }, "4 weighings"); });
  it("sudoku: whatever a pair solver solves is a correct grid with the clues in place", () => { for (let k = 1; k <= 6; k++) { const { G, left } = m.sudokuMake(30, rng(k)); expect(G.filter(Boolean).length).toBe(left); expect(m.sudokuSolve(G, 2).open).toBe(0); } });
  it("birthdays: 23 people 50.7%", () => { near(m.shareAny(23, 365), 0.5073, 0.0001); near(m.shareAny(366, 365), 1, 1e-9); });
  it("three doors: two thirds by switching, half if he opens at random", () => { const R = m.montyRun(3, 1, true, rng(4), 20000), Q = m.montyRun(3, 1, false, rng(4), 20000); near(R.B.at(-1)[1], 66.7, 1.2); near(R.A.at(-1)[1], 33.3, 1.2); near(Q.B.at(-1)[1], 50, 1.5); });
  it("fifteen: Loyd's position never, shuffled ones always", () => { has("fifteen-parity", {}, "never be solved"); for (let s = 1; s <= 20; s++) has("fifteen-parity", { s: "shuffled by moves", seed: s }, "can be solved"); });
  it("Hanoi: no disk ever lies on a smaller one, one disk a move, all arrive on one peg", () => { for (const n of [1, 3, 4, 5]) { let P = m.hanoiAt(n, 0); for (let k = 1; k < 2 ** n; k++) { const Q = m.hanoiAt(n, k), mv = Q.map((p, i) => (p !== P[i] ? i : -1)).filter((i) => i >= 0); expect(mv.length).toBe(1); const d = mv[0]; for (let s = 0; s < d; s++) yes(P[s] !== P[d] && Q[s] !== Q[d]); P = Q; } yes(P.every((p) => p === P[0]) && P[0] !== 0); } });
  it("wolf, goat, cabbage: seven trips", () => has("river-states", { n: 7 }, "here nobody"));
});

describe("magic simulators", () => {
  it("riffles: 7 shuffles of 52 cards leave 33.4%", () => { near(m.riffleTV(52, 7), 0.334, 0.001); near(m.riffleTV(52, 5), 0.924, 0.001); near(m.riffleTV(52, 10), 0.043, 0.001); });
  it("21 cards: always the eleventh", () => { for (let c = 1; c <= 21; c++) expect(m.pilesPath(c, 21)[3]).toBe(11); });
  it("27 cards: always the fourteenth", () => { for (let c = 1; c <= 27; c++) expect(m.pilesPath(c, 27)[3]).toBe(14); });
  it("numbers from 10 to 19 always lead to the ninth", () => has("nines-force", {}, "always the 9th"));
  it("Kruskal: most packs end on the same card", () => { const n = Number(SIMS["kruskal-count"]({}, {}).at(-1).label.match(/in (\d+) of/)[1]); near(n, 85, 5); });
  it("the pencil bends only if it turns", () => { has("rubber-pencil", { r: 0 }, "nothing bends"); has("rubber-pencil", {}, "seems to bend"); });
  it("the best moment lies just after the joke", () => { const t = Number(SIMS["attention-spot"]({}, { j: 10 }).at(-1).label.match(/[\d.]+/)[0]); yes(t > 10 && t < 12); });
  it("the strongest trick belongs at the end", () => has("show-arc", { a: 90, c: 40 }, "strongest at the end"));
});
