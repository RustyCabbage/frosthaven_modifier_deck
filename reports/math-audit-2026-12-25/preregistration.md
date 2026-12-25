# Math audit, 25 December 2026: bars set before the runs

Base: local build of 25 Dec 2026, engine.js and page as hashed in the report; perk data commit 6806ccf964. Kind: adversarial review. Ids A1 to A12.
Local rules found: README only (AGPL, spoiler rule: locked classes by symbol name, no perk text). Skill defaults otherwise.

| Id | Question | Attack | Fail when |
|---|---|---|---|
| A1 | Are the decks what the source says? | Second converter in Python from the raw source files; 17 classes, 300 random sets of ticks each | any deck differs |
| A2 | Does the source agree with other published perk lists? | The 6 starting classes against another source | any perk differs |
| A3 | Are the draw odds right? | Independent program, written from the rules without seeing the engine; at least 60 mixed cases | any probability differs by more than 1e-9 (exact) or 4 standard errors (simulated) |
| A4 | Are the rules right? | Each rule traced to the official rulebook or FAQ | a rule contradicts the source |
| A5 | Are enemy hit points right? | Recompute from the raw monster files in Python; list what was left out | any share differs by more than 0.0005, or over 2% of monsters dropped silently |
| A6 | Are useful damage, average and perk gains right? | Second calculation for 17 classes at levels 1, 5, 9 | difference over 1e-6 |
| A7 | Do the weights 1/3, 2/3, 1 describe spoiled kills at the page's default settings? | Recompute at bonus 0 (the default), 1, 2 (rates partly known already) | off by more than 0.10 at the default |
| A8 | Does the score pick good perks on cases it was not chosen on? | Levels 2, 3, 4, 6, 7, 8 and random perk states, same kill model, planned share 0.25 | best pick less often than the old rule, or average value lost over 2% |
| A9 | Does the score hold under a different model of a fight? | Expected enemy turns before death, worked out exactly from full hit points with no "planned kills" share. Rivals: average damage, useful damage only | score loses more than either rival |
| A10 | Do picks depend on the cost of 1? | Cost at 0.5 and 2; planned share 0.10 and 0.50 | average value lost over 5% |
| A11 | Is "best next perk" short-sighted? | Greedy against the best set of 3 and 5 boxes, starting classes and locked | average shortfall over 2% of the possible gain, or any over 10% |
| A12 | Would the tests notice broken math? | At least 25 deliberate faults in the engine | under 90% caught |

Guess of the weakest three: A7/A10 (weights and cost), A4 (rolling cards with advantage), A9 (the score as a whole).
Out of scope: page looks, performance, whether effects such as Disarm are worth more than damage.

## Added after A9 failed (new questions, written before their runs)

A9 as registered: FAIL. The score lost more than average damage at every bonus. Suspected weakness of the test itself: Attack 1 into shield 3 takes very many turns and dominates a plain average.

| Id | Question | Attack | Reading |
|---|---|---|---|
| A9b | Does A9 still fail when no enemy type dominates? | Same model; each enemy's saving as a share of its own turns, and again only on shields below the attack mix's middle value | fail when the score loses more than average damage |
| A9c | Does it still fail when the player plans? | Two enemies, two attacks a turn drawn from the printed values, each aimed by the best possible policy (worked out exactly), enemies act after every turn | same; also list which cost from 0 to 2 loses least |
| A9d | Is a Miss cost of 1/4 (chosen from A9b and A9c) good on data that did not suggest it? | A9c again on levels 2, 4, 6, 7, new random perk states, bonuses 0, 1, 2 | fail when it loses over 2% of the share of turns, or more than average damage, at any bonus |

## Added at the owner's request: only sensible attacks (written before the run)
| A13 | Does leaving out attacks no sensible player makes improve the picks? | Planned fights of A9d (levels 2, 4, 6, 7) and A9c (1, 3, 5), bonuses 0 to 2, cost 1/4. Rule 1: only attacks that do at least 2 damage on a +0 after shield. Rule 2: rule 1, and no attack that would overkill by 2 or more on a +0 | a rule is worse when its average share lost, over the six runs, is higher than now by more than 0.3 points. Prefer the simpler rule unless rule 2 is better by more than 0.3 |

A13 result: both rules FAIL (average share lost 3.0 and 2.9 against 0.5 now). Objection to the test: the player could not choose cards. New test, written before its run:
| A14 | Same question when the player also chooses cards | Each turn four attack values are drawn and the best two are played, in the best order, at the best targets. Rule 3: leave out attacks that do under 2 damage on a +0 unless that kills. Rule 4: count those at half. Levels 1 to 7, bonuses 0 to 2 | as A13. Also report-only: the share of attacks the best player makes that do under 2 damage on a +0 without killing, against the share the score assumes now |

A14 result: all rules FAIL. Its fights were wrong for Frosthaven: attack values were drawn at random each turn. Owner's correction: cards are chosen from a hand and spent until a rest. Written before its run:
| A15 | A14 again with a real hand | Six attack cards that mirror the class's printed attacks up to the level. One attack a turn, chosen freely from the cards left, at the best target; a spent card comes back only after a rest, which costs a turn without an attack. Two enemies, shields 0 to 2, levels 1, 3, 5, 7. Judged at the new default bonus of +1, with 0 and 2 shown | the rule is adopted if its average share lost at +1 is lower than now by more than 0.3 points; the cost of 1/4 is questioned if another cost from 0 to 1 is better by more than 0.3 at +1 |

A15 amended before any result was seen: the owner clarified that the +1 is for tougher enemies, not every attack. The first run was stopped with no output. The boost now applies only against shielded enemies, in the score and in the fights. Main case +1, with 0 and +2 shown. Same bars.

## Gloomhaven, first edition, as fresh data (written before the run)
| A16 | Does the score, set on Frosthaven, also pick well in Gloomhaven? | The A15 fights (hand of six, one attack a turn, two enemies) with the 17 Gloomhaven classes, their attacks and monsters, 68% normal and 32% elite. Levels 1, 3, 5, 7; boost against shields 0, 1, 2; nothing re-tuned | holds if at +1 the average share lost is at most 1.0% and lower than for average damage. 1/4 is questioned if a cost from 0 to 1 is better by more than 0.3 points at +1 |

## Teammates, movement and difficulty (asked by the owner; written before the run)
| A17 | Do the picks still hold with a teammate, limited reach and tougher enemies? | A15/A16 fights, now with shields 0 to 3. Teammate: after your attack, one attack from the base deck with an average printed value, at the best target. Reach: each living enemy can be reached with 75% chance each turn; if none, no attack and no card spent. Very hard: monsters two levels above usual, score measured at that level. Both games, character levels 1 and 5, boost +1; the last setting (all three) also at +2 | holds in a setting if the average share lost is at most 1.0% and below average damage. 1/4 is questioned if another cost is better by more than 0.3 points averaged over the settings. Report only: loss when the enemy level is left at usual on very hard |
Check of the new program first: with no teammate, full reach and shields 0 to 2 it must give the A16 figures.

## Gloomhaven, second edition (asked by the owner; written before the run)
| A18 | Does the same score hold on a third game's data? | The six A17 settings with the second edition's 18 classes, attack cards and 61 monsters, nothing re-tuned | same bars as A17 |
