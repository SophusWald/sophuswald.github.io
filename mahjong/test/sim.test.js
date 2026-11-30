// Run with: node test/sim.test.js  – plays many AI-only hands and checks invariants.
for (const f of ['tiles', 'rules', 'game', 'ai']) require(`../js/${f}.js`);
const MJ = globalThis.MJ;
const assert = require('assert');

(async () => {
  const match = new MJ.Match();
  const agents = [MJ.AI, MJ.AI, MJ.AI, MJ.AI];
  const stats = { win: 0, draw: 0, zimo: 0, fan: {}, events: {} };
  const N = +(process.argv[2] || 300);
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const g = match.newGame();
    const res = await MJ.playHand(g, agents, {
      update() {
        // invariant: total tiles = 136
        let n = g.wall.length;
        for (const p of g.players) {
          n += p.hand.length + p.discards.filter((d) => !d.claimed).length + p.melds.reduce((a, m) => a + m.tiles.length, 0);
        }
        assert.strictEqual(n, 136, 'tile count');
      },
    });
    match.record(res);
    if (res.type === 'win') {
      stats.win++;
      if (res.selfDraw) stats.zimo++;
      assert.ok(res.score && res.score.fan >= 1);
      for (const it of res.score.items) stats.fan[it.key] = (stats.fan[it.key] || 0) + 1;
      assert.strictEqual(res.payments.reduce((a, b) => a + b, 0), 0);
    } else stats.draw++;
    for (const e of g.events) stats.events[e.type] = (stats.events[e.type] || 0) + 1;
  }
  console.log(`${N} hands in ${Date.now() - t0} ms`);
  console.log(stats);
  console.log('scores', match.scores, 'round wind', match.roundWind, 'dealer', match.dealer);
})().catch((e) => { console.error(e); process.exit(1); });
