# Method (Legacy Track pattern, run 2)

1. **Freeze.** The 1997 source release, built unchanged as a 32-bit binary (gcc 13, -m32 -O0). Video, sound and network replaced by stub files; nothing in the game core touched. One config line raises game memory (F1).
2. **Oracle.** A loop replaces the main loop at the video-init hook: it plays a demo, runs the game ticker once per tic and prints an FNV-1a hash of the full game state (docs/STATE.md). A second build clears every allocation, through a link-time wrapper, to measure what leftover memory does (F2).
3. **Golden runs.** 44 demos written by a seeded input script (`golden/mkdemo.py`), across all 32 maps, every skill, fast, respawn and no-monster options, and one 15-minute run. The scripted player dies and respawns often, which exercises level reloads.
4. **Scaffold.** Constants and data tables were dumped from the compiled oracle (exact values), plus hand-written types, globals, fixed-point helpers and the hash harness, the twin of the oracle loop.
5. **Port.** Five agents in parallel, one group of C files each, one brief (`ts/PORTING.md`): transliterate, do not redesign, keep the bugs, check evaluation order in the disassembly, write notes with an estimate before checking the clock.
6. **Prove.** Every run compared tic by tic, one process per run; a field-level diff tool for divergences; coverage over all runs; a similarity check against an existing port.
7. **Cost.** Tokens, tool calls and wall time per agent, from the tool's own usage report (docs/COST.md).

Changes from run 1: cost logging per agent; a second oracle that clears memory; a similarity check; a browser app whose live play records a demo the original can replay.
