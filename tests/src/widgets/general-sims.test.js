// tests/src/widgets/general-sims.test.js
//
// The simulators behind the general topics (linear algebra, electromagnetism,
// digital logic, cryptography, climbing) give the known answers.
import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import * as g from "../../../src/widgets/sims/general.js";

const ys = (s) => s.points.map((p) => p.y);
const at = (s, x) => s.points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).y;
const near = (a, b, tol) => expect(Math.abs(a - b) <= tol).toBe(true);

describe("general topic simulators", () => {
  it("least squares: an exact line is recovered and no hand line beats the fit", () => {
    const f = g.fitLine([0, 1, 2, 5], [1, 3, 5, 11]); near(f.m, 2, 1e-12); near(f.c, 1, 1e-12);
    const rms = (s) => Number(s.label.split("error ")[1]);
    for (const [m, c] of [[0.5, 2], [1, 1], [0.95, 0.9], [2, -1]]) {
      const [mine, , best] = SIMS["least-squares-line"]({}, { m, c, outlier: 3 });
      expect(rms(best) <= rms(mine)).toBe(true);
    }
  });
  it("svd: known singular values, and a clean pattern has exactly its rank", () => {
    const s = g.singularValues([[2, 2], [1, 1]]); near(s[0], Math.sqrt(10), 1e-9); near(s[1], 0, 1e-6);
    const [noisy, clean] = SIMS["svd-spectrum"]({}, { rank: 3, noise: 0.1 });
    expect(ys(clean)[2] > 5 && ys(clean)[3] < 1e-5).toBe(true);
    expect(ys(noisy)[3] < 1.4 && ys(noisy)[3] > 0.8).toBe(true);
  });
  it("dipole: zero potential midway between opposite charges", () => {
    near(at(SIMS["dipole-potential"]({}, { q1: 3, q2: -3 })[0], 0), 0, 1e-9);
  });
  it("skin depth of copper: 8.4 mm at 60 Hz and 2.1 µm at 1 GHz", () => {
    near(g.skinDepthAt("copper", 60) * 1e3, 8.4, 0.05); near(g.skinDepthAt("copper", 1e9) * 1e6, 2.06, 0.03);
  });
  it("transmission line: settles to the divider value, and a matched source gives no ringing", () => {
    const [load, src, fin] = SIMS["line-step"]({}, { zs: 20, zl: 500, z0: 50 });
    near(ys(load).at(-1), ys(fin)[0], 0.02); near(ys(src).at(-1), ys(fin)[0], 0.02);
    near(Math.max(...ys(load)), (50 / 70) * (1 + 450 / 550), 1e-9);
    const m = ys(SIMS["line-step"]({}, { zs: 50, zl: 1000, z0: 50 })[0]); near(m[2], m.at(-1), 1e-9);
  });
  it("adder: ripple grows linearly, lookahead by levels", () => {
    const [r, l] = SIMS["adder-delay"]({}, { group: 4, maxbits: 64 }); near(at(r, 64), 129, 0); near(at(l, 64), 12, 0); near(at(l, 65), 12, 0);
  });
  it("cache and Amdahl give the worked answers", () => {
    near(at(SIMS["cache-amat"]({}, { l1: 4, mem: 100 })[1], 5), 9, 1e-9);
    const s = SIMS.amdahl({}, { p: 80, cores: 4 }); near(ys(s[0]).at(-1), 2.5, 1e-9); near(ys(s[1])[0], 5, 1e-9);
  });
  it("avalanche: full cipher reaches half the bits; without mixing the change stays in one nibble", () => {
    near(at(SIMS.avalanche({}, {})[0], 12), 32, 2);
    expect(Math.max(...ys(SIMS.avalanche({}, { mix: "off" })[0])) <= 4).toBe(true);
    near(Math.max(...ys(SIMS.avalanche({}, { sbox: "off" })[0])), 1, 1e-9);
  });
  it("birthday: probability at 2^(n/2) inputs is 1 - exp(-1/2)", () => {
    near(at(SIMS.birthday({}, { bits: 64 })[0], 32), 1 - Math.exp(-0.5), 1e-9);
  });
  it("lwe: small noise decrypts, large noise fails", () => {
    const wrong = (sigma, q) => Number(/\(([\d.]+)%/.exec(SIMS["lwe-noise"]({}, { sigma, q, rows: 60 })[2].label)[1]);
    expect(wrong(3, "769")).toBe(0); expect(wrong(12, "257") > 20).toBe(true);
  });
  it("climbing: the rope model returns its rated force, and anchor legs match the table", () => {
    near(g.peakForce(80, 1.77, 8.8), 8.8, 1e-9);
    const a = SIMS["anchor-angle"]({}, {})[0]; near(at(a, 60), 57.7, 0.1); near(at(a, 90), 70.7, 0.1); near(at(a, 120), 100, 0.1); near(at(a, 150), 193.2, 0.1);
    near(at(SIMS["hip-distance"]({}, { height: 160, feet: 5 })[0], 40), 21.875, 1e-9);
  });
});
