// Port of p_sight.c (1997 source release, GPLv2). Transliterated; see notes/geometry.md
import * as C from './consts';
import { G } from './state';
import { FixedMul, FixedDiv } from './cint';
import { divline_t } from './defs';
import type { mobj_t, seg_t, line_t, subsector_t, sector_t, node_t, vertex_t } from './defs';

// sightzstart, topslope, bottomslope, strace, t2x, t2y, sightcounts live in G.

// C `sector - sectors`: index of a sector in G.sectors (cached per sectors array).
let secArr: any = null;
let secMap = new Map<sector_t, number>();
function sectorindex(sec: sector_t): number {
  if (secArr !== G.sectors || !secMap.has(sec)) {
    secArr = G.sectors;
    secMap = new Map();
    G.sectors.forEach((s: sector_t, i: number) => secMap.set(s, i));
  }
  return secMap.get(sec)!;
}

// P_DivlineSide
// Returns side 0 (front), 1 (back), or 2 (on).
// node is a divline_t, or a node_t cast to divline_t* (same leading fields x, y, dx, dy).
export function P_DivlineSide(x: number, y: number, node: divline_t | node_t): number {
  let dx: number;
  let dy: number;
  let left: number;
  let right: number;

  if (!node.dx) {
    if (x == node.x)
      return 2;

    if (x <= node.x)
      return node.dy > 0 ? 1 : 0;

    return node.dy < 0 ? 1 : 0;
  }

  if (!node.dy) {
    if (x == node.y)   // sic: C compares x with node->y
      return 2;

    if (y <= node.y)
      return node.dx < 0 ? 1 : 0;

    return node.dx > 0 ? 1 : 0;
  }

  dx = (x - node.x) | 0;
  dy = (y - node.y) | 0;

  // plain int multiplies, can wrap
  left = Math.imul(node.dy >> C.FRACBITS, dx >> C.FRACBITS);
  right = Math.imul(dy >> C.FRACBITS, node.dx >> C.FRACBITS);

  if (right < left)
    return 0;    // front side

  if (left == right)
    return 2;
  return 1;      // back side
}

// P_InterceptVector2
// Returns the fractional intercept point
// along the first divline.
// This is only called by the addthings and addlines traversers.
export function P_InterceptVector2(v2: divline_t, v1: divline_t): number {
  let frac: number;
  let num: number;
  let den: number;

  den = (FixedMul(v1.dy >> 8, v2.dx) - FixedMul(v1.dx >> 8, v2.dy)) | 0;

  if (den == 0)
    return 0;
  //	I_Error ("P_InterceptVector: parallel");

  num = (FixedMul(((v1.x - v2.x) | 0) >> 8, v1.dy) +
    FixedMul(((v2.y - v1.y) | 0) >> 8, v1.dx)) | 0;
  frac = FixedDiv(num, den);

  return frac;
}

