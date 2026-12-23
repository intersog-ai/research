# notes/game.md (agent "game", agent E in SYMBOLS.md)

- Start: 2026-11-29 04:21:58 UTC (date -u). End: 2026-11-29 04:29:36 UTC (date -u, run before writing these notes).
- My estimate, made before I ran the closing `date -u`: about 35 minutes. The clock says about 8 minutes of wall time. I cannot reconcile the two from inside the session, so I report both numbers.

## Files

| C file (lines) | TS file (lines) | What is ported |
|---|---|---|
| w_wad.c (577) | src/core/w_wad.ts (336) | all functions. W_Profile throws (zone dump to a file) |
| p_setup.c (708) | src/core/p_setup.ts (558) | all functions. P_Init skips R_InitSprites |
| r_data.c (849) | src/core/r_data.ts (275) | R_InitData, R_InitTextures, R_InitFlats, R_FlatNumForName, R_CheckTextureNumForName, R_TextureNumForName. The renderer functions throw. R_PrecacheLevel is re-exported from stubs.ts |
| r_sky.c (62) | src/core/r_sky.ts (19) | R_InitSkyMap and the sky globals |
| g_game.c (1690) | src/core/g_game.ts (961) | the game-state functions in full. G_BuildTiccmd, G_Responder, G_DoLoadGame, G_DoSaveGame, G_WriteDemoTiccmd, G_RecordDemo, G_BeginRecording and G_TimeDemo throw `not ported` |

I checked the results against the oracle under gdb, with a breakpoint at P_SpawnSpecials on g01. To run the TS side I put stub files for the missing p_ceilng, p_plats and p_lights modules in a throwaway copy under /tmp, then deleted the copy. These values match: numtextures 963, firstflat 3363, numflats 246, skyflatnum 120, skytexture 229, numsectors 211, numlines 1274, bmapwidth 20, bmapheight 27, sectors[5].blockbox, soundorg and linecount, segs[7].angle 2684354560 (unsigned), nodes[3].children {32772, 32773}, and sectors[3] floorpic and ceilingpic. I could not compare per-tic hashes because three modules do not exist yet.

## Shared files
- I did not edit any shared file.
- Globals I added with `G.x ??=`, because they were missing from state.ts:
  - from w_wad.ts: `lumpcache`, `reloadlump`, `reloadname`;
  - from r_data.ts: `texturewidthmask`;
  - from r_sky.ts: `skytexturemid`;
  - from g_game.ts: `consistancy` (4 x Int16Array(12)), `gamekeydown`, `turnheld`, `mousearray`, `mousex`, `mousey`, `joyxmove`, `joyymove`, `joyarray`, `savegameslot`, `savedescription`, `statcopy`, `savename`, `wipegamestate` (d_main.c, GS_DEMOSCREEN), `automapactive` (am_map.c), `ticdup` (d_net.c), `maxammo` (p_inter.c, {200,50,300,50}). g_game.ts also fills `G.wminfo` with the wbstartstruct_t fields, including `plyr[4]`. `maxammo` belongs to p_inter.c. If agent B also adds it with `??=`, both define the same values and nothing breaks.
- `ticdup` is 0 in d_net.c until D_CheckNetGame sets it to doomcom->ticdup, which is 1. The harness does not run D_CheckNetGame, so I start it at 1. With 0, `gametic/ticdup` would divide by zero.
- A lumpinfo entry is `{name, handle, position, size}`. `handle` holds the file's bytes, standing in for the C file descriptor. It is null for a `~` reload file (C: -1).

## C quirks and bugs kept
- **G_DoLoadLevel:** `memset(mousebuttons, 0, sizeof(mousebuttons))` uses the size of a pointer (4 bytes = one boolean), so only `mousebuttons[0]` (`mousearray[1]`) is cleared. The same holds for joybuttons. Kept.
- **G_DoLoadLevel:** `gamemode == pack_tnt` and `gamemode == pack_plut` compare a GameMode_t with GameMission_t values. pack_tnt is 2, which equals commercial. Kept, using the C constants.
- **G_DoLoadLevel and P_SetupLevel order:**
  - G_DoLoadLevel: skyflatnum = R_FlatNumForName("F_SKY1"), then skytexture, levelstarttic, wipegamestate, gamestate, reborn and frags, P_SetupLevel, displayplayer, starttime, gameaction, then the input clears.
  - R_InitSkyMap does not set skyflatnum in this version (that line is commented out in r_sky.c). It sets only skytexturemid.
  - P_SetupLevel: totals, wminfo, kill/item/secret counts, viewz = 1, S_Start, P_InitThinkers, W_Reload, lump lookup, leveltime = 0, then the loads in C order (blockmap, vertexes, sectors, sidedefs, linedefs, subsectors, nodes, segs), reject, P_GroupLines, bodyqueslot = 0, deathmatch_p = 0, P_LoadThings, deathmatch spawns, iquehead = iquetail = 0, P_SpawnSpecials, R_PrecacheLevel if precache. G_DoPlayDemo sets precache false around G_InitNew, so R_PrecacheLevel is not called during demo playback.
