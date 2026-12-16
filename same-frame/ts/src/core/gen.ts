// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_gen.c (Micropolis, GPLv3). Transliterated; see notes/tool-con-gen-fileio.md
import * as C from './consts';
import { G } from './state';
import { s16, idiv } from './cint';
import { Rand, Rand16, SeedRand, DoSimInit } from './sim';
import { InitWillStuff, ResetMapState, ResetEditorState } from './init';
import { InvalidateEditors, InvalidateMaps, UpdateFunds, Eval, Kick, RandomlySeedRand } from './stubs';
import { _clearCityFileName } from './fileio';

/* Generate Map */

const WATER_LOW = C.RIVER; /* 2 */
const WATER_HIGH = C.LASTRIVEDGE; /* 20 */
const WOODS_LOW = C.TREEBASE; /* 21 */
const WOODS_HIGH = C.UNUSED_TRASH2; /* 39 */

const TestBounds = (x: number, y: number): boolean =>
  (((x) >= 0) && ((x) < C.WORLD_X) && ((y) >= 0) && ((y) < C.WORLD_Y));

export function GenerateNewCity(): number {
  GenerateSomeCity(Rand16());
  return 0;
}

export function GenerateSomeCity(r: number): number {
  // if (CityFileName != NULL) { ckfree(CityFileName); CityFileName = NULL; }
  _clearCityFileName();

  // gettimeofday(&start_time, NULL);  (wall clock, UI only)

  GenerateMap(r);
  G.ScenarioID = 0;
  G.CityTime = 0;
  G.InitSimLoad = 2;
  G.DoInitialEval = 0;

  InitWillStuff();
  ResetMapState();
  ResetEditorState();
  InvalidateEditors();
  InvalidateMaps();
  UpdateFunds();
  DoSimInit();
  Eval("UIDidGenerateNewCity");
  Kick();
  return 0;
}

export function ERand(limit: number): number {
  let x: number, z: number;

  z = s16(Rand(limit));
  x = s16(Rand(limit));
  if (z < x)
    return (z);
  return (x);
}

export function GenerateMap(r: number): number {
  SeedRand(r);

  if (G.CreateIsland < 0) {
    if (Rand(100) < 10) { /* chance that island is generated */
      MakeIsland();
      return 0; /* C quirk: the island path returns before RandomlySeedRand() */
    }
  }
  if (G.CreateIsland === 1) {
    MakeNakedIsland();
  } else {
    ClearMap();
  }
  GetRandStart();
  if (G.CurveLevel !== 0) {
    DoRivers();
  }
  if (G.LakeLevel !== 0) {
    MakeLakes();
  }
  SmoothRiver();
  if (G.TreeLevel !== 0) {
    DoTrees();
  }
  RandomlySeedRand();
  return 0;
}

export function ClearMap(): number {
  let x: number, y: number;

  for (x = 0; x < C.WORLD_X; x++)
    for (y = 0; y < C.WORLD_Y; y++)
      G.Map[x * C.WORLD_Y + y] = C.DIRT;
  return 0;
}

export function ClearUnnatural(): number {
  let x: number, y: number;

  for (x = 0; x < C.WORLD_X; x++) {
    for (y = 0; y < C.WORLD_Y; y++) {
      if (G.Map[x * C.WORLD_Y + y] > C.WOODS) {
        G.Map[x * C.WORLD_Y + y] = C.DIRT;
      }
    }
  }
  return 0;
}

const RADIUS = 18;

