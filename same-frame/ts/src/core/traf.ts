// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_traf.c (Micropolis, GPLv3). Transliterated; see notes/scan-power-traf.md
import * as C from './consts';
import { G } from './state';
import { s16 } from './cint';
import { Rand, Rand16 } from './sim';
import { MoveMapSim } from './power';
import { GetSprite } from './sprite';

/* Traffic Generation */

const MAXDIS = 30;

// macros.h TestBounds
const TestBounds = (x: number, y: number): boolean =>
  ((x >= 0) && (x < C.WORLD_X) && (y >= 0) && (y < C.WORLD_Y));

/* comefrom: DoIndustrial DoCommercial DoResidential */
export function MakeTraf(Zt: number): number {
  let xtem: number, ytem: number;   // short

  xtem = G.SMapX;
  ytem = G.SMapY;
  G.Zsource = s16(Zt);
  G.PosStackN = 0;

  if (FindPRoad()) {		/* look for road on zone perimeter */
    if (TryDrive()) {		/* attempt to drive somewhere */
      SetTrafMem();		/* if sucessful, inc trafdensity */
      G.SMapX = xtem;
      G.SMapY = ytem;
      return (C.TRUE);		/* traffic passed */
    }
    G.SMapX = xtem;
    G.SMapY = ytem;
    return (C.FALSE);		/* traffic failed */
  }
  else return (-1);		/* no road found */
}

/* comefrom: MakeTraf */
export function SetTrafMem(): void {
  let x: number, z: number;   // short

  for (x = G.PosStackN; x > 0; x--) {
    PullPos();
    if (TestBounds(G.SMapX, G.SMapY)) {
      z = G.Map[G.SMapX * C.WORLD_Y + G.SMapY] & C.LOMASK;
      if ((z >= C.ROADBASE) && (z < C.POWERBASE)) {
        /* check for rail */
        z = G.TrfDensity[(G.SMapX >> 1) * C.HWLDY + (G.SMapY >> 1)];
        z += 50;
        if ((z > 240) &&
            (!Rand(5))) {
          z = 240;
          G.TrafMaxX = s16(G.SMapX << 4);
          G.TrafMaxY = s16(G.SMapY << 4);
          const sprite = GetSprite(C.COP);
          if ((sprite !== null) &&
              (sprite.control === -1)) {
            sprite.dest_x = G.TrafMaxX;
            sprite.dest_y = G.TrafMaxY;
          }
        }
        // C quirk kept: z in 241..290 (when Rand(5) != 0) wraps on the Byte store (e.g. 290 -> 34)
        G.TrfDensity[(G.SMapX >> 1) * C.HWLDY + (G.SMapY >> 1)] = z;
      }
    }
  }
}

/* comefrom: TryGo */
export function PushPos(): void {
  G.PosStackN = s16(G.PosStackN + 1);
  G.SMapXStack[G.PosStackN] = G.SMapX;
  G.SMapYStack[G.PosStackN] = G.SMapY;
}

/* comefrom: SetTrafMem */
export function PullPos(): void {
  G.SMapX = G.SMapXStack[G.PosStackN];
  G.SMapY = G.SMapYStack[G.PosStackN];
  G.PosStackN = s16(G.PosStackN - 1);
}

const PerimX = [-1, 0, 1, 2, 2, 2, 1, 0, -1, -2, -2, -2];   // static short PerimX[12] (FindPRoad)
const PerimY = [-2, -2, -2, -1, 0, 1, 2, 2, 2, 1, 0, -1];   // static short PerimY[12] (FindPRoad)

/* comefrom: DoSPZone MakeTraf */
export function FindPRoad(): number {		/* look for road on edges of zone   */
  let tx: number, ty: number, z: number;   // short

  for (z = 0; z < 12; z++) {
    tx = s16(G.SMapX + PerimX[z]);
    ty = s16(G.SMapY + PerimY[z]);
    if (TestBounds(tx, ty)) {
      if (RoadTest(G.Map[tx * C.WORLD_Y + ty])) {
        G.SMapX = tx;
        G.SMapY = ty;
        return (C.TRUE);
      }
    }
  }
  return (C.FALSE);
}

const TPerimX = [-1, 0, 1, 2, 2, 2, 1, 0, -1, -2, -2, -2];   // static short PerimX[12] (FindPTele)
const TPerimY = [-2, -2, -2, -1, 0, 1, 2, 2, 2, 1, 0, -1];   // static short PerimY[12] (FindPTele)

