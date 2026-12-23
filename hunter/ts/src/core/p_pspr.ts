// Port of p_pspr.c (1997 source release, GPLv2). Transliterated; see notes/monsters.md
import { isModern, M } from './modern.ts';
import * as C from './consts';
import { G } from './state';
import { states, finesine, finecosine, state_t } from './data';
import { mobj_t, player_t, pspdef_t } from './defs';
import { FixedMul } from './cint';
import { ACTIONS } from './actions';
import { S_StartSound } from './stubs';
import { P_Random } from './m_random';
import { P_SetMobjState, P_SpawnMobj, P_SpawnPlayerMissile } from './p_mobj';
import { P_AimLineAttack, P_LineAttack } from './p_map';
import { P_NoiseAlert } from './p_enemy';
import { P_DamageMobj } from './p_inter';
import { R_PointToAngle2 } from './r_main';
import './d_items';

const LOWERSPEED = C.FRACUNIT * 6;
const RAISESPEED = C.FRACUNIT * 6;

const WEAPONBOTTOM = 128 * C.FRACUNIT;
const WEAPONTOP = 32 * C.FRACUNIT;

// plasma cells for a bfg attack
const BFGCELLS = 40;

// C `st - states`: index of a state_t object in states[].
const stateIndex = new Map<state_t, number>();
states.forEach((s, i) => stateIndex.set(s, i));

//
// P_SetPsprite
//
export function P_SetPsprite(player: player_t, position: number, stnum: number): void {
  let psp: pspdef_t;
  let state: state_t;

  psp = player.psprites[position];

  do {
    if (!stnum) {
      // object removed itself
      psp.state = null;
      break;
    }

    state = states[stnum];
    psp.state = state;
    psp.tics = state.tics;	// could be 0

    if (state.misc1) {
      // coordinate set
      psp.sx = state.misc1 << C.FRACBITS;
      psp.sy = state.misc2 << C.FRACBITS;
    }

    // Call action routine.
    // Modified handling.
    if (state.action) {
      ACTIONS[state.action](player, psp);
      if (!psp.state)
        break;
    }

    stnum = psp.state!.nextstate;

  } while (!psp.tics);
  // an initial state of 0 could cycle through
}

//
// P_CalcSwing
//
// swingx, swingy: G.swingx, G.swingy

export function P_CalcSwing(player: player_t): void {
  let swing: number;
  let angle: number;

  // OPTIMIZE: tablify this.
  // A LUT would allow for different modes,
  //  and add flexibility.

  swing = player.bob;

  angle = Math.imul((C.FINEANGLES / 70) | 0, G.leveltime) & C.FINEMASK;
  G.swingx = FixedMul(swing, finesine[angle]);

  angle = (Math.imul((C.FINEANGLES / 70) | 0, G.leveltime) + C.FINEANGLES / 2) & C.FINEMASK;
  G.swingy = -FixedMul(G.swingx, finesine[angle]) | 0;
}

//
// P_BringUpWeapon
// Starts bringing the pending weapon up
// from the bottom of the screen.
// Uses player
//
export function P_BringUpWeapon(player: player_t): void {
  let newstate: number;

  if (player.pendingweapon === C.wp_nochange)
    player.pendingweapon = player.readyweapon;

  if (player.pendingweapon === C.wp_chainsaw)
    S_StartSound(player.mo, C.sfx_sawup);

  newstate = G.weaponinfo[player.pendingweapon].upstate;

  player.pendingweapon = C.wp_nochange;
  player.psprites[C.ps_weapon].sy = WEAPONBOTTOM;

  P_SetPsprite(player, C.ps_weapon, newstate);
}

