# scan-power-traf notes

## Files
| C source | TS file | C lines | TS lines |
|---|---|---|---|
| s_scan.c  | src/core/scan.ts  | 540 | 438 |
| s_power.c | src/core/power.ts | 253 | 158 |
| s_traf.c  | src/core/traf.ts  | 330 | 233 |

Time: about 25 minutes (reading, porting, tsc check). Not yet run against the oracle: sim.ts, zone.ts, msg.ts, sprite.ts did not exist when I finished, so `compare.ts` could not run. tsc shows only "Cannot find module" errors for ./sim, ./zone, ./msg, ./sprite.

## Symbol map gaps (exported anyway)
SYMBOLS.md omits several real functions of my files. I exported them by their C names, because sim.ts calls them:
- scan.ts: `FireAnalysis`, `PopDenScan`, `PTLScan`, `DoSmooth`, `DoSmooth2` (called from s_sim.c Simulate/SpecialInit).
- traf.ts: `FindPRoad` (called from s_sim.c DoSPZone), `FindPTele` (dead code, never called).
- power.ts: `SetPowerBit` and `TestPowerBit` are inside `#if 0` in C. SYMBOLS lists them, so they are exported from the disabled code, but nothing calls them; DoPowerScan/TestForCond use the inlined macro forms as the compiled C does.
No shared file was changed.

## C quirks / bugs kept
- **TestForCond** tests the global `CChr9` (the zone tile being processed when DoPowerScan runs), not the tile at the probed square. Bound check is `PowerWrd > PWRMAPSIZE` (off by one; 800 is readable because PowerMap is allocated as 1700 bytes = 850 shorts, matching state.ts `Int16Array(850)`).
- POWERWORD is the non-MEGA form `(x>>4) + (y<<3)`; SETPOWERBIT `|= 1 << (x&15)` stores bit 15 into an Int16Array -> negative value, and the test `(PowerMap[w] & (1<<15)) === 0` works on the sign-extended value just as in C.
- **SetTrafMem**: `z = TrfDensity + 50` then stored back into the Byte map. When z > 240 but `Rand(5) != 0`, z (241..305) wraps on store (e.g. 290 -> 34). Kept via Uint8Array wrap. `Rand(5)` is only consumed when z > 240 (short-circuit preserved).
- **DoSmooth2 (DonDither & 4 path)**: `(unsigned char)(((unsigned char)z) >>2)` truncates z to 8 bits *before* shifting (DoSmooth uses `(unsigned int)z`). Ported as `(z & 0xff) >> 2`.
- **SmoothTerrain (non-dither)**: `(unsigned char)((z>>2) + Qtem[x][y]) >>1` — the cast binds before `>>1`, so the sum wraps to 8 bits first. Ported as `(((z>>2)+Qtem) & 0xff) >> 1`. In practice the sum is ≤ 255+240, so wrap can happen only for very dense terrain cells.
- **PopDensity = tem2 << 1** stored into Byte: values ≥ 128 wrap (Uint8Array).
- **PTLScan**: `Qtem[x>>1][y>>1] += 15` on a Byte (wraps, Uint8Array); max is 16*15 = 240, so no wrap in practice.
- **GetPDen** calls `DoFreePop(Ch9)` but DoFreePop is declared `(void)`; the argument is ignored. I call `DoFreePop()` with no arguments. If zone.ts declares a parameter, this call will be a tsc error to reconcile.
- Dither paths (`DonDither` bits 1/2/4) are ported with the serpentine y-loop (`y` is not reset between columns; after each column `dir = -dir; y += dir`) and the carried remainder `z &= 7` / `z &= 3`. DonDither is 0 unless a Tcl command sets it, so these paths are probably never exercised by the golden runs.
- Pollution max / crime max tie-break: `Rand16()` is called only when `z == pmax` (resp. `cmax`), i.e. short-circuit after `z > pmax` fails. Preserved.

## Integer-width decisions / uncertainties
- **SmoothPSMap** declares `register x, y, edge;` (implicit int) while **SmoothFSMap** declares `register short`. So FSMap's edge is wrapped with `s16` at each `+=`, PSMap's is not; both store into STem (Int16Array, wraps). Only matters if map values got huge; listed because it is an easy place to get wrong.
- CrimeScan `z` is short: I wrap `z + PopDensity` and `z - PoliceMap` with s16. PoliceMap values are bounded in practice.
- `MaxPower = CoalPop*700L + NuclearPop*2000L`: `long` is 64-bit on x86-64 but the result goes to a 32-bit QUAD; I use `i32`. Values are small.
- Averages (`LVAverage`, `PolluteAverage`, `CrimeAverage`, `CCx/CCy`) use `idiv` then `s16` (QUAD / int -> short global).
- PowerStackX/Y are `char` (Int8Array). SMapX ≤ 119 and SMapY ≤ 99 fit in signed char, so no wrap.
- traf PosStack (`SMapXStack[MAXDIS+1]`): no bounds check in C; with MAXDIS=30 and a push only on odd steps, the index cannot exceed 15, so the JS typed-array silent-ignore on out-of-range writes never differs from C.
- `TryGo`: `Rand16() & 3` — one Rand16 per call, before the direction loop; order matches C. Rand16 returns int in s_sim.c, so the &3 is unaffected by sign.
- `GetSprite(COP)` is assumed to return `Sprite | null` with the C semantics (null if absent or frame == 0); sprite.control/dest_x/dest_y written as in C.
- TS functions return numbers (TRUE=1/FALSE=0, MakeTraf -1) as C does, not booleans.

## Not verified
No run against the golden frames yet (dependent modules missing). Highest-risk spots if a divergence shows up in my maps: TrfDensity wrap in SetTrafMem, PowerMap bit addressing, and the Rand16 tie-breaks in PTLScan/CrimeScan.
