#!/usr/bin/env node
/* Old coach (rules of thumb in js/ai.js) vs learned opponent model, on the same self-play positions:
 *   who is ready?  – old: threat level from open sets / flush signs / late wall; new: P(ready)
 *   is this tile dangerous? – old: danger(); new: P(deal-in) – label: does it really win for someone ready
 */
const path = require('path'), fs = require('fs');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { readyFeatures, tileFeatures } = require('./oppfeatures.js');
const rules = process.argv[2] || 'guobiao', hands = +(process.argv[3] || 300);
const model = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', `oppmodel-${rules}.json`), 'utf8'));
const sig = (z) => 1 / (1 + Math.exp(-z)), lin = (w, f) => f.reduce((z, k) => z + (w[k] || 0), 0);
function auc(pairs) {
  // pairs [score, label]; ties count half
  const s = pairs.slice().sort((a, b) => a[0] - b[0]);
  let pos = 0, neg = 0, sum = 0, i = 0;
  while (i < s.length) { let j = i; while (j < s.length && s[j][0] === s[i][0]) j++; const avg = (i + j + 1) / 2; for (let k = i; k < j; k++) if (s[k][1]) { pos++; sum += avg; } else neg++; i = j; }
  return (sum - pos * (pos + 1) / 2) / (pos * neg);
}
function readyLabel(game, p) {
  const q = game.players[p]; const c = MJ.toCounts(q.hand);
  if (MJ.shanten(c, q.melds.length, game.rules) !== 0) return null;
  const wins = new Set();
  for (const w of MJ.waits(c, q.melds.length, game.rules)) { const sc = game.scoreIf(p, c, w, false); if (sc && sc.ok) wins.add(w); }
  return wins.size ? wins : null;
}
(async () => {
  const readyOld = [], readyNew = [], tileOld = [], tileNew = [];
  for (let h = 0; h < hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[rules], dealer: h % 4 });
    const spy = {
      async turn(game, seat, opts) {
        if (!opts.canHu && Math.random() < 0.5) {
          const ths = MJ.Danger.threats(game, seat, false), unseen = game.unseenFor(seat); // old rules of thumb
          const held = [...new Set(game.players[seat].hand)];
          const wins = [1, 2, 3].map((k) => readyLabel(game, (seat + k) % 4));
          ths.forEach((th, k) => {
            const p = (seat + 1 + k) % 4;
            readyOld.push([th.level, wins[k] ? 1 : 0]);
            readyNew.push([sig(lin(model.ready, readyFeatures(game, seat, p))), wins[k] ? 1 : 0]);
          });
          for (const t of held) {
            const dealsIn = wins.some((w) => w && w.has(t)) ? 1 : 0;
            tileOld.push([MJ.Danger.danger(game, seat, t, ths, unseen), dealsIn]);
            let safe = 1;
            [1, 2, 3].forEach((k) => { const p = (seat + k) % 4; safe *= 1 - sig(lin(model.ready, readyFeatures(game, seat, p))) * sig(lin(model.tile, tileFeatures(game, seat, p, t, unseen))); });
            tileNew.push([1 - safe, dealsIn]);
          }
        }
        return MJ.AI.turn(game, seat, opts);
      },
      claim: MJ.AI.claim,
    };
    await MJ.playHand(g, [spy, spy, spy, spy]);
  }
  const f = (x) => x.toFixed(3);
  console.log(`${rules} (${hands} hands, ${readyOld.length} opponent checks, ${tileOld.length} tile checks):`);
  console.log(`  who is ready?          old coach AUC ${f(auc(readyOld))}   learned model AUC ${f(auc(readyNew))}`);
  console.log(`  is this tile a winner? old coach AUC ${f(auc(tileOld))}   learned model AUC ${f(auc(tileNew))}`);
})();
