// Run with: node test/resume.test.js – a hand restored from a mid-game snapshot must finish identically.
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(`../js/${f}.js`);
const MJ = globalThis.MJ;
const assert = require('assert');
const agents = [MJ.AI, MJ.AI, MJ.AI, MJ.AI];
const summary = (r) => JSON.stringify({ t: r.type, w: r.winner, f: r.from, tile: r.tile, pay: r.payments });

(async () => {
  for (let i = 0; i < 30; i++) {
    const rules = MJ.RULESETS[['basic', 'hongkong', 'guobiao'][i % 3]];
    const match = new MJ.Match({ rules });
    match.scores = [5, -2, 0, -3];
    const g = match.newGame();
    const snaps = [];
    const res = await MJ.playHand(g, agents, {
      turnStart: (st) => snaps.push(JSON.stringify({ match: match.toJSON(), game: g.toJSON(), resume: st })),
    });
    const snap = JSON.parse(snaps[Math.floor(Math.random() * snaps.length)]);
    const m2 = MJ.Match.fromJSON(snap.match);
    assert.deepStrictEqual(m2.toJSON(), match.toJSON());
    const g2 = MJ.Game.fromJSON(snap.game);
    const res2 = await MJ.playHand(g2, agents, {}, snap.resume);
    assert.strictEqual(summary(res2), summary(res), `hand ${i} diverged after resume`);
  }
  assert.throws(() => MJ.Game.fromJSON({ ...JSON.parse(JSON.stringify(new MJ.Match().newGame().toJSON())), wall: [1, 2] }), /corrupt/);
  console.log('30 resumed hands matched (all three rule sets); corrupt snapshot rejected');
})().catch((e) => { console.error(e); process.exit(1); });

// a snapshot must not change when the game goes on
(async () => {
  const g = new MJ.Match().newGame();
  let snap = null;
  await MJ.playHand(g, [MJ.AI, MJ.AI, MJ.AI, MJ.AI], { turnStart: () => { if (!snap && g.wallCount < 60) snap = { obj: g.toJSON(), str: JSON.stringify(g.toJSON()) }; } });
  assert.strictEqual(JSON.stringify(snap.obj), snap.str, 'toJSON snapshot changed after the game went on');
  console.log('snapshots are independent copies');
})();
