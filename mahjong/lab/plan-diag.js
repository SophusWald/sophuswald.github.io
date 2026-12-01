#!/usr/bin/env node
/* Why do hands fail? Self-play with the current bot; at the end of every hand, classify each non-winner:
 *   far        – 2+ tiles from ready (向听 ≥ 2)
 *   close      – 1 tile from ready
 *   cheapReady – ready, but every winning tile scores below the minimum 番 ("dead" wait)
 *   ready      – ready with at least one winning tile worth enough
 * Also: how long players sat in a dead wait, how many claims they made, and which routes winners used.
 *   node lab/plan-diag.js guobiao 400
 */
const path = require('path');
for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(__dirname, '..', 'js', f + '.js'));
const MJ = globalThis.MJ;
const rules = process.argv[2] || 'hongkong', hands = +(process.argv[3] || 400);

function state(game, seat) {
  const p = game.players[seat];
  const c = MJ.toCounts(p.hand);
  if (MJ.sumCounts(c) % 3 !== 1) return null;
  const s = MJ.shanten(c, p.melds.length, game.rules);
  if (s >= 2) return 'far';
  if (s === 1) return 'close';
  const waits = MJ.Plan.waitScores(game, seat, c);
  return waits.some((w) => w.ok) ? 'ready' : 'cheapReady';
}

(async () => {
  const end = { draw: {}, win: {} };
  const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
  let deadTurns = 0, readyTurns = 0, claims = 0, draws = 0, wins = 0;
  const winRoutes = {}, winFan = [];
  for (let h = 0; h < hands; h++) {
    const g = new MJ.Game({ rules: MJ.RULESETS[rules], dealer: h % 4 });
    const watch = {
      async turn(game, seat, opts) {
        const act = await MJ.AI.turn(game, seat, opts);
        if (act.type === 'discard') {
          // state after this discard
          const p = game.players[seat];
          const c = MJ.toCounts(p.hand); c[act.tile]--;
          if (MJ.shanten(c, p.melds.length, game.rules) === 0) {
            const ok = MJ.Plan.waitScores(game, seat, c).some((w) => w.ok);
            if (ok) readyTurns++; else deadTurns++;
          }
        }
        return act;
      },
      async claim(game, seat, tile, from, opts) {
        const r = await MJ.AI.claim(game, seat, tile, from, opts);
        if (r.type !== 'pass' && r.type !== 'hu') claims++;
        return r;
      },
    };
    const res = await MJ.playHand(g, [watch, watch, watch, watch]);
    if (res.type === 'draw') draws++; else { wins++; winFan.push(res.score.fan); for (const it of res.score.items) bump(winRoutes, it.key.slice(3)); }
    for (let s = 0; s < 4; s++) {
      if (res.type === 'win' && res.winner === s) continue;
      const st = state(g, s);
      if (st) bump(res.type === 'draw' ? end.draw : end.win, st);
    }
  }
  const pct = (o) => { const n = Object.values(o).reduce((a, b) => a + b, 0); return Object.entries(o).map(([k, x]) => `${k} ${(x / n * 100).toFixed(0)}%`).join(', '); };
  console.log(`${rules}: ${hands} hands, ${wins} won, ${draws} drawn (${(draws / hands * 100).toFixed(0)}%), ${(claims / hands).toFixed(1)} claims per hand`);
  console.log(`  non-winners at the end of drawn hands: ${pct(end.draw)}`);
  console.log(`  non-winners at the end of won hands:   ${pct(end.win)}`);
  console.log(`  turns spent ready: ${readyTurns} with a wait worth enough, ${deadTurns} in a dead wait (${(deadTurns / (readyTurns + deadTurns) * 100).toFixed(0)}%)`);
  winFan.sort((a, b) => a - b);
  console.log(`  winning 番: median ${winFan[Math.floor(winFan.length / 2)]}; patterns in wins: ${Object.entries(winRoutes).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(', ')}`);
})();
