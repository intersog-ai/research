# R1 porting brief: Micropolis sim core, C to TypeScript

Goal: a TypeScript sim core that is bit-for-bit equivalent to the C original. A port is right when it produces the same state as the C oracle on every frame. The oracle is `../oracle/oracle`, and its golden runs are in `../golden`.

C source (read-only): `/home/claude/micropolis/micropolis-activity/src/sim/` (headers in `headers/`). Upstream commit c98f6b0, GPLv3.

## Already written (do not change without saying so in your notes)
- `src/core/consts.ts`: every numeric `#define` from sim.h, plus the world sizes. Import with `import * as C from './consts'`.
- `src/core/state.ts`: `G` holds every file-scope global of the C sources. Read and write `G.Name`. Do not create module-level copies of globals.
- `src/core/cint.ts`: integer and float helpers: `s16 u16 s8 u8 i32 u32 f32 idiv ftoi ABS`.
- `src/core/rand.ts`: `sim_rand`, `sim_srand`.
- `src/core/stubs.ts`: UI no-ops and a few state setters. See SYMBOLS.md under `stubs`.
- `src/core/harness.ts`: the twin of `oracle/main.c`. `src/compare.ts` checks a run against the golden runs.
- `SYMBOLS.md`: which module exports each C function. Import from the owning module by the exact C name. Circular imports are fine because everything is a function.

## Rules
1. **Transliterate. Do not redesign.** Keep each C function as an exported TS function with the same name, the same statement order and the same control flow. Rename nothing and merge nothing. Fix no bugs. A C bug is behaviour, so it stays; note it in your notes file.
2. **Integer widths.** Every assignment to a `short` global or array element goes through `s16()`, unless the value provably fits. Int16Array stores already wrap. `int` and `QUAD` (32-bit in this build) use `| 0`. `Byte` arrays are Uint8Array, which wraps on store. `char` arrays are Int8Array. Watch these:
   - `short` locals that overflow;
   - `short x = a * b`;
   - comparisons involving `Map` values, which are signed shorts (PWRBIT 0x8000 makes them negative; Int16Array keeps that).
3. **Division.** C integer `/` truncates toward zero, so use `idiv(a,b)` or `Math.trunc`. Use `>>` only where the C code uses `>>`. `%` behaves the same in JS.
4. **Floats.** C `float` is IEEE single precision. Wrap every float result in `f32()` (Math.fround), including intermediates when C would store or cast to float. A float to int cast is `ftoi()`. Integer math promoted to float follows C rules: an int times a float gives a float, so `f32(int * f32val)`. Double literals in C (`1.0`) promote to double when an operand is float; reproduce the C type rules carefully.
5. **2D arrays.**
   - `Map[x][y]` becomes `G.Map[x*C.WORLD_Y + y]`.
   - `PopDensity[x][y]` (and every HWLDX×HWLDY map) becomes `[x*C.HWLDY + y]`.
   - `TerrainMem[x][y]` becomes `[x*C.QWY + y]`.
   - `short A[SmX][SmY]` becomes `[x*C.SmY + y]`.
   - C memory order is preserved, so code that walks a pointer over a whole array still maps onto a flat index.
6. **Pointers and out-params.**
   - `short *` out-params become a small object or a returned tuple; keep the semantics.
   - Pointer arithmetic over a history array becomes an index offset (`ResHis + 120` becomes an offset of 120).
7. **Statics.** A `static` local inside a function becomes a module-level `let` next to the function, with the same initial value. Static const tables become module-level `const`.
8. **goto.** Use labeled blocks or loops that keep the exact semantics.
9. **Randomness.** Call `Rand`, `Rand16` and `Rand16Signed` (from sim.ts) in exactly the same places and order as C, including inside conditions. The random stream is the most common source of divergence: `a() && Rand16()` short-circuits in both languages, but argument evaluation order can differ. If C evaluates `f(Rand16(), Rand16())`, the order is unspecified. Check gcc's order for x86-64 at -O0: arguments are usually evaluated right to left. Look at the disassembly if unsure, and note it.
10. **Sprites.**
    - `sim->sprite` (list head) is `G.spriteList`. `sim->sprites` is `G.sprites`.
    - The `SimSprite` fields are in `state.ts` (`Sprite`).
    - Sprite lists keep the C insertion order (new sprites are pushed at the head).
11. **UI.** Calls into Tcl, X or views: if the C function only draws or notifies, port it as a no-op that keeps any state side effects. `view` may be `{}` or null; never read view fields that decide sim state. The oracle passes `view = NULL` to tools.
12. **Style.** TypeScript strict, ES modules, no external deps, no `any` unless needed. Put a one-line comment at the top of each module: `// Port of <file>.c (Micropolis, GPLv3). Transliterated; see notes/<agent>.md`.

## Checking your work
- `npx tsc --noEmit -p .` will report missing modules until every agent finishes. Errors in your own files must be zero apart from imports of modules that do not exist yet.
- When everything exists: `npx tsx src/compare.ts all` (or one run id such as `g01`). It prints the first divergent frame and the fields that differ.
- For a full state dump at a frame from C: `cd ../oracle && FULL=<frame> ./oracle load ../cities/kyoto.cty 1 <frame>`. This writes `full_<frame>.json` (raw arrays, sprites, scalars). Compare it with the same arrays from `G`.

## Notes (required)
Write `notes/<your-agent-name>.md`:
- the files you ported, with their line counts;
- the time you took;
- every C quirk or bug you kept;
- every place where you were unsure about C semantics (order of evaluation, float rules, overflow);
- anything you had to change in a shared file. This record is the research data. Be specific and honest, failures included.
