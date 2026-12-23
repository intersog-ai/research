# notes/monsters.md (agent "monsters", SYMBOLS agent B)

Start: 2026-11-29T04:21:57Z (date -u at start)
End: see bottom.
My estimate of the time taken, written before checking the clock: about 35 minutes.

## Files
| C file | C lines | TS file | TS lines |
|---|---|---|---|
| p_enemy.c | 2008 | src/core/p_enemy.ts | 1764 |
| p_pspr.c | 879 | src/core/p_pspr.ts | 693 |
| p_inter.c | 918 | src/core/p_inter.ts | 831 |
| d_items.c | 138 | src/core/d_items.ts | 48 |

## Evaluation order of two P_Random calls in one expression (gcc 13, -m32 -O0)
Checked with `objdump -dr -M intel ../oracle/build/{p_pspr,p_enemy,p_inter}.o`, looking at every
`R_386_PLT32 P_Random` relocation. Every `P_Random() - P_Random()` compiles to
`call P_Random; mov esi,eax; call P_Random; sub esi,eax`, i.e. the LEFT call runs first and is the
minuend. Same pattern, no exception, in all of them:
- p_pspr.o: A_Punch, A_Saw, P_GunShot, A_FireShotgun2 (both pairs: angle `<<19`, then slope `<<5`,
  both after the damage roll of the same iteration).
- p_enemy.o: A_FaceTarget, A_PosAttack, A_SPosAttack, A_CPosAttack, A_BrainExplode.
- p_inter.o: no expression with two calls.
JS evaluates left to right, so `P_Random() - P_Random()` in TS gives the same order. Each site has a
comment saying so. Function arguments with P_Random (A_FirePlasma `flashstate + (P_Random()&1)`)
have only one call, so there is no argument-order issue in my files.

Also checked in p_pspr.o (A_Saw): `-ANG90/20` compiles to `cmp edx,0xfccccccc` (unsigned compare),
i.e. ANG90 is an int macro, `-ANG90/20` is the int -53687091, converted to unsigned
4241280205 for the comparison. TS: `((-Math.floor(C.ANG90 / 20)) >>> 0)`.

## Shared-state additions (state.ts not edited)
Added at the top of my modules with `G.name ??= <C initial value>`:
- d_items.ts: `G.weaponinfo` (array of `weaponinfo_t`, class defined in d_items.ts since defs.ts has
  none). Also exported as `weaponinfo` (same array object, not a copy).
- p_inter.ts: `G.maxammo`, `G.clipammo` (Int32Array). Also exported as `maxammo`, `clipammo`
  (same objects). g_game.ts already reads `G.maxammo`. `G.automapactive ??= 0` (am_map.c; g_game.ts
  adds the same line).
- p_enemy.ts: `G.opposite`, `G.diags`, `G.xspeed`, `G.yspeed` (Int32Array), `G.TRACEANGLE` (0xc000000).
  These are non-static file-scope globals in p_enemy.c that G did not have.
- Static local `easy` of A_BrainSpit is a module-level `let easy = 0` in p_enemy.ts. It is never
  reset between levels or demos, as in C (it survives for the life of the process). If the harness
  runs several demos in one process this would differ from fresh oracle processes; compare.ts runs
  one demo per process, so it matches.
- `I_Tactile` (i_system.c) has no TS owner: defined as a local no-op in p_inter.ts.
- `P_BlockThingsIterator` is not listed in SYMBOLS.md; imported from p_maputl.ts, which exports it.

## C quirks and bugs kept
- A_VileTarget spawns the fire at (target->x, target->x, target->z): y uses x. Kept.
- P_Move: `while (numspechit--)` leaves numspechit at -1 after the loop. Kept (G.numspechit = -1).
- P_GiveAmmo: `ammo > NUMAMMO` (should be >=) in the range check. Kept. `case am_misl` falls through
  into `default: break`; harmless, kept with a comment.
