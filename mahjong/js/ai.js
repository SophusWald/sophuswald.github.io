/* Computer opponents, defence (danger estimates) and the coach (教练) that advises the human player. */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});
  const needsValue = (rules) => (rules.minFan || 1) > 1;

  function isValueHonor(game, seat, t) {
    if (t >= 31) return true;
    if (t >= 27) return t - 27 === game.players[seat].seatWind || t - 27 === game.roundWind;
    return false;
  }

  /** Best discard by efficiency (向听, then 进张), with tie-breaks that favour keeping value honors and live tiles. */
  function bestDiscards(game, seat) {
    const p = game.players[seat];
    const c = game.counts(seat);
    const unseen = game.unseenFor(seat);
    const opts = MJ.discardOptions(c, p.melds.length, unseen, game.rules);
    const ctx = { seatWind: p.seatWind, roundWind: game.roundWind };
    opts.sort((a, b) =>
      a.shanten - b.shanten || b.ukeire - a.ukeire ||
      keep(a.tile) - keep(b.tile));
    function keep(t) {
      let v = MJ.tileKeepValue(c, t, ctx);
      // an honor with no copies left to draw is dead weight
      if (t >= 27 && c[t] === 1 && unseen[t] === 0) v -= 3;
      return v;
    }
    return opts;
  }

  /** Discards ranked for this rule set: efficiency for basic rules, routes to enough 番 otherwise. */
  function rankDiscards(game, seat, withWaits = false, planOpt = {}) {
    if (needsValue(game.rules)) return MJ.Plan.rank(game, seat, planOpt);
    const ranked = bestDiscards(game, seat);
    if (!withWaits) return ranked;
    const c = game.counts(seat);
    for (const o of ranked) {
      if (o.shanten !== 0) continue;
      c[o.tile]--;
      o.waits = MJ.Plan.waitScores(game, seat, c);
      o.valid = o.waits.reduce((a, w) => a + w.count, 0);
      c[o.tile]++;
    }
    return ranked;
  }

  /** Two ranked options are "as good" as each other (both count as correct). */
  function sameValue(a, b, rules) {
    if (a.shanten !== b.shanten) return false;
    if (needsValue(rules)) return (a.valid > 0) === (b.valid > 0) && a.routeDist === b.routeDist && (a.valid > 0 ? a.valid === b.valid : a.routeUke === b.routeUke);
    return a.ukeire === b.ukeire;
  }

  // ---------------- defence ----------------
  /**
   * What the table shows about each opponent of `seat` (visible information only – no peeking).
   * pReady: the learned opponent model's chance that they are ready (null if no model for these rules).
   * level 0 = nothing special, 1 = getting close, 2 = probably ready (听牌).
   * reasons: visible signs for the explanation (open sets, one-suit melds, late in the hand).
   */
  function threats(game, seat, useModel = true) {
    const model = useModel && MJ.OppModel && MJ.OppModel.available(game.rules);
    const out = [];
    for (let s = 0; s < 4; s++) {
      if (s === seat) continue;
      const q = game.players[s];
      const n = q.melds.length;
      const reasons = [];
      let level = 0;
      if (n >= 3) { level = 2; reasons.push('melds'); } else if (n === 2 && game.wallCount < 50) { level = 1; reasons.push('melds'); }
      let flushSuit = null;
      if (n >= 2) {
        const suits = new Set(q.melds.flatMap((m) => m.tiles).filter((t) => t < 27).map((t) => Math.floor(t / 9)));
        if (suits.size === 1) {
          flushSuit = [...suits][0];
          level = Math.max(level, n >= 3 || game.wallCount < 40 ? 2 : 1);
          reasons.push('flush');
        }
      }
      if (game.wallCount < 16 && level < 2) { level++; reasons.push('late'); }
      const recent = q.discards.slice(-4);
      if (recent.length >= 3 && recent.every((d) => d.drawn)) reasons.push('drawnDiscards');
      let pReady = null;
      if (model) {
        pReady = MJ.OppModel.pReady(game, seat, s);
        level = pReady >= 0.45 ? 2 : pReady >= 0.2 ? 1 : 0;
      }
      out.push({ seat: s, level, reasons, flushSuit, melds: n, pReady });
    }
    return out;
  }

  /** Rules-of-thumb danger of discarding `t` against one opponent (used when there is no trained model). */
  function dangerAgainst(game, seat, t, th, unseen) {
    const q = game.players[th.seat];
    if (q.discards.some((d) => d.tile === t)) return 0.15; // they let it go before (no furiten in Chinese rules, but still unlikely)
    let d;
    if (t >= 27) d = unseen[t] === 0 ? 0 : unseen[t] === 1 ? 0.2 : 0.45;
    else {
      const n = t % 9;
      d = n === 0 || n === 8 ? 0.45 : n === 1 || n === 7 ? 0.6 : 0.8;
      if (unseen[t] === 0) d *= 0.7; // nobody can hold it for a pair wait
    }
    if (th.flushSuit != null) {
      if (t < 27 && Math.floor(t / 9) === th.flushSuit) d = Math.min(1, d * 1.5);
      else if (t < 27) d *= 0.3;
      else d = Math.min(1, d * 1.2);
    }
    return d * 0.15; // on roughly the same scale as a probability
  }

  /**
   * Danger of discarding `t`: with a trained model, the chance (0–1) that it lets somebody win;
   * otherwise a rough rules-of-thumb score on a similar scale.
   */
  function danger(game, seat, t, ths = threats(game, seat), unseen = game.unseenFor(seat)) {
    if (ths.length && ths[0].pReady != null) {
      return MJ.OppModel.risk(game, seat, t, ths.map((th) => th.pReady), unseen).pDealIn;
    }
    let worst = 0;
    for (const th of ths) if (th.level) worst = Math.max(worst, dangerAgainst(game, seat, t, th, unseen) * (th.level === 2 ? 1 : 0.6));
    return worst;
  }

  /** Should `seat` give up on winning and play safe? (far from ready while someone is probably ready) */
  function shouldFold(game, seat, ranked, ths) {
    if (!ths.some((th) => th.level >= 2)) return false;
    const best = ranked[0];
    const far = needsValue(game.rules) ? Math.min(best.routeDist, 99) : best.shanten;
    return far >= 2;
  }

  // ---------------- claims ----------------
  /** Shanten after taking a meld and making the best discard. */
  function shantenAfterClaim(c, exposed, rules) {
    let best = 99;
    for (let t = 0; t < 34; t++) {
      if (!c[t]) continue;
      c[t]--;
      best = Math.min(best, MJ.shanten(c, exposed, rules));
      c[t]++;
    }
    return best;
  }

  /** Evaluate each possible claim. Returns [{type, pair?, before, after, good, value}] */
  function evaluateClaims(game, seat, tile, opts) {
    if (needsValue(game.rules)) return MJ.Plan.evaluateClaims(game, seat, tile, opts);
    return evaluateClaimsPlain(game, seat, tile, opts);
  }
  function evaluateClaimsPlain(game, seat, tile, opts) {
    const p = game.players[seat];
    const c = game.counts(seat);
    const exposed = p.melds.length;
    const before = MJ.shanten(c, exposed, game.rules);
    const out = [];
    if (opts.hu) out.push({ type: 'hu', before, after: -1, good: true });
    if (opts.gang) {
      c[tile] -= 3;
      const after = MJ.shanten(c, exposed + 1, game.rules);
      c[tile] += 3;
      out.push({ type: 'gang', before, after, good: after <= before });
    }
    if (opts.peng) {
      c[tile] -= 2;
      const after = shantenAfterClaim(c, exposed + 1, game.rules);
      c[tile] += 2;
      const value = isValueHonor(game, seat, tile);
      out.push({ type: 'peng', before, after, value, good: after < before || (value && after <= before) });
    }
    for (const pair of opts.chi) {
      c[pair[0]]--; c[pair[1]]--;
      const after = shantenAfterClaim(c, exposed + 1, game.rules);
      c[pair[0]]++; c[pair[1]]++;
      out.push({ type: 'chi', pair, before, after, good: after < before });
    }
    return out;
  }

  function recommendClaim(evals) {
    for (const type of ['hu', 'gang', 'peng', 'chi']) {
      const g = evals.filter((e) => e.type === type && e.good).sort((a, b) => (a.routeAfter ?? a.after) - (b.routeAfter ?? b.after) || a.after - b.after);
      if (g.length) return g[0];
    }
    return { type: 'pass' };
  }

  /** Would declaring this kong be a good idea? (it must not make the hand worse) */
  function kongIsGood(game, seat, type, t, bestShanten, ranked) {
    const p = game.players[seat];
    const c = game.counts(seat);
    if (type === 'angang') { c[t] -= 4; } else { c[t]--; }
    const melds = type === 'angang' ? p.melds.concat([{ type: 'angang', tiles: [t, t, t, t] }])
      : p.melds.map((m) => (m.type === 'peng' && m.tiles[0] === t ? { type: 'jiagang', tiles: [t, t, t, t] } : m));
    const s = MJ.shanten(c, melds.length, game.rules);
    if (s > bestShanten) return false;
    // with a minimum 番, the kong must also keep the hand on (or as near to) its route
    if (needsValue(game.rules) && ranked && ranked[0].routeDist < MJ.Plan.INF) {
      return MJ.Plan.bestDistance(game, seat, c, melds, false) <= ranked[0].routeDist;
    }
    return true;
  }

  /**
   * A computer player. Options (all on by default) let the test bench in lab/ compare variants:
   *   fold   – give up and play safe when far from ready while someone looks ready
   *   value  – under minimum-番 rules, plan routes to enough 番 (off = plain efficiency)
   *   claim  – take discards (chi/peng/gang) when it helps
   *   kong   – declare concealed / added kongs when they don't hurt
   */
  function makeAI(cfg = {}) {
    // ev: rank discards by expected value (chance to win in time × what the hand pays) instead of route distance
    // rankFn: a custom discard ranking (game, seat) → ranked list, e.g. a learned value model (lab/)
    // model: use the learned opponent model for threats / danger (false = the old rules of thumb)
    const o = { fold: true, value: true, claim: true, kong: true, ev: false, rankFn: null, model: true, ...cfg };
    const rank = (game, seat) => (o.rankFn ? o.rankFn(game, seat) : o.value ? rankDiscards(game, seat, false, { ev: o.ev }) : bestDiscards(game, seat));
    return {
      name: cfg.name || 'heuristic',
      async turn(game, seat, opts) {
        if (opts.canHu) return { type: 'hu' };
        const ranked = rank(game, seat);
        const bestS = Math.min(...ranked.map((r) => r.shanten));
        if (o.kong) {
          for (const t of opts.angang) if (kongIsGood(game, seat, 'angang', t, bestS, o.value ? ranked : null)) return { type: 'angang', tile: t };
          for (const t of opts.jiagang) if (kongIsGood(game, seat, 'jiagang', t, bestS, o.value ? ranked : null)) return { type: 'jiagang', tile: t };
        }
        if (o.fold) {
          const ths = threats(game, seat, o.model);
          if (shouldFold(game, seat, ranked, ths)) {
            const unseen = game.unseenFor(seat);
            let best = ranked[0], bestD = 2;
            for (const r of ranked) { const d = danger(game, seat, r.tile, ths, unseen); if (d < bestD - 1e-9) { bestD = d; best = r; } }
            return { type: 'discard', tile: best.tile };
          }
        }
        return { type: 'discard', tile: ranked[0].tile };
      },

      async claim(game, seat, tile, from, opts) {
        if (opts.hu) return { type: 'hu' };
        if (!o.claim) return { type: 'pass' };
        const evals = o.value || !needsValue(game.rules) ? evaluateClaims(game, seat, tile, opts)
          : evaluateClaimsPlain(game, seat, tile, opts);
        const rec = recommendClaim(evals);
        return rec.type === 'pass' ? { type: 'pass' } : { type: rec.type, pair: rec.pair };
      },
    };
  }
  const AI = makeAI();

  // ---------------- Coach ----------------
  const Coach = {
    /** Advice for the human on their own turn. */
    turnAdvice(game, seat, opts) {
      const p = game.players[seat];
      const ranked = rankDiscards(game, seat, true);
      const best = ranked[0];
      const tied = ranked.filter((r) => sameValue(r, best, game.rules)).map((r) => r.tile);
      const ths = threats(game, seat);
      const unseen = game.unseenFor(seat);
      for (const r of ranked) r.danger = danger(game, seat, r.tile, ths, unseen);
      const fold = shouldFold(game, seat, ranked, ths);
      const safest = ranked.slice().sort((a, b) => a.danger - b.danger)[0];
      const kongs = opts.angang.map((t) => ({ type: 'angang', tile: t })).concat(opts.jiagang.map((t) => ({ type: 'jiagang', tile: t })))
        .filter((k) => kongIsGood(game, seat, k.type, k.tile, Math.min(...ranked.map((r) => r.shanten)), ranked));
      return {
        kind: 'turn',
        canHu: opts.canHu,
        huScore: opts.huScore || null,
        angang: opts.angang,
        jiagang: opts.jiagang,
        goodKongs: kongs,
        shanten: best.shanten,
        ranked,
        bestTiles: tied.slice(0, 2),
        tiedTiles: tied,
        threats: ths,
        fold,
        safest,
        routes: needsValue(game.rules) ? MJ.Plan.routes(game, seat).slice(0, 8) : null,
        handShanten: MJ.shanten(game.counts(seat), p.melds.length, game.rules),
      };
    },

    /** Advice when the human may claim a discard. */
    claimAdvice(game, seat, tile, opts) {
      const evals = evaluateClaims(game, seat, tile, opts);
      const rec = recommendClaim(evals);
      return { kind: 'claim', tile, evals, rec, before: evals.length ? evals[0].before : null, concealed: game.players[seat].melds.every((m) => m.type === 'angang') };
    },

    /** Status of a 13-tile (3k+1) hand: shanten, waits with their 番, and table threats. */
    status(game, seat) {
      const p = game.players[seat];
      const c = game.counts(seat);
      const s = MJ.shanten(c, p.melds.length, game.rules);
      const res = { shanten: s, threats: threats(game, seat) };
      if (s === 0) res.waits = MJ.Plan.waitScores(game, seat, c);
      if (needsValue(game.rules)) res.routes = MJ.Plan.routes(game, seat).slice(0, 3);
      return res;
    },

    /** Compare the human's discard to the best choice. */
    review(advice, tile) {
      if (!advice || advice.kind !== 'turn') return null;
      const mine = advice.ranked.find((r) => r.tile === tile);
      const best = advice.ranked[0];
      if (!mine) return null;
      const base = { kind: 'discard', tile, mine, best, bestTiles: advice.bestTiles };
      // playing safe when the coach would fold counts as correct
      if (advice.fold && mine.danger <= advice.safest.danger + 0.01) return { ...base, ok: true, defence: true };
      if (advice.tiedTiles.includes(tile)) return { ...base, ok: true };
      const close = mine.shanten === best.shanten && (best.routeDist != null
        ? mine.routeDist === best.routeDist && (mine.valid > 0) === (best.valid > 0)
        : mine.ukeire >= best.ukeire * 0.85);
      const risky = advice.threats.some((th) => th.level >= 1) && mine.danger >= 0.06 && advice.safest.danger <= mine.danger / 3;
      return { ...base, ok: false, close, risky, safest: advice.safest };
    },
  };

  MJ.AI = AI;
  MJ.makeAI = makeAI;
  MJ.Coach = Coach;
  MJ.Danger = { threats, danger, shouldFold };
  MJ.rankDiscards = rankDiscards;
})(typeof window !== 'undefined' ? window : globalThis);