- **P_LoadThings:** `break` instead of `continue` on a Doom II monster in a non-commercial game. Unreachable here (gamemode is commercial), but kept.
- **G_InitNew:** for -fast, or for nightmare when the previous gameskill was not nightmare, it halves `states[S_SARG_RUN1..S_SARG_PAIN2].tics` and sets the speeds of the three missiles in the shared data.ts objects. The reverse branch doubles them. This depends on the previous gameskill (initially 0) and persists for the life of the process, as in C.
- **G_PlayerReborn:** memset of the whole player_t, done in place so that mobj.player references stay valid. Arrays are filled with 0, the ticcmd and the psprites are zeroed field by field, and pointers are set to null. frags, killcount, itemcount and secretcount are saved and restored. Then usedown/attackdown, PST_LIVE, MAXHEALTH, pistol, fist and pistol owned, 50 clip and maxammo are set. didsecret, message, cheats, powers, cards and backpack are cleared, as in C.
- **G_ReadDemoTiccmd:**
  - forwardmove and sidemove are `(signed char)`;
  - angleturn is `((unsigned char)*demo_p++)<<8`, which is 0..65280, stored into a short, so values of 128 and above become negative (s16);
  - buttons is an unsigned byte;
  - consistancy and chatchar stay 0 from the zeroed netcmd copy.
- **G_Ticker:** netcmds are always zero, so each player's cmd is zeroed in place, then G_ReadDemoTiccmd overwrites it. These stay as in C:
  - the turbo message ("Green:  is turbo!", with player_names from hu_stuff.c);
  - the consistancy check, skipped for netdemo;
  - BT_SPECIAL pause and savegame;
  - the GS_LEVEL tickers.
- **G_CheckSpot:** `an = (ANG45 * (angle/45)) >> ANGLETOFINESHIFT` is an unsigned multiply (Math.imul, then `>>> 0`) followed by a logical shift. angle/45 truncates toward zero. In the first-spawn loop, `players[i].mo->x` is dereferenced without a null check (C would crash; TS throws a TypeError).
- **G_WorldDone:** the case 15/31 fall-through into F_StartFinale when secretexit is set. Kept.
- **G_CmdChecksum:** `sizeof(*cmd)/4 - 1` = 1, so only the first int (forwardmove | sidemove<<8 | angleturn<<16) is summed.
- **W_CheckNumForName:** scans backwards and compares the 8 bytes exactly. The search name is upper-cased; the directory names are not. A lump stored in lower case in a WAD is never found, as in C. strupr and ExtractFileBase map only a-z (C-locale toupper). ExtractFileBase raises I_Error at a 9th character.
- **P_GroupLines:** `(bbox[R]+bbox[L])/2` wraps in 32-bit before the division (`| 0`, then idiv). The blockbox sums are taken through `>>`, which wraps to int32 as gcc does. In C, each sector->lines points into one shared buffer. Here each sector gets its own array with the same contents, and the miscount check is kept.
- **P_LoadSegs:** `angle = SHORT(angle)<<16` is kept as unsigned (`>>> 0`). A sidenum of -1 on the chosen side would index sides[-1] (garbage in C, a TypeError in TS). Not reached on valid maps.
- **Signed indices:** vertex, sector and linedef indices are read as signed shorts, as in C. node children are unsigned shorts. The texture and flat numbers stored into short fields go through s16.
- **G_CheckDemoStatus:** with singledemo it calls I_Quit, which throws QuitSignal. D_AdvanceDemo, D_PageTicker and M_ScreenShot are local functions that throw, because d_main.c and m_misc.c are not ported.

## Uncertain or not covered
- If a demo contained BT_SPECIAL|BTS_SAVEGAME, G_Ticker would set ga_savegame, and on the next tic G_DoSaveGame would throw. In C it writes a savegame file, which does not change the hashed state but does reset gameaction. No golden run is expected to do this. I did not check the 44 demo streams for that button pattern.
- If a demo had no 0x80 marker, G_ReadDemoTiccmd would read past the buffer: undefined bytes in TS, garbage in C.
- If the REJECT lump were shorter than numsectors², reads past its end would give undefined in TS and the bytes after the lump in C.
- G.blockmaplump is a copy (an Int16Array of the whole lump, read little-endian), not a view, because a lump can start at an odd file offset. Nothing writes to it.
- `W_LumpLength / sizeof` is an unsigned division in C. Lengths are non-negative, so idiv gives the same result.
- No expression in my files makes two P_Random calls, so I did not need to read the objdump. G_DeathMatchSpawnPlayer makes a single `P_Random() % selections` call.
- R_InitTextures still makes the W_GetNumForName("S_START"/"S_END") calls (which can raise I_Error) and the missing-patch check. It skips the printf progress output, the column lookup and R_GenerateLookup. texturetranslation and flattranslation have numtextures+1 and numflats+1 entries. The last entry is 0 here; in C it is uninitialized.
