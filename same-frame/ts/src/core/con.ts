// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of w_con.c (Micropolis, GPLv3). Transliterated; see notes/tool-con-gen-fileio.md
// `short *TileAdrPtr` becomes `p`, a flat index into G.Map (Map[x][y] == G.Map[x*WORLD_Y + y]).
// TileAdrPtr[WORLD_Y] is the tile at x+1, TileAdrPtr[1] the tile at y+1.
import * as C from './consts';
import { G } from './state';
import { Spend } from './wstubs';

export const _RoadTable = new Int16Array([
  66, 67, 66, 68,
  67, 67, 69, 73,
  66, 71, 66, 72,
  70, 75, 74, 76,
]);

export const _RailTable = new Int16Array([
  226, 227, 226, 228,
  227, 227, 229, 233,
  226, 231, 226, 232,
  230, 235, 234, 236,
]);

export const _WireTable = new Int16Array([
  210, 211, 210, 212,
  211, 211, 213, 217,
  210, 215, 210, 216,
  214, 219, 218, 220,
]);

/** #define NeutralizeRoad(Tile): `Tile &= LOMASK` always happens, then roads 64..207 fold to 64..79. */
function NeutralizeRoad(Tile: number): number {
  if (((Tile &= C.LOMASK) >= 64) &&
      ((Tile & C.LOMASK) <= 207)) {
    Tile = (Tile & 0x000F) + 64;
  }
  return Tile;
}

/* comefrom: check3Border check4Border check5Border processWand */
export function ConnecTile(x: number, y: number, TileAdrPtr: number, Command: number): number {
  let Tile: number;
  let result = 1;

  /* make sure the array subscripts are in bounds */
  if (!(((x) >= 0) && ((x) < C.WORLD_X) && ((y) >= 0) && ((y) < C.WORLD_Y))) {
    return (0);
  }

  /* AutoDoze */
  if ((Command >= 2) && (Command <= 4)) {

    if ((G.autoBulldoze !== 0) &&
        (G.TotalFunds > 0) &&
        ((Tile = G.Map[TileAdrPtr]) & C.BULLBIT)) {
      Tile = NeutralizeRoad(Tile);
      /* Maybe this should check BULLBIT instead of checking tile values? */
      if (((Tile >= C.TINYEXP) && (Tile <= C.LASTTINYEXP)) ||
          ((Tile < 64) && (Tile !== 0))) {
        Spend(1);
        G.Map[TileAdrPtr] = 0;
      }
    }
  }

  switch (Command) {

    case 0: /* Fix zone */
      _FixZone(x, y, TileAdrPtr);
      break;

    case 1: /* Doze zone */
      result = _LayDoze(x, y, TileAdrPtr);
      _FixZone(x, y, TileAdrPtr);
      break;

    case 2: /* Lay Road */
      result = _LayRoad(x, y, TileAdrPtr);
      _FixZone(x, y, TileAdrPtr);
      break;

    case 3: /* Lay Rail */
      result = _LayRail(x, y, TileAdrPtr);
      _FixZone(x, y, TileAdrPtr);
      break;

    case 4: /* Lay Wire */
      result = _LayWire(x, y, TileAdrPtr);
      _FixZone(x, y, TileAdrPtr);
      break;

  }

  return result;
}

/* comefrom: ConnecTile */
export function _LayDoze(x: number, y: number, TileAdrPtr: number): number {
  let Tile: number;

  if (!(G.TotalFunds)) {
    return -2; /* no mas dinero. */
  }

  Tile = G.Map[TileAdrPtr];

  if (!(Tile & C.BULLBIT)) {
    return 0; /* Check dozeable bit. */
  }

  Tile = NeutralizeRoad(Tile);

  switch (Tile) {
    case C.HBRIDGE:
    case C.VBRIDGE:
    case C.BRWV:
    case C.BRWH:
    case C.HBRDG0:
    case C.HBRDG1:
    case C.HBRDG2:
    case C.HBRDG3:
    case C.VBRDG0:
    case C.VBRDG1:
    case C.VBRDG2:
    case C.VBRDG3:
    case C.HPOWER:
    case C.VPOWER:
    case C.HRAIL:
    case C.VRAIL: /* Dozing over water, replace with water. */
      G.Map[TileAdrPtr] = C.RIVER;
      break;

    default: /* Dozing on land, replace with land.  Simple, eh? */
      G.Map[TileAdrPtr] = C.DIRT;
      break;
  }

  Spend(1); /* Costs $1.00....*/
  return 1;
}

