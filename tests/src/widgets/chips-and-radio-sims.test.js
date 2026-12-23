// tests/src/widgets/chips-and-radio-sims.test.js
//
// The simulators behind Verilog, chip design, SerDes, data converters and
// radio give known values, and those their pages quote.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as m from "../../../src/widgets/sims/chips-and-radio.js";

const near = (u, v, tol) => { if (!(Math.abs(u - v) <= tol)) throw new Error(`${u} is not within ${tol} of ${v}`); };
const has = (s, i, st, text) => { const l = SIMS[s]({}, st)[i].label; if (!l.includes(text)) throw new Error(`"${l}" lacks "${text}"`); };

describe("Verilog simulators", () => {
  it("three registers delay by three, or by one when written wrongly", () => { const rise = (st) => { const p = SIMS["shift-assign"]({}, st)[3].points; return p.find((q) => q.y === 1).x; }; expect(rise({})).toBe(5); expect(rise({ kind: "= (wrong)" })).toBe(3); });
  it("serial: every byte within 4%, none at 8% for a mixed byte", () => { for (let b = 0; b < 256; b++) for (const e of [-4, 0, 4]) { const u = m.uartRead(b, e); expect(u.byte === b && u.ok).toBe(true); } expect(m.uartRead(75, 8).byte === 75 && m.uartRead(75, 8).ok).toBe(false); });
  it("FPGA timing and synchronisers", () => { has("fpga-timing", 1, {}, "allows 6 LUTs"); near(10 ** m.mtbfYears(9, 0.3, 100, 1), 34, 1); near(m.mtbfYears(5, 0.3, 100, 1) + Math.log10(3.156e7), Math.log10(29 * 60), 0.02); });
});

describe("chip flow simulators", () => {
  it("wafers and yield", () => { expect(m.diesPerWafer(100)).toBe(640); expect(m.diesPerWafer(800)).toBe(64); near(m.yieldOf(100, 0.1), 0.905, 0.001); });
  it("slack: skew helps setup and hurts hold by the same", () => { const a = m.slacks(8, 6, 0.1, 0.2, 0), b = m.slacks(8, 6, 0.1, 0.2, 0.3); near(b[0] - a[0], 0.3, 1e-9); near(b[1] - a[1], -0.3, 1e-9); near(m.slacks(9, 6, 0.1, 0.2, 0)[1], a[1], 1e-12); });
  it("wire delay is quadratic, buffers help long wires", () => { near(m.wireDelay(2, 1200, 170, 0, 80) / m.wireDelay(1, 1200, 170, 0, 80), 4, 1e-9); expect(m.wireDelay(10, 1200, 170, 9, 80) < m.wireDelay(10, 1200, 170, 0, 80) / 4).toBe(true); });
  it("feeding both ends quarters the drop", () => near((1.8 - m.strapVolts(500, 10, 2, 50, false)) / (1.8 - m.strapVolts(250, 10, 2, 50, true)), 4, 1e-6));
  it("annealing beats greed, and never the ideal", () => { let a = 0, g = 0; for (let s = 1; s <= 6; s++) { const A = m.anneal(8, 2, 20000, s); expect(A.end >= A.ideal - 1e-9).toBe(true); a += A.end; g += m.anneal(8, 0, 20000, s).end; } expect(a < g).toBe(true); });
});

