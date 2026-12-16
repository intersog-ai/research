// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_disast.c (Micropolis, GPLv3). Transliterated; see notes/eval-msg-disast-budget.md
import * as C from './consts';
import { G } from './state';
import { s16 } from './cint';
import { Rand, Rand16, DoMeltdown, FireZone } from './sim';
import { MakeAirCrash, MakeTornado, MakeMonster, MakeExplosion } from './sprite';
import { ClearMes, SendMesAt } from './msg';
import { DropFireBombs } from './wstubs';
import { DoEarthQuake } from './stubs';

const TestBounds = (x: number, y: number): boolean =>
  (((x) >= 0) && ((x) < C.WORLD_X) && ((y) >= 0) && ((y) < C.WORLD_Y));

/* Chance of disasters at lev 0 1 2 */
const DisChance: readonly number[] = [10 * 48, 5 * 48, 60];

/* comefrom: Simulate */
export function DoDisasters(): void {
  let x: number;

  if (G.FloodCnt) G.FloodCnt = s16(G.FloodCnt - 1);
  if (G.DisasterEvent)
    ScenarioDisaster();

  x = G.GameLevel;
  if (x > 2) x = 0;

  if (G.NoDisasters) return; /*post*/
  if (!Rand(DisChance[x])) {
    x = Rand(8);
    switch (x) {
      case 0:
      case 1:
        SetFire();
        break;
      case 2:
      case 3:
        MakeFlood();
        break;
      case 4:
        MakeAirCrash();
        break;
      case 5:
        MakeTornado();
        break;
      case 6:
        MakeEarthquake();
        break;
      case 7:
      case 8:
        if (G.PolluteAverage > /* 80 */ 60) MakeMonster();
        break;
    }
  }
}

/* comefrom: DoDisasters */
export function ScenarioDisaster(): void {
  switch (G.DisasterEvent) {
    case 1: /* Dullsville */
      break;
    case 2: /* San Francisco */
      if (G.DisasterWait === 1) MakeEarthquake();
      break;
    case 3: /* Hamburg */
      DropFireBombs();
      break;
    case 4: /* Bern */
      break;
    case 5: /* Tokyo */
      if (G.DisasterWait === 1) MakeMonster();
      break;
    case 6: /* Detroit */
      break;
    case 7: /* Boston */
      if (G.DisasterWait === 1) MakeMeltdown();
      break;
    case 8: /* Rio */
      if ((G.DisasterWait % 24) === 0) MakeFlood();
      break;
  }
  if (G.DisasterWait) G.DisasterWait = s16(G.DisasterWait - 1);
  else G.DisasterEvent = 0;
}

/* comefrom: ScenarioDisaster */
export function MakeMeltdown(): void {
  let x: number, y: number;

  // C quirk kept: loops stop at WORLD_X-1 / WORLD_Y-1 (last column and row skipped)
  for (x = 0; x < (C.WORLD_X - 1); x++) {
    for (y = 0; y < (C.WORLD_Y - 1); y++) {
      /* TILE_IS_NUCLEAR(Map[x][y]) */
      if ((G.Map[x * C.WORLD_Y + y] & C.LOMASK) === C.NUCLEAR) {
        DoMeltdown(x, y);
        return;
      }
    }
  }
}

export function FireBomb(): void {
  G.CrashX = s16(Rand(C.WORLD_X - 1));
  G.CrashY = s16(Rand(C.WORLD_Y - 1));
  MakeExplosion(G.CrashX, G.CrashY);
  ClearMes();
  SendMesAt(-30, G.CrashX, G.CrashY);
}

/* comefrom: DoDisasters ScenarioDisaster */
export function MakeEarthquake(): void {
  let x: number, y: number, z: number;
  let time: number;

  DoEarthQuake();

  SendMesAt(-23, G.CCx, G.CCy);
  time = s16(Rand(700) + 300);
  for (z = 0; z < time; z++) {
    x = s16(Rand(C.WORLD_X - 1));
    y = s16(Rand(C.WORLD_Y - 1));
    if ((x < 0) || (x > (C.WORLD_X - 1)) ||
        (y < 0) || (y > (C.WORLD_Y - 1)))
      continue;
    /* TILE_IS_VULNERABLE(Map[x][y]) */
    if (Vunerable(G.Map[x * C.WORLD_Y + y])) {
      if (z & 0x3)
        G.Map[x * C.WORLD_Y + y] = (C.RUBBLE + C.BULLBIT) + (Rand16() & 3);
      else
        G.Map[x * C.WORLD_Y + y] = (C.FIRE + C.ANIMBIT) + (Rand16() & 7);
    }
  }
}

