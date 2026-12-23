# Agent "world": sector specials, switches, doors, floors, ceilings, plats, lights

- Start: 2026-11-29 04:21:58 UTC (`date -u`)
- End: 2026-11-29 04:39:12 UTC (`date -u`)
- My estimate of the time taken, written before I checked the clock: about 55 minutes. The clock says 17 minutes, so I overestimated by more than 3x. The compare runs took about 8 minutes of that; I had guessed they took longer.

## Files

| C file | C lines | TS file | TS lines |
|---|---|---|---|
| p_spec.c | 1362 | src/core/p_spec.ts | 1204 |
| p_switch.c | 654 | src/core/p_switch.ts | 576 |
| p_doors.c | 764 | src/core/p_doors.ts | 490 |
| p_floor.c | 555 | src/core/p_floor.ts | 463 |
| p_ceilng.c | 335 | src/core/p_ceilng.ts | 267 |
| p_plats.c | 314 | src/core/p_plats.ts | 249 |
| p_lights.c | 357 | src/core/p_lights.ts | 273 |

`npx tsc --noEmit -p .` shows no errors (every module now exists).

## Results

Once all modules existed I ran all 44 golden runs. 19 match on every tic: g02 g03 g08 g10 g11 g12 g16 g17 g20 g22 g26 g27 g30 g33 g34 g35 g37 g38 g41. The other 25 diverge.

At the first divergence of each of the 25, `diff.ts` shows a single differing field, and that field is always one C never set. The C reads it from uninitialized `Z_Malloc` memory, and the TS object has 0 there (see below). Most cases are `d.topcountdown 17` on a new blazeRaise/normal door. 17 is SPR_PUFF: the door block reuses the memory of a freed puff mobj, and `mobj_t.sprite` sits at the same offset (36) as `vldoor_t.topcountdown`. The other cases: `f.newspecial` and `f.texture` (floors), and `pl.count` and `pl.oldstatus` (plats).

I also used a scratch script, now deleted, to diff the full field dump at tic 2099 for all 44 runs, ignoring those uninitialized fields. Every run matched except g29. There, `m.tracer` is 340 in C and -2 in TS: a dangling tracer pointer to a freed mobj whose memory a new mobj reused. The oracle then finds the new mobj at that address. That is the same zone-reuse effect, in another agent's module (p_enemy/p_mobj).

## Uninitialized Z_Malloc fields (open question for the run, not solvable inside my files)

`Z_Malloc` does not clear memory, and these C allocations leave hashed fields unset. Thinker classes from defs.ts start at 0. In the oracle the fields hold whatever was last in that zone memory.
- vldoor_t: `topcountdown` (EV_DoDoor for every type except close30ThenOpen, EV_VerticalDoor); `topheight` and `topwait` (P_SpawnDoorCloseIn30); `topcountdown` (EV_DoDoor and EV_VerticalDoor until the door reaches the top).
- floormove_t: `newspecial` and `texture` (EV_DoFloor for most types; the second thinker of EV_DoDonut). In EV_BuildStairs `type`, `crush`, `newspecial` and `texture` are all unset. The stairs `crush` matters for behaviour as well as the hash: T_MovePlane passes it to P_ChangeSector, and P_ChangeSector damages things when it is nonzero.
- ceiling_t: `olddirection` always; `topheight` for lowerAndCrush and lowerToFloor; `bottomheight` for raiseToHighest.
- plat_t: `low`, `count` and `oldstatus` for the raise types; `count` and `oldstatus` for every type.

Matching these exactly would mean modelling the zone allocator: block placement by the rover and the byte image of each block's previous occupant, for every Z_Malloc in the program. I did not do that. Every allocation site is marked `// Z_Malloc (PU_LEVSPEC)` so that a zone model could hook in later.

## C quirks and bugs kept