export function MakeNakedIsland(): number {
  let x: number, y: number;

  for (x = 0; x < C.WORLD_X; x++)
    for (y = 0; y < C.WORLD_Y; y++)
      G.Map[x * C.WORLD_Y + y] = C.RIVER;
  for (x = 5; x < C.WORLD_X - 5; x++)
    for (y = 5; y < C.WORLD_Y - 5; y++)
      G.Map[x * C.WORLD_Y + y] = C.DIRT;
  for (x = 0; x < C.WORLD_X - 5; x += 2) {
    G.MapX = s16(x);
    G.MapY = ERand(RADIUS);
    BRivPlop();
    G.MapY = s16((C.WORLD_Y - 10) - ERand(RADIUS));
    BRivPlop();
    G.MapY = 0;
    SRivPlop();
    G.MapY = (C.WORLD_Y - 6);
    SRivPlop();
  }
  for (y = 0; y < C.WORLD_Y - 5; y += 2) {
    G.MapY = s16(y);
    G.MapX = ERand(RADIUS);
    BRivPlop();
    G.MapX = s16((C.WORLD_X - 10) - ERand(RADIUS));
    BRivPlop();
    G.MapX = 0;
    SRivPlop();
    G.MapX = (C.WORLD_X - 6);
    SRivPlop();
  }
  return 0;
}

export function MakeIsland(): number {
  MakeNakedIsland();
  SmoothRiver();
  DoTrees();
  return 0;
}

export function MakeLakes(): number {
  let Lim1: number, Lim2: number, t: number, z: number;
  let x: number, y: number;

  if (G.LakeLevel < 0) {
    Lim1 = s16(Rand(10));
  } else {
    Lim1 = s16(idiv(G.LakeLevel, 2));
  }
  for (t = 0; t < Lim1; t = s16(t + 1)) {
    x = s16(Rand(C.WORLD_X - 21) + 10);
    y = s16(Rand(C.WORLD_Y - 20) + 10);
    Lim2 = s16(Rand(12) + 2);
    for (z = 0; z < Lim2; z = s16(z + 1)) {
      G.MapX = s16(x - 6 + Rand(12));
      G.MapY = s16(y - 6 + Rand(12));
      if (Rand(4))
        SRivPlop();
      else
        BRivPlop();
    }
  }
  return 0;
}

export function GetRandStart(): number {
  G.XStart = s16(40 + Rand(C.WORLD_X - 80));
  G.YStart = s16(33 + Rand(C.WORLD_Y - 67));
  G.MapX = G.XStart;
  G.MapY = G.YStart;
  return 0;
}

const MoveMap_DirTab = [[0, 1, 1, 1, 0, -1, -1, -1],
                        [-1, -1, 0, 1, 1, 1, 0, -1]];
export function MoveMap(dir: number): number {
  dir = s16(dir) & 7;
  G.MapX = s16(G.MapX + MoveMap_DirTab[0][dir]);
  G.MapY = s16(G.MapY + MoveMap_DirTab[1][dir]);
  return 0;
}

export function TreeSplash(xloc: number, yloc: number): number {
  let dis: number, dir: number;
  let z: number;

  if (G.TreeLevel < 0) {
    dis = s16(Rand(150) + 50);
  } else {
    dis = s16(Rand(s16(100 + (G.TreeLevel * 2))) + 50);
  }
  G.MapX = s16(xloc);
  G.MapY = s16(yloc);
  for (z = 0; z < dis; z = s16(z + 1)) {
    dir = s16(Rand(7));
    MoveMap(dir);
    if (!(TestBounds(G.MapX, G.MapY)))
      return 0;
    if ((G.Map[G.MapX * C.WORLD_Y + G.MapY] & C.LOMASK) === C.DIRT)
      G.Map[G.MapX * C.WORLD_Y + G.MapY] = C.WOODS + C.BLBNBIT;
  }
  return 0;
}

export function DoTrees(): number {
  let Amount: number, x: number, xloc: number, yloc: number;

  if (G.TreeLevel < 0) {
    Amount = s16(Rand(100) + 50);
  } else {
    Amount = s16(G.TreeLevel + 3);
  }
  for (x = 0; x < Amount; x = s16(x + 1)) {
    xloc = s16(Rand(C.WORLD_X - 1));
    yloc = s16(Rand(C.WORLD_Y - 1));
    TreeSplash(xloc, yloc);
  }
  SmoothTrees();
  SmoothTrees();
  return 0;
}

