# Math audit, 25 December 2026

Base: local build of 25 December 2026 (page sha256 7e248f15270c, engine 1750e06e2d31), perk data commit 6806ccf964. Ids A1 to A12, with A9b, A9c and A9d added after A9 failed. Bars: `preregistration.md`.

**Status: finished. The owner chose a cost of 1/4 on 25 December; the independent review is done and its findings are applied.** Final build: page sha256 4ef95febb898, engine 9819ce3a02e5.

**In one paragraph:** the decks, odds, damage, enemy hit points and perk gains are right: every independent recount matched to rounding. The perk score was the weak part. It charges too much for bad draws, and the 94 to 97% quoted for it earlier was measured on the same model used to choose it. The cost of a Miss is now 1/4 instead of 1. A cost well under 1 is well supported; 1/4 itself is a judgement, because the fights cannot tell it from no bonus at all.

| Id | Area | Attack and size | Bar (fail when) | Verdict |
|---|---|---|---|---|
| A1 | Decks | Second converter, 17 classes, 5,099 random perk sets, plus every printed attack | any differs | holds, 0 differ (1 set with a blocked box not compared) |
| A2 | Perks against printed sheets | Six starting classes, by eye, against scans of the released sheets | any differs | holds. Locked classes not checked |
| A3 | Draw odds | Independent program that never saw the engine, 120 cases, 956 probabilities, 47 cases with rolling cards | over 1e-9 | holds, largest gap 5e-15 |
| A4 | Rules | Ten rules traced to the rulebook text and official FAQ | contradiction | holds |
| A5 | Enemy hit points | Recount from raw files | share off by 0.0005, or over 2% dropped silently | numbers hold (gap 0.000005); **fail** on silence: 80 of 1,248 rows (6.4%), five special monsters, were left out without saying so |
| A6 | Averages, useful damage, perk gains | Second calculation, 466 perk gains, levels 1, 5, 9 | over 1e-6 | holds, 8e-15 |
| A7 | "A third, two thirds" claim | Recount at bonus 0, 1, 2 | off by 0.10 at the default | **fail**: at bonus 0 a -1 spoils 48% and a -2 81%; at +1 35% and 66%; at +2 27% and 53% |
| A8 | Score on unseen levels, same kill model | Levels 2, 3, 4, 6, 7, 8 | worse than old rule, or over 2% lost | holds for cost 1 (94 to 98% best pick), but the model assumes the planned kills, so this is weak evidence |
| A9 | Score in a different fight model | Expected enemy turns before death | loses more than average damage | **fail** (28% lost against 10% at bonus 0; high shields inflate both) |
| A9b | Same, no enemy type dominating | Share of each enemy's turns | same | **fail** at all three bonuses. On the second cut (shields below the middle attack) it passes at bonus 0 and fails at +1 and +2 |
| A9c | Player plans targets perfectly | Two enemies, two attacks a turn, 102 cases per bonus, shields 0 to 2 | same | mixed: score loses 4.8 / 2.1 / 0.6%, average damage 3.0 / 4.5 / 4.3%. Least lost: no bonus at +0, anything from 0 to 0.5 at +1, about 0.5 at +2 |
| A9d | Cost 1/4 on unseen cases | 136 cases per bonus, levels 2, 4, 6, 7 | over 2% lost, or more than average damage | **holds on share of turns, fails on total turns at the default bonus, not distinguishable from no bonus.** Share lost: 1.0 / 0.1 / 0.1% (cost 1: 4.6 / 1.6 / 1.2; average damage 1.8 / 4.3 / 3.3; no bonus 0.4 / 0.1 / 0.6). Total turns at bonus 0: 4.0% against 2.3% for average damage. Same classes and fight model as A9c, and only level 7 brings new enemies, so "unseen" is a modest claim |
| A10 | Cost and planned share halved, doubled | Kill model | over 5% lost | **fail**: cost 1 loses 6.2% at planned share 0.50, bonus 0; cost 2 loses up to 10% |
| A11 | Taking the best perk one at a time | Best of all sets of 3 or 5 boxes, 17 classes | mean 2%, any 10% | holds, worst 0.6% |
| A12 | Do the tests notice faults? | 34 planted faults | under 90% caught | holds, 32 caught (94%) |

