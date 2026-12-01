/* Opponent model (教练 defence): how likely is each opponent ready (听牌), and how likely does a tile win
 * for them? Logistic regression on what a human can see at the table – open sets, discards and whether each
 * was the tile just drawn, how many copies are visible, how far the hand has gone. Trained on self-play
 * (lab/oppdata.js + lab/opptrain.js); the weights live in js/oppmodel-weights.js (lab/export-oppmodel.js).
 * Works in the browser and in Node (the lab uses the same features).
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  const bucket = (x, edges) => { let i = 0; while (i < edges.length && x >= edges[i]) i++; return i; };

  // Features are plain names ("melds2_turn3", "ownDiscard", …). The trained model stores a weight per name,
  // so data, trainer and bot never have to agree on numbering.
  const R = (name) => name, T = (name) => name;

  /** Facts about opponent `p` from the point of view of `viewer`. */
  function opponentFacts(game, p) {
    const q = game.players[p];
    const melds = q.melds;
    const meldTiles = melds.flatMap((m) => m.tiles);
    const meldSuits = new Set(meldTiles.filter((t) => t < 27).map((t) => Math.floor(t / 9)));
    const discards = q.discards;
    const nd = discards.length;
    const recent = discards.slice(-6);
    const fromHand = recent.filter((d) => !d.drawn).length;
    const discSuit = [0, 0, 0];
    for (const d of discards) if (d.tile < 27) discSuit[Math.floor(d.tile / 9)]++;
    const flushSuit = melds.length >= 1 && meldSuits.size === 1 ? [...meldSuits][0] : null;
    const valueHonorMeld = melds.some((m) => m.tiles[0] >= 31 || m.tiles[0] - 27 === q.seatWind || m.tiles[0] - 27 === game.roundWind);
    return { q, melds, nMelds: melds.length, nd, fromHand, discSuit, flushSuit, valueHonorMeld, meldTiles };
  }

  /** Features for "is opponent p ready (听牌 with a winning tile that scores enough)?" */
  function readyFeatures(game, viewer, p) {
    const f = opponentFacts(game, p);
    const rid = game.rules.id;
    const out = [R('bias:' + rid)];
    const nb = bucket(f.nd, [3, 6, 9, 12, 15, 18]);
    out.push(R(`melds${f.nMelds}`), R(`turn${nb}`), R(`melds${f.nMelds}_turn${nb}`), R(`${rid}_melds${f.nMelds}`), R(`${rid}_turn${nb}`));
    out.push(R(`fromHand${Math.min(f.fromHand, 4)}`), R(`fromHand${Math.min(f.fromHand, 4)}_turn${nb}`));
    if (f.flushSuit !== null) out.push(R(`flushMelds${f.nMelds}`));
    if (f.valueHonorMeld) out.push(R('valueHonorMeld'));
    out.push(R(`wall${bucket(game.wallCount, [10, 20, 35, 50])}`));
    // a suit that has almost vanished from the discards can mean a one-suit hand
    const minSuit = Math.min(...f.discSuit), total = f.discSuit.reduce((a, b) => a + b, 0);
    if (total >= 6 && minSuit === 0) out.push(R('suitAbsentFromDiscards'));
    const lastDrawn = f.q.discards.length && f.q.discards[f.q.discards.length - 1].drawn;
    out.push(R(lastDrawn ? 'lastWasDrawn' : 'lastFromHand'));
    return out;
  }

  /** Features for "is tile t a winning tile for opponent p, given p is ready?" */
  function tileFeatures(game, viewer, p, t, unseen) {
    const f = opponentFacts(game, p);
    const rid = game.rules.id;
    const out = [T('bias:' + rid)];
    const kind = t >= 31 ? 'dragon' : t >= 27 ? (t - 27 === f.q.seatWind || t - 27 === game.roundWind ? 'valuewind' : 'wind') : `n${(t % 9) + 1}`;
    out.push(T('kind:' + kind));
    const left = unseen[t]; // copies the viewer can't see (could be in p's hand or the wall)
    out.push(T(`left${left}`), T(`left${left}_${t >= 27 ? 'honor' : 'num'}`));
    const discarded = f.q.discards.some((d) => d.tile === t);
    if (discarded) out.push(T('ownDiscard'));
    if (t < 27) {
      const n = t % 9, s = Math.floor(t / 9);
      const has = (x) => x >= s * 9 && x < s * 9 + 9 && f.q.discards.some((d) => d.tile === x);
      const sujiLo = n >= 3 && has(t - 3), sujiHi = n <= 5 && has(t + 3);
      if (sujiLo || sujiHi) out.push(T(sujiLo && sujiHi ? 'suji2' : 'suji1'));
      if (has(t - 1) || has(t + 1)) out.push(T('neighbourDiscarded'));
      if (f.flushSuit !== null) out.push(T(s === f.flushSuit ? 'inFlushSuit' : 'outsideFlushSuit'));
      if (f.meldTiles.some((x) => x < 27 && Math.floor(x / 9) === s && Math.abs(x - t) <= 2)) out.push(T('nearMeld'));
      const suitDisc = f.discSuit[s];
      out.push(T(`suitDiscarded${bucket(suitDisc, [1, 3, 5])}`));
    } else if (f.flushSuit !== null) out.push(T('honorVsFlush'));
    out.push(T(`melds${f.nMelds}`));
    return out;
  }

  const sig = (z) => 1 / (1 + Math.exp(-z));
  const lin = (w, feats) => { let z = 0; for (const k of feats) z += w[k] || 0; return z; };
  const weightsFor = (rules) => (MJ.OPP_WEIGHTS || {})[rules.id] || null;

  /** Chance that opponent p is ready with a winning tile worth enough, as seen by `viewer`. */
  function pReady(game, viewer, p) {
    const w = weightsFor(game.rules);
    return w ? sig(lin(w.ready, readyFeatures(game, viewer, p))) : null;
  }
  /** Chance that discarding tile t lets somebody win, and the expected loss in points. */
  function risk(game, viewer, t, ready = null, unseen = game.unseenFor(viewer)) {
    const w = weightsFor(game.rules);
    if (!w) return null;
    let safe = 1;
    const per = [];
    for (let k = 1; k <= 3; k++) {
      const p = (viewer + k) % 4;
      const r = ready ? ready[k - 1] : pReady(game, viewer, p);
      const lp = r * sig(lin(w.tile, tileFeatures(game, viewer, p, t, unseen)));
      per.push(lp);
      safe *= 1 - lp;
    }
    return { pDealIn: 1 - safe, loss: (1 - safe) * w.meanCost, per };
  }

  MJ.OppModel = { readyFeatures, tileFeatures, opponentFacts, pReady, risk, available: (rules) => !!weightsFor(rules) };
})(typeof window !== 'undefined' ? window : globalThis);
