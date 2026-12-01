/* Logistic regression on named sparse features (shared by the trainers). */
const sig = (z) => 1 / (1 + Math.exp(-z));

function fit(data, { epochs = 4, lr = 0.1, l2 = 1e-6 } = {}) {
  const w = new Map(), g2 = new Map(); // Adagrad
  data = data.slice();
  for (let e = 0; e < epochs; e++) {
    for (let i = data.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [data[i], data[j]] = [data[j], data[i]]; }
    for (const [f, y] of data) {
      let z = 0; for (const k of f) z += w.get(k) || 0;
      const g = sig(z) - y;
      for (const k of f) {
        const gk = g + l2 * (w.get(k) || 0);
        const a = (g2.get(k) || 0) + gk * gk; g2.set(k, a);
        w.set(k, (w.get(k) || 0) - lr * gk / Math.sqrt(a + 1e-8));
      }
    }
  }
  return w;
}
const predict = (w, f) => { let z = 0; for (const k of f) z += (w.get ? w.get(k) : w[k]) || 0; return sig(z); };

function evaluate(w, data) {
  let ll = 0; const ps = [];
  for (const [f, y] of data) { const p = Math.min(1 - 1e-6, Math.max(1e-6, predict(w, f))); ll -= y ? Math.log(p) : Math.log(1 - p); ps.push([p, y]); }
  ps.sort((a, b) => a[0] - b[0]);
  let pos = 0, neg = 0, rankSum = 0;
  ps.forEach(([, y], i) => { if (y) { pos++; rankSum += i + 1; } else neg++; });
  const auc = pos && neg ? (rankSum - pos * (pos + 1) / 2) / (pos * neg) : NaN;
  return { logloss: +(ll / data.length).toFixed(4), auc: +auc.toFixed(3) };
}
function baseRate(data) {
  const p = data.reduce((a, [, y]) => a + y, 0) / data.length;
  return { p: +p.toFixed(4), logloss: +(-(p * Math.log(p) + (1 - p) * Math.log(1 - p))).toFixed(4) };
}
const top = (w, n) => [...w].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, n).map(([k, x]) => `${k} ${x >= 0 ? '+' : ''}${x.toFixed(2)}`).join(', ');

module.exports = { fit, predict, evaluate, baseRate, top, sig };
