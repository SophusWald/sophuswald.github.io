/* Rules engine: hand analysis (向听 / 听牌 / 进张), win detection and 番 scoring.
 * Pure functions; no DOM. Works in the browser and in Node (for tests).
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  // Rule sets. Each one names its scorer (MJ.SCORERS[id]), the minimum 番 to win and which special hand shapes exist.
  // Hangzhou will be added as another entry once the house rules are known.
  const RULESETS = {
    basic: {
      id: 'basic',
      zh: '基础规则', py: 'jīchǔ guīzé', en: 'Basic rules',
      short: { zh: '基础', py: 'jīchǔ', en: 'basic' },
      about: 'Simple scoring: every complete hand wins, add up a few 番.',
      allowChi: true,
      allowDiscardWin: true, // 点炮 allowed
      sevenPairs: true,
      robKong: true,
      minFan: 1,
    },
    hongkong: {
      id: 'hongkong',
      zh: '港式麻将', py: 'Gǎngshì májiàng', en: 'Hong Kong rules',
      short: { zh: '港式', py: 'Gǎngshì', en: 'Hong Kong' },
      about: 'You need at least 3 番 to win; 10 番 is the limit. Points double as the 番 go up.',
      allowChi: true,
      allowDiscardWin: true,
      sevenPairs: false,
      thirteenOrphans: true,
      robKong: true,
      minFan: 3,
      maxFan: 10,
    },
    guobiao: {
      id: 'guobiao',
      zh: '国标麻将', py: 'guóbiāo májiàng', en: 'Chinese Official (MCR)',
      short: { zh: '国标', py: 'guóbiāo', en: 'Chinese Official' },
      about: 'The competition rules: 81 scoring patterns with exclusion rules. You need at least 8 番 to win (8番起和).',
      allowChi: true,
      allowDiscardWin: true,
      sevenPairs: true,
      thirteenOrphans: true,
      knitted: true, // 全不靠 / 七星不靠 / 组合龙
      robKong: true,
      minFan: 8,
    },
  };

  // ---------- special shapes ----------
  const YAOJIU = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  /** The six knitted straights (组合龙): suit order [a,b,c] takes 147 / 258 / 369. */
  const KNIT_PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const knitTiles = (perm) => perm.flatMap((s, i) => [s * 9 + i, s * 9 + i + 3, s * 9 + i + 6]);
  const KNITS = KNIT_PERMS.map(knitTiles);

  function shantenThirteen(c) {
    let kinds = 0, pair = 0;
    for (const t of YAOJIU) if (c[t]) { kinds++; if (c[t] >= 2) pair = 1; }
    return 13 - kinds - pair;
  }
  /** 全不靠: 14 different tiles from one knitted straight plus the honors. */
  function shantenQuanbukao(c) {
    let best = 13;
    for (const k of KNITS) {
      let n = 0;
      for (const t of k) if (c[t]) n++;
      for (let t = 27; t < 34; t++) if (c[t]) n++;
      best = Math.min(best, 13 - Math.min(n, 14));
    }
    return best;
  }
  /** 组合龙 + one set + a pair. `bound`: skip perms that can't beat it. */
  function shantenZuhelong(c, exposed, bound = 99) {
    let best = bound;
    if (exposed > 1) return best;
    for (const k of KNITS) {
      let missing = 0;
      for (const t of k) if (!c[t]) missing++;
      if (missing - 1 >= best) continue;
      const rest = c.slice();
      for (const t of k) if (rest[t]) rest[t]--;
      best = Math.min(best, missing + shantenRegularFast(rest, exposed + 3));
    }
    return best;
  }
  function isThirteen(c) { return YAOJIU.every((t) => c[t] >= 1) && sumCounts(c) === 14 && YAOJIU.some((t) => c[t] === 2); }
  function isQuanbukao(c) { return sumCounts(c) === 14 && shantenQuanbukao(c) === -1; }

  /** Shanten for an "all triplets" hand (碰碰和): only triplets and pairs count. */
  function shantenPungs(c, exposed = 0) {
    let T = 0, P = 0;
    for (let t = 0; t < 34; t++) { if (c[t] >= 3) T++; else if (c[t] === 2) P++; }
    T = Math.min(T, 4 - exposed);
    return 8 - 2 * (exposed + T) - Math.min(P, 5 - exposed - T);
  }

  // ---------- counts helpers ----------
  function toCounts(tiles) {
    const c = new Array(34).fill(0);
    for (const t of tiles) c[t]++;
    return c;
  }
  function fromCounts(c) {
    const out = [];
    for (let t = 0; t < 34; t++) for (let k = 0; k < c[t]; k++) out.push(t);
    return out;
  }
  const sumCounts = (c) => c.reduce((a, b) => a + b, 0);

  const ALL_TILES = Array.from({ length: 34 }, (_, t) => t);

  // ---------- 向听 (shanten) ----------
  const cache = new Map();

  /** Reference implementation (one search over the whole hand). Kept to test shantenRegularFast against. */
  function shantenRegularSlow(c, exposedMelds) {
    let best = 8;
    const work = c.slice();
    function dfs(i, m, t, p) {
      while (i < 34 && work[i] === 0) i++;
      if (i >= 34) {
        const mm = m + exposedMelds;
        let tt = t;
        if (mm + tt > 4) tt = 4 - mm;
        const s = 8 - 2 * mm - tt - p;
        if (s < best) best = s;
        return;
      }
      const suited = i < 27;
      const pos = i % 9;
      // triplet
      if (work[i] >= 3) { work[i] -= 3; dfs(i, m + 1, t, p); work[i] += 3; }
      // sequence
      if (suited && pos <= 6 && work[i + 1] && work[i + 2]) {
        work[i]--; work[i + 1]--; work[i + 2]--;
        dfs(i, m + 1, t, p);
        work[i]++; work[i + 1]++; work[i + 2]++;
      }
      // pair as the head (将)
      if (!p && work[i] >= 2) { work[i] -= 2; dfs(i, m, t, 1); work[i] += 2; }
      // pair as a partial set
      if (work[i] >= 2) { work[i] -= 2; dfs(i, m, t + 1, p); work[i] += 2; }
      // two-sided / edge partial (e.g. 34, 12)
      if (suited && pos <= 7 && work[i + 1]) {
        work[i]--; work[i + 1]--; dfs(i, m, t + 1, p); work[i]++; work[i + 1]++;
      }
      // gap partial (e.g. 35)
      if (suited && pos <= 6 && work[i + 2]) {
        work[i]--; work[i + 2]--; dfs(i, m, t + 1, p); work[i]++; work[i + 2]++;
      }
      // treat this tile as isolated
      work[i]--; dfs(i, m, t, p); work[i]++;
    }
    dfs(0, 0, 0, 0);
    return best;
  }

  // ---------- fast 向听: analyse each suit once, then combine ----------
  // A "front" lists the best (sets m, partial sets t, head pair p) combinations a group of tiles can make,
  // keeping only combinations that are not beaten in every respect. Suits are cached by their 9 counts.
  const frontCache = new Map();
  function prune(list) {
    // remove duplicates first (there can be thousands), then combinations beaten in every respect
    const seen = new Set(), uniq = [];
    for (const a of list) { const k = a.m * 100 + a.t * 2 + a.p; if (!seen.has(k)) { seen.add(k); uniq.push(a); } }
    return uniq.filter((a) => !uniq.some((b) => b !== a && b.p === a.p && b.m >= a.m && b.t >= a.t && (b.m > a.m || b.t > a.t)));
  }
  /** Front of one suit (counts c[from..from+len), `seq` = runs allowed) – same moves as shantenRegular's search.
   *  Returned as a flat array [m, t, p, m, t, p, …]; cached by a base-5 number of the counts. */
  function suitFront(c, from, len, seq) {
    let key = seq ? 0 : 1;
    for (let i = from + len - 1; i >= from; i--) key = key * 5 + c[i];
    key = key * 2 + (seq ? 1 : 0);
    const hit = frontCache.get(key);
    if (hit) return hit;
    const w = c.slice(from, from + len);
    const found = [];
    const n = len;
    (function dfs(i, m, t, p) {
      while (i < n && w[i] === 0) i++;
      if (i >= n) { found.push({ m, t, p }); return; }
      if (w[i] >= 3) { w[i] -= 3; dfs(i, m + 1, t, p); w[i] += 3; }
      if (seq && i <= 6 && w[i + 1] && w[i + 2]) { w[i]--; w[i + 1]--; w[i + 2]--; dfs(i, m + 1, t, p); w[i]++; w[i + 1]++; w[i + 2]++; }
      if (!p && w[i] >= 2) { w[i] -= 2; dfs(i, m, t, 1); w[i] += 2; }
      if (w[i] >= 2) { w[i] -= 2; dfs(i, m, t + 1, p); w[i] += 2; }
      if (seq && i <= 7 && w[i + 1]) { w[i]--; w[i + 1]--; dfs(i, m, t + 1, p); w[i]++; w[i + 1]++; }
      if (seq && i <= 6 && w[i + 2]) { w[i]--; w[i + 2]--; dfs(i, m, t + 1, p); w[i]++; w[i + 2]++; }
      w[i]--; dfs(i, m, t, p); w[i]++;
    })(0, 0, 0, 0);
    const front = prune(found).flatMap((x) => [x.m, x.t, x.p]);
    if (frontCache.size > 2000000) frontCache.clear();
    frontCache.set(key, front);
    return front;
  }
  /** Same result as shantenRegular, much faster: each suit is analysed once and cached, then combined. */
  function shantenRegularFast(c, exposedMelds = 0) {
    const A = suitFront(c, 0, 9, true), B = suitFront(c, 9, 9, true), C = suitFront(c, 18, 9, true), D = suitFront(c, 27, 7, false);
    let best = 8;
    for (let a = 0; a < A.length; a += 3) for (let b = 0; b < B.length; b += 3) {
      const pab = A[a + 2] + B[b + 2]; if (pab > 1) continue;
      const mab = A[a] + B[b], tab = A[a + 1] + B[b + 1];
      for (let k = 0; k < C.length; k += 3) {
        const pc = pab + C[k + 2]; if (pc > 1) continue;
        const mc = mab + C[k], tc = tab + C[k + 1];
        for (let d = 0; d < D.length; d += 3) {
          const p = pc + D[d + 2]; if (p > 1) continue;
          const mm = mc + D[d] + exposedMelds;
          let tt = tc + D[d + 1];
          if (mm + tt > 4) tt = 4 - mm;
          const s = 8 - 2 * mm - tt - p;
          if (s < best) best = s;
        }
      }
    }
    return best;
  }

  function shantenSevenPairs(c) {
    let pairs = 0, kinds = 0;
    for (let t = 0; t < 34; t++) {
      if (c[t] > 0) kinds++;
      if (c[t] >= 2) pairs++;
    }
    return 6 - pairs + Math.max(0, 7 - kinds);
  }

  /** Shanten of the concealed tiles `c` (counts) given `exposedMelds` already on the table.
   *  -1 = complete winning hand, 0 = 听牌 (ready), 1+ = tiles away from ready. */
  function shanten(c, exposedMelds = 0, rules = RULESETS.basic) {
    // no cache: the suit-by-suit calculation is faster than building a cache key
    let s = shantenRegularFast(c, exposedMelds);
    if (!rules.sevenPairs && !rules.thirteenOrphans && !rules.knitted) return s;
    let n = 0;
    for (let t = 0; t < 34; t++) n += c[t];
    if (exposedMelds === 0 && n >= 13) {
      if (rules.sevenPairs) s = Math.min(s, shantenSevenPairs(c));
      if (rules.thirteenOrphans) s = Math.min(s, shantenThirteen(c));
      if (rules.knitted) s = Math.min(s, shantenQuanbukao(c));
    }
    if (rules.knitted && n >= 10) s = shantenZuhelong(c, exposedMelds, s);
    return s;
  }


  const isWinningCounts = (c, exposedMelds = 0, rules = RULESETS.basic) => shanten(c, exposedMelds, rules) === -1;

  /** Tiles that could possibly matter to a hand (neighbours of what you hold; everything when special shapes are possible). */
  function candidateTiles(c, exposedMelds = 0, rules = RULESETS.basic) {
    if ((rules.thirteenOrphans || rules.knitted) && exposedMelds <= (rules.knitted ? 1 : 0)) return ALL_TILES;
    const out = [];
    for (let t = 0; t < 34; t++) {
      if (t >= 27) { if (c[t]) out.push(t); continue; }
      const pos = t % 9;
      let near = false;
      for (let d = -2; d <= 2 && !near; d++) {
        const p = pos + d;
        if (p >= 0 && p <= 8 && c[t + d]) near = true;
      }
      if (near) out.push(t);
    }
    return out;
  }

  /** Tiles that complete a hand of 3k+1 tiles (what you are 听-ing for). */
  function waits(c, exposedMelds = 0, rules = RULESETS.basic) {
    const out = [];
    for (const t of candidateTiles(c, exposedMelds, rules)) {
      if (c[t] >= 4) continue;
      c[t]++;
      if (isWinningCounts(c, exposedMelds, rules)) out.push(t);
      c[t]--;
    }
    return out;
  }

  /** 进张: tiles that reduce the shanten of a 3k+1 hand, with how many are still unseen. */
  function ukeire(c, exposedMelds, unseen, rules = RULESETS.basic) {
    const base = shanten(c, exposedMelds, rules);
    const tiles = [];
    let total = 0;
    for (const t of candidateTiles(c, exposedMelds, rules)) {
      if (c[t] >= 4) continue;
      c[t]++;
      const s = shanten(c, exposedMelds, rules);
      c[t]--;
      if (s < base) {
        const n = unseen ? unseen[t] : 4 - c[t];
        tiles.push({ tile: t, count: n });
        total += n;
      }
    }
    return { shanten: base, tiles, total };
  }

  /** For a 3k+2 hand: evaluate every possible discard. Sorted best first. */
  function discardOptions(c, exposedMelds, unseen, rules) {
    const res = [];
    for (let t = 0; t < 34; t++) {
      if (!c[t]) continue;
      c[t]--;
      const u = ukeire(c, exposedMelds, unseen, rules);
      c[t]++;
      res.push({ tile: t, shanten: u.shanten, ukeire: u.total, tiles: u.tiles });
    }
    res.sort((a, b) => a.shanten - b.shanten || b.ukeire - a.ukeire || tileKeepValue(c, a.tile) - tileKeepValue(c, b.tile));
    return res;
  }

  /** Rough "how useful is this tile to keep" – used to break ties (lower = discard first). */
  function tileKeepValue(c, t, ctx) {
    let v = 0;
    if (c[t] >= 2) v += 4;
    if (t >= 27) {
      // value honors (dragons, own/round wind) are worth keeping a little longer; other lone honors go first
      if (t >= 31 || (ctx && (t - 27 === ctx.seatWind || t - 27 === ctx.roundWind))) v += 1;
      else v -= 0.5;
      return v;
    }
    const pos = t % 9;
    for (const d of [-2, -1, 1, 2]) {
      const p = pos + d;
      if (p >= 0 && p <= 8 && c[t + d]) v += Math.abs(d) === 1 ? 2 : 1;
    }
    v += pos === 0 || pos === 8 ? 0 : pos === 1 || pos === 7 ? 0.5 : 1;
    return v;
  }

  // ---------- decomposition (for scoring and teaching) ----------
  /** All ways to split concealed counts into sets + one pair. Each result: {pair, sets:[{type,tile}]} */
  function decompositions(c) {
    const results = [];
    const work = c.slice();
    function splitSets(i, sets, pair) {
      while (i < 34 && work[i] === 0) i++;
      if (i >= 34) { results.push({ pair, sets: sets.slice() }); return; }
      if (work[i] >= 3) {
        work[i] -= 3; sets.push({ type: 'kezi', tile: i }); splitSets(i, sets, pair); sets.pop(); work[i] += 3;
      }
      if (i < 27 && i % 9 <= 6 && work[i + 1] && work[i + 2]) {
        work[i]--; work[i + 1]--; work[i + 2]--;
        sets.push({ type: 'shunzi', tile: i }); splitSets(i, sets, pair); sets.pop();
        work[i]++; work[i + 1]++; work[i + 2]++;
      }
    }
    for (let p = 0; p < 34; p++) {
      if (work[p] >= 2) {
        work[p] -= 2;
        splitSets(0, [], p);
        work[p] += 2;
      }
    }
    return results;
  }

  function isSevenPairs(c) {
    let pairs = 0;
    for (let t = 0; t < 34; t++) {
      if (c[t] === 2) pairs++;
      else if (c[t] === 4) pairs += 2;
      else if (c[t] !== 0) return false;
    }
    return pairs === 7;
  }

  // ---------- scoring ----------
  const FAN = {
    jibenhu: 1, zimo: 1, menqing: 1, pengpenghu: 2, hunyise: 2, qingyise: 4, ziyise: 6, qidui: 2,
    jianke: 1, menfengke: 1, quanfengke: 1, xiaosanyuan: 4, dasanyuan: 8, xiaosixi: 8, dasixi: 12,
    minggang: 1, angang: 2, gangshangkaihua: 1, haidilaoyue: 1, qiangganghu: 1,
  };

  /**
   * Score a winning hand.
   * ctx = { concealed: counts incl. winning tile, melds: [...], selfDraw, seatWind, roundWind,
   *         gangShang, haidi, qiangGang, rules }
   * Returns { fan, items: [{key, fan, count}], form: 'regular'|'qidui', decomposition } or null if not a win.
   */
  function scoreHand(ctx) {
    const { concealed, melds = [], rules = RULESETS.basic } = ctx;
    const exposed = melds.length;
    if (!isWinningCounts(concealed, exposed, rules)) return null;

    const allTiles = fromCounts(concealed).concat(...melds.map((m) => m.tiles));
    const suits = new Set(allTiles.filter((t) => t < 27).map((t) => Math.floor(t / 9)));
    const hasHonor = allTiles.some((t) => t >= 27);
    const isOpen = melds.some((m) => m.type !== 'angang');

    function common(items) {
      if (ctx.selfDraw) items.push({ key: 'zimo', fan: FAN.zimo });
      if (!isOpen) items.push({ key: 'menqing', fan: FAN.menqing });
      if (suits.size === 0) items.push({ key: 'ziyise', fan: FAN.ziyise });
      else if (suits.size === 1 && !hasHonor) items.push({ key: 'qingyise', fan: FAN.qingyise });
      else if (suits.size === 1 && hasHonor) items.push({ key: 'hunyise', fan: FAN.hunyise });
      if (ctx.gangShang) items.push({ key: 'gangshangkaihua', fan: FAN.gangshangkaihua });
      if (ctx.haidi && ctx.selfDraw) items.push({ key: 'haidilaoyue', fan: FAN.haidilaoyue });
      if (ctx.qiangGang) items.push({ key: 'qiangganghu', fan: FAN.qiangganghu });
    }

    const candidates = [];

    // Seven pairs
    if (rules.sevenPairs && exposed === 0 && isSevenPairs(concealed)) {
      const items = [{ key: 'qidui', fan: FAN.qidui }];
      common(items);
      // 七对 is always concealed; don't double-count 门清
      const i = items.findIndex((x) => x.key === 'menqing');
      if (i >= 0) items.splice(i, 1);
      candidates.push({ form: 'qidui', items, decomposition: null });
    }

    // Regular 4 sets + pair
    for (const d of decompositions(concealed)) {
      const sets = d.sets.map((s) => ({ ...s, concealed: true }));
      for (const m of melds) {
        if (m.type === 'chi') sets.push({ type: 'shunzi', tile: Math.min(...m.tiles), concealed: false });
        else sets.push({ type: m.type === 'peng' ? 'kezi' : 'gang', gangType: m.type, tile: m.tiles[0], concealed: m.type === 'angang' });
      }
      const items = [{ key: 'jibenhu', fan: FAN.jibenhu }];
      const triplets = sets.filter((s) => s.type !== 'shunzi');
      if (triplets.length === 4) items.push({ key: 'pengpenghu', fan: FAN.pengpenghu });

      const dragonTrips = triplets.filter((s) => s.tile >= 31).length;
      const windTrips = triplets.filter((s) => s.tile >= 27 && s.tile <= 30).length;
      const pairIsDragon = d.pair >= 31;
      const pairIsWind = d.pair >= 27 && d.pair <= 30;
      if (dragonTrips === 3) items.push({ key: 'dasanyuan', fan: FAN.dasanyuan });
      else if (dragonTrips === 2 && pairIsDragon) items.push({ key: 'xiaosanyuan', fan: FAN.xiaosanyuan });
      if (windTrips === 4) items.push({ key: 'dasixi', fan: FAN.dasixi });
      else if (windTrips === 3 && pairIsWind) items.push({ key: 'xiaosixi', fan: FAN.xiaosixi });

      if (dragonTrips) items.push({ key: 'jianke', fan: FAN.jianke * dragonTrips, count: dragonTrips });
      if (windTrips < 4) {
        if (triplets.some((s) => s.tile === 27 + ctx.seatWind)) items.push({ key: 'menfengke', fan: FAN.menfengke });
        if (triplets.some((s) => s.tile === 27 + ctx.roundWind)) items.push({ key: 'quanfengke', fan: FAN.quanfengke });
      }
      const mg = melds.filter((m) => m.type === 'minggang' || m.type === 'jiagang').length;
      const ag = melds.filter((m) => m.type === 'angang').length;
      if (mg) items.push({ key: 'minggang', fan: FAN.minggang * mg, count: mg });
      if (ag) items.push({ key: 'angang', fan: FAN.angang * ag, count: ag });
      common(items);
      candidates.push({ form: 'regular', items, decomposition: { pair: d.pair, sets } });
    }

    if (!candidates.length) return null;
    for (const c of candidates) c.fan = c.items.reduce((a, b) => a + b.fan, 0);
    candidates.sort((a, b) => b.fan - a.fan);
    return candidates[0];
  }

  // ---------- shared helpers for the scorers ----------
  /** A meld as a scoring set. */
  function meldSet(m) {
    if (m.type === 'chi') return { type: 'shunzi', tile: Math.min(...m.tiles), concealed: false, meld: true };
    if (m.type === 'peng') return { type: 'kezi', tile: m.tiles[0], concealed: false, meld: true };
    return { type: 'gang', gangType: m.type, tile: m.tiles[0], concealed: m.type === 'angang', meld: true };
  }

  /**
   * Every way to read a complete hand, including where the winning tile sits (it matters for
   * concealed triplets and wait patterns). Returns forms:
   *   {form:'regular', pair, sets, win:{kind:'pair'|'shunzi'|'kezi', idx, pos}}
   *   {form:'qidui'} {form:'shisanyao'} {form:'quanbukao'}
   *   {form:'zuhelong', knit:[9 tiles], pair, sets, win}
   */
  function winForms(c, melds, winTile, selfDraw, rules) {
    const forms = [];
    const exposed = melds.length;
    const meldSets = melds.map(meldSet);
    function regular(counts, extra) {
      for (const d of decompositions(counts)) {
        if (d.sets.length + exposed + (extra ? 3 : 0) !== 4) continue;
        const sets0 = d.sets.map((s) => ({ ...s, concealed: true }));
        const places = [];
        if (d.pair === winTile) places.push({ kind: 'pair' });
        const seen = new Set();
        sets0.forEach((s, idx) => {
          let pos = -1;
          if (s.type === 'kezi' && s.tile === winTile) pos = 0;
          if (s.type === 'shunzi' && winTile >= s.tile && winTile <= s.tile + 2) pos = winTile - s.tile;
          const k = s.type + s.tile + ':' + pos;
          if (pos < 0 || seen.has(k)) return;
          seen.add(k);
          places.push({ kind: s.type, idx, pos });
        });
        if (!places.length) places.push(null); // winning tile is in the knitted part
        for (const win of places) {
          const sets = sets0.map((s) => ({ ...s }));
          if (win && win.kind === 'kezi' && !selfDraw) sets[win.idx].concealed = false; // completed with a discard
          forms.push({ form: extra ? 'zuhelong' : 'regular', knit: extra || undefined, pair: d.pair, sets: sets.concat(meldSets), win });
        }
      }
    }
    regular(c, null);
    if (exposed === 0 && rules.sevenPairs && isSevenPairs(c)) forms.push({ form: 'qidui' });
    if (exposed === 0 && rules.thirteenOrphans && isThirteen(c)) forms.push({ form: 'shisanyao' });
    if (rules.knitted) {
      if (exposed === 0 && isQuanbukao(c)) forms.push({ form: 'quanbukao' });
      if (exposed <= 1) {
        for (const k of KNITS) {
          if (!k.every((t) => c[t])) continue;
          const rest = c.slice();
          for (const t of k) rest[t]--;
          regular(rest, k);
        }
      }
    }
    return forms;
  }

  // Scorers register themselves here: SCORERS[rules.id](ctx) → {fan, items, form, decomposition} | null
  const SCORERS = { basic: (ctx) => scoreHand(ctx) };
  // Fan tables for the reference page / lessons: FAN_TABLES[id] = [{key, fan}]
  const FAN_TABLES = { basic: Object.entries(FAN).map(([key, fan]) => ({ key, fan })) };
  // How the score turns into payments: PAYERS[id](score, winner, from, selfDraw) → [4 numbers]
  const PAYERS = {
    basic(score, winner, from, selfDraw) {
      const pay = [0, 0, 0, 0];
      for (let s = 0; s < 4; s++) {
        if (s === winner || (!selfDraw && s !== from)) continue;
        pay[s] -= score.fan; pay[winner] += score.fan;
      }
      return pay;
    },
  };

  /** Score a winning hand under ctx.rules. ctx = {concealed (counts incl. winning tile), melds, winTile, selfDraw,
   *  seatWind, roundWind, gangShang, haidi, qiangGang, juezhang, rules} */
  function score(ctx) {
    const rules = ctx.rules || RULESETS.basic;
    return (SCORERS[rules.id] || SCORERS.basic)({ melds: [], ...ctx, rules });
  }
  const payments = (rules, sc, winner, from, selfDraw) => (PAYERS[rules.id] || PAYERS.basic)(sc, winner, from, selfDraw);

  Object.assign(MJ, {
    RULESETS, FAN, toCounts, fromCounts, sumCounts, shanten, isWinningCounts, waits, ukeire,
    discardOptions, tileKeepValue, decompositions, isSevenPairs, scoreHand, candidateTiles,
    shantenRegular: shantenRegularFast, shantenRegularFast, shantenRegularSlow, shantenSevenPairs, shantenThirteen, shantenQuanbukao, shantenZuhelong, shantenPungs,
    YAOJIU, KNITS, KNIT_PERMS, isThirteen, isQuanbukao, winForms, meldSet,
    SCORERS, FAN_TABLES, PAYERS, score, payments,
  });
})(typeof window !== 'undefined' ? window : globalThis);
