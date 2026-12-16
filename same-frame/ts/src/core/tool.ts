// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of w_tool.c (Micropolis, GPLv3). Transliterated; see notes/tool-con-gen-fileio.md
// `view` may be null or {} (the oracle passes NULL). UI-only paths never read view fields that decide
// sim state; where C dereferences view unconditionally, the port guards it (noted per function).
import * as C from './consts';
import { G } from './state';
import { s16, f32, ftoi, ABS } from './cint';
import { Rand } from './sim';
import { Spend } from './wstubs';
import { ConnecTile } from './con';
import { ClearMes, SendMes } from './msg';
import { DoUpdateHeads, UpdateFunds, MakeSound, MakeSoundOn, Eval, GetIndString, InvalidateEditors } from './stubs';

/** The subset of SimView fields that w_tool.c touches. Every field is optional. */
export interface SimView {
  tool_state?: number;
  super_user?: number;
  last_x?: number;
  last_y?: number;
  tool_x?: number;
  tool_y?: number;
  skip?: number;
  invalid?: number;
  track_info?: unknown;
  [k: string]: unknown;
}
type View = SimView | null | undefined;

/** Ink (w_ink.c) shape, for InkInBox. */
export interface Ink {
  next?: Ink | null; x: number; y: number; color?: number; length: number;
  left: number; top: number; right: number; bottom: number;
  last_x?: number; last_y?: number;
  points: { x: number; y: number }[];
}

const M = (x: number, y: number): number => x * C.WORLD_Y + y;

export const CostOf = [
  100, 100, 100, 500,
  0, 500, 5, 1,
  20, 10, 0, 0,
  5000, 10, 3000, 3000,
  5000, 10000, 100, 0,
];

export const toolSize = [
  3, 3, 3, 3,
  1, 3, 1, 1,
  1, 1, 0, 0,
  4, 1, 4, 4,
  4, 6, 1, 0,
];

export const toolOffset = [
  1, 1, 1, 1,
  0, 1, 0, 0,
  0, 0, 0, 0,
  1, 0, 1, 1,
  1, 1, 0, 0,
];

export const toolColors = [
  C.COLOR_LIGHTGREEN | (C.COLOR_LIGHTGREEN << 8), /* residentialState */
  C.COLOR_LIGHTBLUE | (C.COLOR_LIGHTBLUE << 8), /* commercialState */
  C.COLOR_YELLOW | (C.COLOR_YELLOW << 8), /* industrialState */
  C.COLOR_LIGHTGREEN | (C.COLOR_RED << 8), /* fireState */
  C.COLOR_ORANGE | (C.COLOR_ORANGE << 8), /* queryState */
  C.COLOR_LIGHTGREEN | (C.COLOR_LIGHTBLUE << 8), /* policeState */
  C.COLOR_DARKGRAY | (C.COLOR_YELLOW << 8), /* wireState */
  C.COLOR_LIGHTBROWN | (C.COLOR_LIGHTBROWN << 8), /* dozeState */
  C.COLOR_DARKGRAY | (C.COLOR_OLIVE << 8), /* rrState */
  C.COLOR_DARKGRAY | (C.COLOR_WHITE << 8), /* roadState */
  C.COLOR_LIGHTGRAY | (C.COLOR_LIGHTGRAY << 8), /* chalkState */
  C.COLOR_DARKGRAY | (C.COLOR_DARKGRAY << 8), /* eraserState */
  C.COLOR_LIGHTGRAY | (C.COLOR_LIGHTGREEN << 8), /* stadiumState */
  C.COLOR_LIGHTBROWN | (C.COLOR_LIGHTGREEN << 8), /* parkState */
  C.COLOR_LIGHTGRAY | (C.COLOR_LIGHTBLUE << 8), /* seaportState */
  C.COLOR_LIGHTGRAY | (C.COLOR_YELLOW << 8), /* powerState */
  C.COLOR_LIGHTGRAY | (C.COLOR_YELLOW << 8), /* nuclearState */
  C.COLOR_LIGHTGRAY | (C.COLOR_LIGHTBROWN << 8), /* airportState */
  C.COLOR_LIGHTGRAY | (C.COLOR_RED << 8), /* networkState */
];

const TestBounds = (x: number, y: number): boolean =>
  (((x) >= 0) && ((x) < C.WORLD_X) && ((y) >= 0) && ((y) < C.WORLD_Y));

/*************************************************************************/
/* UTILITIES */

export function setWandState(view: View, state: number): number {
  if (view) view.tool_state = state; // C dereferences view unconditionally
  DoUpdateHeads();
  DoSetWandState(view, state);
  return 0;
}

export function putDownPark(view: View, mapH: number, mapV: number): number {
  let value: number, tile: number;

  if (G.TotalFunds - CostOf[C.parkState] >= 0) {
    value = s16(Rand(4));

    if (value === 4)
      tile = C.FOUNTAIN | C.BURNBIT | C.BULLBIT | C.ANIMBIT;
    else
      tile = (value + C.WOODS2) | C.BURNBIT | C.BULLBIT;

    if (G.Map[M(mapH, mapV)] === 0) {
      Spend(CostOf[C.parkState]);
      UpdateFunds();
      G.Map[M(mapH, mapV)] = tile;
      return 1;
    }
    return -1;
  }
  return -2;
}

