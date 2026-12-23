// Port of g_game.c (1997 source release, GPLv2). Transliterated; see notes/game.md
// Game-state parts only. Input building, the responder, save/load, screenshots and demo recording throw.
import { G } from './state';
import * as C from './consts';
import { states, mobjinfo, finecosine, finesine } from './data';
import { idiv } from './cint';
import { player_t, ticcmd_t, mapthing_t, mobj_t, pspdef_t } from './defs';
import {
  I_Error, I_Quit, I_GetTime, S_StartSound, S_PauseSound, S_ResumeSound,
  ST_Ticker, AM_Ticker, HU_Ticker, AM_Stop, WI_Start, WI_Ticker, F_StartFinale, F_Ticker,
} from './stubs';
import { W_CacheLumpName, W_CheckNumForName } from './w_wad';
import { R_FlatNumForName, R_TextureNumForName } from './r_data';
import { P_SetupLevel } from './p_setup';
import { P_Ticker } from './p_tick';
import { P_SpawnPlayer, P_SpawnMobj, P_RemoveMobj } from './p_mobj';
import { P_CheckPosition } from './p_map';
import { R_PointInSubsector } from './r_main';
import { P_Random, M_ClearRandom } from './m_random';

// Non-static globals of g_game.c and its neighbours that are missing from G (see notes/game.md).
G.consistancy ??= Array.from({ length: C.MAXPLAYERS }, () => new Int16Array(C.BACKUPTICS)); // short [MAXPLAYERS][BACKUPTICS]
G.gamekeydown ??= new Int32Array(256);   // NUMKEYS
G.turnheld ??= 0;
G.mousearray ??= new Int32Array(4);      // mousebuttons = &mousearray[1]
G.mousex ??= 0; G.mousey ??= 0;
G.joyxmove ??= 0; G.joyymove ??= 0;
G.joyarray ??= new Int32Array(5);        // joybuttons = &joyarray[1]
G.savegameslot ??= 0;
G.savedescription ??= '';
G.statcopy ??= null;
G.savename ??= '';
G.wipegamestate ??= C.GS_DEMOSCREEN;     // d_main.c
G.automapactive ??= 0;                   // am_map.c
G.ticdup ??= 1;                          // d_net.c: 0 in C until D_CheckNetGame sets doomcom->ticdup (1)
G.maxammo ??= Int32Array.from([200, 50, 300, 50]); // p_inter.c int maxammo[NUMAMMO]
G.skytexture ??= 0;
G.skyflatnum ??= 0;
if (G.wminfo.plyr === undefined) {
  G.wminfo.epsd = 0; G.wminfo.didsecret = 0; G.wminfo.last = 0; G.wminfo.next = 0;
  G.wminfo.maxkills = 0; G.wminfo.maxitems = 0; G.wminfo.maxsecret = 0; G.wminfo.maxfrags = 0;
  G.wminfo.partime = 0; G.wminfo.pnum = 0;
  G.wminfo.plyr = Array.from({ length: C.MAXPLAYERS }, () => ({ in: 0, skills: 0, sitems: 0, ssecret: 0, stime: 0, frags: new Int32Array(4), score: 0 }));
}

const SAVEGAMESIZE = 0x2c000;
const SAVESTRINGSIZE = 24;
const TURBOTHRESHOLD = 0x32;
const BODYQUESIZE = 32;
const DEMOMARKER = 0x80;
const SKYFLATNAME = 'F_SKY1';

// hu_stuff.c
const player_names = ['Green: ', 'Indigo: ', 'Brown: ', 'Red: '];

export function G_CmdChecksum(cmd: ticcmd_t): number {
  let i: number;
  let sum = 0;

  // sizeof(*cmd)/4 - 1 == 1: only the first int (forwardmove, sidemove, angleturn) is summed
  for (i = 0; i < 8 / 4 - 1; i++)
    sum = (sum + ((cmd.forwardmove & 0xff) | ((cmd.sidemove & 0xff) << 8) | ((cmd.angleturn & 0xffff) << 16))) | 0;

  return sum;
}

