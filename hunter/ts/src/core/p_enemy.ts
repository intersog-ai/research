// Port of p_enemy.c (1997 source release, GPLv2). Transliterated; see notes/monsters.md
import * as C from './consts';
import { G } from './state';
import { states, mobjinfo, finesine, finecosine, mobjinfo_t } from './data';
import { mobj_t, player_t, pspdef_t, sector_t, line_t, thinker_t } from './defs';
import { FixedMul, idiv, cabs } from './cint';
import { S_StartSound, I_Error } from './stubs';
import { P_Random } from './m_random';
import { P_AproxDistance, P_LineOpening, P_UnsetThingPosition, P_SetThingPosition, P_BlockThingsIterator } from './p_maputl';
import { P_TryMove, P_CheckPosition, P_AimLineAttack, P_LineAttack, P_RadiusAttack, P_TeleportMove } from './p_map';
import { P_CheckSight } from './p_sight';
import { R_PointToAngle2 } from './r_main';
import { P_SetMobjState, P_SpawnMobj, P_SpawnMissile, P_SpawnPuff, P_RemoveMobj, P_MobjThinker } from './p_mobj';
import { P_DamageMobj } from './p_inter';
import { A_ReFire } from './p_pspr';
import { P_UseSpecialLine } from './p_switch';
import { EV_DoDoor } from './p_doors';
import { EV_DoFloor } from './p_floor';
import { G_ExitLevel } from './g_game';

// dirtype_t
const DI_EAST = 0;
const DI_NORTHEAST = 1;
const DI_NORTH = 2;
const DI_NORTHWEST = 3;
const DI_WEST = 4;
const DI_SOUTHWEST = 5;
const DI_SOUTH = 6;
const DI_SOUTHEAST = 7;
const DI_NODIR = 8;
const NUMDIRS = 9;

//
// P_NewChaseDir related LUT.
//
// Non-static globals of p_enemy.c that G did not hold: added here.
G.opposite ??= Int32Array.from([
  DI_WEST, DI_SOUTHWEST, DI_SOUTH, DI_SOUTHEAST,
  DI_EAST, DI_NORTHEAST, DI_NORTH, DI_NORTHWEST, DI_NODIR,
]);

G.diags ??= Int32Array.from([
  DI_NORTHWEST, DI_NORTHEAST, DI_SOUTHWEST, DI_SOUTHEAST,
]);

//
// ENEMY THINKING
// Enemies are allways spawned
// with targetplayer = -1, threshold = 0
// Most monsters are spawned unaware of all players,
// but some can be made preaware
//

//
// Called by P_NoiseAlert.
// Recursively traverse adjacent sectors,
// sound blocking lines cut off traversal.
//
// soundtarget: G.soundtarget

export function P_RecursiveSound(sec: sector_t, soundblocks: number): void {
  let i: number;
  let check: line_t;
  let other: sector_t;

  // wake up all monsters in this sector
  if (sec.validcount === G.validcount
    && sec.soundtraversed <= soundblocks + 1) {
    return;		// already flooded
  }

  sec.validcount = G.validcount;
  sec.soundtraversed = soundblocks + 1;
  sec.soundtarget = G.soundtarget;

  for (i = 0; i < sec.linecount; i++) {
    check = sec.lines[i];
    if (!(check.flags & C.ML_TWOSIDED))
      continue;

    P_LineOpening(check);

    if (G.openrange <= 0)
      continue;	// closed door

    if (G.sides[check.sidenum[0]].sector === sec)
      other = G.sides[check.sidenum[1]].sector;
    else
      other = G.sides[check.sidenum[0]].sector;

    if (check.flags & C.ML_SOUNDBLOCK) {
      if (!soundblocks)
        P_RecursiveSound(other, 1);
    }
    else
      P_RecursiveSound(other, soundblocks);
  }
}

//
// P_NoiseAlert
// If a monster yells at a player,
// it will alert other monsters to the player.
//
export function P_NoiseAlert(target: mobj_t, emmiter: mobj_t): void {
  G.soundtarget = target;
  G.validcount++;
  P_RecursiveSound(emmiter.subsector.sector, 0);
}

//
// P_CheckMeleeRange
//
export function P_CheckMeleeRange(actor: mobj_t): number {
  let pl: mobj_t;
  let dist: number;

  if (!actor.target)
    return 0;

  pl = actor.target;
  dist = P_AproxDistance((pl.x - actor.x) | 0, (pl.y - actor.y) | 0);

  if (dist >= C.MELEERANGE - 20 * C.FRACUNIT + pl.info.radius)
    return 0;

  if (!P_CheckSight(actor, actor.target))
    return 0;

  return 1;
}

//
// P_CheckMissileRange
//
export function P_CheckMissileRange(actor: mobj_t): number {
  let dist: number;

  if (!P_CheckSight(actor, actor.target!))
    return 0;

  if (actor.flags & C.MF_JUSTHIT) {
    // the target just hit the enemy,
    // so fight back!
    actor.flags &= ~C.MF_JUSTHIT;
    return 1;
  }

  if (actor.reactiontime)
    return 0;	// do not attack yet

  // OPTIMIZE: get this from a global checksight
  dist = (P_AproxDistance((actor.x - actor.target!.x) | 0,
    (actor.y - actor.target!.y) | 0) - 64 * C.FRACUNIT) | 0;

  if (!actor.info.meleestate)
    dist = (dist - 128 * C.FRACUNIT) | 0;	// no melee attack, so fire more

  dist >>= 16;

  if (actor.type === C.MT_VILE) {
    if (dist > 14 * 64)
      return 0;	// too far away
  }


  if (actor.type === C.MT_UNDEAD) {
    if (dist < 196)
      return 0;	// close for fist attack
    dist >>= 1;
  }


  if (actor.type === C.MT_CYBORG
    || actor.type === C.MT_SPIDER
    || actor.type === C.MT_SKULL) {
    dist >>= 1;
  }

  if (dist > 200)
    dist = 200;

  if (actor.type === C.MT_CYBORG && dist > 160)
    dist = 160;

  if (P_Random() < dist)
    return 0;

  return 1;
}

//
// P_Move
// Move in the current direction,
// returns false if the move is blocked.
//
G.xspeed ??= Int32Array.from([C.FRACUNIT, 47000, 0, -47000, -C.FRACUNIT, -47000, 0, 47000]);
G.yspeed ??= Int32Array.from([0, 47000, C.FRACUNIT, 47000, 0, -47000, -C.FRACUNIT, -47000]);

