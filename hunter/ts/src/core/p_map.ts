// Port of p_map.c (1997 source release, GPLv2). Transliterated; see notes/geometry.md
import * as C from './consts';
import { G } from './state';
import { FixedMul, FixedDiv, cabs, idiv } from './cint';
import { finesine, finecosine } from './data';
import type { line_t, mobj_t, intercept_t, player_t, sector_t, subsector_t } from './defs';
import { S_StartSound, I_Error } from './stubs';
import { P_Random } from './m_random';
import {
  P_AproxDistance, P_PointOnLineSide, P_BoxOnLineSide, P_LineOpening,
  P_UnsetThingPosition, P_SetThingPosition, P_BlockLinesIterator, P_BlockThingsIterator, P_PathTraverse,
} from './p_maputl';
import { R_PointInSubsector, R_PointToAngle2 } from './r_main';
import { P_CheckSight } from './p_sight';
import { P_DamageMobj, P_TouchSpecialThing } from './p_inter';
import { P_SetMobjState, P_SpawnPuff, P_SpawnBlood, P_SpawnMobj, P_RemoveMobj } from './p_mobj';
import { P_CrossSpecialLine, P_ShootSpecialLine } from './p_spec';
import { P_UseSpecialLine } from './p_switch';

// keep track of special lines as they are hit,
// but don't process them until the move is proven valid
const MAXSPECIALCROSS = 8;   // #define in p_map.c; G.spechit has this length

// C `ld - lines`: index of a line in G.lines (cached per lines array).
let lineArr: any = null;
let lineMap = new Map<line_t, number>();
function lineindex(ld: line_t): number {
  if (lineArr !== G.lines || !lineMap.has(ld)) {
    lineArr = G.lines;
    lineMap = new Map();
    G.lines.forEach((l: line_t, i: number) => lineMap.set(l, i));
  }
  return lineMap.get(ld)!;
}

//
// TELEPORT MOVE
//

// PIT_StompThing
export function PIT_StompThing(thing: mobj_t): boolean {
  let blockdist: number;

  if (!(thing.flags & C.MF_SHOOTABLE))
    return true;

  blockdist = (thing.radius + G.tmthing.radius) | 0;

  if (cabs((thing.x - G.tmx) | 0) >= blockdist
    || cabs((thing.y - G.tmy) | 0) >= blockdist) {
    // didn't hit it
    return true;
  }

  // don't clip against self
  if (thing == G.tmthing)
    return true;

  // monsters don't stomp things except on boss level
  if (!G.tmthing.player && G.gamemap != 30)
    return false;

  P_DamageMobj(thing, G.tmthing, G.tmthing, 10000);

  return true;
}