/* comefrom: ConnecTile */
export function _LayRoad(x: number, y: number, TileAdrPtr: number): number {
  let Tile: number;
  let cost = 10;

  if (G.TotalFunds < 10) {
    return -2;
  }

  Tile = G.Map[TileAdrPtr] & C.LOMASK;

  sw: switch (Tile) {

    case C.DIRT:
      G.Map[TileAdrPtr] = C.ROADS | C.BULLBIT | C.BURNBIT;
      break;

    case C.RIVER: /* Road on Water */
    case C.REDGE:
    case C.CHANNEL: /* Check how to build bridges, if possible. */
      if (G.TotalFunds < 50) {
        return -2;
      }

      cost = 50;

      if (x < (C.WORLD_X - 1)) {
        Tile = G.Map[TileAdrPtr + C.WORLD_Y];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === C.VRAILROAD) ||
            (Tile === C.HBRIDGE) ||
            ((Tile >= C.ROADS) &&
             (Tile <= C.HROADPOWER))) {
          G.Map[TileAdrPtr] = C.HBRIDGE | C.BULLBIT;
          break sw;
        }
      }

      if (x > 0) {
        Tile = G.Map[TileAdrPtr - C.WORLD_Y];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === C.VRAILROAD) ||
            (Tile === C.HBRIDGE) ||
            ((Tile >= C.ROADS) &&
             (Tile <= C.INTERSECTION))) {
          G.Map[TileAdrPtr] = C.HBRIDGE | C.BULLBIT;
          break sw;
        }
      }

      if (y < (C.WORLD_Y - 1)) {
        Tile = G.Map[TileAdrPtr + 1];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === C.HRAILROAD) ||
            (Tile === C.VROADPOWER) ||
            ((Tile >= C.VBRIDGE) &&
             (Tile <= C.INTERSECTION))) {
          G.Map[TileAdrPtr] = C.VBRIDGE | C.BULLBIT;
          break sw;
        }
      }

      if (y > 0) {
        Tile = G.Map[TileAdrPtr - 1];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === C.HRAILROAD) ||
            (Tile === C.VROADPOWER) ||
            ((Tile >= C.VBRIDGE) &&
             (Tile <= C.INTERSECTION))) {
          G.Map[TileAdrPtr] = C.VBRIDGE | C.BULLBIT;
          break sw;
        }
      }

      /* Can't do road... */
      return 0;

    case C.LHPOWER: /* Road on power */
      G.Map[TileAdrPtr] = C.VROADPOWER | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case C.LVPOWER: /* Road on power #2 */
      G.Map[TileAdrPtr] = C.HROADPOWER | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case C.LHRAIL: /* Road on rail */
      G.Map[TileAdrPtr] = C.HRAILROAD | C.BURNBIT | C.BULLBIT;
      break;

    case C.LVRAIL: /* Road on rail #2 */
      G.Map[TileAdrPtr] = C.VRAILROAD | C.BURNBIT | C.BULLBIT;
      break;

    default: /* Can't do road */
      return 0;

  }

  Spend(cost);

  return 1;
}

/* comefrom: ConnecTile */
export function _LayRail(x: number, y: number, TileAdrPtr: number): number {
  let Tile: number;
  let cost = 20;

  if (G.TotalFunds < 20) {
    return -2;
  }

  Tile = G.Map[TileAdrPtr] & C.LOMASK;
  Tile = NeutralizeRoad(Tile);

  sw: switch (Tile) {
    case 0: /* Rail on Dirt */
      G.Map[TileAdrPtr] = 226 | C.BULLBIT | C.BURNBIT;
      break;

    case 2: /* Rail on Water */
    case 3:
    case 4: /* Check how to build underwater tunnel, if possible. */
      if (G.TotalFunds < 100) {
        return -2;
      }
      cost = 100;

      if (x < (C.WORLD_X - 1)) {
        Tile = G.Map[TileAdrPtr + C.WORLD_Y];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === 221) || (Tile === 224) || ((Tile >= 226) && (Tile <= 237))) {
          G.Map[TileAdrPtr] = 224 | C.BULLBIT;
          break sw;
        }
      }

      if (x > 0) {
        Tile = G.Map[TileAdrPtr - C.WORLD_Y];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === 221) || (Tile === 224) || ((Tile > 225) && (Tile < 238))) {
          G.Map[TileAdrPtr] = 224 | C.BULLBIT;
          break sw;
        }
      }

      if (y < (C.WORLD_Y - 1)) {
        Tile = G.Map[TileAdrPtr + 1];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === 222) || (Tile === 238) || ((Tile > 224) && (Tile < 237))) {
          G.Map[TileAdrPtr] = 225 | C.BULLBIT;
          break sw;
        }
      }

      if (y > 0) {
        Tile = G.Map[TileAdrPtr - 1];
        Tile = NeutralizeRoad(Tile);
        if ((Tile === 222) || (Tile === 238) || ((Tile > 224) && (Tile < 237))) {
          G.Map[TileAdrPtr] = 225 | C.BULLBIT;
          break sw;
        }
      }

      /* Can't do rail... */
      return 0;

    case 210: /* Rail on power */
      G.Map[TileAdrPtr] = 222 | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case 211: /* Rail on power #2 */
      G.Map[TileAdrPtr] = 221 | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case 66: /* Rail on road */
      G.Map[TileAdrPtr] = 238 | C.BURNBIT | C.BULLBIT;
      break;

    case 67: /* Rail on road #2 */
      G.Map[TileAdrPtr] = 237 | C.BURNBIT | C.BULLBIT;
      break;

    default: /* Can't do rail */
      return 0;
  }

  Spend(cost);
  return 1;
}

