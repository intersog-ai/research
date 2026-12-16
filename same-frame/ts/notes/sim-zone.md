# sim-zone notes

Agent: sim-zone. Time: about 20 minutes (reading, writing, checking the disassembly, tsc).

## Files ported
| C file | C lines | TS file | TS lines |
|---|---|---|---|
| s_sim.c | 1240 (about 1170 without the license header) | src/core/sim.ts | 1099 |
| s_zone.c | 659 (about 600 without the header) | src/core/zone.ts | 538 |

`npx tsc --noEmit -p .` reports no errors in sim.ts or zone.ts. All imports resolve to modules that exist now (eval, budget, msg, power, scan, disast, sprite, traf, stubs). I have not run it against the oracle, because fileio.ts and tool.ts did not exist yet.

## Exports beyond SYMBOLS.md
SYMBOLS.md leaves out C functions whose definition line has a trailing comment. I export these as well:
- sim.ts: `DecTrafficMem`, `DecROGMem`, `Take2Census`.
- zone.ts: `SetZPower`. It is defined in s_zone.c. power.ts and others may expect it here.
- The same SYMBOLS.md gap hides `PTLScan`, `PopDenScan`, `FireAnalysis` (scan.ts) and `FindPRoad` (traf.ts). They exist in those modules, and I import them from there.
- `RandomlySeedRand` is not defined in sim.ts (it lives in stubs.ts), and s_sim.c never calls it.

## Float semantics (checked against `objdump -d oracle/obj/s_sim.o`: x86-64 SSE, FLT_EVAL_METHOD 0)
- SetValves:
  - Every float operation is single precision (`addss`, `mulss`, `divss`) and is wrapped in f32 step by step.
  - These steps are done in double and then rounded to float:
    - `Births = NormResPop * (.02)` (cvtss2sd, mulsd, cvtsd2ss), giving `f32(N * 0.02)`;
    - `IntMarket = (...)/3.7` (divsd), giving `f32(sum / 3.7)`.
  - `LaborBase > 1.3` is a double comparison (comisd). The JS compare is identical.
  - `NormResPop = ResPop / 8` is integer division first, then conversion to float.
  - Float to short (TotalPop, MiscHis[1] = (short)EMarket, and `RValve += Rratio` etc.) is cvttss2si to int32 and then the low 16 bits, giving `s16(ftoi(x))`.
  - Float constants are stored as `f32(1.3)`, `f32(1.2)`, `f32(1.1)`, `f32(.98)`.
- UpdateFundEffects: `(float)Spend / (float)Fund` is divss. `* 32.0` and `* 1000.0` are done in **double** (mulsd), followed by cvttsd2si. So the product is NOT rounded to float: `s16(ftoi(f32(a/b) * 1000.0))`. This one is easy to get wrong.
- CollectTax:
  - `RoadFund = int * RLevels[]` and `TaxFund = (int expr) * FLevels[]` are float multiplies (int converted to float first), truncated to QUAD.
  - The TaxFund integer part is evaluated left to right: `((TotalPop*LVAverage)/120)*CityTax`, then times the float.
  - RLevels and FLevels are stored as f32.
- EMarket: `= 6.0` / `= 4.0` / `(float)MiscHis[1]`, all exact.

## C quirks kept
- DoNilPower sets CChr but not CChr9 before SetZPower(). SetZPower's NUCLEAR/POWERPLANT test therefore uses a stale CChr9.
- ZonePlop calls SetZPower() with the CChr9 of the zone being replaced (stale).
- ZonePlop has no return value on success in C. I return 1, and no caller uses it.
- SetValves:
  - the dead loop `for (z=0;z<2;z++) temp = ...` is kept;
  - `z = CityTax + GameLevel` has no lower bound (a negative index would be UB in C, and is NaN here).
- SetSmoke writes each Map cell twice; the second write wins. DX2/DY2 are unused, as in C.
- DoSPZone AIRPORT writes `Map[SMapX+1][SMapY-1]` without a bounds check. With the flat index, SMapY=0 aliases into the previous column's last row, which matches C's contiguous column allocation.
- CollectTax computes `z = AvCityTax / 48` and never uses it.
- TakeCensus/Take2Census: the history scroll is kept exactly, including `if ((ResHis[x+1] = ResHis[x]) > Max) Max = ResHis[x]`. Take2Census copies `[0]` into `[120]` for crime, pollution and money.
- DoRoad: on deterioration it can return before the bridge and density logic. `RoadTotal` is increased by 4 for bridges and by 1 more for heavy traffic.

## Integer widths
- short globals incremented with `++` (the Pop counters, RoadTotal, RailTotal, Spdcycle, Fcycle, Scycle, AvCityTax, CrimeRamp, PolluteRamp) go through s16.
- Int16Array and Uint8Array stores wrap by themselves: RateOGMem `-= 20` and `+= amount<<2`, and FireStMap/PoliceMap `+= z`.
- `zscore - 26380` comparisons use s16 on both sides, as in C's `(short)` casts.
- `Rand(short range)`: `range++` is s16. Then `maxMultiple = 0xffff/range*range`.

## Rand order / evaluation order
No C call in these files takes two Rand calls as arguments of one call, so argument-order ambiguity does not come up. Several expressions mix arguments with Rand, for example `DoIndOut(tpop, Rand16() & 1)`, `x = SX - 20 + Rand(40)`, and `LHTHR + value + Rand(2) + BLBNCNBIT`. Each of these makes a single Rand call, so its order does not matter. Short circuits are kept, and these are the ones that matter for the stream:
- `TrfGood && (zscore > -350) && (... Rand16Signed())` in DoCommercial;
- `(CChr9 == FREEZ) || !(Rand16() & 7)` in DoResidential;
- `(!tpop) && !(Rand16() & 3)`;
- `!NoDisasters && !Rand(MltdwnTab[...])`;
- `!(Rand16()&3) && GetBoatDis() > 340`;
- `GetBoatDis() < 300 || !(Rand16()&7)`;
- `(score == hscore) && !(Rand16()&7)` in BuildHouse.

## Uncertain
- The `MakeTraf` return value is passed through s16, assuming the C `short TrfGood` truncation. It is harmless if traf.ts returns -1/0/1.
- `GetSprite(C.SHI) === null`: I checked sprite.ts, and GetSprite returns `Sprite | null`, so this comparison is safe.

## Shared files
I made no changes to the shared files.
