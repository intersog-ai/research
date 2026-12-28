// Port of p_inter.c (1997 source release, GPLv2). Transliterated; see notes/monsters.md
import * as C from './consts';
import { G } from './state';
import { states, finesine, finecosine } from './data';
import { mobj_t, player_t } from './defs';
import { FixedMul, idiv } from './cint';
import { S_StartSound, I_Error, AM_Stop } from './stubs';
import { P_Random } from './m_random';
import { P_RemoveMobj, P_SetMobjState, P_SpawnMobj } from './p_mobj';
import { P_DropWeapon } from './p_pspr';
import { R_PointToAngle2 } from './r_main';
import './d_items';

// Globals of other files that p_inter.c reads and that G does not hold yet.
G.automapactive ??= 0;   // am_map.c; the oracle never opens the automap

const BONUSADD = 6;

// dstrings.h / d_englsh.h
const GOTARMOR = "Picked up the armor.";
const GOTMEGA = "Picked up the MegaArmor!";
const GOTHTHBONUS = "Picked up a health bonus.";
const GOTARMBONUS = "Picked up an armor bonus.";
const GOTSTIM = "Picked up a stimpack.";
const GOTMEDINEED = "Picked up a medikit that you REALLY need!";
const GOTMEDIKIT = "Picked up a medikit.";
const GOTSUPER = "Supercharge!";
const GOTBLUECARD = "Picked up a blue keycard.";
const GOTYELWCARD = "Picked up a yellow keycard.";
const GOTREDCARD = "Picked up a red keycard.";
const GOTBLUESKUL = "Picked up a blue skull key.";
const GOTYELWSKUL = "Picked up a yellow skull key.";
const GOTREDSKULL = "Picked up a red skull key.";
const GOTINVUL = "Invulnerability!";
const GOTBERSERK = "Berserk!";
const GOTINVIS = "Partial Invisibility";
const GOTSUIT = "Radiation Shielding Suit";
const GOTMAP = "Computer Area Map";
const GOTVISOR = "Light Amplification Visor";
const GOTMSPHERE = "MegaSphere!";
const GOTCLIP = "Picked up a clip.";
const GOTCLIPBOX = "Picked up a box of bullets.";
const GOTROCKET = "Picked up a rocket.";
const GOTROCKBOX = "Picked up a box of rockets.";
const GOTCELL = "Picked up an energy cell.";
const GOTCELLBOX = "Picked up an energy cell pack.";
const GOTSHELLS = "Picked up 4 shotgun shells.";
const GOTSHELLBOX = "Picked up a box of shotgun shells.";
const GOTBACKPACK = "Picked up a backpack full of ammo!";
const GOTBFG9000 = "You got the BFG9000!  Oh, yes.";
const GOTCHAINGUN = "You got the chaingun!";
const GOTCHAINSAW = "A chainsaw!  Find some meat!";
const GOTLAUNCHER = "You got the rocket launcher!";
const GOTPLASMA = "You got the plasma gun!";
const GOTSHOTGUN = "You got the shotgun!";
const GOTSHOTGUN2 = "You got the super shotgun!";

// a weapon is found with two clip loads,
// a big item has five clip loads
G.maxammo ??= Int32Array.from([200, 50, 300, 50]);
G.clipammo ??= Int32Array.from([10, 4, 20, 1]);
export const maxammo: Int32Array = G.maxammo;
export const clipammo: Int32Array = G.clipammo;

// i_system.c: I_Tactile does nothing in the linux build.
function I_Tactile(on: number, off: number, total: number): void {}

//
// GET STUFF
//