//
// P_CheckAmmo
// Returns true if there is enough ammo to shoot.
// If not, selects the next weapon to use.
//
export function P_CheckAmmo(player: player_t): number {
  let ammo: number;
  let count: number;

  ammo = G.weaponinfo[player.readyweapon].ammo;

  // Minimal amount for one shot varies.
  if (player.readyweapon === C.wp_bfg)
    count = BFGCELLS;
  else if (player.readyweapon === C.wp_supershotgun)
    count = 2;	// Double barrel.
  else
    count = 1;	// Regular.

  // Some do not need ammunition anyway.
  // Return if current ammunition sufficient.
  if (ammo === C.am_noammo || player.ammo[ammo] >= count)
    return 1;

  // Out of ammo, pick a weapon to change to.
  // Preferences are set here.
  do {
    if (player.weaponowned[C.wp_plasma]
      && player.ammo[C.am_cell]
      && (G.gamemode !== C.shareware)) {
      player.pendingweapon = C.wp_plasma;
    }
    else if (player.weaponowned[C.wp_supershotgun]
      && player.ammo[C.am_shell] > 2
      && (G.gamemode === C.commercial)) {
      player.pendingweapon = C.wp_supershotgun;
    }
    else if (player.weaponowned[C.wp_chaingun]
      && player.ammo[C.am_clip]) {
      player.pendingweapon = C.wp_chaingun;
    }
    else if (player.weaponowned[C.wp_shotgun]
      && player.ammo[C.am_shell]) {
      player.pendingweapon = C.wp_shotgun;
    }
    else if (player.ammo[C.am_clip]) {
      player.pendingweapon = C.wp_pistol;
    }
    else if (player.weaponowned[C.wp_chainsaw]) {
      player.pendingweapon = C.wp_chainsaw;
    }
    else if (player.weaponowned[C.wp_missile]
      && player.ammo[C.am_misl]) {
      player.pendingweapon = C.wp_missile;
    }
    else if (player.weaponowned[C.wp_bfg]
      && player.ammo[C.am_cell] > 40
      && (G.gamemode !== C.shareware)) {
      player.pendingweapon = C.wp_bfg;
    }
    else {
      // If everything fails.
      player.pendingweapon = C.wp_fist;
    }

  } while (player.pendingweapon === C.wp_nochange);

  // Now set appropriate weapon overlay.
  P_SetPsprite(player,
    C.ps_weapon,
    G.weaponinfo[player.readyweapon].downstate);

  return 0;
}

//
// P_FireWeapon.
//
export function P_FireWeapon(player: player_t): void {
  let newstate: number;

  if (!P_CheckAmmo(player))
    return;

  P_SetMobjState(player.mo!, C.S_PLAY_ATK1);
  newstate = G.weaponinfo[player.readyweapon].atkstate;
  // modern: the shot leaves on the tic of the click; the skipped wind-up is added after it, so the rate of fire is the same
  let windup = 0;
  if (isModern(player.mo)) while (!states[newstate].action && states[newstate].tics > 0 && windup < 12) { windup += states[newstate].tics; newstate = states[newstate].nextstate; }
  P_SetPsprite(player, C.ps_weapon, newstate);
  if (windup && player.psprites[C.ps_weapon].state) player.psprites[C.ps_weapon].tics += windup;
  P_NoiseAlert(player.mo!, player.mo!);
}

//
// P_DropWeapon
// Player died, so put the weapon away.
//
export function P_DropWeapon(player: player_t): void {
  P_SetPsprite(player,
    C.ps_weapon,
    G.weaponinfo[player.readyweapon].downstate);
}

//
// A_WeaponReady
// The player can fire the weapon
// or change to another weapon at this time.
// Follows after getting weapon up,
// or after previous attack/fire sequence.
//
export function A_WeaponReady(player: player_t, psp: pspdef_t): void {
  let newstate: number;
  let angle: number;

  // get out of attack state
  if (player.mo!.state === states[C.S_PLAY_ATK1]
    || player.mo!.state === states[C.S_PLAY_ATK2]) {
    P_SetMobjState(player.mo!, C.S_PLAY);
  }

  if (player.readyweapon === C.wp_chainsaw
    && psp.state === states[C.S_SAW]) {
    S_StartSound(player.mo, C.sfx_sawidl);
  }

  // check for change
  //  if player is dead, put the weapon away
  if (player.pendingweapon !== C.wp_nochange || !player.health) {
    // change weapon
    //  (pending weapon should allready be validated)
    newstate = G.weaponinfo[player.readyweapon].downstate;
    P_SetPsprite(player, C.ps_weapon, newstate);
    return;
  }

  // check for fire
  //  the missile launcher and bfg do not auto fire
  if (player.cmd.buttons & C.BT_ATTACK) {
    if (!player.attackdown
      || (player.readyweapon !== C.wp_missile
        && player.readyweapon !== C.wp_bfg)) {
      player.attackdown = 1;
      P_FireWeapon(player);
      return;
    }
  }
  else
    player.attackdown = 0;

  // bob the weapon based on movement speed
  angle = Math.imul(128, G.leveltime) & C.FINEMASK;
  psp.sx = (C.FRACUNIT + FixedMul(player.bob, finecosine[angle])) | 0;
  angle &= C.FINEANGLES / 2 - 1;
  psp.sy = (WEAPONTOP + FixedMul(player.bob, finesine[angle])) | 0;
}

