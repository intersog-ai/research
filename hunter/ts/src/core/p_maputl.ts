// Port of p_maputl.c (1997 source release, GPLv2). Transliterated; see notes/geometry.md
import * as C from './consts';
import { G } from './state';
import { FixedMul, FixedDiv, cabs } from './cint';
import { divline_t } from './defs';
import type { line_t, mobj_t, intercept_t, sector_t, subsector_t } from './defs';
import { R_PointInSubsector } from './r_main';

export type traverser_t = (in_: intercept_t) => boolean;

// P_AproxDistance
// Gives an estimation of distance (not exact)
export function P_AproxDistance(dx: number, dy: number): number {
  dx = cabs(dx);
  dy = cabs(dy);
  if (dx < dy)
    return (dx + dy - (dx >> 1)) | 0;
  return (dx + dy - (dy >> 1)) | 0;
}

// P_PointOnLineSide
// Returns 0 or 1
export function P_PointOnLineSide(x: number, y: number, line: line_t): number {
  let dx: number;
  let dy: number;
  let left: number;
  let right: number;

  if (!line.dx) {
    if (x <= line.v1.x)
      return line.dy > 0 ? 1 : 0;
    return line.dy < 0 ? 1 : 0;
  }
  if (!line.dy) {
    if (y <= line.v1.y)
      return line.dx < 0 ? 1 : 0;
    return line.dx > 0 ? 1 : 0;
  }

  dx = (x - line.v1.x) | 0;
  dy = (y - line.v1.y) | 0;

  left = FixedMul(line.dy >> C.FRACBITS, dx);
  right = FixedMul(dy, line.dx >> C.FRACBITS);

  if (right < left)
    return 0;    // front side
  return 1;      // back side
}

// P_BoxOnLineSide
// Considers the line to be infinite
// Returns side 0 or 1, -1 if box crosses the line.
export function P_BoxOnLineSide(tmbox: Int32Array | number[], ld: line_t): number {
  let p1 = 0;   // uninitialized in C when slopetype is out of range
  let p2 = 0;

  switch (ld.slopetype) {
    case C.ST_HORIZONTAL:
      p1 = tmbox[C.BOXTOP] > ld.v1.y ? 1 : 0;
      p2 = tmbox[C.BOXBOTTOM] > ld.v1.y ? 1 : 0;
      if (ld.dx < 0) {
        p1 ^= 1;
        p2 ^= 1;
      }
      break;

    case C.ST_VERTICAL:
      p1 = tmbox[C.BOXRIGHT] < ld.v1.x ? 1 : 0;
      p2 = tmbox[C.BOXLEFT] < ld.v1.x ? 1 : 0;
      if (ld.dy < 0) {
        p1 ^= 1;
        p2 ^= 1;
      }
      break;

    case C.ST_POSITIVE:
      p1 = P_PointOnLineSide(tmbox[C.BOXLEFT], tmbox[C.BOXTOP], ld);
      p2 = P_PointOnLineSide(tmbox[C.BOXRIGHT], tmbox[C.BOXBOTTOM], ld);
      break;

    case C.ST_NEGATIVE:
      p1 = P_PointOnLineSide(tmbox[C.BOXRIGHT], tmbox[C.BOXTOP], ld);
      p2 = P_PointOnLineSide(tmbox[C.BOXLEFT], tmbox[C.BOXBOTTOM], ld);
      break;
  }

  if (p1 == p2)
    return p1;
  return -1;
}

// P_PointOnDivlineSide
// Returns 0 or 1.
export function P_PointOnDivlineSide(x: number, y: number, line: divline_t): number {
  let dx: number;
  let dy: number;
  let left: number;
  let right: number;

  if (!line.dx) {
    if (x <= line.x)
      return line.dy > 0 ? 1 : 0;
    return line.dy < 0 ? 1 : 0;
  }
  if (!line.dy) {
    if (y <= line.y)
      return line.dx < 0 ? 1 : 0;
    return line.dx > 0 ? 1 : 0;
  }

  dx = (x - line.x) | 0;
  dy = (y - line.y) | 0;

  // try to quickly decide by looking at sign bits
  if ((line.dy ^ line.dx ^ dx ^ dy) & 0x80000000) {
    if ((line.dy ^ dx) & 0x80000000)
      return 1;    // (left is negative)
    return 0;
  }

  left = FixedMul(line.dy >> 8, dx >> 8);
  right = FixedMul(dy >> 8, line.dx >> 8);

  if (right < left)
    return 0;    // front side
  return 1;      // back side
}