const MAXSPECIALCROSS = 8;

// spechit, numspechit: G.spechit, G.numspechit (p_map.c)

export function P_Move(actor: mobj_t): number {
  let tryx: number;
  let tryy: number;

  let ld: line_t;

  // warning: 'catch', 'throw', and 'try'
  // are all C++ reserved words
  let try_ok: number;
  let good: number;

  if (actor.movedir === DI_NODIR)
    return 0;

  if ((actor.movedir >>> 0) >= 8)
    I_Error("Weird actor->movedir!");

  tryx = (actor.x + Math.imul(actor.info.speed, G.xspeed[actor.movedir])) | 0;
  tryy = (actor.y + Math.imul(actor.info.speed, G.yspeed[actor.movedir])) | 0;

  try_ok = P_TryMove(actor, tryx, tryy) ? 1 : 0;

  if (!try_ok) {
    // open any specials
    if (actor.flags & C.MF_FLOAT && G.floatok) {
      // must adjust height
      if (actor.z < G.tmfloorz)
        actor.z = (actor.z + C.FLOATSPEED) | 0;
      else
        actor.z = (actor.z - C.FLOATSPEED) | 0;

      actor.flags |= C.MF_INFLOAT;
      return 1;
    }

    if (!G.numspechit)
      return 0;

    actor.movedir = DI_NODIR;
    good = 0;
    // C `while (numspechit--)`: leaves numspechit at -1 afterwards
    while (G.numspechit--) {
      ld = G.spechit[G.numspechit];
      // if the special is not a door
      // that can be opened,
      // return false
      if (P_UseSpecialLine(actor, ld, 0))
        good = 1;
    }
    return good;
  }
  else {
    actor.flags &= ~C.MF_INFLOAT;
  }


  if (!(actor.flags & C.MF_FLOAT))
    actor.z = actor.floorz;
  return 1;
}

//
// TryWalk
// Attempts to move actor on
// in its current (ob->moveangle) direction.
// If blocked by either a wall or an actor
// returns FALSE
// If move is either clear or blocked only by a door,
// returns TRUE and sets...
// If a door is in the way,
// an OpenDoor call is made to start it opening.
//
export function P_TryWalk(actor: mobj_t): number {
  if (!P_Move(actor)) {
    return 0;
  }

  actor.movecount = P_Random() & 15;
  return 1;
}

export function P_NewChaseDir(actor: mobj_t): void {
  let deltax: number;
  let deltay: number;

  const d = new Int32Array(3);  // dirtype_t d[3]; d[0] is never used

  let tdir: number;
  let olddir: number;

  let turnaround: number;

  if (!actor.target)
    I_Error("P_NewChaseDir: called with no target");

  olddir = actor.movedir;
  turnaround = G.opposite[olddir];

  // R2 AI mobs hook 1: a squad goal replaces the target as the point to move toward.
  // Hook off (G.mobHook null or returning null): identical to 1997.
  const goal = G.mobHook ? G.mobHook.goal(actor) : null;
  deltax = ((goal ? goal.x : actor.target!.x) - actor.x) | 0;
  deltay = ((goal ? goal.y : actor.target!.y) - actor.y) | 0;

  if (deltax > 10 * C.FRACUNIT)
    d[1] = DI_EAST;
  else if (deltax < -10 * C.FRACUNIT)
    d[1] = DI_WEST;
  else
    d[1] = DI_NODIR;

  if (deltay < -10 * C.FRACUNIT)
    d[2] = DI_SOUTH;
  else if (deltay > 10 * C.FRACUNIT)
    d[2] = DI_NORTH;
  else
    d[2] = DI_NODIR;

  // try direct route
  if (d[1] !== DI_NODIR
    && d[2] !== DI_NODIR) {
    actor.movedir = G.diags[(((deltay < 0) ? 1 : 0) << 1) + ((deltax > 0) ? 1 : 0)];
    if (actor.movedir !== turnaround && P_TryWalk(actor))
      return;
  }

  // try other directions
  if (P_Random() > 200
    || cabs(deltay) > cabs(deltax)) {
    tdir = d[1];
    d[1] = d[2];
    d[2] = tdir;
  }

  if (d[1] === turnaround)
    d[1] = DI_NODIR;
  if (d[2] === turnaround)
    d[2] = DI_NODIR;

  if (d[1] !== DI_NODIR) {
    actor.movedir = d[1];
    if (P_TryWalk(actor)) {
      // either moved forward or attacked
      return;
    }
  }

  if (d[2] !== DI_NODIR) {
    actor.movedir = d[2];

    if (P_TryWalk(actor))
      return;
  }

  // there is no direct path to the player,
  // so pick another direction.
  if (olddir !== DI_NODIR) {
    actor.movedir = olddir;

    if (P_TryWalk(actor))
      return;
  }

  // randomly determine direction of search
  if (P_Random() & 1) {
    for (tdir = DI_EAST;
      tdir <= DI_SOUTHEAST;
      tdir++) {
      if (tdir !== turnaround) {
        actor.movedir = tdir;

        if (P_TryWalk(actor))
          return;
      }
    }
  }
  else {
    for (tdir = DI_SOUTHEAST;
      tdir !== (DI_EAST - 1);
      tdir--) {
      if (tdir !== turnaround) {
        actor.movedir = tdir;

        if (P_TryWalk(actor))
          return;
      }
    }
  }

  if (turnaround !== DI_NODIR) {
    actor.movedir = turnaround;
    if (P_TryWalk(actor))
      return;
  }

  actor.movedir = DI_NODIR;	// can not move
}

