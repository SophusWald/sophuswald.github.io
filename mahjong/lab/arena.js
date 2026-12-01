#!/usr/bin/env node
/* Test bench: duplicate matches between two bots.
 *
 *   node lab/arena.js --rules guobiao --a current --b nofold --deals 400
 *
 * For every deal (a seeded wall) the challenger A plays four times, once in each seat, against three copies
 * of B – on exactly the same tiles. Luck of the deal is shared, so differences come from decisions.
 * Reported per hand for A: points (+ 95% interval), win rate, deal-in rate, average 番 of wins, decision time.
 * Every run is appended to lab/results.jsonl, so experiments can be compared over time.
 */
const path = require('path');
const fs = require('fs');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');

const ROOT = path.join(__dirname, '..');
function loadEngine() {
  for (const f of ['tiles', 'rules', 'score-hk', 'score-gb', 'game', 'plan', 'oppmodel-weights', 'oppmodel', 'ai']) require(path.join(ROOT, 'js', f + '.js'));
  return globalThis.MJ;
}

/** Small seeded RNG (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wrap an agent to time its decisions. */
function timed(agent, clock) {
  return {
    async turn(...a) { const t = process.hrtime.bigint(); const r = await agent.turn(...a); clock.ns += Number(process.hrtime.bigint() - t); clock.n++; return r; },
    async claim(...a) { const t = process.hrtime.bigint(); const r = await agent.claim(...a); clock.ns += Number(process.hrtime.bigint() - t); clock.n++; return r; },
  };
}

/** Play one deal four times (A in each seat). Returns A's per-deal statistics. */
async function playDeal(MJ, BOTS, { rules, a, b, seed, deal }) {
  const st = { deal, points: 0, hands: 0, wins: 0, zimo: 0, dealIns: 0, draws: 0, fan: 0, ms: 0, decisions: 0, fieldWins: 0 };
  for (let seatA = 0; seatA < 4; seatA++) {
    const clock = { ns: 0, n: 0 };
    const agents = [0, 1, 2, 3].map((s) => (s === seatA ? timed(BOTS[a](), clock) : BOTS[b]()));
    const game = new MJ.Game({ rules: MJ.RULESETS[rules], dealer: 0, roundWind: 0, rng: rng(seed * 1000003 + deal) });
    const res = await MJ.playHand(game, agents);
    st.hands++;
    st.points += res.payments[seatA];
    st.ms += clock.ns / 1e6; st.decisions += clock.n;
    if (res.type === 'draw') { st.draws++; continue; }
    if (res.winner === seatA) { st.wins++; st.fan += res.score.fan; if (res.selfDraw) st.zimo++; }
    else st.fieldWins++;
    if (!res.selfDraw && res.from === seatA) st.dealIns++;
  }
  return st;
}

if (!isMainThread) {
  const MJ = loadEngine();
  const { BOTS } = require('./bots.js');
  (async () => {
    for (const deal of workerData.deals) parentPort.postMessage(await playDeal(MJ, BOTS, { ...workerData, deal }));
    parentPort.postMessage({ done: true });
  })().catch((e) => { parentPort.postMessage({ error: e.stack }); });
  return;
}

// ---------------- main ----------------
function args() {
  const o = { rules: 'guobiao', a: 'current', b: 'current', deals: 200, seed: 1, workers: Math.max(1, os.cpus().length - 2), note: '' };
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) o[v[i].slice(2)] = v[i + 1] !== undefined && !v[i + 1].startsWith('--') ? v[++i] : true;
  o.deals = +o.deals; o.seed = +o.seed; o.workers = +o.workers;
  return o;
}

function summarize(o, rows, secs) {
  const n = rows.length, H = rows.reduce((x, r) => x + r.hands, 0);
  const sum = (k) => rows.reduce((x, r) => x + r[k], 0);
  const perDeal = rows.map((r) => r.points / r.hands);
  const mean = perDeal.reduce((x, y) => x + y, 0) / n;
  const sd = Math.sqrt(perDeal.reduce((x, y) => x + (y - mean) ** 2, 0) / Math.max(1, n - 1));
  const ci = 1.96 * sd / Math.sqrt(n);
  return {
    when: new Date().toISOString(), rules: o.rules, a: o.a, b: o.b, deals: n, hands: H, seed: o.seed, note: o.note || undefined,
    pointsPerHand: +mean.toFixed(3), ci95: +ci.toFixed(3),
    winRate: +(sum('wins') / H).toFixed(4), zimoRate: +(sum('zimo') / H).toFixed(4), dealInRate: +(sum('dealIns') / H).toFixed(4),
    drawRate: +(sum('draws') / H).toFixed(4), avgWinFan: +(sum('fan') / Math.max(1, sum('wins'))).toFixed(2),
    msPerDecision: +(sum('ms') / Math.max(1, sum('decisions'))).toFixed(2), seconds: +secs.toFixed(1),
  };
}

(async () => {
  const o = args();
  const { BOTS } = (loadEngine(), require('./bots.js'));
  for (const k of [o.a, o.b]) if (!BOTS[k]) { console.error(`Unknown bot "${k}". Known: ${Object.keys(BOTS).join(', ')}`); process.exit(1); }
  const W = Math.min(o.workers, o.deals);
  const t0 = Date.now();
  const rows = [];
  await Promise.all(Array.from({ length: W }, (_, w) => new Promise((resolve, reject) => {
    const deals = []; for (let d = w; d < o.deals; d += W) deals.push(d);
    const worker = new Worker(__filename, { workerData: { rules: o.rules, a: o.a, b: o.b, seed: o.seed, deals } });
    worker.on('message', (m) => {
      if (m.error) reject(new Error(m.error));
      else if (m.done) resolve();
      else { rows.push(m); if (rows.length % 50 === 0) process.stderr.write(`  ${rows.length}/${o.deals} deals\r`); }
    });
    worker.on('error', reject);
  })));
  const r = summarize(o, rows, (Date.now() - t0) / 1000);
  fs.appendFileSync(path.join(__dirname, 'results.jsonl'), JSON.stringify(r) + '\n');
  const sig = Math.abs(r.pointsPerHand) > r.ci95 ? (r.pointsPerHand > 0 ? 'A is better' : 'A is worse') : 'no clear difference';
  console.log(`${r.rules}: ${r.a} vs 3× ${r.b} – ${r.deals} deals × 4 seats = ${r.hands} hands in ${r.seconds}s`);
  console.log(`  points/hand  ${r.pointsPerHand >= 0 ? '+' : ''}${r.pointsPerHand} ± ${r.ci95}   (${sig})`);
  console.log(`  win ${(r.winRate * 100).toFixed(1)}%  (self-draw ${(r.zimoRate * 100).toFixed(1)}%)  deal-in ${(r.dealInRate * 100).toFixed(1)}%  draws ${(r.drawRate * 100).toFixed(1)}%  avg 番 ${r.avgWinFan}  ${r.msPerDecision} ms/decision`);
})().catch((e) => { console.error(e); process.exit(1); });
