// Run with: node test/scoring.test.js – Hong Kong and Chinese Official (国标) scoring.
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'fan-explain']) require(`../js/${f}.js`);
const MJ = globalThis.MJ;
const assert = require('assert');

// "123m456p789s11z" → tile ids. z: 1-7 = 东南西北中发白
function h(str) {
  const out = []; let nums = [];
  for (const ch of str) {
    if (/[0-9]/.test(ch)) nums.push(+ch);
    else { const base = { m: 0, p: 9, s: 18, z: 27 }[ch]; for (const n of nums) out.push(base + n - 1); nums = []; }
  }
  return out;
}
const GB = MJ.RULESETS.guobiao, HK = MJ.RULESETS.hongkong;
const meld = (type, s) => ({ type, tiles: h(s) });
/** Score `hand` (concealed incl. winning tile) under rules; win = winning tile string. */
function sc(rules, hand, win, o = {}) {
  return MJ.score({ concealed: MJ.toCounts(h(hand)), melds: o.melds || [], winTile: h(win)[0], selfDraw: !!o.zimo,
    seatWind: o.seat || 0, roundWind: o.round || 0, rules, juezhang: !!o.juezhang, haidi: !!o.haidi, gangShang: !!o.gangShang, qiangGang: !!o.qiangGang });
}
const keys = (r) => r.items.flatMap((i) => Array(i.count).fill(i.key.slice(3))).sort();
let n = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAIL', name); throw e; } };

// ---------- 国标 ----------
t('gb chicken hand 无番和', () => {
  const r = sc(GB, '678p345567s44z', '7s', { melds: [meld('chi', '234m')] });
  // 234m 678p 345s 567s + 北北 pair: no pattern at all
  assert.deepStrictEqual(keys(r), ['wufanhe']); assert.strictEqual(r.fan, 8);
});
t('gb concealed all chows', () => {
  const r = sc(GB, '234m678m345p789s99p', '9p');
  // 门前清 2, 平和 2, 无字 excluded by 平和, 单钓将 1 (only 9p wins), 断幺? 9p pair → no.
  assert.deepStrictEqual(keys(r), ['dandiaojiang', 'menqianqing', 'pinghe']);
});
t('gb pure straight', () => {
  const r = sc(GB, '123456789m234p55s', '5s');
  assert.ok(keys(r).includes('qinglong'));
  assert.ok(!keys(r).includes('lianliu') && !keys(r).includes('laoshaofu'));
});
t('gb big three dragons excludes dragon pungs', () => {
  const r = sc(GB, '555666777z123m99p', '9p');
  const k = keys(r);
  assert.ok(k.includes('dasanyuan')); assert.ok(!k.includes('jianke') && !k.includes('shuangjianke'));
  assert.ok(r.fan >= 88);
});
t('gb seven pairs + full flush', () => {
  const r = sc(GB, '11335577m22446688m'.slice(0, 0) + '1133557799m2244m', '9m');
  assert.ok(keys(r).includes('qidui')); assert.ok(keys(r).includes('qingyise'));
  assert.ok(!keys(r).includes('menqianqing') && !keys(r).includes('wuzi'));
});
t('gb seven shifted pairs', () => {
  const r = sc(GB, '22334455667788p', '8p');
  assert.ok(keys(r).includes('lianqidui')); assert.ok(!keys(r).includes('qidui'));
});
t('gb thirteen orphans', () => {
  const r = sc(GB, '19m19p19s12345677z', '7z');
  assert.ok(keys(r).includes('shisanyao')); assert.ok(r.fan >= 88);
});
t('gb lesser honors and knitted tiles', () => {
  // 147m 258p 369s honors: pick 14 distinct
  const r = sc(GB, '147m258p3s1234567z', '7z');
  assert.ok(keys(r).includes('qixingbukao'), keys(r).join());
});
t('gb knitted straight + set + pair', () => {
  const r = sc(GB, '147m258p369s555z11z', '1z');
  assert.ok(keys(r).includes('zuhelong'), keys(r).join());
});
t('gb mixed triple chow', () => {
  const r = sc(GB, '345m345p345s678m22z', '2z', { melds: [] });
  assert.ok(keys(r).includes('sansesantongshun'));
  assert.ok(!keys(r).includes('xixiangfeng') || keys(r).filter((k) => k === 'xixiangfeng').length <= 1);
});
t('gb half flush + all pungs', () => {
  const r = sc(GB, '111m555m999m77z', '7z', { melds: [meld('peng', '666z')] });
  const k = keys(r);
  assert.ok(k.includes('hunyise') && k.includes('pengpenghe') && k.includes('jianke'));
  assert.ok(!k.includes('queyimen'));
});
t('gb concealed triplets count', () => {
  const r = sc(GB, '222m444p666s88m', '6s', { zimo: true, melds: [meld('chi', '345s')] });
  // 3 concealed (self-drawn) triplets → 三暗刻
  assert.ok(keys(r).includes('sananke'));
  const r2 = sc(GB, '222m444p666s88m', '6s', { zimo: false, melds: [meld('chi', '345s')] });
  // won on a discard: the 666s triplet is not concealed → 双暗刻 (the reading as 66s+... is not possible)
  assert.ok(keys(r2).includes('shuanganke'), keys(r2).join());
});
t('gb self draw fully concealed', () => {
  const r = sc(GB, '123m456m789p234s55s', '5s', { zimo: true });
  const k = keys(r);
  assert.ok(k.includes('buqiuren') && !k.includes('zimo') && !k.includes('menqianqing'));
});
t('gb last tile draw excludes zimo', () => {
  const r = sc(GB, '123m456m789p234s55s', '2s', { zimo: true, haidi: true });
  assert.ok(keys(r).includes('miaoshouhuichun') && !keys(r).includes('zimo'));
});
t('gb pay', () => {
  const p = MJ.payments(GB, { fan: 10 }, 0, 2, false);
  assert.deepStrictEqual(p, [34, -8, -18, -8]);
  const q = MJ.payments(GB, { fan: 10 }, 1, null, true);
  assert.deepStrictEqual(q, [-18, 54, -18, -18]);
});

