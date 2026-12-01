/* A bot that picks discards with the trained network (lab/data/net-<rules>.json, or another file).
 * Claims, kongs and winning are still decided by the heuristic. */
const path = require('path');
const fs = require('fs');
const MJ = globalThis.MJ;
const { MLP } = require('./nn.js');
const { encodeDecision } = require('./encode.js');
const { MODELS } = require('./paths.js');

const cache = new Map();
function loadNet(file) {
  if (!cache.has(file)) cache.set(file, fs.existsSync(file) ? MLP.fromJSON(JSON.parse(fs.readFileSync(file, 'utf8')).net) : null);
  return cache.get(file);
}

/** opts.file: model file name pattern with {rules}; opts.temperature > 0: sample instead of taking the best. */
function makeNetBot({ name = 'net', file = 'net-{rules}.json', temperature = 0, rng = Math.random, onDecision = null } = {}) {
  const rankFn = (game, seat) => {
    const net = loadNet(path.join(MODELS, file.replace('{rules}', game.rules.id)));
    const { ranked, xs } = encodeDecision(game, seat);
    if (!net || ranked.length < 2) return ranked;
    let pick;
    if (temperature > 0) {
      const p = net.probs(xs, temperature);
      let r = rng(), k = 0;
      while (k < p.length - 1 && (r -= p[k]) > 0) k++;
      pick = k;
    } else {
      const s = xs.map((x) => net.score(x));
      pick = s.indexOf(Math.max(...s));
    }
    if (onDecision) onDecision({ game, seat, ranked, xs, pick });
    return [ranked[pick], ...ranked.filter((_, i) => i !== pick)];
  };
  return MJ.makeAI({ name, rankFn, fold: false });
}

module.exports = { makeNetBot, loadNet };
