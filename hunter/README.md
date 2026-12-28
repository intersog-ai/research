# Hunter: an unofficial remake of the original Doom, with Claude as the opponent

Research run R2. Play it in a browser: https://canyoubeatai.app/hunter/

One hunter comes for you. Claude gives him new orders every few seconds and plans the next round from how you moved.

There are two parts:

1. **The rewrite.** Five AI agents rewrote the game core of Doom (1993), from the source code id Software released, from C to TypeScript, function by function. A headless build of the unchanged C is the reference. 44 recorded runs, 121,800 steps, are compared field by field after every step. 43 of 44 runs are identical against the original with cleared memory. In the 44th, one pointer to a freed object differs, and the game never reads it. Details: [docs/EQUIVALENCE.md](docs/EQUIVALENCE.md), [docs/FINDINGS.md](docs/FINDINGS.md).
2. **The game.** On top of that core: new movement, aiming and collision ([docs/CHANGES.md](docs/CHANGES.md)), a hunter, and a 3D view. All changes sit behind switches, so the original behavior is still there.

## What we know about the AI, and what we do not
In a first test, Claude directed the monsters against a scripted player, 100 games on one map. The player died 49 times with the 1993 behavior, 75 times with one simple rule and 75 times with Claude. One simple rule did as well as the model. The public game adds a hunter with live orders. We have no results against people yet.

## Layout
- `ts/` the TypeScript core, the porting brief (`PORTING.md`) and each agent's notes.
- `oracle/`, `golden/`, `tools/` the headless C build, the recorded runs and hashes, the generators.
- `ai/` the hunter (`hunter.ts`) and the monster squad (`squad.cjs`).
- `web/g3d/` the game: page, 3D client, models, textures.
- `web/play/` shared helpers.
- `docs/` method, equivalence, findings, coverage, cost, changes since 1993.

The original C source is not copied here. Get it from https://github.com/id-Software/DOOM (commit a77dfb96cb91780ca334d0d4cfd86957558007e0) into `upstream/doom`.

The server that talks to Claude and keeps the scores is not included. It plays every finished round again from the key presses (`web/g3d/src/replay.js`) and counts only its own result. The game asks it for orders over HTTP. Without it, the game runs and the hunter follows his built-in plan.

## Build the game
Needs Node 22 or later and Python 3.
```
cd ts && npm ci && cd ../web/g3d && sh build.sh
```
Then serve `web/g3d/dist/` with any static web server.

This folder has the first building. The live game has 28: the data for the others (`m02.bin` to `m32.bin`, made from Freedoom's maps with `web/g3d/levels.py` and `web/g3d/lvpack.py`) is served from https://canyoubeatai.app/hunter/ and is not stored here.

## Repeat the comparison with the original
Put Freedoom's `freedoom2.wad` (https://freedoom.github.io) at `oracle/wad/doom2.wad`, then:
```
cd oracle && ./build.sh && cd ../golden && ./make_golden.sh && ./make_golden_zeroed.sh
cd ../ts && npm ci && HASHES=hashes-zeroed sh compare-all.sh
```

## License
Code: GNU General Public License, version 2 ([LICENSE](LICENSE)). Notices and the licenses of the art and sound: [NOTICE.md](NOTICE.md). Research by Intersog. Provided as is. DOOM is a trademark of its owner; this is not an official product.
