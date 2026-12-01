#!/usr/bin/env node
/* Train the opponent model (logistic regression on named one-hot features) from lab/data/opp-<rules>.jsonl.
 *   node lab/opptrain.js --rules guobiao   → lab/data/oppmodel-guobiao.json
 * Two models: P(opponent ready) and P(tile wins for them | ready), plus the average cost of dealing in.
 * Reports quality on held-out data (20%): log-loss and AUC against a base-rate-only model.
 */
const path = require('path'), fs = require('fs');
const o = { rules: 'guobiao', epochs: 4, lr: 0.1, l2: 1e-6 };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
o.epochs = +o.epochs; o.lr = +o.lr; o.l2 = +o.l2;

const { RAW } = require('./paths.js');
const lines = fs.readFileSync(path.join(RAW, `opp-${o.rules}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
// split by position (data are in game order, so this keeps whole games together, roughly)
const cut = Math.floor(lines.length * 0.8);
const sets = (rows) => {
  const ready = rows.map((r) => [r.r, r.y]);
  const tile = rows.filter((r) => r.t).flatMap((r) => r.t.map(([f, y]) => [f, y]));
  const costs = rows.filter((r) => r.t).flatMap((r) => r.t.filter(([, y]) => y).map(([, , c]) => c));
  return { ready, tile, costs };
};
const train = sets(lines.slice(0, cut)), test = sets(lines.slice(cut));

const sig = (z) => 1 / (1 + Math.exp(-z));
function fit(data) {
  const w = new Map(), g2 = new Map(); // Adagrad
  for (let e = 0; e < o.epochs; e++) {
    for (let i = data.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [data[i], data[j]] = [data[j], data[i]]; }
    for (const [f, y] of data) {
      let z = 0; for (const k of f) z += w.get(k) || 0;
      const g = sig(z) - y;
      for (const k of f) {
        const gk = g + o.l2 * (w.get(k) || 0);
        const a = (g2.get(k) || 0) + gk * gk; g2.set(k, a);
        w.set(k, (w.get(k) || 0) - o.lr * gk / Math.sqrt(a + 1e-8));
      }
    }
  }
  return w;
}
const predict = (w, f) => { let z = 0; for (const k of f) z += w.get(k) || 0; return sig(z); };
function evaluate(w, data) {
  let ll = 0; const ps = [];
  for (const [f, y] of data) { const p = Math.min(1 - 1e-6, Math.max(1e-6, predict(w, f))); ll -= y ? Math.log(p) : Math.log(1 - p); ps.push([p, y]); }
  ps.sort((a, b) => a[0] - b[0]);
  let pos = 0, neg = 0, rankSum = 0;
  ps.forEach(([, y], i) => { if (y) { pos++; rankSum += i + 1; } else neg++; });
  const auc = pos && neg ? (rankSum - pos * (pos + 1) / 2) / (pos * neg) : NaN;
  return { logloss: +(ll / data.length).toFixed(4), auc: +auc.toFixed(3) };
}
function baseRate(data) { const p = data.reduce((a, [, y]) => a + y, 0) / data.length; return { p: +p.toFixed(4), logloss: +(-(p * Math.log(p) + (1 - p) * Math.log(1 - p))).toFixed(4) }; }

const wReady = fit(train.ready.slice());
const wTile = fit(train.tile.slice());
const top = (w, n) => [...w].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, n).map(([k, x]) => `${k} ${x >= 0 ? '+' : ''}${x.toFixed(2)}`).join(', ');
const meanCost = train.costs.reduce((a, b) => a + b, 0) / Math.max(1, train.costs.length);

console.log(`${o.rules}: ${train.ready.length} train / ${test.ready.length} test opponent samples, ${train.tile.length} / ${test.tile.length} tile samples`);
console.log(`  ready:  base rate ${JSON.stringify(baseRate(test.ready))}  model ${JSON.stringify(evaluate(wReady, test.ready))}`);
console.log(`  tile:   base rate ${JSON.stringify(baseRate(test.tile))}  model ${JSON.stringify(evaluate(wTile, test.tile))}`);
console.log(`  average cost of dealing in: ${meanCost.toFixed(1)} points`);
console.log(`  strongest ready features: ${top(wReady, 8)}`);
console.log(`  strongest tile features:  ${top(wTile, 10)}`);

const model = { rules: o.rules, trainedOn: train.ready.length, ready: Object.fromEntries(wReady), tile: Object.fromEntries(wTile), meanCost };
fs.writeFileSync(path.join(__dirname, 'data', `oppmodel-${o.rules}.json`), JSON.stringify(model));