//
// G_BuildTiccmd
// Builds a ticcmd from all of the available inputs. Not reached: the driver never runs NetUpdate.
//
export function G_BuildTiccmd(cmd: ticcmd_t): void {
  throw new Error('G_BuildTiccmd: not ported');
}

// memcpy (cmd, &netcmds[i][buf], sizeof(ticcmd_t)) with netcmds all zero in this driver
function zero_ticcmd(cmd: ticcmd_t): void {
  cmd.forwardmove = 0; cmd.sidemove = 0; cmd.angleturn = 0;
  cmd.consistancy = 0; cmd.chatchar = 0; cmd.buttons = 0;
}

//
// G_DoLoadLevel
//
export function G_DoLoadLevel(): void {
  let i: number;

  // Set the sky map.
  // First thing, we have a dummy sky texture name,
  //  a flat. The data is in the WAD only because
  //  we look for an actual index, instead of simply
  //  setting one.
  G.skyflatnum = R_FlatNumForName(SKYFLATNAME);

  // DOOM determines the sky texture to be used
  // depending on the current episode, and the game version.
  // (gamemode is compared with GameMission_t values pack_tnt/pack_plut, as in C)
  if ((G.gamemode === C.commercial)
    || (G.gamemode === C.pack_tnt)
    || (G.gamemode === C.pack_plut)) {
    G.skytexture = R_TextureNumForName('SKY3');
    if (G.gamemap < 12)
      G.skytexture = R_TextureNumForName('SKY1');
    else
      if (G.gamemap < 21)
        G.skytexture = R_TextureNumForName('SKY2');
  }

  G.levelstarttic = G.gametic;        // for time calculation

  if (G.wipegamestate === C.GS_LEVEL)
    G.wipegamestate = -1;             // force a wipe

  G.gamestate = C.GS_LEVEL;

  for (i = 0; i < C.MAXPLAYERS; i++) {
    if (G.playeringame[i] && G.players[i].playerstate === C.PST_DEAD)
      G.players[i].playerstate = C.PST_REBORN;
    G.players[i].frags.fill(0);
  }

  P_SetupLevel(G.gameepisode, G.gamemap, 0, G.gameskill);
  G.displayplayer = G.consoleplayer;		// view the guy you are playing
  G.starttime = I_GetTime();
  G.gameaction = C.ga_nothing;
  // Z_CheckHeap ();

  // clear cmd building stuff
  G.gamekeydown.fill(0);
  G.joyxmove = G.joyymove = 0;
  G.mousex = G.mousey = 0;
  G.sendpause = G.sendsave = G.paused = 0;
  // C bug kept: sizeof(mousebuttons) is the size of a pointer (4), so only mousebuttons[0] is cleared
  G.mousearray[1] = 0;
  // same for joybuttons
  G.joyarray[1] = 0;
}

//
// G_Responder
// Get info needed to make ticcmd_ts for the players. Not reached by this driver.
//
export function G_Responder(ev: any): boolean {
  throw new Error('G_Responder: not ported');
}

