# eval-msg-disast-budget: notes

## Files ported (TS line counts)
| C source | TS file | lines |
|---|---|---|
| s_eval.c (344) | src/core/eval.ts | 254 |
| s_msg.c (448) | src/core/msg.ts | 348 |
| s_disast.c (321) | src/core/disast.ts | 245 |
| w_budget.c (349) | src/core/budget.ts | 239 |
| w_stubs.c (198) | src/core/wstubs.ts | 95 |
| s_alloc.c (209) | src/core/alloc.ts | 36 |
| s_init.c (154) | src/core/init.ts | 80 |

All functions in SYMBOLS.md for these modules are exported. `tsc --noEmit` shows no errors in these files
(remaining errors are "Cannot find module" for gen/fileio/tool/zone, owned by others).
Not run end to end against the golden runs: gen.ts, fileio.ts, tool.ts and zone.ts did not exist yet.

Time: about 25 minutes, including reading the oracle objects.

## How I checked float semantics
The oracle is x86-64, gcc 13.3, SSE math (FLT_EVAL_METHOD 0). I disassembled `oracle/obj/s_eval.o` and
`oracle/obj/w_budget.o` and matched each conversion:
- `DoBudgetNow`: `(int)(((float)Fund) * percent)` is `cvtsi2ss, mulss, cvttss2si`, so `ftoi(f32(f32(Fund) * pct))`.
  The percent recomputations are `cvtsi2ss, cvtsi2ss, divss`, so `f32(f32(y) / f32(Fund))`.
- `GetUnemployment`: `cvtsi2ss / divss`, then `subss` (r - 1), `mulss` (*255), `cvttss2si`, stored to short (`s16`).
- `AverageTrf`: `idiv`, then `cvtsi2sd`, `mulsd 2.4`, `cvttsd2si` (double).
- `GetScore`: every `z * .85` and `z * (.9 + Effect/10000.1)` is in double (`cvtsi2sd/divsd/addsd/mulsd/cvttsd2si`).
  `SM = ((float)d/CityPop) + 1.0` is emitted as `divss` + `addss`: gcc narrowed the `+ 1.0` to float. That gives the
  same result as a double add followed by rounding to float (a float plus 1.0 is exact in double), so
  `f32(q + 1.0)` is right. `.95 + (...)` stays in double (`cvtss2sd, addsd, cvtsd2ss`), so `f32(0.95 + q)`.
  `z = z * SM` is `cvtsi2ss, mulss, cvttss2si`, so `ftoi(f32(f32(z) * SM))`.
- `ProblemTable[2] = LVAverage * .7` is double, then truncated to short.
- msg.ts case 32: `(PwrdZCnt / TM) < .7` is a float quotient promoted to double for the compare, so
  `f32(PwrdZCnt / TM) < 0.7`.
- `ftoi` (`Math.trunc | 0`) matches `cvttss2si` / `cvttsd2si` only inside int32 range. Out of range, x86 gives
  0x80000000 and `|0` wraps. No reachable value here gets near 2^31.

## C quirks and bugs kept
- **VoteProblems out-of-bounds read.** `x` goes up to PROBNUM (10) because the reset test is `x > PROBNUM`, so the C
  code reads `ProblemTable[10]` and could increment `ProblemVotes[10]`. I checked `nm oracle`: ProblemTable is at
  0x279a0 and ProblemTaken at 0x279c0, so ProblemTable[10] (0x279b4) is alignment padding in .bss and is always 0.
  `Rand(300) < 0` is never true, so ProblemVotes[10] (0x279f4, padding before ProblemOrder at 0x279f8) is never
  written. The TS code reads `x < PROBNUM ? ProblemTable[x] : 0` and still draws Rand(300) every pass. This depends
  on the oracle's link layout. A binary with a different layout could behave differently.
- DoProblems: `ThisProb` is uninitialized in C. It is only read when `Max != 0`, and then it has been set. TS starts it at 0.
- DoDisasters: `Rand(8)` returns 0..8 (Rand does `range++`). Case 8 shares the monster branch. Kept.
- MakeMeltdown scans only `x < WORLD_X-1` and `y < WORLD_Y-1`, so the last column and row are skipped. Kept.
- InitWillStuff clears `FireRate` twice and never clears `FireStMap`. Kept.
- GetAssValue: `z * 1000` can overflow a 32-bit QUAD. Ported with `Math.imul` (wraps, which is what gcc does at -O0).
- DoPopNum / CheckGrowth use `8L`/`20L` (64-bit long) and store to a 32-bit QUAD. The largest possible value
  (about 11.1M) fits, so `i32` is exact.
- Short wraps: GetFire `z = FirePop*5` and GetUnemployment `b = (ComPop+IndPop)<<3` go through `s16` before
  the compare, as in C. `ProblemTable[3] = CityTax*10` wraps in the Int16Array.
- DoBudgetNow `goto noMoney`: a labeled `for(;;)` loop with `continue noMoney`. The goto only fires when autoBudget
  is set and the money is short. It clears autoBudget, so the loop runs at most twice.

## Decisions and uncertainties
- **doMessage / TickCount.** TickCount (stubs.ts) returns 0. It only decides when a positive MesNum expires
  (`TickCount() - LastMesTime > 1800`). The Rand(5) calls for message 12 happen only on the `firstTime` path, which
  does not depend on TickCount, so the random stream does not depend on wall-clock time. Message expiry differs
  from a real-time run, but doMessage is called only from w_update.c (UI), which the oracle does not drive.
- **ShowBudgetWindowAndStartWaiting** calls `Eval` and `Pause`, which are no-ops in stubs.ts, as in the oracle.
  It does not wait. With autoBudget=0 and fromMenu=0 the C code goes straight on to apply the spend, and so does
  the TS code.
- **DropFireBombs** is `Eval("DropFireBombs")` only. In the real game Tcl calls FireBomb back. Headless, both the
  oracle and the TS port do nothing, so the Hamburg scenario drops no bombs.
- **GameStarted case -2**: `LoadCity(StartupName)` needs a file path. The TS LoadCity takes bytes, so headless this
  case takes the C failure path and falls through to -1. `Startup` and `StartupName` are w_main.c globals that are
  not in G. I added them as module-level `let`s in wstubs.ts with a `setStartup` setter. The oracle has Startup = 0.
- **InitGame**: `heat_steps` is not in G, so I skipped it (it only feeds the heat toy in w_sim, not sim state).
- **ReallyQuit**: `sim_exit` is a no-op (the oracle stub would exit the process).
- **ResetMapState / ResetEditorState**: no-ops. They only touch view structs. The oracle has `sim == NULL`, so
  calling them there would crash. The harness never calls them.
- **initMapArrays**: state.ts preallocates everything. I kept the calloc zeroing: every array except Map is zeroed
  on each call, and Map is zeroed only on the first call (C allocates `mapPtr` only while it is NULL).
- The Really* draw functions build their Tcl strings and pass them to `Eval`, which reaches only the optional UI
  hook. `cashFlow` is a short, so it goes through `s16`.
- Out-params / return types: C functions with implicit `int` return a number (0 when C falls off the end).
- `SendMesAt` takes `short` x and y in C. The TS version applies `s16` to them.

## Shared files
No changes to shared files.