//
// P_LookForPlayers
// If allaround is false, only look 180 degrees in front.
// Returns true if a player is targeted.
//
export function P_LookForPlayers(actor: mobj_t, allaround: number): number {
  let c: number;
  let stop: number;
  let player: player_t;
  let sector: sector_t;
  let an: number;   // angle_t
  let dist: number;

  sector = actor.subsector.sector;

  c = 0;
  stop = (actor.lastlook - 1) & 3;

  for (; ; actor.lastlook = (actor.lastlook + 1) & 3) {
    if (!G.playeringame[actor.lastlook])
      continue;

    if (c++ === 2
      || actor.lastlook === stop) {
      // done looking
      return 0;
    }

    player = G.players[actor.lastlook];

    if (player.health <= 0)
      continue;		// dead

    if (G.hunterSlots.has(actor.lastlook))
      continue;		// R2 AI mobs: hunters are on the monsters' side

    if (!P_CheckSight(actor, player.mo!))
      continue;		// out of sight

    if (!allaround) {
      an = (R_PointToAngle2(actor.x,
        actor.y,
        player.mo!.x,
        player.mo!.y)
        - actor.angle) >>> 0;

      if (an > C.ANG90 && an < C.ANG270) {
        dist = P_AproxDistance((player.mo!.x - actor.x) | 0,
          (player.mo!.y - actor.y) | 0);
        // if real close, react anyway
        if (dist > C.MELEERANGE)
          continue;	// behind back
      }
    }

    actor.target = player.mo;
    return 1;
  }

  return 0;
}

//
// A_KeenDie
// DOOM II special, map 32.
// Uses special tag 666.
//
export function A_KeenDie(mo: mobj_t): void {
  let th: thinker_t;
  let mo2: mobj_t;
  let junk: line_t;

  A_Fall(mo);

  // scan the remaining thinkers
  // to see if all Keens are dead
  for (th = G.thinkercap.next; th !== G.thinkercap; th = th.next) {
    if (th.function !== P_MobjThinker)
      continue;

    mo2 = th as mobj_t;
    if (mo2 !== mo
      && mo2.type === mo.type
      && mo2.health > 0) {
      // other Keen not dead
      return;
    }
  }

  junk = new line_t();   // C: uninitialized local; only tag is read
  junk.tag = 666;
  EV_DoDoor(junk, C.open);
}

//
// ACTION ROUTINES
//

//
// A_Look
// Stay in state until a player is sighted.
//
export function A_Look(actor: mobj_t): void {
  let targ: mobj_t | null;

  actor.threshold = 0;	// any shot will wake up
  targ = actor.subsector.sector.soundtarget;

  // goto seeyou: modelled as a labeled block
  seeyou: {
    if (targ
      && (targ.flags & C.MF_SHOOTABLE)) {
      actor.target = targ;

      if (actor.flags & C.MF_AMBUSH) {
        if (P_CheckSight(actor, actor.target))
          break seeyou;
      }
      else
        break seeyou;
    }


    if (!P_LookForPlayers(actor, 0))
      return;
  }

  // go into chase state
  // seeyou:
  if (actor.info.seesound) {
    let sound: number;

    switch (actor.info.seesound) {
      case C.sfx_posit1:
      case C.sfx_posit2:
      case C.sfx_posit3:
        sound = C.sfx_posit1 + P_Random() % 3;
        break;

      case C.sfx_bgsit1:
      case C.sfx_bgsit2:
        sound = C.sfx_bgsit1 + P_Random() % 2;
        break;

      default:
        sound = actor.info.seesound;
        break;
    }

    if (actor.type === C.MT_SPIDER
      || actor.type === C.MT_CYBORG) {
      // full volume
      S_StartSound(null, sound);
    }
    else
      S_StartSound(actor, sound);
  }

  P_SetMobjState(actor, actor.info.seestate);
}

//
// A_Chase
// Actor has a melee attack,
// so it tries to close as fast as possible
//
export function A_Chase(actor: mobj_t): void {
  let delta: number;

  if (actor.reactiontime)
    actor.reactiontime--;


  // modify target threshold
  if (actor.threshold) {
    if (!actor.target
      || actor.target.health <= 0) {
      actor.threshold = 0;
    }
    else
      actor.threshold--;
  }

  // turn towards movement direction if not there yet
  if (actor.movedir < 8) {
    actor.angle = (actor.angle & (7 << 29)) >>> 0;
    delta = (actor.angle - (actor.movedir << 29)) | 0;   // unsigned difference stored in an int

    if (delta > 0)
      actor.angle = (actor.angle - C.ANG90 / 2) >>> 0;
    else if (delta < 0)
      actor.angle = (actor.angle + C.ANG90 / 2) >>> 0;
  }

  // nomissile: modelled as a labeled block
  nomissile: {
    if (!actor.target
      || !(actor.target.flags & C.MF_SHOOTABLE)) {
      // look for a new target
      if (P_LookForPlayers(actor, 1))
        return; 	// got a new target

      P_SetMobjState(actor, actor.info.spawnstate);
      return;
    }

    // do not attack twice in a row
    if (actor.flags & C.MF_JUSTATTACKED) {
      actor.flags &= ~C.MF_JUSTATTACKED;
      if (G.gameskill !== C.sk_nightmare && !G.fastparm)
        P_NewChaseDir(actor);
      return;
    }

    // check for melee attack
    if (actor.info.meleestate
      && P_CheckMeleeRange(actor)) {
      if (actor.info.attacksound)
        S_StartSound(actor, actor.info.attacksound);

      P_SetMobjState(actor, actor.info.meleestate);
      return;
    }

    // check for missile attack
    if (actor.info.missilestate) {
      if (G.gameskill < C.sk_nightmare
        && !G.fastparm && actor.movecount) {
        break nomissile;
      }

      if (!P_CheckMissileRange(actor))
        break nomissile;

      P_SetMobjState(actor, actor.info.missilestate);
      actor.flags |= C.MF_JUSTATTACKED;
      return;
    }
  }

  // ?
  // nomissile:
  // possibly choose another target
  if (G.netgame
    && !actor.threshold
    && !P_CheckSight(actor, actor.target!)) {
    if (P_LookForPlayers(actor, 1))
      return;	// got a new target
  }

  // chase towards player
  // R2 AI mobs hook 2: hold position: count movecount down, skip moving and turning.
  if (G.mobHook && G.mobHook.hold(actor)) {
    if (actor.movecount > 0) actor.movecount--;
  } else if (--actor.movecount < 0
    || !P_Move(actor)) {
    P_NewChaseDir(actor);
  }

  // make active sound
  if (actor.info.activesound
    && P_Random() < 3) {
    S_StartSound(actor, actor.info.activesound);
  }
}

//
// A_FaceTarget
//
export function A_FaceTarget(actor: mobj_t): void {
  if (!actor.target)
    return;

  actor.flags &= ~C.MF_AMBUSH;

  actor.angle = R_PointToAngle2(actor.x,
    actor.y,
    actor.target.x,
    actor.target.y) >>> 0;

  if (actor.target.flags & C.MF_SHADOW)
    // gcc evaluates the left P_Random() first (checked in p_enemy.o)
    actor.angle = (actor.angle + ((P_Random() - P_Random()) << 21)) >>> 0;
}