export function putDownNetwork(view: View, mapH: number, mapV: number): number {
  let tile = G.Map[M(mapH, mapV)] & C.LOMASK;
  // C reads view->tool_state (crashes with view == NULL); headless falls back to networkState.
  const ts = (view && typeof view.tool_state === 'number') ? view.tool_state : C.networkState;

  if ((G.TotalFunds > 0) && tally(tile)) {
    G.Map[M(mapH, mapV)] = tile = 0;
    Spend(1);
  }

  if (tile === 0) {
    if ((G.TotalFunds - CostOf[ts]) >= 0) {
      G.Map[M(mapH, mapV)] = C.TELEBASE | C.CONDBIT | C.BURNBIT | C.BULLBIT | C.ANIMBIT;
      Spend(CostOf[ts]);
      return 1;
    } else {
      return -2;
    }
  } else {
    return -1;
  }
}

/** checkBigZone(id, &deltaH, &deltaV): out-params go into `d`. */
export function checkBigZone(id: number, d: { h: number; v: number }): number {
  switch (id) {
    case C.POWERPLANT: /* check coal plant */
    case C.PORT: /* check sea port */
    case C.NUCLEAR: /* check nuc plant */
    case C.STADIUM: /* check stadium */
      d.h = 0; d.v = 0; return (4);

    case C.POWERPLANT + 1: /* check coal plant */
    case C.COALSMOKE3: /* check coal plant, smoke */
    case C.COALSMOKE3 + 1: /* check coal plant, smoke */
    case C.COALSMOKE3 + 2: /* check coal plant, smoke */
    case C.PORT + 1: /* check sea port */
    case C.NUCLEAR + 1: /* check nuc plant */
    case C.STADIUM + 1: /* check stadium */
      d.h = -1; d.v = 0; return (4);

    case C.POWERPLANT + 4: /* check coal plant */
    case C.PORT + 4: /* check sea port */
    case C.NUCLEAR + 4: /* check nuc plant */
    case C.STADIUM + 4: /* check stadium */
      d.h = 0; d.v = -1; return (4);

    case C.POWERPLANT + 5: /* check coal plant */
    case C.PORT + 5: /* check sea port */
    case C.NUCLEAR + 5: /* check nuc plant */
    case C.STADIUM + 5: /* check stadium */
      d.h = -1; d.v = -1; return (4);

    /* check airport */
    /*** first row ***/
    case C.AIRPORT:
      d.h = 0; d.v = 0; return (6);
    case C.AIRPORT + 1:
      d.h = -1; d.v = 0; return (6);
    case C.AIRPORT + 2:
      d.h = -2; d.v = 0; return (6);
    case C.AIRPORT + 3:
      d.h = -3; d.v = 0; return (6);

    /*** second row ***/
    case C.AIRPORT + 6:
      d.h = 0; d.v = -1; return (6);
    case C.AIRPORT + 7:
      d.h = -1; d.v = -1; return (6);
    case C.AIRPORT + 8:
      d.h = -2; d.v = -1; return (6);
    case C.AIRPORT + 9:
      d.h = -3; d.v = -1; return (6);

    /*** third row ***/
    case C.AIRPORT + 12:
      d.h = 0; d.v = -2; return (6);
    case C.AIRPORT + 13:
      d.h = -1; d.v = -2; return (6);
    case C.AIRPORT + 14:
      d.h = -2; d.v = -2; return (6);
    case C.AIRPORT + 15:
      d.h = -3; d.v = -2; return (6);

    /*** fourth row ***/
    case C.AIRPORT + 18:
      d.h = 0; d.v = -3; return (6);
    case C.AIRPORT + 19:
      d.h = -1; d.v = -3; return (6);
    case C.AIRPORT + 20:
      d.h = -2; d.v = -3; return (6);
    case C.AIRPORT + 21:
      d.h = -3; d.v = -3; return (6);

    default:
      d.h = 0; d.v = 0; return (0);
  }
}

export function tally(tileValue: number): number {
  /* can we autobulldoze this tile? */
  if (((tileValue >= C.FIRSTRIVEDGE) &&
       (tileValue <= C.LASTRUBBLE)) ||
      ((tileValue >= (C.POWERBASE + 2)) &&
       (tileValue <= (C.POWERBASE + 12))) ||
      ((tileValue >= C.TINYEXP) &&
       (tileValue <= (C.LASTTINYEXP + 2)))) { /* ??? */
    return (1);
  } else {
    return (0);
  }
}

export function checkSize(temp: number): number {
  /* check for the normal com, resl, ind 3x3 zones & the fireDept & PoliceDept */
  if (((temp >= (C.RESBASE - 1)) && (temp <= (C.PORTBASE - 1))) ||
      ((temp >= (C.LASTPOWERPLANT + 1)) && (temp <= (C.POLICESTATION + 4)))) {
    return (3);
  } else if (((temp >= C.PORTBASE) && (temp <= C.LASTPORT)) ||
             ((temp >= C.COALBASE) && (temp <= C.LASTPOWERPLANT)) ||
             ((temp >= C.STADIUMBASE) && (temp <= C.LASTZONE))) {
    return (4);
  }
  return (0);
}

/* 3x3 */