Guess of the weakest three was A7/A10, A4 and A9: right on A7/A10 and A9, wrong on A4.

## Fixed
- Two missing tests (bless and curse after a reshuffle in the exact method; ranking per box). Both missed faults are now caught. 123 rules tests pass.
- The build now lists monsters it leaves out and stops if there are more than five; the notes on the page say so.
- The engine comment on the weights gives the measured ranges.

- Found by the review: with "The attack I set up" and several attacks or targets, useful damage was per round but bad draws were counted for one attack only. They are now charged for every attack, with a test. This changed the top pick in 1 of 18 starting-class set-ups the reviewer tried.
- The page's note on how often a -1 and a -2 spoil a kill gives the measured ranges and their condition (bonus 0 to 2, averaged over classes).

## For the owner (answered)
Cost of a Miss: 1, 1/4 or none. Answer: 1/4. Applied, with the notes and README.

## How 1/4 does on the earlier bars
Average value lost at bonus 0 / +1 / +2, worked out by the reviewer:

| Bar | Cost 1/4 | Reading |
|---|---|---|
| A8, 2% | 2.3 / 1.1 / 0.4 | fails at +0 |
| A10, planned share 0.50, 5% | 12.7 / 8.2 / 4.9 | fails, worse than cost 1 (6.2 / 3.1 / 1.7) |
| A9, two attacks a turn, against average damage | 21.0 / 12.9 / 4.9 against 10.2 / 6.9 / 3.6 | fails |
| A9b share, against average damage | 6.2 / 2.5 / 0.7 against 2.5 / 2.0 / 1.7 | fails at +0 and +1 |

So the choice rests on trusting the fights where the player plans (A9c, A9d). The kill model wants a larger cost, the unplanned fights a smaller one. In a fresh run by the reviewer (170 cases per bonus) share lost was 1.1 / 0.1 / 0.1% at 1/4, 0.1 / 0.0 / 0.4% with no bonus and 3.7 / 1.7 / 1.6% at cost 1. No bonus is slightly better at +0, 1/4 slightly better at +2.

## Still weak
1. Fight models are simplified: random attack values, two enemies, no movement, healing or shield 3.
2. Every printed attack counts equally, though players use some cards far more.
3. Effects such as Disarm have no value in the score.

4. Every fight draws from a fresh full deck, and splash or extra damage lands on the same enemy.

## Not tested
Locked classes' perks against printed sheets; the online data download; fights with shield 3 where the player plans.

## Fresh review
Opus 5.6 at low effort, read-only: 6 findings (4 should fix, 2 minor), all applied. It re-solved the two-enemy fight with its own program (largest gap 2e-7), reran the scripts and recomputed the table; no error found in the engine's draw, damage or useful-damage math. The per-attack fix above came after the review and is covered by its own test.

## Runs
`a7.mjs` works out A7. `a1.py` alone says 7 classes differ on printed attacks, because it skips summons on lost cards; `a56.py` has the corrected count (0 differ). Checks on the final build: 124 rules tests, 83 browser checks.
Scripts are in `scripts/` (seeds inside). They take the page path and a clone of the source as arguments.

## Addendum, same day: Attack 1 counts as Attack 2
The owner pointed out that people rarely make a plain Attack 1. Correct: 4 of the Drifter's 8 level 1 attacks were Attack 1, and in the starting classes those cards nearly all carry effects, several targets or loot, while any card can be played as a basic Attack 2. A character's own Attack 1 now counts as Attack 2; summons keep their printed value. The tables above were made before this change.

Build: page sha256 5174b313049d. Rechecks: recount of enemy hit points and 466 perk gains still matches (scripts/a56-after.py); A9d at cost 1/4 loses 1.1 / 0.0 / 0.3% of the share of turns. Drifter, level 1, printed attacks: +3 card 0.095, -1 to +1 0.078, -2 to +0 0.077 (was 0.097, 0.074, 0.059).

