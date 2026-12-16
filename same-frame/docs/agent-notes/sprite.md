# notes/sprite.md (agent "sprite")

## Files
- `w_sprite.c` (1641 lines) -> `src/core/sprite.ts` (~950 lines of code; `wc -l` reports 1298).
- Time: about 25 minutes.
- No shared files changed.

## Structure
- Every symbol listed for `sprite` in SYMBOLS.md is exported under its C name.
- Imports: `Rand` and `Rand16` from `./sim`; `SendMesAt` and `ClearMes` from `./msg`; `tally` and `bulldozer_tool` from `./tool`; `MakeSound` from `./stubs`.
- `TestBounds` (a macro from macros.h) is a local, non-exported helper.
- Static tables are module-level `const` arrays. Where two functions have tables with the same name, I added a prefix: `Train_Dx`, `Cop_CDx`, `Air_CDx`, `Tor_CDx`, `Bus_Dx`, `Ship_BDx`.
- The tornado `CDx[9]` / `CDy[9]` tables have only 6 initializers in C. I padded them with zeros to length 9. `Rand(5)` returns 0..5, so only the initialized part is read.
- `MakeAirCrash`: the oracle is built with `-DNO_AIRCRASH` (confirmed in the oracle's makefile DEFINES), so the body is empty.

## Sprite list and free list
- `NewSprite` takes the head of `G.FreeSprites` if there is one. Otherwise it allocates a zero-filled object (C uses uninitialized `ckalloc`, but `InitSprite` sets every field that matters for types 1..8).
- New sprites are pushed at the head of `G.spriteList`, and `G.sprites++`.
- `DestroySprite`:
  - unlinks the sprite from the list in place (same result as the C pointer-to-pointer walk);
  - clears `GlobalSprites[type]` only if it points to this sprite;
  - sets `name = ''` (C frees the name and sets it to NULL);
  - pushes the sprite onto the head of `FreeSprites`.
- Object identity is kept, so `GlobalSprites` entries and reused free-list objects behave like the C pointers.
- `MoveObjects` destroys only sprites with frame 0 and an empty name, after moving its cursor to `next`, exactly as in C. Sprites created during the pass (explosions) are pushed at the head, so this pass does not visit them. Same as C.
- `DestroySprite`'s `view->follow` loop is omitted (no editor views headless).
- Tcl handlers (`DoSpriteCmd`, `SpriteCmd`, `SpriteCmdInit`, `SPRITECMD_GET_STR`, `sprite_command_init`) are minimal. `sprite_command_init` keeps its one state effect: it nulls `GlobalSprites`. `DrawObjects` and `DrawSprite` are no-ops.

## C quirks and bugs kept
- `GetDir`: `else if ((dispY <<1) < dispY) z--;` compares `dispY` with itself. It is never true after the abs, so `z--` never runs.
- `G.absDist` is a global set by the most recent `GetDir` call from any sprite.
  - `DoAirplaneSprite` reads it every tick but only calls `GetDir` when `Cycle % 5 == 0`. On other ticks it reads a stale value, possibly one left by another sprite (copter, monster), and that can trigger the `Rand` calls for a new destination.
- `MakeMonster`: `if (!done == 0)` means `if (done)`.
  - When a river tile is found, `MonsterHere` runs twice. The second call re-inits the same GOD sprite at (60,50), and `ClearMes` / `SendMesAt(-21)` are called again.
  - When no river tile is found, no monster is created.
- `DoShipSprite`: the crash check uses `t`, the last tile examined in the direction search (initially RIVER), not the tile under the ship. `t` keeps its value from the last `TestBounds`-passing iteration even when the loop did not break.
- `OFireZone`:
  - For 4x4 zones it loops from -1 to 3, a 5x5 area, so it touches one extra row and column. Kept.
  - It does no bounds check. See risks.
- `DoBusSprite`: `int speed` is uninitialized in C when `sprite->speed == 0`. I set it to 0. The case is unreachable from the sim core (`speed` is always 100) and is only reachable through Tcl.
- `DoCopterSprite` has two consecutive `if (!sprite->count)` blocks. Both are kept.
- `MakeShipHere(x, y, z)` is called with 2 args in C; `z` is optional and unused.

## Integer widths
- Sprite fields are C `int`, so arithmetic on them uses `| 0`. `register short` locals use `s16()` where they are assigned from arithmetic.
- `GetDis` truncates both differences to `short` before adding them (`s16`).
- C `/` is `idiv`:
  - the monster's `(frame-1)/3`;
  - `(c-1)/2`, where `c` can be 0, giving -1/2 = 0 in C (trunc);
  - the bus's `dx /= 2`.
- `G.Cycle` is a short incremented with `s16`. `Cycle % 5` and `Cycle & 3` on negative values match C int promotion.

## Rand order
- No call has several `Rand` arguments, so evaluation order never mattered.
- Short-circuits copied as is:
  - `(c != d) && !Rand(5) || !Rand(20)`;
  - `ScenarioID == 2 && Rand(10) < 5`;
  - `TrfDensity > 170 && (Rand16()&7)==0`;
  - `count != 0 && !Rand(500)`;
  - `TotalPop > 20 && GetSprite == NULL && !Rand(25)`.
- The `InitSprite` COP case calls `Rand` for `dest_x` first, then `dest_y` (separate statements).

## Unsure / risks
- `OFireZone` out-of-bounds: C indexes `Map[Xtem][Ytem]` through the column-pointer array `short *Map[WORLD_X]` with no bounds check.
  - In TS, a flat index past the column end (y = -1 or y = WORLD_Y) wraps into the neighbouring column. That matches C only if the C column blocks are contiguous (s_alloc.c allocates one block and offsets it per column, so this probably matches).
  - `Xtem = -1` or `>= WORLD_X` reads a bogus pointer in C (UB). In TS it reads `undefined` (no write).
  - This happens only for a zone center on the map edge, which normal play should not produce.
- `bulldozer_tool(null, tx, ty)` assumes tool.ts accepts a `null` view, as the oracle does (view = NULL).
- Untested against the golden runs: `./sim` and `./tool` do not exist yet, so tsc only reports "Cannot find module" for them.
