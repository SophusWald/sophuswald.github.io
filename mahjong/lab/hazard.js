#!/usr/bin/env node
/* Measures how fast hands end: for each round (4 discards), the chance that somebody wins in that round,
 * given the hand is still going. The search bot uses it to let opponents win in its playouts.
 *   node lab/hazard.js --rules guobiao --hands 2000   → lab/data/hazard-guobiao.json
 */
const path = require('path'), fs = require('fs');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const o = { rules: 'guobiao', hands: 2000 };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
(async () => {
  const ended = new Array(40).fill(0), alive = new Array(40).fill(0);
  for (let h = 0; h < +o.hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[o.rules], dealer: h % 4 });
    const res = await MJ.playHand(g, [MJ.AI, MJ.AI, MJ.AI, MJ.AI]);
    const discards = g.events.filter((e) => e.type === 'discard').length;
    const last = Math.min(39, Math.floor(discards / 4));
    for (let r = 0; r <= last; r++) alive[r]++;
    if (res.type === 'win') ended[last]++;
  }
  const hazard = alive.map((a, r) => (a ? +(ended[r] / a).toFixed(4) : 0.3));
  const file = path.join(__dirname, 'data', `hazard-${o.rules}.json`);
  fs.writeFileSync(file, JSON.stringify({ rules: o.rules, hands: +o.hands, hazard }));
  console.log(o.rules, hazard.slice(0, 22).map((x, i) => `${i}:${x}`).join(' '));
})();
