# MAP11: the special-line overflow (R2 AI mobs, Dec 21, 2026)

## What happens
When a thing moves, the 1997 code collects every special line it crosses in `spechit[8]` (p_map.c, `PIT_CheckLine`) and never checks the limit.
Two recorded MAP11 runs (`over_m11_s1.lmp`, `over_m11_s14.lmp`, unmodified core, no AI hook) make an arachnotron cross 9 and then 10 special lines in one move.

## What the original does
The unchanged 1997 source, built 32-bit (oracle and cleared-memory oracle), crashes with a segmentation fault on both runs:
- run s1: tic 809, run s14: tic 1262, inside `P_NewChaseDir` called from `A_Chase` (arachnotron run state).
- In this build `numspechit` sits right after `spechit[7]` in memory (nm: spechit 0x6c520, numspechit 0x6c540). The ninth write stores a line pointer into the counter itself; at the crash `numspechit` is -188762807, and the next write goes to a wild address.
- Every tic before the crash is identical between the C original and the TypeScript port (hash prefix check).

So the stop is not a porting bug: the original fails at exactly the same tic. Which variable gets overwritten depends on the compiler's memory layout, so DOS-era builds behaved differently again.

## What the port does now
- Default: the extra lines go into a longer list, every overflow is counted (`G.spechitOverflows`) and reported (`G.onSpechitOverflow`). Both runs finish (2 overflows each: 9 and 10 lines).
- `G.spechitStrict = true` restores the old `OVERFLOW spechit` stop.
- This is the one deliberate difference from 1993 behaviour. The 44 golden runs never overflow and still give the same result as before the change: 43 of 44 identical on every tic, g29 differs at tic 1407 (finding F3, unchanged).

Reproduce: `npx tsx ts/tools/m11.ts oracle/wad/m11s1.lmp <oracle hashes> [strict|fixed]`; C side: run the oracle under gdb with `-playdemo m11s1`.
