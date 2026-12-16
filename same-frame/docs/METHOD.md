# Method: how R1 rewrote 1989 C into TypeScript and proved it equal

The Legacy Track pattern has four steps: freeze, build an oracle, let agents port, and compare every frame. R1 applies it to the simulation core of Micropolis (upstream commit c98f6b0, GPLv3 with additional terms).

## 1. Freeze

- The original builds unchanged on a frozen 32-bit toolchain (Docker image `intersog/r1-freeze-base:trusty-i386`, done Nov 25).
- On a modern toolchain it needs two build patches. Both are about the UI.
- The UI (Tcl/Tk, X11) is out of scope. The sim core is the target:

| Part | Files |
|---|---|
| Simulation | `s_*.c` |
| Tools, sprites, budget, road connection, stubs | `w_tool.c`, `w_sprite.c`, `w_budget.c`, `w_con.c`, `w_stubs.c` |
| Random generator | `rand.c` |
| Tile animation | `g_ani.c` |

## 2. Oracle

`oracle/` builds the original C files headless and links them against small stubs.

- **Changes to the original sources:** none, except two preprocessor flags:
  - `-DOSF1` sets the 32-bit `QUAD` of the original platform.
  - `-DRandomlySeedRand=RandomlySeedRand_wallclock` lets `stubs.c` supply the pinned-seed version (patch P-F5).
- **Stubs:** every Tcl, Tk and X11 call becomes a no-op. The few stubs that change simulation state (`setSpeed`, `ChangeCensus`, `InitGraphMax`) copy the original bodies.
- **Harness, `oracle/main.c`:**
  - Modes: generate terrain (`gen`), load a city (`load`) or load a scenario (`scen`).
  - It can replay a tool script (`<frame> <tool> <x> <y>`).
  - It runs `SimFrame(); MoveObjects();` once per frame, then optionally `animateTiles()`.
  - After every frame it prints one JSON line of scalars and FNV-1a hashes.
  - `FULL=<frame>` writes a full raw dump for debugging.
- **Determinism:** the same input gives the same output across runs, across `-O0` and `-O2`, and across 32-bit and 64-bit `QUAD`.

## 3. Golden runs

`golden/runs.txt` defines 30 runs. Each file holds one JSON line per frame.

| Runs | What they cover |
|---|---|
| g01 to g08 | Eight shipped cities, 4,800 frames each |
| g09 to g11 | Three generated maps, 800 frames each |
| g12 | A generated map plus 413 scripted tool actions, 9,600 frames |
| g13, g14 | Disasters on |
| g15, g16 | Disasters and tile animation on |
| g17 to g21 | 500 random tool actions each, disasters on |
| g22 | 48,000 frames, about 3,000 simulated months |
| g23 to g30 | The eight scenario files |

`golden/make_golden.sh` rebuilds all of them from the oracle in about a minute. `golden/manifest.txt` holds the MD5 of each.

## 4. Agents

**Shared scaffold.** The orchestrator wrote this before any agent started, so all five agents worked against one state model:

| File | Purpose |
|---|---|
| `consts.ts` | every `#define` from sim.h, generated |
| `state.ts` | every file-scope C global in one object `G`, with typed arrays in C memory order |
| `cint.ts` | C integer and float helpers |
| `rand.ts` | the generator |
| `stubs.ts` | UI no-ops |
| `harness.ts` | the TypeScript twin of `oracle/main.c` |
| `ani.ts` | tile animation |

**Agents.** Five ran in parallel, one group of C files each. All five received the same brief (`ts/PORTING.md`). Its rule 1 is "transliterate, do not redesign": keep the function names, the statement order and the bugs.

| Agent | C files | TypeScript modules |
|---|---|---|
| sim-zone | s_sim.c, s_zone.c | sim.ts, zone.ts |
| scan-power-traf | s_scan.c, s_power.c, s_traf.c | scan.ts, power.ts, traf.ts |
| eval-msg-disast-budget | s_eval.c, s_msg.c, s_disast.c, w_budget.c, w_stubs.c, s_alloc.c, s_init.c | eval, msg, disast, budget, wstubs, alloc, init |
| sprite | w_sprite.c | sprite.ts |
| tool-con-gen-fileio | w_tool.c, w_con.c, s_gen.c, s_fileio.c | tool, con, gen, fileio |

Each agent wrote a notes file (docs/agent-notes) covering the bugs it kept, where it was unsure, and how it checked float behaviour against the oracle's object code.

## 5. Compare

`ts/src/compare.ts <run>` runs the TypeScript core with the same inputs and compares every line. When all modules were first put together, the 16 golden runs that existed then all matched. Fourteen more were added afterwards to widen coverage: random tool actions, a long run and the scenarios. They matched too. Full table: EQUIVALENCE.md.

## 6. Web app

`web/` is new code: a canvas renderer, input handling and panels. The core underneath is the verified TypeScript.

- The app calls `SimFrame(); MoveObjects(); animateTiles();` every 50 ms. That is the original's loop with one animation step per frame, the same model as runs g15, g16 and g20.
- Tile and sprite art are converted from the upstream XPM images (GPLv3).

## Limits

- Equivalence holds for the inputs tested. It is not a proof for all inputs. Coverage of the TypeScript core is reported in COVERAGE.md, gaps included.
- The UI layer of the original (Tcl/Tk) was not ported. The web front end is a new design.
- Message timing in the original runs on the wall clock and is not part of the comparison.
