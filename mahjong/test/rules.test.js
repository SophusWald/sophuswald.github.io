// Run with: node test/rules.test.js
require('../js/tiles.js');
require('../js/rules.js');
const MJ = globalThis.MJ;
const assert = require('assert');

// helper: "123m456p789s11z" style -> types. z: 1-7 = 东南西北中发白
function h(str) {
  const out = []; let nums = [];
  for (const ch of str) {
    if (/[0-9]/.test(ch)) nums.push(+ch);
    else { const base = { m: 0, p: 9, s: 18, z: 27 }[ch]; for (const n of nums) out.push(base + n - 1); nums = []; }
  }
  return out;
}
const C = (s) => MJ.toCounts(h(s));
let n = 0; const t = (name, fn) => { fn(); n++; };

t('complete hand', () => assert.strictEqual(MJ.shanten(C('123m456p789s11122z')), -1));
t('ready hand', () => assert.strictEqual(MJ.shanten(C('123m456p789s1112z')), 0));
t('seven pairs win', () => assert.strictEqual(MJ.shanten(C('1122m3344p5566s77z')), -1));
t('seven pairs ready', () => assert.strictEqual(MJ.shanten(C('1122m3344p5566s7z')), 0));
t('waits 23m', () => assert.deepStrictEqual(MJ.waits(C('23m456p789s111z55z')), h('14m')));
t('nine gates waits', () => assert.deepStrictEqual(MJ.waits(C('1112345678999m')), h('123456789m')));
t('shanten 13 orphans-ish junk', () => assert.ok(MJ.shanten(C('19m19p19s1234567z')) >= 6));
t('with exposed melds', () => assert.strictEqual(MJ.shanten(C('1112z'), 3), 0));
t('score pengpeng hunyise', () => {
  const r = MJ.scoreHand({ concealed: C('111m555m999m55z'), melds: [{ type: 'peng', tiles: h('777z') }], selfDraw: false, seatWind: 0, roundWind: 0 });
  const keys = r.items.map((i) => i.key).sort();
  assert.deepStrictEqual(keys, ['hunyise', 'jianke', 'jibenhu', 'pengpenghu'].sort());
  assert.strictEqual(r.fan, 1 + 2 + 2 + 1);
});
t('score qingyise menqing zimo', () => {
  const r = MJ.scoreHand({ concealed: C('11123456789999m'), melds: [], selfDraw: true, seatWind: 1, roundWind: 0 });
  assert.ok(r.items.some((i) => i.key === 'qingyise'));
  assert.ok(r.items.some((i) => i.key === 'menqing'));
  assert.ok(r.items.some((i) => i.key === 'zimo'));
});
t('qidui no menqing double', () => {
  const r = MJ.scoreHand({ concealed: C('1122m3344p5566s77z'), melds: [], selfDraw: false, seatWind: 0, roundWind: 0 });
  assert.strictEqual(r.form, 'qidui'); assert.ok(!r.items.some((i) => i.key === 'menqing'));
});
t('xiaosanyuan', () => {
  const r = MJ.scoreHand({ concealed: C('555666z77z123m456p'), melds: [], selfDraw: false, seatWind: 0, roundWind: 0 });
  assert.ok(r.items.some((i) => i.key === 'xiaosanyuan'));
});
t('not a win', () => assert.strictEqual(MJ.scoreHand({ concealed: C('123m456p789s1123z'), melds: [], seatWind: 0, roundWind: 0 }), null));
t('discard options best first', () => {
  const opts = MJ.discardOptions(C('123m456p789s1112z7z'), 0, null);
  assert.strictEqual(opts[0].shanten, 0);
  assert.ok([h('7z')[0], h('2z')[0]].includes(opts[0].tile));
});
// perf
const t0 = Date.now();
for (let i = 0; i < 50; i++) MJ.discardOptions(C('1358m2469p147s1357z'.slice(0)), 0, null);
console.log('perf: 50 discardOptions on messy hand:', Date.now() - t0, 'ms');
console.log(n, 'tests passed');

// the fast suit-by-suit 向听 must agree with the reference search
{
  const R = Math.random; let bad = 0;
  for (const size of [14, 13, 11, 10, 8, 7, 5, 4, 2]) for (let i = 0; i < 3000; i++) {
    const w = []; for (let t = 0; t < 34; t++) for (let k = 0; k < 4; k++) w.push(t);
    const pool = i % 2 ? w.filter((t) => t < 18 || t >= 27) : w;
    for (let j = pool.length - 1; j > 0; j--) { const r = Math.floor(R() * (j + 1)); [pool[j], pool[r]] = [pool[r], pool[j]]; }
    const c = MJ.toCounts(pool.slice(0, size)); const ex = Math.floor((14 - size) / 3);
    if (MJ.shantenRegularSlow(c, ex) !== MJ.shantenRegularFast(c, ex)) bad++;
  }
  assert.strictEqual(bad, 0, 'fast shanten mismatches'); console.log('fast 向听 agrees with reference on 27000 hands');
}