//
// A_ReFire
// The player can re-fire the weapon
// without lowering it entirely.
//
export function A_ReFire(player: player_t, psp: pspdef_t): void {
  // check for fire
  //  (if a weaponchange is pending, let it go through instead)
  if ((player.cmd.buttons & C.BT_ATTACK)
    && player.pendingweapon === C.wp_nochange
    && player.health) {
    player.refire++;
    P_FireWeapon(player);
  }
  else {
    player.refire = 0;
    P_CheckAmmo(player);
  }
}

export function A_CheckReload(player: player_t, psp: pspdef_t): void {
  P_CheckAmmo(player);
  // #if 0
  //   if (player->ammo[am_shell]<2)
  //     P_SetPsprite (player, ps_weapon, S_DSNR1);
  // #endif
}

//
// A_Lower
// Lowers current weapon,
//  and changes weapon at bottom.
//
export function A_Lower(player: player_t, psp: pspdef_t): void {
  psp.sy = (psp.sy + (isModern(player.mo) ? M.swap * C.FRACUNIT : LOWERSPEED)) | 0;

  // Is already down.
  if (psp.sy < WEAPONBOTTOM)
    return;

  // Player is dead.
  if (player.playerstate === C.PST_DEAD) {
    psp.sy = WEAPONBOTTOM;

    // don't bring weapon back up
    return;
  }

  // The old weapon has been lowered off the screen,
  // so change the weapon and start raising it
  if (!player.health) {
    // Player is dead, so keep the weapon off screen.
    P_SetPsprite(player, C.ps_weapon, C.S_NULL);
    return;
  }

  player.readyweapon = player.pendingweapon;

  P_BringUpWeapon(player);
}

//
// A_Raise
//
export function A_Raise(player: player_t, psp: pspdef_t): void {
  let newstate: number;

  psp.sy = (psp.sy - (isModern(player.mo) ? M.swap * C.FRACUNIT : RAISESPEED)) | 0;

  if (psp.sy > WEAPONTOP)
    return;

  psp.sy = WEAPONTOP;

  // The weapon has been raised all the way,
  //  so change to the ready state.
  newstate = G.weaponinfo[player.readyweapon].readystate;

  P_SetPsprite(player, C.ps_weapon, newstate);
}

//
// A_GunFlash
//
export function A_GunFlash(player: player_t, psp: pspdef_t): void {
  P_SetMobjState(player.mo!, C.S_PLAY_ATK2);
  P_SetPsprite(player, C.ps_flash, G.weaponinfo[player.readyweapon].flashstate);
}

//
// WEAPON ATTACKS
//

//
// A_Punch
//
export function A_Punch(player: player_t, psp: pspdef_t): void {
  let angle: number;   // angle_t
  let damage: number;
  let slope: number;

  damage = ((P_Random() % 10 + 1) << 1);

  if (player.powers[C.pw_strength])
    damage *= 10;

  angle = player.mo!.angle;
  // gcc evaluates the left P_Random() first (checked in p_pspr.o)
  angle = (angle + ((P_Random() - P_Random()) << 18)) >>> 0;
  slope = P_AimLineAttack(player.mo!, angle, C.MELEERANGE);
  P_LineAttack(player.mo!, angle, C.MELEERANGE, slope, damage);

  // turn to face target
  if (G.linetarget) {
    S_StartSound(player.mo, C.sfx_punch);
    player.mo!.angle = R_PointToAngle2(player.mo!.x,
      player.mo!.y,
      G.linetarget.x,
      G.linetarget.y) >>> 0;
  }
}

//
// A_Saw
//
export function A_Saw(player: player_t, psp: pspdef_t): void {
  let angle: number;   // angle_t
  let damage: number;
  let slope: number;

  damage = 2 * (P_Random() % 10 + 1);
  angle = player.mo!.angle;
  // gcc evaluates the left P_Random() first (checked in p_pspr.o)
  angle = (angle + ((P_Random() - P_Random()) << 18)) >>> 0;

  // use meleerange + 1 se the puff doesn't skip the flash
  slope = P_AimLineAttack(player.mo!, angle, C.MELEERANGE + 1);
  P_LineAttack(player.mo!, angle, C.MELEERANGE + 1, slope, damage);

  if (!G.linetarget) {
    S_StartSound(player.mo, C.sfx_sawful);
    return;
  }
  S_StartSound(player.mo, C.sfx_sawhit);

  // turn to face target
  angle = R_PointToAngle2(player.mo!.x, player.mo!.y,
    G.linetarget.x, G.linetarget.y) >>> 0;
  // all unsigned: angle_t - angle_t, compared with unsigned constants;
  // -ANG90/20 is unsigned negation of ANG90/20
  if (((angle - player.mo!.angle) >>> 0) > C.ANG180) {
    if (((angle - player.mo!.angle) >>> 0) < ((-Math.floor(C.ANG90 / 20)) >>> 0))
      player.mo!.angle = (angle + Math.floor(C.ANG90 / 21)) >>> 0;
    else
      player.mo!.angle = (player.mo!.angle - Math.floor(C.ANG90 / 20)) >>> 0;
  }
  else {
    if (((angle - player.mo!.angle) >>> 0) > Math.floor(C.ANG90 / 20))
      player.mo!.angle = (angle - Math.floor(C.ANG90 / 21)) >>> 0;
    else
      player.mo!.angle = (player.mo!.angle + Math.floor(C.ANG90 / 20)) >>> 0;
  }
  player.mo!.flags |= C.MF_JUSTATTACKED;
}

