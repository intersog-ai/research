// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// UI-side calls the sim core makes. In the original these drive Tcl/Tk; headless they are no-ops,
// except the few that change sim state (marked). Mirrors oracle/stubs.c one to one.
import { G } from './state';
import { SeedRand } from './sim';
import { sim_rand } from './rand';
export type UiHook = (cmd: string) => void;
let uiHook: UiHook | null = null;
export function setUiHook(h: UiHook | null) { uiHook = h; }
export function Eval(cmd: string): number { if (uiHook) uiHook(cmd); return 0; }
export function Kick(): number { return 0; }
export function MakeSound(_a: string, _b: string): number { return 0; }
export function MakeSoundOn(_v: unknown, _a: string, _b: string): number { return 0; }
export function DoEarthQuake(): number { return 0; }
export function DoNewGame(): number { return 0; }
export function DoUpdateHeads(): number { return 0; }
export function UpdateFunds(): number { return 0; }
export function ChangeEval(): number { G.EvalChanged = 1; return 0; }        // state
export function ChangeCensus(): number { G.CensusChanged = 1; return 0; }    // state
export function EventuallyRedrawView(_v: unknown): number { return 0; }
export function InvalidateEditors(): number { return 0; }
export function InvalidateMaps(): number { return 0; }
export function ResetLastKeys(): number { return 0; }
export function Pause(): number { return 0; }
export function doAllGraphs(): number { return 0; }
export function TickCount(): number { return 0; } // wall clock in C; only feeds message timing, outside the equivalence hash
export function makeDollarDecimalStr(num: string): string { return num; }
export function GetIndString(id: number, num: number): string { return `#${id}.${num}`; }
export function setSpeed(s: number): number { if (s < 0) s = 0; if (s > 3) s = 3; G.SimMetaSpeed = s; G.SimSpeed = s; return 0; } // state
export function setSkips(k: number): number { G.sim_skips = k; G.sim_skip = 0; return 0; }
export function SetGameLevel(l: number): number { G.GameLevel = l; return 0; }
export function setAnyCityName(n: string): number { G.CityName = n; return 0; }
export function setCityName(n: string): number { return setAnyCityName(n.replace(/[^A-Za-z0-9]/g, '_')); }
export function initGraphs(): number { G.HistoryInitialized = 1; return 0; }
/** P-F5: wall-clock seeding replaced by a pinned seed with the original mixing (time ^ sim_rand()). */
export function RandomlySeedRand(): number { SeedRand((G.PinnedSeed ^ sim_rand()) >>> 0); return 0; }
export function InitGraphMax(): number {
  let x: number;
  G.ResHisMax = 0; G.ComHisMax = 0; G.IndHisMax = 0;
  for (x = 118; x >= 0; x--) {
    if (G.ResHis[x] > G.ResHisMax) G.ResHisMax = G.ResHis[x];
    if (G.ComHis[x] > G.ComHisMax) G.ComHisMax = G.ComHis[x];
    if (G.IndHis[x] > G.IndHisMax) G.IndHisMax = G.IndHis[x];
    if (G.ResHis[x] < 0) G.ResHis[x] = 0;
    if (G.ComHis[x] < 0) G.ComHis[x] = 0;
    if (G.IndHis[x] < 0) G.IndHis[x] = 0;
  }
  G.Graph10Max = G.ResHisMax;
  if (G.ComHisMax > G.Graph10Max) G.Graph10Max = G.ComHisMax;
  if (G.IndHisMax > G.Graph10Max) G.Graph10Max = G.IndHisMax;
  G.Res2HisMax = 0; G.Com2HisMax = 0; G.Ind2HisMax = 0;
  for (x = 238; x >= 120; x--) {
    if (G.ResHis[x] > G.Res2HisMax) G.Res2HisMax = G.ResHis[x];
    if (G.ComHis[x] > G.Com2HisMax) G.Com2HisMax = G.ComHis[x];
    if (G.IndHis[x] > G.Ind2HisMax) G.Ind2HisMax = G.IndHis[x];
    if (G.ResHis[x] < 0) G.ResHis[x] = 0;
    if (G.ComHis[x] < 0) G.ComHis[x] = 0;
    if (G.IndHis[x] < 0) G.IndHis[x] = 0;
  }
  G.Graph120Max = G.Res2HisMax;
  if (G.Com2HisMax > G.Graph120Max) G.Graph120Max = G.Com2HisMax;
  if (G.Ind2HisMax > G.Graph120Max) G.Graph120Max = G.Ind2HisMax;
  return 0;
}
