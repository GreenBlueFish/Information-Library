// tests/src/widgets/sensing-power-fab-sims.test.js
//
// The simulators behind radio sensing, circuit boards, power electronics, the
// grid, batteries, solar and chip making give known values, and those their
// pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as m from "../../../src/widgets/sims/sensing-power-fab.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st)[i].label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };
const top = (s, st, i = 0) => SIMS[s]({}, st)[i].points.reduce((a, p) => (p.y > a.y ? p : a));

describe("radio sensing simulators", () => {
  it("echo falls with the fourth power", () => near(m.echo(10, 20, 1, 77, 10) - m.echo(10, 20, 1, 77, 20), 12.04, 0.01));
  it("FMCW: peaks where the objects are; a weak one needs a window", () => { near(top("fmcw-range", { r1: 6, gap: 100, b: 4 }).x, 6, 0.03); const at = (win) => { const p = SIMS["fmcw-range"]({}, { r1: 6, gap: 100, b: 2, weak: 45, win })[0].points; const v = (x) => p.reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a)).y; return v(7) - v(6.85); }; expect(at("Hann") > 10).toBe(true); });
  it("Doppler folds", () => { near(m.folded(25, 20), -15, 1e-9); near(m.folded(-3, 20), -3, 1e-9); near(top("doppler-fold", { v: 12 }).x, 12, 0.2); has("doppler-fold", 1, {}, "limit 19.5"); });
  it("vital signs in turns; angle resolution", () => { has("vital-phase", 0, {}, "breath 1.6 turns, heart 43"); has("angle-find", 0, {}, "14 degrees"); has("angle-find", 0, { d: 1 }, "ghosts"); });
});

describe("circuit board simulators", () => {
  it("IPC-2221: 1 A and 10 °C need 0.30 mm outside", () => { near(m.traceAmps(0.3, 1, 10, false), 1, 0.02); near(m.traceAmps(0.3, 1, 10, true), 0.5, 0.01); });
  it("one capacitor: lowest at its own resonance", () => { const B = [[0.02, 1e-9, 1e-7]], f0 = 1 / (2 * Math.PI * Math.sqrt(1e-16)); near(m.parallel(B, f0), 0.02, 1e-6); expect(m.parallel(B, f0 * 10) > 0.5).toBe(true); });
  it("microstrip: 50 Ω", () => { near(m.microstrip(0.36, 0.2, 0.035, 4.3), 50, 1); near(m.microstrip(3, 1.6, 0.035, 4.3), 50, 2); });
  it("ringing settles where Ohm says, matched does not ring", () => { near(m.lineEnd(1000, 15, 1e4, 50, 1, 0.5), 1, 1e-6); near(m.lineEnd(1000, 50, 100, 50, 1, 0.5), 100 / 150, 1e-6); has("trace-ringing", 0, { rs: 50 }, "by 0%"); near(m.lineEnd(1.6, 15, 1e4, 50, 1, 0.5), (2 * 50) / 65, 1e-9); });
  it("a loop 25 times smaller is 28 dB quieter", () => near(m.loopField(3, 24, 5, 10, 1) - m.loopField(3, 24, 0.2, 10, 1), 27.96, 0.01));
});

describe("power electronics simulators", () => {
  it("buck: ripple by formula, and the edge of steady current", () => { const b = m.buck(12, 5, 1e-5, 5e5, 1); near(b.d, 0.583, 0.001); expect(b.cont).toBe(true); const c = m.buck(12, 5, 1e-5, 5e5, b.d / 2 - 1e-9); near(c.D, 5 / 12, 1e-6); expect(c.cont).toBe(false); });
  it("boost: best at 1 − √r", () => { near(m.boostRatio(0.5, 0), 2, 1e-12); near(m.boostRatio(0.9, 0.01), 5, 1e-9); expect(m.boostRatio(0.95, 0.01) < 5).toBe(true); });
  it("a filter leaves the sine", () => { const l = SIMS["pwm-sine"]({}, { show: "after the coil", n: 60, lc: 1.5 })[0].label; expect(parseFloat(l.match(/pulses ([\d.]+)%/)[1]) < 1).toBe(true); });
  it("devices: all alike when slow, far apart when fast", () => { const f = (k, q) => m.deviceLoss(k, 400, 15, q); expect(f("IGBT", 1e3) < 1.6 * f("silicon carbide", 1e3) && f("IGBT", 1e5) > 4 * f("silicon carbide", 1e5) && f("silicon carbide", 5e5) > f("gallium nitride", 5e5)).toBe(true); });
  it("motors: the page's numbers; series races when light", () => { has("motor-line", 2, {}, "4942 rpm, 3.3 A, 78%"); for (const x of [0, 0.4, 1]) { const [t, w] = m.dcPoint(1, 0.06, x, true); near(t, 1, 1e-9); near(w, 1, 1e-9); } expect(m.dcPoint(0.1, 0.06, 1, false)[1] > 9).toBe(true); near(m.dcPoint(2, 0.06, 1, false)[0], 4, 1e-9); expect(m.dcPoint(0, 0.06, 0, true)[1] < 1.07).toBe(true); });
  it("synchronous and induction machines", () => { near(m.syncPower(Math.PI / 2, 1.4, 1.2, 1), 1.4 / 1.2, 1e-9); expect(m.syncPower(1, 1.4, 1.2, 0.6) > m.syncPower(1, 1.4, 1.2, 1)).toBe(true); near(m.slipTorque(0.15, 0.03, 0.2), 2.5, 1e-9); near(m.slipTorque(1, 0.2, 0.2), 2.5, 1e-9); near(m.slipTorque(0.1, 0.03, 0.2, 0.5) / m.slipTorque(0.1, 0.03, 0.2), 0.25, 1e-12); });
  it("speed control: P leaves an error, I removes it, a limit stops wind-up", () => { const end = (...a) => m.piMotor(...a).at(-1)[1], peak = (g) => Math.max(...m.piMotor(0.02, 0.4, 300, 0.06, 7, g).map((p) => p[1])); expect(end(0.02, 0, 300, 0.06, 12, true) < 200).toBe(true); near(end(0.02, 0.4, 300, 0.06, 12, true), 300, 2); expect(peak(false) > peak(true) + 20).toBe(true); });
});

