// tests/src/widgets/neurotheory.test.js
//
// The claims the computational neuroscience pages make about their plots,
// checked against published or closed-form values. (sims.test.js already checks
// that every simulator is finite and deterministic.)

import { describe, it, expect } from "../../harness.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { siegertRate } from "../../../src/widgets/sims/neurotheory.js";
import { orientationField, findPinwheels } from "../../../src/widgets/types/orientation-map.js";

const ys = (s) => s.points.map((p) => p.y);
const near = (a, b, tol) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${a} is not within ${tol} of ${b}`); };
const at = (s, x) => s.points.reduce((a, p) => (Math.abs(p.x - x) < Math.abs(a.x - x) ? p : a)).y;

describe("widgets/neurotheory", () => {
  it("siegert: tends to the noise-free LIF rate as noise vanishes", () => {
    near(siegertRate(20, 0.01), 1000 / (2 + 10 * Math.log(20 / 5)), 0.01);
    expect(siegertRate(12, 4) > 1).toBe(true); // fires below threshold with noise
  });
  it("brunel-rate: g = 5 at twice the threshold drive gives about 38 Hz (Brunel 2000, Fig. 8)", () => {
    near(at(SIMS["brunel-rate"]({}, { g: 5 })[0], 2), 38, 2);
  });
  it("isn-paradox: extra inhibitory drive lowers I when wEE > 1 and raises it when wEE < 1", () => {
    const I = (wEE) => ys(SIMS["isn-paradox"]({}, { wEE })[1]);
    expect(I(2)[30] < I(2)[0]).toBe(true);
    expect(I(0.5)[30] > I(0.5)[0]).toBe(true);
  });
  it("ssn: weak stimuli add supralinearly, strong ones sublinearly", () => {
    const [, two, sum] = SIMS.ssn({}, {});
    expect(two.points[5].y > sum.points[5].y).toBe(true);
    expect(two.points[35].y < sum.points[35].y).toBe(true);
  });
  it("ring-model: recurrent tuning is sharper than its input and its width ignores contrast", () => {
    const width = (contrast) => ys(SIMS["ring-model"]({}, { contrast })[0]).filter((y) => y > 0.5).length;
    expect(width(1) < 45).toBe(true);
    expect(width(1)).toBe(width(3));
  });
  it("neural-field: a bump outlives the cue only with moderate inhibition", () => {
    const peak = (inhibition) => Math.max(...ys(SIMS["neural-field"]({}, { inhibition })[1]));
    expect(peak(0.6) > 1).toBe(true);
    expect(peak(1.6) < 0.1).toBe(true);
  });
  it("hopfield: recall is near perfect at low load and fails past 0.138 N", () => {
    const o = ys(SIMS.hopfield({}, {})[0]);
    expect(o[1] > 0.97).toBe(true);
    expect(o.at(-1) < 0.8).toBe(true);
  });
  it("jansen-rit: p = 220 oscillates near 10 Hz, p = 90 is silent", () => {
    const o = SIMS["jansen-rit"]({}, { p: 220 })[0].points, m = o.reduce((a, p) => a + p.y, 0) / o.length;
    const ups = o.filter((p, i) => i > 0 && p.y >= m && o[i - 1].y < m).length;
    near(ups / 2, 10.5, 1.5);
    const q = ys(SIMS["jansen-rit"]({}, { p: 90 })[0]);
    expect(Math.max(...q) - Math.min(...q) < 0.05).toBe(true);
  });
  it("montbrio: a transient step leaves the network in its high state (bistability)", () => {
    const r = ys(SIMS.montbrio({}, {})[0]);
    expect(r.at(-1) > 5 * at(SIMS.montbrio({}, {})[0], 8)).toBe(true);
  });
  it("random-rnn: activity dies for g < 1 and persists for g > 1", () => {
    const end = (g) => Math.max(...SIMS["random-rnn"]({}, { g }).map((s) => Math.max(...ys(s).slice(-60).map(Math.abs))));
    expect(end(0.8) < 0.01).toBe(true);
    expect(end(1.5) > 0.2).toBe(true);
  });
  it("calcium-plasticity: post-before-pre depresses, pre-before-post potentiates", () => {
    const s = SIMS["calcium-plasticity"]({}, {})[0];
    expect(at(s, -25) < -0.1 && at(s, 15) > 0.1).toBe(true);
    near(at(s, -80), 0, 0.06);
  });
  it("inhibitory-plasticity: the rate returns to target after excitation doubles", () => {
    const r = ys(SIMS["inhibitory-plasticity"]({}, { target: 5 })[0]);
    near(r[199], 5, 0.1); near(r.at(-1), 5, 0.1);
  });
  it("td-learning: the error moves from reward to cue, and omission gives a dip", () => {
    const early = SIMS["td-learning"]({}, { trial: 1 })[0], late = SIMS["td-learning"]({}, { trial: 200 })[0];
    near(at(early, 15), 1, 1e-9); near(at(late, 15), 0, 0.02); expect(at(late, 4) > 0.7).toBe(true);
    expect(at(SIMS["td-learning"]({}, { trial: 200, last: "reward omitted" })[0], 15) < -0.9).toBe(true);
  });
  it("interneuron-motif: driving VIP silences SST and raises E", () => {
    const [E, , SST] = SIMS["interneuron-motif"]({}, {});
    expect(E.points.at(-1).y > 1.3 * E.points[0].y).toBe(true);
    expect(SST.points.at(-1).y < 0.5 * SST.points[0].y).toBe(true);
  });
  it("lognormal-share: with sigma 1 the strongest 10% carry about 39% of the weight", () => {
    near(at(SIMS["lognormal-share"]({}, { sigma: 1 })[0], 10), 39, 2);
  });
  it("orientation-map: a narrow-band random map has about pi pinwheels per spacing squared", () => {
    let n = 0;
    for (let seed = 1; seed <= 12; seed++) n += findPinwheels(orientationField({ wavelength: 0.8, bandwidth: 0, seed, n: 96 })).length;
    near((n / 12 / 16) * 0.64, Math.PI, 0.35);
  });
});
