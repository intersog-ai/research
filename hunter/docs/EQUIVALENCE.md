# Equivalence

44 golden runs (`golden/runs.txt`): MAP01 to MAP32 at skill 3, five random-input runs at skill 4, three at skill 5, one each with fast monsters, respawning monsters and no monsters, and one run of 31,500 tics (15 minutes). 121,800 tics in total. State hashed after every tic (`docs/STATE.md`).

| Comparison | Runs identical on every tic | Notes |
|---|---|---|
| TypeScript vs oracle with cleared allocations (`oracle-zeroed`) | 43 of 44 | g29: one dangling pointer field differs from tic 1407 (F3); all other fields identical to the end |
| TypeScript vs original oracle | 19 of 44 | the other 25 differ only in fields C never initialised (F2) |
| Original oracle vs cleared oracle, full state at the final tic | 43 of 44 | the 44th: one unread door countdown |
| A run recorded live in the browser app (600 tics), TypeScript vs cleared oracle | identical | the app writes your input as a v1.10 demo |
| Slim WAD used by the browser vs full IWAD, 9 runs | identical | the core reads only map, texture and flat data |

Reproduce: `oracle/build.sh`, `golden/make_golden.sh`, `golden/make_golden_zeroed.sh`, then `HASHES=hashes-zeroed ./compare-all.sh`.
