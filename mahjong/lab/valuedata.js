#!/usr/bin/env node
/* Self-play data for the value model: after every discard, the features of the resulting position, and
 * (once the hand is over) whether that player won and what they scored.
 *   node lab/valuedata.js --rules guobiao --hands 2000 --eps 0.15   → lab/data/value-guobiao.jsonl
 * eps: chance of playing the 2nd or 3rd best discard instead, so that the data also covers alternatives.
 */
const path = require('path'), fs = require('fs');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { afterFeatures } = require('./value.js');
const o = { rules: 'guobiao', hands: 2000, eps: 0.15, part: '' };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
o.hands = +o.hands; o.eps = +o.eps;

(async () => {
  const { RAW } = require('./paths.js');
  fs.mkdirSync(RAW, { recursive: true });
  const file = path.join(RAW, `value-${o.rules}${o.part ? '-' + o.part : ''}.jsonl`);
  const out = fs.createWriteStream(file);
  let rows = 0, wins = 0;
  for (let h = 0; h < o.hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[o.rules], dealer: h % 4 });
    const rec = [[], [], [], []];
    const agent = {
      async turn(game, seat, opts) {
        if (opts.canHu) return { type: 'hu' };
        const ranked = MJ.Plan.rank(game, seat, { allUke: true });
        const i = Math.random() < o.eps ? 1 + Math.floor(Math.random() * Math.min(2, ranked.length - 1)) : 0;
        const pick = ranked[Math.min(i, ranked.length - 1)];
        rec[seat].push(afterFeatures(game, seat, pick));
        return { type: 'discard', tile: pick.tile };
      },
      claim: (...a) => MJ.AI.claim(...a),
    };
    const res = await MJ.playHand(g, [agent, agent, agent, agent]);
    for (let s = 0; s < 4; s++) {
      const won = res.type === 'win' && res.winner === s ? 1 : 0;
      wins += won;
      for (const f of rec[s]) { out.write(JSON.stringify([f, won, res.payments[s]]) + '\n'); rows++; }
    }
    if (h % 200 === 199) process.stderr.write(`  ${h + 1} hands, ${rows} positions\r`);
  }
  out.end();
  console.log(`${o.rules}: ${o.hands} hands → ${rows} positions (${wins} wins) → ${path.relative(process.cwd(), file)}`);
})();
