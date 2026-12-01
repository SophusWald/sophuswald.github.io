/* Planning for rules with a minimum 番 (港式 3番, 国标 8番).
 *
 * A complete hand isn't enough there, so the AI and the coach think in "routes" (目标): a pattern that is worth
 * enough on its own, e.g. 清一色, 花龙, or 混一色 + a dragon triplet. A route fixes some tiles (a run of 123 万 …)
 * and/or limits which tiles may be used (only 条 + honors). Its distance is like 向听: how many useful tiles
 * the hand still needs before it is ready for that route.
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});
  const INF = 99;

  const chow = (t) => ({ type: 'chow', tile: t, tiles: [t, t + 1, t + 2] });
  const pung = (t) => ({ type: 'pung', tile: t, tiles: [t, t, t] });
  const knit = (tiles) => ({ type: 'knit', tiles });
  function suitFilter(s, honors) {
    const f = new Uint8Array(34);
    for (let t = 0; t < 34; t++) f[t] = t < 27 ? (Math.floor(t / 9) === s ? 1 : 0) : (honors ? 1 : 0);
    return f;
  }
  const PERMS = MJ.KNIT_PERMS;

  const targetCache = new Map();
  /** All routes for a rule set and seat. Each: {keys:[term keys], fan, shape, sets, filter, concealed} */
  function targetsFor(rules, seatWind, roundWind) {
    const ck = rules.id + seatWind + roundWind;
    if (targetCache.has(ck)) return targetCache.get(ck);
    const T = [];
    const add = (keys, fan, o = {}) => T.push({ keys, fan, shape: 'regular', sets: [], filter: null, ...o });
    const valueHonors = [...new Set([31, 32, 33, 27 + seatWind, 27 + roundWind])];
    const honorKey = (h, pre) => pre + (h >= 31 ? 'jianke' : h - 27 === seatWind ? (pre === 'gb_' ? 'menfengke' : 'menfeng') : (pre === 'gb_' ? 'quanfengke' : 'quanfeng'));

    if (rules.id === 'guobiao') {
      for (let s = 0; s < 3; s++) {
        add(['gb_qingyise'], 24, { filter: suitFilter(s, false) });
        add(['gb_hunyise', 'gb_pengpenghe'], 12, { filter: suitFilter(s, true), shape: 'pungs' });
        add(['gb_hunyise', 'gb_menqianqing'], 8, { filter: suitFilter(s, true), concealed: true });
        for (const h of valueHonors) add(['gb_hunyise', honorKey(h, 'gb_')], 8, { filter: suitFilter(s, true), sets: [pung(h)] });
        add(['gb_qinglong'], 16, { sets: [chow(s * 9), chow(s * 9 + 3), chow(s * 9 + 6)] });
        for (let n = 0; n < 7; n++) {
          add(['gb_yisesantongshun'], 24, { sets: [chow(s * 9 + n), chow(s * 9 + n), chow(s * 9 + n)] });
          add(['gb_yisesanjiegao'], 24, { sets: [pung(s * 9 + n), pung(s * 9 + n + 1), pung(s * 9 + n + 2)] });
        }
        for (const step of [1, 2]) for (let n = 0; n + 2 * step <= 6; n++) {
          add(['gb_yisesanbugao'], 16, { sets: [chow(s * 9 + n), chow(s * 9 + n + step), chow(s * 9 + n + 2 * step)] });
        }
      }
      for (const h of valueHonors) add(['gb_pengpenghe', honorKey(h, 'gb_')], 8, { shape: 'pungs', sets: [pung(h)] });
      add(['gb_qidui'], 24, { shape: 'pairs' });
      add(['gb_shisanyao'], 88, { shape: 'thirteen' });
      add(['gb_quanbukao'], 12, { shape: 'knit13' });
      for (const [a, b, c] of PERMS) {
        add(['gb_hualong'], 8, { sets: [chow(a * 9), chow(b * 9 + 3), chow(c * 9 + 6)] });
        add(['gb_zuhelong'], 12, { sets: [knit([a * 9, a * 9 + 3, a * 9 + 6]), knit([b * 9 + 1, b * 9 + 4, b * 9 + 7]), knit([c * 9 + 2, c * 9 + 5, c * 9 + 8])] });
        for (let n = 0; n < 7; n++) add(['gb_sansesanjiegao'], 8, { sets: [pung(a * 9 + n), pung(b * 9 + n + 1), pung(c * 9 + n + 2)] });
      }
      for (let n = 0; n < 7; n++) add(['gb_sansesantongshun'], 8, { sets: [chow(n), chow(9 + n), chow(18 + n)] });
      for (let n = 0; n < 9; n++) add(['gb_santongke'], 16, { sets: [pung(n), pung(9 + n), pung(18 + n)] });
    } else if (rules.id === 'hongkong') {
      for (let s = 0; s < 3; s++) {
        add(['hk_qingyise'], 7, { filter: suitFilter(s, false) });
        add(['hk_hunyise'], 3, { filter: suitFilter(s, true) });
        add(['hk_hunyise', 'hk_duiduihu'], 6, { filter: suitFilter(s, true), shape: 'pungs' });
      }
      add(['hk_duiduihu'], 3, { shape: 'pungs' });
      add(['hk_shisanyao'], 10, { shape: 'thirteen' });
      for (let i = 0; i < valueHonors.length; i++) {
        for (let j = i + 1; j < valueHonors.length; j++) {
          const a = valueHonors[i], b = valueHonors[j];
          add([honorKey(a, 'hk_'), honorKey(b, 'hk_'), 'hk_menqing'], 3, { sets: [pung(a), pung(b)], concealed: true });
        }
        // one value triplet + all triplets
        add(['hk_duiduihu', honorKey(valueHonors[i], 'hk_')], 4, { shape: 'pungs', sets: [pung(valueHonors[i])] });
      }
    }
    targetCache.set(ck, T);
    return T;
  }

  const meldMatches = (m, s) => (s.type === 'chow' ? m.type === 'chi' && Math.min(...m.tiles) === s.tile
    : s.type === 'pung' ? m.type !== 'chi' && m.tiles[0] === s.tile : false);

  const distCache = new Map();
  /** Distance of a hand (counts `c` + melds) to route T, like 向听 (0 = ready for it, -1 = done). */
  function distance(T, c, melds, unseen) {
    if (T.concealed && melds.some((m) => m.type !== 'angang')) return INF;
    if ((T.shape === 'pairs' || T.shape === 'thirteen' || T.shape === 'knit13') && melds.length) return INF;
    if (T.shape === 'pungs' && melds.some((m) => m.type === 'chi')) return INF;
    if (T.filter && melds.some((m) => m.tiles.some((t) => !T.filter[t]))) return INF;
    const cc = c.slice();
    if (T.filter) for (let t = 0; t < 34; t++) if (!T.filter[t]) cc[t] = 0;
    let missing = 0, k = 0;
    const used = new Set();
    const need = new Array(34).fill(0);
    for (const s of T.sets) {
      const mi = melds.findIndex((m, i) => !used.has(i) && meldMatches(m, s));
      if (mi >= 0) { used.add(mi); continue; }
      k++;
      for (const t of s.tiles) {
        if (cc[t] > 0) cc[t]--;
        else { missing++; need[t]++; if (unseen && unseen[t] < need[t]) return INF; }
      }
    }
    const exposed = melds.length + k;
    if (exposed > 4) return INF;
    const key = T.shape + cc.join('') + exposed;
    let s = distCache.get(key);
    if (s === undefined) {
      if (T.shape === 'pungs') s = MJ.shantenPungs(cc, exposed);
      else if (T.shape === 'pairs') s = MJ.shantenSevenPairs(cc);
      else if (T.shape === 'thirteen') s = MJ.shantenThirteen(cc);
      else if (T.shape === 'knit13') s = MJ.shantenQuanbukao(cc);
      else s = MJ.shantenRegular(cc, exposed);
      if (distCache.size > 300000) distCache.clear();
      distCache.set(key, s);
    }
    return missing + s;
  }

  /** Routes sorted by distance for a hand. */
  function routes(game, seat, c = game.counts(seat), melds = game.players[seat].melds) {
    const p = game.players[seat];
    const unseen = game.unseenFor(seat);
    return targetsFor(game.rules, p.seatWind, game.roundWind)
      .map((T) => ({ T, d: distance(T, c, melds, unseen) }))
      .filter((r) => r.d < INF)
      .sort((a, b) => a.d - b.d || b.T.fan - a.T.fan);
  }

  /** Waits of a 13-tile hand with what each is worth (discard win / self-draw), and whether it reaches the minimum. */
  function waitScores(game, seat, c13) {
    const p = game.players[seat];
    const unseen = game.unseenFor(seat);
    return MJ.waits(c13, p.melds.length, game.rules).map((w) => {
      const ron = game.rules.allowDiscardWin ? game.scoreIf(seat, c13, w, false) : null;
      const tsumo = game.scoreIf(seat, c13, w, true);
      return { tile: w, count: unseen[w], ron: ron && ron.fan, tsumo: tsumo && tsumo.fan, ok: !!((ron && ron.ok) || (tsumo && tsumo.ok)) };
    });
  }

  /**
   * Rank every discard of a 14-tile hand for a minimum-番 rule set.
   * Each entry: {tile, shanten, ukeire, tiles (real 进张), route, routeDist, routeUke, waits?, valid}
   * Order: ready with winning tiles that score enough → nearest route → most tiles for it → plain efficiency.
   */
  function rank(game, seat) {
    const p = game.players[seat];
    const c = game.counts(seat);
    const unseen = game.unseenFor(seat);
    const melds = p.melds;
    const opts = MJ.discardOptions(c, melds.length, unseen, game.rules);
    const all = routes(game, seat, c, melds);
    const near = all.length ? all.filter((r) => r.d <= all[0].d + 1).map((r) => r.T) : [];
    for (const o of opts) {
      c[o.tile]--;
      o.route = null; o.routeDist = INF; o.valid = 0;
      for (const T of near) {
        const d = distance(T, c, melds, unseen);
        if (d < o.routeDist || (d === o.routeDist && o.route && T.fan > o.route.fan)) { o.routeDist = d; o.route = T; }
      }
      if (o.shanten === 0) {
        o.waits = waitScores(game, seat, c);
        o.valid = o.waits.filter((w) => w.ok).reduce((a, w) => a + w.count, 0);
      }
      c[o.tile]++;
    }
    // tiles that bring the route closer, for the closest candidates only
    const bestD = Math.min(...opts.map((o) => o.routeDist));
    for (const o of opts) {
      o.routeUke = 0;
      if (o.routeDist !== bestD || !o.route || bestD >= INF) continue;
      c[o.tile]--;
      for (let x = 0; x < 34; x++) {
        if (!unseen[x] || c[x] >= 4) continue;
        c[x]++;
        if (distance(o.route, c, melds, unseen) < o.routeDist) o.routeUke += unseen[x];
        c[x]--;
      }
      c[o.tile]++;
    }
    opts.sort((a, b) => (b.valid > 0) - (a.valid > 0) || b.valid - a.valid || a.routeDist - b.routeDist ||
      b.routeUke - a.routeUke || a.shanten - b.shanten || b.ukeire - a.ukeire ||
      MJ.tileKeepValue(c, a.tile) - MJ.tileKeepValue(c, b.tile));
    return opts;
  }

  /** Nearest route distance for a 13-tile hand (or after the best discard, for a 14-tile one). */
  function bestDistance(game, seat, c, melds, afterDiscard, list) {
    const p = game.players[seat];
    const unseen = game.unseenFor(seat);
    const T = list || targetsFor(game.rules, p.seatWind, game.roundWind);
    let best = INF;
    if (!afterDiscard) { for (const t of T) best = Math.min(best, distance(t, c, melds, unseen)); return best; }
    for (let x = 0; x < 34; x++) {
      if (!c[x]) continue;
      c[x]--;
      for (const t of T) best = Math.min(best, distance(t, c, melds, unseen));
      c[x]++;
    }
    return best;
  }

  /** Evaluate claims for a minimum-番 rule set: does taking the tile bring a route closer? */
  function evaluateClaims(game, seat, tile, opts) {
    const p = game.players[seat];
    const c = game.counts(seat);
    const unseen = game.unseenFor(seat);
    const scored = targetsFor(game.rules, p.seatWind, game.roundWind).map((T) => ({ T, d: distance(T, c, p.melds, unseen) }));
    const before = Math.min(INF, ...scored.map((x) => x.d));
    const near = scored.filter((x) => x.d <= before + 1).map((x) => x.T); // one tile moves a route by at most one step
    const realBefore = MJ.shanten(c, p.melds.length, game.rules);
    const out = [];
    if (opts.hu) out.push({ type: 'hu', before: realBefore, after: -1, good: true, routeBefore: before, routeAfter: -1 });
    const tryMeld = (type, use, tiles, pair) => {
      for (const t of use) c[t]--;
      const melds = p.melds.concat([{ type, tiles }]);
      const after = near.length ? bestDistance(game, seat, c, melds, type !== 'minggang', near) : INF;
      let realAfter = 99;
      if (type === 'minggang') realAfter = MJ.shanten(c, melds.length, game.rules);
      else for (let x = 0; x < 34; x++) if (c[x]) { c[x]--; realAfter = Math.min(realAfter, MJ.shanten(c, melds.length, game.rules)); c[x]++; }
      for (const t of use) c[t]++;
      out.push({ type: type === 'minggang' ? 'gang' : type, pair, before: realBefore, after: realAfter, routeBefore: before, routeAfter: after,
        good: type === 'minggang' ? after <= before : after < before });
    };
    if (opts.gang) tryMeld('minggang', [tile, tile, tile], [tile, tile, tile, tile]);
    if (opts.peng) tryMeld('peng', [tile, tile], [tile, tile, tile]);
    for (const pair of opts.chi) tryMeld('chi', pair, [tile, ...pair].sort((a, b) => a - b), pair);
    return out;
  }

  /** A route's name as term keys + its 番. */
  const routeName = (T) => T && { keys: T.keys, fan: T.fan };

  MJ.Plan = { INF, targetsFor, distance, routes, rank, waitScores, evaluateClaims, bestDistance, routeName };
})(typeof window !== 'undefined' ? window : globalThis);
