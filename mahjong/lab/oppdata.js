#!/usr/bin/env node
/* Collect training data for the opponent model from self-play (the engine knows everyone's hidden tiles).
 *   node lab/oppdata.js --rules guobiao --hands 800  → lab/data/opp-guobiao.jsonl
 * One line per (viewer about to discard, opponent): ready features + label, and for ready opponents the tile
 * features + "wins" label for every tile kind the viewer holds, plus what that win would cost the viewer.
 */
const path = require('path'), fs = require('fs');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { readyFeatures, tileFeatures } = require('./oppfeatures.js');

const o = { rules: 'guobiao', hands: 800, every: 2, seed: 7 };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
o.hands = +o.hands; o.every = +o.every;

/** Ron-winning tiles of p (13 tiles), with what each would cost the discarder. */
function ronWins(game, p, discarder) {
  const q = game.players[p];
  const c = MJ.toCounts(q.hand);
  if (MJ.shanten(c, q.melds.length, game.rules) !== 0) return null;
  const wins = new Map();
  for (const w of MJ.waits(c, q.melds.length, game.rules)) {
    const sc = game.scoreIf(p, c, w, false);
    if (sc && sc.ok) wins.set(w, -MJ.payments(game.rules, sc, p, discarder, false)[discarder]); // what the discarder pays
  }
  return wins.size ? wins : null;
}

(async () => {
  const { RAW } = require('./paths.js');
  fs.mkdirSync(RAW, { recursive: true });
  const file = path.join(RAW, `opp-${o.rules}.jsonl`);
  const out = fs.createWriteStream(file);
  let decisions = 0, lines = 0, ready = 0;
  for (let h = 0; h < o.hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[o.rules], dealer: h % 4 });
    const spy = (agent) => ({
      async turn(game, seat, opts) {
        if (!opts.canHu && (decisions++ % o.every === 0)) {
          const unseen = game.unseenFor(seat);
          const held = [...new Set(game.players[seat].hand)];
          for (let k = 1; k <= 3; k++) {
            const p = (seat + k) % 4;
            const wins = ronWins(game, p, seat);
            const rec = { r: readyFeatures(game, seat, p), y: wins ? 1 : 0 };
            if (wins) {
              ready++;
              rec.t = held.map((t) => [tileFeatures(game, seat, p, t, unseen), wins.has(t) ? 1 : 0, wins.get(t) || 0]);
            }
            out.write(JSON.stringify(rec) + '\n'); lines++;
          }
        }
        return agent.turn(game, seat, opts);
      },
      claim: (...a) => agent.claim(...a),
    });
    await MJ.playHand(g, [spy(MJ.AI), spy(MJ.AI), spy(MJ.AI), spy(MJ.AI)]);
    if (h % 100 === 99) process.stderr.write(`  ${h + 1} hands, ${lines} samples (${ready} ready)\r`);
  }
  out.end();
  console.log(`${o.rules}: ${o.hands} hands → ${lines} opponent samples, ${ready} ready (${(ready / lines * 100).toFixed(1)}%) → ${path.relative(process.cwd(), file)}`);
})();