/* comefrom: ConnecTile */
export function _LayWire(x: number, y: number, TileAdrPtr: number): number {
  let Tile: number;
  let cost = 5;

  if (G.TotalFunds < 5) {
    return -2;
  }

  Tile = G.Map[TileAdrPtr] & C.LOMASK;
  Tile = NeutralizeRoad(Tile);

  sw: switch (Tile) {
    case 0: /* Wire on Dirt */
      G.Map[TileAdrPtr] = 210 | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case 2: /* Wire on Water */
    case 3:
    case 4: /* Check how to lay underwater wire, if possible. */
      if (G.TotalFunds < 25)
        return -2;
      cost = 25;

      if (x < (C.WORLD_X - 1)) {
        Tile = G.Map[TileAdrPtr + C.WORLD_Y];
        if (Tile & C.CONDBIT) {
          Tile = NeutralizeRoad(Tile);
          if ((Tile !== 77) && (Tile !== 221) && (Tile !== 208)) {
            G.Map[TileAdrPtr] = 209 | C.CONDBIT | C.BULLBIT;
            break sw;
          }
        }
      }

      if (x > 0) {
        Tile = G.Map[TileAdrPtr - C.WORLD_Y];
        if (Tile & C.CONDBIT) {
          Tile = NeutralizeRoad(Tile);
          if ((Tile !== 77) && (Tile !== 221) && (Tile !== 208)) {
            G.Map[TileAdrPtr] = 209 | C.CONDBIT | C.BULLBIT;
            break sw;
          }
        }
      }

      if (y < (C.WORLD_Y - 1)) {
        Tile = G.Map[TileAdrPtr + 1];
        if (Tile & C.CONDBIT) {
          Tile = NeutralizeRoad(Tile);
          if ((Tile !== 78) && (Tile !== 222) && (Tile !== 209)) {
            G.Map[TileAdrPtr] = 208 | C.CONDBIT | C.BULLBIT;
            break sw;
          }
        }
      }

      if (y > 0) {
        Tile = G.Map[TileAdrPtr - 1];
        if (Tile & C.CONDBIT) {
          Tile = NeutralizeRoad(Tile);
          if ((Tile !== 78) && (Tile !== 222) && (Tile !== 209)) {
            G.Map[TileAdrPtr] = 208 | C.CONDBIT | C.BULLBIT;
            break sw;
          }
        }
      }

      /* Can't do wire... */
      return 0;

    case 66: /* Wire on Road */
      G.Map[TileAdrPtr] = 77 | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case 67: /* Wire on Road #2 */
      G.Map[TileAdrPtr] = 78 | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case 226: /* Wire on rail */
      G.Map[TileAdrPtr] = 221 | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    case 227: /* Wire on rail #2 */
      G.Map[TileAdrPtr] = 222 | C.CONDBIT | C.BURNBIT | C.BULLBIT;
      break;

    default: /* Can't do wire */
      return 0;
  }

  Spend(cost);
  return 1;
}

/* comefrom: ConnecTile */
export function _FixZone(x: number, y: number, TileAdrPtr: number): number {
  _FixSingle(x, y, TileAdrPtr + 0);

  if (y > 0) {
    _FixSingle(x, y - 1, TileAdrPtr - 1);
  }

  if (x < (C.WORLD_X - 1)) {
    _FixSingle(x + 1, y, TileAdrPtr + C.WORLD_Y);
  }

  if (y < (C.WORLD_Y - 1)) {
    _FixSingle(x, y + 1, TileAdrPtr + 1);
  }

  if (x > 0) {
    _FixSingle(x - 1, y, TileAdrPtr - C.WORLD_Y);
  }
  return 0;
}

