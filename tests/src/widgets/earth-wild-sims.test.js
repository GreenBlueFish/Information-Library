// Tests for the simulators of geology, weather, climate, oceans, ecology, prehistory and animal minds: known results.
import { describe, it, expect } from "../../harness.js";
import * as m from "../../../src/widgets/sims/earth-wild.js";
import { SIMS } from "../../../src/widgets/sims/index.js";
import { rng } from "../../../src/widgets/sims/util.js";

const near = (a, b, e) => { if (!(Math.abs(a - b) <= e)) throw new Error(`${a} is not within ${e} of ${b}`); };
const yes = (v) => expect(!!v).toBe(true);
const has = (name, state, text) => { const l = SIMS[name]({}, state).map((s) => s.label).join(" ; "); if (!l.includes(text)) throw new Error(`"${text}" not in: ${l}`); };

describe("geology simulators", () => {
  it("magnetic field: today normal, a million years ago in the Jaramillo normal, 1.5 reversed", () => { expect(m.polarity(0.1)).toBe(1); expect(m.polarity(0.9)).toBe(-1); expect(m.polarity(1.03)).toBe(1); expect(m.polarity(1.5)).toBe(-1); });
  it("carbon 14 and uranium", () => { near(m.leftOver("carbon 14", 11400), 0.25, 1e-9); near(m.leftOver("uranium 238", 4.47e9), 0.5, 1e-9); });
  it("ice: twice as thick, sixteen times as fast", () => near(m.iceSpeed(200, 5, -2, 200) / m.iceSpeed(100, 5, -2, 100), 16, 1e-6));
  it("quakes with no irregularity come every 400 years", () => { const T = m.quakes(4, 16, 0, rng(1)).T; near(T[1] - T[0], 400, 1e-9); });
  it("one step of magnitude: ten times fewer", () => near(m.quakesAbove(5, false) - m.quakesAbove(6, false), 1, 1e-9));
  it("Ontario lay in the southern tropics in the time of the corals", () => has("plate-drift", {}, "south of the equator"));
});

describe("weather and climate simulators", () => {
  it("dew point of 25 °C and 60%: 16.7", () => { near(m.dewOf(25, 60), 16.7, 0.1); near(m.gramsAt(25, 100), 23, 0.2); });
  it("wet air cools by about 4 to 5 K/km when warm, nearly 10 when very cold", () => { near(m.wetRate(20, 1), 4.2, 0.4); yes(m.wetRate(-40, 9) > 8.8); });
  it("no cloud, no gain: dry air comes down as warm as it went up", () => { const M = m.overMountain(8, 20, 1500, 0); near(M.P.at(-1)[1], 8, 1e-6); yes(m.overMountain(8, 90, 3000, 0).P.at(-1)[1] > 14); });
  it("layers: snow, ice pellets, freezing rain, rain", () => { expect(m.precip(-5, -2, 1500, 900)).toBe("snow"); expect(m.precip(-3, 4, 1500, 900)).toBe("ice pellets"); expect(m.precip(-1, 4, 800, 900)).toBe("freezing rain"); expect(m.precip(4, 4, 1500, 900)).toBe("rain"); });
  it("hurricane wind is strongest at its radius", () => { const w = (r) => m.holland(r, 60, 35); yes(w(35) > w(25) && w(35) > w(50)); near(w(35), Math.sqrt((1.4 / 1.15) * 6000 / Math.E) * 3.6, 1e-6); });
  it("two starts: the smaller the difference, the longer together", () => { const t = (d) => { const A = m.lorenz(1, 2, 20, 30), B = m.lorenz(1 + d, 2, 20, 30); return A.findIndex((v, i) => Math.abs(v - B[i]) > 5); }; yes(t(1e-1) > 0 && t(1e-1) < t(1e-3)); });
  it("doubling carbon dioxide: about 3 degrees with feedbacks, 1.1 without", () => { near(m.planetT(1, 0.29, 560, true) - m.planetT(1, 0.29, 280, true), 3.1, 0.1); near(m.planetT(1, 0.29, 560, false) - m.planetT(1, 0.29, 280, false), 1.12, 0.05); });
  it("two-layer sea ends at the sensitivity", () => near(m.twoLayer(3.7, 3, 1, 1e9, 3000).at(-1)[1], 3, 0.05));
  it("at zero emissions warming stops", () => { const L = m.warmPath(-0.12, 2027, 0); near(L.at(-1)[1], L.at(-20)[1], 0.01); yes(m.warmPath(0, 2027, 0).at(-1)[1] > 3); });
});