//
// A_PosAttack
//
export function A_PosAttack(actor: mobj_t): void {
  let angle: number;   // int in C (not angle_t)
  let damage: number;
  let slope: number;

  if (!actor.target)
    return;

  A_FaceTarget(actor);
  angle = actor.angle | 0;
  slope = P_AimLineAttack(actor, angle >>> 0, C.MISSILERANGE);

  S_StartSound(actor, C.sfx_pistol);
  // gcc evaluates the left P_Random() first (checked in p_enemy.o)
  angle = (angle + ((P_Random() - P_Random()) << 20)) | 0;
  damage = ((P_Random() % 5) + 1) * 3;
  P_LineAttack(actor, angle >>> 0, C.MISSILERANGE, slope, damage);
}

export function A_SPosAttack(actor: mobj_t): void {
  let i: number;
  let angle: number;   // int
  let bangle: number;  // int
  let damage: number;
  let slope: number;

  if (!actor.target)
    return;

  S_StartSound(actor, C.sfx_shotgn);
  A_FaceTarget(actor);
  bangle = actor.angle | 0;
  slope = P_AimLineAttack(actor, bangle >>> 0, C.MISSILERANGE);

  for (i = 0; i < 3; i++) {
    // gcc evaluates the left P_Random() first (checked in p_enemy.o)
    angle = (bangle + ((P_Random() - P_Random()) << 20)) | 0;
    damage = ((P_Random() % 5) + 1) * 3;
    P_LineAttack(actor, angle >>> 0, C.MISSILERANGE, slope, damage);
  }
}

export function A_CPosAttack(actor: mobj_t): void {
  let angle: number;   // int
  let bangle: number;  // int
  let damage: number;
  let slope: number;

  if (!actor.target)
    return;

  S_StartSound(actor, C.sfx_shotgn);
  A_FaceTarget(actor);
  bangle = actor.angle | 0;
  slope = P_AimLineAttack(actor, bangle >>> 0, C.MISSILERANGE);

  // gcc evaluates the left P_Random() first (checked in p_enemy.o)
  angle = (bangle + ((P_Random() - P_Random()) << 20)) | 0;
  damage = ((P_Random() % 5) + 1) * 3;
  P_LineAttack(actor, angle >>> 0, C.MISSILERANGE, slope, damage);
}

export function A_CPosRefire(actor: mobj_t): void {
  // keep firing unless target got out of sight
  A_FaceTarget(actor);

  if (P_Random() < 40)
    return;

  if (!actor.target
    || actor.target.health <= 0
    || !P_CheckSight(actor, actor.target)) {
    P_SetMobjState(actor, actor.info.seestate);
  }
}

export function A_SpidRefire(actor: mobj_t): void {
  // keep firing unless target got out of sight
  A_FaceTarget(actor);

  if (P_Random() < 10)
    return;

  if (!actor.target
    || actor.target.health <= 0
    || !P_CheckSight(actor, actor.target)) {
    P_SetMobjState(actor, actor.info.seestate);
  }
}

export function A_BspiAttack(actor: mobj_t): void {
  if (!actor.target)
    return;

  A_FaceTarget(actor);

  // launch a missile
  P_SpawnMissile(actor, actor.target, C.MT_ARACHPLAZ);
}

//
// A_TroopAttack
//
export function A_TroopAttack(actor: mobj_t): void {
  let damage: number;

  if (!actor.target)
    return;

  A_FaceTarget(actor);
  if (P_CheckMeleeRange(actor)) {
    S_StartSound(actor, C.sfx_claw);
    damage = (P_Random() % 8 + 1) * 3;
    P_DamageMobj(actor.target, actor, actor, damage);
    return;
  }


  // launch a missile
  P_SpawnMissile(actor, actor.target, C.MT_TROOPSHOT);
}

export function A_SargAttack(actor: mobj_t): void {
  let damage: number;

  if (!actor.target)
    return;

  A_FaceTarget(actor);
  if (P_CheckMeleeRange(actor)) {
    damage = ((P_Random() % 10) + 1) * 4;
    P_DamageMobj(actor.target, actor, actor, damage);
  }
}

export function A_HeadAttack(actor: mobj_t): void {
  let damage: number;

  if (!actor.target)
    return;

  A_FaceTarget(actor);
  if (P_CheckMeleeRange(actor)) {
    damage = (P_Random() % 6 + 1) * 10;
    P_DamageMobj(actor.target, actor, actor, damage);
    return;
  }

  // launch a missile
  P_SpawnMissile(actor, actor.target, C.MT_HEADSHOT);
}

export function A_CyberAttack(actor: mobj_t): void {
  if (!actor.target)
    return;

  A_FaceTarget(actor);
  P_SpawnMissile(actor, actor.target, C.MT_ROCKET);
}


export function A_BruisAttack(actor: mobj_t): void {
  let damage: number;

  if (!actor.target)
    return;

  if (P_CheckMeleeRange(actor)) {
    S_StartSound(actor, C.sfx_claw);
    damage = (P_Random() % 8 + 1) * 10;
    P_DamageMobj(actor.target, actor, actor, damage);
    return;
  }

  // launch a missile
  P_SpawnMissile(actor, actor.target, C.MT_BRUISERSHOT);
}

//
// A_SkelMissile
//
export function A_SkelMissile(actor: mobj_t): void {
  let mo: mobj_t;

  if (!actor.target)
    return;

  A_FaceTarget(actor);
  actor.z = (actor.z + 16 * C.FRACUNIT) | 0;	// so missile spawns higher
  mo = P_SpawnMissile(actor, actor.target, C.MT_TRACER);
  actor.z = (actor.z - 16 * C.FRACUNIT) | 0;	// back to normal

  mo.x = (mo.x + mo.momx) | 0;
  mo.y = (mo.y + mo.momy) | 0;
  mo.tracer = actor.target;
}

G.TRACEANGLE ??= 0xc000000;

