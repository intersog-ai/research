#!/bin/sh
# Build the R2 oracle: the 1997 source unchanged, 32-bit, plus three stub files and the oracle loop.
set -e
SRC=${SRC:-../upstream/doom/linuxdoom-1.10}
OUT=${OUT:-build}
mkdir -p $OUT
CF="-m32 -g -O0 -DNORMALUNIX -DLINUX -w -fno-strict-aliasing -I$SRC"
OBJS=""
for f in doomdef doomstat dstrings i_net tables f_finale f_wipe d_main d_net d_items i_system g_game m_menu m_misc m_argv m_bbox m_fixed m_swap m_cheat m_random am_map p_ceilng p_doors p_enemy p_floor p_inter p_lights p_map p_maputl p_plats p_pspr p_setup p_sight p_spec p_switch p_mobj p_telept p_tick p_saveg p_user r_bsp r_data r_draw r_main r_plane r_segs r_sky r_things w_wad wi_stuff v_video st_lib st_stuff hu_stuff hu_lib s_sound z_zone info sounds i_main; do
  gcc $CF -c $SRC/$f.c -o $OUT/$f.o; OBJS="$OBJS $OUT/$f.o"
done
for f in stubs/i_video stubs/i_sound oracle; do
  b=$(basename $f); gcc $CF -c $f.c -o $OUT/$b.o; OBJS="$OBJS $OUT/$b.o"
done
gcc -m32 $OBJS -lm -o $OUT/oracle
gcc -m32 -w -c stubs/zero.c -o $OUT/zero.o && gcc -m32 $OBJS $OUT/zero.o -Wl,--wrap=Z_Malloc -lm -o $OUT/oracle-zeroed
echo built $OUT/oracle