//
// A_FireMissile
//
export function A_FireMissile(player: player_t, psp: pspdef_t): void {
  player.ammo[G.weaponinfo[player.readyweapon].ammo]--;
  P_SpawnPlayerMissile(player.mo!, C.MT_ROCKET);
}

//
// A_FireBFG
//
export function A_FireBFG(player: player_t, psp: pspdef_t): void {
  player.ammo[G.weaponinfo[player.readyweapon].ammo] -= BFGCELLS;
  P_SpawnPlayerMissile(player.mo!, C.MT_BFG);
}

//
// A_FirePlasma
//
export function A_FirePlasma(player: player_t, psp: pspdef_t): void {
  player.ammo[G.weaponinfo[player.readyweapon].ammo]--;

  P_SetPsprite(player,
    C.ps_flash,
    G.weaponinfo[player.readyweapon].flashstate + (P_Random() & 1));

  P_SpawnPlayerMissile(player.mo!, C.MT_PLASMA);
}

//
// P_BulletSlope
// Sets a slope so a near miss is at aproximately
// the height of the intended target
//
// bulletslope: G.bulletslope

export function P_BulletSlope(mo: mobj_t): void {
  let an: number;   // angle_t

  // see which target is to be aimed at
  an = mo.angle;
  G.bulletslope = P_AimLineAttack(mo, an, 16 * 64 * C.FRACUNIT);

  // Not in the 1997 source: with a mouse the shot goes where the crosshair points. Unset in every test, so the original path is unchanged.
  const free = (G as any).freeSlope;
  if (free !== undefined && mo === G.players[0].mo) { if (!G.linetarget || Math.abs(G.bulletslope - free) > 7000) G.bulletslope = free; return; }

  if (!G.linetarget) {
    an = (an + (1 << 26)) >>> 0;
    G.bulletslope = P_AimLineAttack(mo, an, 16 * 64 * C.FRACUNIT);
    if (!G.linetarget) {
      an = (an - (2 << 26)) >>> 0;
      G.bulletslope = P_AimLineAttack(mo, an, 16 * 64 * C.FRACUNIT);
    }
  }
}

//
// P_GunShot
//
export function P_GunShot(mo: mobj_t, accurate: number): void {
  let angle: number;   // angle_t
  let damage: number;

  damage = 5 * (P_Random() % 3 + 1);
  angle = mo.angle;

  if (!accurate)
    // gcc evaluates the left P_Random() first (checked in p_pspr.o)
    angle = (angle + ((P_Random() - P_Random()) << 18)) >>> 0;

  P_LineAttack(mo, angle, C.MISSILERANGE, G.bulletslope, damage);
}

//
// A_FirePistol
//
export function A_FirePistol(player: player_t, psp: pspdef_t): void {
  S_StartSound(player.mo, C.sfx_pistol);

  P_SetMobjState(player.mo!, C.S_PLAY_ATK2);
  player.ammo[G.weaponinfo[player.readyweapon].ammo]--;

  P_SetPsprite(player,
    C.ps_flash,
    G.weaponinfo[player.readyweapon].flashstate);

  P_BulletSlope(player.mo!);
  P_GunShot(player.mo!, !player.refire ? 1 : 0);
}

//
// A_FireShotgun
//
export function A_FireShotgun(player: player_t, psp: pspdef_t): void {
  let i: number;

  S_StartSound(player.mo, C.sfx_shotgn);
  P_SetMobjState(player.mo!, C.S_PLAY_ATK2);

  player.ammo[G.weaponinfo[player.readyweapon].ammo]--;

  P_SetPsprite(player,
    C.ps_flash,
    G.weaponinfo[player.readyweapon].flashstate);

  P_BulletSlope(player.mo!);

  for (i = 0; i < 7; i++)
    P_GunShot(player.mo!, 0);
}