export function A_Tracer(actor: mobj_t): void {
  let exact: number;   // angle_t
  let dist: number;
  let slope: number;
  let dest: mobj_t | null;
  let th: mobj_t;

  if (G.gametic & 3)
    return;

  // spawn a puff of smoke behind the rocket
  P_SpawnPuff(actor.x, actor.y, actor.z);

  th = P_SpawnMobj((actor.x - actor.momx) | 0,
    (actor.y - actor.momy) | 0,
    actor.z, C.MT_SMOKE);

  th.momz = C.FRACUNIT;
  th.tics -= P_Random() & 3;
  if (th.tics < 1)
    th.tics = 1;

  // adjust direction
  dest = actor.tracer;

  if (!dest || dest.health <= 0)
    return;

  // change angle
  exact = R_PointToAngle2(actor.x,
    actor.y,
    dest.x,
    dest.y) >>> 0;

  if (exact !== actor.angle) {
    // unsigned: angle_t - angle_t compared with 0x80000000
    if (((exact - actor.angle) >>> 0) > 0x80000000) {
      actor.angle = (actor.angle - G.TRACEANGLE) >>> 0;
      if (((exact - actor.angle) >>> 0) < 0x80000000)
        actor.angle = exact;
    }
    else {
      actor.angle = (actor.angle + G.TRACEANGLE) >>> 0;
      if (((exact - actor.angle) >>> 0) > 0x80000000)
        actor.angle = exact;
    }
  }

  exact = actor.angle >>> C.ANGLETOFINESHIFT;
  actor.momx = FixedMul(actor.info.speed, finecosine[exact]);
  actor.momy = FixedMul(actor.info.speed, finesine[exact]);

  // change slope
  dist = P_AproxDistance((dest.x - actor.x) | 0,
    (dest.y - actor.y) | 0);

  dist = idiv(dist, actor.info.speed);

  if (dist < 1)
    dist = 1;
  slope = idiv((dest.z + 40 * C.FRACUNIT - actor.z) | 0, dist);

  if (slope < actor.momz)
    actor.momz = (actor.momz - C.FRACUNIT / 8) | 0;
  else
    actor.momz = (actor.momz + C.FRACUNIT / 8) | 0;
}


export function A_SkelWhoosh(actor: mobj_t): void {
  if (!actor.target)
    return;
  A_FaceTarget(actor);
  S_StartSound(actor, C.sfx_skeswg);
}

export function A_SkelFist(actor: mobj_t): void {
  let damage: number;

  if (!actor.target)
    return;

  A_FaceTarget(actor);

  if (P_CheckMeleeRange(actor)) {
    damage = ((P_Random() % 10) + 1) * 6;
    S_StartSound(actor, C.sfx_skepch);
    P_DamageMobj(actor.target, actor, actor, damage);
  }
}

//
// PIT_VileCheck
// Detect a corpse that could be raised.
//
// corpsehit, vileobj, viletryx, viletryy: G.corpsehit, G.vileobj, G.viletryx, G.viletryy

export function PIT_VileCheck(thing: mobj_t): number {
  let maxdist: number;
  let check: number;

  if (!(thing.flags & C.MF_CORPSE))
    return 1;	// not a monster

  if (thing.tics !== -1)
    return 1;	// not lying still yet

  if (thing.info.raisestate === C.S_NULL)
    return 1;	// monster doesn't have a raise state

  maxdist = (thing.info.radius + mobjinfo[C.MT_VILE].radius) | 0;

  if (cabs((thing.x - G.viletryx) | 0) > maxdist
    || cabs((thing.y - G.viletryy) | 0) > maxdist)
    return 1;		// not actually touching

  G.corpsehit = thing;
  G.corpsehit.momx = G.corpsehit.momy = 0;
  G.corpsehit.height <<= 2;
  check = P_CheckPosition(G.corpsehit, G.corpsehit.x, G.corpsehit.y) ? 1 : 0;
  G.corpsehit.height >>= 2;

  if (!check)
    return 1;		// doesn't fit here

  return 0;		// got one, so stop checking
}

//
// A_VileChase
// Check for ressurecting a body
//
export function A_VileChase(actor: mobj_t): void {
  let xl: number;
  let xh: number;
  let yl: number;
  let yh: number;

  let bx: number;
  let by: number;

  let info: mobjinfo_t;
  let temp: mobj_t | null;

  if (actor.movedir !== DI_NODIR) {
    // check for corpses to raise
    G.viletryx =
      (actor.x + Math.imul(actor.info.speed, G.xspeed[actor.movedir])) | 0;
    G.viletryy =
      (actor.y + Math.imul(actor.info.speed, G.yspeed[actor.movedir])) | 0;

    xl = (G.viletryx - G.bmaporgx - C.MAXRADIUS * 2) >> C.MAPBLOCKSHIFT;
    xh = (G.viletryx - G.bmaporgx + C.MAXRADIUS * 2) >> C.MAPBLOCKSHIFT;
    yl = (G.viletryy - G.bmaporgy - C.MAXRADIUS * 2) >> C.MAPBLOCKSHIFT;
    yh = (G.viletryy - G.bmaporgy + C.MAXRADIUS * 2) >> C.MAPBLOCKSHIFT;

    G.vileobj = actor;
    for (bx = xl; bx <= xh; bx++) {
      for (by = yl; by <= yh; by++) {
        // Call PIT_VileCheck to check
        // whether object is a corpse
        // that canbe raised.
        if (!P_BlockThingsIterator(bx, by, PIT_VileCheck)) {
          // got one!
          temp = actor.target;
          actor.target = G.corpsehit;
          A_FaceTarget(actor);
          actor.target = temp;

          P_SetMobjState(actor, C.S_VILE_HEAL1);
          S_StartSound(G.corpsehit, C.sfx_slop);
          info = G.corpsehit.info;

          P_SetMobjState(G.corpsehit, info.raisestate);
          G.corpsehit.height <<= 2;
          G.corpsehit.flags = info.flags;
          G.corpsehit.health = info.spawnhealth;
          G.corpsehit.target = null;

          return;
        }
      }
    }
  }

  // Return to normal attack.
  A_Chase(actor);
}

//
// A_VileStart
//
export function A_VileStart(actor: mobj_t): void {
  S_StartSound(actor, C.sfx_vilatk);
}

//
// A_Fire
// Keep fire in front of player unless out of sight
//
export function A_StartFire(actor: mobj_t): void {
  S_StartSound(actor, C.sfx_flamst);
  A_Fire(actor);
}

export function A_FireCrackle(actor: mobj_t): void {
  S_StartSound(actor, C.sfx_flame);
  A_Fire(actor);
}