export function check3x3border(xMap: number, yMap: number): void {
  let xPos: number, yPos: number;
  let cnt: number;

  xPos = xMap; yPos = s16(yMap - 1);
  for (cnt = 0; cnt < 3; cnt++) {
    /*** this will do the upper bordering row ***/
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    xPos = s16(xPos + 1);
  }

  xPos = s16(xMap - 1); yPos = yMap;
  for (cnt = 0; cnt < 3; cnt++) {
    /*** this will do the left bordering row ***/
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    yPos = s16(yPos + 1);
  }

  xPos = xMap; yPos = s16(yMap + 3);
  for (cnt = 0; cnt < 3; cnt++) {
    /*** this will do the bottom bordering row ***/
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    xPos = s16(xPos + 1);
  }

  xPos = s16(xMap + 3); yPos = yMap;
  for (cnt = 0; cnt < 3; cnt++) {
    /*** this will do the right bordering row ***/
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    yPos = s16(yPos + 1);
  }
}

export function check3x3(view: View, mapH: number, mapV: number, base: number, tool: number): number {
  let rowNum: number, columnNum: number;
  let holdMapH: number, holdMapV: number;
  let xPos: number, yPos: number;
  let cost = 0;
  let tileValue: number;
  let flag: number;

  mapH = s16(mapH - 1); mapV = s16(mapV - 1);
  if ((mapH < 0) || (mapH > (C.WORLD_X - 3)) ||
      (mapV < 0) || (mapV > (C.WORLD_Y - 3))) {
    return -1;
  }

  xPos = holdMapH = mapH;
  yPos = holdMapV = mapV;

  flag = 1;

  for (rowNum = 0; rowNum <= 2; rowNum++) {
    mapH = holdMapH;

    for (columnNum = 0; columnNum <= 2; columnNum++) {
      tileValue = G.Map[M(mapH++, mapV)] & C.LOMASK;

      if (G.autoBulldoze) {
        /* if autoDoze is enabled, add up the cost of bulldozed tiles */
        if (tileValue !== 0) {
          if (tally(tileValue)) {
            cost = s16(cost + 1);
          } else {
            flag = 0;
          }
        }
      } else {
        /* check and see if the tile is clear or not  */
        if (tileValue !== 0) {
          flag = 0;
        }
      }
    }
    mapV++;
  }

  if (flag === 0) {
    return -1;
  }

  cost = s16(cost + CostOf[tool]);

  if ((G.TotalFunds - cost) < 0) {
    return -2;
  }

  if ((G.Players > 1) &&
      (G.OverRide === 0) &&
      (cost >= G.Expensive) &&
      (view != null) &&
      (((view.super_user as number) | 0) === 0)) {
    return -3;
  }

  /* take care of the money situtation here */
  Spend(cost);
  UpdateFunds();

  mapV = holdMapV;

  for (rowNum = 0; rowNum <= 2; rowNum++) {
    mapH = holdMapH;

    for (columnNum = 0; columnNum <= 2; columnNum++) {
      if (columnNum === 1 && rowNum === 1) {
        G.Map[M(mapH++, mapV)] = base + C.BNCNBIT + C.ZONEBIT;
      } else {
        G.Map[M(mapH++, mapV)] = base + C.BNCNBIT;
      }
      base = s16(base + 1);
    }
    mapV++;
  }
  check3x3border(xPos, yPos);
  return 1;
}

/* 4x4 */

export function check4x4border(xMap: number, yMap: number): void {
  let xPos: number, yPos: number;
  let cnt: number;

  xPos = xMap; yPos = s16(yMap - 1);
  for (cnt = 0; cnt < 4; cnt++) {
    /* this will do the upper bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    xPos = s16(xPos + 1);
  }

  xPos = s16(xMap - 1); yPos = yMap;
  for (cnt = 0; cnt < 4; cnt++) {
    /* this will do the left bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    yPos = s16(yPos + 1);
  }

  xPos = xMap; yPos = s16(yMap + 4);
  for (cnt = 0; cnt < 4; cnt++) {
    /* this will do the bottom bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    xPos = s16(xPos + 1);
  }

  xPos = s16(xMap + 4); yPos = yMap;
  for (cnt = 0; cnt < 4; cnt++) {
    /* this will do the right bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    yPos = s16(yPos + 1);
  }
}

export function check4x4(view: View, mapH: number, mapV: number,
                         base: number, aniFlag: number, tool: number): number {
  let rowNum: number, columnNum: number;
  let h: number, v: number;
  let holdMapH: number;
  let xMap: number, yMap: number;
  let tileValue: number;
  let flag: number;
  let cost = 0;

  mapH = s16(mapH - 1); mapV = s16(mapV - 1);
  if ((mapH < 0) || (mapH > (C.WORLD_X - 4)) ||
      (mapV < 0) || (mapV > (C.WORLD_Y - 4))) {
    return -1;
  }

  h = xMap = holdMapH = mapH;
  v = yMap = mapV;

  flag = 1;

  for (rowNum = 0; rowNum <= 3; rowNum++) {
    mapH = holdMapH;

    for (columnNum = 0; columnNum <= 3; columnNum++) {
      tileValue = G.Map[M(mapH++, mapV)] & C.LOMASK;

      if (G.autoBulldoze) {
        /* if autoDoze is enabled, add up the cost of bulldozed tiles */
        if (tileValue !== 0) {
          if (tally(tileValue)) {
            cost = s16(cost + 1);
          } else {
            flag = 0;
          }
        }
      } else {
        /* check and see if the tile is clear or not  */
        if (tileValue !== 0) {
          flag = 0;
        }
      }
    }
    mapV++;
  }

  if (flag === 0) {
    return -1;
  }

  cost = s16(cost + CostOf[tool]);

  if ((G.TotalFunds - cost) < 0) {
    return -2;
  }

  if ((G.Players > 1) &&
      (G.OverRide === 0) &&
      (cost >= G.Expensive) &&
      (view != null) &&
      (((view.super_user as number) | 0) === 0)) {
    return -3;
  }

  /* take care of the money situtation here */
  Spend(cost);
  UpdateFunds();

  mapV = v; holdMapH = h;

  for (rowNum = 0; rowNum <= 3; rowNum++) {
    mapH = holdMapH;

    for (columnNum = 0; columnNum <= 3; columnNum++) {
      if (columnNum === 1 && rowNum === 1)
        G.Map[M(mapH++, mapV)] = base + C.BNCNBIT + C.ZONEBIT;
      else if (columnNum === 1 && rowNum === 2 && aniFlag)
        G.Map[M(mapH++, mapV)] = base + C.BNCNBIT + C.ANIMBIT;
      else
        G.Map[M(mapH++, mapV)] = base + C.BNCNBIT;
      base = s16(base + 1);
    }
    mapV++;
  }
  check4x4border(xMap, yMap);
  return 1;
}