//
// A_FireShotgun2
//
export function A_FireShotgun2(player: player_t, psp: pspdef_t): void {
  let i: number;
  let angle: number;   // angle_t
  let damage: number;

  S_StartSound(player.mo, C.sfx_dshtgn);
  P_SetMobjState(player.mo!, C.S_PLAY_ATK2);

  player.ammo[G.weaponinfo[player.readyweapon].ammo] -= 2;

  P_SetPsprite(player,
    C.ps_flash,
    G.weaponinfo[player.readyweapon].flashstate);

  P_BulletSlope(player.mo!);

  for (i = 0; i < 20; i++) {
    damage = 5 * (P_Random() % 3 + 1);
    angle = player.mo!.angle;
    // gcc evaluates the left P_Random() first, in both pairs (checked in p_pspr.o)
    angle = (angle + ((P_Random() - P_Random()) << 19)) >>> 0;
    P_LineAttack(player.mo!,
      angle,
      C.MISSILERANGE,
      (G.bulletslope + ((P_Random() - P_Random()) << 5)) | 0, damage);
  }
}

//
// A_FireCGun
//
export function A_FireCGun(player: player_t, psp: pspdef_t): void {
  S_StartSound(player.mo, C.sfx_pistol);

  if (!player.ammo[G.weaponinfo[player.readyweapon].ammo])
    return;

  P_SetMobjState(player.mo!, C.S_PLAY_ATK2);
  player.ammo[G.weaponinfo[player.readyweapon].ammo]--;

  P_SetPsprite(player,
    C.ps_flash,
    G.weaponinfo[player.readyweapon].flashstate
    + stateIndex.get(psp.state!)!
    - C.S_CHAIN1);

  P_BulletSlope(player.mo!);

  P_GunShot(player.mo!, !player.refire ? 1 : 0);
}

//
// ?
//
export function A_Light0(player: player_t, psp: pspdef_t): void {
  player.extralight = 0;
}

export function A_Light1(player: player_t, psp: pspdef_t): void {
  player.extralight = 1;
}

export function A_Light2(player: player_t, psp: pspdef_t): void {
  player.extralight = 2;
}

//
// A_BFGSpray
// Spawn a BFG explosion on every monster in view
//
export function A_BFGSpray(mo: mobj_t): void {
  let i: number;
  let j: number;
  let damage: number;
  let an: number;   // angle_t

  // offset angles from its attack angle
  for (i = 0; i < 40; i++) {
    an = (mo.angle - C.ANG90 / 2 + Math.imul(Math.floor(C.ANG90 / 40), i)) >>> 0;

    // mo->target is the originator (player)
    //  of the missile
    P_AimLineAttack(mo.target!, an, 16 * 64 * C.FRACUNIT);

    if (!G.linetarget)
      continue;

    P_SpawnMobj(G.linetarget.x,
      G.linetarget.y,
      (G.linetarget.z + (G.linetarget.height >> 2)) | 0,
      C.MT_EXTRABFG);

    damage = 0;
    for (j = 0; j < 15; j++)
      damage += (P_Random() & 7) + 1;

    P_DamageMobj(G.linetarget, mo.target, mo.target, damage);
  }
}

//
// A_BFGsound
//
export function A_BFGsound(player: player_t, psp: pspdef_t): void {
  S_StartSound(player.mo, C.sfx_bfg);
}

//
// P_SetupPsprites
// Called at start of level for each player.
//
export function P_SetupPsprites(player: player_t): void {
  let i: number;

  // remove all psprites
  for (i = 0; i < C.NUMPSPRITES; i++)
    player.psprites[i].state = null;

  // spawn the gun
  player.pendingweapon = player.readyweapon;
  P_BringUpWeapon(player);
}

//
// P_MovePsprites
// Called every tic by player thinking routine.
//
export function P_MovePsprites(player: player_t): void {
  let i: number;
  let psp: pspdef_t;
  let state: state_t | null;

  for (i = 0; i < C.NUMPSPRITES; i++) {
    psp = player.psprites[i];
    // a null state means not active
    if ((state = psp.state)) {
      // drop tic count and possibly change state

      // a -1 tic count never changes
      if (psp.tics !== -1) {
        psp.tics--;
        if (!psp.tics)
          P_SetPsprite(player, i, psp.state!.nextstate);
      }
    }
  }

  player.psprites[C.ps_flash].sx = player.psprites[C.ps_weapon].sx;
  player.psprites[C.ps_flash].sy = player.psprites[C.ps_weapon].sy;
}