//
// P_GiveAmmo
// Num is the number of clip loads,
// not the individual count (0= 1/2 clip).
// Returns false if the ammo can't be picked up at all
//
export function P_GiveAmmo(player: player_t, ammo: number, num: number): number {
  let oldammo: number;

  if (ammo === C.am_noammo)
    return 0;

  if (ammo < 0 || ammo > C.NUMAMMO)
    I_Error("P_GiveAmmo: bad type %i", ammo);

  if (player.ammo[ammo] === player.maxammo[ammo])
    return 0;

  if (num)
    num = Math.imul(num, G.clipammo[ammo]);
  else
    num = idiv(G.clipammo[ammo], 2);

  if (G.gameskill === C.sk_baby
    || G.gameskill === C.sk_nightmare) {
    // give double ammo in trainer mode,
    // you'll need in nightmare
    num = num << 1;
  }

  oldammo = player.ammo[ammo];
  player.ammo[ammo] += num;

  if (player.ammo[ammo] > player.maxammo[ammo])
    player.ammo[ammo] = player.maxammo[ammo];

  // If non zero ammo,
  // don't change up weapons,
  // player was lower on purpose.
  if (oldammo)
    return 1;

  // We were down to zero,
  // so select a new weapon.
  // Preferences are not user selectable.
  switch (ammo) {
    case C.am_clip:
      if (player.readyweapon === C.wp_fist) {
        if (player.weaponowned[C.wp_chaingun])
          player.pendingweapon = C.wp_chaingun;
        else
          player.pendingweapon = C.wp_pistol;
      }
      break;

    case C.am_shell:
      if (player.readyweapon === C.wp_fist
        || player.readyweapon === C.wp_pistol) {
        if (player.weaponowned[C.wp_shotgun])
          player.pendingweapon = C.wp_shotgun;
      }
      break;

    case C.am_cell:
      if (player.readyweapon === C.wp_fist
        || player.readyweapon === C.wp_pistol) {
        if (player.weaponowned[C.wp_plasma])
          player.pendingweapon = C.wp_plasma;
      }
      break;

    case C.am_misl:
      if (player.readyweapon === C.wp_fist) {
        if (player.weaponowned[C.wp_missile])
          player.pendingweapon = C.wp_missile;
      }
    // falls through (no break in C)
    default:
      break;
  }

  return 1;
}

//
// P_GiveWeapon
// The weapon name may have a MF_DROPPED flag ored in.
//
export function P_GiveWeapon(player: player_t, weapon: number, dropped: number): number {
  let gaveammo: number;
  let gaveweapon: number;

  if (G.netgame
    && (G.deathmatch !== 2)
    && !dropped) {
    // leave placed weapons forever on net games
    if (player.weaponowned[weapon])
      return 0;

    player.bonuscount += BONUSADD;
    player.weaponowned[weapon] = 1;

    if (G.deathmatch)
      P_GiveAmmo(player, G.weaponinfo[weapon].ammo, 5);
    else
      P_GiveAmmo(player, G.weaponinfo[weapon].ammo, 2);
    player.pendingweapon = weapon;

    if (player === G.players[G.consoleplayer])
      S_StartSound(null, C.sfx_wpnup);
    return 0;
  }

  if (G.weaponinfo[weapon].ammo !== C.am_noammo) {
    // give one clip with a dropped weapon,
    // two clips with a found weapon
    if (dropped)
      gaveammo = P_GiveAmmo(player, G.weaponinfo[weapon].ammo, 1);
    else
      gaveammo = P_GiveAmmo(player, G.weaponinfo[weapon].ammo, 2);
  }
  else
    gaveammo = 0;

  if (player.weaponowned[weapon])
    gaveweapon = 0;
  else {
    gaveweapon = 1;
    player.weaponowned[weapon] = 1;
    player.pendingweapon = weapon;
  }

  return (gaveweapon || gaveammo) ? 1 : 0;
}

//
// P_GiveBody
// Returns false if the body isn't needed at all
//
export function P_GiveBody(player: player_t, num: number): number {
  if (player.health >= C.MAXHEALTH)
    return 0;

  player.health += num;
  if (player.health > C.MAXHEALTH)
    player.health = C.MAXHEALTH;
  player.mo!.health = player.health;

  return 1;
}

//
// P_GiveArmor
// Returns false if the armor is worse
// than the current armor.
//
export function P_GiveArmor(player: player_t, armortype: number): number {
  let hits: number;

  hits = armortype * 100;
  if (player.armorpoints >= hits)
    return 0;	// don't pick up

  player.armortype = armortype;
  player.armorpoints = hits;

  return 1;
}

//
// P_GiveCard
//
export function P_GiveCard(player: player_t, card: number): void {
  if (player.cards[card])
    return;

  player.bonuscount = BONUSADD;
  player.cards[card] = 1;
}

