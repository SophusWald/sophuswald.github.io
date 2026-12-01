/* Tile definitions, names (汉字 / pinyin / English) and SVG tile faces.
 *
 * Tile types are integers 0..33:
 *   0-8   万 wàn   (characters) 1-9
 *   9-17  筒 tǒng  (dots)       1-9
 *   18-26 条 tiáo  (bamboo)     1-9
 *   27-30 东 南 西 北 (winds)
 *   31-33 中 发 白 (dragons)
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  const NUM_ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const NUM_PY = ['yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];

  const SUITS = [
    { key: 'wan', zh: '万', py: 'wàn', en: 'Characters', face: '萬' },
    { key: 'tong', zh: '筒', py: 'tǒng', en: 'Dots', face: '' },
    { key: 'tiao', zh: '条', py: 'tiáo', en: 'Bamboo', face: '' },
  ];

  const HONORS = [
    { zh: '东', py: 'dōng', en: 'East wind', face: '東', color: '#1d2b53', full: '东风', fullPy: 'dōng fēng' },
    { zh: '南', py: 'nán', en: 'South wind', face: '南', color: '#1d2b53', full: '南风', fullPy: 'nán fēng' },
    { zh: '西', py: 'xī', en: 'West wind', face: '西', color: '#1d2b53', full: '西风', fullPy: 'xī fēng' },
    { zh: '北', py: 'běi', en: 'North wind', face: '北', color: '#1d2b53', full: '北风', fullPy: 'běi fēng' },
    { zh: '中', py: 'zhōng', en: 'Red dragon', face: '中', color: '#c8102e', full: '红中', fullPy: 'hóng zhōng' },
    { zh: '发', py: 'fā', en: 'Green dragon', face: '發', color: '#0b7a3b', full: '发财', fullPy: 'fā cái' },
    { zh: '白', py: 'bái', en: 'White dragon', face: '', color: '#2457a6', full: '白板', fullPy: 'bái bǎn' },
  ];

  const isSuit = (t) => t < 27;
  const isHonor = (t) => t >= 27;
  const isWind = (t) => t >= 27 && t <= 30;
  const isDragon = (t) => t >= 31;
  const suitOf = (t) => (t < 27 ? Math.floor(t / 9) : -1);
  const numOf = (t) => (t < 27 ? (t % 9) + 1 : 0);
  const isTerminal = (t) => t < 27 && (t % 9 === 0 || t % 9 === 8);

  function tileName(t) {
    if (isSuit(t)) {
      const s = SUITS[suitOf(t)], n = numOf(t);
      const zh = NUM_ZH[n - 1] + s.zh;
      const py = NUM_PY[n - 1] + ' ' + s.py;
      let en = n + ' ' + s.en;
      let alias = null;
      if (t === 18) alias = { zh: '幺鸡', py: 'yāo jī', en: '"little chicken" – nickname of 1 Bamboo (it shows a bird)' };
      return { zh, py, en, alias };
    }
    const h = HONORS[t - 27];
    return { zh: h.zh, py: h.py, en: h.en, alias: { zh: h.full, py: h.fullPy, en: 'full name' } };
  }

  // ---------- SVG faces ----------
  const C = { blue: '#1f4fa3', green: '#0b7a3b', red: '#c8102e', ink: '#1d2b53' };

  function dot(x, y, r, color) {
    return (
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>` +
      `<circle cx="${x}" cy="${y}" r="${r * 0.68}" fill="#fffdf6"/>` +
      `<circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="${color}"/>` +
      `<circle cx="${x}" cy="${y}" r="${r * 0.14}" fill="#fffdf6"/>`
    );
  }

  function stick(x, y, h, color) {
    const w = 7;
    const top = y - h / 2;
    return (
      `<rect x="${x - w / 2}" y="${top}" width="${w}" height="${h}" rx="3" fill="${color}"/>` +
      `<line x1="${x - w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y}" stroke="#fffdf6" stroke-width="1.4"/>` +
      `<line x1="${x}" y1="${top + 2}" x2="${x}" y2="${top + h - 2}" stroke="#fffdf6" stroke-width="0.9" opacity="0.6"/>`
    );
  }

  const DOTS = {
    1: () => dot(30, 40, 19, C.red) + `<circle cx="30" cy="40" r="23" fill="none" stroke="${C.green}" stroke-width="2.5" stroke-dasharray="3 2.4"/>`,
    2: () => dot(30, 22, 11, C.green) + dot(30, 58, 11, C.blue),
    3: () => dot(15, 16, 9, C.blue) + dot(30, 40, 9, C.red) + dot(45, 64, 9, C.green),
    4: () => [[17, 22, C.blue], [43, 22, C.green], [17, 58, C.green], [43, 58, C.blue]].map(([x, y, c]) => dot(x, y, 10, c)).join(''),
    5: () => [[16, 18, C.blue], [44, 18, C.green], [16, 62, C.green], [44, 62, C.blue]].map(([x, y, c]) => dot(x, y, 9, c)).join('') + dot(30, 40, 9, C.red),
    6: () => [[18, 16, C.green], [42, 16, C.green], [18, 44, C.red], [42, 44, C.red], [18, 66, C.red], [42, 66, C.red]].map(([x, y, c]) => dot(x, y, 8.5, c)).join(''),
    7: () => [[13, 12], [30, 20], [47, 28]].map(([x, y]) => dot(x, y, 7, C.green)).join('') + [[18, 50], [42, 50], [18, 68], [42, 68]].map(([x, y]) => dot(x, y, 7.5, C.red)).join(''),
    8: () => [13, 31, 49, 67].flatMap((y) => [dot(18, y, 7.5, C.blue), dot(42, y, 7.5, C.blue)]).join(''),
    9: () => [[14, C.blue], [40, C.red], [66, C.green]].flatMap(([y, c]) => [12, 30, 48].map((x) => dot(x, y, 7.5, c))).join(''),
  };

  function bird() {
    // A small stylised bird for 1 Bamboo (幺鸡).
    return (
      `<path d="M20 52 Q8 70 14 74 Q22 64 26 56 Z" fill="${C.green}"/>` +
      `<path d="M24 54 Q18 74 26 76 Q30 64 30 56 Z" fill="${C.red}"/>` +
      `<ellipse cx="32" cy="44" rx="13" ry="10" fill="${C.green}"/>` +
      `<path d="M26 42 Q34 34 42 44 Q34 40 28 46 Z" fill="${C.red}"/>` +
      `<circle cx="40" cy="26" r="7" fill="${C.green}"/>` +
      `<path d="M35 31 Q34 36 30 38 L40 38 Q42 34 42 31 Z" fill="${C.green}"/>` +
      `<path d="M46 25 L53 27 L46 29 Z" fill="${C.red}"/>` +
      `<circle cx="41.5" cy="24.5" r="1.6" fill="#fffdf6"/>` +
      `<path d="M37 19 Q38 12 43 13 Q40 16 40 20 Z" fill="${C.red}"/>` +
      `<line x1="30" y1="54" x2="28" y2="64" stroke="${C.ink}" stroke-width="1.5"/>` +
      `<line x1="35" y1="54" x2="37" y2="64" stroke="${C.ink}" stroke-width="1.5"/>`
    );
  }

  const STICKS = {
    1: bird,
    2: () => stick(30, 22, 26, C.green) + stick(30, 58, 26, C.green),
    3: () => stick(30, 22, 26, C.green) + stick(18, 58, 26, C.green) + stick(42, 58, 26, C.green),
    4: () => [[18, 22], [42, 22], [18, 58], [42, 58]].map(([x, y]) => stick(x, y, 26, C.green)).join(''),
    5: () => [[15, 22], [45, 22], [15, 58], [45, 58]].map(([x, y]) => stick(x, y, 26, C.green)).join('') + stick(30, 40, 26, C.red),
    6: () => [14, 30, 46].flatMap((x) => [stick(x, 22, 26, C.green), stick(x, 58, 26, C.green)]).join(''),
    7: () => stick(30, 13, 18, C.red) + [14, 30, 46].flatMap((x) => [stick(x, 39, 20, C.green), stick(x, 64, 20, C.green)]).join(''),
    8: () => [12, 24, 36, 48].flatMap((x) => [stick(x, 22, 26, C.green), stick(x, 58, 26, C.green)]).join(''),
    9: () => [14, 30, 46].flatMap((x) => [14, 40, 66].map((y) => stick(x, y, 20, x === 30 ? C.red : C.green))).join(''),
  };

  const FONT = `font-family="'Noto Serif SC','Songti SC','STSong','SimSun',serif" font-weight="700"`;

  function tileSVG(t) {
    let body = '';
    if (t < 9) {
      const n = numOf(t);
      body =
        `<text x="30" y="33" text-anchor="middle" font-size="28" fill="${C.ink}" ${FONT}>${NUM_ZH[n - 1]}</text>` +
        `<text x="30" y="70" text-anchor="middle" font-size="30" fill="${C.red}" ${FONT}>萬</text>`;
    } else if (t < 18) {
      body = DOTS[numOf(t)]();
    } else if (t < 27) {
      body = STICKS[numOf(t)]();
    } else if (t === 33) {
      body = `<rect x="12" y="14" width="36" height="52" rx="3" fill="none" stroke="${C.blue}" stroke-width="4"/>` +
        `<rect x="18" y="20" width="24" height="40" rx="2" fill="none" stroke="${C.blue}" stroke-width="1.5"/>`;
    } else {
      const h = HONORS[t - 27];
      body = `<text x="30" y="55" text-anchor="middle" font-size="40" fill="${h.color}" ${FONT}>${h.face}</text>`;
    }
    return `<svg viewBox="0 0 60 80" aria-hidden="true">${body}</svg>`;
  }

  // ---------- Glossary ----------
  // Every term the app uses, so it can be rendered as 汉字 + pinyin with English on tap.
  const TERMS = {
    majiang: { zh: '麻将', py: 'májiàng', en: 'mahjong' },
    pai: { zh: '牌', py: 'pái', en: 'tile' },
    shoupai: { zh: '手牌', py: 'shǒupái', en: 'your hand (tiles in hand)' },
    paiqiang: { zh: '牌墙', py: 'páiqiáng', en: 'the wall (tiles left to draw)' },
    paihe: { zh: '牌河', py: 'páihé', en: '"river" – the discards in front of a player' },
    xipai: { zh: '洗牌', py: 'xǐpái', en: 'shuffle' },
    fapai: { zh: '发牌', py: 'fāpái', en: 'deal tiles' },
    mopai: { zh: '摸牌', py: 'mōpái', en: 'draw a tile' },
    dapai: { zh: '打', py: 'dǎ', en: 'discard (lit. "hit") – e.g. 打三筒 = discard 3 Dots' },
    chupai: { zh: '出牌', py: 'chūpái', en: 'play/discard a tile' },
    chi: { zh: '吃', py: 'chī', en: 'chow – take the previous player\'s discard to make a run (lit. "eat")' },
    peng: { zh: '碰', py: 'pèng', en: 'pung – take any discard to make three of a kind (lit. "bump")' },
    gang: { zh: '杠', py: 'gàng', en: 'kong – four of a kind; you then draw a replacement tile' },
    minggang: { zh: '明杠', py: 'mínggàng', en: 'exposed kong – made from a discard' },
    angang: { zh: '暗杠', py: 'àngàng', en: 'concealed kong – four drawn yourself' },
    jiagang: { zh: '加杠', py: 'jiāgàng', en: 'add a 4th tile to your exposed pung (also 补杠 bǔgàng)' },
    hu: { zh: '胡', py: 'hú', en: 'win! (declare a winning hand)' },
    hupai: { zh: '胡牌', py: 'húpái', en: 'winning hand / to win' },
    zimo: { zh: '自摸', py: 'zìmō', en: 'self-draw win – you drew the winning tile yourself' },
    dianpao: { zh: '点炮', py: 'diǎnpào', en: 'deal-in – your discard let someone win (also 放炮 fàngpào)' },
    guo: { zh: '过', py: 'guò', en: 'pass – don\'t claim the tile' },
    tingpai: { zh: '听牌', py: 'tīngpái', en: 'ready hand – one tile away from winning' },
    ting: { zh: '听', py: 'tīng', en: 'waiting for (lit. "listen") – e.g. 听三筒' },
    xiangting: { zh: '向听', py: 'xiàngtīng', en: 'how many tiles away from a ready hand (0 = ready)' },
    jinzhang: { zh: '进张', py: 'jìnzhāng', en: 'useful tiles – tiles that would improve your hand' },
    shunzi: { zh: '顺子', py: 'shùnzi', en: 'run / sequence – e.g. 3-4-5 of one suit' },
    kezi: { zh: '刻子', py: 'kèzi', en: 'triplet – three identical tiles' },
    duizi: { zh: '对子', py: 'duìzi', en: 'pair – two identical tiles' },
    jiang: { zh: '将', py: 'jiàng', en: 'the pair in a winning hand (lit. "general"; also 将牌)' },
    mianzi: { zh: '面子', py: 'miànzi', en: 'set – a 顺子, 刻子 or 杠' },
    shupai: { zh: '数牌', py: 'shùpái', en: 'number tiles (万, 筒, 条)' },
    zipai: { zh: '字牌', py: 'zìpái', en: 'honor tiles (winds and dragons)' },
    fengpai: { zh: '风牌', py: 'fēngpái', en: 'wind tiles (东南西北)' },
    jianpai: { zh: '箭牌', py: 'jiànpái', en: 'dragon tiles (中发白)' },
    wan: { zh: '万', py: 'wàn', en: 'Characters suit (10,000). Printed 萬 on tiles' },
    tong: { zh: '筒', py: 'tǒng', en: 'Dots / circles suit (also called 饼 bǐng)' },
    tiao: { zh: '条', py: 'tiáo', en: 'Bamboo suit (also called 索 suǒ)' },
    zhuangjia: { zh: '庄家', py: 'zhuāngjiā', en: 'dealer – starts with 14 tiles and plays first' },
    xianjia: { zh: '闲家', py: 'xiánjiā', en: 'non-dealer' },
    lianzhuang: { zh: '连庄', py: 'liánzhuāng', en: 'dealer stays dealer (after winning or a draw)' },
    shangjia: { zh: '上家', py: 'shàngjiā', en: 'player before you (on your left) – you can 吃 only from them' },
    xiajia: { zh: '下家', py: 'xiàjiā', en: 'player after you (on your right)' },
    duijia: { zh: '对家', py: 'duìjiā', en: 'player opposite you' },
    menfeng: { zh: '门风', py: 'ménfēng', en: 'seat wind – your own wind this hand' },
    quanfeng: { zh: '圈风', py: 'quānfēng', en: 'round (prevailing) wind' },
    liuju: { zh: '流局', py: 'liújú', en: 'draw – the wall ran out and nobody won' },
    fan: { zh: '番', py: 'fān', en: 'scoring unit – each pattern in your hand is worth some 番' },
    fenshu: { zh: '分数', py: 'fēnshù', en: 'score / points' },
    jiaolian: { zh: '教练', py: 'jiàoliàn', en: 'coach' },
    tishi: { zh: '提示', py: 'tíshì', en: 'hint' },
    xuexi: { zh: '学习', py: 'xuéxí', en: 'study / learn' },
    duiju: { zh: '对局', py: 'duìjú', en: 'a game / match' },
    cihui: { zh: '词汇', py: 'cíhuì', en: 'vocabulary' },
    shezhi: { zh: '设置', py: 'shèzhì', en: 'settings' },
    xiayiju: { zh: '下一局', py: 'xià yì jú', en: 'next hand' },
    caishen: { zh: '财神', py: 'cáishén', en: 'God of Wealth – Hangzhou\'s wild tile (can stand for any tile)' },
    baotou: { zh: '爆头', py: 'bàotóu', en: 'Hangzhou special win involving the 财神 as the pair' },
    hangzhou: { zh: '杭州', py: 'Hángzhōu', en: 'Hangzhou' },
    // scoring systems
    gangshi: { zh: '港式', py: 'Gǎngshì', en: 'Hong Kong style (mahjong rules)' },
    guobiao: { zh: '国标', py: 'guóbiāo', en: 'Chinese Official rules (MCR) – short for 国家标准, "national standard"' },
    qihu: { zh: '起和', py: 'qǐ hú', en: 'the minimum 番 you need to declare a win (also written 起胡)' },
    baopeng: { zh: '爆棚', py: 'bàopéng', en: 'limit hand – the score is capped at the maximum' },
    difen: { zh: '底分', py: 'dǐfēn', en: 'base points – paid on every win, whatever the hand' },
    buji: { zh: '不计', py: 'bú jì', en: '"not counted" – a pattern already included in a bigger one doesn\'t score again' },
    taosuan: { zh: '套算一次', py: 'tào suàn yí cì', en: 'account-once principle – each further combination must bring in a new set' },
    mubiao: { zh: '目标', py: 'mùbiāo', en: 'target / route – the pattern you are building towards' },
    banchong: { zh: '半铳', py: 'bàn chòng', en: '"half gun" – the discarder pays in full, the other two pay half' },
    quanchong: { zh: '全铳', py: 'quán chòng', en: '"full gun" – the discarder pays for all three players' },
    rumen: { zh: '入门', py: 'rùmén', en: 'beginner' },
    jinjie: { zh: '进阶', py: 'jìnjiē', en: 'intermediate' },
    gaoji: { zh: '高级', py: 'gāojí', en: 'advanced' },
    weixian: { zh: '危险', py: 'wēixiǎn', en: 'dangerous' },
    anquanpai: { zh: '安全牌', py: 'ānquán pái', en: 'safe tile – unlikely to let anyone win' },
    // scoring patterns
    jibenhu: { zh: '胡牌', py: 'húpái', en: 'basic win' },
    menqing: { zh: '门清', py: 'ménqīng', en: 'concealed hand – no 吃/碰/明杠 (short for 门前清)' },
    pengpenghu: { zh: '碰碰胡', py: 'pèngpèng hú', en: 'all triplets – four 刻子/杠 + pair' },
    qingyise: { zh: '清一色', py: 'qīng yí sè', en: 'pure one suit – every tile from one suit' },
    hunyise: { zh: '混一色', py: 'hùn yí sè', en: 'mixed one suit – one suit plus honors' },
    ziyise: { zh: '字一色', py: 'zì yí sè', en: 'all honors' },
    qidui: { zh: '七对', py: 'qī duì', en: 'seven pairs (also 七小对)' },
    jianke: { zh: '箭刻', py: 'jiàn kè', en: 'dragon triplet (中/发/白)' },
    menfengke: { zh: '门风刻', py: 'ménfēng kè', en: 'triplet of your seat wind' },
    quanfengke: { zh: '圈风刻', py: 'quānfēng kè', en: 'triplet of the round wind' },
    xiaosanyuan: { zh: '小三元', py: 'xiǎo sān yuán', en: 'little three dragons – 2 dragon triplets + dragon pair' },
    dasanyuan: { zh: '大三元', py: 'dà sān yuán', en: 'big three dragons – triplets of all 3 dragons' },
    xiaosixi: { zh: '小四喜', py: 'xiǎo sì xǐ', en: 'little four winds – 3 wind triplets + wind pair' },
    dasixi: { zh: '大四喜', py: 'dà sì xǐ', en: 'big four winds – triplets of all 4 winds' },
    gangshangkaihua: { zh: '杠上开花', py: 'gàng shàng kāi huā', en: 'win on the replacement tile after a kong (lit. "flower blooms on the kong")' },
    haidilaoyue: { zh: '海底捞月', py: 'hǎi dǐ lāo yuè', en: 'self-draw win on the very last tile (lit. "fishing the moon from the sea bottom")' },
    qiangganghu: { zh: '抢杠胡', py: 'qiǎng gàng hú', en: 'robbing the kong – win on the tile someone adds to a pung' },
  };

  MJ.NUM_ZH = NUM_ZH;
  MJ.NUM_PY = NUM_PY;
  MJ.SUITS = SUITS;
  MJ.HONORS = HONORS;
  MJ.TERMS = TERMS;
  Object.assign(MJ, { isSuit, isHonor, isWind, isDragon, suitOf, numOf, isTerminal, tileName, tileSVG });
})(typeof window !== 'undefined' ? window : globalThis);
