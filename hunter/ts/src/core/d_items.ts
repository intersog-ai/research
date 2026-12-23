// Port of d_items.c (1997 source release, GPLv2). Transliterated; see notes/monsters.md
import * as C from './consts';
import { G } from './state';

// d_items.h: weaponinfo_t
export class weaponinfo_t {
  ammo = 0; upstate = 0; downstate = 0; readystate = 0; atkstate = 0; flashstate = 0;
  constructor(ammo: number, upstate: number, downstate: number, readystate: number, atkstate: number, flashstate: number) {
    this.ammo = ammo; this.upstate = upstate; this.downstate = downstate;
    this.readystate = readystate; this.atkstate = atkstate; this.flashstate = flashstate;
  }
}

//
// PSPRITE ACTIONS for waepons.
// This struct controls the weapon animations.
//
// Each entry is:
//   ammo/amunition type
//  upstate
//  downstate
// readystate
// atkstate, i.e. attack/fire/hit frame
// flashstate, muzzle flash
//
G.weaponinfo ??= [
  // fist
  new weaponinfo_t(C.am_noammo, C.S_PUNCHUP, C.S_PUNCHDOWN, C.S_PUNCH, C.S_PUNCH1, C.S_NULL),
  // pistol
  new weaponinfo_t(C.am_clip, C.S_PISTOLUP, C.S_PISTOLDOWN, C.S_PISTOL, C.S_PISTOL1, C.S_PISTOLFLASH),
  // shotgun
  new weaponinfo_t(C.am_shell, C.S_SGUNUP, C.S_SGUNDOWN, C.S_SGUN, C.S_SGUN1, C.S_SGUNFLASH1),
  // chaingun
  new weaponinfo_t(C.am_clip, C.S_CHAINUP, C.S_CHAINDOWN, C.S_CHAIN, C.S_CHAIN1, C.S_CHAINFLASH1),
  // missile launcher
  new weaponinfo_t(C.am_misl, C.S_MISSILEUP, C.S_MISSILEDOWN, C.S_MISSILE, C.S_MISSILE1, C.S_MISSILEFLASH1),
  // plasma rifle
  new weaponinfo_t(C.am_cell, C.S_PLASMAUP, C.S_PLASMADOWN, C.S_PLASMA, C.S_PLASMA1, C.S_PLASMAFLASH1),
  // bfg 9000
  new weaponinfo_t(C.am_cell, C.S_BFGUP, C.S_BFGDOWN, C.S_BFG, C.S_BFG1, C.S_BFGFLASH1),
  // chainsaw
  new weaponinfo_t(C.am_noammo, C.S_SAWUP, C.S_SAWDOWN, C.S_SAW, C.S_SAW1, C.S_NULL),
  // super shotgun
  new weaponinfo_t(C.am_shell, C.S_DSGUNUP, C.S_DSGUNDOWN, C.S_DSGUN, C.S_DSGUN1, C.S_DSGUNFLASH1),
];

// Same array as G.weaponinfo, for importers that use the C name directly.
export const weaponinfo: weaponinfo_t[] = G.weaponinfo;