//
// P_GivePower
//
export function P_GivePower(player: player_t, power: number): number {
  if (power === C.pw_invulnerability) {
    player.powers[power] = C.INVULNTICS;
    return 1;
  }

  if (power === C.pw_invisibility) {
    player.powers[power] = C.INVISTICS;
    player.mo!.flags |= C.MF_SHADOW;
    return 1;
  }

  if (power === C.pw_infrared) {
    player.powers[power] = C.INFRATICS;
    return 1;
  }

  if (power === C.pw_ironfeet) {
    player.powers[power] = C.IRONTICS;
    return 1;
  }

  if (power === C.pw_strength) {
    P_GiveBody(player, 100);
    player.powers[power] = 1;
    return 1;
  }

  if (player.powers[power])
    return 0;	// already got it

  player.powers[power] = 1;
  return 1;
}

//
// P_TouchSpecialThing
//
export function P_TouchSpecialThing(special: mobj_t, toucher: mobj_t): void {
  let player: player_t;
  let i: number;
  let delta: number;
  let sound: number;

  delta = (special.z - toucher.z) | 0;

  if (delta > toucher.height
    || delta < -8 * C.FRACUNIT) {
    // out of reach
    return;
  }

  sound = C.sfx_itemup;
  player = toucher.player as player_t;

  // Dead thing touching.
  // Can happen with a sliding player corpse.
  if (toucher.health <= 0)
    return;

  // Identify by sprite.
  switch (special.sprite) {
    // armor
    case C.SPR_ARM1:
      if (!P_GiveArmor(player, 1))
        return;
      player.message = GOTARMOR;
      break;

    case C.SPR_ARM2:
      if (!P_GiveArmor(player, 2))
        return;
      player.message = GOTMEGA;
      break;

    // bonus items
    case C.SPR_BON1:
      player.health++;		// can go over 100%
      if (player.health > 200)
        player.health = 200;
      player.mo!.health = player.health;
      player.message = GOTHTHBONUS;
      break;

    case C.SPR_BON2:
      player.armorpoints++;		// can go over 100%
      if (player.armorpoints > 200)
        player.armorpoints = 200;
      if (!player.armortype)
        player.armortype = 1;
      player.message = GOTARMBONUS;
      break;

    case C.SPR_SOUL:
      player.health += 100;
      if (player.health > 200)
        player.health = 200;
      player.mo!.health = player.health;
      player.message = GOTSUPER;
      sound = C.sfx_getpow;
      break;

    case C.SPR_MEGA:
      if (G.gamemode !== C.commercial)
        return;
      player.health = 200;
      player.mo!.health = player.health;
      P_GiveArmor(player, 2);
      player.message = GOTMSPHERE;
      sound = C.sfx_getpow;
      break;

    // cards
    // leave cards for everyone
    case C.SPR_BKEY:
      if (!player.cards[C.it_bluecard])
        player.message = GOTBLUECARD;
      P_GiveCard(player, C.it_bluecard);
      if (!G.netgame)
        break;
      return;

    case C.SPR_YKEY:
      if (!player.cards[C.it_yellowcard])
        player.message = GOTYELWCARD;
      P_GiveCard(player, C.it_yellowcard);
      if (!G.netgame)
        break;
      return;

    case C.SPR_RKEY:
      if (!player.cards[C.it_redcard])
        player.message = GOTREDCARD;
      P_GiveCard(player, C.it_redcard);
      if (!G.netgame)
        break;
      return;

    case C.SPR_BSKU:
      if (!player.cards[C.it_blueskull])
        player.message = GOTBLUESKUL;
      P_GiveCard(player, C.it_blueskull);
      if (!G.netgame)
        break;
      return;

    case C.SPR_YSKU:
      if (!player.cards[C.it_yellowskull])
        player.message = GOTYELWSKUL;
      P_GiveCard(player, C.it_yellowskull);
      if (!G.netgame)
        break;
      return;

    case C.SPR_RSKU:
      if (!player.cards[C.it_redskull])
        player.message = GOTREDSKULL;
      P_GiveCard(player, C.it_redskull);
      if (!G.netgame)
        break;
      return;

    // medikits, heals
    case C.SPR_STIM:
      if (!P_GiveBody(player, 10))
        return;
      player.message = GOTSTIM;
      break;

    case C.SPR_MEDI:
      if (!P_GiveBody(player, 25))
        return;

      if (player.health < 25)
        player.message = GOTMEDINEED;
      else
        player.message = GOTMEDIKIT;
      break;

    // power ups
    case C.SPR_PINV:
      if (!P_GivePower(player, C.pw_invulnerability))
        return;
      player.message = GOTINVUL;
      sound = C.sfx_getpow;
      break;

    case C.SPR_PSTR:
      if (!P_GivePower(player, C.pw_strength))
        return;
      player.message = GOTBERSERK;
      if (player.readyweapon !== C.wp_fist)
        player.pendingweapon = C.wp_fist;
      sound = C.sfx_getpow;
      break;

    case C.SPR_PINS:
      if (!P_GivePower(player, C.pw_invisibility))
        return;
      player.message = GOTINVIS;
      sound = C.sfx_getpow;
      break;

    case C.SPR_SUIT:
      if (!P_GivePower(player, C.pw_ironfeet))
        return;
      player.message = GOTSUIT;
      sound = C.sfx_getpow;
      break;

    case C.SPR_PMAP:
      if (!P_GivePower(player, C.pw_allmap))
        return;
      player.message = GOTMAP;
      sound = C.sfx_getpow;
      break;

    case C.SPR_PVIS:
      if (!P_GivePower(player, C.pw_infrared))
        return;
      player.message = GOTVISOR;
      sound = C.sfx_getpow;
      break;

    // ammo
    case C.SPR_CLIP:
      if (special.flags & C.MF_DROPPED) {
        if (!P_GiveAmmo(player, C.am_clip, 0))
          return;
      }
      else {
        if (!P_GiveAmmo(player, C.am_clip, 1))
          return;
      }
      player.message = GOTCLIP;
      break;

    case C.SPR_AMMO:
      if (!P_GiveAmmo(player, C.am_clip, 5))
        return;
      player.message = GOTCLIPBOX;
      break;

    case C.SPR_ROCK:
      if (!P_GiveAmmo(player, C.am_misl, 1))
        return;
      player.message = GOTROCKET;
      break;

    case C.SPR_BROK:
      if (!P_GiveAmmo(player, C.am_misl, 5))
        return;
      player.message = GOTROCKBOX;
      break;

    case C.SPR_CELL:
      if (!P_GiveAmmo(player, C.am_cell, 1))
        return;
      player.message = GOTCELL;
      break;

    case C.SPR_CELP:
      if (!P_GiveAmmo(player, C.am_cell, 5))
        return;
      player.message = GOTCELLBOX;
      break;

    case C.SPR_SHEL:
      if (!P_GiveAmmo(player, C.am_shell, 1))
        return;
      player.message = GOTSHELLS;
      break;

    case C.SPR_SBOX:
      if (!P_GiveAmmo(player, C.am_shell, 5))
        return;
      player.message = GOTSHELLBOX;
      break;

    case C.SPR_BPAK:
      if (!player.backpack) {
        for (i = 0; i < C.NUMAMMO; i++)
          player.maxammo[i] *= 2;
        player.backpack = 1;
      }
      for (i = 0; i < C.NUMAMMO; i++)
        P_GiveAmmo(player, i, 1);
      player.message = GOTBACKPACK;
      break;

    // weapons
    case C.SPR_BFUG:
      if (!P_GiveWeapon(player, C.wp_bfg, 0))
        return;
      player.message = GOTBFG9000;
      sound = C.sfx_wpnup;
      break;

    case C.SPR_MGUN:
      if (!P_GiveWeapon(player, C.wp_chaingun, special.flags & C.MF_DROPPED))
        return;
      player.message = GOTCHAINGUN;
      sound = C.sfx_wpnup;
      break;

    case C.SPR_CSAW:
      if (!P_GiveWeapon(player, C.wp_chainsaw, 0))
        return;
      player.message = GOTCHAINSAW;
      sound = C.sfx_wpnup;
      break;

    case C.SPR_LAUN:
      if (!P_GiveWeapon(player, C.wp_missile, 0))
        return;
      player.message = GOTLAUNCHER;
      sound = C.sfx_wpnup;
      break;

    case C.SPR_PLAS:
      if (!P_GiveWeapon(player, C.wp_plasma, 0))
        return;
      player.message = GOTPLASMA;
      sound = C.sfx_wpnup;
      break;

    case C.SPR_SHOT:
      if (!P_GiveWeapon(player, C.wp_shotgun, special.flags & C.MF_DROPPED))
        return;
      player.message = GOTSHOTGUN;
      sound = C.sfx_wpnup;
      break;

    case C.SPR_SGN2:
      if (!P_GiveWeapon(player, C.wp_supershotgun, special.flags & C.MF_DROPPED))
        return;
      player.message = GOTSHOTGUN2;
      sound = C.sfx_wpnup;
      break;

    default:
      I_Error("P_SpecialThing: Unknown gettable thing");
  }

  if (special.flags & C.MF_COUNTITEM)
    player.itemcount++;
  P_RemoveMobj(special);
  player.bonuscount += BONUSADD;
  if (player === G.players[G.consoleplayer])
    S_StartSound(null, sound);
}