/* 6x6 */

export function check6x6border(xMap: number, yMap: number): void {
  let xPos: number, yPos: number;
  let cnt: number;

  xPos = xMap; yPos = s16(yMap - 1);
  for (cnt = 0; cnt < 6; cnt++) {
    /* this will do the upper bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    xPos = s16(xPos + 1);
  }

  xPos = s16(xMap - 1); yPos = yMap;
  for (cnt = 0; cnt < 6; cnt++) {
    /* this will do the left bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    yPos = s16(yPos + 1);
  }

  xPos = xMap; yPos = s16(yMap + 6);
  for (cnt = 0; cnt < 6; cnt++) {
    /* this will do the bottom bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    xPos = s16(xPos + 1);
  }

  xPos = s16(xMap + 6); yPos = yMap;
  for (cnt = 0; cnt < 6; cnt++) {
    /* this will do the right bordering row */
    ConnecTile(xPos, yPos, M(xPos, yPos), 0);
    yPos = s16(yPos + 1);
  }
}

export function check6x6(view: View, mapH: number, mapV: number, base: number, tool: number): number {
  let rowNum: number, columnNum: number;
  let h: number, v: number;
  let holdMapH: number;
  let xMap: number, yMap: number;
  let flag: number;
  let tileValue: number;
  let cost = 0;

  mapH = s16(mapH - 1); mapV = s16(mapV - 1);
  if ((mapH < 0) || (mapH > (C.WORLD_X - 6)) ||
      (mapV < 0) || (mapV > (C.WORLD_Y - 6)))
    return -1;

  h = xMap = holdMapH = mapH;
  v = yMap = mapV;

  flag = 1;

  for (rowNum = 0; rowNum <= 5; rowNum++) {
    mapH = holdMapH;

    for (columnNum = 0; columnNum <= 5; columnNum++) {
      tileValue = G.Map[M(mapH++, mapV)] & C.LOMASK;

      if (G.autoBulldoze) {
        /* if autoDoze is enabled, add up the cost of bulldozed tiles */
        if (tileValue !== 0) {
          if (tally(tileValue)) {
            cost = s16(cost + 1);
          } else {
            flag = 0;
          }
        }
      } else {
        /* check and see if the tile is clear or not  */
        if (tileValue !== 0) {
          flag = 0;
        }
      }
    }
    mapV++;
  }

  if (flag === 0) {
    return -1;
  }

  cost = s16(cost + CostOf[tool]);

  if ((G.TotalFunds - cost) < 0) {
    return -2;
  }

  if ((G.Players > 1) &&
      (G.OverRide === 0) &&
      (cost >= G.Expensive) &&
      (view != null) &&
      (((view.super_user as number) | 0) === 0)) {
    return -3;
  }

  /* take care of the money situtation here */
  Spend(cost);
  UpdateFunds();

  mapV = v; holdMapH = h;

  for (rowNum = 0; rowNum <= 5; rowNum++) {
    mapH = holdMapH;

    for (columnNum = 0; columnNum <= 5; columnNum++) {
      if (columnNum === 1 && rowNum === 1) {
        G.Map[M(mapH++, mapV)] = base + C.BNCNBIT + C.ZONEBIT;
      } else {
        G.Map[M(mapH++, mapV)] = base + C.BNCNBIT;
      }
      base = s16(base + 1);
    }
    mapV++;
  }
  check6x6border(xMap, yMap);
  return 1;
}

/* QUERY */

