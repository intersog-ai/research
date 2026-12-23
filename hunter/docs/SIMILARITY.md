# Similarity check

The agents were told not to look at, search for or fetch any other port, and to work only from the 1997 C source in the run folder. This was an instruction, not a network block.

Check: identifier 6-grams and comment lines of each TypeScript module, compared with the 1997 C file and with the same file in vlang/doom (a C-to-V translation, commit 74995f7). Copying would show as text shared with the port but absent from the C original.

| Measure | Result |
|---|---|
| TypeScript identifier 6-grams | 18,602 |
| shared with the C original | 18.7% |
| shared with the V port | 8.9% |
| shared with the V port but not with the C original | 103 (0.55%) |
| comment lines of 5+ words | 786 |
| shared with the V port but not with the C original | 0 |

The 103 shared n-grams are local variable lists that both translations moved out of C declarations (for example `leadx leady trailx traily newx newy`) and in-game message strings both inlined from the C headers. Per-file numbers: `docs/similarity.json`. Script: `tools/similarity.py`.