//
// KillMobj
//
export function P_KillMobj(source: mobj_t | null, target: mobj_t): void {
  let item: number;
  let mo: mobj_t;

  target.flags &= ~(C.MF_SHOOTABLE | C.MF_FLOAT | C.MF_SKULLFLY);

  if (target.type !== C.MT_SKULL)
    target.flags &= ~C.MF_NOGRAVITY;

  target.flags |= C.MF_CORPSE | C.MF_DROPOFF;
  target.height >>= 2;

  if (source && source.player) {
    // count for intermission
    if (target.flags & C.MF_COUNTKILL)
      source.player.killcount++;

    if (target.player)
      source.player.frags[G.players.indexOf(target.player)]++;
  }
  else if (!G.netgame && (target.flags & C.MF_COUNTKILL)) {
    // count all monster deaths,
    // even those caused by other monsters
    G.players[0].killcount++;
  }

  if (target.player) {
    // count environment kills against you
    if (!source)
      target.player.frags[G.players.indexOf(target.player)]++;

    target.flags &= ~C.MF_SOLID;
    target.player.playerstate = C.PST_DEAD;
    P_DropWeapon(target.player);

    if (target.player === G.players[G.consoleplayer]
      && G.automapactive) {
      // don't die in auto map,
      // switch view prior to dying
      AM_Stop();
    }

  }

  if (target.health < -target.info.spawnhealth
    && target.info.xdeathstate) {
    P_SetMobjState(target, target.info.xdeathstate);
  }
  else
    P_SetMobjState(target, target.info.deathstate);
  target.tics -= P_Random() & 3;

  if (target.tics < 1)
    target.tics = 1;

  //	I_StartSound (&actor->r, actor->info->deathsound);


  // Drop stuff.
  // This determines the kind of object spawned
  // during the death frame of a thing.
  switch (target.type) {
    case C.MT_WOLFSS:
    case C.MT_POSSESSED:
      item = C.MT_CLIP;
      break;

    case C.MT_SHOTGUY:
      item = C.MT_SHOTGUN;
      break;

    case C.MT_CHAINGUY:
      item = C.MT_CHAINGUN;
      break;

    default:
      return;
  }

  mo = P_SpawnMobj(target.x, target.y, C.ONFLOORZ, item);
  mo.flags |= C.MF_DROPPED;	// special versions of items
}