//
// G_Ticker
// Make ticcmd_ts for the players.
//
export function G_Ticker(): void {
  let i: number;
  let buf: number;
  let cmd: ticcmd_t;

  // do player reborns if needed
  for (i = 0; i < C.MAXPLAYERS; i++)
    if (G.playeringame[i] && G.players[i].playerstate === C.PST_REBORN)
      G_DoReborn(i);

  // do things to change the game state
  while (G.gameaction !== C.ga_nothing) {
    switch (G.gameaction) {
      case C.ga_loadlevel:
        G_DoLoadLevel();
        break;
      case C.ga_newgame:
        G_DoNewGame();
        break;
      case C.ga_loadgame:
        G_DoLoadGame();
        break;
      case C.ga_savegame:
        G_DoSaveGame();
        break;
      case C.ga_playdemo:
        G_DoPlayDemo();
        break;
      case C.ga_completed:
        G_DoCompleted();
        break;
      case C.ga_victory:
        F_StartFinale();
        break;
      case C.ga_worlddone:
        G_DoWorldDone();
        break;
      case C.ga_screenshot:
        M_ScreenShot();
        G.gameaction = C.ga_nothing;
        break;
      case C.ga_nothing:
        break;
    }
  }

  // get commands, check consistancy,
  // and build new consistancy check
  buf = idiv(G.gametic, G.ticdup) % C.BACKUPTICS;

  for (i = 0; i < C.MAXPLAYERS; i++) {
    if (G.playeringame[i]) {
      cmd = G.players[i].cmd;

      zero_ticcmd(cmd); // memcpy (cmd, &netcmds[i][buf], sizeof(ticcmd_t)); netcmds are zero here

      if (G.demoplayback)
        G_ReadDemoTiccmd(cmd);
      if (G.demorecording)
        G_WriteDemoTiccmd(cmd);

      // check for turbo cheats
      if (cmd.forwardmove > TURBOTHRESHOLD
        && !(G.gametic & 31) && ((G.gametic >> 5) & 3) === i) {
        G.players[G.consoleplayer].message = `${player_names[i]} is turbo!`;
      }

      if (G.netgame && !G.netdemo && !(G.gametic % G.ticdup)) {
        if (G.gametic > C.BACKUPTICS
          && G.consistancy[i][buf] !== cmd.consistancy) {
          I_Error('consistency failure (%i should be %i)',
            cmd.consistancy, G.consistancy[i][buf]);
        }
        if (G.players[i].mo)
          G.consistancy[i][buf] = G.players[i].mo.x;   // stored to a short (Int16Array wraps)
        else
          G.consistancy[i][buf] = G.rndindex;
      }
    }
  }

  // check for special buttons
  for (i = 0; i < C.MAXPLAYERS; i++) {
    if (G.playeringame[i]) {
      if (G.players[i].cmd.buttons & C.BT_SPECIAL) {
        switch (G.players[i].cmd.buttons & C.BT_SPECIALMASK) {
          case C.BTS_PAUSE:
            G.paused ^= 1;
            if (G.paused)
              S_PauseSound();
            else
              S_ResumeSound();
            break;

          case C.BTS_SAVEGAME:
            if (!G.savedescription[0])
              G.savedescription = 'NET GAME';
            G.savegameslot =
              (G.players[i].cmd.buttons & C.BTS_SAVEMASK) >> C.BTS_SAVESHIFT;
            G.gameaction = C.ga_savegame;
            break;
        }
      }
    }
  }

  // do main actions
  switch (G.gamestate) {
    case C.GS_LEVEL:
      P_Ticker();
      ST_Ticker();
      AM_Ticker();
      HU_Ticker();
      break;

    case C.GS_INTERMISSION:
      WI_Ticker();
      break;

    case C.GS_FINALE:
      F_Ticker();
      break;

    case C.GS_DEMOSCREEN:
      D_PageTicker();
      break;
  }
}

// d_main.c and m_misc.c functions G_Ticker / G_CheckDemoStatus can reach; not ported (no golden run reaches them).
function D_PageTicker(): void { throw new Error('D_PageTicker: not ported'); }
function D_AdvanceDemo(): void { throw new Error('D_AdvanceDemo: not ported'); }
function M_ScreenShot(): void { throw new Error('M_ScreenShot: not ported'); }

//
// PLAYER STRUCTURE FUNCTIONS
// also see P_SpawnPlayer in P_Things
//

//
// G_InitPlayer
// Called at the start.
// Called by the game initialization functions.
//
export function G_InitPlayer(player: number): void {
  let p: player_t;

  // set up the saved info
  p = G.players[player];

  // clear everything else to defaults
  G_PlayerReborn(player);
}

//
// G_PlayerFinishLevel
// Can when a player completes a level.
//
export function G_PlayerFinishLevel(player: number): void {
  let p: player_t;

  p = G.players[player];

  p.powers.fill(0);
  p.cards.fill(0);
  (p.mo as mobj_t).flags &= ~C.MF_SHADOW;		// cancel invisibility
  p.extralight = 0;			// cancel gun flashes
  p.fixedcolormap = 0;		// cancel ir gogles
  p.damagecount = 0;			// no palette changes
  p.bonuscount = 0;
}

