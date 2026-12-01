/* Game engine: one hand (一局) of 4-player mahjong, and a Match that tracks scores / dealer / round wind.
 * Seat 0 is always the human. Turn order is 0 → 1 → 2 → 3 (counter-clockwise on a real table):
 *   seat 1 = 下家 (right), seat 2 = 对家 (opposite), seat 3 = 上家 (left).
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});

  function shuffle(a, rng = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function removeTiles(hand, tile, n = 1) {
    for (let k = 0; k < n; k++) {
      const i = hand.indexOf(tile);
      if (i < 0) throw new Error('tile not in hand: ' + tile);
      hand.splice(i, 1);
    }
  }

  class Game {
    constructor({ rules = MJ.RULESETS.basic, dealer = 0, roundWind = 0, rng = Math.random } = {}) {
      this.rules = rules;
      this.dealer = dealer;
      this.roundWind = roundWind;
      this.rng = rng;
      this.players = [0, 1, 2, 3].map((seat) => ({
        seat,
        hand: [],
        melds: [],
        discards: [], // {tile, claimed}
        seatWind: (seat - dealer + 4) % 4, // dealer is East (0)
        lastDrawn: null,
      }));
      this.wall = [];
      this.events = [];
      this.eventId = 0;
      this.turn = dealer;
      this.lastDiscard = null; // {seat, tile}
    }

    start() {
      const wall = [];
      for (let t = 0; t < 34; t++) for (let k = 0; k < 4; k++) wall.push(t);
      this.wall = shuffle(wall, this.rng);
      for (let r = 0; r < 13; r++) for (let k = 0; k < 4; k++) this.players[(this.dealer + k) % 4].hand.push(this.wall.shift());
      this.draw(this.dealer); // dealer's 14th tile
    }

    get wallCount() { return this.wall.length; }

    /** Plain-data snapshot (for saving / syncing a hand in progress). */
    toJSON() {
      return {
        rules: this.rules.id, dealer: this.dealer, roundWind: this.roundWind,
        // copies, not references: a snapshot must not change when the game goes on
        players: this.players.map((p) => ({
          hand: p.hand.slice(), melds: p.melds.map((m) => ({ ...m, tiles: m.tiles.slice() })), discards: p.discards.map((d) => ({ ...d })),
          seatWind: p.seatWind, lastDrawn: p.lastDrawn,
        })),
        wall: this.wall.slice(), turn: this.turn, lastDiscard: this.lastDiscard && { ...this.lastDiscard },
        eventId: this.eventId, events: this.events.slice(-40),
      };
    }

    static fromJSON(o) {
      const g = new Game({ rules: MJ.RULESETS[o.rules] || MJ.RULESETS.basic, dealer: o.dealer, roundWind: o.roundWind });
      o.players.forEach((q, i) => Object.assign(g.players[i], {
        hand: q.hand.slice(), melds: q.melds.map((m) => ({ ...m, tiles: m.tiles.slice() })),
        discards: q.discards.map((d) => ({ ...d })), seatWind: q.seatWind, lastDrawn: q.lastDrawn,
      }));
      g.wall = o.wall.slice();
      g.turn = o.turn;
      g.lastDiscard = o.lastDiscard;
      g.eventId = o.eventId;
      g.events = (o.events || []).map((e) => ({ ...e }));
      let n = g.wall.length;
      for (const p of g.players) n += p.hand.length + p.discards.filter((d) => !d.claimed).length + p.melds.reduce((a, m) => a + m.tiles.length, 0);
      if (n !== 136) throw new Error('corrupt game snapshot');
      return g;
    }

    emit(e) {
      e.id = ++this.eventId;
      this.events.push(e);
      return e;
    }

    draw(seat, fromBack = false) {
      const t = fromBack ? this.wall.pop() : this.wall.shift();
      const p = this.players[seat];
      p.hand.push(t);
      p.lastDrawn = t;
      this.turn = seat;
      this.emit({ type: 'draw', seat, replacement: fromBack });
      return t;
    }

    counts(seat) { return MJ.toCounts(this.players[seat].hand); }

    /** How many of each tile `seat` has not seen (4 minus own hand, all discards, all melds). */
    unseenFor(seat) {
      const u = new Array(34).fill(4);
      for (const t of this.players[seat].hand) u[t]--;
      for (const p of this.players) {
        for (const d of p.discards) if (!d.claimed) u[d.tile]--;
        for (const m of p.melds) for (const t of m.tiles) u[t]--;
      }
      return u.map((x) => Math.max(0, x));
    }

    /** How many copies of `tile` are face-up on the table (rivers and melds). */
    visibleCount(tile) {
      let n = 0;
      for (const q of this.players) {
        for (const d of q.discards) if (!d.claimed && d.tile === tile) n++;
        for (const m of q.melds) for (const t of m.tiles) if (t === tile) n++;
      }
      return n;
    }

    /** Score `seat` winning with `tile` (null if the hand isn't complete). score.ok = reaches the rules' minimum 番. */
    winScore(seat, tile, { selfDraw, gangShang = false, qiangGang = false }) {
      const p = this.players[seat];
      const c = this.counts(seat);
      if (!selfDraw) c[tile]++;
      if (!MJ.isWinningCounts(c, p.melds.length, this.rules)) return null;
      const others = this.visibleCount(tile) - (selfDraw ? 0 : 1); // the winning discard itself doesn't count
      const s = MJ.score({
        concealed: c, melds: p.melds, winTile: tile, selfDraw, seatWind: p.seatWind, roundWind: this.roundWind,
        gangShang, qiangGang, haidi: this.wall.length === 0 && !gangShang, juezhang: others >= 3, rules: this.rules,
      });
      if (!s) return null;
      s.ok = s.fan >= (this.rules.minFan || 1);
      return s;
    }

    /** Score a hypothetical win: 13-tile counts `c13` + tile `w` (for the coach and AI; ignores 绝张 / 海底). */
    scoreIf(seat, c13, w, selfDraw) {
      const p = this.players[seat];
      const c = c13.slice(); c[w]++;
      if (!MJ.isWinningCounts(c, p.melds.length, this.rules)) return null;
      const s = MJ.score({ concealed: c, melds: p.melds, winTile: w, selfDraw, seatWind: p.seatWind, roundWind: this.roundWind, rules: this.rules });
      if (s) s.ok = s.fan >= (this.rules.minFan || 1);
      return s;
    }

    /** Options for the player whose turn it is. `drew` = they just drew (not after 吃/碰). */
    turnOptions(seat, drew, afterKong = false) {
      const p = this.players[seat];
      const c = this.counts(seat);
      const opts = { canHu: false, angang: [], jiagang: [] };
      if (!drew) return opts;
      const sc = this.winScore(seat, p.lastDrawn, { selfDraw: true, gangShang: afterKong });
      opts.huScore = sc;
      opts.canHu = !!(sc && sc.ok);
      if (this.wall.length > 0) {
        for (let t = 0; t < 34; t++) if (c[t] === 4) opts.angang.push(t);
        for (const m of p.melds) if (m.type === 'peng' && c[m.tiles[0]]) opts.jiagang.push(m.tiles[0]);
      }
      return opts;
    }

    /** What `seat` may do with `tile` just discarded by `from`. */
    claimOptions(seat, tile, from) {
      const p = this.players[seat];
      const c = this.counts(seat);
      const opts = { hu: false, peng: false, gang: false, chi: [] };
      if (this.rules.allowDiscardWin) {
        const sc = this.winScore(seat, tile, { selfDraw: false });
        opts.huScore = sc;
        opts.hu = !!(sc && sc.ok);
      }
      opts.peng = c[tile] >= 2;
      opts.gang = c[tile] >= 3 && this.wall.length > 0;
      if (this.rules.allowChi && seat === (from + 1) % 4 && tile < 27) {
        const pos = tile % 9;
        const tryChi = (a, b) => {
          if (c[a] && c[b]) opts.chi.push([a, b]);
        };
        if (pos >= 2) tryChi(tile - 2, tile - 1);
        if (pos >= 1 && pos <= 7) tryChi(tile - 1, tile + 1);
        if (pos <= 6) tryChi(tile + 1, tile + 2);
      }
      opts.any = opts.hu || opts.peng || opts.gang || opts.chi.length > 0;
      return opts;
    }

    discard(seat, tile) {
      const p = this.players[seat];
      // drawn: the tile thrown was the one just drawn (visible at a real table – a hint about the player's hand)
      const drawn = p.lastDrawn === tile;
      removeTiles(p.hand, tile);
      p.discards.push({ tile, claimed: false, drawn });
      p.lastDrawn = null;
      this.lastDiscard = { seat, tile };
      this.emit({ type: 'discard', seat, tile });
    }

    takeLastDiscard() {
      const { seat } = this.lastDiscard;
      const d = this.players[seat].discards;
      d[d.length - 1].claimed = true;
    }

    doPeng(seat, tile, from) {
      const p = this.players[seat];
      removeTiles(p.hand, tile, 2);
      this.takeLastDiscard();
      p.melds.push({ type: 'peng', tiles: [tile, tile, tile], from, claimed: tile });
      p.lastDrawn = null;
      this.turn = seat;
      this.emit({ type: 'peng', seat, tile, from });
    }

    doChi(seat, tile, pair, from) {
      const p = this.players[seat];
      removeTiles(p.hand, pair[0]);
      removeTiles(p.hand, pair[1]);
      this.takeLastDiscard();
      p.melds.push({ type: 'chi', tiles: [tile, ...pair].sort((a, b) => a - b), from, claimed: tile });
      p.lastDrawn = null;
      this.turn = seat;
      this.emit({ type: 'chi', seat, tile, from });
    }

    doMinggang(seat, tile, from) {
      const p = this.players[seat];
      removeTiles(p.hand, tile, 3);
      this.takeLastDiscard();
      p.melds.push({ type: 'minggang', tiles: [tile, tile, tile, tile], from, claimed: tile });
      this.turn = seat;
      this.emit({ type: 'minggang', seat, tile, from });
    }

    doAngang(seat, tile) {
      const p = this.players[seat];
      removeTiles(p.hand, tile, 4);
      p.melds.push({ type: 'angang', tiles: [tile, tile, tile, tile], from: null });
      this.emit({ type: 'angang', seat, tile });
    }

    doJiagang(seat, tile) {
      const p = this.players[seat];
      removeTiles(p.hand, tile);
      const m = p.melds.find((x) => x.type === 'peng' && x.tiles[0] === tile);
      m.type = 'jiagang';
      m.tiles.push(tile);
      this.emit({ type: 'jiagang', seat, tile });
    }

    /** Build the result of a win. */
    finishWin(winner, { tile, from = null, selfDraw, gangShang = false, qiangGang = false }) {
      const p = this.players[winner];
      const score = this.winScore(winner, tile, { selfDraw, gangShang, qiangGang });
      const concealed = this.counts(winner);
      if (!selfDraw) concealed[tile]++;
      const payments = MJ.payments(this.rules, score, winner, from, selfDraw);
      const ev = this.emit({ type: 'hu', seat: winner, tile, from, selfDraw });
      return { type: 'win', winner, from, tile, selfDraw, score, payments, concealedTiles: MJ.fromCounts(concealed), melds: p.melds, eventId: ev.id };
    }

    finishDraw() {
      this.emit({ type: 'liuju' });
      return { type: 'draw', payments: [0, 0, 0, 0] };
    }
  }

  /**
   * Play one hand. `agents[seat]` has async turn(game, seat, opts) and async claim(game, seat, tile, from, opts).
   * hooks: { update(), alive(), turnStart({cur, drew, afterKong}) }.
   * `resume` = a turnStart state to continue a restored game from (game.start() is skipped).
   */
  async function playHand(game, agents, hooks = {}, resume = null) {
    const update = hooks.update || (() => {});
    const alive = hooks.alive || (() => true);
    const check = () => { if (!alive()) throw new MJ.Abort(); };

    let cur, drew, afterKong;
    if (resume) {
      ({ cur, drew, afterKong } = resume);
    } else {
      game.start();
      cur = game.dealer; drew = true; afterKong = false;
    }
    update();

    for (;;) {
      check();
      game.turn = cur;
      if (hooks.turnStart) hooks.turnStart({ cur, drew, afterKong });
      const p = game.players[cur];
      const opts = game.turnOptions(cur, drew, afterKong);
      const act = await agents[cur].turn(game, cur, opts);
      check();

      if (act.type === 'hu' && opts.canHu) {
        return game.finishWin(cur, {
          tile: p.lastDrawn, selfDraw: true, gangShang: afterKong, haidi: game.wallCount === 0 && !afterKong,
        });
      }

      if (act.type === 'angang' && opts.angang.includes(act.tile)) {
        game.doAngang(cur, act.tile);
        update();
        game.draw(cur, true);
        drew = true; afterKong = true;
        update();
        continue;
      }

      if (act.type === 'jiagang' && opts.jiagang.includes(act.tile)) {
        game.doJiagang(cur, act.tile);
        update();
        // 抢杠胡: others may win on the added tile
        if (game.rules.robKong) {
          for (let k = 1; k <= 3; k++) {
            const s = (cur + k) % 4;
            const sc = game.winScore(s, act.tile, { selfDraw: false, qiangGang: true });
            if (sc && sc.ok) {
              const res = await agents[s].claim(game, s, act.tile, cur, { hu: true, huScore: sc, peng: false, gang: false, chi: [], any: true, robKong: true });
              check();
              if (res.type === 'hu') {
                const m = game.players[cur].melds.find((x) => x.type === 'jiagang' && x.tiles[0] === act.tile);
                m.type = 'peng'; m.tiles.pop();
                return game.finishWin(s, { tile: act.tile, from: cur, selfDraw: false, qiangGang: true });
              }
            }
          }
        }
        game.draw(cur, true);
        drew = true; afterKong = true;
        update();
        continue;
      }

      // discard
      let tile = act.tile;
      if (act.type !== 'discard' || !p.hand.includes(tile)) tile = p.hand[p.hand.length - 1];
      game.discard(cur, tile);
      afterKong = false;
      update();

      // collect claims
      const claims = [];
      for (let k = 1; k <= 3; k++) {
        const s = (cur + k) % 4;
        const o = game.claimOptions(s, tile, cur);
        if (!o.any) continue;
        const res = await agents[s].claim(game, s, tile, cur, o);
        check();
        if (!res || res.type === 'pass') continue;
        if (res.type === 'hu' && o.hu) claims.push({ seat: s, k, prio: 3, res });
        else if (res.type === 'gang' && o.gang) claims.push({ seat: s, k, prio: 2, res });
        else if (res.type === 'peng' && o.peng) claims.push({ seat: s, k, prio: 2, res });
        else if (res.type === 'chi' && o.chi.length) claims.push({ seat: s, k, prio: 1, res });
      }
      claims.sort((a, b) => b.prio - a.prio || a.k - b.k);
      const win = claims[0];

      if (win && win.res.type === 'hu') {
        return game.finishWin(win.seat, { tile, from: cur, selfDraw: false });
      }
      if (win && win.res.type === 'gang') {
        game.doMinggang(win.seat, tile, cur);
        update();
        cur = win.seat;
        game.draw(cur, true);
        drew = true; afterKong = true;
        update();
        continue;
      }
      if (win && win.res.type === 'peng') {
        game.doPeng(win.seat, tile, cur);
        cur = win.seat; drew = false;
        update();
        continue;
      }
      if (win && win.res.type === 'chi') {
        const o = game.claimOptions(win.seat, tile, cur);
        const pair = o.chi.find((pr) => win.res.pair && pr[0] === win.res.pair[0] && pr[1] === win.res.pair[1]) || o.chi[0];
        game.doChi(win.seat, tile, pair, cur);
        cur = win.seat; drew = false;
        update();
        continue;
      }

      if (game.wallCount === 0) return game.finishDraw();
      cur = (cur + 1) % 4;
      game.draw(cur);
      drew = true;
      update();
    }
  }

  class Abort extends Error {}

  /** A series of hands with running scores, dealer rotation (连庄) and round wind (圈风). */
  class Match {
    constructor({ rules = MJ.RULESETS.basic, dealer = Math.floor(Math.random() * 4) } = {}) {
      this.rules = rules;
      this.scores = [0, 0, 0, 0];
      this.dealer = dealer;
      this.roundWind = 0;
      this.dealerMoves = 0;
      this.handNo = 0;
      this.history = [];
    }

    toJSON() {
      return { rules: this.rules.id, scores: this.scores, dealer: this.dealer, roundWind: this.roundWind, dealerMoves: this.dealerMoves, handNo: this.handNo };
    }

    static fromJSON(o) {
      const m = new Match({ rules: MJ.RULESETS[o.rules] || MJ.RULESETS.basic, dealer: o.dealer });
      Object.assign(m, { scores: o.scores.slice(), roundWind: o.roundWind, dealerMoves: o.dealerMoves, handNo: o.handNo });
      return m;
    }

    newGame() {
      this.handNo++;
      return new Game({ rules: this.rules, dealer: this.dealer, roundWind: this.roundWind });
    }

    record(result) {
      for (let s = 0; s < 4; s++) this.scores[s] += result.payments[s];
      this.history.push(result);
      const keep = result.type === 'draw' || result.winner === this.dealer;
      result.dealerKept = keep;
      if (!keep) {
        this.dealer = (this.dealer + 1) % 4;
        this.dealerMoves++;
        if (this.dealerMoves % 4 === 0) this.roundWind = (this.roundWind + 1) % 4;
      }
    }
  }

  Object.assign(MJ, { Game, Match, playHand, Abort, shuffle });
})(typeof window !== 'undefined' ? window : globalThis);
