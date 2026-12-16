// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_init.c (Micropolis, GPLv3). Transliterated; see notes/eval-msg-disast-budget.md
import * as C from './consts';
import { G } from './state';
import { RandomlySeedRand, InitGraphMax, ResetLastKeys, DoNewGame, DoUpdateHeads } from './stubs';
import { DestroyAllSprites } from './sprite';

/* comefrom: loadFile bootUp main doMessage */
export function InitWillStuff(): number {
  let x: number, y: number;

  RandomlySeedRand();
  InitGraphMax();
  G.RoadEffect = 32;
  G.PoliceEffect = 1000; /*added*/
  G.FireEffect = 1000;
  G.CityScore = 500;
  G.CityPop = -1;
  G.LastCityTime = -1;
  G.LastCityYear = -1;
  G.LastCityMonth = -1;
  G.LastFunds = -1;
  G.LastR = G.LastC = G.LastI = -999999;
  G.OverRide = 0;
  G.PendingTool = -1;

  G.MesNum = 0;
  G.MessagePort = 0;
  G.RoadFund = 0;
  G.PoliceFund = 0;
  G.FireFund = 0;
  G.UpdateDelayed = 0;
  G.ValveFlag = 1;

  DestroyAllSprites();

  G.DisasterEvent = 0;
  G.TaxFlag = 0;

  for (x = 0; x < C.HWLDX; x++) {
    for (y = 0; y < C.HWLDY; y++) {
      G.PopDensity[x * C.HWLDY + y] = 0;
      G.TrfDensity[x * C.HWLDY + y] = 0;
      G.PollutionMem[x * C.HWLDY + y] = 0;
      G.LandValueMem[x * C.HWLDY + y] = 0;
      G.CrimeMem[x * C.HWLDY + y] = 0;
    }
  }

  for (x = 0; x < C.QWX; x++) {
    for (y = 0; y < C.QWY; y++) {
      G.TerrainMem[x * C.QWY + y] = 0;
    }
  }

  for (x = 0; x < C.SmX; x++) {
    for (y = 0; y < C.SmY; y++) {
      G.RateOGMem[x * C.SmY + y] = 0;
      G.FireRate[x * C.SmY + y] = 0;
      G.ComRate[x * C.SmY + y] = 0;
      G.PoliceMap[x * C.SmY + y] = 0;
      G.PoliceMapEffect[x * C.SmY + y] = 0;
      G.FireRate[x * C.SmY + y] = 0; // C: FireRate cleared twice, FireStMap not cleared (kept)
    }
  }

  ResetLastKeys();
  DoNewGame();
  DoUpdateHeads();
  return 0;
}

/* Sets view->map_state = ALMAP for every map view. No views headless (oracle: sim == NULL). */
export function ResetMapState(): number {
  return 0;
}

/* Sets view->tool_state = dozeState, tool_state_save = -1 for every editor view. No views headless. */
export function ResetEditorState(): number {
  return 0;
}