export function A_Fire(actor: mobj_t): void {
  let dest: mobj_t | null;
  let an: number;   // unsigned

  dest = actor.tracer;
  if (!dest)
    return;

  // don't move it if the vile lost sight
  if (!P_CheckSight(actor.target!, dest))
    return;

  an = dest.angle >>> C.ANGLETOFINESHIFT;

  P_UnsetThingPosition(actor);
  actor.x = (dest.x + FixedMul(24 * C.FRACUNIT, finecosine[an])) | 0;
  actor.y = (dest.y + FixedMul(24 * C.FRACUNIT, finesine[an])) | 0;
  actor.z = dest.z;
  P_SetThingPosition(actor);
}

//
// A_VileTarget
// Spawn the hellfire
//
export function A_VileTarget(actor: mobj_t): void {
  let fog: mobj_t;

  if (!actor.target)
    return;

  A_FaceTarget(actor);

  // C bug kept: the y coordinate is target->x
  fog = P_SpawnMobj(actor.target.x,
    actor.target.x,
    actor.target.z, C.MT_FIRE);

  actor.tracer = fog;
  fog.target = actor;
  fog.tracer = actor.target;
  A_Fire(fog);
}

//
// A_VileAttack
//
export function A_VileAttack(actor: mobj_t): void {
  let fire: mobj_t | null;
  let an: number;

  if (!actor.target)
    return;

  A_FaceTarget(actor);

  if (!P_CheckSight(actor, actor.target))
    return;

  S_StartSound(actor, C.sfx_barexp);
  P_DamageMobj(actor.target, actor, actor, 20);
  actor.target.momz = idiv(1000 * C.FRACUNIT, actor.target.info.mass);

  an = actor.angle >>> C.ANGLETOFINESHIFT;

  fire = actor.tracer;

  if (!fire)
    return;

  // move the fire between the vile and the player
  fire.x = (actor.target.x - FixedMul(24 * C.FRACUNIT, finecosine[an])) | 0;
  fire.y = (actor.target.y - FixedMul(24 * C.FRACUNIT, finesine[an])) | 0;
  P_RadiusAttack(fire, actor, 70);
}

//
// Mancubus attack,
// firing three missiles (bruisers)
// in three different directions?
// Doesn't look like it.
//
const FATSPREAD = (C.ANG90 / 8) | 0;

export function A_FatRaise(actor: mobj_t): void {
  A_FaceTarget(actor);
  S_StartSound(actor, C.sfx_manatk);
}


export function A_FatAttack1(actor: mobj_t): void {
  let mo: mobj_t;
  let an: number;

  A_FaceTarget(actor);
  // Change direction  to ...
  actor.angle = (actor.angle + FATSPREAD) >>> 0;
  P_SpawnMissile(actor, actor.target!, C.MT_FATSHOT);

  mo = P_SpawnMissile(actor, actor.target!, C.MT_FATSHOT);
  mo.angle = (mo.angle + FATSPREAD) >>> 0;
  an = mo.angle >>> C.ANGLETOFINESHIFT;
  mo.momx = FixedMul(mo.info.speed, finecosine[an]);
  mo.momy = FixedMul(mo.info.speed, finesine[an]);
}

export function A_FatAttack2(actor: mobj_t): void {
  let mo: mobj_t;
  let an: number;

  A_FaceTarget(actor);
  // Now here choose opposite deviation.
  actor.angle = (actor.angle - FATSPREAD) >>> 0;
  P_SpawnMissile(actor, actor.target!, C.MT_FATSHOT);

  mo = P_SpawnMissile(actor, actor.target!, C.MT_FATSHOT);
  mo.angle = (mo.angle - FATSPREAD * 2) >>> 0;
  an = mo.angle >>> C.ANGLETOFINESHIFT;
  mo.momx = FixedMul(mo.info.speed, finecosine[an]);
  mo.momy = FixedMul(mo.info.speed, finesine[an]);
}

export function A_FatAttack3(actor: mobj_t): void {
  let mo: mobj_t;
  let an: number;

  A_FaceTarget(actor);

  mo = P_SpawnMissile(actor, actor.target!, C.MT_FATSHOT);
  mo.angle = (mo.angle - FATSPREAD / 2) >>> 0;
  an = mo.angle >>> C.ANGLETOFINESHIFT;
  mo.momx = FixedMul(mo.info.speed, finecosine[an]);
  mo.momy = FixedMul(mo.info.speed, finesine[an]);

  mo = P_SpawnMissile(actor, actor.target!, C.MT_FATSHOT);
  mo.angle = (mo.angle + FATSPREAD / 2) >>> 0;
  an = mo.angle >>> C.ANGLETOFINESHIFT;
  mo.momx = FixedMul(mo.info.speed, finecosine[an]);
  mo.momy = FixedMul(mo.info.speed, finesine[an]);
}


//
// SkullAttack
// Fly at the player like a missile.
//
const SKULLSPEED = (20 * C.FRACUNIT);

export function A_SkullAttack(actor: mobj_t): void {
  let dest: mobj_t;
  let an: number;   // angle_t
  let dist: number;

  if (!actor.target)
    return;

  dest = actor.target;
  actor.flags |= C.MF_SKULLFLY;

  S_StartSound(actor, actor.info.attacksound);
  A_FaceTarget(actor);
  an = actor.angle >>> C.ANGLETOFINESHIFT;
  actor.momx = FixedMul(SKULLSPEED, finecosine[an]);
  actor.momy = FixedMul(SKULLSPEED, finesine[an]);
  dist = P_AproxDistance((dest.x - actor.x) | 0, (dest.y - actor.y) | 0);
  dist = idiv(dist, SKULLSPEED);

  if (dist < 1)
    dist = 1;
  actor.momz = idiv((dest.z + (dest.height >> 1) - actor.z) | 0, dist);
}