// P_MakeDivline
export function P_MakeDivline(li: line_t, dl: divline_t): void {
  dl.x = li.v1.x;
  dl.y = li.v1.y;
  dl.dx = li.dx;
  dl.dy = li.dy;
}

// P_InterceptVector
// Returns the fractional intercept point
// along the first divline.
// This is only called by the addthings
// and addlines traversers.
// (The C file also has an #else float version; it is compiled out by #if 1.)
export function P_InterceptVector(v2: divline_t, v1: divline_t): number {
  let frac: number;
  let num: number;
  let den: number;

  den = (FixedMul(v1.dy >> 8, v2.dx) - FixedMul(v1.dx >> 8, v2.dy)) | 0;

  if (den == 0)
    return 0;
  //	I_Error ("P_InterceptVector: parallel");

  num = (FixedMul(((v1.x - v2.x) | 0) >> 8, v1.dy)
    + FixedMul(((v2.y - v1.y) | 0) >> 8, v1.dx)) | 0;

  frac = FixedDiv(num, den);

  return frac;
}

// P_LineOpening
// Sets opentop and openbottom to the window
// through a two sided line.
// OPTIMIZE: keep this precalculated
export function P_LineOpening(linedef: line_t): void {
  let front: sector_t;
  let back: sector_t;

  if (linedef.sidenum[1] == -1) {
    // single sided line
    G.openrange = 0;
    return;
  }

  front = linedef.frontsector!;
  back = linedef.backsector!;

  if (front.ceilingheight < back.ceilingheight)
    G.opentop = front.ceilingheight;
  else
    G.opentop = back.ceilingheight;

  if (front.floorheight > back.floorheight) {
    G.openbottom = front.floorheight;
    G.lowfloor = back.floorheight;
  } else {
    G.openbottom = back.floorheight;
    G.lowfloor = front.floorheight;
  }

  G.openrange = (G.opentop - G.openbottom) | 0;
}

//
// THING POSITION SETTING
//

// P_UnsetThingPosition
// Unlinks a thing from block map and sectors.
export function P_UnsetThingPosition(thing: mobj_t): void {
  let blockx: number;
  let blocky: number;

  if (!(thing.flags & C.MF_NOSECTOR)) {
    // inert things don't need to be in blockmap?
    // unlink from subsector
    if (thing.snext)
      thing.snext.sprev = thing.sprev;

    if (thing.sprev)
      thing.sprev.snext = thing.snext;
    else
      thing.subsector.sector.thinglist = thing.snext;
  }

  if (!(thing.flags & C.MF_NOBLOCKMAP)) {
    // inert things don't need to be in blockmap
    // unlink from block map
    if (thing.bnext)
      thing.bnext.bprev = thing.bprev;

    if (thing.bprev)
      thing.bprev.bnext = thing.bnext;
    else {
      blockx = ((thing.x - G.bmaporgx) | 0) >> C.MAPBLOCKSHIFT;
      blocky = ((thing.y - G.bmaporgy) | 0) >> C.MAPBLOCKSHIFT;

      if (blockx >= 0 && blockx < G.bmapwidth
        && blocky >= 0 && blocky < G.bmapheight) {
        G.blocklinks[blocky * G.bmapwidth + blockx] = thing.bnext;
      }
    }
  }
}

