/* 国标麻将 (Chinese Official / MCR) scoring: the 81 fan, minus flowers (this app plays without them).
 *
 * How it works: every way of reading the hand (winForms) is scored, and the best reading counts.
 * For one reading we collect every pattern that applies, then go from the most valuable down and drop
 * anything an accepted pattern "already includes" (不计). Runs and triplets that combine with each other
 * follow the 套算一次 principle: once some sets made a pattern, each further pattern must bring in a new set.
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  // [key, fan, 汉字, pinyin, English]
  const LIST = [
    ['dasixi', 88, '大四喜', 'dà sì xǐ', 'Big four winds – triplets of all four winds'],
    ['dasanyuan', 88, '大三元', 'dà sān yuán', 'Big three dragons – triplets of 中, 发 and 白'],
    ['lvyise', 88, '绿一色', 'lǜ yí sè', 'All green – only 2, 3, 4, 6, 8 条 and 发'],
    ['jiulianbaodeng', 88, '九莲宝灯', 'jiǔ lián bǎo dēng', 'Nine gates – concealed 1112345678999 of one suit, plus any tile of that suit'],
    ['sigang', 88, '四杠', 'sì gàng', 'Four kongs'],
    ['lianqidui', 88, '连七对', 'lián qī duì', 'Seven shifted pairs – seven pairs in a row in one suit'],
    ['shisanyao', 88, '十三幺', 'shísān yāo', 'Thirteen orphans – one of every 1, 9 and honor, plus a second of one of them'],
    ['qingyaojiu', 64, '清幺九', 'qīng yāo jiǔ', 'All terminals – only 1s and 9s'],
    ['xiaosixi', 64, '小四喜', 'xiǎo sì xǐ', 'Little four winds – three wind triplets and a wind pair'],
    ['xiaosanyuan', 64, '小三元', 'xiǎo sān yuán', 'Little three dragons – two dragon triplets and a dragon pair'],
    ['ziyise', 64, '字一色', 'zì yí sè', 'All honors'],
    ['sianke', 64, '四暗刻', 'sì àn kè', 'Four concealed triplets'],
    ['yiseshuanglonghui', 64, '一色双龙会', 'yí sè shuāng lóng huì', 'Pure terminal chows – 123 123 789 789 and a pair of 5s, all one suit'],
    ['yisesitongshun', 48, '一色四同顺', 'yí sè sì tóng shùn', 'Quadruple chow – the same run four times'],
    ['yisesijiegao', 48, '一色四节高', 'yí sè sì jié gāo', 'Four pure shifted triplets – four triplets in a row, one suit (e.g. 3333 4444 5555 6666)'],
    ['yisesibugao', 32, '一色四步高', 'yí sè sì bù gāo', 'Four pure shifted runs – four runs of one suit, each 1 higher (or each 2 higher)'],
    ['sangang', 32, '三杠', 'sān gàng', 'Three kongs'],
    ['hunyaojiu', 32, '混幺九', 'hùn yāo jiǔ', 'All terminals and honors – only 1s, 9s and honors'],
    ['qidui', 24, '七对', 'qī duì', 'Seven pairs'],
    ['qixingbukao', 24, '七星不靠', 'qī xīng bú kào', 'Greater honors and knitted tiles – all seven honors plus seven knitted tiles (147 / 258 / 369 in different suits)'],
    ['quanshuangke', 24, '全双刻', 'quán shuāng kè', 'All even triplets – triplets and pair of 2, 4, 6, 8 only'],
    ['qingyise', 24, '清一色', 'qīng yí sè', 'Full flush – every tile from one suit'],
    ['yisesantongshun', 24, '一色三同顺', 'yí sè sān tóng shùn', 'Pure triple chow – the same run three times'],
    ['yisesanjiegao', 24, '一色三节高', 'yí sè sān jié gāo', 'Pure shifted triplets – three triplets in a row, one suit'],
    ['quanda', 24, '全大', 'quán dà', 'Upper tiles – only 7, 8, 9'],
    ['quanzhong', 24, '全中', 'quán zhōng', 'Middle tiles – only 4, 5, 6'],
    ['quanxiao', 24, '全小', 'quán xiǎo', 'Lower tiles – only 1, 2, 3'],
    ['qinglong', 16, '清龙', 'qīng lóng', 'Pure straight – 123, 456 and 789 of one suit'],
    ['sanseshuanglonghui', 16, '三色双龙会', 'sān sè shuāng lóng huì', 'Three-suited terminal chows – 123 + 789 in two suits, a pair of 5s in the third'],
    ['yisesanbugao', 16, '一色三步高', 'yí sè sān bù gāo', 'Pure shifted runs – three runs of one suit, each 1 higher (or each 2 higher)'],
    ['quandaiwu', 16, '全带五', 'quán dài wǔ', 'All fives – every set and the pair contain a 5'],
    ['santongke', 16, '三同刻', 'sān tóng kè', 'Triple triplet – the same number as a triplet in all three suits'],
    ['sananke', 16, '三暗刻', 'sān àn kè', 'Three concealed triplets'],
    ['quanbukao', 12, '全不靠', 'quán bú kào', 'Lesser honors and knitted tiles – 14 single tiles that never touch: knitted 147 / 258 / 369 plus honors'],
    ['zuhelong', 12, '组合龙', 'zǔhé lóng', 'Knitted straight – 147, 258 and 369, each in a different suit'],
    ['dayuwu', 12, '大于五', 'dà yú wǔ', 'Upper four – only 6, 7, 8, 9'],
    ['xiaoyuwu', 12, '小于五', 'xiǎo yú wǔ', 'Lower four – only 1, 2, 3, 4'],
    ['sanfengke', 12, '三风刻', 'sān fēng kè', 'Big three winds – three wind triplets'],
    ['hualong', 8, '花龙', 'huā lóng', 'Mixed straight – 123, 456 and 789, each in a different suit'],
    ['tuibudao', 8, '推不倒', 'tuī bù dǎo', 'Reversible tiles – only tiles that look the same upside down: 1234589 筒, 245689 条, 白'],
    ['sansesantongshun', 8, '三色三同顺', 'sān sè sān tóng shùn', 'Mixed triple chow – the same run in all three suits'],
    ['sansesanjiegao', 8, '三色三节高', 'sān sè sān jié gāo', 'Mixed shifted triplets – triplets in three suits with numbers in a row'],
    ['wufanhe', 8, '无番和', 'wú fān hé', 'Chicken hand – a win with no other pattern at all'],
    ['miaoshouhuichun', 8, '妙手回春', 'miào shǒu huí chūn', 'Self-drawn win on the last tile of the wall'],
    ['haidilaoyue', 8, '海底捞月', 'hǎi dǐ lāo yuè', 'Win on the very last discard'],
    ['gangshangkaihua', 8, '杠上开花', 'gàng shàng kāi huā', 'Win on the replacement tile after a kong'],
    ['qiangganghe', 8, '抢杠和', 'qiǎng gàng hé', 'Robbing the kong – win on the tile someone adds to their pung'],
    ['pengpenghe', 6, '碰碰和', 'pèng pèng hé', 'All triplets'],
    ['hunyise', 6, '混一色', 'hùn yí sè', 'Half flush – one suit plus honors'],
    ['sansesanbugao', 6, '三色三步高', 'sān sè sān bù gāo', 'Mixed shifted runs – runs in three suits, each 1 higher (e.g. 123 万, 234 筒, 345 条)'],
    ['wumenqi', 6, '五门齐', 'wǔ mén qí', 'All types – 万, 筒, 条, winds and dragons all appear'],
    ['quanqiuren', 6, '全求人', 'quán qiú rén', 'Melded hand – all four sets claimed, won on a discard that makes the pair'],
    ['shuangangang', 6, '双暗杠', 'shuāng àn gàng', 'Two concealed kongs'],
    ['shuangjianke', 6, '双箭刻', 'shuāng jiàn kè', 'Two dragon triplets'],
    ['quandaiyao', 4, '全带幺', 'quán dài yāo', 'Outside hand – every set and the pair contain a 1, 9 or honor'],
    ['buqiuren', 4, '不求人', 'bù qiú rén', 'Fully concealed – nothing claimed, and won by self-draw'],
    ['shuangminggang', 4, '双明杠', 'shuāng míng gàng', 'Two exposed kongs'],
    ['hejuezhang', 4, '和绝张', 'hé jué zhāng', 'Last tile – win on a tile whose other three copies are already on the table'],
    ['jianke', 2, '箭刻', 'jiàn kè', 'Dragon triplet'],
    ['quanfengke', 2, '圈风刻', 'quān fēng kè', 'Triplet of the round wind'],
    ['menfengke', 2, '门风刻', 'mén fēng kè', 'Triplet of your seat wind'],
    ['menqianqing', 2, '门前清', 'mén qián qīng', 'Concealed hand – nothing claimed, won on a discard'],
    ['pinghe', 2, '平和', 'píng hé', 'All chows – four runs and a pair of number tiles'],
    ['siguiyi', 2, '四归一', 'sì guī yī', 'Tile hog – all four copies of a tile in your hand, not as a kong'],
    ['shuangtongke', 2, '双同刻', 'shuāng tóng kè', 'Double triplet – the same number as a triplet in two suits'],
    ['shuanganke', 2, '双暗刻', 'shuāng àn kè', 'Two concealed triplets'],
    ['angang', 2, '暗杠', 'àn gàng', 'Concealed kong'],
    ['duanyao', 2, '断幺', 'duàn yāo', 'All simples – no 1s, 9s or honors'],
    ['yibangao', 1, '一般高', 'yì bān gāo', 'Pure double chow – the same run twice in one suit'],
    ['xixiangfeng', 1, '喜相逢', 'xǐ xiāng féng', 'Mixed double chow – the same run in two suits'],
    ['lianliu', 1, '连六', 'lián liù', 'Short straight – two runs of one suit making six in a row (e.g. 234 + 567)'],
    ['laoshaofu', 1, '老少副', 'lǎo shào fù', 'Two terminal chows – 123 and 789 of one suit'],
    ['yaojiuke', 1, '幺九刻', 'yāo jiǔ kè', 'Triplet of 1s, 9s, or a wind that is neither your seat nor the round wind'],
    ['minggang', 1, '明杠', 'míng gàng', 'Exposed kong'],
    ['queyimen', 1, '缺一门', 'quē yì mén', 'One voided suit – one of 万 / 筒 / 条 is missing'],
    ['wuzi', 1, '无字', 'wú zì', 'No honors'],
    ['bianzhang', 1, '边张', 'biān zhāng', 'Edge wait – won with the 3 of 12 or the 7 of 89, and it was your only winning tile'],
    ['kanzhang', 1, '坎张', 'kǎn zhāng', 'Closed wait – won with the middle tile of a run, and it was your only winning tile'],
    ['dandiaojiang', 1, '单钓将', 'dān diào jiàng', 'Single wait – won on the pair tile, and it was your only winning tile'],
    ['zimo', 1, '自摸', 'zì mō', 'Self-drawn win'],
  ];

  const FAN = {};
  for (const [key, fan, zh, py, en] of LIST) {
    FAN[key] = fan;
    MJ.TERMS['gb_' + key] = { zh, py, en };
  }

  // 不计: an accepted pattern stops these from also counting.
  const EXCL = {
    dasixi: ['quanfengke', 'menfengke', 'sanfengke', 'pengpenghe', 'yaojiuke', 'xiaosixi'],
    dasanyuan: ['jianke', 'shuangjianke', 'xiaosanyuan'],
    lvyise: ['hunyise', 'qingyise', 'wuzi', 'queyimen'],
    jiulianbaodeng: ['qingyise', 'menqianqing', 'buqiuren', 'yaojiuke', 'wuzi', 'queyimen'],
    sigang: ['sangang', 'shuangminggang', 'shuangangang', 'minggang', 'angang', 'pengpenghe', 'dandiaojiang'],
    lianqidui: ['qidui', 'qingyise', 'buqiuren', 'menqianqing', 'wuzi', 'dandiaojiang', 'queyimen'],
    shisanyao: ['wumenqi', 'buqiuren', 'menqianqing', 'dandiaojiang', 'hunyaojiu'],
    qingyaojiu: ['hunyaojiu', 'pengpenghe', 'quandaiyao', 'yaojiuke', 'wuzi', 'shuangtongke', 'santongke'],
    xiaosixi: ['sanfengke'],
    xiaosanyuan: ['jianke', 'shuangjianke'],
    ziyise: ['pengpenghe', 'hunyaojiu', 'quandaiyao', 'yaojiuke'],
    sianke: ['menqianqing', 'buqiuren', 'pengpenghe', 'sananke', 'shuanganke'],
    yiseshuanglonghui: ['qidui', 'qingyise', 'pinghe', 'wuzi', 'queyimen'],
    yisesijiegao: ['pengpenghe'],
    sangang: ['shuangminggang', 'shuangangang', 'minggang', 'angang'],
    hunyaojiu: ['pengpenghe', 'yaojiuke', 'quandaiyao'],
    qidui: ['buqiuren', 'menqianqing', 'dandiaojiang'],
    qixingbukao: ['wumenqi', 'buqiuren', 'menqianqing', 'dandiaojiang', 'quanbukao'],
    quanshuangke: ['pengpenghe', 'duanyao', 'wuzi'],
    qingyise: ['wuzi', 'queyimen'],
    quanda: ['wuzi', 'dayuwu'],
    quanzhong: ['wuzi', 'duanyao'],
    quanxiao: ['wuzi', 'xiaoyuwu'],
    sanseshuanglonghui: ['pinghe', 'wuzi'],
    quandaiwu: ['duanyao', 'wuzi'],
    santongke: ['shuangtongke'],
    sananke: ['shuanganke'],
    quanbukao: ['wumenqi', 'buqiuren', 'menqianqing', 'dandiaojiang'],
    dayuwu: ['wuzi'],
    xiaoyuwu: ['wuzi'],
    tuibudao: ['queyimen'],
    miaoshouhuichun: ['zimo'],
    gangshangkaihua: ['zimo'],
    qiangganghe: ['hejuezhang'],
    hunyise: ['queyimen'],
    quanqiuren: ['dandiaojiang'],
    shuangangang: ['shuanganke', 'angang'],
    shuangjianke: ['jianke'],
    buqiuren: ['zimo', 'menqianqing'],
    shuangminggang: ['minggang'],
    pinghe: ['wuzi'],
    duanyao: ['wuzi'],
  };

  const S = (t) => Math.floor(t / 9); // suit
  const N = (t) => t % 9; // number - 1
  const isYJ = (t) => t >= 27 || N(t) === 0 || N(t) === 8;
  const GREEN = new Set([19, 20, 21, 23, 25, 32]);
  const REVERSIBLE = new Set([9, 10, 11, 12, 13, 16, 17, 19, 21, 22, 23, 25, 26, 33]);

  // ---------- runs combined (套算一次) ----------
  function chowPairKey(a, b) {
    if (S(a) === S(b)) {
      if (a === b) return 'yibangao';
      if (Math.abs(a - b) === 3) return 'lianliu';
      if (Math.abs(a - b) === 6) return 'laoshaofu';
      return null;
    }
    return N(a) === N(b) ? 'xixiangfeng' : null;
  }
  function chowTripleKey(a, b, c) {
    const v = [a, b, c].sort((x, y) => x - y);
    if (S(v[0]) === S(v[1]) && S(v[1]) === S(v[2])) {
      if (v[0] === v[2]) return 'yisesantongshun';
      const d = v[1] - v[0];
      if ((d === 1 || d === 2) && v[2] - v[1] === d) return 'yisesanbugao';
      if (N(v[0]) === 0 && N(v[1]) === 3 && N(v[2]) === 6) return 'qinglong';
      return null;
    }
    if (new Set(v.map(S)).size !== 3) return null;
    const n = v.map(N).sort((x, y) => x - y);
    if (n[0] === n[2]) return 'sansesantongshun';
    if (n[0] === 0 && n[1] === 3 && n[2] === 6) return 'hualong';
    if (n[1] === n[0] + 1 && n[2] === n[1] + 1) return 'sansesanbugao';
    return null;
  }
  function pungPairKey(a, b) { return S(a) !== S(b) && N(a) === N(b) ? 'shuangtongke' : null; }
  function pungTripleKey(a, b, c) {
    const v = [a, b, c].sort((x, y) => x - y);
    if (S(v[0]) === S(v[2]) && v[1] === v[0] + 1 && v[2] === v[1] + 1) return 'yisesanjiegao';
    if (new Set(v.map(S)).size !== 3) return null;
    const n = v.map(N).sort((x, y) => x - y);
    if (n[0] === n[2]) return 'santongke';
    if (n[1] === n[0] + 1 && n[2] === n[1] + 1) return 'sansesanjiegao';
    return null;
  }

  /** Best set of combination patterns among `xs` (run starts or triplet tiles). */
  function combos(xs, tripleKey, pairKey) {
    const n = xs.length;
    if (n < 2) return [];
    let best = null;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const key = tripleKey(xs[i], xs[j], xs[k]);
      if (key && (!best || FAN[key] > FAN[best.key])) best = { key, idx: [i, j, k] };
    }
    if (best) {
      const out = [best.key];
      if (n === 4) {
        const d = [0, 1, 2, 3].find((i) => !best.idx.includes(i));
        const extra = best.idx.map((i) => pairKey(xs[d], xs[i])).filter(Boolean).sort((a, b) => FAN[b] - FAN[a])[0];
        if (extra) out.push(extra);
      }
      return out;
    }
    // pairs only: each new pattern must bring in a new set → a forest (at most n-1 patterns)
    const parent = xs.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const out = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const key = pairKey(xs[i], xs[j]);
      if (!key || find(i) === find(j)) continue;
      parent[find(i)] = find(j);
      out.push(key);
    }
    return out;
  }

  function chowPatterns(chows, pair) {
    if (chows.length === 4) {
      const v = chows.slice().sort((a, b) => a - b);
      if (S(v[0]) === S(v[3])) {
        if (v[0] === v[3]) return ['yisesitongshun'];
        const d = v[1] - v[0];
        if ((d === 1 || d === 2) && v[2] - v[1] === d && v[3] - v[2] === d) return ['yisesibugao'];
        if (N(v[0]) === 0 && v[1] === v[0] && N(v[2]) === 6 && v[3] === v[2] && pair === S(v[0]) * 9 + 4) return ['yiseshuanglonghui'];
      }
      if (pair < 27 && N(pair) === 4) {
        const want = [0, 1, 2].filter((s) => s !== S(pair)).flatMap((s) => [s * 9, s * 9 + 6]).sort((a, b) => a - b);
        if (want.every((x, i) => x === v[i])) return ['sanseshuanglonghui'];
      }
    }
    return combos(chows, chowTripleKey, chowPairKey);
  }

  function pungPatterns(pungs) {
    if (pungs.length === 4) {
      const v = pungs.slice().sort((a, b) => a - b);
      if (S(v[0]) === S(v[3]) && v[1] === v[0] + 1 && v[2] === v[1] + 1 && v[3] === v[2] + 1) return ['yisesijiegao'];
    }
    return combos(pungs, pungTripleKey, pungPairKey);
  }

  // ---------- one reading of the hand ----------
  function evalForm(f, ctx, all, uniqueWait) {
    const found = []; // keys, may repeat
    const add = (key, n = 1) => { for (let i = 0; i < n; i++) found.push(key); };
    const melds = ctx.melds;
    const concealedHand = melds.every((m) => m.type === 'angang');

    // --- tile-based ---
    const suits = new Set(all.filter((t) => t < 27).map(S));
    const honors = all.some((t) => t >= 27);
    const nums = all.filter((t) => t < 27).map((t) => N(t) + 1);
    const every = (fn) => all.every(fn);
    if (f.form !== 'shisanyao' && f.form !== 'quanbukao') {
      if (every((t) => GREEN.has(t))) add('lvyise');
      if (!honors && every((t) => N(t) === 0 || N(t) === 8)) add('qingyaojiu');
      else if (suits.size === 0) add('ziyise');
      else if (every(isYJ)) add('hunyaojiu');
      if (suits.size === 1 && !honors) add('qingyise');
      if (suits.size === 1 && honors) add('hunyise');
      if (!honors) {
        if (nums.every((n) => n >= 7)) add('quanda');
        if (nums.every((n) => n >= 4 && n <= 6)) add('quanzhong');
        if (nums.every((n) => n <= 3)) add('quanxiao');
        if (nums.every((n) => n >= 6)) add('dayuwu');
        if (nums.every((n) => n <= 4)) add('xiaoyuwu');
        if (nums.every((n) => n >= 2 && n <= 8)) add('duanyao');
        add('wuzi');
      }
      if (every((t) => REVERSIBLE.has(t))) add('tuibudao');
      if (suits.size === 3 && all.some((t) => t >= 27 && t <= 30) && all.some((t) => t >= 31)) add('wumenqi');
      if (suits.size === 2) add('queyimen');
      // 四归一: all four copies used, not as a kong
      const cnt = MJ.toCounts(all);
      const kongs = new Set(melds.filter((m) => m.tiles.length === 4).map((m) => m.tiles[0]));
      for (let t = 0; t < 34; t++) if (cnt[t] === 4 && !kongs.has(t)) add('siguiyi');
    }

    // --- special shapes ---
    if (f.form === 'qidui') {
      const pairs = []; for (let t = 0; t < 34; t++) if (ctx.concealed[t]) pairs.push(t);
      add(pairs.length === 7 && pairs[6] - pairs[0] === 6 && S(pairs[0]) === S(pairs[6]) && pairs[6] < 27 ? 'lianqidui' : 'qidui');
    }
    if (f.form === 'shisanyao') add('shisanyao');
    if (f.form === 'quanbukao') {
      add([27, 28, 29, 30, 31, 32, 33].every((t) => ctx.concealed[t]) ? 'qixingbukao' : 'quanbukao');
      if (MJ.KNITS.some((k) => k.every((t) => ctx.concealed[t]))) add('zuhelong');
    }
    if (f.form === 'zuhelong') add('zuhelong');

    // --- sets ---
    if (f.form === 'regular' || f.form === 'zuhelong') {
      const sets = f.sets;
      const chows = sets.filter((s) => s.type === 'shunzi').map((s) => s.tile);
      const pungs = sets.filter((s) => s.type !== 'shunzi');
      const pp = f.pair;
      if (f.form === 'regular') {
        if (pungs.length === 4) add('pengpenghe');
        if (chows.length === 4 && pp < 27) add('pinghe');
        const hasYJ = (s) => (s.type === 'shunzi' ? N(s.tile) === 0 || N(s.tile) === 6 : isYJ(s.tile));
        if (sets.every(hasYJ) && isYJ(pp)) add('quandaiyao');
        const has5 = (s) => s.tile < 27 && (s.type === 'shunzi' ? N(s.tile) >= 2 && N(s.tile) <= 4 : N(s.tile) === 4);
        if (sets.every(has5) && pp < 27 && N(pp) === 4) add('quandaiwu');
        if (pungs.length === 4 && pungs.every((s) => s.tile < 27 && N(s.tile) % 2 === 1) && pp < 27 && N(pp) % 2 === 1) add('quanshuangke');
        for (const k of chowPatterns(chows, pp)) add(k);
        // 九莲宝灯
        if (melds.length === 0 && suits.size === 1 && !honors) {
          const c = ctx.concealed.slice(); c[ctx.winTile]--;
          const s0 = S(ctx.winTile) * 9;
          if ([3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, i) => c[s0 + i] === n)) add('jiulianbaodeng');
        }
      }
      for (const k of pungPatterns(pungs.filter((s) => s.tile < 27).map((s) => s.tile))) add(k);

      // honors
      const dragons = pungs.filter((s) => s.tile >= 31).length;
      const windPungs = pungs.filter((s) => s.tile >= 27 && s.tile <= 30);
      if (dragons === 3) add('dasanyuan');
      if (dragons === 2 && pp >= 31) add('xiaosanyuan');
      if (dragons >= 2) add('shuangjianke');
      add('jianke', dragons);
      const w = windPungs.length;
      if (w === 4) add('dasixi');
      if (w === 3 && pp >= 27 && pp <= 30) add('xiaosixi');
      if (w === 3) add('sanfengke');
      if (windPungs.some((s) => s.tile === 27 + ctx.seatWind)) add('menfengke');
      if (windPungs.some((s) => s.tile === 27 + ctx.roundWind)) add('quanfengke');
      // 幺九刻: terminal triplets, and wind triplets that score nothing else
      let yj = pungs.filter((s) => s.tile < 27 && isYJ(s.tile)).length;
      if (w < 3) yj += windPungs.filter((s) => s.tile !== 27 + ctx.seatWind && s.tile !== 27 + ctx.roundWind).length;
      add('yaojiuke', yj);

      // concealed triplets and kongs
      const an = pungs.filter((s) => s.concealed).length;
      if (an === 4) add('sianke'); else if (an === 3) add('sananke'); else if (an === 2) add('shuanganke');
      const ag = melds.filter((m) => m.type === 'angang').length;
      const mg = melds.filter((m) => m.type === 'minggang' || m.type === 'jiagang').length;
      if (ag + mg === 4) add('sigang');
      else if (ag + mg === 3) add('sangang');
      else if (ag === 2) add('shuangangang');
      else if (mg === 2) add('shuangminggang');
      else { add('angang', ag); add('minggang', mg); }

      // wait patterns – only when the hand had exactly one winning tile
      if (uniqueWait && f.win) {
        if (f.win.kind === 'pair') add('dandiaojiang');
        else if (f.win.kind === 'shunzi') {
          const st = f.sets[f.win.idx].tile;
          if (f.win.pos === 1) add('kanzhang');
          else if ((f.win.pos === 2 && N(st) === 0) || (f.win.pos === 0 && N(st) === 6)) add('bianzhang');
        }
      }
      if (melds.length === 4 && !melds.some((m) => m.type === 'angang') && !ctx.selfDraw) add('quanqiuren');
    }

    // --- how it was won ---
    if (concealedHand) add(ctx.selfDraw ? 'buqiuren' : 'menqianqing');
    if (ctx.selfDraw) add('zimo');
    if (ctx.juezhang) add('hejuezhang');
    if (ctx.haidi && ctx.selfDraw && !ctx.gangShang) add('miaoshouhuichun');
    if (ctx.haidi && !ctx.selfDraw) add('haidilaoyue');
    if (ctx.gangShang) add('gangshangkaihua');
    if (ctx.qiangGang) add('qiangganghe');

    // --- apply 不计, most valuable first ---
    const order = found.slice().sort((a, b) => FAN[b] - FAN[a]);
    const excluded = new Set();
    const accepted = [];
    for (const k of order) {
      if (excluded.has(k)) continue;
      accepted.push(k);
      for (const x of EXCL[k] || []) excluded.add(x);
    }
    // a pattern that excludes itself only blocks repeats from a *different* pattern; keep repeats of one key
    const counts = {};
    for (const k of accepted) counts[k] = (counts[k] || 0) + 1;
    let items = Object.entries(counts).map(([k, n]) => ({ key: 'gb_' + k, fan: FAN[k] * n, count: n }));
    const onlySituational = items.length === 0;
    if (onlySituational) items = [{ key: 'gb_wufanhe', fan: FAN.wufanhe, count: 1 }];
    items.sort((a, b) => b.fan - a.fan);
    const fan = items.reduce((a, b) => a + b.fan, 0);
    let decomposition = null;
    if (f.form === 'regular' || f.form === 'zuhelong') decomposition = { pair: f.pair, sets: f.sets, knit: f.knit || null };
    return { fan, items, form: f.form, decomposition };
  }

  function scoreGB(ctx) {
    const melds = ctx.melds || [];
    const forms = MJ.winForms(ctx.concealed, melds, ctx.winTile, ctx.selfDraw, ctx.rules);
    if (!forms.length) return null;
    const all = MJ.fromCounts(ctx.concealed).concat(...melds.map((m) => m.tiles));
    let uniqueWait = false;
    if (ctx.winTile != null) {
      const c13 = ctx.concealed.slice(); c13[ctx.winTile]--;
      uniqueWait = MJ.waits(c13, melds.length, ctx.rules).length === 1;
    }
    let best = null;
    for (const f of forms) {
      const r = evalForm(f, { ...ctx, melds }, all, uniqueWait);
      if (!best || r.fan > best.fan) best = r;
    }
    return best;
  }

  MJ.SCORERS.guobiao = scoreGB;
  MJ.FAN_TABLES.guobiao = LIST.map(([key, fan]) => ({ key: 'gb_' + key, fan }));
  MJ.GB_FAN = FAN;
  MJ.GB_EXCL = EXCL; // for the 番种表 page: what each pattern already includes
  // 国标: everybody pays a base of 8; the discarder (or, on self-draw, everybody) also pays the hand's 番.
  MJ.PAYERS.guobiao = (score, winner, from, selfDraw) => {
    const pay = [0, 0, 0, 0];
    for (let s = 0; s < 4; s++) {
      if (s === winner) continue;
      const amt = 8 + (selfDraw || s === from ? score.fan : 0);
      pay[s] -= amt; pay[winner] += amt;
    }
    return pay;
  };
})(typeof window !== 'undefined' ? window : globalThis);
