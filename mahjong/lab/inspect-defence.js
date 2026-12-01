#!/usr/bin/env node
/* At every discard: what did the opponent model think the risk was, and did the tile actually deal in? */
const path = require('path');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { readyFeatures, tileFeatures } = require('./oppfeatures.js');
const fs = require('fs');
const rules = process.argv[2] || 'guobiao', hands = +(process.argv[3] || 200);
const model = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', `oppmodel-${rules}.json`), 'utf8'));
const sig = (z) => 1 / (1 + Math.exp(-z)), lin = (w, f) => f.reduce((z, k) => z + (w[k] || 0), 0);
(async () => {
  const bins = Array.from({ length: 6 }, () => ({ n: 0, dealt: 0 }));
  const edges = [0.01, 0.03, 0.06, 0.1, 0.2];
  let safer = 0, risky = 0;
  for (let h = 0; h < hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[rules], dealer: h % 4 });
    const pending = [];
    const spy = {
      async turn(game, seat, opts) {
        const act = await MJ.AI.turn(game, seat, opts);
        if (act.type === 'discard') {
          const unseen = game.unseenFor(seat);
          const risk = (t) => { let safe = 1; for (let k = 1; k <= 3; k++) { const p = (seat + k) % 4; safe *= 1 - sig(lin(model.ready, readyFeatures(game, seat, p))) * sig(lin(model.tile, tileFeatures(game, seat, p, t, unseen))); } return 1 - safe; };
          const r = risk(act.tile);
          const minR = Math.min(...[...new Set(game.players[seat].hand)].map(risk));
          if (r > 0.1) { risky++; if (minR < r / 3) safer++; }
          pending.push({ r, tile: act.tile, seat, n: game.events.length });
        }
        return act;
      },
      claim: MJ.AI.claim,
    };
    const res = await MJ.playHand(g, [spy, MJ.AI, MJ.AI, MJ.AI]);
    for (const d of pending) {
      let b = 0; while (b < edges.length && d.r >= edges[b]) b++;
      bins[b].n++;
      if (res.type === 'win' && !res.selfDraw && res.from === 0 && d === pending[pending.length - 1]) bins[b].dealt++;
    }
  }
  console.log(`${rules}: seat-0 discards by predicted deal-in risk → how often that discard really dealt in`);
  bins.forEach((b, i) => console.log(`  risk ${i ? '≥' + edges[i - 1] : '<' + edges[0]}${i < edges.length ? ' <' + edges[i] : ''}: ${b.n} discards, dealt in ${b.dealt} (${b.n ? (b.dealt / b.n * 100).toFixed(1) : 0}%)`));
  console.log(`  discards with predicted risk > 10%: ${risky}; of those, a tile with < 1/3 of the risk was available: ${safer}`);
})();