//
// A_PainShootSkull
// Spawn a lost soul and launch it at the target
//
export function A_PainShootSkull(actor: mobj_t, angle: number): void {
  let x: number;
  let y: number;
  let z: number;

  let newmobj: mobj_t;
  let an: number;   // angle_t
  let prestep: number;
  let count: number;
  let currentthinker: thinker_t;

  // count total number of skull currently on the level
  count = 0;

  currentthinker = G.thinkercap.next;
  while (currentthinker !== G.thinkercap) {
    if ((currentthinker.function === P_MobjThinker)
      && (currentthinker as mobj_t).type === C.MT_SKULL)
      count++;
    currentthinker = currentthinker.next;
  }

  // if there are allready 20 skulls on the level,
  // don't spit another one
  if (count > 20)
    return;


  // okay, there's playe for another one
  an = (angle >>> 0) >>> C.ANGLETOFINESHIFT;

  prestep =
    (4 * C.FRACUNIT
      + idiv(3 * (actor.info.radius + mobjinfo[C.MT_SKULL].radius), 2)) | 0;

  x = (actor.x + FixedMul(prestep, finecosine[an])) | 0;
  y = (actor.y + FixedMul(prestep, finesine[an])) | 0;
  z = (actor.z + 8 * C.FRACUNIT) | 0;

  newmobj = P_SpawnMobj(x, y, z, C.MT_SKULL);

  // Check for movements.
  if (!P_TryMove(newmobj, newmobj.x, newmobj.y)) {
    // kill it immediately
    P_DamageMobj(newmobj, actor, actor, 10000);
    return;
  }

  newmobj.target = actor.target;
  A_SkullAttack(newmobj);
}

//
// A_PainAttack
// Spawn a lost soul and launch it at the target
//
export function A_PainAttack(actor: mobj_t): void {
  if (!actor.target)
    return;

  A_FaceTarget(actor);
  A_PainShootSkull(actor, actor.angle);
}


export function A_PainDie(actor: mobj_t): void {
  A_Fall(actor);
  A_PainShootSkull(actor, (actor.angle + C.ANG90) >>> 0);
  A_PainShootSkull(actor, (actor.angle + C.ANG180) >>> 0);
  A_PainShootSkull(actor, (actor.angle + C.ANG270) >>> 0);
}


export function A_Scream(actor: mobj_t): void {
  let sound: number;

  switch (actor.info.deathsound) {
    case 0:
      return;

    case C.sfx_podth1:
    case C.sfx_podth2:
    case C.sfx_podth3:
      sound = C.sfx_podth1 + P_Random() % 3;
      break;

    case C.sfx_bgdth1:
    case C.sfx_bgdth2:
      sound = C.sfx_bgdth1 + P_Random() % 2;
      break;

    default:
      sound = actor.info.deathsound;
      break;
  }

  // Check for bosses.
  if (actor.type === C.MT_SPIDER
    || actor.type === C.MT_CYBORG) {
    // full volume
    S_StartSound(null, sound);
  }
  else
    S_StartSound(actor, sound);
}


export function A_XScream(actor: mobj_t): void {
  S_StartSound(actor, C.sfx_slop);
}

export function A_Pain(actor: mobj_t): void {
  if (actor.info.painsound)
    S_StartSound(actor, actor.info.painsound);
}



export function A_Fall(actor: mobj_t): void {
  // actor is on ground, it can be walked over
  actor.flags &= ~C.MF_SOLID;

  // So change this if corpse objects
  // are meant to be obstacles.
}


//
// A_Explode
//
export function A_Explode(thingy: mobj_t): void {
  P_RadiusAttack(thingy, thingy.target, 128);
}


//
// A_BossDeath
// Possibly trigger special effects
// if on first boss level
//
export function A_BossDeath(mo: mobj_t): void {
  let th: thinker_t;
  let mo2: mobj_t;
  let junk: line_t;
  let i: number;

  if (G.gamemode === C.commercial) {
    if (G.gamemap !== 7)
      return;

    if ((mo.type !== C.MT_FATSO)
      && (mo.type !== C.MT_BABY))
      return;
  }
  else {
    switch (G.gameepisode) {
      case 1:
        if (G.gamemap !== 8)
          return;

        if (mo.type !== C.MT_BRUISER)
          return;
        break;

      case 2:
        if (G.gamemap !== 8)
          return;

        if (mo.type !== C.MT_CYBORG)
          return;
        break;

      case 3:
        if (G.gamemap !== 8)
          return;

        if (mo.type !== C.MT_SPIDER)
          return;

        break;

      case 4:
        switch (G.gamemap) {
          case 6:
            if (mo.type !== C.MT_CYBORG)
              return;
            break;

          case 8:
            if (mo.type !== C.MT_SPIDER)
              return;
            break;

          default:
            return;
            break;
        }
        break;

      default:
        if (G.gamemap !== 8)
          return;
        break;
    }

  }


  // make sure there is a player alive for victory
  for (i = 0; i < C.MAXPLAYERS; i++)
    if (G.playeringame[i] && G.players[i].health > 0)
      break;

  if (i === C.MAXPLAYERS)
    return;	// no one left alive, so do not end game

  // scan the remaining thinkers to see
  // if all bosses are dead
  for (th = G.thinkercap.next; th !== G.thinkercap; th = th.next) {
    if (th.function !== P_MobjThinker)
      continue;

    mo2 = th as mobj_t;
    if (mo2 !== mo
      && mo2.type === mo.type
      && mo2.health > 0) {
      // other boss not dead
      return;
    }
  }

  // victory!
  junk = new line_t();   // C: uninitialized local; only tag is read
  if (G.gamemode === C.commercial) {
    if (G.gamemap === 7) {
      if (mo.type === C.MT_FATSO) {
        junk.tag = 666;
        EV_DoFloor(junk, C.lowerFloorToLowest);
        return;
      }

      if (mo.type === C.MT_BABY) {
        junk.tag = 667;
        EV_DoFloor(junk, C.raiseToTexture);
        return;
      }
    }
  }
  else {
    switch (G.gameepisode) {
      case 1:
        junk.tag = 666;
        EV_DoFloor(junk, C.lowerFloorToLowest);
        return;
        break;

      case 4:
        switch (G.gamemap) {
          case 6:
            junk.tag = 666;
            EV_DoDoor(junk, C.blazeOpen);
            return;
            break;

          case 8:
            junk.tag = 666;
            EV_DoFloor(junk, C.lowerFloorToLowest);
            return;
            break;
        }
    }
  }

  G_ExitLevel();
}


export function A_Hoof(mo: mobj_t): void {
  S_StartSound(mo, C.sfx_hoof);
  A_Chase(mo);
}

export function A_Metal(mo: mobj_t): void {
  S_StartSound(mo, C.sfx_metal);
  A_Chase(mo);
}

export function A_BabyMetal(mo: mobj_t): void {
  S_StartSound(mo, C.sfx_bspwlk);
  A_Chase(mo);
}

export function A_OpenShotgun2(player: player_t, psp: pspdef_t): void {
  S_StartSound(player.mo, C.sfx_dbopn);
}