/* search table for zone status string match */
const idArray = [
  C.DIRT, C.RIVER, C.TREEBASE, C.RUBBLE,
  C.FLOOD, C.RADTILE, C.FIRE, C.ROADBASE,
  C.POWERBASE, C.RAILBASE, C.RESBASE, C.COMBASE,
  C.INDBASE, C.PORTBASE, C.AIRPORTBASE, C.COALBASE,
  C.FIRESTBASE, C.POLICESTBASE, C.STADIUMBASE, C.NUCLEARBASE,
  827, 832, C.FOUNTAIN, C.INDBASE2,
  C.FOOTBALLGAME1, C.VBRDG0, 952, 956,
];

export function getDensityStr(catNo: number, mapH: number, mapV: number): number {
  let z: number;

  switch (catNo) {
    case 0:
      z = G.PopDensity[(mapH >> 1) * C.HWLDY + (mapV >> 1)];
      z = z >> 6;
      z = z & 3;
      return (z);
    case 1:
      z = G.LandValueMem[(mapH >> 1) * C.HWLDY + (mapV >> 1)];
      if (z < 30) return (4);
      if (z < 80) return (5);
      if (z < 150) return (6);
      return (7);
    case 2:
      z = G.CrimeMem[(mapH >> 1) * C.HWLDY + (mapV >> 1)];
      z = z >> 6;
      z = z & 3;
      return (z + 8);
    case 3:
      z = G.PollutionMem[(mapH >> 1) * C.HWLDY + (mapV >> 1)];
      if ((z < 64) && (z > 0)) return (13);
      z = z >> 6;
      z = z & 3;
      return (z + 12);
    case 4:
      z = G.RateOGMem[(mapH >> 3) * C.SmY + (mapV >> 3)];
      if (z < 0) return (16);
      if (z === 0) return (17);
      if (z > 100) return (19);
      return (18);
  }
  return 0; /* C falls off the end (undefined); never reached with catNo 0..4 */
}

export function doZoneStatus(mapH: number, mapV: number): number {
  let localStr: string;
  const statusStr: string[] = ['', '', '', '', ''];
  let id: number;
  let x: number;
  let tileNum: number;
  let found: number;

  tileNum = G.Map[M(mapH, mapV)] & C.LOMASK;

  if (tileNum >= C.COALSMOKE1 && tileNum < C.FOOTBALLGAME1)
    tileNum = C.COALBASE;

  found = 1;
  for (x = 1; x < 29 && found; x++) {
    // C reads idArray[28], one past the end; either outcome gives x == 28 below.
    if (x < idArray.length && tileNum < idArray[x]) {
      found = 0;
    }
  }
  x--;

  if (x < 1 || x > 28)
    x = 28;

  localStr = GetIndString(219, x);

  for (x = 0; x < 5; x++) {
    id = s16(getDensityStr(x, mapH, mapV));
    id++;
    if (id <= 0) id = 1;
    if (id > 20) id = 20;
    statusStr[x] = GetIndString(202, id);
  }

  DoShowZoneStatus(localStr, statusStr[0], statusStr[1],
                   statusStr[2], statusStr[3], statusStr[4], mapH, mapV);
  return 0;
}

export function DoShowZoneStatus(str: string, s0: string, s1: string, s2: string, s3: string, s4: string,
                                 x: number, y: number): number {
  Eval(`UIShowZoneStatus {${str}} {${s0}} {${s1}} {${s2}} {${s3}} {${s4}} ${x} ${y}`);
  return 0;
}

/* comefrom: processWand */
export function put3x3Rubble(x: number, y: number): number {
  let xx: number, yy: number, zz: number;

  for (xx = x - 1; xx < x + 2; xx++) {
    for (yy = y - 1; yy < y + 2; yy++) {
      if (TestBounds(xx, yy)) {
        zz = G.Map[M(xx, yy)] & C.LOMASK;
        if ((zz !== C.RADTILE) && (zz !== 0)) {
          G.Map[M(xx, yy)] =
            (G.DoAnimation
              ? (C.TINYEXP + Rand(2))
              : C.SOMETINYEXP)
            | C.ANIMBIT | C.BULLBIT;
        }
      }
    }
  }
  return 0;
}

/* comefrom: processWand */
export function put4x4Rubble(x: number, y: number): number {
  let xx: number, yy: number, zz: number;

  for (xx = x - 1; xx < x + 3; xx++) {
    for (yy = y - 1; yy < y + 3; yy++) {
      if (TestBounds(xx, yy)) {
        zz = G.Map[M(xx, yy)] & C.LOMASK;
        if ((zz !== C.RADTILE) && (zz !== 0)) {
          G.Map[M(xx, yy)] =
            (G.DoAnimation
              ? (C.TINYEXP + Rand(2))
              : C.SOMETINYEXP)
            | C.ANIMBIT | C.BULLBIT;
        }
      }
    }
  }
  return 0;
}

/* comefrom: processWand */
export function put6x6Rubble(x: number, y: number): number {
  let xx: number, yy: number, zz: number;

  for (xx = x - 1; xx < x + 5; xx++) {
    for (yy = y - 1; yy < y + 5; yy++) {
      if (TestBounds(xx, yy)) {
        zz = G.Map[M(xx, yy)] & C.LOMASK;
        if ((zz !== C.RADTILE) && (zz !== 0)) {
          G.Map[M(xx, yy)] =
            (G.DoAnimation
              ? (C.TINYEXP + Rand(2))
              : C.SOMETINYEXP)
            | C.ANIMBIT | C.BULLBIT;
        }
      }
    }
  }
  return 0;
}

