# Lab log

Points/hand are for bot A against three copies of bot B on the same walls (duplicate), ± = 95% interval.

## 2026-12-01 – test bench and first ablations

Built `arena.js` (duplicate matches, seeded walls, all cores) and made the AI configurable (`MJ.makeAI({fold, value, claim, kong})`). Sanity: `current` vs 3× `current` = exactly 0.

Ablations, 300 deals × 4 seats (`current` vs 3× variant):

| variant | 港式 | 国标 | basic (1500 deals) |
|---|---|---|---|
| novalue (no routes to enough 番) | **+9.6 ± 1.7** | **+4.7 ± 1.7** | – |
| noclaim | **+4.9 ± 2.2** | **+2.7 ± 1.3** | +0.56 ± 0.08 |
| nofold | −0.5 ± 0.7 | +0.0 ± 0.3 | −0.01 ± 0.01 |
| nokong | +0.4 ± 0.7 | +0.1 ± 0.2 | +0.03 ± 0.02 |
| simple (efficiency only) | +6.9 ± 1.7 | +4.1 ± 1.6 | – |

Takeaways:
- Planning for enough 番 is by far the most valuable idea; claiming next.
- **Folding is worth nothing** – the threat model (open melds only) is too crude. Deal-in rates are high (国标 13–20% of hands), so good defence should be worth a lot.
- 港式: 27–54% of hands end in a draw – the bots find 3 番 hard. The 港式 planner is weak.

## 2026-12-01 – speed

Search needs millions of 向听 calculations.
- New suit-by-suit 向听 (`shantenRegularFast`): each suit analysed once and cached, then combined. ~12× faster, identical to the reference on 600k hands (checked in `test/rules.test.js`).
- Its pruning step was quadratic in duplicates (87% of search time on one-suit hands) – fixed by de-duplicating first.
- Removed the string-keyed caches in `shanten()` and `Plan.distance()` – building the key cost more than the calculation.

## 2026-12-01 – search bot v1 (`lab/search.js`)

Monte Carlo playouts of the rest of the hand for the top-6 heuristic discards (same shuffles for every candidate). Opponents discard random unseen tiles (we can win on them) and win first with a per-round probability measured from self-play (`lab/hazard.js` → `lab/data/hazard-*.json`). Only hands reaching the minimum 番 count; value = what we'd be paid.

- v1a: pick the highest average. 40-deal smoke test: −3.0 ± 3.8. Diagnosis (`lab/inspect.js`): it disagreed with the heuristic 59% of the time, but the median "gain" (1.4 points) was well inside the playout noise (±2–3 points at 60 playouts) – it was mostly picking noise.
- v1b: only overrule the heuristic when the paired (same-shuffle) difference is > 2 standard errors. Now disagrees in ~4% of decisions, median gain 4.3 points. ~0.2 s per decision at 100 playouts. Arena result: *pending*.

Ideas queued:
1. Defence with an opponent model learned from our own self-play data (who is ready, which tiles win, how much) + the Mizukami & Tsuruoka EV formula.
2. Use the playouts for claim decisions too.
3. Fix the weak 港式 planner (more routes worth 3 番).

## 2026-12-01 – search v1b result, opponent model

**search v1b vs current (国标, 300 deals): +0.5 ± 1.1** – no clear difference. It overrules the heuristic in only ~4% of decisions; playing out your own hand alone adds little over the heuristic.

**Opponent model** (`lab/oppfeatures.js`, `lab/oppdata.js`, `lab/opptrain.js`): logistic regression on visible features, trained on 1500 self-play hands per rule set (labels from the hidden hands). Held-out quality:

| | 国标 | 港式 |
|---|---|---|
| ready? AUC | 0.84 | 0.94 |
| tile wins? AUC | 0.71 | 0.80 |
| average deal-in cost | 23.2 | 17.1 |

Learned what humans know: own discards are safest, honors with few copies left are safe, other suits are safe against a flush, a player who keeps throwing their drawn tile is probably ready. Also recorded in the game now: whether each discard was the tile just drawn (`discards[i].drawn`).

