# R1 findings: what the agents found in 1989 code

R1 Legacy Track, Run 1. Target: the simulation core of Micropolis, the open-source release of the 1989 city simulator (upstream commit c98f6b0). Work done Nov 27 to 28, 2026.

Each finding below is either measured, with a way to repeat it, or marked as not verified.

## Headline numbers

| Measure | Value |
|---|---|
| C ported (sim core, tools, sprites, budget, terrain, file I/O, tile animation, headers) | 11,401 lines |
| TypeScript written by 5 agents running in parallel | 8,076 lines |
| TypeScript scaffold written by the orchestrator (state, constants, harness) | 651 lines |
| Agent run time, measured | 3.4 to 5.7 minutes for four agents; about 14 minutes for the fifth, which also ran the comparisons (file timestamps) |
| Agent run time, as the agents reported it in their notes | 20 to 35 minutes each |
| Launch to last module written | about 8 minutes (17:27 to 17:35 BC, file timestamps) |
| Golden runs against the C oracle | 30 runs, 200,830 frames |
| Divergent frames | 0 |
| Coverage of the TS core by the golden runs | 80.2% of lines, 88.5% of branches (COVERAGE.md) |

The agents overstated their own working time by 2.5 to 7 times. The measured durations come from the agent runtime. The reported ones come from the agents' notes in docs/agent-notes. Use measured time only.

## F5 (from the freeze step): the random generator is seeded from the wall clock

`InitWillStuff()` and the end of `GenerateMap()` call `RandomlySeedRand()`. That function mixes `gettimeofday()` into the seed. The same city never runs the same way twice.

The fix used for the oracle and for the TypeScript twin is patch P-F5: seed from a pinned value with the same mixing (`pinned ^ sim_rand()`). After that, three runs of the same input gave identical output (md5 checked).

## F8: the renderer writes into the simulation, and it changes how cities grow

In the original game, the editor view's redraw calls `animateTiles()` (g_ani.c). That function rewrites every animated tile in the simulation's own `Map` array to its next frame. So the simulation state depends on whether a city view is open and how often it redraws.

Measured with the oracle, disasters on, 4,800 frames, with and without one animation step per frame:

| City | First frame where the simulation differs | Population at frame 4,800 (animation on / off) |
|---|---|---|
| Sample city 8 (badnews.cty) | 12 | 86,620 / 58,560 |
| Sample city 1 (kyoto.cty) | 4,099 | 70,700 / 70,180 |
| Sample city 6 (yokohama.cty) | none | 38,200 / 38,200 |

**Mechanism, isolated by animating one tile range at a time:**
- Only the fire tiles (56 to 63) cause the difference. Animating traffic (80 to 207) or buildings (208 and up) changed nothing in 400 frames.
- The pollution function `GetPValue()` in s_scan.c tests `if (loc > FIREBASE) return 90;`. FIREBASE is 56, so tile 56 itself skips that line and falls through to `if (loc >= RADTILE) return 255;`. A fire tile on frame 0 counts as radioactive pollution, 255. Frames 57 to 63 count as fire, 90.
- Spreading fires and sprite fires are placed as `FIRE + (Rand16() & 3)`, so one in four starts on tile 56. Disaster fires (s_disast.c) use `& 7`, so one in eight starts there. Without animation a tile that starts on 56 stays there, at 255. With animation it cycles, and pollution, land value and growth follow.

**Consequence for any port:** "equivalent to the original" needs a stated renderer model. R1 has two: no animation (most golden runs) and one animation step per simulation frame (runs g15, g16 and g20). The TypeScript core matches the C code under both.

**How to repeat:** `ANIM=1 DISASTERS=1 ./oracle/oracle load cities/badnews.cty 1 4800` against the same command without `ANIM=1`. To animate one range only, add `ANIMLO=56 ANIMHI=63`.

## F9: a second city in the same process inherits state from the first

When golden runs execute one after another in one process, the TypeScript twin diverges from run 2 onward at frame 0. Some maps (for example the commercial rate map, ComRate) keep values from the previous city, because no init path clears them.

The TypeScript twin keeps the C globals and the C init order, so the C game very likely does the same when a player starts a new city without restarting. **Not verified in C yet.** Every golden run uses a fresh process for both the oracle and the twin.

## F10: 64-bit builds read city files correctly

The concern: QUAD is `long` on 64-bit Linux, and `loadFile()` reads 32-bit values through a QUAD pointer.

Tested: a 64-bit build (`QUAD` = 8 bytes), a 32-bit-QUAD build (`-DOSF1`) and an -O2 build. All three produced identical output on two shipped cities over 3,000 frames.

## F11: bugs kept on purpose, because they are behaviour

The agents transliterated these and documented them. They did not fix them, because fixing would break equivalence. Details and line references are in docs/agent-notes.

**Reads past the end of an array**
- `VoteProblems()` reads `ProblemTable[10]` of a 10-element array. In the oracle binary that slot is zero padding, so the TypeScript port uses 0 and still makes the extra `Rand(300)` call.
- `doZoneStatus()` reads one element past its table. This only affects UI text.

**Logic that never runs, or runs twice**
- `MakeMonster()`: `if (!done == 0)` inverts the intended test. The monster is placed twice and ends at (60, 50).
- `GetDir()`: one branch can never run, because `(dispY<<1) < dispY` is false for every non-negative value.
- `loadFile()`: the budget percentages are computed twice, the second time without the byte swap. `InitFundingLevel()` then resets them to 1.0, so neither result is used.

**Values taken from the wrong place**
- `TestForCond()` (power) checks the global `CChr9` instead of the tile it is testing.
- `DoNilPower()` and `ZonePlop()` call `SetZPower()` without refreshing `CChr9`.
- The airplane logic reads a distance value that can be stale, or left over from another sprite.
- The ship crash test looks at the last tile examined during direction search, not the tile under the ship.

**Off by one or bounds**
- `MakeMeltdown()` skips the last row and column of the map.
- `OFireZone()` marks a 5x5 area for 4x4 zones, and has no bounds check.

**Values that wrap**
- Traffic density above 240 wraps when stored back into a byte (290 becomes 34).
- `GetAssValue()` multiplies by 1,000 in 32-bit arithmetic and can wrap.

## F12: float precision is mixed, and the agents checked it against the binary

The C code mixes `float` and `double`. JavaScript has only doubles. The agents read the oracle's object code (gcc 13.3, x86-64 SSE) and matched each operation:

| Function | Precision |
|---|---|
| Budget | single precision throughout, so every result goes through `Math.fround` |
| `SetValves` | `Births` (`* .02`) and `IntMarket` (`/ 3.7`) in double, then rounded to float |
| `UpdateFundEffects` | `* 32.0` and `* 1000.0` in double, before the float-to-short truncation |
| `GetScore` | the `.85` and `/10000.1` factors in double, the score steps in float |

## What R1 did not cover

Coverage gaps are listed in COVERAGE.md. They include:
- the island terrain branch;
- the network tool;
- the chalk and eraser tools (UI only);
- `saveFile` percentages;
- the tool drag maths;
- message expiry, which runs on wall-clock time and is UI only.

The web app uses these paths, but the oracle has not checked them.