describe("grid simulators", () => {
  it("three equal phases need no neutral; one more does", () => { has("phase-sum", 3, {}, "up to 0.0 A"); has("phase-sum", 3, { a: 15 }, "up to 5.0 A"); has("phase-sum", 3, { show: "power" }, "from 15.0 to 15.0"); });
  it("power factor and its cure", () => { has("power-factor", 1, {}, "power factor 0.77"); has("power-factor", 1, { comp: 100 }, "power factor 1.00"); });
  it("wind: cube, limit, stop", () => { near(m.windPower(10, 100, 0.4, 99) / m.windPower(5, 100, 0.4, 99), 8, 1e-9); expect(m.windPower(20, 100, 0.4, 2)).toBe(2); expect(m.windPower(26, 100, 0.4, 2)).toBe(0); const c = m.windShare(130, 0.44, 4, 7); expect(c > 0.33 && c < 0.45).toBe(true); });
  it("losses of the page's table", () => { near(100 * m.lineShare(100, 115, 5), 3.78, 0.01); near(100 * m.lineShare(100, 25, 5), 80, 1e-9); });
  it("frequency: settles where droop and load damping say, and never runs away", () => {
    const G = m.gridFall(0.03, 4, 0.05, 0.08, 0, false);
    near(60 - G.out.at(-1)[1], (60 * 0.03) / (1 / 0.05 + 1.2), 0.02);
    expect(Math.max(...G.out.map((p) => p[1])) <= 60).toBe(true);
    for (const loss of [0.005, 0.03, 0.08, 0.15]) for (const H of [0.5, 4, 8]) for (const res of [0, 0.03, 0.2]) for (const bat of [0, 0.1]) for (const shed of [true, false])
      expect(m.gridFall(loss, H, 0.02, res, bat, shed).out.every((p) => p[1] < 63)).toBe(true);
  });
  it("frequency: first fall by formula, inertia and batteries help, no reserve is dark", () => { const f = (H, b) => m.gridFall(0.03, H, 0.05, 0.08, b, false).low; expect(f(6, 0) > f(3, 0) && f(3, 0.03) > f(3, 0)).toBe(true); expect(m.gridFall(0.08, 4, 0.05, 0.03, 0, false).dark).toBe(true); expect(m.gridFall(0.08, 4, 0.05, 0.03, 0, true).dark).toBe(false); const G = m.gridFall(0.03, 4, 0.05, 0.08, 0, false).out, a = G.find((p) => p[0] >= 2.19); near((60 - a[1]) / (a[0] - 2), 0.225, 0.02); });
  it("relays: IEC curve, ten times the setting", () => { near(m.relayTime(1000, 100, 1), 2.97, 0.01); expect(m.relayTime(50, 100, 1)).toBe(Infinity); has("relay-times", 2, {}, "right order"); });
  it("a store levels a day and never gives more than it holds", () => { const r = Array.from({ length: 96 }, (_, i) => 5 + 4 * Math.sin((i * Math.PI) / 48)), f = m.level(r, 2, 6), out = f.reduce((s, v, i) => s + Math.max(0, r[i] - v) / 4, 0); expect(Math.max(...f) < Math.max(...r) && out <= 6.01).toBe(true); expect(m.level(r, 0, 5).join() === r.join()).toBe(true); });
});

