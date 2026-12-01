#!/usr/bin/env node
/* Improvement data for the network: rollout values of candidate discards.
 *   node lab/rolldata.js --rules guobiao --hands 100 --part 1 [--k 4 --r 16 --every 0.3]
 *
 * During self-play, at a sampled discard decision of any seat:
 *   - take the top-k candidates (network order),
 *   - r times: re-deal what this player can't see (opponents' hands + wall, same sizes), play the candidate,
 *     and play out the rest of the hand with the heuristic bot in all seats,
 *   - Q(candidate) = average points this player ends the hand with. Same re-deals for every candidate.
 * Output per decision (binary): [uint8 K][K × float32 Q][K × DIM float32 features].
 */
const path = require('path'), fs = require('fs');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { encodeDecision, DIM } = require('./encode.js');
const { makeNetBot, loadNet } = require('./netbot.js');
const { RAW, MODELS } = require('./paths.js');
const o = { rules: 'guobiao', hands: 100, part: '1', k: 4, r: 16, every: 0.3, net: 'net-{rules}.json', seed: 1 };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
for (const k of ['hands', 'k', 'r', 'every', 'seed']) o[k] = +o[k];

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Copy of the game in which everything `seat` can't see is re-dealt at random. */
function redeal(game, seat, rand) {
  const snap = JSON.parse(JSON.stringify(game.toJSON()));
  const hidden = snap.wall.slice();
  for (let s = 0; s < 4; s++) if (s !== seat) hidden.push(...snap.players[s].hand);
  for (let i = hidden.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [hidden[i], hidden[j]] = [hidden[j], hidden[i]]; }
  let p = 0;
  for (let s = 0; s < 4; s++) if (s !== seat) {
    const n = snap.players[s].hand.length;
    snap.players[s].hand = hidden.slice(p, p + n); p += n;
    snap.players[s].lastDrawn = null;
  }
  snap.wall = hidden.slice(p);
  return MJ.Game.fromJSON(snap);
}

/** Points `seat` ends the hand with if it discards `tile` now (rest played by the heuristic bot). */
async function rollout(game, seat, st, tile, rand) {
  const g = redeal(game, seat, rand);
  let first = true;
  const forced = {
    async turn(gg, s, opts) {
      if (first) { first = false; return { type: 'discard', tile }; }
      return MJ.AI.turn(gg, s, opts);
    },
    claim: (...a) => MJ.AI.claim(...a),
  };
  const agents = [0, 1, 2, 3].map((s) => (s === seat ? forced : MJ.AI));
  const res = await MJ.playHand(g, agents, {}, st);
  return res.payments[seat];
}

module.exports = { rollout, redeal };
if (require.main === module) (async () => {
  fs.mkdirSync(RAW, { recursive: true });
  const file = path.join(RAW, `roll-${o.rules}-${o.part}.bin`);
  fs.writeFileSync(file, Buffer.alloc(0)); // written as we go, so progress is visible and nothing is lost
  const R = rng(o.seed * 7777 + (parseInt(o.part, 10) || 0));
  let decisions = 0;
  const t0 = Date.now();
  const haveNet = !!loadNet(path.join(MODELS, o.net.replace('{rules}', o.rules)));
  for (let h = 0; h < o.hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[o.rules], dealer: h % 4 });
    let st = null;
    const queue = [];
    const base = haveNet ? makeNetBot({ file: o.net }) : MJ.AI;
    const agent = {
      async turn(game, seat, opts) {
        if (!opts.canHu && R() < o.every) queue.push({ seat, st: { ...st }, snap: game.toJSON() });
        return base.turn(game, seat, opts);
      },
      claim: (...a) => base.claim(...a),
    };
    await MJ.playHand(g, [agent, agent, agent, agent], { turnStart: (s) => { st = s; } });
    // evaluate the sampled decisions (after the hand, from their snapshots)
    for (const d of queue) {
      const game = MJ.Game.fromJSON(d.snap);
      const { ranked, xs } = encodeDecision(game, d.seat);
      if (ranked.length < 2) continue;
      const net = loadNet(path.join(MODELS, o.net.replace('{rules}', o.rules)));
      const order = ranked.map((_, i) => i);
      if (net) { const s = xs.map((x) => net.score(x)); order.sort((a, b) => s[b] - s[a]); }
      const cand = order.slice(0, Math.min(o.k, order.length));
      const Q = cand.map(() => 0);
      for (let i = 0; i < o.r; i++) {
        const seed = Math.floor(R() * 2 ** 31);
        for (let c = 0; c < cand.length; c++) Q[c] += await rollout(game, d.seat, d.st, ranked[cand[c]].tile, rng(seed)) / o.r;
      }
      const buf = Buffer.alloc(1 + cand.length * 4 + cand.length * DIM * 4);
      buf.writeUInt8(cand.length, 0);
      cand.forEach((ci, c) => {
        buf.writeFloatLE(Q[c], 1 + c * 4);
        xs[ci].forEach((val, j) => buf.writeFloatLE(val, 1 + cand.length * 4 + (c * DIM + j) * 4));
      });
      fs.appendFileSync(file, buf); decisions++;
      if (decisions % 50 === 0) console.log(`${o.rules} part ${o.part}: ${decisions} decisions, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
    }
  }
  console.log(`${o.rules} part ${o.part}: ${o.hands} hands → ${decisions} evaluated decisions in ${((Date.now() - t0) / 1000).toFixed(0)}s → ${file}`);
})();
