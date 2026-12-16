// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_power.c (Micropolis, GPLv3). Transliterated; see notes/scan-power-traf.md
import * as C from './consts';
import { G } from './state';
import { s16, i32 } from './cint';
import { SendMes } from './msg';

/* Power Scan */

// POWERWORD (non-MEGA build): (((x) >>4) + ((y) <<3))
const POWERWORD = (x: number, y: number): number => (x >> 4) + (y << 3);
// SETPOWERBIT: PowerMap[POWERWORD(x,y)] |= 1 << (x & 15)   (Int16Array store truncates to short, like C)
const SETPOWERBIT = (x: number, y: number): void => { G.PowerMap[POWERWORD(x, y)] |= 1 << (x & 15); };

/* comefrom: TestForCond DoPowerScan TryGo */
export function MoveMapSim(MDir: number): number {
  switch (MDir) {
    case 0:
      if (G.SMapY > 0) {
        G.SMapY = s16(G.SMapY - 1);
        return (C.TRUE);
      }
      if (G.SMapY < 0)
        G.SMapY = 0;
      return (C.FALSE);
    case 1:
      if (G.SMapX < (C.WORLD_X - 1)) {
        G.SMapX = s16(G.SMapX + 1);
        return (C.TRUE);
      }
      if (G.SMapX > (C.WORLD_X - 1))
        G.SMapX = C.WORLD_X - 1;
      return (C.FALSE);
    case 2:
      if (G.SMapY < (C.WORLD_Y - 1)) {
        G.SMapY = s16(G.SMapY + 1);
        return (C.TRUE);
      }
      if (G.SMapY > (C.WORLD_Y - 1))
        G.SMapY = C.WORLD_Y - 1;
      return (C.FALSE);
    case 3:
      if (G.SMapX > 0) {
        G.SMapX = s16(G.SMapX - 1);
        return (C.TRUE);
      }
      if (G.SMapX < 0)
        G.SMapX = 0;
      return (C.FALSE);
    case 4:
      return (C.TRUE);
  }
  return (C.FALSE);
}

/* inlined -Don (compiled out with #if 0 in C; kept for the symbol map, not called) */
/* comefrom: DoPowerScan */
export function SetPowerBit(): void {
  let PowerWrd: number;

  /* XXX: assumes 120x100 */
  PowerWrd = (G.SMapX >> 4) + (G.SMapY << 3);
  G.PowerMap[PowerWrd] |= 1 << (G.SMapX & 15);
}

/* inlined (compiled out with #if 0 in C; kept for the symbol map, not called) */
/* comefrom: TestForCond */
export function TestPowerBit(): number {
  let PowerWrd: number;

  if ((G.CChr9 === C.NUCLEAR) || (G.CChr9 === C.POWERPLANT))
    return (1);
  /* XXX: assumes 120x100 */
  PowerWrd = (G.SMapX >> 4) + (G.SMapY << 3);
  if (PowerWrd >= C.PWRMAPSIZE)
    return (0);
  return ((G.PowerMap[PowerWrd] & (1 << (G.SMapX & 15))) ? 1 : 0);
}

/* comefrom: DoPowerScan */
export function TestForCond(TFDir: number): number {
  let xsave: number, ysave: number, PowerWrd: number;   // int

  xsave = G.SMapX;
  ysave = G.SMapY;
  if (MoveMapSim(TFDir)) {
    /* TestPowerBit was taking a lot of time so I swapped the & order -Don */
    // C quirk kept: tests the global CChr9 (the zone being scanned), not the tile at SMapX/SMapY,
    // and the bound check is `> PWRMAPSIZE` (off by one; PowerMap is 850 shorts so index 800 is in range).
    if ((G.Map[G.SMapX * C.WORLD_Y + G.SMapY] & C.CONDBIT) &&
        (G.CChr9 !== C.NUCLEAR) &&
        (G.CChr9 !== C.POWERPLANT) &&
        ((PowerWrd = POWERWORD(G.SMapX, G.SMapY)),
         ((PowerWrd > C.PWRMAPSIZE) ||
          ((G.PowerMap[PowerWrd] & (1 << (G.SMapX & 15))) === 0)))) {
      G.SMapX = xsave;
      G.SMapY = ysave;
      return (C.TRUE);
    }
  }
  G.SMapX = xsave;
  G.SMapY = ysave;
  return (C.FALSE);
}

/* comefrom: Simulate SpecialInit InitSimMemory */
export function DoPowerScan(): void {
  let ADir: number;   // short
  let ConNum: number, Dir: number, x: number;   // int

  for (x = 0; x < C.PWRMAPSIZE; x++)
    G.PowerMap[x] = 0;	/* ClearPowerMem */

  G.MaxPower = i32((G.CoalPop * 700) + (G.NuclearPop * 2000)); /* post release */
  G.NumPower = 0;

  while (G.PowerStackNum) {
    PullPowerStack();
    ADir = 4;
    do {
      G.NumPower = i32(G.NumPower + 1);
      if (G.NumPower > G.MaxPower) {
        SendMes(40);
        return;
      }
      MoveMapSim(ADir);
      SETPOWERBIT(G.SMapX, G.SMapY);
      ConNum = 0;
      Dir = 0;
      while ((Dir < 4) && (ConNum < 2)) {
        if (TestForCond(Dir)) {
          ConNum++;
          ADir = Dir;
        }
        Dir++;
      }
      if (ConNum > 1)
        PushPowerStack();
    } while (ConNum);
  }
}

/* comefrom: DoPowerScan DoSPZone */
export function PushPowerStack(): void {
  if (G.PowerStackNum < (C.PWRSTKSIZE - 2)) {
    G.PowerStackNum++;
    G.PowerStackX[G.PowerStackNum] = G.SMapX;   // char store (Int8Array)
    G.PowerStackY[G.PowerStackNum] = G.SMapY;
  }
}

/* comefrom: DoPowerScan */
export function PullPowerStack(): void {
  if (G.PowerStackNum > 0) {
    G.SMapX = G.PowerStackX[G.PowerStackNum];
    G.SMapY = G.PowerStackY[G.PowerStackNum];
    G.PowerStackNum--;
  }
}
