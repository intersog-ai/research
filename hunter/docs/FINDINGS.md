# Findings, Legacy Track run 2

Subject: the 1997 source release of a 1993 first-person game (linuxdoom-1.10, GNU GPL v2). Game data: Freedoom 0.13.0 (BSD). Oracle: the unchanged C, 32-bit, headless.

## F1. The source says 6 MB of game memory; the shipped default says 2 MB
`i_system.c` sets `mb_used = 6`, but the built-in defaults table in `m_misc.c` (`{"mb_used", &mb_used, 2}`) overrides it before the zone is allocated. Freedoom's larger maps (MAP12 first) fail with `Z_Malloc: failed on allocation of 339768 bytes`. Fixed with one config line (`mb_used 64`), not a code change. The oracle has **0 source patches**.

## F2. The original reads memory it never initialised
`Z_Malloc` does not clear memory. Several sector thinkers are created without setting every field, so they start with whatever the previous object at that address left behind:
- `vldoor_t.topcountdown` (most often 17: the sprite number of a freed bullet puff that sat at the same offset),
- `floormove_t.newspecial` and `.texture`, `plat_t.count` and `.oldstatus`,
- in `EV_BuildStairs`, `floormove_t.crush` and `.type`: a non-zero leftover `crush` would make a staircase damage things in its way.

Measured: with the original allocator, 19 of 44 runs hash identically to an oracle that clears every allocation (link-time wrapper, no source change). In the other 25, the difference is only in those leftover fields. At the final tic, the full state of the two oracles is identical in 43 of 44 runs; the 44th differs in one door countdown that is never read. In these runs, the leftover memory never changed the game. The stairs path shows it can.

## F3. A pointer to a dead object, reused by a new one
In g29 an arch-vile keeps `tracer` pointing at its finished fire. In C the freed memory is reused by a new object, so the pointer now points at a different live thing. The game reads that pointer only during the next attack, which overwrites it first, so behaviour is unaffected in this run. The TypeScript port keeps a reference to the dead object, so the one hashed field differs from tic 1407 to the end.

## F4. Order of evaluation is a compiler decision
`P_Random() - P_Random()` appears at 15 sites. C does not define which call runs first. In this build (gcc 13, -m32 -O0) the disassembly shows the left call first at every site; the agents checked each one and wrote it down. A different compiler could change every shotgun spread and puff in the game.

## F5. Bugs kept on purpose
Examples the agents documented: `P_DivlineSide` compares x with `node->y` in one branch; `P_RadiusAttack`'s `(damage+MAXRADIUS)<<FRACBITS` wraps; `A_VileTarget` passes the target's x as the fire's y; `P_TryMove` and `P_Move` leave `numspechit` at -1; `G_DoLoadLevel` clears only the first mouse and joystick button (sizeof a pointer). Fixed-size arrays that C overruns (`spechit`, `intercepts`, `braintargets`, `linespeciallist`) throw `OVERFLOW <name>` in TypeScript instead of corrupting memory; no golden run reached one.

## F6. The agents estimated 35 to 55 minutes each; the clock said 4 to 18
All five wrote their estimate before checking the clock. Measured wall time per agent: 4.5, 6.8, 8.6, 11.5 and 18.1 minutes (tool-reported durations).