/* comefrom: DoDisasters */
export function SetFire(): void {
  let x: number, y: number, z: number;

  x = s16(Rand(C.WORLD_X - 1));
  y = s16(Rand(C.WORLD_Y - 1));
  z = G.Map[x * C.WORLD_Y + y];
  /* TILE_IS_ARSONABLE(z) */
  if (!(z & C.ZONEBIT)) {
    z = z & C.LOMASK;
    if ((z > C.LHTHR) && (z < C.LASTZONE)) {
      G.Map[x * C.WORLD_Y + y] = C.FIRE + C.ANIMBIT + (Rand16() & 7);
      G.CrashX = x; G.CrashY = y;
      SendMesAt(-20, x, y);
    }
  }
}

/* comefrom: DoDisasters */
export function MakeFire(): void {
  let t: number, x: number, y: number, z: number;
  for (t = 0; t < 40; t++) {
    x = s16(Rand(C.WORLD_X - 1));
    y = s16(Rand(C.WORLD_Y - 1));
    z = G.Map[x * C.WORLD_Y + y];
    /* !(z & BURNBIT) && TILE_IS_ARSONABLE(z) */
    if ((!(z & C.ZONEBIT)) && (z & C.BURNBIT)) {
      z = z & C.LOMASK;
      if ((z > 21) && (z < C.LASTZONE)) {
        G.Map[x * C.WORLD_Y + y] = C.FIRE + C.ANIMBIT + (Rand16() & 7);
        SendMesAt(20, x, y);
        return;
      }
    }
  }
}

/* comefrom: MakeEarthquake */
export function Vunerable(tem: number): number {
  let tem2: number;

  tem2 = tem & C.LOMASK;
  if ((tem2 < C.RESBASE) ||
      (tem2 > C.LASTZONE) ||
      (tem & C.ZONEBIT))
    return (C.FALSE);
  return (C.TRUE);
}

const MF_Dx: readonly number[] = [0, 1, 0, -1];
const MF_Dy: readonly number[] = [-1, 0, 1, 0];

/* comefrom: DoDisasters ScenarioDisaster */
export function MakeFlood(): void {
  let xx: number, yy: number, c: number;
  let z: number, t: number, x: number, y: number;

  for (z = 0; z < 300; z++) {
    x = s16(Rand(C.WORLD_X - 1));
    y = s16(Rand(C.WORLD_Y - 1));
    c = G.Map[x * C.WORLD_Y + y] & C.LOMASK; /* XXX: & LOMASK */
    /* TILE_IS_RIVER_EDGE(c) */
    if ((c > 4) && (c < 21)) /* if riveredge  */
      for (t = 0; t < 4; t++) {
        xx = s16(x + MF_Dx[t]);
        yy = s16(y + MF_Dy[t]);
        if (TestBounds(xx, yy)) {
          c = G.Map[xx * C.WORLD_Y + yy];
          /* TILE_IS_FLOODABLE(c) */
          if ((c === 0) || ((c & C.BULLBIT) && (c & C.BURNBIT))) {
            G.Map[xx * C.WORLD_Y + yy] = C.FLOOD;
            G.FloodCnt = 30;
            SendMesAt(-42, xx, yy);
            G.FloodX = xx; G.FloodY = yy;
            return;
          }
        }
      }
  }
}

const DF_Dx: readonly number[] = [0, 1, 0, -1];
const DF_Dy: readonly number[] = [-1, 0, 1, 0];

/* comefrom: MapScan */
export function DoFlood(): void {
  let z: number, c: number, xx: number, yy: number, t: number;

  if (G.FloodCnt)
    for (z = 0; z < 4; z++) {
      if (!(Rand16() & 7)) {
        xx = s16(G.SMapX + DF_Dx[z]);
        yy = s16(G.SMapY + DF_Dy[z]);
        if (TestBounds(xx, yy)) {
          c = G.Map[xx * C.WORLD_Y + yy];
          t = c & C.LOMASK;
          /* TILE_IS_FLOODABLE2(c) */
          if ((c & C.BURNBIT) ||
              (c === 0) ||
              ((t >= C.WOODS5 /* XXX */) && (t < C.FLOOD))) {
            if (c & C.ZONEBIT)
              FireZone(xx, yy, c);
            G.Map[xx * C.WORLD_Y + yy] = C.FLOOD + Rand(2);
          }
        }
      }
    }
  else
    if (!(Rand16() & 15))
      G.Map[G.SMapX * C.WORLD_Y + G.SMapY] = 0;
}
