/* 港式 (Hong Kong, old style) scoring, as played without flowers.
 * 3 番 minimum to win, 10 番 = limit (爆棚). Payment doubles as the 番 go up (half-spicy table).
 * House rules vary a lot in Hong Kong; this is one common version.
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});
  const LIMIT = 10;

  const LIST = [
    // limit hands (爆棚)
    ['dasixi', LIMIT, '大四喜', 'dà sì xǐ', 'Big four winds – triplets of all four winds (limit)'],
    ['xiaosixi', LIMIT, '小四喜', 'xiǎo sì xǐ', 'Little four winds – three wind triplets and a wind pair (limit)'],
    ['ziyise', LIMIT, '字一色', 'zì yí sè', 'All honors (limit)'],
    ['qingyaojiu', LIMIT, '清幺九', 'qīng yāo jiǔ', 'All terminals – only 1s and 9s (limit)'],
    ['shisanyao', LIMIT, '十三幺', 'shísān yāo', 'Thirteen orphans – one of every 1, 9 and honor, plus a second of one (limit)'],
    ['jiulian', LIMIT, '九莲宝灯', 'jiǔ lián bǎo dēng', 'Nine gates – concealed 1112345678999 of one suit plus one more (limit)'],
    ['sianke', LIMIT, '坎坎和', 'kǎn kǎn hú', 'Four concealed triplets (limit)'],
    ['sigang', LIMIT, '十八罗汉', 'shíbā luóhàn', 'Four kongs – "eighteen arhats", 18 tiles (limit)'],
    ['dasanyuan', 8, '大三元', 'dà sān yuán', 'Big three dragons – triplets of 中, 发 and 白'],
    ['qingyise', 7, '清一色', 'qīng yí sè', 'Full flush – every tile from one suit'],
    ['xiaosanyuan', 5, '小三元', 'xiǎo sān yuán', 'Little three dragons – two dragon triplets and a dragon pair'],
    ['hunyise', 3, '混一色', 'hùn yí sè', 'Half flush – one suit plus honors'],
    ['duiduihu', 3, '对对和', 'duì duì hú', 'All triplets (also called 碰碰和)'],
    ['hunyaojiu', 1, '混幺九', 'hùn yāo jiǔ', 'Mixed terminals – only 1s, 9s and honors'],
    ['pinghu', 1, '平和', 'píng hú', 'All runs – four runs and a pair'],
    ['menqing', 1, '门前清', 'mén qián qīng', 'Concealed hand – nothing claimed'],
    ['zimo', 1, '自摸', 'zì mō', 'Self-drawn win'],
    ['jianke', 1, '箭刻', 'jiàn kè', 'Dragon triplet – 1 番 each'],
    ['menfeng', 1, '门风', 'mén fēng', 'Triplet of your seat wind'],
    ['quanfeng', 1, '圈风', 'quān fēng', 'Triplet of the round wind'],
    ['haidi', 1, '海底捞月', 'hǎi dǐ lāo yuè', 'Self-draw win on the last tile of the wall'],
    ['gangshang', 1, '杠上开花', 'gàng shàng kāi huā', 'Win on the replacement tile after a kong'],
    ['qianggang', 1, '抢杠', 'qiǎng gàng', 'Robbing the kong'],
    ['jihu', 0, '鸡和', 'jī hú', 'Chicken hand – a mix of runs and triplets, 0 番 (not enough to win on its own)'],
  ];
  const FAN = {};
  for (const [key, fan, zh, py, en] of LIST) { FAN[key] = fan; MJ.TERMS['hk_' + key] = { zh, py, en }; }

  const isYJ = (t) => t >= 27 || t % 9 === 0 || t % 9 === 8;

  function evalForm(f, ctx, all) {
    const items = [];
    const add = (key, n = 1) => { if (n > 0) items.push({ key: 'hk_' + key, fan: FAN[key] * n, count: n }); };
    const melds = ctx.melds;
    const concealedHand = melds.every((m) => m.type === 'angang');
    const suits = new Set(all.filter((t) => t < 27).map((t) => Math.floor(t / 9)));
    const honors = all.some((t) => t >= 27);
    let limit = false;
    const lim = (key) => { add(key); limit = true; };

    if (f.form === 'shisanyao') lim('shisanyao');
    if (f.form === 'regular') {
      const pungs = f.sets.filter((s) => s.type !== 'shunzi');
      const dragons = pungs.filter((s) => s.tile >= 31).length;
      const winds = pungs.filter((s) => s.tile >= 27 && s.tile <= 30);
      if (winds.length === 4) lim('dasixi');
      else if (winds.length === 3 && f.pair >= 27 && f.pair <= 30) lim('xiaosixi');
      if (suits.size === 0) lim('ziyise');
      if (!honors && all.every((t) => t % 9 === 0 || t % 9 === 8)) lim('qingyaojiu');
      if (pungs.filter((s) => s.concealed).length === 4) lim('sianke');
      if (melds.filter((m) => m.tiles.length === 4).length === 4) lim('sigang');
      if (melds.length === 0 && suits.size === 1 && !honors) {
        const c = ctx.concealed.slice(); c[ctx.winTile]--;
        const s0 = Math.floor(ctx.winTile / 9) * 9;
        if ([3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, i) => c[s0 + i] === n)) lim('jiulian');
      }
      if (!limit) {
        if (dragons === 3) add('dasanyuan');
        else if (dragons === 2 && f.pair >= 31) add('xiaosanyuan');
        else add('jianke', dragons);
        if (winds.some((s) => s.tile === 27 + ctx.seatWind)) add('menfeng');
        if (winds.some((s) => s.tile === 27 + ctx.roundWind)) add('quanfeng');
        if (pungs.length === 4) add('duiduihu');
        if (pungs.length === 0) add('pinghu');
        if (all.every(isYJ)) add('hunyaojiu');
      }
    }
    if (!limit) {
      if (suits.size === 1 && !honors) add('qingyise');
      if (suits.size === 1 && honors) add('hunyise');
      if (concealedHand) add('menqing');
      if (ctx.selfDraw) add('zimo');
      if (ctx.haidi && ctx.selfDraw && !ctx.gangShang) add('haidi');
      if (ctx.gangShang) add('gangshang');
      if (ctx.qiangGang) add('qianggang');
    }
    // limit hands are worth the limit once, whatever else is in them
    let kept = limit ? items.filter((i) => FAN[i.key.slice(3)] === LIMIT).slice(0, 1) : items;
    if (!kept.length) kept = [{ key: 'hk_jihu', fan: 0, count: 1 }];
    kept.sort((a, b) => b.fan - a.fan);
    const fan = Math.min(LIMIT, kept.reduce((a, b) => a + b.fan, 0));
    const decomposition = f.form === 'regular' ? { pair: f.pair, sets: f.sets } : null;
    return { fan, items: kept, form: f.form, decomposition, limit: fan >= LIMIT };
  }

  function scoreHK(ctx) {
    const melds = ctx.melds || [];
    const forms = MJ.winForms(ctx.concealed, melds, ctx.winTile, ctx.selfDraw, ctx.rules);
    if (!forms.length) return null;
    const all = MJ.fromCounts(ctx.concealed).concat(...melds.map((m) => m.tiles));
    let best = null;
    for (const f of forms) {
      const r = evalForm(f, { ...ctx, melds }, all);
      if (!best || r.fan > best.fan) best = r;
    }
    return best;
  }

  // "Half-spicy" (半辣上) table: points for a full payment at each 番.
  const TABLE = { 0: 1, 1: 2, 2: 4, 3: 8, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64, 9: 96, 10: 128 };
  MJ.HK_TABLE = TABLE;
  MJ.SCORERS.hongkong = scoreHK;
  MJ.FAN_TABLES.hongkong = LIST.map(([key, fan]) => ({ key: 'hk_' + key, fan }));
  // 半铳: the discarder pays in full, the other two pay half. Self-draw: everybody pays in full.
  MJ.PAYERS.hongkong = (score, winner, from, selfDraw) => {
    const full = TABLE[Math.min(LIMIT, score.fan)];
    const pay = [0, 0, 0, 0];
    for (let s = 0; s < 4; s++) {
      if (s === winner) continue;
      const amt = selfDraw || s === from ? full : full / 2;
      pay[s] -= amt; pay[winner] += amt;
    }
    return pay;
  };
})(typeof window !== 'undefined' ? window : globalThis);
