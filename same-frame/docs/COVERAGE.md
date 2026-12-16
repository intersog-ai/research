# Coverage of the TypeScript core by the golden runs

Runs g01 to g30 except g22. g22 is the long run, and it repeats the paths of g07. Measured with c8 (V8 coverage) on Nov 28, 2026. Line coverage counts executable lines. Function coverage counts every function, including the UI no-ops that the core never calls.

**Total: 80.2% of lines (7,026 of 8,760), 88.47% of branches, 60.94% of functions.**

| Module | Lines | Functions | Covered/total lines |
|---|---|---|---|
| ani.ts | 100% | 88.88% | 20/20 |
| budget.ts | 63.22% | 41.93% | 153/242 |
| cint.ts | 93.75% | 62.5% | 15/16 |
| con.ts | 87.67% | 62.5% | 505/576 |
| consts.ts | 100% | 72.79% | 261/261 |
| disast.ts | 88.3% | 61.53% | 219/248 |
| eval.ts | 98.83% | 67.85% | 254/257 |
| fileio.ts | 66.33% | 39.62% | 329/496 |
| gen.ts | 65.58% | 48.07% | 364/555 |
| harness.ts | 100% | 88.23% | 68/68 |
| init.ts | 100% | 100% | 83/83 |
| msg.ts | 62.96% | 55.17% | 221/351 |
| power.ts | 89.44% | 70% | 144/161 |
| rand.ts | 100% | 100% | 10/10 |
| scan.ts | 89.34% | 70.58% | 394/441 |
| sim.ts | 96.09% | 66.66% | 1059/1102 |
| sprite.ts | 74.78% | 53.84% | 973/1301 |
| state.ts | 99.56% | 100% | 230/231 |
| stubs.ts | 98.48% | 80.32% | 65/66 |
| tool.ts | 60.85% | 30.7% | 852/1400 |
| traf.ts | 93.22% | 64.28% | 220/236 |
| wstubs.ts | 47.95% | 35.48% | 47/98 |
| zone.ts | 99.81% | 64.06% | 540/541 |

## Main gaps and why

The runs do not cover these paths:

| Module | Not covered | Why |
|---|---|---|
| fileio.ts | `saveFile` | The runs never save a city. |
| tool.ts | Network tool | The runs never select it. |
| tool.ts | Chalk and eraser tools | They are UI only. |
| tool.ts | Drag logic | Tools are applied tile by tile. |
| gen.ts | Island branch of the terrain generator | It runs on about 10% of seeds, and the three generated maps did not hit it. |
| msg.ts | Message text and expiry | They are UI paths, partly timed by the wall clock. |
| sprite.ts and disast.ts | Some disaster paths | No run triggers them. |
| budget.ts and wstubs.ts | Budget window and Tcl command handlers | They are UI. |

The full HTML report is in this folder (index.html).

