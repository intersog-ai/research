# geometry (agent A): notes

Start: 2026-11-29T04:21:58Z (date -u). End: 2026-11-29T04:28Z (date -u at 04:27:47, notes written right after).

Own time estimate: about 40 minutes. Honesty note: I printed `date -u` together with the line counts before writing this file, so the estimate is not fully blind. The clock says about 6 minutes of wall time, which is far below my sense of the work.

## Files

| C file | C lines | TS file | TS lines |
|---|---|---|---|
| p_maputl.c | 883 | src/core/p_maputl.ts | 621 |
| p_map.c | 1339 | src/core/p_map.ts | 1103 |
| p_sight.c | 349 | src/core/p_sight.ts | 284 |
| r_main.c (6 functions only) | 898 | src/core/r_main.ts | 215 |
| tables.c (SlopeDiv only) | 2130 | src/core/tables.ts | 16 |
| m_bbox.c | 64 | src/core/m_bbox.ts | 18 |

r_main.ts holds R_PointOnSide, R_PointOnSegSide, R_PointToAngle, R_PointToAngle2, R_PointToDist and R_PointInSubsector. R_AddPointToBox and the renderer are not ported, as the brief says. tables.ts holds SlopeDiv and re-exports finesine, finecosine, finetangent and tantoangle from data.ts.

## Additions to shared state / symbol list
- `G.viewx` and `G.viewy` (r_main.c globals, missing from state.ts) are added at the top of r_main.ts with `G.viewx ??= 0; G.viewy ??= 0;`. R_PointToAngle2 writes them and R_PointToAngle and R_PointToDist read them, as in C.
- SYMBOLS.md does not list `P_BlockLinesIterator`, `P_BlockThingsIterator` and `P_PathTraverse`, although they are in p_maputl.c. The generator probably missed definitions whose return type is on the line before the name. p_maputl.ts exports all three. Other agents (for example p_enemy, for P_BlockThingsIterator and PIT_VileCheck) should import them from `./p_maputl`.
- p_maputl.ts also exports `type traverser_t`.
- I changed no shared file.

## Representation choices
- Blockmap: `offset = G.blockmaplump[G.blockmap + y*bmapwidth + x]` is a signed short (Int16Array), as in C. The list is then walked as indexes into blockmaplump, and `G.lines[lump[list]]` uses the signed short line number.
- `G.intercept_p` is an index. P_TraverseIntercepts keeps `count = intercept_p - intercepts` and the selection scan as written.
- `intercept_t.d` is a C union. I write only the member that C writes (`d.line` or `d.thing`), so the other member keeps a stale value. No C code reads the other member after the write.
- `ld - lines` (P_TryMove → P_CrossSpecialLine) and `sector - sectors` (P_CheckSight) use a Map cache from object to index. It is rebuilt when the array object changes or the key is missing (the same approach as harness.ts).
- `blocklinks` links (`mobj_t** link`) become an index into G.blocklinks.
- Globals that are C `boolean` and live in G (floatok, nofit, earlyout) are stored as C ints (0/1, or `flags & PT_EARLYOUT`). `crushchange` stores whatever the caller passed. Functions that return C `boolean` return a TS boolean (P_ChangeSector returns `!!G.nofit`).
- Local `divline_t dl` / `divl` is a new object per call.