// memset (p, 0, sizeof(*p)) on the player object in place (mobjs keep pointing at the same player_t)
function memset_player(p: player_t): void {
  const z = new player_t() as any;
  const q = p as any;
  for (const k of Object.keys(z)) {
    const v = z[k];
    if (ArrayBuffer.isView(v)) (q[k] as Int32Array).fill(0);
    else if (v instanceof ticcmd_t) zero_ticcmd(q[k]);
    else if (k === 'psprites') {
      for (const ps of q[k] as pspdef_t[]) { ps.state = null; ps.tics = 0; ps.sx = 0; ps.sy = 0; }
    } else q[k] = v;   // numbers 0, pointers null
  }
}

//
// G_PlayerReborn
// Called after a player dies
// almost everything is cleared and initialized
//
export function G_PlayerReborn(player: number): void {
  let p: player_t;
  let i: number;
  const frags = new Int32Array(C.MAXPLAYERS);
  let killcount: number;
  let itemcount: number;
  let secretcount: number;

  frags.set(G.players[player].frags);
  killcount = G.players[player].killcount;
  itemcount = G.players[player].itemcount;
  secretcount = G.players[player].secretcount;

  p = G.players[player];
  memset_player(p);

  G.players[player].frags.set(frags);
  G.players[player].killcount = killcount;
  G.players[player].itemcount = itemcount;
  G.players[player].secretcount = secretcount;

  p.usedown = p.attackdown = 1;	// don't do anything immediately
  p.playerstate = C.PST_LIVE;
  p.health = C.MAXHEALTH;
  p.readyweapon = p.pendingweapon = C.wp_pistol;
  p.weaponowned[C.wp_fist] = 1;
  p.weaponowned[C.wp_pistol] = 1;
  p.ammo[C.am_clip] = 50;

  for (i = 0; i < C.NUMAMMO; i++)
    p.maxammo[i] = G.maxammo[i];
}

//
// G_CheckSpot
// Returns false if the player cannot be respawned
// at the given mapthing_t spot
// because something is occupying it
//
export function G_CheckSpot(playernum: number, mthing: mapthing_t): boolean {
  let x: number;
  let y: number;
  let ss: any;
  let an: number;
  let mo: mobj_t;
  let i: number;

  if (!G.players[playernum].mo) {
    // first spawn of level, before corpses
    for (i = 0; i < playernum; i++)
      if (G.players[i].mo.x === mthing.x << C.FRACBITS
        && G.players[i].mo.y === mthing.y << C.FRACBITS)
        return false;
    return true;
  }

  x = mthing.x << C.FRACBITS;
  y = mthing.y << C.FRACBITS;

  if (!P_CheckPosition(G.players[playernum].mo, x, y))
    return false;

  // flush an old corpse if needed
  if (G.bodyqueslot >= BODYQUESIZE)
    P_RemoveMobj(G.bodyque[G.bodyqueslot % BODYQUESIZE]);
  G.bodyque[G.bodyqueslot % BODYQUESIZE] = G.players[playernum].mo;
  G.bodyqueslot++;

  // spawn a teleport fog
  ss = R_PointInSubsector(x, y);
  // unsigned an = (ANG45 * (angle/45)) >> ANGLETOFINESHIFT: unsigned multiply, logical shift
  an = (Math.imul(C.ANG45, idiv(mthing.angle, 45)) >>> 0) >>> C.ANGLETOFINESHIFT;

  mo = P_SpawnMobj((x + Math.imul(20, finecosine[an])) | 0, (y + Math.imul(20, finesine[an])) | 0
    , ss.sector.floorheight
    , C.MT_TFOG);

  if (G.players[G.consoleplayer].viewz !== 1)
    S_StartSound(mo, C.sfx_telept);	// don't start sound on first frame

  return true;
}

