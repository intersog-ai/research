# Building the oracle

1. Install the dependencies. On Ubuntu 24.04: `apt-get install gcc libx11-dev libxpm-dev libxext-dev`. X11 is needed for headers only. Nothing opens a display.
2. Clone upstream and check out the frozen commit: `git clone https://github.com/SimHacker/micropolis && cd micropolis && git checkout c98f6b0`.
3. Build: `MICROPOLIS=/path/to/micropolis ./build.sh`.
4. Check it: `./oracle load ../cities/kyoto.cty 1 3000 | md5sum` should print the same value on every run.

Flags:

| Flag | Effect |
|---|---|
| `-DOSF1` | 32-bit QUAD, as on the original platform |
| `-DNO_AIRCRASH` | as in the upstream makefile |
| `-DRandomlySeedRand=RandomlySeedRand_wallclock` | swaps the wall-clock seed for the pinned seed in stubs.c (patch P-F5) |

No other change is made to the upstream sources.

Harness: `main.c`.

| Mode | Command |
|---|---|
| Generate terrain | `oracle gen <seed> <frames> [script]` |
| Load a city | `oracle load <city.cty> <seed> <frames> [script]` |
| Load a scenario | `RESDIR=../res oracle scen <n> <seed> <frames>` |

Environment variables:
- `DISASTERS=1` turns disasters on.
- `ANIM=1` runs one renderer animation step per frame.
- `FULL=<frame>` writes a full state dump.
