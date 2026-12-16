# tool-con-gen-fileio: notes

## Files ported
| C source | TS module | C lines | TS lines |
|---|---|---|---|
| w_tool.c | src/core/tool.ts | 1695 | 1397 |
| w_con.c | src/core/con.ts | 646 | 573 |
| s_gen.c | src/core/gen.ts | 643 | 552 |
| s_fileio.c | src/core/fileio.ts | 604 | 493 |

Time taken: about 35 minutes, including reading the sources, writing the files, tsc, and running the golden comparison.

All symbols that SYMBOLS.md lists for tool, con, gen and fileio are exported under their C names. There are a few extra exports: the tables `CostOf`, `toolSize`, `toolOffset`, `toolColors`, `_RoadTable`, `_RailTable` and `_WireTable`; the `SimView` and `Ink` types; `CityFileName` with `_clearCityFileName()`; `ScenarioFiles`; and the `CFile` type.

## Verification
- `npx tsc --noEmit -p .` reports 0 errors in the whole project, now that every module exists.
- Running `npx tsx src/compare.ts <id>` one run at a time, all 16 golden runs MATCH over their full frame counts. That covers g01-g16: 8 loaded cities, 3 generated maps, genbuild with tools (g12, 9601 frames), disaster runs and anim runs.
- **`compare.ts all` diverges from g02 onward at frame 0.** The cause is state that carries over from one run to the next inside a single process. ComRate (`crate`) differs even on generated maps whose map and rng hashes match. This is a harness or init problem, not one in these four files: no init path resets G fully between runs. Whoever owns harness/compare should either reset G between runs or run one process per run.
- Ad hoc checks:
  - load kyoto.cty, then saveFile(). The only differences in the history and MiscHis area are MiscHis[57] (SimSpeed, which the harness forces to 3). The other differences are Map tiles changed by DoSimInit.
  - Reloading the saved bytes gives back an identical Map.
  - All 20 tool states via do_tool with view `null` and `{}`, plus setWandState(null), DoTool(null/{}) and ToolDrag: no crashes.
  - LoadScenario(2, bytes of snro.222) works.

## C quirks kept
- **GenerateMap island path**: when `CreateIsland < 0 && Rand(100) < 10`, it calls MakeIsland() and returns *before* RandomlySeedRand(). Kept.
- **SmoothRiver / SmoothTrees** declare local `MapX`/`MapY` that shadow the globals. The port uses locals too, so the globals G.MapX and G.MapY are left untouched there.
- **SmoothWater** `goto edge` jumps into the body of the fourth `if`. Ported as an `edge` flag that skips the remaining tests; the tests have no side effects. SmoothWater is not called by generation, only exported.
- **_load_file** checks the Map read with `< 0`, which is never true, so a failed Map read is ignored. The 99120 and 219120 file sizes are accepted, and only the first 27120 bytes are read.
- **loadFile percents**: they are computed twice. The second computation skips HALF_SWAP_LONGS and reads `*(QUAD*)(MiscHis+58)` little-endian: `MiscHis[58]` is the low half and `[59] << 16` the high half. The result is divided by 65536.0 and stored as a float. This reproduces the x86 result (1.0 in the file becomes 1/65536). InitFundingLevel() then resets all three percents to 1.0, so the quirk has no effect on state.
- **64-bit `long`**: the oracle is x86-64, so `long l` is 64 bits. HALF_SWAP_LONGS masks with `0xffff0000`, an unsigned int, so the result is non-negative in [0, 2^32). SetFunds(int) and `CityTime = l` (QUAD) then truncate it to int32; the port uses `i32`. The result is the same as on a 32-bit build. The first, overwritten percent computation divides the unsigned value.
- **LoadScenario** ignores the return value of `_load_file`. Funds and CityTime come from the switch, not from MiscHis.
- **LoadCity name**: uses rindex('.') first, then rindex('/'). For example, `./foo` without an extension becomes `""`. Kept in `cityNameFromPath`.
- **doZoneStatus** reads `idArray[28]`, one element past the end of the array. Either outcome gives x = 28, so the port guards the index. This only affects UI strings.
- **getDensityStr** falls off the end for catNo outside 0..4. The port returns 0, and that path is never reached.
- **checkSize** never returns 6, so the `case 6` branch of bulldozer_tool is dead. Kept.
- **ToolDrag** returns from an int function with a bare `return;`. The port returns 0.
- **special_tool** is `#if 0` in C. It is exported but, as in C, do_tool never reaches it.
- **put*Rubble** calls Rand(2) only when DoAnimation is set. Headless, G.DoAnimation is 0, so these functions draw no random numbers.

