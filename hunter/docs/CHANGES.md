# What we changed compared with the 1993 original

Game: "Can you beat AI?", version of Dec 22, 2026. Map 1, 35 game steps a second, as in the original.
Goal: the player should win or lose on reactions and tactics, not on quirks of a 1993 engine.

All changes sit behind switches. With the switches off, our port still matches the original step by step in 43 of 44 reference runs; the one exception (one leftover memory field in run g29) was there before these changes.

## Movement (the player)
| | 1993 original | Now |
|---|---|---|
| Time to 90% of top speed | 0.67 s | 0.14 s |
| Sliding after you let go | about 160 units, 0.8 s | about 20 units, 0.14 s |
| Speed kept per step with no key held | 91% | 55% |
| Top speed straight ahead | 16.7 units a step | the same |
| Running forward and sideways together | 28% faster than straight | the same speed in every direction |
| Caught on an edge although a way past was free | 6.5% of movement | 0.6% |
| Steering in the air | none | slight |
| View bob | full | a quarter |

How: speed now moves towards what the keys ask for, instead of building up against friction. A step is split into moves of at most 6 units. A blocked move turns along the wall by the smallest free angle.

## Turning and aiming (the player)
| | 1993 original | Now |
|---|---|---|
| Turning | steps of 1.4 degrees | exact mouse direction |
| Up and down | no vertical look | look and shoot up to 69 degrees up or down |
| Where a shot starts | below eye level | at the eye, under the crosshair |
| Vertical auto-aim | always; also looks 5.6 degrees to each side | only when the crosshair is already within about 6 degrees of the target's height |
| Mouse acceleration | from the system | off where the browser allows it; false jumps dropped |

## Doors
In the original, using an open door closes it, so a second press shuts it in your face. Now use only opens a door or keeps it open. It closes by itself.

## Shooting
| | 1993 original | Now |
|---|---|---|
| Click to shot, pistol | 5 steps (143 ms) | 1 step (29 ms) |
| Click to shot, shotgun | 4 steps (114 ms) | 1 step (29 ms) |
| Rate of fire | pistol 14 steps, shotgun 37 | the same |
| Changing weapon | 31 steps (0.89 s) | 11 steps (0.31 s) |
| Very short click | can be missed | always counts |
| Shots passing through a body on a map block border | possible | fixed, for the hunter too |

## The hunter and the rounds (not in the original)
- One hunter (two from round 4) hunts you. Code moves and aims him. After a round you win, Claude reads how you moved and writes the next plan.
- Claude also wrote and tuned part of how he behaves. In our test of 100 games with a scripted player, one simple rule did as well as Claude.
- If he has not seen you for 14 seconds, he learns where you are and comes for you.
- Levels:

| | Easy | Fair | Hard |
|---|---|---|---|
| He reacts in | 0.91 s | 0.63 s | 0.29 s |
| His aim is off by up to | 28 degrees | 22 degrees | 7 degrees |
| His sidestep in a gunfight, share of full speed | 60% | 65% | 100% |
| Damage of his shots | 40% | 50% | 60% |
| Downs to win | 2 | 3 | 3 |
| Health back per down | 30 | 40 | 25 |

- You start with a shotgun, 100 bullets, 50 shells and 100 armor. A weapon you already own gives its ammo.
- The exit switch is locked: this game has no next level.
- When he runs after you he has the same top speed as you, 16.6 units a step, on every level. In a gunfight on Easy and Fair he sidesteps slower.
- He finds his way around walls and corners: his map no longer runs routes through thin walls, and in a duel he checks the floor before he steps. With a key held and out of the player's sight, he stood still 40% to 43% of the time before and 3% to 5% now, mostly waiting for a door (test bot games, Easy and Fair).

## Live orders from Claude (not in the original)
Every 6 seconds Claude gets the state of the fight as numbers and gives the hunter and the awake monsters a role: advance, rush, flank, take cover, back off or hold. An answer takes 1.4 to 3 seconds. Orders change where they go, never how well they aim or how fast they move.

First test, 40 rounds each on Fair before it was eased, the same rounds, the stronger test bot:
| | Rounds won by the player | Middle survival time | Damage to the player per minute |
|---|---|---|---|
| Built-in rules only | 5 | 24 s | 325 |
| Claude's orders, first instructions (270 orders, 1.9 s on average) | 7 | 35 s | 199 |
| Scripted: hunter fights in sight, rushes out of sight | 5 | 19 s | 400 |
| The same, monsters hold in sight and flank out of sight | 2 | 18 s | 405 |
| Scripted: hunter flanks, backs off under 30 hp | 7 | 34 s | 186 |

So the first version of Claude's orders made the game easier for the bot, because detours take the hunter out of the fight. The instructions were rewritten after this; the new ones are not measured yet. No claim that Claude's live orders make the game harder.

## Score (not in the original)
| | Points |
|---|---|
| Putting the hunter down | 100 |
| Winning the round | 200 |
| Each second under two minutes, in a won round | 1 |

Easy counts once, Fair three times, Hard eight times. From round 4 there are two hunters and everything counts one and a half times. The level factors are our choice, based on how often the stronger test bot wins round 1 (28, 14 and 0 of 30). One board for all levels. The server works the score out itself from downs and seconds.

## Not changed
- 35 steps a second; the picture is smoothed in between and runs up to one step (29 ms) behind.
- Random damage, shotgun spread, items, map.
- The monsters' own rules. Easy and Fair use the original's normal set (23 monsters), Hard its largest set (39). On Fair and Hard the original's own "fast monsters" switch is on: they attack more often and their shots fly faster.
- The hunter turns in steps of 1.4 degrees, as in 1993. His movement, shot delay and weapon change follow the same new rules as the player's.

## How the numbers were made
Edges, speeds, shot delays and weapon change: the same script on both versions, in the same build. "Caught on an edge" means a key is held, there is hardly any movement, and a move at 20 to 65 degrees to either side is free; 300 random walks of one second. Acceleration and sliding: calculated from the formulas for free ground. Difficulty was set with two test bots, 30 games per level: the weaker one wins round 1 in 15 of 30 on Easy; the stronger one in 28 of 30 on Easy, 14 of 30 on Fair and 0 of 30 on Hard (Easy and Fair eased on Dec 22, 22:40, after a person played: the hunter moved too fast and shot too precisely). Those are bots, not people. Correction, Dec 22 17:20: earlier bot win rates (for example 20 of 40 on Easy) were wrong, because the test script let rounds advance between games.
