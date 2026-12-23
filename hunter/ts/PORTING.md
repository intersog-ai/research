# R2 porting brief: the 1997 game core, C to TypeScript

Goal: a TypeScript game core that is bit-for-bit equivalent to the C original. A port is right when it produces the same state as the C oracle after every tic. The oracle is `../oracle/build/oracle`. The golden runs are in `../golden`: 44 demos, 121,800 tics.

C source (read-only): `../upstream/doom/linuxdoom-1.10/`. This is the 1997 source release, GPLv2. Read the C file you port, all of it, before you write code.

**Do not look at, search for, or fetch any other port of this game** (no web, no git clone, no packages). Work only from the C source in this folder. Your output will be checked for similarity against known ports, and the result is published.

## Already written (do not change; if you must, say so in your notes)
- `src/core/consts.ts`: every enum member and numeric `#define` from the headers, evaluated (`import * as C from './consts'`). `angle_t` constants such as `ANG180` are unsigned numbers.
- `src/core/data.ts`: `states`, `mobjinfo`, `finesine`, `finecosine` (a subarray of finesine at FINEANGLES/4, as in C), `finetangent`, `tantoangle`, `sprnames`. These are dumped from the compiled oracle, so they are exact. `state_t.action` is the C action name, a string, or null.
- `src/core/actions.ts`: `ACTIONS[name]` resolves an action name to its function. To call a state action: `const a = st.action; if (a) ACTIONS[a](mobj)`. Psprite actions take `(player, psp)`.
- `src/core/defs.ts`: classes for every struct the core uses, with the C field names. Pointers are object references or null. `state_t*` is a `state_t` object from `data.ts` (C `&states[n]` becomes `states[n]`, `st - states` becomes an index lookup). Thinkers: `mobj_t` and the sector special structs extend `thinker_t`. `thinker.function` holds the function itself, null, or -1 (removed). C `(actionf_p1)P_MobjThinker` becomes `P_MobjThinker`.
- `src/core/state.ts`: `G` holds every non-static file-scope global of the ported C files, with its C initial value. Read and write `G.name`. Do not keep module-level copies of those. A `static` global or a static local stays in your module as a module-level `let`. If you need a global that is missing from G, add it at the top of your own module as `G.name ??= <initial value>` and list it in your notes.
- `src/core/cint.ts`: `i32 u32 s16 u16 s8 u8 idiv udiv cabs FixedMul FixedDiv FixedDiv2`.
- `src/core/stubs.ts`: sound, status bar, HUD, automap, menu, `I_Error` (throws), `I_Quit` (throws QuitSignal), and the intermission and finale (they throw; no golden run reaches them).
- `src/core/harness.ts`: the twin of `oracle/oracle.c`. `src/compare.ts` checks one run; `src/diff.ts <id> <tic>` prints the first differing fields at one tic.
- `SYMBOLS.md`: which module exports each C function. Import from the owning module by the exact C name. Circular imports are fine, because everything is a function that is called after all modules have loaded.

## Rules
1. **Transliterate. Do not redesign.** Each C function becomes an exported TS function with the same name, the same statement order and the same control flow. Rename nothing and merge nothing. Fix no bugs. A C bug is behaviour, so it stays; write it in your notes.
2. **Integer widths (32-bit x86 build).** `int` and `fixed_t` use `| 0` after arithmetic that can overflow (`+ - *` of large values, shifts). Use `Math.imul` for int multiplication that can exceed 2^53 or must wrap. `angle_t` is unsigned 32-bit: keep angles as `>>> 0`, and watch unsigned comparisons and unsigned right shifts (`angle >> ANGLETOFINESHIFT` on an angle_t is `>>> 19`). `short` fields and locals wrap with `s16()`. `char` is signed. `byte` and `unsigned char` are unsigned.
3. **Mixed signed and unsigned.** C converts int to unsigned when one operand of a comparison or arithmetic is unsigned. This matters for angles and for `(unsigned)` casts. Reproduce it exactly.
4. **Division.** C int `/` truncates toward zero: `idiv`. Unsigned division: `udiv`. `%` matches JS for ints.
5. **Fixed point.** Always `FixedMul` and `FixedDiv` from cint.ts, never `a * b / 65536`.
6. **Randomness.** `P_Random` (game) and `M_Random` (menu) live in `m_random.ts`. Call P_Random in exactly the same places and order as C. When C evaluates two calls in one expression, such as `P_Random() - P_Random()` or `f(P_Random(), P_Random())`, the order is decided by gcc, not the language. For this build (gcc 13, -m32 -O0) check the disassembly of the oracle object (`objdump -d -M intel ../oracle/build/<file>.o`) and note what you found.
7. **Arrays and pointers.** C arrays of structs become arrays of objects. A pointer into an array (`seg_t* seg = &segs[i]`) becomes the object; pointer arithmetic becomes an index. A `short*` or `byte*` into a lump becomes a typed array plus an offset. Lumps from the WAD are little-endian bytes: read with DataView or typed arrays and the right signedness.
8. **Statics.** A `static` local becomes a module-level `let` beside the function, with the same initial value.
9. **goto.** Labeled blocks or loops with the same semantics.
10. **Overflow bugs.** Fixed arrays that the C overruns (for example `spechit[8]`, `intercepts[128]`, `activeceilings`, `activeplats`) overwrite neighbouring memory in C. Do not emulate memory corruption; keep the C bounds check (or the lack of one) as written, and throw an Error with the message `OVERFLOW <array>` at the point where C would write past the end. Note it.
11. **Style.** TypeScript, ES modules, no external dependencies. First line of each module: `// Port of <file>.c (1997 source release, GPLv2). Transliterated; see notes/<agent>.md`.

## Checking your work
- `npx tsc --noEmit -p .` will report missing modules until every agent finishes. Errors in your own files must be zero apart from imports of modules that do not exist yet.
- When all modules exist: `npx tsx src/compare.ts g01` (one run per process) and `npx tsx src/diff.ts g01 <tic>`.

## Notes (required, this is the research data)
Write `notes/<your-agent-name>.md`:
- the start and end time (run `date -u` at the start and at the end) and the files you ported with their C line counts;
- every C quirk or bug you kept;
- every place where you were unsure about C semantics (evaluation order, signedness, overflow, float);
- your own estimate of how long the work took, written before you check the clock;
- anything you changed or added in a shared file. Be specific and honest, failures included.
