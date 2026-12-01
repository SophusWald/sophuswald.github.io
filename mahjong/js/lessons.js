/* Lessons (学习) and practice-question generators.
 * Lesson text uses a tiny markup that ui.js expands:
 *   [[key]]              → glossary term (汉字 + pinyin, English on tap)
 *   {{zh:汉字|pinyin|English}} → ad-hoc Chinese word
 *   {{tiles:0,1,2}}      → a row of tiles   ({{tiles:0,1,2|3,3}} = groups separated by |)
 */
(function (root) {
  const MJ = (root.MJ = root.MJ || {});
  const R = () => Math.random();
  const pick = (a) => a[Math.floor(R() * a.length)];
  const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

  // ---------------- random hands ----------------
  /** Build a random complete hand: 4 sets + pair. pattern: any|pengpeng|hunyise|qingyise|dragon|twosuit */
  function randomCompleteHand(pattern = 'any') {
    for (let attempt = 0; attempt < 500; attempt++) {
      const c = new Array(34).fill(0);
      const sets = [];
      let suits;
      if (pattern === 'qingyise' || pattern === 'hunyise') suits = [Math.floor(R() * 3)];
      else if (pattern === 'twosuit') { const s = [0, 1, 2].sort(() => R() - 0.5); suits = s.slice(0, 2); }
      else suits = [0, 1, 2];
      const honorsOK = pattern !== 'qingyise' && pattern !== 'twosuit';
      const pool = [];
      for (const s of suits) for (let n = 0; n < 9; n++) pool.push(s * 9 + n);
      if (honorsOK) for (let t = 27; t < 34; t++) pool.push(t);
      const add = (t, n) => { c[t] += n; return c[t] <= 4; };

      let ok = true;
      if (pattern === 'dragon') { const d = 31 + Math.floor(R() * 3); add(d, 3); sets.push({ type: 'kezi', tile: d }); }
      if (pattern === 'hunyise') { const h = 27 + Math.floor(R() * 7); add(h, 3); sets.push({ type: 'kezi', tile: h }); }
      while (sets.length < 4 && ok) {
        const trip = pattern === 'pengpeng' || R() < (honorsOK ? 0.3 : 0.2);
        if (trip) {
          const t = pick(pool);
          ok = add(t, 3);
          sets.push({ type: 'kezi', tile: t });
        } else {
          const s = pick(suits);
          const start = s * 9 + Math.floor(R() * 7);
          ok = add(start, 1) && add(start + 1, 1) && add(start + 2, 1);
          sets.push({ type: 'shunzi', tile: start });
        }
      }
      // pair: in hunyise prefer suits so the hand stays mixed
      const pairTile = pick(pool);
      ok = ok && add(pairTile, 2);
      if (!ok) continue;
      if (pattern === 'hunyise' && !c.slice(27).some(Boolean)) continue;
      return { counts: c, tiles: MJ.fromCounts(c), sets, pair: pairTile };
    }
    throw new Error('could not build hand');
  }

  function randomSevenPairs() {
    const kinds = range(0, 34).sort(() => R() - 0.5).slice(0, 7);
    const c = new Array(34).fill(0);
    for (const k of kinds) c[k] = 2;
    return { counts: c, tiles: MJ.fromCounts(c) };
  }

  // ---------------- question generators ----------------
  const Q = {
    name() {
      const tile = Math.floor(R() * 34);
      const similar = tile < 27
        ? range(0, 27).filter((t) => t !== tile && (Math.floor(t / 9) === Math.floor(tile / 9) || t % 9 === tile % 9))
        : range(27, 34).filter((t) => t !== tile);
      const choices = [tile, ...similar.sort(() => R() - 0.5).slice(0, 3)].sort(() => R() - 0.5);
      return { type: 'name', mode: R() < 0.5 ? 'tile2name' : 'name2tile', tile, choices, answer: tile };
    },

    meld() {
      const r = R();
      let tiles, answer, why;
      if (r < 0.35) {
        const s = Math.floor(R() * 3), n = Math.floor(R() * 7);
        tiles = [s * 9 + n, s * 9 + n + 1, s * 9 + n + 2];
        answer = 'shunzi'; why = 'three numbers in a row, same suit';
      } else if (r < 0.65) {
        const t = Math.floor(R() * 34);
        tiles = [t, t, t]; answer = 'kezi'; why = 'three identical tiles';
      } else {
        const kind = pick(['gap', 'wrap', 'mixed', 'honors', 'pairplus']);
        answer = 'none';
        if (kind === 'gap') { const s = Math.floor(R() * 3), n = Math.floor(R() * 5); tiles = [s * 9 + n, s * 9 + n + 2, s * 9 + n + 4]; why = 'the numbers are not consecutive'; }
        else if (kind === 'wrap') { const s = Math.floor(R() * 3); tiles = [s * 9 + 7, s * 9 + 8, s * 9]; why = 'runs don\'t wrap around: 8-9-1 is not a run'; }
        else if (kind === 'mixed') { const n = Math.floor(R() * 7); tiles = [n, 9 + n + 1, 18 + n + 2]; why = 'a run must be in one suit'; }
        else if (kind === 'honors') { const w = Math.floor(R() * 2); tiles = w ? [27, 28, 29] : [31, 32, 33]; why = 'honor tiles can only make triplets, never runs'; }
        else { const t = Math.floor(R() * 27); const u = t % 9 < 8 ? t + 1 : t - 1; tiles = [t, t, u]; why = 'a pair plus one other tile is not a set'; }
      }
      return { type: 'meld', tiles: tiles.slice().sort(() => R() - 0.5), answer, why };
    },

    win() {
      const base = R() < 0.15 ? randomSevenPairs() : randomCompleteHand(pick(['any', 'any', 'twosuit', 'pengpeng']));
      const c = base.counts.slice();
      let mutated = false;
      if (R() < 0.5) {
        const held = MJ.fromCounts(c);
        for (let i = 0; i < 50; i++) {
          const out = pick(held);
          const inn = Math.floor(R() * 34);
          if (inn === out || c[inn] >= 4) continue;
          // prefer a "near" replacement so it looks plausible
          if (out < 27 && inn < 27 && Math.abs(inn - out) > 3 && R() < 0.7) continue;
          c[out]--; c[inn]++;
          mutated = true;
          break;
        }
      }
      const answer = MJ.isWinningCounts(c, 0);
      const detail = answer
        ? MJ.scoreHand({ concealed: c, melds: [], selfDraw: false, seatWind: 0, roundWind: 0 })
        : { shanten: MJ.shanten(c, 0) };
      return { type: 'win', tiles: MJ.fromCounts(c), answer, detail, mutated };
    },

    wait() {
      for (;;) {
        const h = randomCompleteHand(pick(['twosuit', 'twosuit', 'qingyise', 'any']));
        const tiles = h.tiles.slice();
        tiles.splice(Math.floor(R() * tiles.length), 1);
        const c = MJ.toCounts(tiles);
        const waits = MJ.waits(c, 0);
        if (!waits.length) continue;
        const suits = new Set(tiles.filter((t) => t < 27).map((t) => Math.floor(t / 9)));
        const picker = [];
        for (const s of [0, 1, 2]) if (suits.has(s)) for (let n = 0; n < 9; n++) picker.push(s * 9 + n);
        for (let t = 27; t < 34; t++) if (c[t]) picker.push(t);
        return { type: 'wait', tiles, waits, picker };
      }
    },

    discard() {
      for (;;) {
        const h = randomCompleteHand(pick(['any', 'twosuit', 'any']));
        const c = h.counts.slice();
        // swap two tiles for random ones → usually 1–2 away from ready
        for (let k = 0; k < 2; k++) {
          const held = MJ.fromCounts(c);
          const out = pick(held);
          let inn;
          do { inn = Math.floor(R() * 34); } while (c[inn] >= 4 || inn === out);
          c[out]--; c[inn]++;
        }
        if (MJ.isWinningCounts(c, 0)) continue;
        const options = MJ.discardOptions(c, 0, null);
        const best = options.filter((o) => o.shanten === options[0].shanten && o.ukeire === options[0].ukeire).map((o) => o.tile);
        if (best.length > 4) continue; // too ambiguous to be a useful question
        return { type: 'discard', tiles: MJ.fromCounts(c), options, best };
      }
    },

    score() {
      for (;;) {
        const pattern = pick(['any', 'any', 'pengpeng', 'hunyise', 'qingyise', 'dragon', 'qidui']);
        let concealed, melds = [];
        if (pattern === 'qidui') {
          concealed = randomSevenPairs().counts;
        } else {
          const h = randomCompleteHand(pattern);
          concealed = h.counts.slice();
          // expose 0–2 sets as 吃/碰
          const nOpen = pick([0, 0, 1, 1, 2]);
          const order = h.sets.slice().sort(() => R() - 0.5);
          for (let i = 0; i < nOpen; i++) {
            const s = order[i];
            const tiles = s.type === 'kezi' ? [s.tile, s.tile, s.tile] : [s.tile, s.tile + 1, s.tile + 2];
            for (const t of tiles) concealed[t]--;
            melds.push({ type: s.type === 'kezi' ? 'peng' : 'chi', tiles });
          }
        }
        const selfDraw = R() < 0.4;
        const seatWind = Math.floor(R() * 4), roundWind = R() < 0.6 ? 0 : 1;
        const score = MJ.scoreHand({ concealed, melds, selfDraw, seatWind, roundWind });
        if (!score) continue;
        const fan = score.fan;
        const set = new Set([fan]);
        const deltas = [-2, -1, 1, 2, 3].sort(() => R() - 0.5);
        for (const d of deltas) { if (set.size >= 4) break; if (fan + d >= 1) set.add(fan + d); }
        const choices = [...set].sort((a, b) => a - b);
        return { type: 'score', concealed: MJ.fromCounts(concealed), melds, selfDraw, seatWind, roundWind, score, choices, answer: fan };
      }
    },
  };

  // ---------------- multiple-choice questions for the game-flow lesson ----------------
  const FLOW_MCQ = [
    { q: 'You want to [[chi]] (chow) a tile. Whose discard can you take?', choices: ['[[shangjia]]', '[[xiajia]]', '[[duijia]]', 'Anyone'], answer: 0, explain: '[[chi]] only works on the discard of the player right before you, your [[shangjia]].' },
    { q: 'You want to [[peng]] (pung). Whose discard can you take?', choices: ['Only [[shangjia]]', 'Only [[duijia]]', 'Anyone\'s', 'Nobody\'s – only tiles you draw'], answer: 2, explain: '[[peng]] works on anyone\'s discard. Play then continues from you, so players in between lose their turn.' },
    { q: 'Two players want the same discard: one says [[chi]], one says [[peng]]. Who gets it?', choices: ['The one who said it first', 'The [[peng]]', 'The [[chi]]', 'Nobody'], answer: 1, explain: 'Priority is [[hu]] > [[peng]] / [[gang]] > [[chi]].' },
    { q: 'You just did a [[peng]]. What next?', choices: ['[[mopai]] (draw) then discard', 'Discard right away, no draw', 'Your turn is skipped', 'Draw two tiles'], answer: 1, explain: 'After [[chi]] or [[peng]] you already have the extra tile, so you discard without drawing.' },
    { q: 'You made a [[gang]] (kong). What happens?', choices: ['Nothing special', 'You draw a replacement tile', 'You must discard twice', 'You win'], answer: 1, explain: 'A kong uses 4 tiles but counts as one set, so you draw a replacement tile (from the back of the wall).' },
    { q: 'Who is the [[zhuangjia]] (dealer)?', choices: ['The player with seat wind 东', 'The player with seat wind 北', 'Whoever won last hand, always', 'The youngest player'], answer: 0, explain: 'The dealer always sits East (东). If the dealer wins or nobody wins, they stay dealer ([[lianzhuang]]); otherwise it passes to their [[xiajia]].' },
    { q: 'How many tiles does each player hold after discarding?', choices: ['12', '13', '14', '16'], answer: 1, explain: 'You hold 13. You draw a 14th, then discard back to 13. Kongs add one extra tile each.' },
    { q: 'The wall runs out and nobody has won. This is called…', choices: ['[[zimo]]', '[[liuju]]', '[[dianpao]]', '[[tingpai]]'], answer: 1, explain: '[[liuju]] = a draw. Nobody pays.' },
    { q: 'Your own discard lets someone win. That is called…', choices: ['[[zimo]]', '[[dianpao]]', '[[guo]]', '[[lianzhuang]]'], answer: 1, explain: '[[dianpao]]. In this app the discarder pays the whole score.' },
  ];

  // ---------------- lessons ----------------
  const LESSONS = [
    {
      id: 'tiles', zh: '认识牌', py: 'rènshi pái', en: 'Meet the tiles',
      steps: [
        { title: '136 tiles', body: `
          <p>A [[majiang]] set has <b>136</b> [[pai]]: 34 different tiles, four copies of each.</p>
          <p>Your friends in Hangzhou play without {{zh:花牌|huāpái|flower & season tiles}}, and so does this app.</p>
          <p>Tiles come in two groups: [[shupai]] (three suits numbered 1–9) and [[zipai]] (winds and dragons).</p>
          {{tiles:4,13,22|27,31}}` },
        { title: '万 Characters', body: `
          <p>[[wan]] tiles show a Chinese number on top and <b>萬</b> below. 萬 is the traditional form of 万 (ten thousand). Real tiles use traditional characters.</p>
          <p>The numbers: 一 yī, 二 èr, 三 sān, 四 sì, 五 wǔ, 六 liù, 七 qī, 八 bā, 九 jiǔ. Say a tile as number + suit: {{zh:三万|sān wàn|3 Characters}}.</p>`,
          widget: { type: 'gallery', tiles: range(0, 9) } },
        { title: '筒 Dots', body: `
          <p>[[tong]] tiles show circles. Count them. Many people also call this suit {{zh:饼|bǐng|"cakes"}}.</p>`,
          widget: { type: 'gallery', tiles: range(9, 18) } },
        { title: '条 Bamboo', body: `
          <p>[[tiao]] tiles show bamboo sticks. 1 条 is a bird, nicknamed {{zh:幺鸡|yāojī|little chicken}}. {{zh:幺|yāo|one}} is a common way to say "one" in mahjong (and in phone numbers).</p>`,
          widget: { type: 'gallery', tiles: range(18, 27) } },
        { title: '风 Winds', body: `
          <p>[[fengpai]]: 东 East, 南 South, 西 West, 北 North. On tiles 东 is printed 東.</p>
          <p>Each player also <i>has</i> a wind for the hand, their [[menfeng]]. The dealer is always 东.</p>`,
          widget: { type: 'gallery', tiles: range(27, 31) } },
        { title: '箭 Dragons', body: `
          <p>[[jianpai]]: {{zh:红中|hóng zhōng|Red dragon}}, {{zh:发财|fā cái|Green dragon, "get rich"}} (printed 發), and {{zh:白板|bái bǎn|White dragon, "blank board"}}, which is a blank tile with a frame.</p>
          <p>A triplet of any dragon is worth extra [[fan]].</p>`,
          widget: { type: 'gallery', tiles: range(31, 34) } },
        { title: 'Practice', body: `<p>Name the tile, or find the tile for the name. Tap any tile in the app to see its name.</p>`, widget: { type: 'quiz', gen: 'name' } },
      ],
    },
    {
      id: 'sets', zh: '组合', py: 'zǔhé', en: 'Sets',
      steps: [
        { title: '顺子 Runs', body: `
          <p>A [[shunzi]] is three numbers in a row <b>in the same suit</b>.</p>
          {{tiles:11,12,13|2,3,4|24,25,26}}
          <p>Runs don't wrap around (8-9-1 is not a run). Honor tiles can't make runs.</p>` },
        { title: '刻子 Triplets', body: `
          <p>A [[kezi]] is three identical tiles. Any tile works, including winds and dragons.</p>
          {{tiles:5,5,5|31,31,31}}` },
        { title: '杠 Kong', body: `
          <p>A [[gang]] is four identical tiles. It counts as <b>one</b> set, so after a kong you draw an extra tile to make up for it.</p>
          {{tiles:27,27,27,27}}` },
        { title: '对子 Pairs', body: `
          <p>A [[duizi]] is two identical tiles. The one pair in a winning hand is called the [[jiang]].</p>
          {{tiles:16,16}}
          <p>[[shunzi]], [[kezi]] and [[gang]] together are called [[mianzi]] (sets).</p>` },
        { title: 'Practice', body: `<p>Is it a [[shunzi]], a [[kezi]], or neither?</p>`, widget: { type: 'quiz', gen: 'meld' } },
      ],
    },
    {
      id: 'win', zh: '胡牌', py: 'húpái', en: 'The winning hand',
      steps: [
        { title: '4 sets + 1 pair', body: `
          <p>A winning hand has 14 tiles: <b>4 [[mianzi]] + 1 [[jiang]]</b> (3+3+3+3+2).</p>
          {{tiles:0,1,2|12,13,14|21,21,21|28,28,28|33,33}}
          <p>When you have it, you shout [[hu]]!</p>` },
        { title: '七对 Seven pairs', body: `
          <p>One exception: [[qidui]], seven pairs. It only counts if you haven't made any [[chi]] or [[peng]].</p>
          {{tiles:1,1|7,7|10,10|15,15|20,20|29,29|32,32}}` },
        { title: 'Practice', body: `<p>Is this 14-tile hand a win? Try to split it into 4 sets + a pair.</p>`, widget: { type: 'quiz', gen: 'win' } },
      ],
    },
    {
      id: 'flow', zh: '怎么打', py: 'zěnme dǎ', en: 'How a hand is played',
      steps: [
        { title: 'Seats', body: `
          <p>Four players sit around the table. The [[zhuangjia]] is East (东). Going counter-clockwise from the dealer, the others are South, West and North. That wind is each player's [[menfeng]].</p>
          <p>From your seat:</p>
          <ul>
            <li>[[shangjia]]: plays right before you, sits on your left</li>
            <li>[[xiajia]]: plays right after you, sits on your right</li>
            <li>[[duijia]]: sits opposite you</li>
          </ul>
          <p>In the game screen, the other players are labelled with these names.</p>` },
        { title: 'Deal', body: `
          <p>[[xipai]], then [[fapai]]: everyone gets 13 tiles. The dealer takes a 14th and discards first.</p>
          <p>The tiles not dealt form the [[paiqiang]].</p>` },
        { title: 'A turn', body: `
          <p>On your turn: [[mopai]] (draw one), then [[dapai]] (discard one). After discarding you have 13 tiles again.</p>
          <p>Real players announce each discard out loud, e.g. "{{zh:三筒|sān tǒng|3 Dots}}!" Discards go in front of you in your [[paihe]].</p>` },
        { title: 'Claiming discards', body: `
          <p>When someone discards, you may take it:</p>
          <ul>
            <li>[[chi]]: only from your [[shangjia]], to complete a run</li>
            <li>[[peng]]: from anyone, to complete a triplet</li>
            <li>[[gang]]: from anyone, if you hold three of it</li>
            <li>[[hu]]: from anyone, if it completes your winning hand</li>
          </ul>
          <p>Priority: [[hu]] > [[peng]]/[[gang]] > [[chi]]. If you don't want the tile, say [[guo]]. Claimed sets are laid face-up for everyone to see.</p>` },
        { title: 'Kongs', body: `
          <p>[[minggang]]: three in hand + a discard. [[angang]]: you drew all four yourself, and it scores more. [[jiagang]]: add a drawn 4th tile to your [[peng]]. Then draw a replacement from the back of the wall.</p>
          <p>Careful: during a [[jiagang]] another player can win with that tile ([[qiangganghu]]).</p>` },
        { title: 'End of a hand', body: `
          <p>[[zimo]]: you drew the winning tile yourself. [[dianpao]]: someone else's discard completed your hand.</p>
          <p>If the wall runs out it's a [[liuju]]. If the dealer wins (or it's a draw) they stay dealer ([[lianzhuang]]); otherwise the dealer passes to the next player.</p>` },
        { title: 'Quiz', body: `<p>Check what you learned.</p>`, widget: { type: 'mcq', set: 'flow' } },
      ],
    },
    {
      id: 'ting', zh: '听牌', py: 'tīngpái', en: 'Waiting to win',
      steps: [
        { title: '听牌', body: `
          <p>When your 13 tiles need just one more to win, you are [[tingpai]], "listening". The tiles that would win are what you [[ting]].</p>
          <p>Common waiting shapes:</p>
          <ul>
            <li>{{zh:两面|liǎngmiàn|two-sided wait}}: {{tiles:2,3}} waits for 1 or 4 万</li>
            <li>{{zh:坎张|kǎnzhāng|middle wait}}: {{tiles:11,13}} waits for 2 筒</li>
            <li>{{zh:边张|biānzhāng|edge wait}}: {{tiles:18,19}} waits for 3 条</li>
            <li>{{zh:单吊|dāndiào|single wait}}: one lone tile waiting to make the [[jiang]]</li>
            <li>{{zh:对倒|duìdǎo|two-pair wait}}: two pairs, either can become a triplet</li>
          </ul>` },
        { title: '向听', body: `
          <p>[[xiangting]] counts how far you are from [[tingpai]]: 2 means you need two useful tiles before you're ready, and 0 means you're ready.</p>
          <p>The [[jiaolian]] in the game shows your [[xiangting]] and what you [[ting]].</p>` },
        { title: 'Practice', body: `<p>Which tiles does this hand wait for? Select <b>all</b> of them.</p>`, widget: { type: 'quiz', gen: 'wait' } },
      ],
    },
    {
      id: 'discard', zh: '打哪张', py: 'dǎ nǎ zhāng', en: 'Which tile to discard',
      steps: [
        { title: 'Rules of thumb', body: `
          <ul>
            <li>Discard lone honor tiles early, except dragons and your own or the round's wind, which score as triplets</li>
            <li>Lone 1s and 9s are next: they connect to fewer tiles than middle numbers</li>
            <li>Keep tiles that are touching or one apart ({{tiles:3,4}}, {{tiles:3,5}})</li>
            <li>One or two pairs are good. You need a [[jiang]].</li>
          </ul>` },
        { title: '进张', body: `
          <p>[[jinzhang]] are the tiles that would improve your hand. Compare:</p>
          <p>{{tiles:12,13}} wants 2 or 5 筒: up to 8 tiles. {{tiles:12,14}} wants only 4 筒: up to 4 tiles.</p>
          <p>The [[jiaolian]] picks the discard that gives the lowest [[xiangting]], then the most [[jinzhang]].</p>` },
        { title: 'Practice', body: `<p>Tap the tile you would discard.</p>`, widget: { type: 'quiz', gen: 'discard' } },
      ],
    },
    {
      id: 'score', zh: '算番', py: 'suàn fān', en: 'Scoring',
      steps: [
        { title: 'How scoring works here', body: `
          <p>Every pattern in your winning hand is worth some [[fan]]. Add them up.</p>
          <ul>
            <li>[[dianpao]]: the player who discarded pays you the total</li>
            <li>[[zimo]]: all three other players each pay you the total</li>
          </ul>
          <p>These are this app's basic rules: every complete hand can win. Real tables use a scoring system with a minimum – the next lessons teach two of them, [[gangshi]] and [[guobiao]], step by step. Hangzhou has its own, which we'll add once the house rules are known.</p>`,
          widget: { type: 'fantable' } },
        { title: 'Practice', body: `<p>How many [[fan]] is this hand worth?</p>`, widget: { type: 'quiz', gen: 'score' } },
      ],
    },
    {
      id: 'hangzhou', group: 'preview', zh: '杭州麻将', py: 'Hángzhōu májiàng', en: 'Hangzhou preview',
      steps: [
        { title: 'What may be different', body: `
          <p>Hangzhou has its own style. These features are <b>common</b>, but house rules vary, so ask your friends:</p>
          <ul>
            <li>[[caishen]]: a wild tile. A tile is turned over before play, and the tile it points to becomes wild for that hand</li>
            <li>Many tables only allow [[zimo]] (no winning on a discard)</li>
            <li>[[baotou]]: a high-scoring win where the [[caishen]] is used to make your [[jiang]]</li>
            <li>{{zh:财飘|cái piāo|discarding a 财神 on purpose to chase a bigger win}}</li>
            <li>No flowers or seasons, only winds and dragons (as you said)</li>
          </ul>` },
        { title: 'Questions to ask your friends', body: `
          <ul class="phrases">
            <li>{{zh:你们打财神吗？|Nǐmen dǎ cáishén ma?|Do you play with the wild tile?}}</li>
            <li>{{zh:可以吃吗？|Kěyǐ chī ma?|Can we chow?}}</li>
            <li>{{zh:只能自摸吗？|Zhǐ néng zìmō ma?|Self-draw wins only?}}</li>
            <li>{{zh:可以点炮吗？|Kěyǐ diǎnpào ma?|Can you win on someone's discard?}}</li>
            <li>{{zh:爆头怎么算？|Bàotóu zěnme suàn?|How is 爆头 scored?}}</li>
            <li>{{zh:七对算不算？|Qī duì suàn bu suàn?|Does seven pairs count?}}</li>
            <li>{{zh:底分多少？|Dǐfēn duōshao?|What is the base score / stake?}}</li>
          </ul>
          <p>Once you know their answers, a Hangzhou mode with these rules can be added to the game.</p>` },
      ],
    },
  ];

  MJ.LESSONS = LESSONS;
  MJ.Questions = Q;
  MJ.FLOW_MCQ = FLOW_MCQ;
  MJ.MCQ = { flow: FLOW_MCQ }; // more sets are added by lessons-scoring.js
  MJ.randomCompleteHand = randomCompleteHand;
})(typeof window !== 'undefined' ? window : globalThis);
