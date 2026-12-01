#!/usr/bin/env node
/* Train the discard network on recorded decisions.
 *   imitation: node lab/nettrain.js --rules guobiao --prefix imit --epochs 6           → lab/data/net-guobiao.json
 *   rollouts:  node lab/nettrain.js --rules guobiao --prefix roll --init net-guobiao.json --tau 2 --mix 0.3 --out net1-guobiao.json
 * Rollout data gives each evaluated candidate a value Q (points); the target is softmax(Q / tau).
 * --mix: fraction of imitation decisions mixed in, so the network keeps what it knew about other candidates.
 * Reports agreement with the target's best candidate and, for rollout data, the regret: points lost per
 * decision compared with the best evaluated candidate (lower is better).
 */
const path = require('path'), fs = require('fs');
const { MLP, Adam, trainEpoch } = require('./nn.js');
const { DIM } = require('./encode.js');
const o = { rules: 'guobiao', prefix: 'imit', epochs: 6, hidden: '64,32', lr: 0.002, out: '', init: '', tau: 2, mix: 0 };
const v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
o.epochs = +o.epochs; o.lr = +o.lr; o.tau = +o.tau; o.mix = +o.mix;

function load(file) {
  const buf = fs.readFileSync(file);
  const out = [];
  let p = 0;
  while (p < buf.length) {
    const K = buf.readUInt8(p), chosen = buf.readUInt8(p + 1); p += 2;
    const xs = [];
    for (let k = 0; k < K; k++) { const x = new Float64Array(DIM); for (let j = 0; j < DIM; j++) x[j] = buf.readFloatLE(p + (k * DIM + j) * 4); xs.push(x); }
    p += K * DIM * 4;
    out.push({ xs, q: xs.map((_, k) => (k === chosen ? 1 : 0)) });
  }
  return out;
}

/** Rollout records: [uint8 K][K × float32 Q][K × DIM features] → soft targets softmax(Q/tau). */
function loadRoll(file) {
  const buf = fs.readFileSync(file);
  const out = [];
  let p = 0;
  while (p < buf.length) {
    const K = buf.readUInt8(p); p += 1;
    const Q = []; for (let k = 0; k < K; k++) Q.push(buf.readFloatLE(p + k * 4)); p += K * 4;
    const xs = [];
    for (let k = 0; k < K; k++) { const x = new Float64Array(DIM); for (let j = 0; j < DIM; j++) x[j] = buf.readFloatLE(p + (k * DIM + j) * 4); xs.push(x); }
    p += K * DIM * 4;
    const mx = Math.max(...Q), e = Q.map((q) => Math.exp((q - mx) / o.tau)), z = e.reduce((a, b) => a + b, 0);
    out.push({ xs, Q, q: e.map((x) => x / z) });
  }
  return out;
}

const { RAW, MODELS } = require('./paths.js');
const dir = RAW;
const pick = (prefix) => fs.readdirSync(dir).filter((f) => f.startsWith(`${prefix}-${o.rules}-`) && f.endsWith('.bin')).sort();
const files = pick(o.prefix);
const all = files.flatMap((f) => (o.prefix === 'roll' ? loadRoll : load)(path.join(dir, f)));
const cut = Math.floor(all.length * 0.9);
let train = all.slice(0, cut);
const test = all.slice(cut);
if (o.mix > 0) {
  const imit = pick('imit').flatMap((f) => load(path.join(dir, f)));
  const n = Math.floor(train.length * o.mix / (1 - o.mix));
  for (let i = imit.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [imit[i], imit[j]] = [imit[j], imit[i]]; }
  train = train.concat(imit.slice(0, n));
}
const net = o.init ? MLP.fromJSON(JSON.parse(fs.readFileSync(path.join(MODELS, o.init), 'utf8')).net) : new MLP([DIM, ...o.hidden.split(',').map(Number), 1]);
const opt = new Adam(net, { lr: o.lr });
const agree = (data) => {
  let ok = 0, firstOk = 0, regret = 0, regretFirst = 0;
  for (const d of data) {
    const p = net.probs(d.xs);
    const top = p.indexOf(Math.max(...p));
    const best = d.q.indexOf(Math.max(...d.q));
    if (top === best) ok++;
    if (best === 0) firstOk++; // target = simply the first candidate (heuristic / previous network order)
    if (d.Q) { const mx = Math.max(...d.Q); regret += mx - d.Q[top]; regretFirst += mx - d.Q[0]; }
  }
  const r = { agree: +(ok / data.length).toFixed(4), first: +(firstOk / data.length).toFixed(4) };
  if (data[0] && data[0].Q) { r.regret = +(regret / data.length).toFixed(3); r.regretFirst = +(regretFirst / data.length).toFixed(3); }
  return r;
};
console.log(`  before training: held-out ${JSON.stringify(agree(test))}`);
console.log(`${o.rules}: ${train.length} train / ${test.length} test decisions from ${files.length} files`);
for (let e = 1; e <= o.epochs; e++) {
  const loss = trainEpoch(net, opt, train);
  console.log(`  epoch ${e}: loss ${loss.toFixed(4)}  held-out ${JSON.stringify(agree(test))}`);
}
const outFile = path.join(MODELS, o.out || `net-${o.rules}.json`);
fs.writeFileSync(outFile, JSON.stringify({ rules: o.rules, dim: DIM, trainedOn: train.length, net: net.toJSON() }));
console.log(`  saved ${path.relative(process.cwd(), outFile)}`);
