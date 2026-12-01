/* Scoring-system lessons: 港式 (Hong Kong) and 国标 (Chinese Official), each in three levels –
 * 入门 beginner, 进阶 intermediate, 高级 advanced. Also their practice-question generators and strategy quizzes.
 *
 * Extra lesson markup (expanded by ui.js):
 *   step.examples = [{ rules, hand, melds, win, zimo, seat, round, note, expect }]
 *     – a hand scored live by the engine, so the numbers always match the game.
 *     hand / meld / win tiles use the short notation "123m456p789s11z" (m 万, p 筒, s 条, z 东南西北中发白 = 1–7).
 *     `expect` is only checked by the tests ({keys, fan, ok}).
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});
  const R = () => Math.random();
  const pick = (a) => a[Math.floor(R() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /** "123m456p11z" → tile ids */
  function parseTiles(str) {
    const out = []; let nums = [];
    for (const ch of str) {
      if (/[0-9]/.test(ch)) nums.push(+ch);
      else if ('mpsz'.includes(ch)) { const base = { m: 0, p: 9, s: 18, z: 27 }[ch]; for (const n of nums) out.push(base + n - 1); nums = []; }
    }
    return out;
  }

  /** Score a lesson example. Returns {concealed (tiles), melds, win, score, rules, ctx}. */
  function scoreExample(ex) {
    const rules = MJ.RULESETS[ex.rules];
    const concealed = parseTiles(ex.hand);
    const melds = (ex.melds || []).map(([type, t]) => ({ type, tiles: parseTiles(t) }));
    const win = parseTiles(ex.win)[0];
    const ctx = { concealed: MJ.toCounts(concealed), melds, winTile: win, selfDraw: !!ex.zimo, seatWind: ex.seat || 0, roundWind: ex.round || 0, rules };
    const score = MJ.score(ctx);
    if (score) score.ok = score.fan >= rules.minFan;
    return { concealed, melds, win, score, rules, ctx };
  }

  // ---------------- practice hands built along a route ----------------
  const pung = (t) => ({ type: 'pung', tile: t, tiles: [t, t, t] });
  const EXTRA = {
    // a few showy hands for the advanced levels, on top of the AI's routes
    hongkong: [
      { keys: ['hk_dasanyuan'], sets: [pung(31), pung(32), pung(33)] },
      { keys: ['hk_xiaosanyuan'], sets: [pung(31), pung(32)], pair: 33 },
      { keys: ['hk_xiaosixi'], sets: [pung(27), pung(28), pung(29)], pair: 30 },
    ],
    guobiao: [
      { keys: ['gb_dasanyuan'], sets: [pung(31), pung(32), pung(33)] },
      { keys: ['gb_xiaosanyuan'], sets: [pung(31), pung(32)], pair: 33 },
      { keys: ['gb_shuangjianke'], sets: [pung(31), pung(33)] },
      { keys: ['gb_sanfengke'], sets: [pung(27), pung(28), pung(30)] },
    ],
  };
  const LEVEL_KEYS = {
    hongkong: {
      1: ['hk_hunyise', 'hk_duiduihu', 'hk_jianke', 'hk_menfeng', 'hk_quanfeng'],
      2: ['hk_hunyise', 'hk_duiduihu', 'hk_qingyise', 'hk_jianke', 'hk_menfeng', 'hk_quanfeng'],
    },
    guobiao: {
      1: ['gb_hualong', 'gb_sansesantongshun', 'gb_qinglong', 'gb_qidui', 'gb_jianke', 'gb_pengpenghe'],
      2: ['gb_hualong', 'gb_sansesantongshun', 'gb_qinglong', 'gb_qidui', 'gb_jianke', 'gb_pengpenghe', 'gb_hunyise',
        'gb_qingyise', 'gb_yisesanbugao', 'gb_santongke', 'gb_sansesanjiegao', 'gb_menfengke', 'gb_quanfengke', 'gb_menqianqing'],
    },
  };
  /** Routes to build practice hands from, by level (3 = everything, incl. special hands and showy extras). */
  function routesFor(rulesId, level, seat, round) {
    const all = MJ.Plan.targetsFor(MJ.RULESETS[rulesId], seat, round).concat(level >= 3 ? EXTRA[rulesId] || [] : []);
    if (level >= 3) return all;
    const ok = LEVEL_KEYS[rulesId][level];
    return all.filter((T) => T.keys.some((k) => ok.includes(k)) && !['thirteen', 'knit13'].includes(T.shape) && !T.sets.some((s) => s.type === 'knit'));
  }

  /** Build a complete 14-tile hand along route T (or a random one when T is null). */
  function buildHand(T) {
    for (let attempt = 0; attempt < 300; attempt++) {
      const c = new Array(34).fill(0);
      let ok = true;
      const put = (t, n = 1) => { c[t] += n; if (c[t] > 4) ok = false; };
      const sets = [];
      const shape = T ? T.shape || 'regular' : 'regular';
      if (shape === 'pairs') {
        const pool = T && T.filter ? [...Array(34).keys()].filter((t) => T.filter[t]) : [...Array(34).keys()];
        for (const t of shuffle(pool).slice(0, 7)) put(t, 2);
        return { counts: c, sets: [] };
      }
      if (shape === 'thirteen') {
        for (const t of MJ.YAOJIU) put(t);
        put(pick(MJ.YAOJIU));
        return { counts: c, sets: [] };
      }
      if (shape === 'knit13') {
        const pool = pick(MJ.KNITS).concat([27, 28, 29, 30, 31, 32, 33]);
        for (const t of shuffle(pool).slice(0, 14)) put(t);
        return { counts: c, sets: [] };
      }
      let n = 0;
      for (const s of (T && T.sets) || []) {
        for (const t of s.tiles) put(t);
        if (s.type !== 'knit') sets.push({ type: s.type, tile: s.tile });
        n++;
      }
      const allowed = (t) => !T || !T.filter || T.filter[t];
      const tiles = [...Array(34).keys()].filter(allowed);
      const suits = [0, 1, 2].filter((s) => allowed(s * 9));
      while (n < 4) {
        if (shape === 'pungs' || !suits.length || R() < 0.3) {
          const t = pick(tiles); put(t, 3); sets.push({ type: 'pung', tile: t });
        } else {
          const t = pick(suits) * 9 + Math.floor(R() * 7); put(t); put(t + 1); put(t + 2); sets.push({ type: 'chow', tile: t });
        }
        n++;
      }
      put(T && T.pair != null ? T.pair : pick(tiles), 2);
      if (ok) return { counts: c, sets };
    }
    return null;
  }

  /** A random winning situation for a rule set: hand, open melds, winning tile, winds, how it was won. */
  function situation(rulesId, level, wantOk) {
    const rules = MJ.RULESETS[rulesId];
    for (let attempt = 0; attempt < 400; attempt++) {
      const seat = Math.floor(R() * 4), round = R() < 0.7 ? 0 : 1;
      const routes = routesFor(rulesId, level, seat, round);
      const T = R() < (wantOk === false ? 0.25 : 0.85) ? pick(routes) : null;
      const h = buildHand(T);
      if (!h) continue;
      const concealed = h.counts.slice();
      const melds = [];
      const canOpen = !(T && T.concealed) && (!T || !['pairs', 'thirteen', 'knit13'].includes(T.shape));
      if (canOpen) {
        const nOpen = pick(level === 1 ? [0, 1, 1, 2] : [0, 0, 1, 1, 2, 3]);
        for (const s of shuffle(h.sets.slice()).slice(0, nOpen)) {
          const tiles = s.type === 'pung' ? [s.tile, s.tile, s.tile] : [s.tile, s.tile + 1, s.tile + 2];
          if (tiles.some((t) => concealed[t] <= 0)) continue;
          for (const t of tiles) concealed[t]--;
          const kong = s.type === 'pung' && level >= 2 && R() < 0.15 && concealed[s.tile] === 0;
          melds.push(s.type === 'pung' ? (kong ? { type: 'minggang', tiles: [...tiles, s.tile] } : { type: 'peng', tiles }) : { type: 'chi', tiles });
        }
      }
      // a kong adds a fourth tile: no tile may then appear more than four times
      if (!MJ.toCounts(MJ.fromCounts(concealed).concat(...melds.map((m) => m.tiles))).every((x) => x <= 4)) continue;
      const inHand = MJ.fromCounts(concealed);
      const win = pick(inHand);
      const selfDraw = R() < 0.35;
      const ctx = { concealed, melds, winTile: win, selfDraw, seatWind: seat, roundWind: round, rules };
      const score = MJ.score(ctx);
      if (!score) continue;
      score.ok = score.fan >= rules.minFan;
      if (wantOk != null && score.ok !== wantOk) continue;
      return { rules: rulesId, concealed: inHand, melds, win, selfDraw, seatWind: seat, roundWind: round, score };
    }
    return null;
  }

  function fanChoices(fan, rulesId) {
    const set = new Set([fan]);
    const deltas = shuffle(rulesId === 'guobiao' ? [-2, -1, 1, 2, 4, 6, -6, 8] : [-2, -1, 1, 2, 3]);
    const cap = rulesId === 'hongkong' ? 10 : 999;
    for (const d of deltas) { if (set.size >= 4) break; const v = fan + d; if (v >= 0 && v <= cap) set.add(v); }
    return [...set].sort((a, b) => a - b);
  }

  // Practice generators. opt = level (1–3). Beginners don't need 88-番 monsters.
  const FAN_CAP = { 1: 32, 2: 64, 3: 999 };
  function enoughQ(rulesId) {
    return (level = 1) => {
      let s = null;
      while (!s || s.score.fan > FAN_CAP[level]) s = situation(rulesId, level, R() < 0.5);
      return { type: 'enough', ...s, answer: s.score.ok };
    };
  }
  function scoreQ(rulesId) {
    return (level = 2) => {
      let s = null;
      while (!s || s.score.fan > FAN_CAP[level]) s = situation(rulesId, level, level === 1 ? true : null);
      return { type: 'rscore', ...s, choices: fanChoices(s.score.fan, rulesId), answer: s.score.fan };
    };
  }
  Object.assign(MJ.Questions, {
    hkEnough: enoughQ('hongkong'), hkScore: scoreQ('hongkong'),
    gbEnough: enoughQ('guobiao'), gbScore: scoreQ('guobiao'),
  });

  // ---------------- strategy quizzes ----------------
  Object.assign(MJ.MCQ, {
    hk1: [
      { q: 'Your complete hand has runs and triplets, two [[chi]] melds and no honors. You win on a discard. Can you [[hu]] in [[gangshi]]?', choices: ['Yes', 'No – it is a [[hk_jihu]] worth 0 [[fan]]', 'Only if the dealer agrees', 'Yes, it is worth 3 [[fan]]'], answer: 1, explain: 'You need 3 [[fan]] ([[qihu]]). Even with [[zimo]] this hand would only reach 1.' },
      { q: 'Your 13 tiles: eight [[tiao]], a pair of 中, a pair of 東, three loose [[wan]]. Which plan fits best?', choices: ['[[hk_hunyise]] in 条', '[[hk_pinghu]]', '[[hk_qingyise]] in 万', 'Finish as fast as possible, any shape'], answer: 0, explain: '[[hk_hunyise]] (one suit + honors) is 3 [[fan]] by itself, and the honor pairs fit it – they may even become [[hk_jianke]] / wind triplets for more.' },
      { q: 'Why think twice before you [[chi]] in [[gangshi]]?', choices: ['Claiming costs [[hk_menqing]] (1 [[fan]]) – you may need it to reach 3', 'You are not allowed to', 'It ends your turn', 'It costs points'], answer: 0, explain: 'A concealed hand is worth 1 [[fan]]. Claim when the claim builds your 3 [[fan]], e.g. a tile of your [[hk_hunyise]] suit or a dragon [[peng]].' },
    ],
    hk2: [
      { q: 'With the doubling table, how much more is a 6 [[fan]] hand worth than a 3 [[fan]] hand?', choices: ['Twice as much', 'Four times as much (32 vs 8)', 'The same', '3 points more'], answer: 1, explain: 'Each extra [[fan]] roughly doubles the points. That is why bigger hands are worth chasing in [[gangshi]].' },
      { q: 'You win a 3 [[fan]] hand on your [[shangjia]]\'s discard. Who pays?', choices: ['[[shangjia]] 8, the other two 4 each', 'Only [[shangjia]], 8', 'Everyone 8', 'Everyone 4'], answer: 0, explain: '[[banchong]]: the discarder pays in full, the others pay half. On [[zimo]] everyone pays in full.' },
      { q: 'Your [[xiajia]] has claimed a [[peng]] of 白 and two runs of [[tong]], and never discards 筒. What do you avoid discarding?', choices: ['筒 tiles and honors', '万 tiles', '条 tiles', 'Nothing in particular'], answer: 0, explain: 'That looks like [[hk_hunyise]] or [[hk_qingyise]] in 筒. Dealing into it is expensive: as the discarder you pay double.' },
    ],
    hk3: [
      { q: '[[hk_hunyise]] 3 + [[hk_duiduihu]] 3 + two [[hk_jianke]] 2 + [[hk_menfeng]] 1 + [[zimo]] 1. What is it worth here?', choices: ['10 [[fan]] – the limit', '11 [[fan]]', '9 [[fan]]', '13 [[fan]]'], answer: 0, explain: 'The patterns add up to 10, which is this app\'s limit ([[baopeng]]). Anything above it is capped.' },
      { q: 'Which of these is a limit hand in this app\'s table?', choices: ['[[hk_sianke]] – four concealed triplets', '[[hk_qingyise]]', '[[hk_dasanyuan]]', '[[hk_xiaosanyuan]]'], answer: 0, explain: '[[hk_sianke]] is a limit hand. [[hk_dasanyuan]] is 8, [[hk_qingyise]] 7, [[hk_xiaosanyuan]] 5.' },
      { q: 'You are two tiles from a 3 [[fan]] hand. Your [[duijia]] has three open sets, all [[wan]], and few tiles are left. You drew a 7万 you don\'t need.', choices: ['Discard it – speed matters', 'Keep it and discard a [[anquanpai]] instead', 'Declare [[hu]]', 'Claim the next tile [[duijia]] discards'], answer: 1, explain: 'You are unlikely to win in time, and dealing into a big hand costs a lot. Folding is a winning move too.' },
    ],
    gb1: [
      { q: 'What is the minimum to win in [[guobiao]]?', choices: ['1 [[fan]]', '3 [[fan]]', '8 [[fan]]', '13 [[fan]]'], answer: 2, explain: '8番[[qihu]]: with fewer than 8 [[fan]] you may not declare a win.' },
      { q: 'Which of these is enough to win <i>by itself</i>?', choices: ['[[gb_hualong]]: 123, 456, 789 in three different suits', '[[gb_hunyise]]', '[[gb_pengpenghe]]', '[[gb_menqianqing]] + [[zimo]]'], answer: 0, explain: '[[gb_hualong]] is 8. [[gb_hunyise]] and [[gb_pengpenghe]] are 6 – they need 2 more. Concealed + self-drawn is [[gb_buqiuren]], 4.' },
      { q: 'Your [[gb_hunyise]] (6) is ready and the winning tile completes a triplet of 中. Enough?', choices: ['Yes: 6 + [[gb_jianke]] 2 = 8', 'No: still 6', 'Only on [[zimo]]', 'Only if concealed'], answer: 0, explain: 'Small patterns top up a route. A dragon triplet is the classic way to make [[gb_hunyise]] or [[gb_pengpenghe]] reach 8.' },
    ],
    gb2: [
      { q: 'You win 12 [[fan]] on a discard. What does the discarder pay?', choices: ['12', '20 (8 + 12)', '24', '8'], answer: 1, explain: 'Everyone pays the [[difen]] of 8; the discarder also pays the 12. On [[zimo]], everyone pays 8 + 12.' },
      { q: 'Your hand has no pattern at all, but you won by [[zimo]]. Can you win?', choices: ['Yes – [[gb_wufanhe]], 8', 'No – [[zimo]] counts as a pattern (1), so [[gb_wufanhe]] no longer applies', 'Yes, 9', 'Only if concealed'], answer: 1, explain: '[[gb_wufanhe]] needs zero patterns. With [[zimo]] you have 1 [[fan]] – far from 8. (Concealed it would be [[gb_buqiuren]], 4 – still too little.)' },
      { q: 'Why does speed usually beat size in [[guobiao]]?', choices: ['Payment grows in a straight line (8 + [[fan]]), so a quick 8–10 usually beats a slow 24', 'Big hands are not allowed', 'Points double per [[fan]]', 'Only the dealer can score big'], answer: 0, explain: 'A 24 [[fan]] hand pays only 16 more than an 8 [[fan]] one. Take the big pattern when the tiles offer it, not by force.' },
    ],
    gb3: [
      { q: 'A [[gb_qingyise]] hand has no honors and no 万 or 筒. Does it also score [[gb_wuzi]] and [[gb_queyimen]]?', choices: ['No – [[gb_qingyise]] already includes them ([[buji]])', 'Yes, +2', 'Only [[gb_wuzi]]', 'Only [[gb_queyimen]]'], answer: 0, explain: 'A pattern that a bigger pattern implies is not counted again.' },
      { q: 'Runs 123万, 123筒, 123条 and 456万. Which patterns count?', choices: ['[[gb_sansesantongshun]] + [[gb_lianliu]]', '[[gb_sansesantongshun]] + [[gb_lianliu]] + [[gb_xixiangfeng]] ×3', '[[gb_sansesantongshun]] only', '[[gb_xixiangfeng]] ×3 + [[gb_lianliu]]'], answer: 0, explain: '[[taosuan]]: the three 123s are used together once. Each further pattern must bring in a new set – 456万 joins with 123万 as [[gb_lianliu]], and that is all.' },
      { q: 'Your tiles are scattered: 1万 4万 7万, 2筒 8筒, 3条 6条 9条 and five different honors. What can they become?', choices: ['[[gb_quanbukao]] / [[gb_qixingbukao]]', '[[gb_qidui]]', '[[gb_qingyise]]', 'Nothing – fold'], answer: 0, explain: 'Knitted tiles (147 / 258 / 369 in different suits) plus single honors: 14 tiles that never touch. Worth 12, or 24 with all seven honors.' },
    ],
  });

  // ---------------- lessons ----------------
  const L = (id, group, level, zh, py, en, steps) => ({ id, group, level, rules: group, zh, py, en, steps });
  const HK = 'hongkong', GB = 'guobiao';
  const ex = (rules, o) => ({ rules, ...o });

  const SCORING_LESSONS = [
    // ===================== 港式 =====================
    L('hk1', HK, 1, '港式 · 入门', 'Gǎngshì · rùmén', 'Hong Kong: getting to 3 番', [
      { title: '3番起和', body: `
        <p>In [[gangshi]] mahjong you may only declare [[hu]] when your hand is worth at least <b>3 [[fan]]</b>. This minimum is called [[qihu]].</p>
        <p>A hand of plain runs and triplets with nothing special is a [[hk_jihu]] ("chicken hand"), worth 0. It is complete, but it can't win.</p>
        <p>So from your first turn, ask: <i>where will my 3 [[fan]] come from?</i></p>`,
        examples: [
          ex(HK, { hand: '456p789s111m99s', melds: [['chi', '123m']], win: '9s', note: 'Complete, but 0 番: it can\'t win.', expect: { fan: 0, ok: false } }),
          ex(HK, { hand: '234s678s99s555z', melds: [['peng', '111z']], win: '9s', seat: 1, round: 0, note: 'One suit + honors, with two honor triplets: plenty.', expect: { keys: ['hk_hunyise', 'hk_jianke', 'hk_quanfeng'], ok: true } }),
        ] },
      { title: 'Where 番 come from', body: `
        <p>The common sources, smallest first:</p>
        <ul>
          <li><b>1 [[fan]] each:</b> [[hk_zimo]], [[hk_menqing]] (nothing claimed), [[hk_pinghu]] (only runs), every [[hk_jianke]], your [[hk_menfeng]], the [[hk_quanfeng]]</li>
          <li><b>3:</b> [[hk_hunyise]] (one suit + honors), [[hk_duiduihu]] (only triplets)</li>
          <li><b>7:</b> [[hk_qingyise]] (one suit, no honors)</li>
        </ul>
        <p>The full table comes in the next level.</p>` },
      { title: 'Three easy routes', body: `
        <ol>
          <li><b>[[hk_hunyise]]</b>: 3 by itself. The most common route.</li>
          <li><b>[[hk_duiduihu]]</b>: 3 by itself. Good when you start with several pairs.</li>
          <li><b>Stack small ones</b>: stay concealed (1) + a dragon triplet (1) + [[zimo]] or [[hk_pinghu]] (1).</li>
        </ol>`,
        examples: [
          ex(HK, { hand: '222m888p55s', melds: [['peng', '777s'], ['peng', '444p']], win: '5s', note: 'Four triplets: 对对和 alone is enough.', expect: { keys: ['hk_duiduihu'], ok: true } }),
          ex(HK, { hand: '123m456p789s555z22p', win: '2p', zimo: true, note: 'Concealed + dragon triplet + self-draw = 3.', expect: { fan: 3, ok: true } }),
        ] },
      { title: 'How to play it', body: `
        <ul>
          <li><b>Decide early.</b> If one suit already has 7 or more of your tiles, go for [[hk_hunyise]]: discard the other two suits first.</li>
          <li><b>Honor pairs are gold.</b> A pair of dragons, your seat wind or the round wind becomes 1 [[fan]] the moment you [[peng]] it.</li>
          <li><b>Claim on purpose.</b> Each [[chi]] or [[peng]] loses [[hk_menqing]]. Claim tiles that build your route (your flush suit, a dragon), not just any tile.</li>
          <li><b>Check your waits.</b> In the game, the coach marks waits that don't reach 3 [[fan]] with ✗.</li>
        </ul>` },
      { title: 'Strategy check', body: '<p>Three quick questions.</p>', widget: { type: 'mcq', set: 'hk1' } },
      { title: 'Practice', body: '<p>Is this hand worth at least 3 [[fan]], so you may declare [[hu]]?</p>', widget: { type: 'quiz', gen: 'hkEnough', level: 1 } },
    ]),
    L('hk2', HK, 2, '港式 · 进阶', 'Gǎngshì · jìnjiē', 'Hong Kong: the table and the money', [
      { title: 'The full table', body: '<p>Every pattern in this app\'s [[gangshi]] rules. Tap a name for its meaning. Most hands combine several.</p>', widget: { type: 'fantable', rules: HK } },
      { title: 'Payment doubles', body: `
        <p>[[fan]] are turned into points with a table, and each extra [[fan]] roughly <b>doubles</b> the points:</p>
        <p class="fan-line">3 → 8 · 4 → 16 · 5 → 24 · 6 → 32 · 7 → 48 · 8 → 64 · 9 → 96 · 10 → 128</p>
        <ul>
          <li>[[dianpao]] ([[banchong]]): the discarder pays the full amount, the other two pay half</li>
          <li>[[zimo]]: all three pay the full amount – and [[zimo]] itself is +1 [[fan]]</li>
        </ul>
        <p>A 3 [[fan]] win on a discard brings 8 + 4 + 4 = 16. A 6 [[fan]] self-draw brings 32 × 3 = 96.</p>` },
      { title: 'Bigger hands', body: `
        <p>[[hk_qingyise]] is 7: more than twice [[hk_hunyise]], and worth six times the points. Combinations add up fast:</p>`,
        examples: [
          ex(HK, { hand: '123m345m567m789m22m', win: '2m', note: '清一色 + concealed + all runs.', expect: { keys: ['hk_qingyise', 'hk_menqing', 'hk_pinghu'] } }),
          ex(HK, { hand: '555z111p999p22z', melds: [['peng', '666z']], win: '2z', note: 'Half flush + all triplets + two dragons + only 1s, 9s and honors.', expect: { keys: ['hk_hunyise', 'hk_duiduihu'] } }),
        ] },
      { title: 'How to play it', body: `
        <ul>
          <li><b>Go big early, small late.</b> With a flexible start and many tiles in the wall, steer towards [[hk_qingyise]] or [[hk_hunyise]] + [[hk_duiduihu]]. Late in the hand, take any 3 [[fan]].</li>
          <li><b>[[peng]] value honors early</b>: they are [[fan]] and fit both [[hk_hunyise]] and [[hk_duiduihu]].</li>
          <li><b>Self-draw pays.</b> [[zimo]] adds a [[fan]] <i>and</i> makes everyone pay in full. A wait on several tiles that you might draw yourself is worth a lot.</li>
          <li><b>Respect flushes.</b> A player whose open sets are all one suit is chasing a flush. As the discarder you'd pay double – stop feeding that suit and honors.</li>
        </ul>` },
      { title: 'Strategy check', body: '<p>Three quick questions.</p>', widget: { type: 'mcq', set: 'hk2' } },
      { title: 'Practice', body: '<p>How many [[fan]] is this hand worth?</p>', widget: { type: 'quiz', gen: 'hkScore', level: 2 } },
    ]),
    L('hk3', HK, 3, '港式 · 高级', 'Gǎngshì · gāojí', 'Hong Kong: limits and house rules', [
      { title: '爆棚 Limit hands', body: `
        <p>Scores are capped at <b>10 [[fan]]</b> ([[baopeng]]). Some hands are worth the limit by themselves:</p>
        <p>[[hk_dasixi]], [[hk_xiaosixi]], [[hk_ziyise]], [[hk_qingyaojiu]], [[hk_shisanyao]], [[hk_jiulian]], [[hk_sianke]], [[hk_sigang]].</p>
        <p>Big combinations also reach the cap:</p>`,
        examples: [
          ex(HK, { hand: '555z111p999p22z', melds: [['peng', '666z']], win: '2z', zimo: true, note: 'The same hand as before, self-drawn: capped at 10.', expect: { fan: 10 } }),
          ex(HK, { hand: '222m444m777p999s55z', win: '5z', zimo: true, note: 'Four concealed triplets: a limit hand.', expect: { keys: ['hk_sianke'], fan: 10 } }),
          ex(HK, { hand: '19m19p19s12345677z', win: '7z', note: 'Thirteen orphans.', expect: { keys: ['hk_shisanyao'] } }),
        ] },
      { title: 'House rules', body: `
        <p>Hong Kong tables differ a lot. Before playing for points, ask:</p>
        <ul class="phrases">
          <li>{{zh:几番起和？|Jǐ fān qǐ hú?|How many 番 to win?}} – 3 is common, some play 1 or 0</li>
          <li>{{zh:几番爆棚？|Jǐ fān bàopéng?|What is the limit?}} – 10 or 13</li>
          <li>{{zh:七对算不算？|Qī duì suàn bu suàn?|Does seven pairs count?}} – often 4 [[fan]]; this app doesn't allow it</li>
          <li>{{zh:半铳还是全铳？|Bàn chòng háishi quán chòng?|Half gun or full gun?}} – [[banchong]] (this app) or [[quanchong]]</li>
          <li>{{zh:有没有花？|Yǒu méiyǒu huā?|Do you play with flowers?}} – flower tiles add [[fan]] at many tables</li>
          <li>{{zh:包不包？|Bāo bu bāo?|Is there a "responsibility" rule?}} – e.g. feeding the third dragon triplet of a 大三元 makes you pay for everyone</li>
        </ul>` },
      { title: 'How to play it', body: `
        <ul>
          <li><b>Think in expected points.</b> Chance to win × points. A 3 [[fan]] wait on 8 tiles can be worth less than a 6 [[fan]] wait on 4 tiles – the points are four times higher.</li>
          <li><b>Fold against big hands.</b> When you're two or more tiles from ready and someone shows a flush or two dragon triplets, discard [[anquanpai]]: tiles they discarded themselves, honors that are already visible three times.</li>
          <li><b>Read the discards.</b> A player who throws away everything except one suit and keeps honors is on [[hk_hunyise]]. One who throws away middle tiles early may be building triplets or terminals.</li>
          <li><b>Don't feed limit hands.</b> If someone has two dragon triplets open, never discard the third dragon.</li>
        </ul>` },
      { title: 'Strategy check', body: '<p>Three quick questions.</p>', widget: { type: 'mcq', set: 'hk3' } },
      { title: 'Practice', body: '<p>How many [[fan]]? (Harder hands, including limits.)</p>', widget: { type: 'quiz', gen: 'hkScore', level: 3 } },
    ]),

    // ===================== 国标 =====================
    L('gb1', GB, 1, '国标 · 入门', 'guóbiāo · rùmén', 'Chinese Official: getting to 8 番', [
      { title: '8番起和', body: `
        <p>[[guobiao]] is the official competition rule set of China. It has 81 scoring patterns, and you need at least <b>8 [[fan]]</b> to win.</p>
        <p>Unlike [[gangshi]], there are many small 1–2 [[fan]] patterns, and everything simply adds up – there are no multipliers.</p>
        <p>The skill is choosing a <b>route</b> ([[mubiao]]) to 8 early, and topping it up with small patterns.</p>` },
      { title: 'Routes worth 8 by themselves', body: `
        <ul>
          <li>[[gb_hualong]] 8: 123, 456, 789 in three different suits</li>
          <li>[[gb_sansesantongshun]] 8: the same run in all three suits</li>
          <li>[[gb_qinglong]] 16: 123, 456, 789 in one suit</li>
          <li>[[gb_qidui]] 24: seven pairs</li>
          <li>[[gb_qingyise]] 24: one suit only</li>
        </ul>`,
        examples: [
          ex(GB, { hand: '123m456p789s555s22m', win: '2m', note: 'Mixed straight (花龙) plus small extras.', expect: { keys: ['gb_hualong'], ok: true } }),
          ex(GB, { hand: '345m345p345s678m99s', win: '9s', note: 'The same run in all three suits.', expect: { keys: ['gb_sansesantongshun'], ok: true } }),
          ex(GB, { hand: '1133m5577p2299s44z', win: '4z', note: 'Seven pairs: 24.', expect: { keys: ['gb_qidui'], ok: true } }),
        ] },
      { title: 'Topping up', body: `
        <p>[[gb_hunyise]] and [[gb_pengpenghe]] are 6 – two short. Small patterns close the gap:</p>
        <ul>
          <li><b>2:</b> [[gb_jianke]], [[gb_menfengke]], [[gb_quanfengke]], [[gb_menqianqing]], [[gb_pinghe]], [[gb_duanyao]]</li>
          <li><b>1:</b> [[gb_zimo]], [[gb_queyimen]], [[gb_wuzi]], [[gb_yaojiuke]], [[gb_yibangao]], [[gb_xixiangfeng]], [[gb_lianliu]], [[gb_laoshaofu]]</li>
        </ul>`,
        examples: [
          ex(GB, { hand: '234s567s99s555z', melds: [['chi', '123s']], win: '7s', note: 'Half flush 6 + dragon triplet 2 + a little more.', expect: { keys: ['gb_hunyise', 'gb_jianke'], ok: true } }),
          ex(GB, { hand: '222m888p5s5s', melds: [['peng', '666z'], ['peng', '444s']], win: '5s', note: 'All triplets 6 + dragon triplet 2 + single wait 1.', expect: { keys: ['gb_pengpenghe', 'gb_jianke'], ok: true } }),
        ] },
      { title: 'How to play it', body: `
        <ul>
          <li><b>Pick a route in your first few turns.</b> In the game the coach lists your closest [[mubiao]] and how far away each is.</li>
          <li><b>A complete hand is not enough.</b> Don't drift into a hand with nothing – it can't win.</li>
          <li><b>Claiming is fine when it builds the route.</b> [[gb_menqianqing]] is only 2 here. You can [[chi]] the pieces of a [[gb_hualong]] or [[peng]] for [[gb_pengpenghe]].</li>
          <li><b>Check your waits.</b> Waits under 8 [[fan]] are marked ✗ by the coach.</li>
        </ul>` },
      { title: 'Strategy check', body: '<p>Three quick questions.</p>', widget: { type: 'mcq', set: 'gb1' } },
      { title: 'Practice', body: '<p>Does this hand reach 8 [[fan]]?</p>', widget: { type: 'quiz', gen: 'gbEnough', level: 1 } },
    ]),
    L('gb2', GB, 2, '国标 · 进阶', 'guóbiāo · jìnjiē', 'Chinese Official: pattern families and pace', [
      { title: 'Pattern families', body: `
        <p>81 patterns are easier to remember in families:</p>
        <ul>
          <li><b>Runs:</b> [[gb_yibangao]] 1, [[gb_xixiangfeng]] 1, [[gb_lianliu]] 1, [[gb_laoshaofu]] 1, [[gb_sansesanbugao]] 6, [[gb_hualong]] 8, [[gb_sansesantongshun]] 8, [[gb_yisesanbugao]] 16, [[gb_qinglong]] 16, [[gb_yisesantongshun]] 24</li>
          <li><b>Triplets:</b> [[gb_yaojiuke]] 1, [[gb_shuangtongke]] 2, [[gb_shuanganke]] 2, [[gb_pengpenghe]] 6, [[gb_sansesanjiegao]] 8, [[gb_santongke]] 16, [[gb_sananke]] 16</li>
          <li><b>Honors:</b> [[gb_jianke]] 2, [[gb_menfengke]] 2, [[gb_quanfengke]] 2, [[gb_shuangjianke]] 6, [[gb_sanfengke]] 12</li>
          <li><b>Suits:</b> [[gb_wuzi]] 1, [[gb_queyimen]] 1, [[gb_wumenqi]] 6, [[gb_hunyise]] 6, [[gb_qingyise]] 24</li>
          <li><b>Number range:</b> [[gb_duanyao]] 2, [[gb_quandaiyao]] 4, [[gb_dayuwu]] / [[gb_xiaoyuwu]] 12, [[gb_quandaiwu]] 16</li>
          <li><b>How you won:</b> [[gb_zimo]] 1, [[gb_bianzhang]] / [[gb_kanzhang]] / [[gb_dandiaojiang]] 1, [[gb_menqianqing]] 2, [[gb_buqiuren]] 4, [[gb_hejuezhang]] 4, [[gb_quanqiuren]] 6</li>
        </ul>
        <p>Everything else is in the <a href="#fans-guobiao">番 list</a>.</p>` },
      { title: 'Payment and 无番和', body: `
        <p>Everyone pays a [[difen]] of 8. The discarder also pays your [[fan]]; on [[zimo]] everyone does. A 12 [[fan]] win on a discard: 20 from the discarder, 8 from each of the others.</p>
        <p>A hand with <b>no pattern at all</b> is [[gb_wufanhe]], worth exactly 8. Careful: even [[zimo]] counts as a pattern, so the same hand self-drawn has 1 [[fan]] and can't win.</p>`,
        examples: [
          ex(GB, { hand: '678p345567s44z', melds: [['chi', '234m']], win: '7s', note: 'Nothing at all: 无番和, 8.', expect: { keys: ['gb_wufanhe'], ok: true } }),
          ex(GB, { hand: '678p345567s44z', melds: [['chi', '234m']], win: '7s', zimo: true, note: 'The same hand self-drawn: 1, not enough.', expect: { ok: false } }),
        ] },
      { title: 'Wait patterns', body: `
        <p>[[gb_bianzhang]], [[gb_kanzhang]] and [[gb_dandiaojiang]] are +1 each – but <b>only if that was your only winning tile</b>. If your hand could also win on another tile, they don't count.</p>
        <p>That makes them a useful top-up: at 7 [[fan]], a single wait can give you the 8th.</p>` },
      { title: 'How to play it', body: `
        <ul>
          <li><b>Speed beats size.</b> Payment grows in a straight line: a 24 [[fan]] hand pays only 16 more than an 8. Take big patterns when the tiles offer them, not by force.</li>
          <li><b>Read open hands.</b> Everyone needs 8 too. [[chi]] 123万 and 456筒 means a [[gb_hualong]] or [[gb_sansesanbugao]] is likely – the missing run tells you which tiles are dangerous.</li>
          <li><b>Cheap-looking open hands are slow.</b> A player with two unrelated open runs and no honors still has to find 8 [[fan]] somewhere.</li>
          <li><b>Defend late.</b> With few tiles left and nothing ready, discard [[anquanpai]].</li>
        </ul>` },
      { title: 'Strategy check', body: '<p>Three quick questions.</p>', widget: { type: 'mcq', set: 'gb2' } },
      { title: 'Practice', body: '<p>How many [[fan]] is this hand worth?</p>', widget: { type: 'quiz', gen: 'gbScore', level: 2 } },
    ]),
    L('gb3', GB, 3, '国标 · 高级', 'guóbiāo · gāojí', 'Chinese Official: exclusions and special hands', [
      { title: '不计: no double counting', body: `
        <p>If a pattern already includes a smaller one, the smaller one is not counted ([[buji]]). Examples:</p>
        <ul>
          <li>[[gb_qingyise]] includes [[gb_wuzi]] and [[gb_queyimen]]</li>
          <li>[[gb_buqiuren]] (4) replaces [[gb_menqianqing]] + [[gb_zimo]]</li>
          <li>[[gb_dasanyuan]] includes every [[gb_jianke]] and [[gb_shuangjianke]]</li>
          <li>[[gb_qidui]] includes [[gb_menqianqing]] and [[gb_dandiaojiang]]</li>
          <li>[[gb_pinghe]] and [[gb_duanyao]] include [[gb_wuzi]]</li>
        </ul>`,
        examples: [
          ex(GB, { hand: '123m456m789p234s55s', win: '5s', zimo: true, note: 'Concealed and self-drawn: 不求人 – no separate 门前清 or 自摸.', expect: { keys: ['gb_buqiuren'] } }),
        ] },
      { title: '套算一次: combining runs', body: `
        <p>When runs (or triplets) combine into patterns, [[taosuan]] applies: once some sets have been used together, every further pattern must bring in a <b>new</b> set. Four runs give at most three combinations.</p>`,
        examples: [
          ex(GB, { hand: '123m123p123s456m99s', win: '9s', note: 'The three 123s make 三色三同顺; 456万 adds only 连六 – not three 喜相逢.', expect: { keys: ['gb_sansesantongshun', 'gb_lianliu'] } }),
        ] },
      { title: 'Special hands', body: `
        <p>Four hands don't follow "4 sets + a pair":</p>
        <ul>
          <li>[[gb_shisanyao]] 88</li>
          <li>[[gb_qixingbukao]] 24 and [[gb_quanbukao]] 12: 14 single tiles from a knitted straight (147 / 258 / 369 in different suits) plus honors</li>
          <li>[[gb_zuhelong]] 12: the full knitted straight, plus one set and a pair</li>
        </ul>
        <p>The knitted hands rescue a messy start: many single tiles in different suits and lots of honors.</p>`,
        examples: [
          ex(GB, { hand: '147m258p3s1234567z', win: '7z', note: 'All seven honors + knitted tiles.', expect: { keys: ['gb_qixingbukao'] } }),
          ex(GB, { hand: '147m258p369s555z11z', win: '1z', note: 'Knitted straight + a 中 triplet + a pair.', expect: { keys: ['gb_zuhelong'] } }),
          ex(GB, { hand: '19m19p19s12345677z', win: '7z', note: 'Thirteen orphans.', expect: { keys: ['gb_shisanyao'] } }),
        ] },
      { title: 'How to play it', body: `
        <ul>
          <li><b>Plan with exclusions in mind.</b> Adding [[gb_zimo]] to a concealed hand gains 2 ([[gb_buqiuren]] 4 instead of [[gb_menqianqing]] 2), not 3.</li>
          <li><b>Last tiles are not bad waits.</b> Winning on a tile whose other three copies are visible is [[gb_hejuezhang]], +4 – and nobody expects it.</li>
          <li><b>Knitted hands are a real option</b> when your start has 5+ honors and scattered numbers. The coach shows [[gb_quanbukao]] / [[gb_zuhelong]] distances.</li>
          <li><b>Mind 全求人.</b> Four claimed sets and a single wait won on a discard is [[gb_quanqiuren]], 6 – a common way to finish an open hand.</li>
          <li><b>Read routes, not just suits.</b> Two runs of the same numbers in different suits (e.g. 345万, 345筒) point to [[gb_sansesantongshun]]: the third suit's 3, 4 and 5 are dangerous.</li>
        </ul>` },
      { title: 'Strategy check', body: '<p>Three quick questions.</p>', widget: { type: 'mcq', set: 'gb3' } },
      { title: 'Practice', body: '<p>How many [[fan]]? (Harder hands, including special shapes.)</p>', widget: { type: 'quiz', gen: 'gbScore', level: 3 } },
    ]),
  ];

  // insert before the Hangzhou preview
  const at = MJ.LESSONS.findIndex((l) => l.id === 'hangzhou');
  MJ.LESSONS.splice(at < 0 ? MJ.LESSONS.length : at, 0, ...SCORING_LESSONS);
  MJ.parseTiles = parseTiles;
  MJ.scoreExample = scoreExample;
  MJ.buildRouteHand = buildHand;
})(typeof window !== 'undefined' ? window : globalThis);