//
// P_DamageMobj
// Damages both enemies and players
// "inflictor" is the thing that caused the damage
//  creature or missile, can be NULL (slime, etc)
// "source" is the thing to target after taking damage
//  creature or NULL
// Source and inflictor are the same for melee attacks.
// Source can be NULL for slime, barrel explosions
// and other environmental stuff.
//
export function P_DamageMobj(target: mobj_t, inflictor: mobj_t | null, source: mobj_t | null, damage: number): void {
  let ang: number;   // unsigned
  let saved: number;
  let player: player_t | null;
  let thrust: number;
  let temp: number;

  if (!(target.flags & C.MF_SHOOTABLE))
    return;	// shouldn't happen...

  if (target.health <= 0)
    return;

  // R2 AI mobs: hunters (extra players driven by the AI) and monsters are one side;
  // they never damage each other. Off when G.hunterSlots is empty.
  if (G.hunterSlots.size && source && source !== target) {
    const hs = (m: mobj_t) => !!m.player && G.hunterSlots.has(G.players.indexOf(m.player));
    const sideA = (m: mobj_t) => hs(m) || (!m.player);
    if (sideA(source) && sideA(target) && (hs(source) || hs(target)))
      return;
    // 3D game only: monsters of one squad do not hurt each other either (barrels still explode)
    if ((G as any).squad && !source.player && !target.player && source.flags & C.MF_COUNTKILL && target.flags & C.MF_COUNTKILL)
      return;
  }

  if (target.flags & C.MF_SKULLFLY) {
    target.momx = target.momy = target.momz = 0;
  }

  player = target.player;
  // Not in the 1997 source: share of the hunter's damage that counts against the person. Unset in every test.
  const share = (G as any).hunterShare;
  if (share !== undefined && player && player === G.players[0] && source && source.player && source !== target)
    damage = Math.max(1, Math.trunc(damage * share));

  if (player && G.gameskill === C.sk_baby)
    damage >>= 1; 	// take half damage in trainer mode


  // Some close combat weapons should not
  // inflict thrust and push the victim out of reach,
  // thus kick away unless using the chainsaw.
  if (inflictor
    && !(target.flags & C.MF_NOCLIP)
    && (!source
      || !source.player
      || source.player.readyweapon !== C.wp_chainsaw)) {
    ang = R_PointToAngle2(inflictor.x,
      inflictor.y,
      target.x,
      target.y) >>> 0;

    // int arithmetic: damage*(FRACUNIT>>3)*100 wraps at 32 bits (telefrag damage 10000)
    thrust = idiv(Math.imul(Math.imul(damage, C.FRACUNIT >> 3), 100), target.info.mass);

    // make fall forwards sometimes
    if (damage < 40
      && damage > target.health
      && ((target.z - inflictor.z) | 0) > 64 * C.FRACUNIT
      && (P_Random() & 1)) {
      ang = (ang + C.ANG180) >>> 0;
      thrust = Math.imul(thrust, 4);
    }

    ang = ang >>> C.ANGLETOFINESHIFT;
    target.momx = (target.momx + FixedMul(thrust, finecosine[ang])) | 0;
    target.momy = (target.momy + FixedMul(thrust, finesine[ang])) | 0;
  }

  // player specific
  if (player) {
    // end of game hell hack
    if (target.subsector.sector.special === 11
      && damage >= target.health) {
      damage = target.health - 1;
    }


    // Below certain threshold,
    // ignore damage in GOD mode, or with INVUL power.
    if (damage < 1000
      && ((player.cheats & C.CF_GODMODE)
        || player.powers[C.pw_invulnerability])) {
      return;
    }

    if (player.armortype) {
      if (player.armortype === 1)
        saved = idiv(damage, 3);
      else
        saved = idiv(damage, 2);

      if (player.armorpoints <= saved) {
        // armor is used up
        saved = player.armorpoints;
        player.armortype = 0;
      }
      player.armorpoints -= saved;
      damage -= saved;
    }
    player.health -= damage; 	// mirror mobj health here for Dave
    if (player.health < 0)
      player.health = 0;

    player.attacker = source;
    player.damagecount += damage;	// add damage after armor / invuln

    if (player.damagecount > 100)
      player.damagecount = 100;	// teleport stomp does 10k points...

    temp = damage < 100 ? damage : 100;

    if (player === G.players[G.consoleplayer])
      I_Tactile(40, 10, 40 + temp * 2);
  }

  // do the damage
  target.health -= damage;
  if (target.health <= 0) {
    P_KillMobj(source, target);
    return;
  }

  if ((P_Random() < target.info.painchance)
    && !(target.flags & C.MF_SKULLFLY)) {
    target.flags |= C.MF_JUSTHIT;	// fight back!

    P_SetMobjState(target, target.info.painstate);
  }

  target.reactiontime = 0;		// we're awake now...

  if ((!target.threshold || target.type === C.MT_VILE)
    && source && source !== target
    && source.type !== C.MT_VILE) {
    // if not intent on another player,
    // chase after this one
    target.target = source;
    target.threshold = C.BASETHRESHOLD;
    if (target.state === states[target.info.spawnstate]
      && target.info.seestate !== C.S_NULL)
      P_SetMobjState(target, target.info.seestate);
  }

}
