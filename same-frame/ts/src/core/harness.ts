// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// TypeScript twin of oracle/main.c. Same init order, same per-frame JSON, same FNV-1a hashes.
import * as C from './consts';
import { G } from './state';
import { SimFrame, SeedRand } from './sim';
import { MoveObjects } from './sprite';
import { GenerateSomeCity, ClearMap } from './gen';
import { InitWillStuff } from './init';
import { InitFundingLevel } from './budget';
import { SetFunds } from './wstubs';
import { LoadCity, LoadScenario } from './fileio';
import { do_tool } from './tool';
import { setSpeed, initGraphs } from './stubs';
import { animateTiles } from './ani';

let h = 0;
const hb1 = (b: number) => { h ^= b & 0xff; h = Math.imul(h, 16777619) >>> 0; };
const hb2 = (v: number) => { hb1(v); hb1(v >> 8); };
const hb4 = (v: number) => { hb1(v); hb1(v >> 8); hb1(v >> 16); hb1(v >> 24); };
const start = () => { h = 2166136261; };
function hmap(): number { start(); for (let i = 0; i < C.WORLD_X * C.WORLD_Y; i++) hb2(G.Map[i]); return h; }
function hbytes(a: Uint8Array): number { start(); for (let i = 0; i < a.length; i++) hb1(a[i]); return h; }
function hshorts(a: Int16Array): number { start(); for (let i = 0; i < a.length; i++) hb2(a[i]); return h; }
function hhist(): number { start(); for (const a of [G.ResHis, G.ComHis, G.IndHis, G.MoneyHis, G.CrimeHis, G.PollutionHis]) for (let i = 0; i < a.length; i++) hb2(a[i]); return h; }
function hspr(): [number, number] { start(); let n = 0; for (let s = G.spriteList; s; s = s.next) { n++; hb4(s.type); hb4(s.frame); hb4(s.x); hb4(s.y); hb4(s.dir); hb4(s.count); } return [n, h]; }

export function frameLine(f: number): string {
  const [ns, hs] = hspr();
  const o: Record<string, number> = {
    f, t: G.CityTime | 0, fc: G.Fcycle, sc: G.Scycle, funds: G.TotalFunds | 0, pop: G.CityPop | 0, res: G.ResPop, com: G.ComPop, ind: G.IndPop,
    rv: G.RValve, cv: G.CValve, iv: G.IValve, score: G.CityScore, cls: G.CityClass, rng: G.rngNext >>> 0,
    map: hmap(), pop_d: hbytes(G.PopDensity), trf: hbytes(G.TrfDensity), pol: hbytes(G.PollutionMem), lv: hbytes(G.LandValueMem), crime: hbytes(G.CrimeMem),
    terr: hbytes(G.TerrainMem), rog: hshorts(G.RateOGMem), fst: hshorts(G.FireStMap), pst: hshorts(G.PoliceMap), pfx: hshorts(G.PoliceMapEffect),
    frate: hshorts(G.FireRate), crate: hshorts(G.ComRate), hist: hhist(), spr: ns, sprh: hs,
  };
  return JSON.stringify(o);
}

export interface ToolStep { f: number; tool: number; x: number; y: number; }
export interface RunOpts { mode: 'gen' | 'load' | 'scen'; scenario?: number; scenarioFile?: (fname: string) => Uint8Array | null; seed: number; frames: number; city?: Uint8Array; cityName?: string; script?: ToolStep[]; disasters?: boolean; anim?: boolean; onFrame?: (line: string) => void; }

/** Same init sequence as oracle/main.c. Returns the JSONL lines. */
export function initLikeOracle(o: RunOpts): void {
  G.PinnedSeed = o.seed >>> 0;
  G.CityTax = 7; G.CityTime = 50; G.StartingYear = 1900; G.NoDisasters = 1; G.autoBulldoze = 1; G.autoBudget = 1; G.autoGo = 0; G.UserSoundOn = 0; G.ScenarioID = 0;
  G.SimSpeed = 3; G.InitSimLoad = 2;
  initGraphs(); InitFundingLevel(); ClearMap(); InitWillStuff(); SetFunds(20000); G.GameLevel = 0;
  if (o.mode === 'gen') GenerateSomeCity(o.seed);
  else if (o.mode === 'scen') { LoadScenario(o.scenario ?? 1, o.scenarioFile ?? null); SeedRand(o.seed); }
  else { if (!LoadCity(o.city!, o.cityName ?? 'city')) throw new Error('load failed'); SeedRand(o.seed); }
  G.NoDisasters = o.disasters ? 0 : 1;
  setSpeed(3);
}
export function run(o: RunOpts): string[] {
  const out: string[] = [];
  const emit = (l: string) => { out.push(l); o.onFrame?.(l); };
  initLikeOracle(o);
  emit(frameLine(0));
  const script = [...(o.script ?? [])]; let si = 0;
  const view = {} as never;
  for (let f = 1; f <= o.frames; f++) {
    while (si < script.length && script[si].f === f) { const s = script[si++]; do_tool(view, s.tool, s.x << 4, s.y << 4, 1); }
    SimFrame(); MoveObjects(); if (o.anim) animateTiles(); emit(frameLine(f));
  }
  return out;
}