const SmoothRiver_DX = [-1, 0, 1, 0];
const SmoothRiver_DY = [0, 1, 0, -1];
const SmoothRiver_REdTab = [
  13 + C.BULLBIT, 13 + C.BULLBIT, 17 + C.BULLBIT, 15 + C.BULLBIT,
  5 + C.BULLBIT, 2, 19 + C.BULLBIT, 17 + C.BULLBIT,
  9 + C.BULLBIT, 11 + C.BULLBIT, 2, 13 + C.BULLBIT,
  7 + C.BULLBIT, 9 + C.BULLBIT, 5 + C.BULLBIT, 2];
export function SmoothRiver(): number {
  let bitindex: number, z: number, Xtem: number, Ytem: number;
  let temp: number, MapX: number, MapY: number; /* locals shadow the globals, as in C */

  for (MapX = 0; MapX < C.WORLD_X; MapX++) {
    for (MapY = 0; MapY < C.WORLD_Y; MapY++) {
      if (G.Map[MapX * C.WORLD_Y + MapY] === C.REDGE) {
        bitindex = 0;
        for (z = 0; z < 4; z++) {
          bitindex = s16(bitindex << 1);
          Xtem = MapX + SmoothRiver_DX[z];
          Ytem = MapY + SmoothRiver_DY[z];
          if (TestBounds(Xtem, Ytem) &&
              ((G.Map[Xtem * C.WORLD_Y + Ytem] & C.LOMASK) !== C.DIRT) &&
              (((G.Map[Xtem * C.WORLD_Y + Ytem] & C.LOMASK) < WOODS_LOW) ||
               ((G.Map[Xtem * C.WORLD_Y + Ytem] & C.LOMASK) > WOODS_HIGH)))
            bitindex++;
        }
        temp = SmoothRiver_REdTab[bitindex & 15];
        if ((temp !== C.RIVER) && (Rand(1)))
          temp++;
        G.Map[MapX * C.WORLD_Y + MapY] = temp;
      }
    }
  }
  return 0;
}

export function IsTree(cell: number): number {
  if (((cell & C.LOMASK) >= WOODS_LOW) &&
      ((cell & C.LOMASK) <= WOODS_HIGH))
    return C.TRUE;
  return C.FALSE;
}

const SmoothTrees_DX = [-1, 0, 1, 0];
const SmoothTrees_DY = [0, 1, 0, -1];
const SmoothTrees_TEdTab = [0, 0, 0, 34,
                            0, 0, 36, 35,
                            0, 32, 0, 33,
                            30, 31, 29, 37];
export function SmoothTrees(): number {
  let bitindex: number, z: number, Xtem: number, Ytem: number;
  let temp: number, MapX: number, MapY: number;

  for (MapX = 0; MapX < C.WORLD_X; MapX++) {
    for (MapY = 0; MapY < C.WORLD_Y; MapY++) {
      if (IsTree(G.Map[MapX * C.WORLD_Y + MapY])) {
        bitindex = 0;
        for (z = 0; z < 4; z++) {
          bitindex = s16(bitindex << 1);
          Xtem = MapX + SmoothTrees_DX[z];
          Ytem = MapY + SmoothTrees_DY[z];
          if (TestBounds(Xtem, Ytem) &&
              IsTree(G.Map[Xtem * C.WORLD_Y + Ytem])) {
            bitindex++;
          }
        }
        temp = SmoothTrees_TEdTab[bitindex & 15];
        if (temp) {
          if (temp !== C.WOODS)
            if ((MapX + MapY) & 1)
              temp = temp - 8;
          G.Map[MapX * C.WORLD_Y + MapY] = temp + C.BLBNBIT;
        }
        else G.Map[MapX * C.WORLD_Y + MapY] = temp;
      }
    }
  }
  return 0;
}

export function DoRivers(): number {

  G.LastDir = s16(Rand(3));
  G.Dir = G.LastDir;
  DoBRiv();
  G.MapX = G.XStart;
  G.MapY = G.YStart;
  G.LastDir = s16(G.LastDir ^ 4);
  G.Dir = G.LastDir;
  DoBRiv();
  G.MapX = G.XStart;
  G.MapY = G.YStart;
  G.LastDir = s16(Rand(3));
  DoSRiv();
  return 0;
}

