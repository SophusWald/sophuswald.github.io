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
- **对局 Play:** you against three computer players under basic Chinese rules (吃/碰/杠, 点炮 and 自摸, 七对). The 教练 coach shows 向听, suggests discards, recommends whether to claim, lists your waits and reviews each of your discards.
- **词汇 Words:** every tile name and term, with pinyin, English and speech.
- Tap any Chinese word or tile to see the English and hear it spoken.

## Code

| File | What it does |
| --- | --- |
| `js/tiles.js` | Tile ids 0–33, names, SVG tile faces, glossary (`TERMS`) |
| `js/rules.js` | Rule sets, 向听/shanten, waits, 进张, win check, 番 scoring |
| `js/game.js` | Wall, dealing, turns, claims and priority, kongs, payments, dealer/round rotation |
| `js/ai.js` | Computer players and the coach |
| `js/lessons.js` | Lesson content and practice-question generators |
| `js/sync.js` | Local storage + sync with `api/sync.php` (newer section wins) |
| `js/ui.js` | Router, views, quizzes, game table, account settings |
| `api/sync.php` | Server side of sync: accounts, PIN check, per-user data files |

Rules live in `RULESETS` in `js/rules.js`. A Hangzhou rule set (财神 wild tile, 爆头, self-draw only, …) is meant to be added there once the house rules are confirmed.

## Tests

```
node test/rules.test.js     # hand analysis and scoring
node test/lessons.test.js   # every practice-question generator
node test/sim.test.js 100   # 100 computer-only hands, checking tile and score invariants
node test/resume.test.js    # a hand restored from a mid-game save finishes identically
```

Sync test (needs PHP): run the server on a throwaway copy, then the test:

```
cp -r . /tmp/mj && php -S 127.0.0.1:8765 -t /tmp/mj
SYNC_BASE=http://127.0.0.1:8765/ SYNC_DATA_DIR=/tmp/mj/api/data node test/sync.test.js
```