//
// G_DeathMatchSpawnPlayer
// Spawns a player at one of the random death match spots
// called at level load and each death
//
export function G_DeathMatchSpawnPlayer(playernum: number): void {
  let i: number, j: number;
  let selections: number;

  selections = G.deathmatch_p;   // deathmatch_p - deathmatchstarts
  if (selections < 4)
    I_Error('Only %i deathmatch spots, 4 required', selections);

  for (j = 0; j < 20; j++) {
    i = P_Random() % selections;
    if (G_CheckSpot(playernum, G.deathmatchstarts[i])) {
      G.deathmatchstarts[i].type = playernum + 1;
      P_SpawnPlayer(G.deathmatchstarts[i]);
      return;
    }
  }

  // no good spot, so the player will probably get stuck
  P_SpawnPlayer(G.playerstarts[playernum]);
}

//
// G_DoReborn
//
export function G_DoReborn(playernum: number): void {
  let i: number;

  if (!G.netgame) {
    // reload the level from scratch
    G.gameaction = C.ga_loadlevel;
  } else {
    // respawn at the start

    // first dissasociate the corpse
    G.players[playernum].mo.player = null;

    // spawn at random spot if in death match
    if (G.deathmatch) {
      G_DeathMatchSpawnPlayer(playernum);
      return;
    }

    if (G_CheckSpot(playernum, G.playerstarts[playernum])) {
      P_SpawnPlayer(G.playerstarts[playernum]);
      return;
    }

    // try to spawn at one of the other players spots
    for (i = 0; i < C.MAXPLAYERS; i++) {
      if (G_CheckSpot(playernum, G.playerstarts[i])) {
        G.playerstarts[i].type = playernum + 1;	// fake as other player
        P_SpawnPlayer(G.playerstarts[i]);
        G.playerstarts[i].type = i + 1;		// restore
        return;
      }
      // he's going to be inside something.  Too bad.
    }
    P_SpawnPlayer(G.playerstarts[playernum]);
  }
}

export function G_ScreenShot(): void {
  G.gameaction = C.ga_screenshot;
}

// DOOM Par Times
export const pars: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 30, 75, 120, 90, 165, 180, 180, 30, 165],
  [0, 90, 90, 90, 120, 90, 360, 240, 30, 170],
  [0, 90, 45, 90, 150, 90, 90, 165, 30, 135],
];

// DOOM II Par Times
export const cpars: number[] = [
  30, 90, 120, 120, 90, 150, 120, 120, 270, 90,	//  1-10
  210, 150, 150, 150, 210, 150, 420, 150, 210, 150,	// 11-20
  240, 150, 180, 150, 150, 300, 330, 420, 300, 180,	// 21-30
  120, 30,					// 31-32
];

//
// G_DoCompleted
//
// secretexit is G.secretexit

export function G_ExitLevel(): void {
  G.secretexit = 0;
  G.gameaction = C.ga_completed;
}

// Here's for the german edition.
export function G_SecretExitLevel(): void {
  // IF NO WOLF3D LEVELS, NO SECRET EXIT!
  if ((G.gamemode === C.commercial)
    && (W_CheckNumForName('map31') < 0))
    G.secretexit = 0;
  else
    G.secretexit = 1;
  G.gameaction = C.ga_completed;
}