export function DoBRiv(): number {
  let r1: number, r2: number;

  if (G.CurveLevel < 0) {
    r1 = 100;
    r2 = 200;
  } else {
    r1 = (G.CurveLevel + 10) | 0;
    r2 = (G.CurveLevel + 100) | 0;
  }

  while (TestBounds(G.MapX + 4, G.MapY + 4)) {
    BRivPlop();
    if (Rand(s16(r1)) < 10) {
      G.Dir = G.LastDir;
    } else {
      if (Rand(s16(r2)) > 90) G.Dir = s16(G.Dir + 1);
      if (Rand(s16(r2)) > 90) G.Dir = s16(G.Dir - 1);
    }
    MoveMap(G.Dir);
  }
  return 0;
}

export function DoSRiv(): number {
  let r1: number, r2: number;

  if (G.CurveLevel < 0) {
    r1 = 100;
    r2 = 200;
  } else {
    r1 = (G.CurveLevel + 10) | 0;
    r2 = (G.CurveLevel + 100) | 0;
  }

  while (TestBounds(G.MapX + 3, G.MapY + 3)) {
    SRivPlop();
    if (Rand(s16(r1)) < 10) {
      G.Dir = G.LastDir;
    } else {
      if (Rand(s16(r2)) > 90) G.Dir = s16(G.Dir + 1);
      if (Rand(s16(r2)) > 90) G.Dir = s16(G.Dir - 1);
    }
    MoveMap(G.Dir);
  }
  return 0;
}

export function PutOnMap(Mchar: number, Xoff: number, Yoff: number): number {
  let Xloc: number, Yloc: number, temp: number;

  if (Mchar === 0)
    return 0;
  Xloc = s16(G.MapX + Xoff);
  Yloc = s16(G.MapY + Yoff);
  if (TestBounds(Xloc, Yloc) === false)
    return 0;
  if ((temp = G.Map[Xloc * C.WORLD_Y + Yloc])) {
    temp = temp & C.LOMASK;
    if (temp === C.RIVER)
      if (Mchar !== C.CHANNEL)
        return 0;
    if (temp === C.CHANNEL)
      return 0;
  }
  G.Map[Xloc * C.WORLD_Y + Yloc] = Mchar;
  return 0;
}

const BRMatrix = [
  [0, 0, 0, 3, 3, 3, 0, 0, 0],
  [0, 0, 3, 2, 2, 2, 3, 0, 0],
  [0, 3, 2, 2, 2, 2, 2, 3, 0],
  [3, 2, 2, 2, 2, 2, 2, 2, 3],
  [3, 2, 2, 2, 4, 2, 2, 2, 3],
  [3, 2, 2, 2, 2, 2, 2, 2, 3],
  [0, 3, 2, 2, 2, 2, 2, 3, 0],
  [0, 0, 3, 2, 2, 2, 3, 0, 0],
  [0, 0, 0, 3, 3, 3, 0, 0, 0]];
export function BRivPlop(): number {
  let x: number, y: number;

  for (x = 0; x < 9; x++)
    for (y = 0; y < 9; y++)
      PutOnMap(BRMatrix[y][x], x, y);
  return 0;
}

const SRMatrix = [
  [0, 0, 3, 3, 0, 0],
  [0, 3, 2, 2, 3, 0],
  [3, 2, 2, 2, 2, 3],
  [3, 2, 2, 2, 2, 3],
  [0, 3, 2, 2, 3, 0],
  [0, 0, 3, 3, 0, 0]];
export function SRivPlop(): number {
  let x: number, y: number;

  for (x = 0; x < 6; x++)
    for (y = 0; y < 6; y++)
      PutOnMap(SRMatrix[y][x], x, y);
  return 0;
}