- P_TouchSpecialThing SPR_MEGA calls P_GiveArmor and ignores its result. Kept.
- P_DamageMobj: `thrust = damage*(FRACUNIT>>3)*100/mass` overflows int for damage > 2621
  (telefrag 10000). Reproduced with two `Math.imul` (32-bit wrap) before `idiv`.
  `thrust *= 4` also with Math.imul.
- A_PosAttack, A_SPosAttack, A_CPosAttack keep `angle` and `bangle` as `int` (C declares them int,
  not angle_t); they are wrapped with `| 0` and converted with `>>> 0` where C passes them to an
  angle_t parameter (P_AimLineAttack, P_LineAttack).
- A_Chase: `delta = actor->angle - (movedir<<29)` is an unsigned difference stored in an int;
  `movedir<<29` overflows int for movedir >= 4 (gcc wraps). TS: `(angle - (movedir << 29)) | 0`.
- A_KeenDie / A_BossDeath use an uninitialized local `line_t junk` with only `tag` set. TS uses
  `new line_t()` (all other fields zero/null). EV_DoDoor / EV_DoFloor only read the tag through
  P_FindSectorFromLineTag, so this should not matter; noted in case it does.
- A_BrainAwake has no bound on braintargets[32]: TS throws `OVERFLOW braintargets` where C would
  write past the end.
- A_BrainSpit: `braintargeton % numbraintargets` with zero targets, and the reactiontime division
  by momy or by state->tics, trap with SIGFPE in C. TS throws an Error starting with `SIGFPE` at those
  points instead of computing NaN or 0. The C read of `braintargets[braintargeton]` happens before
  the modulo, as in C.
- P_SetPsprite calls the action as `ACTIONS[name](player, psp)` for every psprite state, as C calls
  acp2. A_BFGSpray (a mobj action) is only used by mobj states.
- A_FireCGun: `flashstate + psp->state - &states[S_CHAIN1]` uses a Map from state_t object to index.

## Places where I was unsure
- Boolean return types: other agents' P_TryMove, P_CheckPosition, P_CheckSight,
  P_BlockThingsIterator return JS booleans; mine (P_GiveAmmo, P_CheckMeleeRange, P_LookForPlayers,
  PIT_VileCheck, ...) return 0/1 like C. Only truthiness is used, so it should not matter. Where I
  store a boolean into a C boolean local (try_ok, check) I convert with `? 1 : 0`.
- `P_DamageMobj(target: mobj_t, ...)`: p_spec.ts passes `player.mo` (typed `mobj_t | null`) and gets a
  tsc error in p_spec.ts. I kept the C signature (target is never NULL in C); the p_spec owner can add `!`.
- R_PointToAngle2 results are forced with `>>> 0` when stored into angle_t, in case the r_main port
  returns a signed value.
- P_CalcSwing: `FINEANGLES/70*leveltime` uses int 117 * leveltime with Math.imul (wraps after ~18M
  tics, never reached).
- player.message holds the English string from d_englsh.h; it is not hashed.

## Results after all modules existed (not a full sweep)
`npx tsc --noEmit -p .` shows no errors in my four files.
I ran compare.ts on 18 of the 44 runs. 10 match on every tic: g02 g03 g08 g10 g11 g12 g20 g33 g38 g41.
The other 8 (g01 g04 g05 g06 g07 g09 g42 g44) all break at the same single field (checked with diff.ts): a door
thinker's `topcountdown` is 16 or 17 in C and 0 in TS. That field belongs to p_doors/p_switch, not
to my files. My guess, which I have not checked: some door paths in C (e.g. EV_VerticalDoor or
EV_DoDoor for normal/open/close) never set topcountdown, so the Z_Malloc'd vldoor_t keeps whatever
was left in that memory, while `new vldoor_t()` sets it to 0. Reported to the lead. I did not edit p_doors.ts.

End: 2026-11-29T04:33:01Z (date -u at end)