describe("ocean simulators", () => {
  it("sound in sea water: near 1500 m/s", () => { near(m.soundV(10, 0), 1490, 2); near(m.soundV(2, 4000), 1525, 4); });
  it("a flat ray at the axis stays there", () => m.soundRay(1000, 2, 18).forEach(([, z]) => yes(z < -600 && z > -1500)));
  it("water at 220 bar boils near 375 °C", () => near(m.boilSea(2200), 376, 4));
  it("the conveyor: full strength without fresh water, half at the tipping point", () => { near(m.boxes2(0, 1, true), 1, 1e-9); near(m.boxes2(1, 1, true), 0.5, 1e-9); yes(m.boxes2(1.1, 1, true) < 0); });
  it("steady fishing: stock at 1 - c / g", () => near(m.fishery(0.2, 0.35, false, 1e3, 1, 300).L.at(-1)[1], 100 * (1 - 0.2 / 0.35), 0.5));
  it("2 degrees for 5 weeks: 10 degree weeks, many die", () => has("bleach-weeks", { a: 2, w: 5 }, "at most 10: many corals die"));
  it("a quarter wave of tuna costs ten tonnes of algae", () => has("food-steps", {}, "costs 10 t"));
});

describe("ecology simulators", () => {
  it("lynx and hare swing with about ten years", () => has("lynx-hare", {}, "every 10 years"));
  it("a tenth of the area: 56% of the species", () => has("island-count", {}, "56%"));
  it("mark and recapture is right on average", () => { let s = 0; for (let i = 0; i < 400; i++) s += m.recapture(250, 50, 40, 0, rng(i + 1)).est; near(s / 400, 250, 14); });
  it("small herds die out more often than large ones", () => { const n = (a, K) => { let g = 0; for (let i = 0; i < 150; i++) g += m.herdRun(a, 0.02, 0.25, K, rng(i * 7 + 1)).at(-1)[1] === 0 ? 1 : 0; return g; }; yes(n(20, 50) > n(200, 1000) + 40); });
  it("warmer spring, earlier frogs", () => yes(m.warmthDay(3, 30, 2) < m.warmthDay(0, 30, 2) - 7));
  it("more fat, further, and never backwards", () => { yes(m.flightKm(10, 0.45, 15) > 2 * m.flightKm(10, 0.2, 15)); near(m.flightKm(10, 0.3, -30), 0, 1e-9); });
  it("without fire maples win in the end", () => { const e = m.succession(0, true).at(-1); yes(e[3] > 0.6); });
});

describe("prehistory and animal mind simulators", () => {
  it("Alexander: a person with 1.5 m stride walks at about 5 km/h", () => near(m.alexander(1.5, 0.26), 5.3, 0.3));
  it("thigh of 580 mm round: about 8 tonnes", () => near(m.boneMass(580 / Math.PI / 10, false) / 1000, 8.1, 0.2));
  it("14 of 20 by luck: 5.8%", () => near(m.luck(14, 20, 0.5), 0.0577, 0.0003));
  it("stones: 13 to raise 5 cm in a tube of 5 cm", () => has("crow-pitcher", {}, "13 stones"));
  it("noon Sun in the south, morning in the east", () => { near(m.sunAzimuth(12), 180, 0.5); yes(m.sunAzimuth(8) > 70 && m.sunAzimuth(8) < 110); near(m.sunAzimuth(8) + m.sunAzimuth(16), 360, 0.5); });
  it("an exact ant comes home, stilts overshoot", () => { near(m.antWalk(200, 0, 0, rng(3)).miss, 0, 1e-9); yes(m.antWalk(200, 0, 0.5, rng(3)).miss > 1); });
  it("most nests find the short way when it is half as long", () => { let k = 0; for (let i = 0; i < 40; i++) k += m.twoWays(2, 2, 0.02, rng(i * 3 + 1)).at(-1)[1] > 80 ? 1 : 0; yes(k > 28); });
  it("a trick spreads faster if they watch each other", () => { const at = (c) => m.fashion(100, c, 0.001, 2).findIndex((q) => q[1] > 50); yes(at(0.4) > 0 && at(0.4) < at(0.2)); });
  it("lying pays only up to a point", () => { const g = (f) => m.liarGain(f, 5, 100); yes(g(0.6) > g(0.1) && g(0.6) > g(0.95)); });
  it("elephants stand hardly any hunting, hares much", () => { near(m.herdGrowth(0.3, 0, 0.05) - 1, 0.0325, 1e-9); yes(m.herdGrowth(3, 0, 0.3) - 1 > 0.5); });
});