**search v2** (`searchdef`): candidates = top-6 heuristic + 2 safest tiles; value = playout value × P(no deal-in) − expected loss (Mizukami & Tsuruoka).
- vs current, 300 deals: 国标 **+0.2 ± 1.3**, 港式 **+0.8 ± 1.4** – no clear difference. Deal-in rate unchanged (16.9% vs 16.8% for current on the same deals).

**Why defence changed nothing** (`lab/inspect-defence.js`): the model is well calibrated (predicted 1–3% → 1.6% actual, 3–6% → 3.5%, 6–10% → 5.6%, 10–20% → 14.3%), but danger is diffuse: nearly all deal-ins come from discards with 1–10% predicted risk; >10% is rare. The risk saved per discard (~0.3–1 point) is far below the playout noise, so the "overrule only with clear evidence" gate never lets defence through.

**"Free safety"** (`safe0/10/25`): the heuristic bot, but among discards (nearly) as good for the hand it takes the safest. 1200 deals:

| | 国标 | 港式 |
|---|---|---|
| safe0 (exact ties) | +0.15 ± 0.70 | +0.59 ± 0.79 |
| safe10 | +0.35 ± 0.73 | +0.12 ± 0.79 |
| safe25 | +0.29 ± 0.75 | −0.18 ± 0.79 |