/** UI only. Never crashes on null or {}. */
export function DidTool(view: View, name: string, x: number, y: number): number {
  if (view != null) {
    Eval(`UIDidTool${name} ${String(view.tkwin ?? 'view')} ${x} ${y}`);
  }
  return 0;
}

/** UI only. C dereferences view->tkwin; here a null view is tolerated. */
export function DoSetWandState(view: View, state: number): number {
  Eval(`UISetToolState ${String(view?.tkwin ?? 'view')} ${state}`);
  return 0;
}

/************************************************************************/
/* TOOLS */

export function query_tool(view: View, x: number, y: number): number {
  if ((x < 0) || (x > (C.WORLD_X - 1)) ||
      (y < 0) || (y > (C.WORLD_Y - 1))) {
    return -1;
  }

  doZoneStatus(x, y);
  DidTool(view, "Qry", x, y);
  return 1;
}

export function bulldozer_tool(view: View, x: number, y: number): number {
  let currTile: number, temp: number; /* unsigned short */
  let zoneSize: number;
  const delta = { h: 0, v: 0 }; /* deltaH, deltaV */
  let result = 1;

  if ((x < 0) || (x > (C.WORLD_X - 1)) ||
      (y < 0) || (y > (C.WORLD_Y - 1))) {
    return -1;
  }

  currTile = G.Map[M(x, y)] & 0xffff;
  temp = currTile & C.LOMASK;

  if (currTile & C.ZONEBIT) { /* zone center bit is set */
    if (G.TotalFunds > 0) {
      Spend(1);
      switch (checkSize(temp)) {
        case 3:
          MakeSound("city", "Explosion-High");
          put3x3Rubble(x, y);
          break;

        case 4:
          put4x4Rubble(x, y);
          MakeSound("city", "Explosion-Low");
          break;

        case 6:
          MakeSound("city", "Explosion-High");
          MakeSound("city", "Explosion-Low");
          put6x6Rubble(x, y);
          break;

        default:
          break;
      }
    }
  } else if ((zoneSize = checkBigZone(temp, delta))) {
    if (G.TotalFunds > 0) {
      Spend(1);
      switch (zoneSize) {
        case 3:
          MakeSound("city", "Explosion-High");
          break;

        case 4:
          MakeSound("city", "Explosion-Low");
          put4x4Rubble(s16(x + delta.h), s16(y + delta.v));
          break;

        case 6:
          MakeSound("city", "Explosion-High");
          MakeSound("city", "Explosion-Low");
          put6x6Rubble(s16(x + delta.h), s16(y + delta.v));
          break;
      }
    }
  } else {
    if (temp === C.RIVER || temp === C.REDGE || temp === C.CHANNEL) {
      if (G.TotalFunds >= 6) {
        result = ConnecTile(x, y, M(x, y), 1);
        if (temp !== (G.Map[M(x, y)] & C.LOMASK)) {
          Spend(5);
        }
      } else {
        result = 0;
      }
    } else {
      result = ConnecTile(x, y, M(x, y), 1);
    }
  }
  UpdateFunds();
  if (result === 1) {
    DidTool(view, "Dozr", x, y);
  }
  return result;
}

const outOfMap = (x: number, y: number): boolean =>
  (x < 0) || (x > (C.WORLD_X - 1)) || (y < 0) || (y > (C.WORLD_Y - 1));

export function road_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = ConnecTile(x, y, M(x, y), 2);
  UpdateFunds();
  if (result === 1) {
    DidTool(view, "Road", x, y);
  }
  return result;
}

export function rail_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = ConnecTile(x, y, M(x, y), 3);
  UpdateFunds();
  if (result === 1) {
    DidTool(view, "Rail", x, y);
  }
  return result;
}

export function wire_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = ConnecTile(x, y, M(x, y), 4);
  UpdateFunds();
  if (result === 1) {
    DidTool(view, "Wire", x, y);
  }
  return result;
}

export function park_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y))
    return -1;

  result = putDownPark(view, x, y);
  if (result === 1) {
    DidTool(view, "Park", x, y);
  }
  return result;
}

export function residential_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check3x3(view, x, y, C.RESBASE, C.residentialState);
  if (result === 1) {
    DidTool(view, "Res", x, y);
  }
  return result;
}

export function commercial_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check3x3(view, x, y, C.COMBASE, C.commercialState);
  if (result === 1) {
    DidTool(view, "Com", x, y);
  }
  return result;
}

export function industrial_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check3x3(view, x, y, C.INDBASE, C.industrialState);
  if (result === 1) {
    DidTool(view, "Ind", x, y);
  }
  return result;
}

export function police_dept_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check3x3(view, x, y, C.POLICESTBASE, C.policeState);
  if (result === 1) {
    DidTool(view, "Pol", x, y);
  }
  return result;
}

export function fire_dept_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check3x3(view, x, y, C.FIRESTBASE, C.fireState);
  if (result === 1) {
    DidTool(view, "Fire", x, y);
  }
  return result;
}

export function stadium_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check4x4(view, x, y, C.STADIUMBASE, 0, C.stadiumState);
  if (result === 1) {
    DidTool(view, "Stad", x, y);
  }
  return result;
}