## C quirks and bugs kept
- `P_DivlineSide` (p_sight.c): in the `!node->dy` branch it tests `if (x==node->y) return 2;`, comparing x with node->y. Kept.
- `P_DivlineSide` uses plain int multiplies `(node->dy>>16)*(dx>>16)`, which can wrap: `Math.imul`.
- `P_RadiusAttack`: `dist = (damage+MAXRADIUS)<<FRACBITS` overflows. MAXRADIUS<<16 is 2^37, which wraps to 0, so dist is effectively `damage<<16` and the intended MAXRADIUS margin is lost. JS `<<` wraps the same way. Kept.
- `P_HitSlideLine`: `if (deltaangle > ANG180) deltaangle += ANG180;` (the I_Error was commented out). Kept with unsigned wrap.
- `P_TryMove`: `while (numspechit--)` leaves numspechit at -1. Kept (G.numspechit is -1 afterwards).
- `P_PointOnDivlineSide` and `R_PointOnSide`/`R_PointOnSegSide`: the sign-bit shortcut `(a^b^c^d) & 0x80000000` is kept. In JS the `&` result is -2^31 or 0, and truthiness matches C.
- `P_InterceptVector` returns 0 for parallel lines (the I_Error is commented out). The `#else` float version is compiled out by `#if 1` and is not ported.
- `P_CrossBSPNode`: the `bspnum == -1` test can only be true when numnodes == 0 (children are unsigned short). Kept.
- `PTR_UseTraverse` reads `in->d.line` without checking isaline (only PT_ADDLINES is used). Kept.
- `topslope = 100*FRACUNIT/160` is 40960 exactly (idiv). `aimslope = (top+bottom)/2` is truncating `idiv`. `thing->height/2` in PIT_ChangeSector is `idiv`.

## Overflows (rule 10)
- `PIT_CheckLine`: C writes `spechit[numspechit]` with no bounds check. The port throws `OVERFLOW spechit` when `numspechit >= MAXSPECIALCROSS (8)`, before the write. MAXSPECIALCROSS is a `#define` local to p_map.c and is not in consts.ts, so it is a module const.
- `PIT_AddLineIntercepts` and `PIT_AddThingIntercepts`: C writes `intercepts[intercept_p]` with no bounds check. The port throws `OVERFLOW intercepts` when `intercept_p >= MAXINTERCEPTS (128)`. Real 1997 demos can hit both overflows (vanilla corrupts memory there). If a golden run reaches one, the run throws instead of matching.

## Evaluation order (rule 6)
- `PIT_ChangeSector`: `mo->momx = (P_Random() - P_Random())<<12;` and the same for momy. `objdump -d -M intel p_map.o` shows call, `mov esi,eax`, call, `sub esi,eax`, so the left call comes first (the minuend). The port uses explicit temporaries r1 then r2, momx before momy.
- PIT_CheckThing has a single P_Random per expression, so order does not matter there.

## Unsure semantics
- `P_CheckSight` reads `rejectmatrix[bytenum]`. If the REJECT lump is shorter than numsectors²/8 bytes, C reads past it into other zone memory. The port gets `undefined`, which tests as 0 (not rejected). The result could differ on maps with a short or empty REJECT.
- `R_PointToDist`: when dx == dy == 0, FixedDiv returns MAXINT and the tantoangle index is out of range (C reads garbage; JS gets undefined, so NaN). The game core probably does not call R_PointToDist with this input.
- `P_BoxOnLineSide` with a slopetype outside 0..3: C leaves p1/p2 uninitialized; the port uses 0. This cannot happen with P_LoadLineDefs.
- SlopeDiv: both arguments are converted to unsigned (`>>> 0`), `num<<3` is unsigned and wraps, and `den>>8` is a logical shift. R_PointToAngle passes non-negative ints, except `-MININT`, which stays 0x80000000 unsigned as in C.
- Angle parameters (`P_AimLineAttack`, `P_LineAttack`) are reduced with `>>> ANGLETOFINESHIFT`. A caller that passes a negative (not yet `>>>0`) angle still gets the correct unsigned index.
- Fixed-point products `(distance>>FRACBITS)*finecosine[angle]` are int multiplies: `Math.imul`.

## Checks done
- `npx tsc --noEmit -p .` shows no errors in my six files. The remaining errors are missing modules (g_game, p_enemy, p_doors, ...) and type errors in other agents' files.
- Spot checks with tsx: R_PointToAngle2 for the axes and diagonals (0, 0x3fffffff, 0x7fffffff, 0xc0000000, 0xe0000000); SlopeDiv with unsigned inputs; P_AproxDistance(MININT, 3) wraps like C; R_PointToDist(3,4) ≈ 5.
- I have not run any golden comparison (other modules are missing).
