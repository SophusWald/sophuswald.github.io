/* Learned value of a position ("chance that I win this hand from here"), used to rank discards.
 *
 * Features describe the situation *after* a candidate discard, from the planner's analysis (Plan.rank):
 * tiles still needed, how many tiles help, the route and its value, the wait when ready, draws left.
 * Data: lab/valuedata.js (self-play with a little exploration). Training: lab/valuetrain.js.
 */
const path = require('path');
const fs = require('fs');
const MJ = globalThis.MJ;
const { predict } = require('./logreg.js');

const b = (x, edges) => { let i = 0; while (i < edges.length && x >= edges[i]) i++; return i; };

/** Features of the position after discarding candidate o (an entry of Plan.rank with allUke). */
function afterFeatures(game, seat, o) {
  const rid = game.rules.id;
  const pool = game.unseenFor(seat).reduce((x, y) => x + y, 0) || 1;
  const left = b(Math.floor(game.wallCount / 4), [3, 6, 9, 12, 16]);
  const melds = game.players[seat].melds.length;
  const f = [`bias:${rid}`, `left${left}`, `melds${melds}`];
  const sh = Math.min(o.shanten, 5);
  f.push(`sh${sh}`, `sh${sh}_left${left}`);
  f.push(`uke${b(o.ukeire / pool, [0.05, 0.1, 0.2, 0.35])}_sh${sh}`);
  if (o.valid > 0) {
    // ready with winning tiles worth enough
    f.push(`valid${b(o.valid, [2, 4, 6, 9])}`, `valid${b(o.valid, [2, 4, 6, 9])}_left${left}`);
  } else if (o.shanten === 0) f.push('deadWait', `deadWait_left${left}`);
  if (o.route && o.routeDist < MJ.Plan.INF) {
    const d = Math.min(o.routeDist, 6);
    f.push(`rd${d}`, `rd${d}_left${left}`, `rd${d}_sh${sh}`);
    f.push(`ruke${b(o.routeUke / pool, [0.03, 0.06, 0.12, 0.25])}_rd${d}`);
    f.push(`route:${o.route.keys.join('+')}`);
    f.push(`rfan${b(o.route.fan, [4, 8, 12, 16, 24])}`);
  } else f.push('noRoute', `noRoute_sh${sh}`);
  return f;
}

/** Rough 番 of the hand this candidate is heading for (for the payout). */
function fanEstimate(game, o) {
  if (o.valid > 0) {
    const ok = o.waits.filter((w) => w.ok && w.count > 0);
    return ok.reduce((x, w) => x + w.count * Math.max(w.ron ?? 0, w.tsumo ?? 0), 0) / Math.max(1, o.valid);
  }
  const bonus = game.rules.id === 'guobiao' ? 3 : 1;
  if (o.route && o.routeDist < MJ.Plan.INF) return o.route.fan + bonus;
  return game.rules.minFan || 1;
}

const models = {};
function modelFor(rulesId) {
  if (!(rulesId in models)) {
    const file = path.join(__dirname, 'data', `valuemodel-${rulesId}.json`);
    models[rulesId] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).w : null;
  }
  return models[rulesId];
}

/** Rank discards by learned P(win) × payout. `points`: false = rank by win chance only. */
function rankByValue(game, seat, { points = true } = {}) {
  const ranked = MJ.Plan.rank(game, seat, { allUke: true });
  const w = modelFor(game.rules.id);
  if (!w) return ranked;
  for (const o of ranked) {
    o.pWin = predict(w, afterFeatures(game, seat, o));
    o.ev = points ? o.pWin * MJ.Plan.payout(game.rules, fanEstimate(game, o)) : o.pWin;
  }
  return ranked.map((o, i) => [o, i]).sort((x, y) => y[0].ev - x[0].ev || x[1] - y[1]).map(([o]) => o);
}

module.exports = { afterFeatures, fanEstimate, rankByValue };
