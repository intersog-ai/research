// Port of r_main.c (1997 source release, GPLv2). Transliterated; see notes/geometry.md
// Only the geometry helpers the game core calls are ported; the renderer is not.
import * as C from './consts';
import { G } from './state';
import { FixedMul, FixedDiv, cabs } from './cint';
import { finesine, tantoangle } from './data';
import { SlopeDiv } from './tables';
import type { node_t, seg_t, subsector_t } from './defs';

// r_main.c globals read by R_PointToAngle / R_PointToDist and written by R_PointToAngle2.
// They are not in state.ts (renderer globals), so they are added here.
G.viewx ??= 0;
G.viewy ??= 0;

// R_PointOnSide
// Returns side 0 (front) or 1 (back).
export function R_PointOnSide(x: number, y: number, node: node_t): number {
  let dx: number;
  let dy: number;
  let left: number;
  let right: number;

  if (!node.dx) {
    if (x <= node.x)
      return node.dy > 0 ? 1 : 0;
    return node.dy < 0 ? 1 : 0;
  }
  if (!node.dy) {
    if (y <= node.y)
      return node.dx < 0 ? 1 : 0;
    return node.dx > 0 ? 1 : 0;
  }

  dx = (x - node.x) | 0;
  dy = (y - node.y) | 0;

  // Try to quickly decide by looking at sign bits.
  if ((node.dy ^ node.dx ^ dx ^ dy) & 0x80000000) {
    if ((node.dy ^ dx) & 0x80000000) {
      // (left is negative)
      return 1;
    }
    return 0;
  }

  left = FixedMul(node.dy >> C.FRACBITS, dx);
  right = FixedMul(dy, node.dx >> C.FRACBITS);

  if (right < left) {
    // front side
    return 0;
  }
  // back side
  return 1;
}

export function R_PointOnSegSide(x: number, y: number, line: seg_t): number {
  let lx: number;
  let ly: number;
  let ldx: number;
  let ldy: number;
  let dx: number;
  let dy: number;
  let left: number;
  let right: number;

  lx = line.v1.x;
  ly = line.v1.y;

  ldx = (line.v2.x - lx) | 0;
  ldy = (line.v2.y - ly) | 0;

  if (!ldx) {
    if (x <= lx)
      return ldy > 0 ? 1 : 0;
    return ldy < 0 ? 1 : 0;
  }
  if (!ldy) {
    if (y <= ly)
      return ldx < 0 ? 1 : 0;
    return ldx > 0 ? 1 : 0;
  }

  dx = (x - lx) | 0;
  dy = (y - ly) | 0;

  // Try to quickly decide by looking at sign bits.
  if ((ldy ^ ldx ^ dx ^ dy) & 0x80000000) {
    if ((ldy ^ dx) & 0x80000000) {
      // (left is negative)
      return 1;
    }
    return 0;
  }

  left = FixedMul(ldy >> C.FRACBITS, dx);
  right = FixedMul(dy, ldx >> C.FRACBITS);

  if (right < left) {
    // front side
    return 0;
  }
  // back side
  return 1;
}

// R_PointToAngle
// Returns angle_t (unsigned 32-bit). SlopeDiv takes unsigned arguments.
export function R_PointToAngle(x: number, y: number): number {
  x = (x - G.viewx) | 0;
  y = (y - G.viewy) | 0;

  if ((!x) && (!y))
    return 0;

  if (x >= 0) {
    // x >=0
    if (y >= 0) {
      // y>= 0
      if (x > y) {
        // octant 0
        return tantoangle[SlopeDiv(y, x)];
      } else {
        // octant 1
        return (C.ANG90 - 1 - tantoangle[SlopeDiv(x, y)]) >>> 0;
      }
    } else {
      // y<0
      y = (-y) | 0;
      if (x > y) {
        // octant 8
        return (-tantoangle[SlopeDiv(y, x)]) >>> 0;
      } else {
        // octant 7
        return (C.ANG270 + tantoangle[SlopeDiv(x, y)]) >>> 0;
      }
    }
  } else {
    // x<0
    x = (-x) | 0;
    if (y >= 0) {
      // y>= 0
      if (x > y) {
        // octant 3
        return (C.ANG180 - 1 - tantoangle[SlopeDiv(y, x)]) >>> 0;
      } else {
        // octant 2
        return (C.ANG90 + tantoangle[SlopeDiv(x, y)]) >>> 0;
      }
    } else {
      // y<0
      y = (-y) | 0;
      if (x > y) {
        // octant 4
        return (C.ANG180 + tantoangle[SlopeDiv(y, x)]) >>> 0;
      } else {
        // octant 5
        return (C.ANG270 - 1 - tantoangle[SlopeDiv(x, y)]) >>> 0;
      }
    }
  }
  return 0;
}

export function R_PointToAngle2(x1: number, y1: number, x2: number, y2: number): number {
  G.viewx = x1;
  G.viewy = y1;
  return R_PointToAngle(x2, y2);
}

export function R_PointToDist(x: number, y: number): number {
  let angle: number;
  let dx: number;
  let dy: number;
  let temp: number;
  let dist: number;

  dx = cabs((x - G.viewx) | 0);
  dy = cabs((y - G.viewy) | 0);

  if (dy > dx) {
    temp = dx;
    dx = dy;
    dy = temp;
  }

  // tantoangle[] + ANG90 is unsigned; the shift is unsigned; the result goes to an int.
  angle = ((tantoangle[FixedDiv(dy, dx) >> C.DBITS] + C.ANG90) >>> 0) >>> C.ANGLETOFINESHIFT;

  // use as cosine
  dist = FixedDiv(dx, finesine[angle]);

  return dist;
}

// R_PointInSubsector
export function R_PointInSubsector(x: number, y: number): subsector_t {
  let node: node_t;
  let side: number;
  let nodenum: number;

  // single subsector is a special case
  if (!G.numnodes)
    return G.subsectors[0];

  nodenum = G.numnodes - 1;

  while (!(nodenum & C.NF_SUBSECTOR)) {
    node = G.nodes[nodenum];
    side = R_PointOnSide(x, y, node);
    nodenum = node.children[side];
  }

  return G.subsectors[nodenum & ~C.NF_SUBSECTOR];
}