export function G_DoCompleted(): void {
  let i: number;

  G.gameaction = C.ga_nothing;

  for (i = 0; i < C.MAXPLAYERS; i++)
    if (G.playeringame[i])
      G_PlayerFinishLevel(i);        // take away cards and stuff

  if (G.automapactive)
    AM_Stop();

  if (G.gamemode !== C.commercial)
    switch (G.gamemap) {
      case 8:
        G.gameaction = C.ga_victory;
        return;
      case 9:
        for (i = 0; i < C.MAXPLAYERS; i++)
          G.players[i].didsecret = 1;
        break;
    }

  //#if 0  Hmmm - why?
  if ((G.gamemap === 8)
    && (G.gamemode !== C.commercial)) {
    // victory
    G.gameaction = C.ga_victory;
    return;
  }

  if ((G.gamemap === 9)
    && (G.gamemode !== C.commercial)) {
    // exit secret level
    for (i = 0; i < C.MAXPLAYERS; i++)
      G.players[i].didsecret = 1;
  }
  //#endif

  const wminfo = G.wminfo;
  wminfo.didsecret = G.players[G.consoleplayer].didsecret;
  wminfo.epsd = G.gameepisode - 1;
  wminfo.last = G.gamemap - 1;

  // wminfo.next is 0 biased, unlike gamemap
  if (G.gamemode === C.commercial) {
    if (G.secretexit)
      switch (G.gamemap) {
        case 15: wminfo.next = 30; break;
        case 31: wminfo.next = 31; break;
      }
    else
      switch (G.gamemap) {
        case 31:
        case 32: wminfo.next = 15; break;
        default: wminfo.next = G.gamemap;
      }
  } else {
    if (G.secretexit)
      wminfo.next = 8; 	// go to secret level
    else if (G.gamemap === 9) {
      // returning from secret level
      switch (G.gameepisode) {
        case 1:
          wminfo.next = 3;
          break;
        case 2:
          wminfo.next = 5;
          break;
        case 3:
          wminfo.next = 6;
          break;
        case 4:
          wminfo.next = 2;
          break;
      }
    } else
      wminfo.next = G.gamemap;          // go to next level
  }

  wminfo.maxkills = G.totalkills;
  wminfo.maxitems = G.totalitems;
  wminfo.maxsecret = G.totalsecret;
  wminfo.maxfrags = 0;
  if (G.gamemode === C.commercial)
    wminfo.partime = 35 * cpars[G.gamemap - 1];
  else
    wminfo.partime = 35 * pars[G.gameepisode][G.gamemap];
  wminfo.pnum = G.consoleplayer;

  for (i = 0; i < C.MAXPLAYERS; i++) {
    wminfo.plyr[i].in = G.playeringame[i];
    wminfo.plyr[i].skills = G.players[i].killcount;
    wminfo.plyr[i].sitems = G.players[i].itemcount;
    wminfo.plyr[i].ssecret = G.players[i].secretcount;
    wminfo.plyr[i].stime = G.leveltime;
    wminfo.plyr[i].frags.set(G.players[i].frags);
  }

  G.gamestate = C.GS_INTERMISSION;
  G.viewactive = 0;
  G.automapactive = 0;

  // if (statcopy) memcpy (statcopy, &wminfo, sizeof(wminfo)); (statistics driver, never set)

  WI_Start(wminfo);
}

//
// G_WorldDone
//
export function G_WorldDone(): void {
  G.gameaction = C.ga_worlddone;

  if (G.secretexit)
    G.players[G.consoleplayer].didsecret = 1;

  if (G.gamemode === C.commercial) {
    switch (G.gamemap) {
      case 15:
      case 31:
        if (!G.secretexit)
          break;
      // falls through
      case 6:
      case 11:
      case 20:
      case 30:
        F_StartFinale();
        break;
    }
  }
}

export function G_DoWorldDone(): void {
  G.gamestate = C.GS_LEVEL;
  G.gamemap = G.wminfo.next + 1;
  G_DoLoadLevel();
  G.gameaction = C.ga_nothing;
  G.viewactive = 1;
}

//
// G_InitFromSavegame
// Can be called by the startup code or the menu task.
//
export function G_LoadGame(name: string): void {
  G.savename = name;
  G.gameaction = C.ga_loadgame;
}

export function G_DoLoadGame(): void {
  throw new Error('G_DoLoadGame: not ported');
}

//
// G_SaveGame
// Called by the menu task.
// Description is a 24 byte text string
//
export function G_SaveGame(slot: number, description: string): void {
  G.savegameslot = slot;
  G.savedescription = description;
  G.sendsave = 1;
}

export function G_DoSaveGame(): void {
  void SAVEGAMESIZE; void SAVESTRINGSIZE;
  throw new Error('G_DoSaveGame: not ported');
}

//
// G_InitNew
// Can be called by the startup code or the menu task,
// consoleplayer, displayplayer, playeringame[] should be set.
//
// d_skill, d_episode, d_map are in G