/* comefrom: _FixZone */
export function _FixSingle(x: number, y: number, TileAdrPtr: number): number {
  let Tile: number;
  let adjTile = 0;

  Tile = G.Map[TileAdrPtr] & C.LOMASK;
  Tile = NeutralizeRoad(Tile);
  if ((Tile >= 66) && (Tile <= 76)) { /* Cleanup Road */

    if (y > 0) {
      Tile = G.Map[TileAdrPtr - 1];
      Tile = NeutralizeRoad(Tile);
      if (((Tile === 237) || ((Tile >= 64) && (Tile <= 78))) &&
          (Tile !== 77) && (Tile !== 238) && (Tile !== 64))
        adjTile |= 0x0001;
    }

    if (x < (C.WORLD_X - 1)) {
      Tile = G.Map[TileAdrPtr + C.WORLD_Y];
      Tile = NeutralizeRoad(Tile);
      if (((Tile === 238) || ((Tile >= 64) && (Tile <= 78))) &&
          (Tile !== 78) && (Tile !== 237) && (Tile !== 65))
        adjTile |= 0x0002;
    }

    if (y < (C.WORLD_Y - 1)) {
      Tile = G.Map[TileAdrPtr + 1];
      Tile = NeutralizeRoad(Tile);
      if (((Tile === 237) || ((Tile >= 64) && (Tile <= 78))) &&
          (Tile !== 77) && (Tile !== 238) && (Tile !== 64))
        adjTile |= 0x0004;
    }

    if (x > 0) {
      Tile = G.Map[TileAdrPtr - C.WORLD_Y];
      Tile = NeutralizeRoad(Tile);
      if (((Tile === 238) || ((Tile >= 64) && (Tile <= 78))) &&
          (Tile !== 78) && (Tile !== 237) && (Tile !== 65))
        adjTile |= 0x0008;
    }

    G.Map[TileAdrPtr] = _RoadTable[adjTile] | C.BULLBIT | C.BURNBIT;
    return 0;
  }

  if ((Tile >= 226) && (Tile <= 236)) { /* Cleanup Rail */

    if (y > 0) {
      Tile = G.Map[TileAdrPtr - 1];
      Tile = NeutralizeRoad(Tile);
      if ((Tile >= 221) && (Tile <= 238) &&
          (Tile !== 221) && (Tile !== 237) && (Tile !== 224))
        adjTile |= 0x0001;
    }

    if (x < (C.WORLD_X - 1)) {
      Tile = G.Map[TileAdrPtr + C.WORLD_Y];
      Tile = NeutralizeRoad(Tile);
      if ((Tile >= 221) && (Tile <= 238) &&
          (Tile !== 222) && (Tile !== 238) && (Tile !== 225))
        adjTile |= 0x0002;
    }

    if (y < (C.WORLD_Y - 1)) {
      Tile = G.Map[TileAdrPtr + 1];
      Tile = NeutralizeRoad(Tile);
      if ((Tile >= 221) && (Tile <= 238) &&
          (Tile !== 221) && (Tile !== 237) && (Tile !== 224))
        adjTile |= 0x0004;
    }

    if (x > 0) {
      Tile = G.Map[TileAdrPtr - C.WORLD_Y];
      Tile = NeutralizeRoad(Tile);
      if ((Tile >= 221) && (Tile <= 238) &&
          (Tile !== 222) && (Tile !== 238) && (Tile !== 225))
        adjTile |= 0x0008;
    }

    G.Map[TileAdrPtr] = _RailTable[adjTile] | C.BULLBIT | C.BURNBIT;
    return 0;
  }

  if ((Tile >= 210) && (Tile <= 220)) { /* Cleanup Wire */

    if (y > 0) {
      Tile = G.Map[TileAdrPtr - 1];
      if (Tile & C.CONDBIT) {
        Tile = NeutralizeRoad(Tile);
        if ((Tile !== 209) && (Tile !== 78) && (Tile !== 222))
          adjTile |= 0x0001;
      }
    }

    if (x < (C.WORLD_X - 1)) {
      Tile = G.Map[TileAdrPtr + C.WORLD_Y];
      if (Tile & C.CONDBIT) {
        Tile = NeutralizeRoad(Tile);
        if ((Tile !== 208) && (Tile !== 77) && (Tile !== 221))
          adjTile |= 0x0002;
      }
    }

    if (y < (C.WORLD_Y - 1)) {
      Tile = G.Map[TileAdrPtr + 1];
      if (Tile & C.CONDBIT) {
        Tile = NeutralizeRoad(Tile);
        if ((Tile !== 209) && (Tile !== 78) && (Tile !== 222))
          adjTile |= 0x0004;
      }
    }

    if (x > 0) {
      Tile = G.Map[TileAdrPtr - C.WORLD_Y];
      if (Tile & C.CONDBIT) {
        Tile = NeutralizeRoad(Tile);
        if ((Tile !== 208) && (Tile !== 77) && (Tile !== 221))
          adjTile |= 0x0008;
      }
    }

    G.Map[TileAdrPtr] = _WireTable[adjTile] | C.BULLBIT | C.BURNBIT | C.CONDBIT;
    return 0;
  }
  return 0;
}