export function coal_power_plant_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check4x4(view, x, y, C.COALBASE, 1, C.powerState);
  if (result === 1) {
    DidTool(view, "Coal", x, y);
  }
  return result;
}

export function nuclear_power_plant_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check4x4(view, x, y, C.NUCLEARBASE, 1, C.nuclearState);
  if (result === 1) {
    DidTool(view, "Nuc", x, y);
  }
  return result;
}

export function seaport_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check4x4(view, x, y, C.PORTBASE, 0, C.seaportState);
  if (result === 1) {
    DidTool(view, "Seap", x, y);
  }
  return result;
}

export function airport_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check6x6(view, x, y, C.AIRPORTBASE, C.airportState);
  if (result === 1) {
    DidTool(view, "Airp", x, y);
  }
  return result;
}

export function network_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = putDownNetwork(view, x, y);
  if (result === 1) {
    DidTool(view, "Net", x, y);
  }
  return result;
}

/** Compiled out in C (#if 0); exported for completeness, not reachable from do_tool. */
export function special_tool(view: View, x: number, y: number): number {
  let result: number;

  if (outOfMap(x, y)) {
    return -1;
  }

  result = check3x3(view, x, y, G.specialBase, C.specialState);
  if (result === 1) {
    DidTool(view, "Special", x, y);
  }
  return result;
}

/* Chalk / eraser / ink: overlay drawing only (sim->overlay), no sim state. No-ops headless. */
export function ChalkTool(view: View, x: number, y: number, color: number, first: number): number {
  if (first) {
    ChalkStart(view, x, y, color);
  } else {
    ChalkTo(view, x, y);
  }
  DidTool(view, "Chlk", x, y);
  return 1;
}

export function ChalkStart(view: View, x: number, y: number, _color: number): number {
  // Ink list (sim->overlay) is not modelled. Keep the view bookkeeping when a view exists.
  if (view) { view.last_x = x; view.last_y = y; }
  return 0;
}

export function ChalkTo(view: View, x: number, y: number): number {
  if (view) { view.last_x = x; view.last_y = y; }
  return 0;
}

export function EraserTool(view: View, x: number, y: number, first: number): number {
  if (first) {
    EraserStart(view, x, y);
  } else {
    EraserTo(view, x, y);
  }
  DidTool(view, "Eraser", x, y);
  return 1;
}

export function InkInBox(ink: Ink, left: number, top: number, right: number, bottom: number): number {
  if ((left <= ink.right) &&
      (right >= ink.left) &&
      (top <= ink.bottom) &&
      (bottom >= ink.top)) {
    let x: number, y: number, lx: number, ly: number, i: number;

    if (ink.length === 1) {
      return 1;
    }

    x = ink.x; y = ink.y;
    for (i = 1; i < ink.length; i++) {
      let ileft: number, iright: number, itop: number, ibottom: number;

      lx = x; ly = y;
      x += ink.points[i].x; y += ink.points[i].y;
      if (x < lx) { ileft = x; iright = lx; }
      else { ileft = lx; iright = x; }
      if (y < ly) { itop = y; ibottom = ly; }
      else { itop = ly; ibottom = y; }
      if ((left <= iright) &&
          (right >= ileft) &&
          (top <= ibottom) &&
          (bottom >= itop)) {
        return 1;
      }
    }
  }
  return 0;
}

export function EraserStart(view: View, x: number, y: number): number {
  EraserTo(view, x, y);
  return 0;
}

export function EraserTo(_view: View, _x: number, _y: number): number {
  // Walks sim->overlay and sim->editor; neither exists headless. No-op.
  return 0;
}

export function do_tool(view: View, state: number, x: number, y: number, first: number): number {
  let result = 0;
  x = s16(x); y = s16(y); /* short parameters */

  switch (state) {
    case C.residentialState:
      result = residential_tool(view, x >> 4, y >> 4);
      break;
    case C.commercialState:
      result = commercial_tool(view, x >> 4, y >> 4);
      break;
    case C.industrialState:
      result = industrial_tool(view, x >> 4, y >> 4);
      break;
    case C.fireState:
      result = fire_dept_tool(view, x >> 4, y >> 4);
      break;
    case C.queryState:
      result = query_tool(view, x >> 4, y >> 4);
      break;
    case C.policeState:
      result = police_dept_tool(view, x >> 4, y >> 4);
      break;
    case C.wireState:
      result = wire_tool(view, x >> 4, y >> 4);
      break;
    case C.dozeState:
      result = bulldozer_tool(view, x >> 4, y >> 4);
      break;
    case C.rrState:
      result = rail_tool(view, x >> 4, y >> 4);
      break;
    case C.roadState:
      result = road_tool(view, x >> 4, y >> 4);
      break;
    case C.chalkState:
      result = ChalkTool(view, s16(x - 5), s16(y + 11), C.COLOR_WHITE, first);
      break;
    case C.eraserState:
      result = EraserTool(view, x, y, first);
      break;
    case C.stadiumState:
      result = stadium_tool(view, x >> 4, y >> 4);
      break;
    case C.parkState:
      result = park_tool(view, x >> 4, y >> 4);
      break;
    case C.seaportState:
      result = seaport_tool(view, x >> 4, y >> 4);
      break;
    case C.powerState:
      result = coal_power_plant_tool(view, x >> 4, y >> 4);
      break;
    case C.nuclearState:
      result = nuclear_power_plant_tool(view, x >> 4, y >> 4);
      break;
    case C.airportState:
      result = airport_tool(view, x >> 4, y >> 4);
      break;
    case C.networkState:
      result = network_tool(view, x >> 4, y >> 4);
      break;

    default:
      result = 0;
      break;
  }

  return result;
}

