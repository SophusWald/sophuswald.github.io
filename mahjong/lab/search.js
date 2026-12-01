/* Search bot, iteration 1: Monte Carlo playouts of the rest of the hand.
 *
 * For each promising discard, the rest of the hand is played out many times on shuffles of the tiles this
 * player can't see (the same shuffles for every candidate, so differences come from the discard, not luck):
 *   - before each of our draws, three opponent discards that we may win on (if the hand scores enough)
 *   - our draw: win if the hand is complete and reaches the minimum 番, otherwise discard with a fast policy
 *   - each round, a chance that somebody else wins first (measured from self-play, lab/data/hazard-*.json)
 * A playout is worth what we would be paid. The discard with the highest average wins.
 * Claims, kongs and winning decisions are left to the heuristic bot for now.
 */
const path = require('path');
const fs = require('fs');
const MJ = globalThis.MJ;

const { readyFeatures, tileFeatures } = require('./oppfeatures.js');

// ---------------- opponent model (trained by lab/opptrain.js) ----------------
const oppModels = {};
function oppModelFor(rulesId) {
  if (!(rulesId in oppModels)) {
    const f = path.join(__dirname, 'data', `oppmodel-${rulesId}.json`);
    oppModels[rulesId] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  }
  return oppModels[rulesId];
}
const sig = (z) => 1 / (1 + Math.exp(-z));
const lin = (w, feats) => { let z = 0; for (const k of feats) z += w[k] || 0; return z; };
/** Risk of discarding each tile: P(it deals in) and the expected loss, from the opponent model. */
function riskOf(game, seat, tiles, model) {
  const unseen = game.unseenFor(seat);
  const opps = [1, 2, 3].map((k) => (seat + k) % 4).map((p) => ({ p, ready: sig(lin(model.ready, readyFeatures(game, seat, p))) }));
  const out = new Map();
  for (const t of tiles) {
    let safe = 1, loss = 0;
    for (const { p, ready } of opps) {
      const lp = ready * sig(lin(model.tile, tileFeatures(game, seat, p, t, unseen)));
      safe *= 1 - lp;
      loss += lp * model.meanCost;
    }
    out.set(t, { pDealIn: 1 - safe, loss });
  }
  return out;
}

const hazards = {};
function hazardFor(rulesId) {
  if (!hazards[rulesId]) {
    const f = path.join(__dirname, 'data', `hazard-${rulesId}.json`);
    hazards[rulesId] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).hazard : new Array(40).fill(0.08);
  }
  return hazards[rulesId];
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Choose among evaluated candidates. vals[0] is the heuristic's choice; another candidate only wins if it is
 *  better playout-by-playout (same shuffles) by at least z standard errors. */
function pick(vals, z) {
  let best = vals[0], bestMean = 0;
  for (const v of vals.slice(1)) {
    const n = v.vals.length;
    let m = 0;
    for (let i = 0; i < n; i++) m += v.vals[i] - vals[0].vals[i];
    m /= n;
    let ss = 0;
    for (let i = 0; i < n; i++) ss += (v.vals[i] - vals[0].vals[i] - m) ** 2;
    const se = Math.sqrt(ss / Math.max(1, n - 1) / n);
    if (m > z * se && m > bestMean) { best = v; bestMean = m; }
  }
  return best;
}

