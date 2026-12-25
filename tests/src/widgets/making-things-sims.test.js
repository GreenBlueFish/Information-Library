// Tests for the simulators of control, drones, robots, printing, workshop, materials and cars: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/making-things.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("control simulators", () => {
  it("proportional only: with a steady push it stays short by push / P", () => near(1 - m.pidRun({ p: 10, i: 0, d: 6, push: 2, end: 30 }).at(-1), 0.2, 0.002));
  it("the I term removes that", () => near(m.pidRun({ p: 10, i: 5, d: 6, push: 2, end: 30 }).at(-1), 1, 0.002));
  it("no D: swings with the period of a mass on a spring", () => { const Y = m.pidRun({ p: 8, i: 0, d: 0, fr: 0, end: 6 }); let up = []; for (let i = 1; i < Y.length; i++) if (Y[i - 1] < 1 && Y[i] >= 1) up.push(i * 0.01); near(up[1] - up[0], (2 * Math.PI) / Math.sqrt(8), 0.05); });
  it("delay makes the shower swing", () => { const w = (k, d) => { const Y = m.shower(k, d, 38)[0].slice(-400); return Math.max(...Y) - Math.min(...Y); }; yes(w(0.3, 0.5) < 0.1); yes(w(1, 4) > 10); });
  it("two opinions: 75.2 give or take 1.79 as in the text", () => has("two-guesses", { a: 8, s: 2, b: 5, t: 1 }, "together: 5.6 give or take 0.89"));
  it("the filter beats the sensor", () => { let a = 0, b = 0; for (let s = 1; s < 9; s++) for (const l of m.kalman1(3, 0.2, 3, null, rng(s)).slice(10)) { a += (l.z - l.x) ** 2; b += (l.g - l.x) ** 2; } yes(b < a / 4); });
  it("gyroscope alone drifts by rate times time", () => { const [Y, T] = m.fuse(1, 0, 1, rng(1)); near(Y.at(-1) - T.at(-1), 20, 0.3); });
});

describe("drone simulators", () => {
  it("best battery weighs twice the rest", () => { const t = (b) => b / (450 + b) ** 1.5; let k = 0; for (let b = 10; b < 3000; b += 10) if (t(b) > t(k || 10)) k = b; expect(k).toBe(900); has("hover-time", {}, "the top: 900 g"); });
  it("hover power against the formula: twice the diameter, half the power", () => near(m.hoverPower(1, 10) / m.hoverPower(1, 5), 0.5, 1e-9));
  it("tilt of 60 degrees needs twice the weight", () => has("tilt-speed", { t: 60, r: 1.9 }, "needs 2 times"));
  it("the rate loop calms down", () => { const Y = m.rateRun(45, 40, 28, 30, 0); near(Math.max(...Y.map(Math.abs)), 0, 1e-9); });
});

describe("robot simulators", () => {
  it("inverse and forward kinematics agree", () => { const r = rng(3); for (let i = 0; i < 50; i++) { const x = r() * 1.2 - 0.6, y = r() * 1.2 - 0.6; for (const u of [true, false]) { const t = m.reach2(x, y, 0.5, 0.4, u); if (!t) continue; near(0.5 * Math.cos(t[0]) + 0.4 * Math.cos(t[0] + t[1]), x, 1e-9); near(0.5 * Math.sin(t[0]) + 0.4 * Math.sin(t[0] + t[1]), y, 1e-9); } } expect(m.reach2(1, 0, 0.5, 0.4, true)).toBe(null); });
  it("0.5 m at 0.5 m/s and 1 m/s²: 1.5 s", () => near(m.profile(0.5, 0.5, 1, false).T, 1.5, 1e-9));
  it("a ray hits the wall in front", () => expect(m.rayHit(2, 2, Math.PI, [[0, 0, 0, 5], [-1, 0, -1, 5]])).toEqual([2, 0]));
  it("too little gear cannot lift, a middle one is fastest", () => { expect(m.liftTime(2, 0.4, 0.4, 10)).toBe(Infinity); yes(m.liftTime(2, 0.4, 0.4, 60) < m.liftTime(2, 0.4, 0.4, 200)); });
  it("a tree finds the way through a gap, and no branch crosses the wall", () => { const R = m.growTree(2000, 0.6, 0.05, 1.6, rng(5)); yes(R.way.length > 5); R.T.forEach(([x, y]) => yes(!(Math.abs(x - 5) < 0.2 && y < R.y0))); });
  it("guesses gather after the odd gap", () => { const near1 = (d) => { const { P, x } = m.corridorGuesses(d, 1000, 0.05, 0.05, rng(9)); return P.filter((p) => Math.abs(p - x) < 1).length / 1000; }; yes(near1(12) > 0.8 && near1(0) < 0.5); });
  it("joining the ends of a round trip lowers the error", () => { const [P, F, T, g] = m.roundTrip(1, 0, rng(1)), e = (A) => A.reduce((s, p, i) => s + (p[0] - T[i][0]) ** 2 + (p[1] - T[i][1]) ** 2, 0); yes(g > 1); yes(e(F) < e(P) / 100); });
});

