# 麻将学堂 májiàng xuétáng

A mahjong learning app with Mandarin vocabulary built in. Plain HTML/CSS/JS, with no build step.

## Run it

- **PC:** open `index.html` in a browser (double-click works). Data is saved in that browser only.
- **Your website:** upload `index.html`, `css/`, `js/` and `api/sync.php`, keeping the folders. Sync then works across devices (see below).

## Sync between devices

`api/sync.php` stores accounts on your web host. You need PHP 7.4 or newer, which almost every normal web host has.

1. Upload `api/sync.php` to the `api/` folder next to `index.html`.
2. The web server must be allowed to create and write `api/data/`. If sign-in says it can't write, create the `api/data` folder yourself and make it writable by the web server (on most hosts, permission 755 or 775 in the file manager).
3. In the app, go to 设置 Settings → 账号 Account and choose 注册 "Create account" with a username and a 4–8 digit PIN. On your other devices, use 登录 "Log in".

What syncs: settings, lesson progress, all-time quiz scores, and the game, including a hand in progress (it saves at every turn). When two devices changed the same thing, the newer change wins.

Security is deliberately simple. PINs are stored hashed, an account locks for 15 minutes after 10 wrong PINs, and each device stays signed in with a random token. Each user's data is one file in `api/data/`. The files begin with `<?php exit; ?>`, so opening one in a browser shows nothing. Back up that folder if you care about the data.

## What's in it

- **学习 Lessons:** tiles, sets, winning hands, game flow, waits (听牌), choosing discards (进张) and scoring (番). Each lesson ends with practice questions that are generated at random.
  - **Scoring tracks** for 港式 and 国标, each in three levels (入门 / 进阶 / 高级): what the minimum 番 means and easy routes, then the full table and payment, then limits/house rules (港式) or 不计, 套算一次 and special hands (国标) – with strategy at every level, example hands scored live by the engine, a short strategy quiz and generated practice ("enough to win?", "how many 番?").
- **对局 Play:** you against three computer players, with a choice of scoring (设置 Settings → 规则):
  - **基础 Basic:** every complete hand wins; a few simple 番.
  - **港式 Hong Kong:** 3 番 minimum, 10 番 limit, payments from a doubling table (半铳: discarder pays in full, the others half).
  - **国标 Chinese Official (MCR):** all 81 番 except flowers, with the 不计 exclusions and 套算一次 for combined runs/triplets, the special hands (十三幺, 全不靠/七星不靠, 组合龙, 连七对 …) and an 8 番 minimum. Payment: 8 base from everyone, plus the 番 from the discarder (or everyone on 自摸).
- **教练 Coach:** "think first" by default – you choose, then it reviews; tap 提示 for the suggestion. It shows 向听 and 进张 (which tiles, how many left), what each wait is worth in 番 (and which waits don't reach the minimum), routes to enough 番 (目标) under 港式/国标, warnings when an opponent looks ready (open melds, flush signs) with a danger column, and a review of discards, claims, missed wins and kongs – also for the whole hand on the result screen.
- **为什么 (why):** with the suggestion shown, the coach explains its choice in words – the situation, the deciding difference to the next-best discard (faster, more useful tiles, keeps the route, enough 番, safer), what role each tile plays, and why not the next alternatives. Claims get pros and cons; reviews of your discards say why the other tile was better.
- **可能的牌型 (possible hands, 港式/国标):** the three hands within reach: how far away, progress shown with tiles (held / missing), which tiles help now, and an example finished hand scored by the real scorer (e.g. → 12 番: 花龙 8 + 门前清 2 + …). Deal-in risk is shown above each tile when someone is getting close.
- **番种表:** one page per rule set with every scoring pattern: name with pinyin and audio, 番, a full explanation in Chinese and in English, and for 国标 what each pattern already includes (不计). Each page starts with an introduction to the system (minimum 番, payment, principles) in both languages.
- **词汇 Words:** every tile name and term, with pinyin, English and speech.
- Tap any Chinese word or tile to see the English and hear it spoken.

## Code

| File | What it does |
| --- | --- |
| `js/tiles.js` | Tile ids 0–33, names, SVG tile faces, glossary (`TERMS`) |
| `js/rules.js` | Rule sets, 向听/shanten (incl. 十三幺 and knitted shapes), waits, 进张, hand readings (`winForms`), basic 番 scoring, scorer registry |
| `js/score-hk.js` | Hong Kong 番 and payments |
| `js/score-gb.js` | 国标 81 番, exclusions and payments |
| `js/game.js` | Wall, dealing, turns, claims and priority, kongs, minimum-番 win check, payments, dealer/round rotation |
| `js/plan.js` | Routes (目标) to enough 番 for 港式/国标: distances, discard ranking, claim evaluation, waits with their 番 |
| `js/oppmodel.js`, `js/oppmodel-weights.js` | Learned opponent model for the coach and bots: how likely each opponent is ready, deal-in risk per tile (weights from `lab/`) |
| `js/fan-explain.js` | Chinese and English explanations of every scoring pattern, and an introduction per rule set |
| `js/ai.js` | Computer players (incl. folding when someone looks ready), danger estimates and the coach |
| `js/lessons.js` | Lesson content and practice-question generators |
| `js/lessons-scoring.js` | The 港式 / 国标 lesson tracks, their practice generators and strategy quizzes |
| `js/sync.js` | Local storage + sync with `api/sync.php` (newer section wins) |
| `js/ui.js` | Router, views, quizzes, game table, account settings |
| `api/sync.php` | Server side of sync: accounts, PIN check, per-user data files |

When you upload a new version, raise the `?v=` number on the script and stylesheet links in `index.html`, so browsers don't mix old and new files.

Rules live in `RULESETS` in `js/rules.js`. A Hangzhou rule set (财神 wild tile, 爆头, self-draw only, …) is meant to be added there once the house rules are confirmed.

## Tests

```
node test/rules.test.js             # hand analysis and basic scoring
node test/scoring.test.js           # Hong Kong and 国标 scoring and payments
node test/lessons.test.js           # every practice-question generator
node test/sim.test.js 100 guobiao   # 100 computer-only hands (basic|hongkong|guobiao): tile and score invariants
node test/resume.test.js            # a hand restored from a mid-game save finishes identically
```

Sync test (needs PHP): run the server on a throwaway copy, then the test:

```
cp -r . /tmp/mj && php -S 127.0.0.1:8765 -t /tmp/mj
SYNC_BASE=http://127.0.0.1:8765/ SYNC_DATA_DIR=/tmp/mj/api/data node test/sync.test.js
```
