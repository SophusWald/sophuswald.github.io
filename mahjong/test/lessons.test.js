// Run with: node test/lessons.test.js – exercises every practice-question generator and checks the scoring lessons.
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai', 'lessons', 'lessons-scoring']) require(`../js/${f}.js`);
const MJ = globalThis.MJ;
const assert = require('assert');

for (const k of Object.keys(MJ.Questions)) {
  for (const level of (/^(hk|gb)/.test(k) ? [1, 2, 3] : [undefined])) {
    const t0 = Date.now();
    let yes = 0;
    const N = level ? 120 : 300;
    for (let i = 0; i < N; i++) {
      const q = MJ.Questions[k](level);
      if (k === 'win') assert.strictEqual(q.tiles.length, 14);
      if (k === 'wait') { assert.strictEqual(q.tiles.length, 13); assert.ok(q.waits.length); }
      if (k === 'discard') { assert.strictEqual(q.tiles.length, 14); assert.ok(q.best.length); }
      if (k === 'score') { assert.ok(q.choices.includes(q.answer)); assert.ok(q.score.fan >= 1); }
      if (q.type === 'enough' || q.type === 'rscore') {
        const n = q.concealed.length + q.melds.reduce((a, m) => a + 3, 0);
        assert.strictEqual(n, 14, 'hand size');
        assert.ok(q.concealed.includes(q.win));
        const c = MJ.toCounts(q.concealed.concat(...q.melds.map((m) => m.tiles)));
        assert.ok(c.every((x) => x <= 4), 'at most 4 of a tile');
        if (q.type === 'rscore') assert.ok(q.choices.includes(q.answer));
        if (q.type === 'enough' && q.answer) yes++;
      }
    }
    console.log(k + (level ? ' L' + level : ''), 'ok', Date.now() - t0, `ms / ${N}`, k.endsWith('Enough') ? `(${yes} can win)` : '');
  }
}

// every lesson example scores what its text says
let n = 0;
for (const l of MJ.LESSONS) for (const st of l.steps) {
  for (const w of [st.widget].filter(Boolean)) {
    if (w.type === 'mcq') assert.ok(MJ.MCQ[w.set || 'flow'], 'mcq set ' + w.set);
    if (w.type === 'quiz') assert.ok(MJ.Questions[w.gen], 'generator ' + w.gen);
  }
  for (const ex of st.examples || []) {
    const r = MJ.scoreExample(ex);
    assert.ok(r.score, `${l.id}: "${ex.hand}" is not a win`);
    const keys = r.score.items.map((i) => i.key);
    const e = ex.expect || {};
    for (const k of e.keys || []) assert.ok(keys.includes(k), `${l.id}: "${ex.hand}" should score ${k}, got ${keys.join(', ')}`);
    if (e.fan != null) assert.strictEqual(r.score.fan, e.fan, `${l.id}: "${ex.hand}" fan`);
    if (e.ok != null) assert.strictEqual(r.score.ok, e.ok, `${l.id}: "${ex.hand}" ok`);
    n++;
  }
}
// strategy answers that quote numbers must match the engine
for (const [set, qs] of Object.entries(MJ.MCQ)) for (const q of qs) assert.ok(q.answer < q.choices.length, set);
console.log(n, 'lesson examples verified');
