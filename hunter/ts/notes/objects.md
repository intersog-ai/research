# objects (agent C): p_mobj, p_user, p_tick, p_telept, m_random

- Start: 2026-11-29T04:21:58Z (`date -u`)
- End: 2026-11-29T04:25:42Z (`date -u`)
- My own estimate of the time taken, written before checking the clock: about 35-40 minutes. (The clock says about 4 minutes of wall time, so my estimate was far off.)

## Files

| C file | C lines | TS file | TS lines |
|---|---|---|---|
| p_mobj.c | 988 | src/core/p_mobj.ts | 876 |
| p_user.c | 386 | src/core/p_user.ts | 317 |
| p_tick.c | 158 | src/core/p_tick.ts | 108 |
| p_telept.c | 132 | src/core/p_telept.ts | 88 |
| m_random.c | 76 | src/core/m_random.ts | 42 |

m_fixed.c was already done (cint.ts / m_fixed.ts); I did not touch it.
The rndtable in m_random.ts was taken from m_random.c by a script (256 values, checked count), not typed by hand.

`npx tsc --noEmit -p .`: the only errors in my files are imports of modules that do not exist yet (p_map, p_pspr, p_spec, g_game).

## Shared state added (not in state.ts)
- `G.menuactive ??= 0` (p_tick.ts). P_Ticker reads the m_menu.c global `menuactive`; it is not in G. If the menu stub owner (or harness) sets it, it should use `G.menuactive`.
- `G.test ??= 0` (p_mobj.ts): the unused file-scope `int test;` in p_mobj.c. Kept only because it is a non-static global.

No shared files were edited.

## Evaluation order (rule 6)
`objdump -dr -M intel ../oracle/build/p_mobj.o`: in P_SpawnPuff, P_SpawnBlood and P_SpawnMissile, `P_Random() - P_Random()` calls the left operand first (result saved in esi, second call, `sub esi,eax`). The TS stores `r1 = P_Random(); r2 = P_Random();` then uses `r1 - r2`. In `th->tics -= P_Random()&3` gcc calls P_Random before it loads tics; this has no visible effect.

## C quirks and bugs kept
- P_XYMovement: the split into half moves tests only `xmove > MAXMOVE/2 || ymove > MAXMOVE/2`, so a large negative momentum is never split. Kept.
- P_XYMovement: `(unsigned)((player->mo->state - states) - S_PLAY_RUN1) < 4` done with a Map from state object to index, then `>>> 0`.
- P_CalcHeight: in the NOMOMENTUM / airborne branch, viewz is clamped to the ceiling and then overwritten with `mo->z + viewheight` (the clamp has no effect). Kept.
- P_ZMovement: the "skull slam" negates momz when hitting the floor before the `momz < 0` test (the id note says it is useless there). Kept as written, also for the ceiling.
- P_SetMobjState with S_NULL sets `mobj->state = (state_t*)S_NULL`, which is a NULL pointer: TS sets `state = null`.
- P_RemoveThinker only marks `function = -1`; P_RunThinkers unlinks it on its next visit. C then reads `->next` from the freed block (Z_Free leaves it intact); TS keeps the object's `next`, which gives the same walk.
- P_NightmareRespawn: `mthing = &mobj->spawnpoint` is read after the new mobj is spawned; it points into the old mobj, which is still valid then. Same in TS (object reference).
- P_RespawnSpecials: if no mobjinfo matches, C reads `mobjinfo[NUMMOBJTYPES]` past the end. TS would throw a TypeError there. Cannot happen for items that were spawned from a map thing, and only runs with deathmatch == 2.
- P_SpawnMapThing: a thing type <= 0 makes C write `playerstarts[type-1]` before the array. TS throws `OVERFLOW playerstarts` there (rule 10).
- Struct assignments (`mo->spawnpoint = *mthing`, `itemrespawnque[i] = mobj->spawnpoint`, `memcpy(deathmatch_p, ...)`, `playerstarts[...] = *mthing`) copy fields through a small module-local helper `copy_mapthing`; it is not a C function. `deathmatch_p` is an index into `G.deathmatchstarts`, as state.ts gives it.

## Integer semantics, places I was less sure of
- `ANG45 * (mthing->angle/45)`: ANG45 is an int constant (0x20000000), so this is a signed int multiply that overflows for angle >= 180, then stored into angle_t. Done as `Math.imul(ANG45, idiv(angle, 45)) >>> 0`, which gives the same 32 bits.
- `mo->angle += cmd->angleturn << 16`: short promoted to int, shifted, added to unsigned: `(angle + (angleturn << 16)) >>> 0`.
- P_DeathThink: `ANG5 = ANG90/18` (int division, 59652323); `delta > (unsigned)-ANG5` is `(-ANG5) >>> 0`. All angle comparisons are on unsigned values.
- P_CalcHeight: `(FINEANGLES/20*leveltime)&FINEMASK` is `Math.imul(409, leveltime) & FINEMASK`, so the int wraps as C does on a very long level. `player->bob/2` uses idiv.
- P_ZMovement: `delta*3` with Math.imul and `-(delta*3)` with `| 0`, so overflow wraps as on x86. `mo->z + mo->height > ceilingz` uses `| 0` on the sum (signed overflow in C, wraps at -O0).
- P_SpawnMissile: `dist / speed` and `(dest->z - source->z) / dist` use idiv. The angle is kept as unsigned; `(P_Random()-P_Random())<<20` is int and added with `>>> 0`.
- P_SpawnPlayerMissile: `an += 1<<26`, `an -= 2<<26` as unsigned wraps.
- P_SetMobjState returns 0 or 1 (C boolean), not a JS boolean.
- Removed thinkers: `thinker.function === -1`; mobj thinker test in EV_Teleport is `thinker.function !== P_MobjThinker`.