// P_TeleportMove
export function P_TeleportMove(thing: mobj_t, x: number, y: number): boolean {
  let xl: number;
  let xh: number;
  let yl: number;
  let yh: number;
  let bx: number;
  let by: number;

  let newsubsec: subsector_t;

  // kill anything occupying the position
  G.tmthing = thing;
  G.tmflags = thing.flags;

  G.tmx = x;
  G.tmy = y;

  G.tmbbox[C.BOXTOP] = y + G.tmthing.radius;
  G.tmbbox[C.BOXBOTTOM] = y - G.tmthing.radius;
  G.tmbbox[C.BOXRIGHT] = x + G.tmthing.radius;
  G.tmbbox[C.BOXLEFT] = x - G.tmthing.radius;

  newsubsec = R_PointInSubsector(x, y);
  G.ceilingline = null;

  // The base floor/ceiling is from the subsector
  // that contains the point.
  // Any contacted lines the step closer together
  // will adjust them.
  G.tmfloorz = G.tmdropoffz = newsubsec.sector.floorheight;
  G.tmceilingz = newsubsec.sector.ceilingheight;

  G.validcount++;
  G.numspechit = 0;

  // stomp on any things contacted
  xl = (G.tmbbox[C.BOXLEFT] - G.bmaporgx - C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
  xh = (G.tmbbox[C.BOXRIGHT] - G.bmaporgx + C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
  yl = (G.tmbbox[C.BOXBOTTOM] - G.bmaporgy - C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
  yh = (G.tmbbox[C.BOXTOP] - G.bmaporgy + C.MAXRADIUS) >> C.MAPBLOCKSHIFT;

  for (bx = xl; bx <= xh; bx++)
    for (by = yl; by <= yh; by++)
      if (!P_BlockThingsIterator(bx, by, PIT_StompThing))
        return false;

  // the move is ok,
  // so link the thing into its new position
  P_UnsetThingPosition(thing);

  thing.floorz = G.tmfloorz;
  thing.ceilingz = G.tmceilingz;
  thing.x = x;
  thing.y = y;

  P_SetThingPosition(thing);

  return true;
}

//
// MOVEMENT ITERATOR FUNCTIONS
//

// PIT_CheckLine
// Adjusts tmfloorz and tmceilingz as lines are contacted
export function PIT_CheckLine(ld: line_t): boolean {
  const tmbbox: Int32Array = G.tmbbox;
  if (tmbbox[C.BOXRIGHT] <= ld.bbox[C.BOXLEFT]
    || tmbbox[C.BOXLEFT] >= ld.bbox[C.BOXRIGHT]
    || tmbbox[C.BOXTOP] <= ld.bbox[C.BOXBOTTOM]
    || tmbbox[C.BOXBOTTOM] >= ld.bbox[C.BOXTOP])
    return true;

  if (P_BoxOnLineSide(tmbbox, ld) != -1)
    return true;

  // A line has been hit

  // The moving thing's destination position will cross
  // the given line.
  // If this should not be allowed, return false.
  // If the line is special, keep track of it
  // to process later if the move is proven ok.
  // NOTE: specials are NOT sorted by order,
  // so two special lines that are only 8 pixels apart
  // could be crossed in either order.

  if (!ld.backsector)
    return false;    // one sided line

  if (!(G.tmthing.flags & C.MF_MISSILE)) {
    if (ld.flags & C.ML_BLOCKING)
      return false;  // explicitly blocking everything

    if (!G.tmthing.player && ld.flags & C.ML_BLOCKMONSTERS)
      return false;  // block monsters only
  }

  // set openrange, opentop, openbottom
  P_LineOpening(ld);

  // adjust floor / ceiling heights
  if (G.opentop < G.tmceilingz) {
    G.tmceilingz = G.opentop;
    G.ceilingline = ld;
  }

  if (G.openbottom > G.tmfloorz)
    G.tmfloorz = G.openbottom;

  if (G.lowfloor < G.tmdropoffz)
    G.tmdropoffz = G.lowfloor;

  // if contacted a special line, add it to the list
  if (ld.special) {
    // C has no bounds check: spechit[MAXSPECIALCROSS] is overrun, and the 1997
    // Linux build crashes (segfault) on the two recorded MAP11 runs.
    // Deliberate difference (R2 AI mobs, Dec 21 2026): keep the extra lines in a
    // longer list and count every overflow, instead of stopping the game.
    // Set G.spechitStrict = true to get the old OVERFLOW stop back.
    if (G.numspechit >= MAXSPECIALCROSS) {
      if (G.spechitStrict)
        throw new Error('OVERFLOW spechit');
      G.spechitOverflows++;
      if (G.onSpechitOverflow) G.onSpechitOverflow(G.numspechit + 1, ld);
    }
    G.spechit[G.numspechit] = ld;
    G.numspechit++;
  }

  return true;
}

// PIT_CheckThing
export function PIT_CheckThing(thing: mobj_t): boolean {
  let blockdist: number;
  let solid: number;
  let damage: number;
  const tmthing: mobj_t = G.tmthing;

  if (!(thing.flags & (C.MF_SOLID | C.MF_SPECIAL | C.MF_SHOOTABLE)))
    return true;

  blockdist = (thing.radius + tmthing.radius) | 0;

  if (cabs((thing.x - G.tmx) | 0) >= blockdist
    || cabs((thing.y - G.tmy) | 0) >= blockdist) {
    // didn't hit it
    return true;
  }

  // don't clip against self
  if (thing == tmthing)
    return true;

  // check for skulls slamming into things
  if (tmthing.flags & C.MF_SKULLFLY) {
    damage = Math.imul((P_Random() % 8) + 1, tmthing.info.damage);

    P_DamageMobj(thing, tmthing, tmthing, damage);

    tmthing.flags &= ~C.MF_SKULLFLY;
    tmthing.momx = tmthing.momy = tmthing.momz = 0;

    P_SetMobjState(tmthing, tmthing.info.spawnstate);

    return false;    // stop moving
  }

  // missiles can hit other things
  if (tmthing.flags & C.MF_MISSILE) {
    // see if it went over / under
    if (tmthing.z > ((thing.z + thing.height) | 0))
      return true;   // overhead
    if (((tmthing.z + tmthing.height) | 0) < thing.z)
      return true;   // underneath

    if (tmthing.target && (
      tmthing.target.type == thing.type ||
      (tmthing.target.type == C.MT_KNIGHT && thing.type == C.MT_BRUISER) ||
      (tmthing.target.type == C.MT_BRUISER && thing.type == C.MT_KNIGHT))) {
      // Don't hit same species as originator.
      if (thing == tmthing.target)
        return true;

      if (thing.type != C.MT_PLAYER) {
        // Explode, but do no damage.
        // Let players missile other players.
        return false;
      }
    }

    if (!(thing.flags & C.MF_SHOOTABLE)) {
      // didn't do any damage
      return !(thing.flags & C.MF_SOLID);
    }

    // damage / explode
    damage = Math.imul((P_Random() % 8) + 1, tmthing.info.damage);
    P_DamageMobj(thing, tmthing, tmthing.target, damage);

    // don't traverse any more
    return false;
  }

  // check for special pickup
  if (thing.flags & C.MF_SPECIAL) {
    solid = thing.flags & C.MF_SOLID;
    if (G.tmflags & C.MF_PICKUP) {
      // can remove thing
      P_TouchSpecialThing(thing, tmthing);
    }
    return !solid;
  }

  return !(thing.flags & C.MF_SOLID);
}

//
// MOVEMENT CLIPPING
//

// P_CheckPosition
// This is purely informative, nothing is modified
// (except things picked up).
export function P_CheckPosition(thing: mobj_t, x: number, y: number): boolean {
  let xl: number;
  let xh: number;
  let yl: number;
  let yh: number;
  let bx: number;
  let by: number;
  let newsubsec: subsector_t;

  G.tmthing = thing;
  G.tmflags = thing.flags;

  G.tmx = x;
  G.tmy = y;

  G.tmbbox[C.BOXTOP] = y + G.tmthing.radius;
  G.tmbbox[C.BOXBOTTOM] = y - G.tmthing.radius;
  G.tmbbox[C.BOXRIGHT] = x + G.tmthing.radius;
  G.tmbbox[C.BOXLEFT] = x - G.tmthing.radius;

  newsubsec = R_PointInSubsector(x, y);
  G.ceilingline = null;

  // The base floor / ceiling is from the subsector
  // that contains the point.
  // Any contacted lines the step closer together
  // will adjust them.
  G.tmfloorz = G.tmdropoffz = newsubsec.sector.floorheight;
  G.tmceilingz = newsubsec.sector.ceilingheight;

  G.validcount++;
  G.numspechit = 0;

  if (G.tmflags & C.MF_NOCLIP)
    return true;

  // Check things first, possibly picking things up.
  // The bounding box is extended by MAXRADIUS
  // because mobj_ts are grouped into mapblocks
  // based on their origin point, and can overlap
  // into adjacent blocks by up to MAXRADIUS units.
  xl = (G.tmbbox[C.BOXLEFT] - G.bmaporgx - C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
  xh = (G.tmbbox[C.BOXRIGHT] - G.bmaporgx + C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
  yl = (G.tmbbox[C.BOXBOTTOM] - G.bmaporgy - C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
  yh = (G.tmbbox[C.BOXTOP] - G.bmaporgy + C.MAXRADIUS) >> C.MAPBLOCKSHIFT;

  for (bx = xl; bx <= xh; bx++)
    for (by = yl; by <= yh; by++)
      if (!P_BlockThingsIterator(bx, by, PIT_CheckThing))
        return false;

  // check lines
  xl = (G.tmbbox[C.BOXLEFT] - G.bmaporgx) >> C.MAPBLOCKSHIFT;
  xh = (G.tmbbox[C.BOXRIGHT] - G.bmaporgx) >> C.MAPBLOCKSHIFT;
  yl = (G.tmbbox[C.BOXBOTTOM] - G.bmaporgy) >> C.MAPBLOCKSHIFT;
  yh = (G.tmbbox[C.BOXTOP] - G.bmaporgy) >> C.MAPBLOCKSHIFT;

  for (bx = xl; bx <= xh; bx++)
    for (by = yl; by <= yh; by++)
      if (!P_BlockLinesIterator(bx, by, PIT_CheckLine))
        return false;

  return true;
}

// P_TryMove
// Attempt to move to a new position,
// crossing special lines unless MF_TELEPORT is set.
export function P_TryMove(thing: mobj_t, x: number, y: number): boolean {
  let oldx: number;
  let oldy: number;
  let side: number;
  let oldside: number;
  let ld: line_t;

  G.floatok = 0;
  if (!P_CheckPosition(thing, x, y))
    return false;    // solid wall or thing

  if (!(thing.flags & C.MF_NOCLIP)) {
    if (((G.tmceilingz - G.tmfloorz) | 0) < thing.height)
      return false;  // doesn't fit

    G.floatok = 1;

    if (!(thing.flags & C.MF_TELEPORT)
      && ((G.tmceilingz - thing.z) | 0) < thing.height)
      return false;  // mobj must lower itself to fit

    if (!(thing.flags & C.MF_TELEPORT)
      && ((G.tmfloorz - thing.z) | 0) > 24 * C.FRACUNIT)
      return false;  // too big a step up

    if (!(thing.flags & (C.MF_DROPOFF | C.MF_FLOAT))
      && ((G.tmfloorz - G.tmdropoffz) | 0) > 24 * C.FRACUNIT)
      return false;  // don't stand over a dropoff
  }

  // the move is ok,
  // so link the thing into its new position
  P_UnsetThingPosition(thing);

  oldx = thing.x;
  oldy = thing.y;
  thing.floorz = G.tmfloorz;
  thing.ceilingz = G.tmceilingz;
  thing.x = x;
  thing.y = y;

  P_SetThingPosition(thing);

  // if any special lines were hit, do the effect
  if (!(thing.flags & (C.MF_TELEPORT | C.MF_NOCLIP))) {
    while (G.numspechit--) {
      // see if the line was crossed
      ld = G.spechit[G.numspechit];
      side = P_PointOnLineSide(thing.x, thing.y, ld);
      oldside = P_PointOnLineSide(oldx, oldy, ld);
      if (side != oldside) {
        if (ld.special)
          P_CrossSpecialLine(lineindex(ld), oldside, thing);
      }
    }
  }

  return true;
}

// P_ThingHeightClip
// Takes a valid thing and adjusts the thing->floorz,
// thing->ceilingz, and possibly thing->z.
// This is called for all nearby monsters
// whenever a sector changes height.
// If the thing doesn't fit,
// the z will be set to the lowest value
// and false will be returned.
export function P_ThingHeightClip(thing: mobj_t): boolean {
  let onfloor: boolean;

  onfloor = (thing.z == thing.floorz);

  P_CheckPosition(thing, thing.x, thing.y);
  // what about stranding a monster partially off an edge?

  thing.floorz = G.tmfloorz;
  thing.ceilingz = G.tmceilingz;

  if (onfloor) {
    // walking monsters rise and fall with the floor
    thing.z = thing.floorz;
  } else {
    // don't adjust a floating monster unless forced to
    if (((thing.z + thing.height) | 0) > thing.ceilingz)
      thing.z = (thing.ceilingz - thing.height) | 0;
  }

  if (((thing.ceilingz - thing.floorz) | 0) < thing.height)
    return false;

  return true;
}

//
// SLIDE MOVE
// Allows the player to slide along any angled walls.
//

// P_HitSlideLine
// Adjusts the xmove / ymove
// so that the next move will slide along the wall.
export function P_HitSlideLine(ld: line_t): void {
  let side: number;

  let lineangle: number;   // angle_t
  let moveangle: number;   // angle_t
  let deltaangle: number;  // angle_t

  let movelen: number;
  let newlen: number;

  if (ld.slopetype == C.ST_HORIZONTAL) {
    G.tmymove = 0;
    return;
  }

  if (ld.slopetype == C.ST_VERTICAL) {
    G.tmxmove = 0;
    return;
  }

  side = P_PointOnLineSide(G.slidemo.x, G.slidemo.y, ld);

  lineangle = R_PointToAngle2(0, 0, ld.dx, ld.dy);

  if (side == 1)
    lineangle = (lineangle + C.ANG180) >>> 0;

  moveangle = R_PointToAngle2(0, 0, G.tmxmove, G.tmymove);
  deltaangle = (moveangle - lineangle) >>> 0;

  if (deltaangle > C.ANG180)
    deltaangle = (deltaangle + C.ANG180) >>> 0;
  //	I_Error ("SlideLine: ang>ANG180");

  lineangle = lineangle >>> C.ANGLETOFINESHIFT;
  deltaangle = deltaangle >>> C.ANGLETOFINESHIFT;

  movelen = P_AproxDistance(G.tmxmove, G.tmymove);
  newlen = FixedMul(movelen, finecosine[deltaangle]);

  G.tmxmove = FixedMul(newlen, finecosine[lineangle]);
  G.tmymove = FixedMul(newlen, finesine[lineangle]);
}

// PTR_SlideTraverse
export function PTR_SlideTraverse(in_: intercept_t): boolean {
  let li: line_t;
  const slidemo: mobj_t = G.slidemo;

  if (!in_.isaline)
    I_Error("PTR_SlideTraverse: not a line?");

  li = in_.d.line!;

  isblocking: {
    if (!(li.flags & C.ML_TWOSIDED)) {
      if (P_PointOnLineSide(slidemo.x, slidemo.y, li)) {
        // don't hit the back side
        return true;
      }
      break isblocking;
    }

    // set openrange, opentop, openbottom
    P_LineOpening(li);

    if (G.openrange < slidemo.height)
      break isblocking;    // doesn't fit

    if (((G.opentop - slidemo.z) | 0) < slidemo.height)
      break isblocking;    // mobj is too high

    if (((G.openbottom - slidemo.z) | 0) > 24 * C.FRACUNIT)
      break isblocking;    // too big a step up

    // this line doesn't block movement
    return true;
  }

  // the line does block movement,
  // see if it is closer than best so far
  // isblocking:
  if (in_.frac < G.bestslidefrac) {
    G.secondslidefrac = G.bestslidefrac;
    G.secondslideline = G.bestslideline;
    G.bestslidefrac = in_.frac;
    G.bestslideline = li;
  }

  return false;    // stop
}

// P_SlideMove
// The momx / momy move is bad, so try to slide
// along a wall.
// Find the first line hit, move flush to it,
// and slide along it
//
// This is a kludgy mess.
export function P_SlideMove(mo: mobj_t): void {
  let leadx: number;
  let leady: number;
  let trailx: number;
  let traily: number;
  let newx: number;
  let newy: number;
  let hitcount: number;

  G.slidemo = mo;
  hitcount = 0;

  // C labels: retry (loop head) and stairstep (falls to the bottom of the loop body).
  retry: for (;;) {
    stairstep: {
      if (++hitcount == 3)
        break stairstep;    // don't loop forever

      // trace along the three leading corners
      if (mo.momx > 0) {
        leadx = (mo.x + mo.radius) | 0;
        trailx = (mo.x - mo.radius) | 0;
      } else {
        leadx = (mo.x - mo.radius) | 0;
        trailx = (mo.x + mo.radius) | 0;
      }

      if (mo.momy > 0) {
        leady = (mo.y + mo.radius) | 0;
        traily = (mo.y - mo.radius) | 0;
      } else {
        leady = (mo.y - mo.radius) | 0;
        traily = (mo.y + mo.radius) | 0;
      }

      G.bestslidefrac = C.FRACUNIT + 1;

      P_PathTraverse(leadx, leady, (leadx + mo.momx) | 0, (leady + mo.momy) | 0,
        C.PT_ADDLINES, PTR_SlideTraverse);
      P_PathTraverse(trailx, leady, (trailx + mo.momx) | 0, (leady + mo.momy) | 0,
        C.PT_ADDLINES, PTR_SlideTraverse);
      P_PathTraverse(leadx, traily, (leadx + mo.momx) | 0, (traily + mo.momy) | 0,
        C.PT_ADDLINES, PTR_SlideTraverse);

      // move up to the wall
      if (G.bestslidefrac == C.FRACUNIT + 1) {
        // the move most have hit the middle, so stairstep
        break stairstep;
      }

      // fudge a bit to make sure it doesn't hit
      G.bestslidefrac = (G.bestslidefrac - 0x800) | 0;
      if (G.bestslidefrac > 0) {
        newx = FixedMul(mo.momx, G.bestslidefrac);
        newy = FixedMul(mo.momy, G.bestslidefrac);

        if (!P_TryMove(mo, (mo.x + newx) | 0, (mo.y + newy) | 0))
          break stairstep;
      }

      // Now continue along the wall.
      // First calculate remainder.
      G.bestslidefrac = (C.FRACUNIT - ((G.bestslidefrac + 0x800) | 0)) | 0;

      if (G.bestslidefrac > C.FRACUNIT)
        G.bestslidefrac = C.FRACUNIT;

      if (G.bestslidefrac <= 0)
        return;

      G.tmxmove = FixedMul(mo.momx, G.bestslidefrac);
      G.tmymove = FixedMul(mo.momy, G.bestslidefrac);

      P_HitSlideLine(G.bestslideline);    // clip the moves

      mo.momx = G.tmxmove;
      mo.momy = G.tmymove;

      if (!P_TryMove(mo, (mo.x + G.tmxmove) | 0, (mo.y + G.tmymove) | 0)) {
        continue retry;
      }
      return;
    }
    // stairstep:
    if (!P_TryMove(mo, mo.x, (mo.y + mo.momy) | 0))
      P_TryMove(mo, (mo.x + mo.momx) | 0, mo.y);
    return;
  }
}

//
// P_LineAttack
//
// linetarget, shootthing, shootz, la_damage, attackrange, aimslope live in G;
// topslope and bottomslope are the p_sight.c globals (extern), also in G.

// PTR_AimTraverse
// Sets linetaget and aimslope when a target is aimed at.
export function PTR_AimTraverse(in_: intercept_t): boolean {
  let li: line_t;
  let th: mobj_t;
  let slope: number;
  let thingtopslope: number;
  let thingbottomslope: number;
  let dist: number;

  if (in_.isaline) {
    li = in_.d.line!;

    if (!(li.flags & C.ML_TWOSIDED))
      return false;    // stop

    // Crosses a two sided line.
    // A two sided line will restrict
    // the possible target ranges.
    P_LineOpening(li);

    if (G.openbottom >= G.opentop)
      return false;    // stop

    dist = FixedMul(G.attackrange, in_.frac);

    if (li.frontsector!.floorheight != li.backsector!.floorheight) {
      slope = FixedDiv((G.openbottom - G.shootz) | 0, dist);
      if (slope > G.bottomslope)
        G.bottomslope = slope;
    }

    if (li.frontsector!.ceilingheight != li.backsector!.ceilingheight) {
      slope = FixedDiv((G.opentop - G.shootz) | 0, dist);
      if (slope < G.topslope)
        G.topslope = slope;
    }

    if (G.topslope <= G.bottomslope)
      return false;    // stop

    return true;       // shot continues
  }

  // shoot a thing
  th = in_.d.thing!;
  if (th == G.shootthing)
    return true;       // can't shoot self

  if (!(th.flags & C.MF_SHOOTABLE))
    return true;       // corpse or something

  // check angles to see if the thing can be aimed at
  dist = FixedMul(G.attackrange, in_.frac);
  thingtopslope = FixedDiv((th.z + th.height - G.shootz) | 0, dist);

  if (thingtopslope < G.bottomslope)
    return true;       // shot over the thing

  thingbottomslope = FixedDiv((th.z - G.shootz) | 0, dist);

  if (thingbottomslope > G.topslope)
    return true;       // shot under the thing

  // this thing can be hit!
  if (thingtopslope > G.topslope)
    thingtopslope = G.topslope;

  if (thingbottomslope < G.bottomslope)
    thingbottomslope = G.bottomslope;

  G.aimslope = idiv((thingtopslope + thingbottomslope) | 0, 2);
  G.linetarget = th;

  return false;        // don't go any farther
}

// PTR_ShootTraverse
export function PTR_ShootTraverse(in_: intercept_t): boolean {
  let x: number;
  let y: number;
  let z: number;
  let frac: number;

  let li: line_t;

  let th: mobj_t;

  let slope: number;
  let dist: number;
  let thingtopslope: number;
  let thingbottomslope: number;

  const trace = G.trace;

  if (in_.isaline) {
    li = in_.d.line!;

    if (li.special)
      P_ShootSpecialLine(G.shootthing, li);

    hitline: {
      if (!(li.flags & C.ML_TWOSIDED))
        break hitline;

      // crosses a two sided line
      P_LineOpening(li);

      dist = FixedMul(G.attackrange, in_.frac);

      if (li.frontsector!.floorheight != li.backsector!.floorheight) {
        slope = FixedDiv((G.openbottom - G.shootz) | 0, dist);
        if (slope > G.aimslope)
          break hitline;
      }

      if (li.frontsector!.ceilingheight != li.backsector!.ceilingheight) {
        slope = FixedDiv((G.opentop - G.shootz) | 0, dist);
        if (slope < G.aimslope)
          break hitline;
      }

      // shot continues
      return true;
    }

    // hit line
    // hitline:
    // position a bit closer
    frac = (in_.frac - FixedDiv(4 * C.FRACUNIT, G.attackrange)) | 0;
    x = (trace.x + FixedMul(trace.dx, frac)) | 0;
    y = (trace.y + FixedMul(trace.dy, frac)) | 0;
    z = (G.shootz + FixedMul(G.aimslope, FixedMul(frac, G.attackrange))) | 0;

    if (li.frontsector!.ceilingpic == G.skyflatnum) {
      // don't shoot the sky!
      if (z > li.frontsector!.ceilingheight)
        return false;

      // it's a sky hack wall
      if (li.backsector && li.backsector.ceilingpic == G.skyflatnum)
        return false;
    }

    // Spawn bullet puffs.
    P_SpawnPuff(x, y, z);

    // don't go any farther
    return false;
  }

  // shoot a thing
  th = in_.d.thing!;
  if (th == G.shootthing)
    return true;       // can't shoot self

  if (!(th.flags & C.MF_SHOOTABLE))
    return true;       // corpse or something

  // check angles to see if the thing can be aimed at
  dist = FixedMul(G.attackrange, in_.frac);
  thingtopslope = FixedDiv((th.z + th.height - G.shootz) | 0, dist);

  if (thingtopslope < G.aimslope)
    return true;       // shot over the thing

  thingbottomslope = FixedDiv((th.z - G.shootz) | 0, dist);

  if (thingbottomslope > G.aimslope)
    return true;       // shot under the thing

  // hit thing
  // position a bit closer
  frac = (in_.frac - FixedDiv(10 * C.FRACUNIT, G.attackrange)) | 0;

  x = (trace.x + FixedMul(trace.dx, frac)) | 0;
  y = (trace.y + FixedMul(trace.dy, frac)) | 0;
  z = (G.shootz + FixedMul(G.aimslope, FixedMul(frac, G.attackrange))) | 0;

  // Spawn bullet puffs or blod spots,
  // depending on target type.
  if (in_.d.thing!.flags & C.MF_NOBLOOD)
    P_SpawnPuff(x, y, z);
  else
    P_SpawnBlood(x, y, z, G.la_damage);

  if (G.la_damage)
    P_DamageMobj(th, G.shootthing, G.shootthing, G.la_damage);

  // don't go any farther
  return false;
}

// P_AimLineAttack
export function P_AimLineAttack(t1: mobj_t, angle: number, distance: number): number {
  let x2: number;
  let y2: number;

  angle = angle >>> C.ANGLETOFINESHIFT;   // angle_t >>=
  G.shootthing = t1;

  x2 = (t1.x + Math.imul(distance >> C.FRACBITS, finecosine[angle])) | 0;
  y2 = (t1.y + Math.imul(distance >> C.FRACBITS, finesine[angle])) | 0;
  G.shootz = (t1.z + (t1.height >> 1) + 8 * C.FRACUNIT) | 0;
  if ((G as any).freeSlope !== undefined && t1 === G.players[0].mo) G.shootz = G.players[0].viewz;   // mouse aim: from the eye, so the hit is under the crosshair

  // can't shoot outside view angles
  G.topslope = idiv(100 * C.FRACUNIT, 160);
  G.bottomslope = idiv(-100 * C.FRACUNIT, 160);

  G.attackrange = distance;
  G.linetarget = null;

  P_PathTraverse(t1.x, t1.y,
    x2, y2,
    C.PT_ADDLINES | C.PT_ADDTHINGS,
    PTR_AimTraverse);

  if (G.linetarget)
    return G.aimslope;

  return 0;
}

// P_LineAttack
// If damage == 0, it is just a test trace
// that will leave linetarget set.
export function P_LineAttack(t1: mobj_t, angle: number, distance: number, slope: number, damage: number): void {
  let x2: number;
  let y2: number;

  angle = angle >>> C.ANGLETOFINESHIFT;   // angle_t >>=
  G.shootthing = t1;
  G.la_damage = damage;
  x2 = (t1.x + Math.imul(distance >> C.FRACBITS, finecosine[angle])) | 0;
  y2 = (t1.y + Math.imul(distance >> C.FRACBITS, finesine[angle])) | 0;
  G.shootz = (t1.z + (t1.height >> 1) + 8 * C.FRACUNIT) | 0;
  if ((G as any).freeSlope !== undefined && t1 === G.players[0].mo) G.shootz = G.players[0].viewz;   // mouse aim: from the eye, so the hit is under the crosshair
  G.attackrange = distance;
  G.aimslope = slope;

  P_PathTraverse(t1.x, t1.y,
    x2, y2,
    C.PT_ADDLINES | C.PT_ADDTHINGS,
    PTR_ShootTraverse);
}

//
// USE LINES
//

export function PTR_UseTraverse(in_: intercept_t): boolean {
  let side: number;

  if (!in_.d.line!.special) {
    P_LineOpening(in_.d.line!);
    if (G.openrange <= 0) {
      S_StartSound(G.usething, C.sfx_noway);

      // can't use through a wall
      return false;
    }
    // not a special line, but keep checking
    return true;
  }

  side = 0;
  if (P_PointOnLineSide(G.usething.x, G.usething.y, in_.d.line!) == 1)
    side = 1;

  //	return false;		// don't use back side

  P_UseSpecialLine(G.usething, in_.d.line!, side);

  // can't use for than one special line in a row
  return false;
}

// P_UseLines
// Looks for special lines in front of the player to activate.
export function P_UseLines(player: player_t): void {
  let angle: number;
  let x1: number;
  let y1: number;
  let x2: number;
  let y2: number;

  G.usething = player.mo;

  // int angle = (angle_t) >> ANGLETOFINESHIFT: unsigned shift
  angle = player.mo!.angle >>> C.ANGLETOFINESHIFT;

  x1 = player.mo!.x;
  y1 = player.mo!.y;
  x2 = (x1 + Math.imul(C.USERANGE >> C.FRACBITS, finecosine[angle])) | 0;
  y2 = (y1 + Math.imul(C.USERANGE >> C.FRACBITS, finesine[angle])) | 0;

  P_PathTraverse(x1, y1, x2, y2, C.PT_ADDLINES, PTR_UseTraverse);
}

//
// RADIUS ATTACK
//

// PIT_RadiusAttack
// "bombsource" is the creature
// that caused the explosion at "bombspot".
export function PIT_RadiusAttack(thing: mobj_t): boolean {
  let dx: number;
  let dy: number;
  let dist: number;

  if (!(thing.flags & C.MF_SHOOTABLE))
    return true;

  // Boss spider and cyborg
  // take no damage from concussion.
  if (thing.type == C.MT_CYBORG
    || thing.type == C.MT_SPIDER)
    return true;

  dx = cabs((thing.x - G.bombspot.x) | 0);
  dy = cabs((thing.y - G.bombspot.y) | 0);

  dist = dx > dy ? dx : dy;
  dist = ((dist - thing.radius) | 0) >> C.FRACBITS;

  if (dist < 0)
    dist = 0;

  if (dist >= G.bombdamage)
    return true;   // out of range

  if (P_CheckSight(thing, G.bombspot)) {
    // must be in direct path
    P_DamageMobj(thing, G.bombspot, G.bombsource, G.bombdamage - dist);
  }

  return true;
}

// P_RadiusAttack
// Source is the creature that caused the explosion at spot.
export function P_RadiusAttack(spot: mobj_t, source: mobj_t | null, damage: number): void {
  let x: number;
  let y: number;

  let xl: number;
  let xh: number;
  let yl: number;
  let yh: number;

  let dist: number;

  // (damage+MAXRADIUS)<<FRACBITS wraps in 32 bits: MAXRADIUS<<16 is 2^37, so dist == damage<<16.
  dist = (damage + C.MAXRADIUS) << C.FRACBITS;
  yh = ((spot.y + dist - G.bmaporgy) | 0) >> C.MAPBLOCKSHIFT;
  yl = ((spot.y - dist - G.bmaporgy) | 0) >> C.MAPBLOCKSHIFT;
  xh = ((spot.x + dist - G.bmaporgx) | 0) >> C.MAPBLOCKSHIFT;
  xl = ((spot.x - dist - G.bmaporgx) | 0) >> C.MAPBLOCKSHIFT;
  G.bombspot = spot;
  G.bombsource = source;
  G.bombdamage = damage;

  for (y = yl; y <= yh; y++)
    for (x = xl; x <= xh; x++)
      P_BlockThingsIterator(x, y, PIT_RadiusAttack);
}

//
// SECTOR HEIGHT CHANGING
// After modifying a sectors floor or ceiling height,
// call this routine to adjust the positions
// of all things that touch the sector.
//
// If anything doesn't fit anymore, true will be returned.
// If crunch is true, they will take damage
//  as they are being crushed.
// If Crunch is false, you should set the sector height back
//  the way it was and call P_ChangeSector again
//  to undo the changes.
//

// PIT_ChangeSector
export function PIT_ChangeSector(thing: mobj_t): boolean {
  let mo: mobj_t;

  if (P_ThingHeightClip(thing)) {
    // keep checking
    return true;
  }

  // crunch bodies to giblets
  if (thing.health <= 0) {
    P_SetMobjState(thing, C.S_GIBS);

    thing.flags &= ~C.MF_SOLID;
    thing.height = 0;
    thing.radius = 0;

    // keep checking
    return true;
  }

  // crunch dropped items
  if (thing.flags & C.MF_DROPPED) {
    P_RemoveMobj(thing);

    // keep checking
    return true;
  }

  if (!(thing.flags & C.MF_SHOOTABLE)) {
    // assume it is bloody gibs or something
    return true;
  }

  G.nofit = 1;

  if (G.crushchange && !(G.leveltime & 3)) {
    P_DamageMobj(thing, null, null, 10);

    // spray blood in a random direction
    mo = P_SpawnMobj(thing.x,
      thing.y,
      (thing.z + idiv(thing.height, 2)) | 0, C.MT_BLOOD);

    // gcc -O0 evaluates the left P_Random() first (checked in p_map.o)
    let r1: number, r2: number;
    r1 = P_Random(); r2 = P_Random();
    mo.momx = (r1 - r2) << 12;
    r1 = P_Random(); r2 = P_Random();
    mo.momy = (r1 - r2) << 12;
  }

  // keep checking (crush other things)
  return true;
}

// P_ChangeSector
export function P_ChangeSector(sector: sector_t, crunch: number | boolean): boolean {
  let x: number;
  let y: number;

  G.nofit = 0;
  G.crushchange = crunch;

  // re-check heights for all things near the moving sector
  for (x = sector.blockbox[C.BOXLEFT]; x <= sector.blockbox[C.BOXRIGHT]; x++)
    for (y = sector.blockbox[C.BOXBOTTOM]; y <= sector.blockbox[C.BOXTOP]; y++)
      P_BlockThingsIterator(x, y, PIT_ChangeSector);

  return !!G.nofit;
}