export function A_LoadShotgun2(player: player_t, psp: pspdef_t): void {
  S_StartSound(player.mo, C.sfx_dbload);
}

export function A_CloseShotgun2(player: player_t, psp: pspdef_t): void {
  S_StartSound(player.mo, C.sfx_dbcls);
  A_ReFire(player, psp);
}



// braintargets, numbraintargets, braintargeton: G.braintargets, G.numbraintargets, G.braintargeton

export function A_BrainAwake(mo: mobj_t): void {
  let thinker: thinker_t;
  let m: mobj_t;

  // find all the target spots
  G.numbraintargets = 0;
  G.braintargeton = 0;

  thinker = G.thinkercap.next;
  for (thinker = G.thinkercap.next;
    thinker !== G.thinkercap;
    thinker = thinker.next) {
    if (thinker.function !== P_MobjThinker)
      continue;	// not a mobj

    m = thinker as mobj_t;

    if (m.type === C.MT_BOSSTARGET) {
      // C has no bounds check on braintargets[32]
      if (G.numbraintargets >= 32)
        throw new Error('OVERFLOW braintargets');
      G.braintargets[G.numbraintargets] = m;
      G.numbraintargets++;
    }
  }

  S_StartSound(null, C.sfx_bossit);
}


export function A_BrainPain(mo: mobj_t): void {
  S_StartSound(null, C.sfx_bospn);
}


export function A_BrainScream(mo: mobj_t): void {
  let x: number;
  let y: number;
  let z: number;
  let th: mobj_t;

  for (x = (mo.x - 196 * C.FRACUNIT) | 0; x < ((mo.x + 320 * C.FRACUNIT) | 0); x = (x + C.FRACUNIT * 8) | 0) {
    y = (mo.y - 320 * C.FRACUNIT) | 0;
    z = 128 + P_Random() * 2 * C.FRACUNIT;
    th = P_SpawnMobj(x, y, z, C.MT_ROCKET);
    th.momz = P_Random() * 512;

    P_SetMobjState(th, C.S_BRAINEXPLODE1);

    th.tics -= P_Random() & 7;
    if (th.tics < 1)
      th.tics = 1;
  }

  S_StartSound(null, C.sfx_bosdth);
}



export function A_BrainExplode(mo: mobj_t): void {
  let x: number;
  let y: number;
  let z: number;
  let th: mobj_t;

  // gcc evaluates the left P_Random() first (checked in p_enemy.o)
  x = (mo.x + (P_Random() - P_Random()) * 2048) | 0;
  y = mo.y;
  z = 128 + P_Random() * 2 * C.FRACUNIT;
  th = P_SpawnMobj(x, y, z, C.MT_ROCKET);
  th.momz = P_Random() * 512;

  P_SetMobjState(th, C.S_BRAINEXPLODE1);

  th.tics -= P_Random() & 7;
  if (th.tics < 1)
    th.tics = 1;
}


export function A_BrainDie(mo: mobj_t): void {
  G_ExitLevel();
}

// static int easy = 0; (static local of A_BrainSpit)
let easy = 0;

export function A_BrainSpit(mo: mobj_t): void {
  let targ: mobj_t;
  let newmobj: mobj_t;

  easy ^= 1;
  if (G.gameskill <= C.sk_easy && (!easy))
    return;

  // shoot a cube at current target
  targ = G.braintargets[G.braintargeton];
  // C: integer % 0 traps (SIGFPE) when there are no brain targets
  if (G.numbraintargets === 0)
    throw new Error('SIGFPE A_BrainSpit: braintargeton % numbraintargets with numbraintargets == 0');
  G.braintargeton = (G.braintargeton + 1) % G.numbraintargets;

  // spawn brain missile
  newmobj = P_SpawnMissile(mo, targ, C.MT_SPAWNSHOT);
  newmobj.target = targ;
  // C: integer division by zero traps (SIGFPE)
  if (newmobj.momy === 0 || newmobj.state.tics === 0)
    throw new Error('SIGFPE A_BrainSpit: division by zero');
  newmobj.reactiontime =
    idiv(idiv((targ.y - mo.y) | 0, newmobj.momy), newmobj.state.tics);

  S_StartSound(null, C.sfx_bospit);
}

// travelling cube sound
export function A_SpawnSound(mo: mobj_t): void {
  S_StartSound(mo, C.sfx_boscub);
  A_SpawnFly(mo);
}

export function A_SpawnFly(mo: mobj_t): void {
  let newmobj: mobj_t;
  let fog: mobj_t;
  let targ: mobj_t;
  let r: number;
  let type: number;

  if (--mo.reactiontime)
    return;	// still flying

  targ = mo.target!;

  // First spawn teleport fog.
  fog = P_SpawnMobj(targ.x, targ.y, targ.z, C.MT_SPAWNFIRE);
  S_StartSound(fog, C.sfx_telept);

  // Randomly select monster to spawn.
  r = P_Random();

  // Probability distribution (kind of :),
  // decreasing likelihood.
  if (r < 50)
    type = C.MT_TROOP;
  else if (r < 90)
    type = C.MT_SERGEANT;
  else if (r < 120)
    type = C.MT_SHADOWS;
  else if (r < 130)
    type = C.MT_PAIN;
  else if (r < 160)
    type = C.MT_HEAD;
  else if (r < 162)
    type = C.MT_VILE;
  else if (r < 172)
    type = C.MT_UNDEAD;
  else if (r < 192)
    type = C.MT_BABY;
  else if (r < 222)
    type = C.MT_FATSO;
  else if (r < 246)
    type = C.MT_KNIGHT;
  else
    type = C.MT_BRUISER;

  newmobj = P_SpawnMobj(targ.x, targ.y, targ.z, type);
  if (P_LookForPlayers(newmobj, 1))
    P_SetMobjState(newmobj, newmobj.info.seestate);

  // telefrag anything in this spot
  P_TeleportMove(newmobj, newmobj.x, newmobj.y);

  // remove self (i.e., cube).
  P_RemoveMobj(mo);
}



export function A_PlayerScream(mo: mobj_t): void {
  // Default death sound.
  let sound = C.sfx_pldeth;

  if ((G.gamemode === C.commercial)
    && (mo.health < -50)) {
    // IF THE PLAYER DIES
    // LESS THAN -50% WITHOUT GIBBING
    sound = C.sfx_pdiehi;
  }

  S_StartSound(mo, sound);
}
