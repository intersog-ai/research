# R1: a 1989 city simulator, rewritten in TypeScript by AI agents, checked against the original frame by frame

**Status:** research release v1.0, December 2026.

R1 is run 1 of the Intersog Labs Legacy Track. It takes the simulation core of Micropolis, the open-source release (GPLv3, 2008) of a city simulator first written in 1989.

- Five AI agents rewrote that core in TypeScript.
- The original C code was compiled headless as an oracle.
- Thirty reference runs prove the two produce the same state on every frame.

| Result | Value |
|---|---|
| C ported | 11,401 lines |
| TypeScript written by agents | 8,076 lines |
| Reference runs | 30 |
| Frames compared | 200,830 |
| Divergent frames | 0 |
| Line coverage of the TS core | 80.2% |
| Branch coverage of the TS core | 88.5% |

**Main finding (F8).** In the original game, the screen renderer writes into the simulation. A one-character comparison in the pollution code (`>` where `>=` was meant) makes the renderer's tile animation change how a city grows. In one shipped city, after 4,800 frames, the population is 58,560 with the window closed and 86,620 with it open. Details: docs/FINDINGS.md.

## Repository layout

| Path | What |
|---|---|
| `oracle/` | Headless build of the original C sim core, with stubs and the frame-dump harness (`main.c`). |
| `golden/` | The 30 reference runs: `runs.txt`, compressed outputs, MD5 manifest, tool scripts, `make_golden.sh`. |
| `cities/`, `res/` | Shipped city files and scenario files from upstream. |
| `ts/src/core/` | The TypeScript core: 17 modules ported by agents, plus the shared scaffold. |
| `ts/src/compare.ts` | Equivalence check against a golden run. |
| `ts/PORTING.md` | The one brief all five agents received. |
| `web/` | The playable browser app: a new front end on the verified core. |
| `docs/` | FINDINGS, METHOD, EQUIVALENCE, COVERAGE, LICENSING and the agents' own notes. |
| `coverage/` | HTML coverage report. |

## Repeat it

```sh
# 1. Oracle. Needs gcc, X11, Xpm and Xext headers, and upstream micropolis at c98f6b0 (see oracle/BUILD.md).
cd oracle && ./build.sh && cd ..
./golden/make_golden.sh          # rebuilds all 30 runs, about a minute

# 2. TypeScript core
cd ts && npm install && npx tsc --noEmit -p .
for g in $(cut -d" " -f1 ../golden/runs.txt); do npx tsx src/compare.ts $g; done

# 3. Web app
cd ../web && npx esbuild src/app.ts --bundle --format=iife --minify --outfile=app.js && python3 -m http.server
```

## Licence and names

The code is free software under the GNU GPL v3 or later, with the additional terms of the upstream release. NOTICE.md reproduces those terms. LICENSE holds the GPL text.

This is a modified version and not the original program. No trademark rights are granted, and it has no affiliation with Electronic Arts Inc. The playable app has its own name. See docs/LICENSING.md.