// P_SetThingPosition
// Links a thing into both a block and a subsector
// based on it's x y.
// Sets thing->subsector properly
export function P_SetThingPosition(thing: mobj_t): void {
  let ss: subsector_t;
  let sec: sector_t;
  let blockx: number;
  let blocky: number;
  let link: number;   // mobj_t** link: index into blocklinks

  // link into subsector
  ss = R_PointInSubsector(thing.x, thing.y);
  thing.subsector = ss;

  if (!(thing.flags & C.MF_NOSECTOR)) {
    // invisible things don't go into the sector links
    sec = ss.sector;

    thing.sprev = null;
    thing.snext = sec.thinglist;

    if (sec.thinglist)
      sec.thinglist.sprev = thing;

    sec.thinglist = thing;
  }

  // link into blockmap
  if (!(thing.flags & C.MF_NOBLOCKMAP)) {
    // inert things don't need to be in blockmap
    blockx = ((thing.x - G.bmaporgx) | 0) >> C.MAPBLOCKSHIFT;
    blocky = ((thing.y - G.bmaporgy) | 0) >> C.MAPBLOCKSHIFT;

    if (blockx >= 0
      && blockx < G.bmapwidth
      && blocky >= 0
      && blocky < G.bmapheight) {
      link = blocky * G.bmapwidth + blockx;
      thing.bprev = null;
      thing.bnext = G.blocklinks[link];
      if (G.blocklinks[link])
        G.blocklinks[link].bprev = thing;

      G.blocklinks[link] = thing;
    } else {
      // thing is off the map
      thing.bnext = thing.bprev = null;
    }
  }
}

//
// BLOCK MAP ITERATORS
//

// P_BlockLinesIterator
// The validcount flags are used to avoid checking lines
// that are marked in multiple mapblocks.
export function P_BlockLinesIterator(x: number, y: number, func: (ld: line_t) => any): boolean {
  let offset: number;
  let list: number;   // short* list: index into blockmaplump
  let ld: line_t;
  const lump: Int16Array = G.blockmaplump;

  if (x < 0
    || y < 0
    || x >= G.bmapwidth
    || y >= G.bmapheight) {
    return true;
  }

  offset = y * G.bmapwidth + x;

  // offset = *(blockmap+offset): a signed short from the lump
  offset = lump[G.blockmap + offset];

  for (list = offset; lump[list] != -1; list++) {
    ld = G.lines[lump[list]];

    if (ld.validcount == G.validcount)
      continue;    // line has already been checked

    ld.validcount = G.validcount;

    if (!func(ld))
      return false;
  }
  return true;    // everything was checked
}

// P_BlockThingsIterator
export function P_BlockThingsIterator(x: number, y: number, func: (mo: mobj_t) => any): boolean {
  let mobj: mobj_t | null;

  if (x < 0
    || y < 0
    || x >= G.bmapwidth
    || y >= G.bmapheight) {
    return true;
  }

  for (mobj = G.blocklinks[y * G.bmapwidth + x];
    mobj;
    mobj = mobj.bnext) {
    if (!func(mobj))
      return false;
  }
  return true;
}

//
// INTERCEPT ROUTINES
//
// intercepts, intercept_p (an index), trace, earlyout, ptflags live in G.

// PIT_AddLineIntercepts.
// Looks for lines in the given block
// that intercept the given trace
// to add to the intercepts list.
// A line is crossed if its endpoints
// are on opposite sides of the trace.
// Returns true if earlyout and a solid line hit.
export function PIT_AddLineIntercepts(ld: line_t): boolean {
  let s1: number;
  let s2: number;
  let frac: number;
  const dl = new divline_t();
  const trace: divline_t = G.trace;
  let ic: intercept_t;

  // avoid precision problems with two routines
  if (trace.dx > C.FRACUNIT * 16
    || trace.dy > C.FRACUNIT * 16
    || trace.dx < -C.FRACUNIT * 16
    || trace.dy < -C.FRACUNIT * 16) {
    s1 = P_PointOnDivlineSide(ld.v1.x, ld.v1.y, trace);
    s2 = P_PointOnDivlineSide(ld.v2.x, ld.v2.y, trace);
  } else {
    s1 = P_PointOnLineSide(trace.x, trace.y, ld);
    s2 = P_PointOnLineSide((trace.x + trace.dx) | 0, (trace.y + trace.dy) | 0, ld);
  }

  if (s1 == s2)
    return true;    // line isn't crossed

  // hit the line
  P_MakeDivline(ld, dl);
  frac = P_InterceptVector(trace, dl);

  if (frac < 0)
    return true;    // behind source

  // try to early out the check
  if (G.earlyout
    && frac < C.FRACUNIT
    && !ld.backsector) {
    return false;   // stop checking
  }

  // C has no bounds check here: intercepts[MAXINTERCEPTS] is overrun.
  if (G.intercept_p >= C.MAXINTERCEPTS)
    throw new Error('OVERFLOW intercepts');
  ic = G.intercepts[G.intercept_p];
  ic.frac = frac;
  ic.isaline = 1;
  ic.d.line = ld;
  G.intercept_p++;

  return true;    // continue
}

