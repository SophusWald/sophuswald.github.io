#!/usr/bin/env node
/* Train the value model: P(this player wins the hand | position after a discard).
 *   node lab/valuetrain.js --rules guobiao   → lab/data/valuemodel-guobiao.json */
const path = require('path'), fs = require('fs');
const { fit, evaluate, baseRate, top } = require('./logreg.js');
const o = { rules: 'guobiao' };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
const { RAW, MODELS } = require('./paths.js');
const dir = RAW;
const files = fs.readdirSync(dir).filter((f) => f.startsWith(`value-${o.rules}`) && f.endsWith('.jsonl')).sort();
const rows = files.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
const cut = Math.floor(rows.length * 0.8);
const data = rows.map(([f, y]) => [f, y]);
const train = data.slice(0, cut), test = data.slice(cut);
const w = fit(train, { epochs: 3 });
console.log(`${o.rules}: ${train.length} train / ${test.length} test positions`);
console.log(`  win:  base rate ${JSON.stringify(baseRate(test))}  model ${JSON.stringify(evaluate(w, test))}`);
console.log(`  strongest features: ${top(w, 12)}`);
fs.writeFileSync(path.join(MODELS, `valuemodel-${o.rules}.json`), JSON.stringify({ rules: o.rules, n: train.length, w: Object.fromEntries(w) }));