/* Not called anywhere (its only call site in MakeTraf is #if 0). */
export function FindPTele(): number {		/* look for telecommunication on edges of zone */
  let tx: number, ty: number, z: number, tile: number;   // short

  for (z = 0; z < 12; z++) {
    tx = s16(G.SMapX + TPerimX[z]);
    ty = s16(G.SMapY + TPerimY[z]);
    if (TestBounds(tx, ty)) {
      tile = G.Map[tx * C.WORLD_Y + ty] & C.LOMASK;
      if ((tile >= C.TELEBASE) && (tile <= C.TELELAST)) {
        return (C.TRUE);
      }
    }
  }
  return (C.FALSE);
}

/* comefrom: MakeTraf */
export function TryDrive(): number {
  let z: number;   // short

  G.LDir = 5;
  for (z = 0; z < MAXDIS; z++) {	/* Maximum distance to try */
    if (TryGo(z)) {			/* if it got a road */
      if (DriveDone())			/* if destination is reached */
        return (C.TRUE);			/* pass */
    } else {
      if (G.PosStackN) {			/* deadend , backup */
        G.PosStackN = s16(G.PosStackN - 1);
        z += 3;
      }
      else return (C.FALSE);		/* give up at start  */
    }
  }
  return (C.FALSE);			/* gone maxdis */
}

/* comefrom: TryDrive */
export function TryGo(z: number): number {
  let x: number, rdir: number, realdir: number;   // short

  rdir = s16(Rand16() & 3);
  for (x = rdir; x < (rdir + 4); x++) {	/* for the 4 directions */
    realdir = x & 3;
    if (realdir === G.LDir) continue;	/* skip last direction */
    if (RoadTest(GetFromMap(realdir))) {
      MoveMapSim(realdir);
      G.LDir = (realdir + 2) & 3;
      if (z & 1)			/* save pos every other move */
        PushPos();
      return (C.TRUE);
    }
  }
  return (C.FALSE);
}

/* comefrom: TryGo DriveDone */
export function GetFromMap(x: number): number {
  switch (x) {
    case 0:
      if (G.SMapY > 0)
        return (G.Map[G.SMapX * C.WORLD_Y + (G.SMapY - 1)] & C.LOMASK);
      return (C.FALSE);
    case 1:
      if (G.SMapX < (C.WORLD_X - 1))
        return (G.Map[(G.SMapX + 1) * C.WORLD_Y + G.SMapY] & C.LOMASK);
      return (C.FALSE);
    case 2:
      if (G.SMapY < (C.WORLD_Y - 1))
        return (G.Map[G.SMapX * C.WORLD_Y + (G.SMapY + 1)] & C.LOMASK);
      return (C.FALSE);
    case 3:
      if (G.SMapX > 0)
        return (G.Map[(G.SMapX - 1) * C.WORLD_Y + G.SMapY] & C.LOMASK);
      return (C.FALSE);
    default:
      return (C.FALSE);
  }
}

const TARGL = [C.COMBASE, C.LHTHR, C.LHTHR];   // static short TARGL[3]
const TARGH = [C.NUCLEAR, C.PORT, C.COMBASE];  // static short TARGH[3] /* for destinations */

/* comefrom: TryDrive */
export function DriveDone(): number {
  let z: number, l: number, h: number;   // short

  l = TARGL[G.Zsource];
  h = TARGH[G.Zsource];

  if (G.SMapY > 0) {
    z = G.Map[G.SMapX * C.WORLD_Y + (G.SMapY - 1)] & C.LOMASK;
    if ((z >= l) && (z <= h))
      return (C.TRUE);
  }
  if (G.SMapX < (C.WORLD_X - 1)) {
    z = G.Map[(G.SMapX + 1) * C.WORLD_Y + G.SMapY] & C.LOMASK;
    if ((z >= l) && (z <= h))
      return (C.TRUE);
  }
  if (G.SMapY < (C.WORLD_Y - 1)) {
    z = G.Map[G.SMapX * C.WORLD_Y + (G.SMapY + 1)] & C.LOMASK;
    if ((z >= l) && (z <= h))
      return (C.TRUE);
  }
  if (G.SMapX > 0) {
    z = G.Map[(G.SMapX - 1) * C.WORLD_Y + G.SMapY] & C.LOMASK;
    if ((z >= l) && (z <= h))
      return (C.TRUE);
  }

  return (C.FALSE);
}

/* comefrom: TryGo FindPRoad */
export function RoadTest(x: number): number {
  x = x & C.LOMASK;
  if (x < C.ROADBASE)
    return (C.FALSE);
  if (x > C.LASTRAIL)
    return (C.FALSE);
  if ((x >= C.POWERBASE) && (x < C.RAILHPOWERV))
    return (C.FALSE);
  return (C.TRUE);
}
