#!/usr/bin/env node
/* Training data for the network, from self-play of the current bot.
 *   node lab/netdata.js --rules guobiao --hands 500 --part 1   → lab/data/imit-guobiao-1.bin
 * Each record: the candidate discards' feature vectors and which one the bot played (imitation target).
 * Binary format: per decision  [uint8 K][uint8 chosen][K × DIM float32].
 */
const path = require('path'), fs = require('fs');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { encodeDecision, DIM } = require('./encode.js');
const o = { rules: 'guobiao', hands: 500, part: '1' };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
o.hands = +o.hands;

(async () => {
  const { RAW } = require('./paths.js');
  fs.mkdirSync(RAW, { recursive: true });
  const file = path.join(RAW, `imit-${o.rules}-${o.part}.bin`);
  const chunks = [];
  let decisions = 0;
  for (let h = 0; h < o.hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[o.rules], dealer: h % 4 });
    const agent = {
      async turn(game, seat, opts) {
        const act = await MJ.AI.turn(game, seat, opts);
        if (act.type === 'discard') {
          const { ranked, xs } = encodeDecision(game, seat);
          const chosen = ranked.findIndex((r) => r.tile === act.tile);
          if (chosen >= 0 && xs.length > 1) {
            const buf = Buffer.alloc(2 + xs.length * DIM * 4);
            buf.writeUInt8(xs.length, 0); buf.writeUInt8(chosen, 1);
            xs.forEach((x, k) => x.forEach((val, j) => buf.writeFloatLE(val, 2 + (k * DIM + j) * 4)));
            chunks.push(buf); decisions++;
          }
        }
        return act;
      },
      claim: (...a) => MJ.AI.claim(...a),
    };
    await MJ.playHand(g, [agent, agent, agent, agent]);
  }
  fs.writeFileSync(file, Buffer.concat(chunks));
  console.log(`${o.rules} part ${o.part}: ${o.hands} hands → ${decisions} decisions → ${path.relative(process.cwd(), file)}`);
})();
