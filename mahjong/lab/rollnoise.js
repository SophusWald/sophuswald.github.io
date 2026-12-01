#!/usr/bin/env node
/* How reliable are rollout values? Evaluate the same decisions twice with independent re-deals and compare:
 * if the two halves agree on which candidate is best, the values carry signal; if not, it's noise. */
const path = require('path');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const { rollout } = require('./rolldata.js');
const rules = process.argv[2] || 'guobiao', N = +(process.argv[3] || 40), r = +(process.argv[4] || 12);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
(async () => {
  const R = rng(99);
  const samples = [];
  for (let h = 0; samples.length < N; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[rules], dealer: h % 4 });
    let st = null;
    const agent = { async turn(game, seat, opts) { if (!opts.canHu && R() < 0.1 && samples.length < N) samples.push({ seat, st: { ...st }, snap: game.toJSON() }); return MJ.AI.turn(game, seat, opts); }, claim: MJ.AI.claim };
    await MJ.playHand(g, [agent, agent, agent, agent], { turnStart: (s) => { st = s; } });
  }
  let agree = 0, corr = [];
  for (const d of samples) {
    const game = MJ.Game.fromJSON(d.snap);
    const cand = MJ.Plan.rank(game, d.seat).slice(0, 4).map((o) => o.tile);
    const half = async () => { const Q = cand.map(() => 0); for (let i = 0; i < r; i++) { const seed = Math.floor(R() * 2 ** 31); for (let c = 0; c < cand.length; c++) Q[c] += await rollout(game, d.seat, d.st, cand[c], rng(seed)) / r; } return Q; };
    const A = await half(), B = await half();
    if (A.indexOf(Math.max(...A)) === B.indexOf(Math.max(...B))) agree++;
    const da = A.map((x) => x - A[0]).slice(1), db = B.map((x) => x - B[0]).slice(1);
    corr.push(...da.map((x, i) => [x, db[i]]));
  }
  const mx = corr.reduce((s, [x]) => s + x, 0) / corr.length, my = corr.reduce((s, [, y]) => s + y, 0) / corr.length;
  const cov = corr.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0), vx = corr.reduce((s, [x]) => s + (x - mx) ** 2, 0), vy = corr.reduce((s, [, y]) => s + (y - my) ** 2, 0);
  console.log(`${rules}, ${N} decisions, ${r} rollouts per evaluation: best candidate agrees between two independent evaluations ${agree}/${N} (${(agree / N * 100).toFixed(0)}%, chance ≈ 25–40%)`);
  console.log(`  correlation of candidate differences between the two evaluations: ${(cov / Math.sqrt(vx * vy)).toFixed(2)} (1 = pure signal, 0 = pure noise)`);
})();