## A13 and A14: leaving out low-damage attacks (not adopted)
Average share of enemy turns lost over bonuses 0, 1 and 2, cost 1/4. A14 lets the player play the best two of four drawn attacks.

| Way of counting | A13 (six runs) | A14 (three runs) |
|---|---|---|
| Now, every attack into every shield | 0.5% | 0.5% |
| Only attacks that do 2 or more damage on a +0 | 3.0% | 2.1% |
| The same, but a killing blow for 1 also counts | not run | 2.0% |
| Low-damage attacks at half weight | not run | 1.1% |

All fail the bar (more than 0.3 points worse). They lose at bonus 0 (5.2% against 0.4% in A14) and win slightly at +2. Reason: in A14 the best player still makes such attacks 29 to 32% of the time at bonus 0 (the score assumes 26 to 27%), 8 to 9% at +1 (8 to 10%) and none at +2 (under 0.5%). Limits: every enemy has to be killed by this one character, with no team mates, printed Pierce or movement, so 29 to 32% is probably on the high side.

Also checked: 17 of 308 attack entries have printed Pierce, which the score ignores. Counting it changes the top pick in 3 of 102 cases (17 classes, levels 1, 5 and 9, bonus 0 and 1) and never costs more than 0.001, so it was left out.

## A15: a real hand of cards, and a boost against shielded enemies
The owner pointed out two mistakes. Cards are chosen from a hand and spent until a rest, not drawn, so the A14 fights were wrong for Frosthaven. And players save boosts for tougher enemies. The score now adds +1 to attacks on shielded enemies only (a setting in the main view); the size is a judgement.

Fights: six attack cards mirroring the class's printed attacks, one attack a turn, a spent card back only after a turn of rest, two enemies, best possible play. 17 classes, 2 perk states, levels 1, 3, 5, 7 (136 cases per boost). Average share of saveable enemy turns lost by following the top pick:

| Boost against shields | Score now (cost 1/4) | No bad-draw bonus | Cost 1/2 | Cost 1 | Average damage | Leave out low-damage attacks |
|---|---|---|---|---|---|---|
| none | 1.4% | 0.6% | 3.9% | 5.0% | 3.8% | 7.9% |
| +1 (default) | 0.4% | 1.0% | 0.0% | 0.3% | 6.0% | 0.5% |
| +2 | 0.5% | 0.8% | 0.3% | 0.7% | 4.0% | 0.2% |

Leaving out low-damage attacks: not adopted (no better at +1, much worse with no boost). With +1 the best player makes them 10 to 13% of the time; the score assumes 10 to 11%. Cost 1/2 does slightly better at +1 and +2 and clearly worse with no boost, so 1/4 stays as the choice that is safe in all three; this was a judgement after seeing the results. Limits: no team mates, movement, items as such, or area attacks; the boost is always there against a shield; two enemies at a time.

Build: page sha256 e345943e218c; 125 rules tests and 85 browser checks pass.

A15 follow-up: at +1, cost 1/2 beat 1/4 by 0.35 points, over the 0.3 set beforehand for questioning 1/4. This was put to the owner, who kept 1/4 because a boost is not always there.

## A16: Gloomhaven, first edition, as fresh data (holds)
The A15 fights with Gloomhaven's 17 classes, attack cards and 48 monsters; the score was set on Frosthaven and nothing was re-tuned. Bar: at most 1.0% lost at +1 and less than average damage. 136 cases per boost.

| Boost against shields | Score now (1/4) | No bad-draw bonus | Cost 1/2 | Cost 1 | Average damage | Leave out low-damage attacks |
|---|---|---|---|---|---|---|
| none | 0.24% | 0.97% | 0.15% | 0.97% | 2.34% | 2.04% |
| +1 (default) | 0.37% | 0.69% | 0.21% | 0.77% | 6.56% | 0.65% |
| +2 | 0.45% | 0.65% | 0.39% | 0.53% | 5.39% | 0.42% |