function makeSearchBot(cfg = {}) {
  // z: how sure (in standard errors) the playouts must be before overruling the heuristic's first choice
  // defence: weigh each discard's risk of dealing in (needs lab/data/oppmodel-<rules>.json)
  const o = { playouts: 60, candidates: 6, z: 2, defence: false, safeCandidates: 2, name: 'search', ...cfg };
  const base = MJ.makeAI({ fold: false }); // claims and kongs for now

  /** Evaluate candidate discards by playouts. Returns [{tile, value}] */
  function evaluate(game, seat, ranked) {
    const rules = game.rules;
    const minFan = rules.minFan || 1;
    const p = game.players[seat];
    const melds = p.melds;
    const exposed = melds.length;
    const c = game.counts(seat);
    const unseen = game.unseenFor(seat);
    const pool = [];
    for (let t = 0; t < 34; t++) for (let k = 0; k < unseen[t]; k++) pool.push(t);
    const myDraws = Math.floor(game.wallCount / 4);
    const round0 = Math.floor(game.events.filter((e) => e.type === 'discard').length / 4);
    const H = hazardFor(rules.id);
    let seed = game.wallCount * 131 + seat;
    for (let t = 0; t < 34; t++) seed = (seed * 31 + c[t]) >>> 0;

    // shared shuffles + shared "does somebody else win this round" draws
    const shuffles = [], others = [];
    for (let i = 0; i < o.playouts; i++) {
      const r = rng(seed + i * 7919);
      const a = pool.slice();
      for (let j = a.length - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [a[j], a[k]] = [a[k], a[j]]; }
      shuffles.push(a);
      const ow = [];
      for (let s = 0; s <= myDraws; s++) ow.push(r() < (H[Math.min(39, round0 + s)] || 0.2) * 0.75);
      others.push(ow);
    }

    const valueCache = new Map();
    function winValue(h, x, selfDraw) {
      const key = h.join('') + x + (selfDraw ? 'z' : 'r');
      let v = valueCache.get(key);
      if (v !== undefined) return v;
      const cc = h.slice(); cc[x]++;
      const sc = MJ.score({ concealed: cc, melds, winTile: x, selfDraw, seatWind: p.seatWind, roundWind: game.roundWind, rules });
      v = sc && sc.fan >= minFan ? MJ.payments(rules, sc, 0, selfDraw ? null : 1, selfDraw)[0] : 0;
      valueCache.set(key, v);
      return v;
    }
    const sh = (h) => MJ.shanten(h, exposed, rules);

    /** Fast policy: keep the route (if any) as close as possible, then 向听, then the tile-keeping heuristic. */
    function policy(h, route) {
      let best = -1, bestKey = Infinity;
      for (let d = 0; d < 34; d++) {
        if (!h[d]) continue;
        const keep = MJ.tileKeepValue(h, d);
        h[d]--;
        const key = (route ? Math.min(MJ.Plan.distance(route, h, melds, null), 20) * 100 : 0) + sh(h) * 10 + keep * 0.1;
        h[d]++;
        if (key < bestKey) { bestKey = key; best = d; }
      }
      return best;
    }

    function playout(h, route, order, ow) {
      let idx = 0;
      let s = sh(h);
      for (let step = 0; step < myDraws; step++) {
        for (let k = 0; k < 3; k++) {
          const x = order[idx++];
          if (x === undefined) return 0;
          if (s === 0 && rules.allowDiscardWin && h[x] < 4) {
            h[x]++; const win = sh(h) === -1; h[x]--;
            if (win) { const v = winValue(h, x, false); if (v > 0) return v; }
          }
        }
        if (ow[step]) return 0; // somebody else won first
        const x = order[idx++];
        if (x === undefined) return 0;
        if (s === 0) {
          h[x]++; const win = sh(h) === -1; h[x]--;
          if (win) { const v = winValue(h, x, true); if (v > 0) return v; }
        }
        h[x]++;
        const d = policy(h, route);
        h[d]--;
        s = sh(h);
      }
      return 0;
    }

    return ranked.map((cand) => {
      const h0 = c.slice(); h0[cand.tile]--;
      const route = cand.route && cand.routeDist < MJ.Plan.INF ? cand.route : null;
      const vals = new Float64Array(o.playouts);
      for (let i = 0; i < o.playouts; i++) vals[i] = playout(h0.slice(), route, shuffles[i], others[i]);
      return { tile: cand.tile, value: vals.reduce((a, b) => a + b, 0) / o.playouts, vals };
    });
  }

  return {
    name: o.name,
    pick,
    async turn(game, seat, opts) {
      if (opts.canHu) return { type: 'hu' };
      const act = await base.turn(game, seat, opts);
      if (act.type !== 'discard') return act; // kongs
      const ranked = MJ.rankDiscards(game, seat);
      const cands = ranked.slice(0, o.candidates);
      const model = o.defence ? oppModelFor(game.rules.id) : null;
      let risk = null;
      if (model) {
        risk = riskOf(game, seat, ranked.map((r) => r.tile), model);
        // also consider the safest tiles, so that playing safe is an option
        const safest = ranked.slice().sort((a, b) => risk.get(a.tile).loss - risk.get(b.tile).loss);
        for (const r of safest.slice(0, o.safeCandidates)) if (!cands.includes(r)) cands.push(r);
      }
      if (cands.length < 2) return act;
      const vals = evaluate(game, seat, cands);
      if (risk) {
        // Mizukami & Tsuruoka: value = own playout value × P(no deal-in) − expected loss of dealing in
        for (const v of vals) {
          const { pDealIn, loss } = risk.get(v.tile);
          for (let i = 0; i < v.vals.length; i++) v.vals[i] = v.vals[i] * (1 - pDealIn) - loss;
          v.value = v.value * (1 - pDealIn) - loss;
        }
      }
      return { type: 'discard', tile: pick(vals, o.z).tile };
    },
    claim: base.claim,
    evaluate,
  };
}

/**
 * Heuristic bot + "free safety": among discards that are (nearly) as good for the hand as the best one,
 * take the one the opponent model says is least likely to deal in.
 * tol: how much worse (fraction of 进张 / route 进张) a discard may be and still count as "as good".
 */
function makeSafeBot(cfg = {}) {
  const o = { tol: 0, name: 'safe', ...cfg };
  const base = MJ.makeAI({ fold: false });
  return {
    name: o.name,
    async turn(game, seat, opts) {
      const act = await base.turn(game, seat, opts);
      if (act.type !== 'discard') return act;
      const model = oppModelFor(game.rules.id);
      if (!model) return act;
      const ranked = MJ.rankDiscards(game, seat);
      const b = ranked[0];
      const value = (r) => (r.routeDist != null && r.routeDist < MJ.Plan.INF ? r.routeUke : r.ukeire);
      const ok = ranked.filter((r) => r.shanten === b.shanten && (r.routeDist ?? 0) === (b.routeDist ?? 0) &&
        (r.valid > 0) === (b.valid > 0) && value(r) >= value(b) * (1 - o.tol) - 1e-9);
      if (ok.length < 2) return act;
      const risk = riskOf(game, seat, ok.map((r) => r.tile), model);
      ok.sort((x, y) => risk.get(x.tile).loss - risk.get(y.tile).loss);
      return { type: 'discard', tile: ok[0].tile };
    },
    claim: base.claim,
  };
}

module.exports = { makeSearchBot, makeSafeBot };
