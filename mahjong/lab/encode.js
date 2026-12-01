/* What the network sees about one candidate discard: a fixed-length vector of numbers.
 * Built from the planner's analysis of the position *after* the discard (Plan.rank with allUke),
 * the opponent model's deal-in risk, and the situation (draws left, open sets, threat).
 * The heuristic's own ranking is included, so the network starts from what the planner knows and
 * can learn when to deviate.
 */
const path = require('path');
const fs = require('fs');
const MJ = globalThis.MJ;
const { readyFeatures, tileFeatures } = require('./oppfeatures.js');

const oppModels = {};
function oppModel(rid) {
  if (!(rid in oppModels)) {
    const f = path.join(__dirname, 'data', `oppmodel-${rid}.json`);
    oppModels[rid] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  }
  return oppModels[rid];
}
const sig = (z) => 1 / (1 + Math.exp(-z));
const lin = (w, f) => { let z = 0; for (const k of f) z += w[k] || 0; return z; };

const DIM = 43;

/** Analyse a decision: candidates (Plan.rank order) and their feature vectors. */
function encodeDecision(game, seat) {
  const rules = game.rules;
  const ranked = MJ.Plan.rank(game, seat, { allUke: true });
  const p = game.players[seat];
  const unseen = game.unseenFor(seat);
  const pool = unseen.reduce((a, b) => a + b, 0) || 1;
  const c = game.counts(seat);
  const roundsLeft = Math.floor(game.wallCount / 4);
  // opponent model: chance each opponent is ready, and deal-in risk per tile
  const model = oppModel(rules.id);
  const opps = [1, 2, 3].map((k) => (seat + k) % 4);
  const ready = model ? opps.map((q) => sig(lin(model.ready, readyFeatures(game, seat, q)))) : [0, 0, 0];
  const threat = Math.max(...ready);
  const best = ranked[0];
  const xs = ranked.map((o, rank) => {
    const x = new Float64Array(DIM);
    let i = 0;
    const put = (v) => { x[i++] = v; };
    const oneHot = (v, n) => { for (let k = 0; k < n; k++) x[i++] = v === k ? 1 : 0; };
    // hand progress
    oneHot(Math.min(o.shanten, 5), 6);
    put(o.ukeire / pool); put(o.ukeire / 40);
    // ready hand
    const okWaits = o.waits ? o.waits.filter((w) => w.ok && w.count > 0) : [];
    const waitFan = okWaits.length ? okWaits.reduce((a, w) => a + w.count * Math.max(w.ron ?? 0, w.tsumo ?? 0), 0) / Math.max(1, o.valid) : 0;
    put((o.valid || 0) / pool); put(o.valid > 0 ? 1 : 0); put(o.shanten === 0 && !(o.valid > 0) ? 1 : 0); put(waitFan / 30);
    // route
    const hasRoute = o.route && o.routeDist < MJ.Plan.INF;
    put(hasRoute ? 1 : 0);
    oneHot(hasRoute ? Math.min(Math.max(o.routeDist, 0), 6) : -1, 7);
    put(hasRoute ? o.routeUke / pool : 0); put(hasRoute ? o.routeUke / 30 : 0); put(hasRoute ? o.route.fan / 30 : 0);
    // the heuristic's opinion
    oneHot(Math.min(rank, 6), 7);
    put(o.shanten === best.shanten && o.routeDist === best.routeDist ? 1 : 0);
    // the tile thrown away
    const t = o.tile;
    const valueHonor = t >= 31 || (t >= 27 && (t - 27 === p.seatWind || t - 27 === game.roundWind));
    oneHot(t >= 27 ? (valueHonor ? 0 : 1) : (t % 9 === 0 || t % 9 === 8) ? 2 : (t % 9 === 1 || t % 9 === 7) ? 3 : 4, 5);
    put(MJ.tileKeepValue(c, t) / 10);
    // danger of this discard
    let safe = 1;
    if (model) {
      opps.forEach((q, k) => { safe *= 1 - ready[k] * sig(lin(model.tile, tileFeatures(game, seat, q, t, unseen))); });
    }
    put(1 - safe); put(model ? (1 - safe) * model.meanCost / 30 : 0);
    // situation
    put(roundsLeft / 20); put(p.melds.length / 4); put(threat);
    put(unseen[t] / 4);
    if (i !== DIM) throw new Error(`encoding has ${i} features, expected ${DIM}`);
    return x;
  });
  return { ranked, xs };
}

module.exports = { encodeDecision, DIM };
