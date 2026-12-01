/* Bot registry for the test bench. Each entry builds a fresh agent {turn, claim} – add new bots here.
 * Bots must be deterministic (or seeded) so that duplicate matches are fair.
 */
const MJ = globalThis.MJ;
const { makeSearchBot, makeSafeBot } = require('./search.js');
const { rankByValue } = require('./value.js');
const { makeNetBot } = require('./netbot.js');

const BOTS = {
  // the current computer player (heuristic: efficiency + routes to enough 番 + folding)
  current: () => MJ.makeAI({ name: 'current' }),
  // ablations: switch one idea off at a time to see what it is worth
  nofold: () => MJ.makeAI({ name: 'nofold', fold: false }),
  oldfold: () => MJ.makeAI({ name: 'oldfold', model: false }), // folding with the old rules of thumb
  novalue: () => MJ.makeAI({ name: 'novalue', value: false }),
  noclaim: () => MJ.makeAI({ name: 'noclaim', claim: false }),
  nokong: () => MJ.makeAI({ name: 'nokong', kong: false }),
  // a weak reference point: efficiency only, never claims, never folds
  simple: () => MJ.makeAI({ name: 'simple', fold: false, value: false, claim: false, kong: false }),
  // stage 2: Monte Carlo playouts over the top heuristic discards
  search: () => makeSearchBot({ playouts: 100 }),
  search200: () => makeSearchBot({ name: 'search200', playouts: 200 }),
  // stage 2b: + defence from the learned opponent model
  searchdef: () => makeSearchBot({ name: 'searchdef', playouts: 100, defence: true }),
  // planning: rank discards by expected value instead of route distance
  ev: () => MJ.makeAI({ name: 'ev', ev: true }),
  // planning v2: learned value model (P(win) from self-play) × payout
  value: () => MJ.makeAI({ name: 'value', rankFn: (g, s) => rankByValue(g, s) }),
  valuewin: () => MJ.makeAI({ name: 'valuewin', rankFn: (g, s) => rankByValue(g, s, { points: false }) }),
  // the neural network (stage 3): imitation of the current bot, later improved by self-play
  net: () => makeNetBot(),
  net1: () => makeNetBot({ name: 'net1', file: 'net1-{rules}.json' }),
  // heuristic + "free safety": safest among discards that are (nearly) as good for the hand
  safe0: () => makeSafeBot({ name: 'safe0', tol: 0 }),
  safe10: () => makeSafeBot({ name: 'safe10', tol: 0.1 }),
  safe25: () => makeSafeBot({ name: 'safe25', tol: 0.25 }),
};

module.exports = { BOTS };
