#!/bin/sh
# Builds the headless oracle from upstream micropolis (github.com/SimHacker/micropolis, commit c98f6b0).
# Usage: MICROPOLIS=/path/to/micropolis ./build.sh
set -e
S="${MICROPOLIS:-$HOME/micropolis}/micropolis-activity/src/sim"
INC="-I$S/headers -I$S/../tclx/src -I$S/../tk -I$S/../tcl -I/usr/include/X11"
CF="-O0 -w -DOSF1 -DIS_LINUX -DNO_AIRCRASH"
mkdir -p obj
for f in s_alloc s_disast s_eval s_fileio s_gen s_init s_msg s_power s_scan s_traf s_zone w_tool w_sprite w_budget w_con w_stubs g_ani; do
  gcc -c $CF $INC "$S/$f.c" -o obj/$f.o
done
# P-F5: the pinned-seed RandomlySeedRand lives in stubs.c; the original is renamed out of the way.
gcc -c $CF -DRandomlySeedRand=RandomlySeedRand_wallclock $INC "$S/s_sim.c" -o obj/s_sim.o
# rand.c with its state exported for the per-frame dump (no logic change).
sed 's/^static unsigned QUAD next = 1;/unsigned QUAD next = 1;\nunsigned int rng_state(void){ return (unsigned int)next; }/' "$S/rand.c" > rand_o.c
gcc -c $CF $INC rand_o.c -o obj/rand.o
gcc -c $CF $INC stubs.c -o stubs.o
gcc -c -w xstubs.c -o xstubs.o
gcc -c $CF $INC main.c -o main.o
gcc main.o stubs.o xstubs.o obj/*.o -lm -o oracle
echo "built ./oracle"
