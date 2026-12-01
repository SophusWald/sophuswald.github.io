#!/usr/bin/env node
/* Look inside the search bot's decisions: how often it disagrees with the heuristic, and by how much. */
const path = require('path');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { makeSearchBot } = require('./search.js');
const rules = process.argv[2] || 'guobiao', hands = +(process.argv[3] || 6), playouts = +(process.argv[4] || 60);
(async () => {
  const bot = makeSearchBot({ playouts });
  let decisions = 0, differ = 0, allZero = 0;
  const gaps = [];
  for (let h = 0; h < hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[rules], dealer: h % 4 });
    const spy = {
      async turn(game, seat, opts) {
        if (!opts.canHu) {
          const ranked = MJ.rankDiscards(game, seat).slice(0, 6);
          if (ranked.length > 1) {
            const vals = bot.evaluate(game, seat, ranked);
            decisions++;
            const best = bot.pick(vals, 2);
            if (vals.every((v) => v.value === 0)) allZero++;
            if (best.tile !== ranked[0].tile) { differ++; gaps.push(best.value - vals[0].value); }
            if (decisions <= 6) console.log(`wall ${game.wallCount}, 向听 ${ranked[0].shanten}: ` + vals.map((v) => `${MJ.tileName(v.tile).zh} ${v.value.toFixed(2)}`).join(' | '));
          }
        }
        return MJ.AI.turn(game, seat, opts);
      },
      claim: MJ.AI.claim,
    };
    await MJ.playHand(g, [spy, MJ.AI, MJ.AI, MJ.AI]);
  }
  gaps.sort((a, b) => a - b);
  console.log(`${decisions} decisions: all values 0 in ${allZero}, search disagrees with heuristic in ${differ}` +
    (gaps.length ? `, median gain ${gaps[Math.floor(gaps.length / 2)].toFixed(2)} points` : ''));
})();
