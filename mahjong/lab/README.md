# Bot lab

Experiments towards the strongest bot for 港式 and 国标 rules. The rule: **nothing counts as an improvement until the test bench says so.**

## Test bench

```
node lab/arena.js --rules guobiao --a current --b nofold --deals 300 --note "what I changed"
```

Duplicate matches: for every seeded wall, bot A plays four times – once in each seat – against three copies of bot B, on the same tiles. Shared luck cancels out, so the difference comes from decisions.

- **points/hand ± 95% interval** – the main number. If the interval doesn't include 0, the difference is real.
- win rate, deal-in rate, draw rate, average 番 of wins, milliseconds per decision.
- Every run is appended to `results.jsonl`. Same `--seed` = same walls, so runs are comparable.
- Bots live in `bots.js`. A bot is `{ turn(game, seat, opts), claim(game, seat, tile, from, opts) }`.

## Roadmap

Each stage is kept only if it beats the previous best in the bench.

1. **Baseline and ablations** – measure what each idea in the current heuristic bot is worth (folding, routes to enough 番, claiming, kongs).
2. **Search bot** – Monte Carlo simulation of the rest of the hand for each discard, scored with the real scorer, plus hand-made opponent estimates (chance an opponent is ready, chance a tile wins for them, their hand value), combined as in Mizukami & Tsuruoka (2015): `value = own expected score × P(no deal-in) − expected loss`. Tune its parameters with the bench.
3. **Distilled network** – let the search bot play many games, train a small neural network to copy its decisions (and to predict win chance / hand value). Small enough for the browser (ONNX/TF.js) and much faster than search, so it can play many more games.
4. **Self-improvement** – start from the distilled network and improve it by self-play (policy-gradient / expert iteration), keeping a league of earlier versions in the bench. Likely needs a rented GPU for serious runs; small experiments run on CPU.
5. *(optional)* **Human/AI game data** – if a 国标 game database becomes available (e.g. from the Botzone / IJCAI competitions), pre-train on it.

## Log

See `LOG.md` for what was tried and what happened.