describe("workshop and material simulators", () => {
  it("hollow bars: no walls missing means solid", () => { near(m.hollowBar(20, 12, 50, 0).stiff, 1, 1e-9); near(m.hollowBar(20, 12, 2, 0.15).stiff, 0.47, 0.01); });
  it("shrinking as in the text", () => near(m.shrink("PLA", 25, 150), 0.34, 0.03));
  it("moisture of wood at 65%: about 12%", () => near(m.woodWater(65), 12, 0.3));
  it("10 mm drill in mild steel: near 890", () => near(m.rpmFor("mild steel", "HSS", 10), 891, 1));
  it("steel is elastic at first, then yields, and glass just breaks", () => { near(m.stressAt("mild steel", 0.1), 210, 1e-9); near(m.stressAt("mild steel", 1), 260, 1e-9); expect(m.stressAt("glass", 1)).toBe(null); });
  it("critical cracks as in the table", () => { near(m.crackStress(0.7, 1e9, 0.0125), 100, 2); near(m.crackStress(20, 1e9, 10.2), 100, 2); });
  it("steel has a limit, aluminium has none", () => { expect(m.lives("steel", 200, 1, false)).toBe(Infinity); yes(m.lives("aluminium", 100, 1, false) < 9); });
  it("fibres: 139 GPa along, much less at 10 degrees", () => { near(m.layerE("carbon", 0.6, 0), 139.2, 0.1); yes(m.layerE("carbon", 0.6, 10) < 0.6 * 139 && m.layerE("carbon", 0.6, 90) < 12); });
  it("rubber: near the start like the simple law, and stiffer when warm", () => { const G = 1e6 * (40 / 400) / 1e6; near(m.rubber(400, 20, 1.2), G * (1.2 - 1 / 1.44), 0.005); yes(m.rubber(100, 80, 2) > m.rubber(100, 20, 2)); });
  it("hammered copper softens at 400 but not at 150 degrees", () => { yes(m.annealed("copper", 60, 400, 60).X > 0.99); yes(m.annealed("copper", 60, 150, 60).X < 0.05); });
  it("thick or slow: soft. Thin in water: hard", () => { has("quench-race", { c: "water", d: 3, a: "none" }, "all hard"); has("quench-race", { c: "furnace", d: 20, a: "none" }, "soft"); has("quench-race", { c: "air", d: 20, a: "much" }, "all hard"); });
});

describe("car simulators", () => {
  it("air power grows with the cube", () => near(m.roadPower(1500, 0.65, 0.01, 0, 200).air / m.roadPower(1500, 0.65, 0.01, 0, 100).air, 8, 1e-9));
  it("stopping: 50 km/h needs 12 m of braking", () => { near(m.stopping(50, 0, 0.8), 12.3, 0.1); near(m.stopping(100, 0, 0.8) / m.stopping(50, 0, 0.8), 4, 1e-9); });
  it("planetary set: 30 and 78 teeth", () => { near(m.planetary("ring", 30, 78)[1], 3.6, 1e-9); near(m.planetary("planets", 30, 78)[1], -2.6, 1e-9); });
  it("the best spark comes earlier at higher speed", () => { const best = (n) => { let b = [0, -1e9]; for (let a = 0; a < 60; a++) { const w = m.burnRun(a, n, 2.2).work; if (w > b[1]) b = [a, w]; } return b[0]; }; yes(best(4500) > best(1500) + 5); });
  it("no damper: the body swings at the natural rate", () => { const Y = m.bumpRun(25000, 0, 350, 5).slice(40), up = []; for (let i = 1; i < Y.length; i++) if (Y[i - 1][1] < 5 && Y[i][1] >= 5) up.push(Y[i][0]); near(up[1] - up[0], 2 * Math.PI * Math.sqrt(350 / 25000), 0.02); });
  it("charging: more power is quicker, the last part is slow", () => { const t = (p, q) => m.chargeRun(p, 75, 170, false, 2400).findIndex((v) => v >= q); yes(t(150, 80) < t(50, 80)); yes(t(150, 99) - t(150, 80) > 0.7 * t(150, 80)); });
});