// PIT_AddThingIntercepts
export function PIT_AddThingIntercepts(thing: mobj_t): boolean {
  let x1: number;
  let y1: number;
  let x2: number;
  let y2: number;
  let s1: number;
  let s2: number;
  let tracepositive: boolean;
  const dl = new divline_t();
  let frac: number;
  const trace: divline_t = G.trace;
  let ic: intercept_t;

  tracepositive = (trace.dx ^ trace.dy) > 0;

  // check a corner to corner crossection for hit
  if (tracepositive) {
    x1 = (thing.x - thing.radius) | 0;
    y1 = (thing.y + thing.radius) | 0;

    x2 = (thing.x + thing.radius) | 0;
    y2 = (thing.y - thing.radius) | 0;
  } else {
    x1 = (thing.x - thing.radius) | 0;
    y1 = (thing.y - thing.radius) | 0;

    x2 = (thing.x + thing.radius) | 0;
    y2 = (thing.y + thing.radius) | 0;
  }

  s1 = P_PointOnDivlineSide(x1, y1, trace);
  s2 = P_PointOnDivlineSide(x2, y2, trace);

  if (s1 == s2)
    return true;    // line isn't crossed

  dl.x = x1;
  dl.y = y1;
  dl.dx = (x2 - x1) | 0;
  dl.dy = (y2 - y1) | 0;

  frac = P_InterceptVector(trace, dl);

  if (frac < 0)
    return true;    // behind source

  // C has no bounds check here: intercepts[MAXINTERCEPTS] is overrun.
  if (G.intercept_p >= C.MAXINTERCEPTS)
    throw new Error('OVERFLOW intercepts');
  ic = G.intercepts[G.intercept_p];
  ic.frac = frac;
  ic.isaline = 0;
  ic.d.thing = thing;
  G.intercept_p++;

  return true;    // keep going
}

// P_TraverseIntercepts
// Returns true if the traverser function returns true
// for all lines.
export function P_TraverseIntercepts(func: traverser_t, maxfrac: number): boolean {
  let count: number;
  let dist: number;
  let scan: number;              // intercept_t* scan: index
  let in_: intercept_t = null as any;   // shut up compiler warning (C: in = 0)

  count = G.intercept_p;   // intercept_p - intercepts

  while (count--) {
    dist = C.MAXINT;
    for (scan = 0; scan < G.intercept_p; scan++) {
      if (G.intercepts[scan].frac < dist) {
        dist = G.intercepts[scan].frac;
        in_ = G.intercepts[scan];
      }
    }

    if (dist > maxfrac)
      return true;    // checked everything in range

    // (#if 0 UNUSED block omitted, as compiled)

    if (!func(in_))
      return false;   // don't bother going farther

    in_.frac = C.MAXINT;
  }

  return true;    // everything was traversed
}