All within noise. (The safe bots don't use the old fold rule; in 港式 that raises their deal-in rate to 11–12% vs 8.3% for current, while winning more – it nets out.)

**Conclusions so far**
- Defence tweaks are worth well under 1 point/hand here; detecting effects that small needs thousands of deals.
- The big measured levers are hand planning (routes to enough 番: worth 5–10 points/hand) and claiming (3–5). 港式 still ends in a draw 35–40% of the time – planning is where the bots are weakest.
- Playouts of your own hand need far more samples (or a better policy inside the playouts) to beat the heuristic.

## 2026-12-01 – planning

**Diagnosis** (`lab/plan-diag.js`, current bot, self-play):

| | 港式 | 国标 |
|---|---|---|
| hands drawn | 37% | 7% |
| ready-turns spent in a dead wait (complete hand worth too little) | 24% | 15% |
| non-winners in drawn hands: 2+ from ready / ready with a good wait | 36% / 25% | 24% / 46% |
| claims per hand | 4.8 | 2.9 |

Many 港式 wins need 自摸 for the 3rd 番. The planner ranks by route distance then route 进张 – it ignores the chance to finish in time, the route's value, and how many winning tiles of a ready hand score enough.

**Planning v1 – hand-written EV formula** (`ev`): P(win before someone else) from a small Markov model (need k improvements, each round our draw improves with chance q = route 进张/unseen; once ready, our draw + 3 opponent discards can win; others win with the measured hazard) × payout.
- vs current, 1200 deals: 港式 **−3.9 ± 0.8**, 国标 **−7.3 ± 0.6**. Win rate collapsed to 5–10%.
- Why: it assumes every further step is as easy as the first. Far, high-value routes (e.g. 七对 from 4 away, 24 番) looked great. Lesson: hand-written probability formulas get the shape wrong – learn it from data instead.

**Planning v2 – learned value model** (`lab/value.js`, `valuedata.js`, `valuetrain.js`): logistic regression P(I win this hand | position after the discard), features from the planner (tiles needed, route + its 进张 + value, wait quality, draws left, melds); self-play data with 15% exploration (2nd/3rd best discard). Bot `value` ranks discards by P(win) × payout, `valuewin` by P(win) only.
- Model quality on held-out positions: 国标 AUC 0.71, 港式 AUC 0.80 (3000 hands each, ~180–220k positions).
- vs current, 1200 deals: `value` 港式 **−2.2 ± 1.0**, 国标 **−6.2 ± 0.7**; `valuewin` 港式 **+0.5 ± 0.8**, 国标 **−5.3 ± 0.6**.
- Why: it disagreed with the planner in 31% of decisions, and in 34% of those it chose a discard with a *worse* 向听 – e.g. keeping 29 useful tiles instead of 60 on the same route. A value model learned from one policy's data is a fine predictor but a poor action selector: small, confounded coefficient differences decide between near-identical options. (This is what reinforcement learning fixes by improving the policy and the value together, iteratively.)

**Planning so far:** both attempts (hand-written EV, learned value) lost clearly to the lexicographic planner. The planner's "closest route first, then most useful tiles" turns out to be a strong rule; improving on it needs either much better estimates (search with more/cheaper playouts) or genuine policy improvement (RL).

## 2026-12-01 – stage 3: the network

Raw data now lives outside Dropbox in `~/mahjong-lab-data` (`lab/paths.js`, override with `MJ_LAB_DATA`); only small models stay in `lab/data`.

**Network** (`lab/nn.js`): a small MLP in plain JS (no libraries – runs in the browser too), 43 → 64 → 32 → 1, scoring each candidate discard; choice probabilities = softmax over candidates; listwise cross-entropy; Adam. Gradient check: max error 5e-11.

**Features** (`lab/encode.js`, 43 per candidate): 向听, 进张, wait quality (valid / dead), route + distance + route 进张 + value, the heuristic's rank of this candidate, the tile's kind, deal-in risk from the opponent model, draws left, open sets, biggest threat.

**Step 1 – imitation** (`netdata.js`, `nettrain.js`, `netbot.js`): copy the current bot. 1500 hands per rule set (75k / 96k decisions).
- Held-out agreement: 国标 98.9% (the current bot plays the planner's first choice 98.9% of the time), 港式 91.8% (vs 87.3% for "always first choice" – it learned when the bot folds).
- Arena vs current, 1200 deals: 国标 **+0.17 ± 0.16**, 港式 **+0.21 ± 0.34** – the copy is as good as the original (slightly better in 国标).

**Step 2 – rollout improvement** (`rolldata.js`): at sampled decisions, the top-4 candidates (network order) are each evaluated by 24 rollouts: re-deal everything the player can't see (opponents' hands + wall), play the candidate, play out the rest of the hand with the heuristic bot in all seats, Q = points at the end. Same re-deals for every candidate. Target for training: softmax(Q / τ).
- **Bug found on the way:** `Game.toJSON()` returned references to the live hands / wall / discards, so snapshots kept changing as the game went on. The first 港式 rollout data evaluated the wrong positions (and 国标 crashed). Fixed – `toJSON` now copies, with a test in `test/resume.test.js`; data regenerated. (The app wasn't affected: it serialises snapshots immediately.)
- Rollout data was ~20× slower than the (buggy) first estimate – real rollouts start mid-hand. Final settings: top-4 candidates × 12 rollouts, 15% of decisions sampled: ~4.2k (国标) / 5.4k (港式) decisions in ~14 min on 12 cores.
- Training (init from imitation net, τ = 2, 30% imitation mixed in): held-out regret (points lost vs the best evaluated candidate) did not improve: 国标 4.52 → 4.53, 港式 3.95 → 4.02.
- Arena `net1` vs current, 1200 deals: 国标 **+0.1 ± 0.3**, 港式 **+0.5 ± 0.5** – no change.

**Why: rollout values are mostly noise** (`lab/rollnoise.js`: evaluate the same decisions twice, independently, 12 rollouts each): the best candidate agrees only 28% (国标) / 38% (港式) of the time (chance ≈ 25–40%); correlation of candidate differences 0.16 / 0.12. By Spearman–Brown, reliability 0.8 would need ~250 rollouts per candidate (~80 s per decision) – too expensive here.

**Big lesson:** the luck in one mahjong hand dwarfs the difference between good candidate discards. That's why every improvement so far is small and hard to measure, and why strong mahjong AIs need millions of games. Ways forward must either reduce variance (value estimates instead of raw hand outcomes, comparing very different options) or target decisions with bigger consequences (claims, route choice).