1/2 beats 1/4 by 0.16 points at +1, inside the 0.3 bar, so 1/4 stays. Over both games 1/4 beats no bonus in 5 of 6 set-ups; the exception is Frosthaven with no boost. Same limits as A15. The fights use attacks without advantage, so they do not test the first edition's rolling-card rules; those are covered by the rules tests.

Fresh review (Opus 5.6, low effort, read-only) of the Gloomhaven change: 0 must fix, 2 should fix, 5 minor, no error in rules, odds or perks. Fixed: drawn cards of the hidden game were lost on reload; summon attacks with an element icon were dropped (Frosthaven had none); elite share counted the same way in both games (0.34 instead of 0.32); three texts; attack levels are now checked. The table above is the run on the corrected data; the first run gave 0.35% at +1. The build fails on a summon attack it cannot read.

Build: page sha256 190a5745913a; 167 rules tests, 95 browser checks.

## A17 and A18: teammates, movement, difficulty, and a third game
Settings, bars and program are in preregistration.md and scripts/a17p.mjs. The new program gave the A15/A16 figures when set the same way (level 1, both games). Share of the saveable enemy turns lost by following the score, character levels 1 and 5 together, +1 against shields:

| Setting | Frosthaven | Gloomhaven | Gloomhaven 2e | Average damage, same order |
|---|---|---|---|---|
| plain | 0.68% | 0.41% | 0.24% | 3.91 / 5.17 / 7.53% |
| teammate | 0.48% | **1.07%** | 0.25% | 4.71 / 5.49 / 8.28% |
| 75% reach | 0.87% | 0.38% | 0.24% | 3.55 / 4.52 / 6.63% |
| very hard | **1.21%** | 0.28% | 0.85% | 2.43 / 2.08 / 3.53% |
| all three | 0.99% | 0.42% | 0.73% | 2.35 / 1.48 / 3.28% |
| all three, +2 | 0.14% | 0.10% | 0.00% | 1.13 / 1.70 / 4.20% |

16 of 18 pass the 1.0% bar; the two in bold miss it narrowly. All 18 beat average damage.

The bad-draw cost, averaged over the 18: none 0.54%, 1/4 0.52%, 1/2 0.89%, 1 2.14%. So 1/4 and none are level (1/4 better in 9 of 18), 1/2 is worse by 0.37 points and 1 is clearly worse. This replaces the "5 of 6" statement of A16. No other cost beats 1/4 by 0.3 points, so it stays.

Does the best perk itself change against the plain fights? (cases: classes without perks and with a random mix) teammate 4 of 140, reach 5 of 140, very hard 29 of 140; keeping the old pick gives up 0.05%, 0.02% and 1.29%.

Leaving the page's enemy level at "usual" on very hard loses 1.30% on average over the nine very hard runs, against 0.52% when it is raised by two. The page's own top pick changes in 22 of 208 cases at two levels up, mostly from replacing the -2 to removing two -1 cards.

Limits: the teammate always attacks last, once a round, with a base deck; reach is a coin toss for each enemy, not a map; two enemies at a time; no advantage; two locked second edition classes have no ability cards in the source and use the attacks of the others.

Fresh review (Opus 5.6, low effort, read-only) of the second edition: 1 must fix, 3 should fix, 7 minor. Fixed: one locked class's replace perk took out one card instead of two (the source's replaceCount field; the build now stops on perk fields it does not know, and the table above has that class rerun); perks whose extra attack or self-harm is not counted now say so in the ranking; labels; neutral input names in the page source; the -2 with a shuffle symbol is named. Left as is: attacks that cards grant to allies count among the class's own attacks (largest score change 0.004, no change in order, now in the notes); scenario variants of monsters count as separate monsters, in all three games; a curse that only applies on a kill is listed at its draw chance.

Rules source for the second edition: an unofficial copy of the rulebook (rulespal.com); the official one was not found.

Build: page sha256 25f2975972e5; 196 rules tests, 102 browser checks.