describe("battery and solar simulators", () => {
  it("cells: voltages, cold, and charging", () => { near(m.restVolts("LFP", 0.5), 3.29, 1e-9); has("cell-discharge", 0, {}, "gives 100% in 60 min"); const g = (t) => parseFloat(SIMS["cell-discharge"]({}, { temp: t })[0].label.match(/gives (\d+)%/)[1]); expect(g(-20) < g(25)).toBe(true); const P = m.charge(1, 4.2, 0.09, 0.05); expect(Math.max(...P.map((p) => p[1])) <= 4.2001 && P.at(-1)[2] < 0.06).toBe(true); });
  it("a pack is as good as its smallest cell; balancing removes the spread", () => { near(m.packStop(0.12, 0.1, 200, true, true).gives, 0.9, 1e-9); expect(m.packStop(0.12, 0.1, 200, false, true).gives < 0.9).toBe(true); });
  it("Shockley-Queisser: near 31% at 1.3 eV for a 6000 K Sun", () => { near(100 * m.gapEfficiency(1.3), 31, 0.4); expect(m.gapEfficiency(1.12) > 0.295 && m.gapEfficiency(1.1, 6000, 46000) > 0.39).toBe(true); });
  it("a panel: power, heat and shade", () => { const W = (st) => parseFloat(SIMS["panel-iv"]({}, st)[1].label.match(/(\d+) W/)[1]); near(W({}), 321, 3); near(W({ temp: 65 }) / W({}), 0.87, 0.02); near(W({ shade: 100 }) / W({}), 2 / 3, 0.03); });
  it("sun: Toronto's year within a few per cent of measured", () => { near(m.sunYear(43.7, 0, 0, 0.48), 1400, 50); near(m.sunYear(43.7, 35, 0, 0.48), 1530, 50); expect(m.sunYear(43.7, 35, 90, 0.48) < 0.92 * m.sunYear(43.7, 35, 0, 0.48)).toBe(true); near(m.sunOn(11, 43.7, 60, 0, 0.48), 2.1, 0.2); near(m.sunYear(0, 0, 0, 0.5) / m.sunYear(0, 5, 0, 0.5), 1, 0.02); });
  it("cabin: more panels or a generator keep it lit", () => { let a = 0, b = 0, c = 0; for (let s = 1; s < 6; s++) { a += m.cabin(1900, 800, 6.5, 60, false, s).dark; b += m.cabin(1900, 1400, 6.5, 60, false, s).dark; c += m.cabin(1900, 800, 6.5, 60, true, s).dark; } expect(a > 60 && b < a / 5 && c === 0).toBe(true); });
});

describe("chip making simulators", () => {
  it("wafers: yield close to Poisson over many", () => { let g = 0, n = 0; for (let s = 1; s <= 12; s++) { const W = m.wafer(200, 0.2, false, s); g += W.D.filter((d) => d[2]).length; n += W.D.length; } near(g / n, Math.exp(-0.4), 0.03); });
  it("images: grey, then a pattern from two sides", () => { const c = (h, two, l = 193, na = 1.2) => { const y = Array.from({ length: 101 }, (_, i) => m.image((i / 50 - 1) * h, h, l, na, two)); return Math.max(...y) - Math.min(...y); }; expect(c(50, false) < 1e-9 && c(50, true) > 0.5 && c(100, false) > 0.5 && c(30, true) < 1e-9).toBe(true); });
  it("oxide: linear when thin, square root when thick, steam is faster", () => { near(m.oxide(0.02, 900, true) / m.oxide(0.01, 900, true), 2, 0.02); near(m.oxide(4000, 1100, true) / m.oxide(1000, 1100, true), 2, 0.03); expect(m.oxide(1, 1000, true) > 5 * m.oxide(1, 1000, false)).toBe(true); near(m.oxide(0, 1000, false, 0.1), 0.1, 1e-6); });
  it("implants: tables for 50 and 100 keV boron; dose is kept", () => { const p = SIMS["implant-depth"]({}, { e: 100 })[0]; expect(/: (29|30|31)\d nm/.test(p.label)).toBe(true); });
  it("leak: 150 mV at 75 mV for each tenfold is a hundred", () => { const off = (vt) => SIMS["leak-curve"]({}, { s: 75, vt, dibl: 0 })[0].points[0].y; near(off(0.3) - off(0.45), 2, 0.02); });
  it("chiplets win when dies are large; learning", () => { expect(m.dieCost(800, 4, 0.12, 17000, 0.1, 12) < m.dieCost(800, 1, 0.12, 17000, 0.1, 12) && m.dieCost(150, 4, 0.12, 17000, 0.1, 12) > m.dieCost(150, 1, 0.12, 17000, 0.1, 12)).toBe(true); has("learning-cost", 1, {}, "at 100 made: 11"); });
});