- **EV_VerticalDoor type punning.** C treats `sec->specialdata` as a `vldoor_t*` whatever thinker it is, and reads and writes `door->direction` at byte offset 28. I checked the offsets with offsetof under -m32. At offset 28 the other thinkers hold `ceiling_t.speed`, `floormove_t.newspecial` and `plat_t.wait`. `door_direction_get` and `door_direction_set` in p_doors.ts read and write exactly that slot. So pressing a door line on a sector with a moving plat, for example, writes 1 or -1 into `plat.wait`.
- **EV_DoDonut.** `(!s2->lines[i]->flags & ML_TWOSIDED)` parses as `((!flags) & 4)`, which is always 0, so only the `backsector == s1` test counts. Kept as `((flags ? 0 : 1) & ML_TWOSIDED)`. C dereferences `s2` and `s3` without null checks; TS throws a TypeError where C would read garbage.
- **EV_DoFloor lowerAndChange.** `sec` is reassigned inside the line loop, so the loop bound `sec->linecount` switches to the neighbour sector's count. Kept.
- **EV_BuildStairs.** `height += stairsize` runs before the `tsec->specialdata` check. `secnum = newsecnum` changes the outer P_FindSectorFromLineTag cursor. Both kept.
- **EV_LightTurnOn.** `bright` is the parameter itself, so the value found for the first tagged sector carries over to the later ones. Kept.
- **T_MoveFloor, T_MoveCeiling, T_PlatRaise and EV_DoCeiling.** Switch fall-throughs are kept as written, marked `// fall through`.
- **T_MovePlane.** The rising-ceiling crush check is `#if 0` in C and is left out. `flag == true` and `crush == true` compare against exactly 1 (`Number(x) === 1`).
- **P_AddActiveCeiling.** When all 30 slots are full it silently does nothing (no error, no overrun), so the ceiling is never removed through P_RemoveActiveCeiling. Kept. P_AddActivePlat calls I_Error when full and P_RemoveActivePlat calls I_Error when the plat is not found, as in C.
- **Stasis.** EV_CeilingCrushStop and EV_StopPlat set `function = null` (C `acv = NULL`). P_ActivateInStasisCeiling and P_ActivateInStasis set it back to T_MoveCeiling or T_PlatRaise.
- **P_SpawnSpecials linespeciallist.** C has no bound check, so I throw `OVERFLOW linespeciallist` where C would write past index 63. `numlinespecials` is a short (`s16`).
- **P_ChangeSwitchTexture.** It plays the sound at `buttonlist[0].soundorg`, not the button's own. P_UpdateSpecials passes `&buttonlist[i].soundorg`, the address of the field. Both affect sound only.
- **Short fields.** Writes to `lightlevel`, `special`, `floorpic` and side textures are wrapped with `s16`.

## Unsure semantics

- **P_Random.** No expression in my files makes two P_Random calls, so I did not need the disassembly. Calls happen in T_FireFlicker, T_LightFlash, P_SpawnLightFlash, P_SpawnStrobeFlash (only when not in sync), EV_DoPlat perpetualRaise (`&1`), and P_PlayerInSpecialSector specials 4 and 16. In P_PlayerInSpecialSector the call happens only when the player has the radiation suit, because `||` short-circuits.
- **m_argv.c is not ported and has no owner.** P_SpawnSpecials needs M_CheckParm("-avg") and M_CheckParm("-timer"). I added a module-local `M_CheckParm` that returns 0, because the oracle runs with `-config oracle.cfg -playdemo <id>`. The `-timer` branch throws if ever reached.
- **P_InitSwitchList** takes `gamemode` from `G.gamemode` (commercial, episode 3), so all 40 switch pairs are loaded through R_TextureNumForName.

## Shared state

- I did not edit any shared file.
- `G.buttonlist` starts as `[]` in state.ts. p_switch.ts fills it at module load with 16 `button_t` objects (C: a zeroed static array). `button_t` is defined and exported in p_switch.ts.
- `G.anims` starts as `[]`. p_spec.ts fills it with 32 `anim_t` objects. `G.lastanim` is an index into it. `anim_t` is exported from p_spec.ts.
- The memsets of `buttonlist` entries reset each field on the existing object.
- The sliding door functions (P_InitSlidingDoorFrames, P_FindSlidingDoorType, T_SlidingDoor, EV_SlidingDoor) are `#if 0` in C. They are exported only as stubs that throw, because SYMBOLS.md lists them.
