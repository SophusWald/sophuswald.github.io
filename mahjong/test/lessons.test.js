// Run with: node test/lessons.test.js – exercises every practice-question generator.
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'ai', 'lessons']) require(`../js/${f}.js`);
const MJ = globalThis.MJ;
const assert = require('assert');
for (const k of Object.keys(MJ.Questions)) {
  const t0 = Date.now();
  for (let i = 0; i < 300; i++) {
    const q = MJ.Questions[k]();
    if (k === 'win') assert.strictEqual(q.tiles.length, 14);
    if (k === 'wait') { assert.strictEqual(q.tiles.length, 13); assert.ok(q.waits.length); }
    if (k === 'discard') { assert.strictEqual(q.tiles.length, 14); assert.ok(q.best.length); }
    if (k === 'score') { assert.ok(q.choices.includes(q.answer)); assert.ok(q.score.fan >= 1); }
  }
  console.log(k, 'ok', Date.now() - t0, 'ms / 300');
}