const isWater = (v: number): boolean => ((v & C.LOMASK) >= WATER_LOW) && ((v & C.LOMASK) <= WATER_HIGH);
const notWater = (v: number): boolean => ((v & C.LOMASK) < WATER_LOW) || ((v & C.LOMASK) > WATER_HIGH);

export function SmoothWater(): number {
  let x: number, y: number;
  const M = G.Map, W = C.WORLD_Y;

  for (x = 0; x < C.WORLD_X; x++) {
    for (y = 0; y < C.WORLD_Y; y++) {
      /* If water: */
      if (isWater(M[x * W + y])) {
        // `goto edge` from the first three tests jumps into the body of the fourth `if`.
        let edge = false;
        if (x > 0) {
          /* If nearest object is not water: */
          if (notWater(M[(x - 1) * W + y])) {
            edge = true;
          }
        }
        if (!edge && x < (C.WORLD_X - 1)) {
          /* If nearest object is not water: */
          if (notWater(M[(x + 1) * W + y])) {
            edge = true;
          }
        }
        if (!edge && y > 0) {
          /* If nearest object is not water: */
          if (notWater(M[x * W + (y - 1)])) {
            edge = true;
          }
        }
        if (!edge && y < (C.WORLD_Y - 1)) {
          /* If nearest object is not water: */
          if (notWater(M[x * W + (y + 1)])) {
            edge = true;
          }
        }
        if (edge) {
          M[x * W + y] = C.REDGE; /* set river edge */
          continue;
        }
      }
    }
  }
  for (x = 0; x < C.WORLD_X; x++) {
    for (y = 0; y < C.WORLD_Y; y++) {
      /* If water which is not a channel: */
      if (((M[x * W + y] & C.LOMASK) !== C.CHANNEL) && isWater(M[x * W + y])) {
        if (x > 0) {
          /* If nearest object is not water; */
          if (notWater(M[(x - 1) * W + y])) {
            continue;
          }
        }
        if (x < (C.WORLD_X - 1)) {
          /* If nearest object is not water: */
          if (notWater(M[(x + 1) * W + y])) {
            continue;
          }
        }
        if (y > 0) {
          /* If nearest object is not water: */
          if (notWater(M[x * W + (y - 1)])) {
            continue;
          }
        }
        if (y < (C.WORLD_Y - 1)) {
          /* If nearest object is not water: */
          if (notWater(M[x * W + (y + 1)])) {
            continue;
          }
        }
        M[x * W + y] = C.RIVER; /* make it a river */
      }
    }
  }
  for (x = 0; x < C.WORLD_X; x++) {
    for (y = 0; y < C.WORLD_Y; y++) {
      /* If woods: */
      if (((M[x * W + y] & C.LOMASK) >= WOODS_LOW) &&
          ((M[x * W + y] & C.LOMASK) <= WOODS_HIGH)) {
        if (x > 0) {
          /* If nearest object is water: */
          if ((M[(x - 1) * W + y] === C.RIVER) ||
              (M[(x - 1) * W + y] === C.CHANNEL)) {
            M[x * W + y] = C.REDGE; /* make it water's edge */
            continue;
          }
        }
        if (x < (C.WORLD_X - 1)) {
          /* If nearest object is water: */
          if ((M[(x + 1) * W + y] === C.RIVER) ||
              (M[(x + 1) * W + y] === C.CHANNEL)) {
            M[x * W + y] = C.REDGE; /* make it water's edge */
            continue;
          }
        }
        if (y > 0) {
          /* If nearest object is water: */
          if ((M[x * W + (y - 1)] === C.RIVER) ||
              (M[x * W + (y - 1)] === C.CHANNEL)) {
            M[x * W + y] = C.REDGE; /* make it water's edge */
            continue;
          }
        }
        if (y < (C.WORLD_Y - 1)) {
          /* If nearest object is water; */
          if ((M[x * W + (y + 1)] === C.RIVER) ||
              (M[x * W + (y + 1)] === C.CHANNEL)) {
            M[x * W + y] = C.REDGE; /* make it water's edge */
            continue;
          }
        }
      }
    }
  }
  return 0;
}