describe("serial link simulators", () => {
  it("a pulse sums to its value at zero frequency", () => { for (const [l, b] of [[0, 0], [14, 0], [14, 6]]) { const p = m.pulse(l, b); let s = 0; for (let i = 8; i < p.length; i += 16) s += p[i]; near(s, 10 ** (-b / 20), l ? 0.06 : 0.01); } });
  it("the eye closes with loss and opens with equalisers", () => { const e = (l, f) => m.eye(l, f, 2, 0).open; expect(e(2, "none") > 0.5 && e(14, "none") < 0).toBe(true); expect(e(14, "continuous (CTLE)") > 0.5).toBe(true); expect(e(24, "CTLE and DFE") > e(24, "continuous (CTLE)")).toBe(true); });
  it("no trace is worse than the worst case", () => { const E = m.eye(8, "continuous (CTLE)", 2, 0); for (const [x, y] of E.T) expect(Math.abs(y[x.indexOf(0)]) >= E.open - 1e-6).toBe(true); });
  it("tails of the bell curve", () => { near(10 ** m.logQ(1.96), 0.025, 1e-5); near(m.logQ(7.034), -12, 0.01); near(m.logQ(7.941), -15, 0.01); near(m.logQ(-1), Math.log10(0.8413), 1e-4); });
  it("clock recovery holds, slips without memory", () => { expect(m.cdr(200, 0.004, 0.003, 0.03, 0.4).slips).toBe(0); expect(m.cdr(1000, 0.0015, 0, 0.03, 0.4).slips > 2).toBe(true); expect(m.cdr(1000, 0.0015, 0.003, 0.03, 0.4).slips <= 2).toBe(true); });
  it("four levels cost 9.5 dB", () => near(m.pamRoom(1e-9, 2, 0.001, "best", 40, false) - m.pamRoom(1e-9, 4, 0.001, "best", 40, false), 9.54, 0.01));
});

describe("converter simulators", () => {
  it("SAR agrees with rounding down; the page's 0.635 gives 162", () => { expect(m.sar(0.635, 8).code).toBe(162); for (let i = 0; i < 100; i++) expect(m.sar(i / 100 + 1e-6, 10).code).toBe(Math.floor((i / 100 + 1e-6) * 1024)); expect(m.sar(0.635, 8, 0, 1).code === 162).toBe(false); });
  it("equal parts never go backwards; perfect parts are straight", () => { near(Math.max(...m.dacErrors(8, "binary weights", 0, 1).inl.map(Math.abs)), 0, 1e-9); for (let s = 1; s < 10; s++) expect(Math.min(...m.dacErrors(8, "equal parts", 0.05, s).dnl) > -1).toBe(true); });
  it("1.5 bits forgive a quarter of the reference", () => { has("pipeline-residue", 0, { kind: "1.5 bits", off: 25 }, "nothing is lost"); has("pipeline-residue", 0, { off: 5 }, "lost for good"); });
  it("sigma-delta: the average is the input", () => { for (const o of [1, 2]) near(m.modulate(Array(4000).fill(0.3), o).reduce((a, b) => a + b) / 4000, 0.3, 0.002); });
  it("jitter: 1 ps at 100 MHz is 64 dB", () => near(m.jitterSnr(1e8, 1e-12), 64.04, 0.01));
});

describe("radio simulators", () => {
  it("dipole gains", () => { near(10 * Math.log10(m.wireGain(0.5)(Math.PI / 2)), 2.15, 0.01); near(m.wireGain(0.02)(Math.PI / 2), 1.5, 0.002); expect(m.wireGain(0.5)(0)).toBe(0); });
  it("path loss, and noise in a chain", () => { near(m.pathLoss(0.1, 2440), 80.2, 0.05); near(m.pathLoss(850, 137.9), 133.8, 0.05); expect(m.pathLoss(1, 2440, "city") > m.pathLoss(1, 2440)).toBe(true); near(m.friis([[0.8, 20], [3, -3], [6, 0]]), 1.04, 0.01); near(m.friis([[3, -3], [0.8, 20], [6, 0]]), 3.9, 0.05); near(m.friis([[1, 15], [8, 0]]), 1.55, 0.03); });
  it("constellations have power 1, and errors as expected", () => { for (const k of ["BPSK", "QPSK", "8-PSK", "16-QAM", "64-QAM"]) { const C = m.constellation(k); near(C.reduce((s, [a, b]) => s + a * a + b * b, 0) / C.length, 1, 1e-9); expect(m.received(k, 40, 0, 1).wrong).toBe(0); } near(m.received("QPSK", 7, 0, 3, 40000).wrong / 40000, 2 * 0.01264, 0.003); });
  it("mixing: the image lands on the station", () => { has("mixer-image", 3, { show: "after" }, "two signals"); has("mixer-image", 3, { show: "after", filt: 40 }, "only the wanted"); });
  it("fewer samples without a filter fold neighbours in", () => { has("sdr-tuning", 0, { shift: -400, dec: 8 }, "folded"); has("sdr-tuning", 0, { shift: -400, dec: 8, cut: 100 }, "clean"); });
});