export function current_tool(view: View, x: number, y: number, first: number): number {
  return do_tool(view, (view && typeof view.tool_state === 'number') ? view.tool_state : -1, x, y, first);
}

export function DoTool(view: View, tool: number, x: number, y: number): number {
  let result: number;

  result = do_tool(view, tool, s16(x << 4), s16(y << 4), 1);

  if (result === -1) {
    ClearMes();
    SendMes(34);
    MakeSoundOn(view, "edit", "UhUh");
  } else if (result === -2) {
    ClearMes();
    SendMes(33);
    MakeSoundOn(view, "edit", "Sorry");
  }

  G.sim_skip = 0;
  if (view) view.skip = 0;
  InvalidateEditors();
  return 0;
}

/** ViewToPixelCoords is the identity headless (as in oracle/stubs.c). */
export function ToolDown(view: View, x: number, y: number): number {
  let result: number;

  if (!view) return 0; // C requires a view
  view.last_x = x;
  view.last_y = y;

  result = current_tool(view, x, y, 1);

  if (result === -1) {
    ClearMes();
    SendMes(34);
    MakeSoundOn(view, "edit", "UhUh");
  } else if (result === -2) {
    ClearMes();
    SendMes(33);
    MakeSoundOn(view, "edit", "Sorry");
  } else if (result === -3) {
    DoPendTool(view, view.tool_state ?? 0, x >> 4, y >> 4);
  }

  G.sim_skip = 0;
  view.skip = 0;
  view.invalid = 1;
  return 0;
}

export function ToolUp(view: View, x: number, y: number): number {
  let result: number;

  result = ToolDrag(view, x, y);

  return (result);
}

export function ToolDrag(view: View, px: number, py: number): number {
  let x: number, y: number, dx: number, dy: number, adx: number, ady: number, lx: number, ly: number, dist: number;
  let i: number, step: number, tx: number, ty: number, dtx: number, dty: number, rx: number, ry: number; /* float */

  if (!view) return 0; // C requires a view
  x = px | 0; y = py | 0; /* ViewToPixelCoords */
  view.tool_x = x; view.tool_y = y;
  const ts = view.tool_state ?? 0;
  const vlx = (view.last_x ?? 0) | 0, vly = (view.last_y ?? 0) | 0;

  if ((ts === C.chalkState) ||
      (ts === C.eraserState)) {

    current_tool(view, x, y, 0);
    view.last_x = x; view.last_y = y;

  } else {

    dist = toolSize[ts];

    x >>= 4; y >>= 4;
    lx = vlx >> 4;
    ly = vly >> 4;

    /* reset: (label unused) */

    dx = x - lx;
    dy = y - ly;

    if (dx === 0 && dy === 0) {
      return 0; /* C: bare `return;` from an int function */
    }

    adx = ABS(dx); ady = ABS(dy);

    if (adx > ady) {
      step = f32(.3 / adx);
    } else {
      step = f32(.3 / ady);
    }

    rx = (dx < 0 ? 1 : 0);
    ry = (dy < 0 ? 1 : 0);

    if (dist === 1) {
      for (i = 0.0; i <= f32(1 + step); i = f32(i + step)) {
        tx = f32((vlx >> 4) + f32(i * dx));
        ty = f32((vly >> 4) + f32(i * dy));
        dtx = ABS(f32(tx - lx));
        dty = ABS(f32(ty - ly));
        if (dtx >= 1 || dty >= 1) {
          /* fill in corners */
          if ((dtx >= 1) && (dty >= 1)) {
            if (dtx > dty) {
              current_tool(view, ftoi(f32(tx + rx)) << 4, ly << 4, 0);
            } else {
              current_tool(view, lx << 4, ftoi(f32(ty + ry)) << 4, 0);
            }
          }
          lx = ftoi(f32(tx + rx));
          ly = ftoi(f32(ty + ry));
          current_tool(view, lx << 4, ly << 4, 0);
        }
      }
    } else {
      for (i = 0.0; i <= f32(1 + step); i = f32(i + step)) {
        tx = f32((vlx >> 4) + f32(i * dx));
        ty = f32((vly >> 4) + f32(i * dy));
        dtx = ABS(f32(tx - lx));
        dty = ABS(f32(ty - ly));
        lx = ftoi(f32(tx + rx));
        ly = ftoi(f32(ty + ry));
        current_tool(view, lx << 4, ly << 4, 0);
      }
    }

    view.last_x = (lx << 4) + 8;
    view.last_y = (ly << 4) + 8;
  }
  G.sim_skip = 0; /* update editors overlapping this one */
  view.skip = 0;
  view.invalid = 1;
  return 0;
}

export function DoPendTool(view: View, tool: number, x: number, y: number): number {
  Eval(`DoPendTool ${String(view?.tkwin ?? 'view')} ${tool} ${x} ${y}`);
  return 0;
}