// P_PathTraverse
// Traces a line from x1,y1 to x2,y2,
// calling the traverser function for each.
// Returns true if the traverser function returns true
// for all lines.
export function P_PathTraverse(x1: number, y1: number, x2: number, y2: number, flags: number, trav: traverser_t): boolean {
  let xt1: number;
  let yt1: number;
  let xt2: number;
  let yt2: number;

  let xstep: number;
  let ystep: number;

  let partial: number;

  let xintercept: number;
  let yintercept: number;

  let mapx: number;
  let mapy: number;

  let mapxstep: number;
  let mapystep: number;

  let count: number;

  const trace: divline_t = G.trace;

  G.earlyout = flags & C.PT_EARLYOUT;

  G.validcount++;
  G.intercept_p = 0;

  if ((((x1 - G.bmaporgx) | 0) & (C.MAPBLOCKSIZE - 1)) == 0)
    x1 = (x1 + C.FRACUNIT) | 0;    // don't side exactly on a line

  if ((((y1 - G.bmaporgy) | 0) & (C.MAPBLOCKSIZE - 1)) == 0)
    y1 = (y1 + C.FRACUNIT) | 0;    // don't side exactly on a line

  trace.x = x1;
  trace.y = y1;
  trace.dx = (x2 - x1) | 0;
  trace.dy = (y2 - y1) | 0;

  x1 = (x1 - G.bmaporgx) | 0;
  y1 = (y1 - G.bmaporgy) | 0;
  xt1 = x1 >> C.MAPBLOCKSHIFT;
  yt1 = y1 >> C.MAPBLOCKSHIFT;

  x2 = (x2 - G.bmaporgx) | 0;
  y2 = (y2 - G.bmaporgy) | 0;
  xt2 = x2 >> C.MAPBLOCKSHIFT;
  yt2 = y2 >> C.MAPBLOCKSHIFT;

  if (xt2 > xt1) {
    mapxstep = 1;
    partial = C.FRACUNIT - ((x1 >> C.MAPBTOFRAC) & (C.FRACUNIT - 1));
    ystep = FixedDiv((y2 - y1) | 0, cabs((x2 - x1) | 0));
  } else if (xt2 < xt1) {
    mapxstep = -1;
    partial = (x1 >> C.MAPBTOFRAC) & (C.FRACUNIT - 1);
    ystep = FixedDiv((y2 - y1) | 0, cabs((x2 - x1) | 0));
  } else {
    mapxstep = 0;
    partial = C.FRACUNIT;
    ystep = 256 * C.FRACUNIT;
  }

  yintercept = ((y1 >> C.MAPBTOFRAC) + FixedMul(partial, ystep)) | 0;

  if (yt2 > yt1) {
    mapystep = 1;
    partial = C.FRACUNIT - ((y1 >> C.MAPBTOFRAC) & (C.FRACUNIT - 1));
    xstep = FixedDiv((x2 - x1) | 0, cabs((y2 - y1) | 0));
  } else if (yt2 < yt1) {
    mapystep = -1;
    partial = (y1 >> C.MAPBTOFRAC) & (C.FRACUNIT - 1);
    xstep = FixedDiv((x2 - x1) | 0, cabs((y2 - y1) | 0));
  } else {
    mapystep = 0;
    partial = C.FRACUNIT;
    xstep = 256 * C.FRACUNIT;
  }
  xintercept = ((x1 >> C.MAPBTOFRAC) + FixedMul(partial, xstep)) | 0;

  // Step through map blocks.
  // Count is present to prevent a round off error
  // from skipping the break.
  mapx = xt1;
  mapy = yt1;

  for (count = 0; count < 64; count++) {
    if (flags & C.PT_ADDLINES) {
      if (!P_BlockLinesIterator(mapx, mapy, PIT_AddLineIntercepts))
        return false;   // early out
    }

    if (flags & C.PT_ADDTHINGS) {
      if ((G as any).modern) {
        // The original looks only in the map blocks on the line, so it misses bodies that stick out of the next block. Look around it, each body once.
        for (let by = mapy - 1; by <= mapy + 1; by++) for (let bx = mapx - 1; bx <= mapx + 1; bx++)
          P_BlockThingsIterator(bx, by, (t: mobj_t) => { if ((t as any).tv === G.validcount) return true; (t as any).tv = G.validcount; return PIT_AddThingIntercepts(t); });
      } else if (!P_BlockThingsIterator(mapx, mapy, PIT_AddThingIntercepts))
        return false;   // early out
    }

    if (mapx == xt2
      && mapy == yt2) {
      break;
    }

    if ((yintercept >> C.FRACBITS) == mapy) {
      yintercept = (yintercept + ystep) | 0;
      mapx += mapxstep;
    } else if ((xintercept >> C.FRACBITS) == mapx) {
      xintercept = (xintercept + xstep) | 0;
      mapy += mapystep;
    }
  }
  // go through the sorted list
  return P_TraverseIntercepts(trav, C.FRACUNIT);
}