export function G_DeferedInitNew(skill: number, episode: number, map: number): void {
  G.d_skill = skill;
  G.d_episode = episode;
  G.d_map = map;
  G.gameaction = C.ga_newgame;
}

export function G_DoNewGame(): void {
  G.demoplayback = 0;
  G.netdemo = 0;
  G.netgame = 0;
  G.deathmatch = 0;
  G.playeringame[1] = G.playeringame[2] = G.playeringame[3] = 0;
  G.respawnparm = 0;
  G.fastparm = 0;
  G.nomonsters = 0;
  G.consoleplayer = 0;
  G_InitNew(G.d_skill, G.d_episode, G.d_map);
  G.gameaction = C.ga_nothing;
}

// The sky texture to be used instead of the F_SKY1 dummy.
// skytexture is G.skytexture

export function G_InitNew(skill: number, episode: number, map: number): void {
  let i: number;

  if (G.paused) {
    G.paused = 0;
    S_ResumeSound();
  }

  if (skill > C.sk_nightmare)
    skill = C.sk_nightmare;

  // This was quite messy with SPECIAL and commented parts.
  // Supposedly hacks to make the latest edition work.
  // It might not work properly.
  if (episode < 1)
    episode = 1;

  if (G.gamemode === C.retail) {
    if (episode > 4)
      episode = 4;
  } else if (G.gamemode === C.shareware) {
    if (episode > 1)
      episode = 1;	// only start episode 1 on shareware
  } else {
    if (episode > 3)
      episode = 3;
  }

  if (map < 1)
    map = 1;

  if ((map > 9)
    && (G.gamemode !== C.commercial))
    map = 9;

  M_ClearRandom();

  if (skill === C.sk_nightmare || G.respawnparm)
    G.respawnmonsters = 1;
  else
    G.respawnmonsters = 0;

  // writes into the global states[] and mobjinfo[] tables, as in C
  if (G.fastparm || (skill === C.sk_nightmare && G.gameskill !== C.sk_nightmare)) {
    for (i = C.S_SARG_RUN1; i <= C.S_SARG_PAIN2; i++)
      states[i].tics >>= 1;
    mobjinfo[C.MT_BRUISERSHOT].speed = 20 * C.FRACUNIT;
    mobjinfo[C.MT_HEADSHOT].speed = 20 * C.FRACUNIT;
    mobjinfo[C.MT_TROOPSHOT].speed = 20 * C.FRACUNIT;
  } else if (skill !== C.sk_nightmare && G.gameskill === C.sk_nightmare) {
    for (i = C.S_SARG_RUN1; i <= C.S_SARG_PAIN2; i++)
      states[i].tics <<= 1;
    mobjinfo[C.MT_BRUISERSHOT].speed = 15 * C.FRACUNIT;
    mobjinfo[C.MT_HEADSHOT].speed = 10 * C.FRACUNIT;
    mobjinfo[C.MT_TROOPSHOT].speed = 10 * C.FRACUNIT;
  }

  // force players to be initialized upon first level load
  for (i = 0; i < C.MAXPLAYERS; i++)
    G.players[i].playerstate = C.PST_REBORN;

  G.usergame = 1;                // will be set false if a demo
  G.paused = 0;
  G.demoplayback = 0;
  G.automapactive = 0;
  G.viewactive = 1;
  G.gameepisode = episode;
  G.gamemap = map;
  G.gameskill = skill;

  G.viewactive = 1;

  // set the sky map for the episode
  if (G.gamemode === C.commercial) {
    G.skytexture = R_TextureNumForName('SKY3');
    if (G.gamemap < 12)
      G.skytexture = R_TextureNumForName('SKY1');
    else
      if (G.gamemap < 21)
        G.skytexture = R_TextureNumForName('SKY2');
  } else
    switch (episode) {
      case 1:
        G.skytexture = R_TextureNumForName('SKY1');
        break;
      case 2:
        G.skytexture = R_TextureNumForName('SKY2');
        break;
      case 3:
        G.skytexture = R_TextureNumForName('SKY3');
        break;
      case 4:	// Special Edition sky
        G.skytexture = R_TextureNumForName('SKY4');
        break;
    }

  G_DoLoadLevel();
}

