/* Rules engine: hand analysis (向听 / 听牌 / 进张), win detection and 番 scoring.
 * Pure functions; no DOM. Works in the browser and in Node (for tests).
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  // Rule sets. Only "basic" is playable for now; Hangzhou will be added as another entry.
  const RULESETS = {
    basic: {
      id: 'basic',
      zh: '基础规则', py: 'jīchǔ guīzé', en: 'Basic Chinese rules',
      allowChi: true,
      allowDiscardWin: true, // 点炮 allowed
      sevenPairs: true,
      robKong: true,
    },
  };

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

  // ---------- 向听 (shanten) ----------
  const cache = new Map();

  function shantenRegular(c, exposedMelds) {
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
    const key = c.join('') + '|' + exposedMelds + (rules.sevenPairs ? 's' : '');
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    let s = shantenRegular(c, exposedMelds);
    if (rules.sevenPairs && exposedMelds === 0 && sumCounts(c) >= 13) s = Math.min(s, shantenSevenPairs(c));
    if (cache.size > 200000) cache.clear();
    cache.set(key, s);
    return s;
  }

  const isWinningCounts = (c, exposedMelds = 0, rules) => shanten(c, exposedMelds, rules) === -1;

  /** Tiles that could possibly matter to a hand (neighbours of what you hold). */
  function candidateTiles(c) {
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
  function waits(c, exposedMelds = 0, rules) {
    const out = [];
    for (const t of candidateTiles(c)) {
      if (c[t] >= 4) continue;
      c[t]++;
      if (isWinningCounts(c, exposedMelds, rules)) out.push(t);
      c[t]--;
    }
    return out;
  }

  /** 进张: tiles that reduce the shanten of a 3k+1 hand, with how many are still unseen. */
  function ukeire(c, exposedMelds, unseen, rules) {
    const base = shanten(c, exposedMelds, rules);
    const tiles = [];
    let total = 0;
    for (const t of candidateTiles(c)) {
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
      if (ctx.haidi) items.push({ key: 'haidilaoyue', fan: FAN.haidilaoyue });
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

  Object.assign(MJ, {
    RULESETS, FAN, toCounts, fromCounts, sumCounts, shanten, isWinningCounts, waits, ukeire,
    discardOptions, tileKeepValue, decompositions, isSevenPairs, scoreHand, candidateTiles,
  });
})(typeof window !== 'undefined' ? window : globalThis);
