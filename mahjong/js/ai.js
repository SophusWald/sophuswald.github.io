/* Computer opponents and the coach (教练) that advises the human player. */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  function isValueHonor(game, seat, t) {
    if (t >= 31) return true;
    if (t >= 27) return t - 27 === game.players[seat].seatWind || t - 27 === game.roundWind;
    return false;
  }

  /** Best discard for a 3k+2 hand, with tie-breaks that favour keeping value honors and live tiles. */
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

  const AI = {
    async turn(game, seat, opts) {
      if (opts.canHu) return { type: 'hu' };
      const p = game.players[seat];
      const ranked = bestDiscards(game, seat);
      const bestS = ranked[0].shanten;
      const c = game.counts(seat);
      for (const t of opts.angang) {
        c[t] -= 4;
        const s = MJ.shanten(c, p.melds.length + 1, game.rules);
        c[t] += 4;
        if (s <= bestS) return { type: 'angang', tile: t };
      }
      for (const t of opts.jiagang) {
        c[t]--;
        const s = MJ.shanten(c, p.melds.length, game.rules);
        c[t]++;
        if (s <= bestS) return { type: 'jiagang', tile: t };
      }
      return { type: 'discard', tile: ranked[0].tile };
    },

    async claim(game, seat, tile, from, opts) {
      const evals = evaluateClaims(game, seat, tile, opts);
      const order = ['hu', 'gang', 'peng', 'chi'];
      for (const type of order) {
        const good = evals.filter((e) => e.type === type && e.good).sort((a, b) => a.after - b.after);
        if (good.length) return { type, pair: good[0].pair };
      }
      return { type: 'pass' };
    },
  };

  // ---------------- Coach ----------------
  const Coach = {
    /** Advice for the human on their own turn. */
    turnAdvice(game, seat, opts) {
      const p = game.players[seat];
      const ranked = bestDiscards(game, seat);
      const best = ranked[0];
      // every discard that ties for best is "correct"; show only the top two after tie-breaks
      const tied = ranked.filter((r) => r.shanten === best.shanten && r.ukeire === best.ukeire).map((r) => r.tile);
      const top = tied.slice(0, 2);
      const c = game.counts(seat);
      // shanten of the hand "before discarding" is the best achievable after a discard
      return {
        kind: 'turn',
        canHu: opts.canHu,
        angang: opts.angang,
        jiagang: opts.jiagang,
        shanten: best.shanten,
        ranked,
        bestTiles: top,
        tiedTiles: tied,
        handShanten: MJ.shanten(c, p.melds.length, game.rules),
      };
    },

    /** Advice when the human may claim a discard. */
    claimAdvice(game, seat, tile, opts) {
      const evals = evaluateClaims(game, seat, tile, opts);
      let rec = { type: 'pass' };
      for (const type of ['hu', 'gang', 'peng', 'chi']) {
        const g = evals.filter((e) => e.type === type && e.good).sort((a, b) => a.after - b.after);
        if (g.length) { rec = g[0]; break; }
      }
      return { kind: 'claim', tile, evals, rec, before: evals.length ? evals[0].before : null };
    },

    /** Status of a 13-tile (3k+1) hand: shanten and waits. */
    status(game, seat) {
      const p = game.players[seat];
      const c = game.counts(seat);
      const s = MJ.shanten(c, p.melds.length, game.rules);
      const unseen = game.unseenFor(seat);
      const res = { shanten: s };
      if (s === 0) res.waits = MJ.waits(c, p.melds.length, game.rules).map((t) => ({ tile: t, count: unseen[t] }));
      return res;
    },

    /** Compare the human's discard to the best choice. */
    review(advice, tile) {
      if (!advice || advice.kind !== 'turn') return null;
      const mine = advice.ranked.find((r) => r.tile === tile);
      const best = advice.ranked[0];
      if (!mine) return null;
      if (advice.tiedTiles.includes(tile)) return { ok: true, tile, mine, best };
      // close enough: same shanten and ≥ 85% of the best ukeire
      const close = mine.shanten === best.shanten && mine.ukeire >= best.ukeire * 0.85;
      return { ok: false, close, tile, mine, best, bestTiles: advice.bestTiles };
    },
  };

  MJ.AI = AI;
  MJ.Coach = Coach;
})(typeof window !== 'undefined' ? window : globalThis);
