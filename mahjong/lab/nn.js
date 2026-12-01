/* A small neural network in plain JavaScript (no libraries), so it runs in Node for training and in the
 * browser for play.
 *
 * The network scores one candidate action from its feature vector: x → [ReLU layers] → score.
 * A decision compares K candidates: P(choose k) = softmax(scores). Training pushes those probabilities
 * towards a target distribution q (one-hot for imitation, or soft targets from search) – listwise
 * cross-entropy, gradient on each score = p_k − q_k.
 */

function randn(rng) { // Box–Muller
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

class MLP {
  /** sizes e.g. [42, 64, 32, 1] */
  constructor(sizes, seed = 1) {
    let a = seed >>> 0;
    const rng = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.sizes = sizes;
    this.layers = [];
    for (let i = 0; i + 1 < sizes.length; i++) {
      const n = sizes[i], m = sizes[i + 1];
      const W = new Float64Array(n * m), b = new Float64Array(m);
      const scale = Math.sqrt(2 / n); // He initialisation for ReLU
      for (let k = 0; k < W.length; k++) W[k] = randn(rng) * scale;
      this.layers.push({ n, m, W, b });
    }
  }

  /** Forward pass for one candidate; returns {score, acts} (acts kept for backprop). */
  forward(x) {
    const acts = [x];
    let h = x;
    this.layers.forEach((L, li) => {
      const out = new Float64Array(L.m);
      for (let j = 0; j < L.m; j++) {
        let z = L.b[j];
        for (let i = 0; i < L.n; i++) z += h[i] * L.W[i * L.m + j];
        out[j] = li < this.layers.length - 1 ? (z > 0 ? z : 0) : z;
      }
      acts.push(out);
      h = out;
    });
    return { score: h[0], acts };
  }
  score(x) { return this.forward(x).score; }

  /** Backprop d(loss)/d(score) = g for one candidate; accumulates into grads. */
  backward(acts, g, grads) {
    let delta = new Float64Array([g]);
    for (let li = this.layers.length - 1; li >= 0; li--) {
      const L = this.layers[li], G = grads[li];
      const inp = acts[li];
      const prev = new Float64Array(L.n);
      for (let j = 0; j < L.m; j++) {
        const d = delta[j];
        if (d === 0) continue;
        G.b[j] += d;
        for (let i = 0; i < L.n; i++) { G.W[i * L.m + j] += inp[i] * d; prev[i] += L.W[i * L.m + j] * d; }
      }
      if (li > 0) for (let i = 0; i < L.n; i++) if (inp[i] <= 0) prev[i] = 0; // ReLU of the layer below
      delta = prev;
    }
  }
  zeroGrads() { return this.layers.map((L) => ({ W: new Float64Array(L.W.length), b: new Float64Array(L.b.length) })); }

  /** Choice probabilities over candidates. */
  probs(xs, temperature = 1) {
    const s = xs.map((x) => this.score(x) / temperature);
    const mx = Math.max(...s);
    const e = s.map((v) => Math.exp(v - mx));
    const z = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / z);
  }

  toJSON() { return { sizes: this.sizes, layers: this.layers.map((L) => ({ W: Array.from(L.W, (v) => +v.toFixed(6)), b: Array.from(L.b, (v) => +v.toFixed(6)) })) }; }
  static fromJSON(o) {
    const net = new MLP(o.sizes);
    o.layers.forEach((L, i) => { net.layers[i].W = Float64Array.from(L.W); net.layers[i].b = Float64Array.from(L.b); });
    return net;
  }
}

/** Adam optimiser over an MLP's parameters. */
class Adam {
  constructor(net, { lr = 1e-3, b1 = 0.9, b2 = 0.999, l2 = 1e-5 } = {}) {
    Object.assign(this, { net, lr, b1, b2, l2, t: 0 });
    this.m = net.zeroGrads(); this.v = net.zeroGrads();
  }
  step(grads, batch) {
    this.t++;
    const { b1, b2, lr, l2 } = this;
    const c1 = 1 - b1 ** this.t, c2 = 1 - b2 ** this.t;
    this.net.layers.forEach((L, li) => {
      for (const key of ['W', 'b']) {
        const P = L[key], G = grads[li][key], M = this.m[li][key], V = this.v[li][key];
        for (let k = 0; k < P.length; k++) {
          const g = G[k] / batch + (key === 'W' ? l2 * P[k] : 0);
          M[k] = b1 * M[k] + (1 - b1) * g;
          V[k] = b2 * V[k] + (1 - b2) * g * g;
          P[k] -= lr * (M[k] / c1) / (Math.sqrt(V[k] / c2) + 1e-8);
        }
      }
    });
  }
}

/**
 * One epoch of listwise training. decisions: [{xs: [Float64Array…], q: [target probs]}]
 * Returns average cross-entropy.
 */
function trainEpoch(net, opt, decisions, batch = 64) {
  let loss = 0;
  const order = decisions.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let start = 0; start < order.length; start += batch) {
    const grads = net.zeroGrads();
    const end = Math.min(order.length, start + batch);
    for (let k = start; k < end; k++) {
      const d = decisions[order[k]];
      const fw = d.xs.map((x) => net.forward(x));
      const mx = Math.max(...fw.map((f) => f.score));
      const e = fw.map((f) => Math.exp(f.score - mx));
      const z = e.reduce((a, b) => a + b, 0);
      fw.forEach((f, i) => {
        const p = e[i] / z;
        if (d.q[i] > 0) loss -= d.q[i] * Math.log(Math.max(p, 1e-12));
        net.backward(f.acts, p - d.q[i], grads);
      });
    }
    opt.step(grads, end - start);
  }
  return loss / decisions.length;
}

module.exports = { MLP, Adam, trainEpoch };