//
// DEMO RECORDING
//
export function G_ReadDemoTiccmd(cmd: ticcmd_t): void {
  const demo = G.demobuffer as Uint8Array;
  if (demo[G.demo_p] === DEMOMARKER) {
    // end of demo data stream
    G_CheckDemoStatus();
    return;
  }
  cmd.forwardmove = (demo[G.demo_p++] << 24) >> 24;   // (signed char)
  cmd.sidemove = (demo[G.demo_p++] << 24) >> 24;      // (signed char)
  // ((unsigned char)*demo_p++)<<8 is 0..65280, stored into the short angleturn: wraps
  cmd.angleturn = ((demo[G.demo_p++] << 8) << 16) >> 16;
  cmd.buttons = demo[G.demo_p++];                     // (unsigned char)
}

export function G_WriteDemoTiccmd(cmd: ticcmd_t): void {
  throw new Error('G_WriteDemoTiccmd: not ported (demo recording)');
}

//
// G_RecordDemo
//
export function G_RecordDemo(name: string): void {
  throw new Error('G_RecordDemo: not ported (demo recording)');
}

export function G_BeginRecording(): void {
  throw new Error('G_BeginRecording: not ported (demo recording)');
}

//
// G_PlayDemo
//
// defdemoname is G.defdemoname

export function G_DeferedPlayDemo(name: string): void {
  G.defdemoname = name;
  G.gameaction = C.ga_playdemo;
}

export function G_DoPlayDemo(): void {
  let skill: number;
  let i: number, episode: number, map: number;

  G.gameaction = C.ga_nothing;
  G.demobuffer = W_CacheLumpName(G.defdemoname, C.PU_STATIC);
  G.demo_p = 0;
  const demo = G.demobuffer as Uint8Array;
  if (demo[G.demo_p++] !== C.VERSION) {
    console.error('Demo is from a different game version!');
    G.gameaction = C.ga_nothing;
    return;
  }

  skill = demo[G.demo_p++];
  episode = demo[G.demo_p++];
  map = demo[G.demo_p++];
  G.deathmatch = demo[G.demo_p++];
  G.respawnparm = demo[G.demo_p++];
  G.fastparm = demo[G.demo_p++];
  G.nomonsters = demo[G.demo_p++];
  G.consoleplayer = demo[G.demo_p++];

  for (i = 0; i < C.MAXPLAYERS; i++)
    G.playeringame[i] = demo[G.demo_p++];
  if (G.playeringame[1]) {
    G.netgame = 1;
    G.netdemo = 1;
  }

  // don't spend a lot of time in loadlevel
  G.precache = 0;
  G_InitNew(skill, episode, map);
  G.precache = 1;

  G.usergame = 0;
  G.demoplayback = 1;
}

//
// G_TimeDemo
//
export function G_TimeDemo(name: string): void {
  throw new Error('G_TimeDemo: not ported');
}

/*
===================
=
= G_CheckDemoStatus
=
= Called after a death or level completion to allow demos to be cleaned up
= Returns true if a new demo loop action will take place
===================
*/
export function G_CheckDemoStatus(): boolean {
  let endtime: number;

  if (G.timingdemo) {
    endtime = I_GetTime();
    I_Error('timed %i gametics in %i realtics', G.gametic
      , endtime - G.starttime);
  }

  if (G.demoplayback) {
    if (G.singledemo)
      I_Quit();

    // Z_ChangeTag (demobuffer, PU_CACHE);
    G.demoplayback = 0;
    G.netdemo = 0;
    G.netgame = 0;
    G.deathmatch = 0;
    G.playeringame[1] = G.playeringame[2] = G.playeringame[3] = 0;
    G.respawnparm = 0;
    G.fastparm = 0;
    G.nomonsters = 0;
    G.consoleplayer = 0;
    D_AdvanceDemo();
    return true;
  }

  if (G.demorecording) {
    throw new Error('G_CheckDemoStatus: demo recording not ported');
  }

  return false;
}
