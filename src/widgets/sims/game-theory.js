// src/widgets/sims/game-theory.js
//
// Simulator for the Game Theory pages: the zero-sum game with row winnings
// [[3, -1], [-2, 1]] worked on the Nash Equilibrium page.

import { num, curve } from "./util.js";

/** Row's expected winnings against each column mix q, for P(Top) = p. */
export function mixedGuarantee(config, state) {
  const p = Math.min(1, Math.max(0, num(state, config, "p", 0.8)));
  const left = 5 * p - 2;
  const right = 1 - 2 * p;
  return [
    curve(`your mix, held to ${Math.min(left, right).toFixed(2)}`, (q) => q * left + (1 - q) * right, 0, 1, 2),
    curve("value of the game, 1/7", () => 1 / 7, 0, 1, 2),
  ];
}