## View handling (rule 11)
- The oracle passes `view = NULL` to do_tool.
- **putDownNetwork**: C reads `view->tool_state` and would crash with NULL. The port falls back to `networkState` when the view lacks tool_state. This is the only place where a view field could decide sim state, and there it only chooses the cost index. The golden scripts never use the network tool (18).
- These functions are UI-only and guard view:
  - setWandState, DoSetWandState, DidTool and DoPendTool. With a non-null view, DidTool calls Eval, which is a no-op unless a UI hook is set.
  - ToolDown and ToolDrag return 0 when view is null.
  - DoTool sets `view.skip` only when there is a view.
- check3x3, check4x4 and check6x6 read `super_user` only when Players > 1, and Players is 1.
- ViewToPixelCoords is treated as the identity, as in oracle/stubs.c.
- **current_tool** with no tool_state passes state -1, which falls to the default case and does nothing.
- **Chalk and eraser tools** are no-ops, because sim->overlay and the Ink list are not modelled. ChalkStart and ChalkTo still update view.last_x/last_y when there is a view. InkInBox is ported faithfully as a pure function of an Ink object.

## Places where C semantics were uncertain
- **ConnecTile pointers**: `TileAdrPtr` becomes a flat index p into G.Map, with `p ± WORLD_Y` for x±1 and `p ± 1` for y±1. check*border computes `&Map[-1][y]`, which is out of range. ConnecTile checks TestBounds before any dereference, so the bad index is never read in TS either.
- **NeutralizeRoad** always applies `Tile &= LOMASK`, even when the range test fails. This is folded into a helper that returns the new value. It only ever acts on local `Tile` copies.
- **bulldozer_tool** uses `unsigned short currTile`. The port masks it with `& 0xffff`. Only `& ZONEBIT` and `& LOMASK` are used afterwards, so the sign does not matter.
- **Floats in ToolDrag**:
  - `step = .3/adx` is a double that C stores into a float (f32).
  - `1 + step` is int + float, so it is a float.
  - `i * dx` is a float, and `(last_x>>4) + i*dx` is a float.
  - `(int)(tx + rx)` is `ftoi(f32(...))`.
  - Double rounding is safe for float + float computed in double. ToolDrag is not exercised by the oracle.
- **Argument evaluation order**: no Rand call in these files appears as a function argument alongside another Rand call. ERand assigns `z = Rand()` and then `x = Rand()` as separate statements. `Rand(4)` in MakeLakes sits alone inside an `if`. Evaluation order was therefore not a concern.
- **Short widths**:
  - Every short local or global that is incremented goes through `s16()`: MapX/MapY, Dir, LastDir, the loop counters in TreeSplash/DoTrees/MakeLakes, and the `cost` and `base` locals of check3x3/4x4/6x6.
  - The `Rand(short)` arguments `CurveLevel+10` and `100+TreeLevel*2` are passed through `s16()`.

## Shared files
No shared files were changed. Two things live in my modules instead:
- `CityFileName`, a C global from w_main and oracle stubs, is not in `G`. It lives in fileio.ts as an exported `let`, with `_clearCityFileName()`, which GenerateSomeCity calls.
- The oracle's `setCityName` passes the name through unchanged, while stubs.ts's `setCityName` replaces non-alphanumerics with `_`. CityName is not hashed, so this does not affect equivalence. I left it alone.

## API notes for the web app
- **Loading a city**: `LoadCity(bytes, filename)` and `loadFile(bytes)`.
- **Saving**: `saveFile()` returns a 27120-byte Uint8Array. Like C, it writes funds, time, flags and percents into MiscHis. `SaveCity(sink?)` and `SaveCityAs(name, sink?)` hand the bytes to an optional callback.
- **Scenarios**: `LoadScenario(s, bytes | (fname) => bytes | null)`. `ScenarioFiles[s]` gives the res/ file name.