// P_CrossSubsector
// Returns true
//  if strace crosses the given subsector successfully.
export function P_CrossSubsector(num: number): boolean {
  let seg: number;     // seg_t* seg: index into G.segs
  let sg: seg_t;
  let line: line_t;
  let s1: number;
  let s2: number;
  let count: number;
  let sub: subsector_t;
  let front: sector_t;
  let back: sector_t;
  let opentop: number;
  let openbottom: number;
  const divl = new divline_t();
  let v1: vertex_t;
  let v2: vertex_t;
  let frac: number;
  let slope: number;
  const strace: divline_t = G.strace;

  // (RANGECHECK is not defined in this build)

  sub = G.subsectors[num];

  // check lines
  count = sub.numlines;
  seg = sub.firstline;

  for (; count; seg++, count--) {
    sg = G.segs[seg];
    line = sg.linedef;

    // allready checked other side?
    if (line.validcount == G.validcount)
      continue;

    line.validcount = G.validcount;

    v1 = line.v1;
    v2 = line.v2;
    s1 = P_DivlineSide(v1.x, v1.y, strace);
    s2 = P_DivlineSide(v2.x, v2.y, strace);

    // line isn't crossed?
    if (s1 == s2)
      continue;

    divl.x = v1.x;
    divl.y = v1.y;
    divl.dx = (v2.x - v1.x) | 0;
    divl.dy = (v2.y - v1.y) | 0;
    s1 = P_DivlineSide(strace.x, strace.y, divl);
    s2 = P_DivlineSide(G.t2x, G.t2y, divl);

    // line isn't crossed?
    if (s1 == s2)
      continue;

    // stop because it is not two sided anyway
    // might do this after updating validcount?
    if (!(line.flags & C.ML_TWOSIDED))
      return false;

    // crosses a two sided line
    front = sg.frontsector;
    back = sg.backsector!;

    // no wall to block sight with?
    if (front.floorheight == back.floorheight
      && front.ceilingheight == back.ceilingheight)
      continue;

    // possible occluder
    // because of ceiling height differences
    if (front.ceilingheight < back.ceilingheight)
      opentop = front.ceilingheight;
    else
      opentop = back.ceilingheight;

    // because of ceiling height differences
    if (front.floorheight > back.floorheight)
      openbottom = front.floorheight;
    else
      openbottom = back.floorheight;

    // quick test for totally closed doors
    if (openbottom >= opentop)
      return false;    // stop

    frac = P_InterceptVector2(strace, divl);

    if (front.floorheight != back.floorheight) {
      slope = FixedDiv((openbottom - G.sightzstart) | 0, frac);
      if (slope > G.bottomslope)
        G.bottomslope = slope;
    }

    if (front.ceilingheight != back.ceilingheight) {
      slope = FixedDiv((opentop - G.sightzstart) | 0, frac);
      if (slope < G.topslope)
        G.topslope = slope;
    }

    if (G.topslope <= G.bottomslope)
      return false;    // stop
  }
  // passed the subsector ok
  return true;
}

// P_CrossBSPNode
// Returns true
//  if strace crosses the given node successfully.
export function P_CrossBSPNode(bspnum: number): boolean {
  let bsp: node_t;
  let side: number;

  if (bspnum & C.NF_SUBSECTOR) {
    if (bspnum == -1)
      return P_CrossSubsector(0);
    else
      return P_CrossSubsector(bspnum & (~C.NF_SUBSECTOR));
  }

  bsp = G.nodes[bspnum];

  // decide which side the start point is on
  side = P_DivlineSide(G.strace.x, G.strace.y, bsp);
  if (side == 2)
    side = 0;    // an "on" should cross both sides

  // cross the starting side
  if (!P_CrossBSPNode(bsp.children[side]))
    return false;

  // the partition plane is crossed here
  if (side == P_DivlineSide(G.t2x, G.t2y, bsp)) {
    // the line doesn't touch the other side
    return true;
  }

  // cross the ending side
  return P_CrossBSPNode(bsp.children[side ^ 1]);
}

// P_CheckSight
// Returns true
//  if a straight line between t1 and t2 is unobstructed.
// Uses REJECT.
export function P_CheckSight(t1: mobj_t, t2: mobj_t): boolean {
  let s1: number;
  let s2: number;
  let pnum: number;
  let bytenum: number;
  let bitnum: number;
  const strace: divline_t = G.strace;

  // First check for trivial rejection.

  // Determine subsector entries in REJECT table.
  s1 = sectorindex(t1.subsector.sector);
  s2 = sectorindex(t2.subsector.sector);
  pnum = (Math.imul(s1, G.numsectors) + s2) | 0;
  bytenum = pnum >> 3;
  bitnum = 1 << (pnum & 7);

  // Check in REJECT table.
  // (A read past the end of the lump gives undefined here, which tests as 0; C would read other memory.)
  if (G.rejectmatrix[bytenum] & bitnum) {
    G.sightcounts[0]++;

    // can't possibly be connected
    return false;
  }

  // An unobstructed LOS is possible.
  // Now look from eyes of t1 to any part of t2.
  G.sightcounts[1]++;

  G.validcount++;

  G.sightzstart = (t1.z + t1.height - (t1.height >> 2)) | 0;
  G.topslope = ((t2.z + t2.height) - G.sightzstart) | 0;
  G.bottomslope = ((t2.z) - G.sightzstart) | 0;

  strace.x = t1.x;
  strace.y = t1.y;
  G.t2x = t2.x;
  G.t2y = t2.y;
  strace.dx = (t2.x - t1.x) | 0;
  strace.dy = (t2.y - t1.y) | 0;

  // the head node is the last node output
  return P_CrossBSPNode(G.numnodes - 1);
}