// ---------- 港式 ----------
t('hk chicken hand is 0', () => {
  const r = sc(HK, '123m456p789s111m99s', '9s', { melds: [] });
  assert.strictEqual(r.fan, 1); // 门前清 only
  const r2 = sc(HK, '456p789s111m99s', '9s', { melds: [meld('chi', '123m')] });
  assert.strictEqual(r2.fan, 0);
});
t('hk half flush all pungs', () => {
  const r = sc(HK, '111m555m999m77z', '7z', { melds: [meld('peng', '666z')] });
  const k = keys(r);
  assert.ok(k.includes('hunyise') && k.includes('duiduihu') && k.includes('jianke'));
  assert.strictEqual(r.fan, 3 + 3 + 1);
});
t('hk limit capped', () => {
  const r = sc(HK, '111222333444z55z', '5z');
  assert.strictEqual(r.fan, 10);
});
t('hk no seven pairs', () => assert.strictEqual(sc(HK, '1122m3344p5566s77z', '7z'), null));
t('hk pay', () => {
  assert.deepStrictEqual(MJ.payments(HK, { fan: 3 }, 0, 2, false), [16, -4, -8, -4]);
  assert.deepStrictEqual(MJ.payments(HK, { fan: 4 }, 0, null, true), [48, -16, -16, -16]);
});

// shanten of special shapes
t('13 orphans shanten', () => assert.strictEqual(MJ.shanten(MJ.toCounts(h('19m19p19s1234567z')), 0, GB), 0));
t('knitted shanten', () => assert.strictEqual(MJ.shanten(MJ.toCounts(h('147m258p369s555z1z')), 0, GB), 0));
t('13 orphans waits', () => assert.strictEqual(MJ.waits(MJ.toCounts(h('19m19p19s1234567z')), 0, GB).length, 13));

t('every pattern has a Chinese explanation and English text', () => {
  for (const [id, rows] of Object.entries(MJ.FAN_TABLES)) for (const r of rows) {
    assert.ok(MJ.FAN_EXPLAIN[r.key] && MJ.FAN_EXPLAIN[r.key].zh, `${id}: ${r.key} has no Chinese explanation`);
    assert.ok((MJ.FAN_EXPLAIN[r.key].en || MJ.TERMS[r.key].en), `${id}: ${r.key} has no English text`);
  }
  for (const id of Object.keys(MJ.RULESETS)) assert.ok(MJ.FAN_INTRO[id], `${id} has no introduction`);
});

console.log(n, 'scoring tests passed');
