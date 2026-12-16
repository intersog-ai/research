// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of w_stubs.c (Micropolis, GPLv3). Transliterated; see notes/eval-msg-disast-budget.md
// TickCount lives in stubs.ts (wall clock; headless returns 0).
import { G } from './state';
import { i32 } from './cint';
import { Eval, InvalidateMaps, InvalidateEditors, setCityName, setSpeed, UpdateFunds } from './stubs';

/* Startup / StartupName are UI-side globals (w_main.c) not in G; oracle stubs.c sets Startup = 0. */
export let Startup = 0;
export let StartupName: string | null = null;
export function setStartup(s: number, name: string | null): void { Startup = s; StartupName = name; }

export function Spend(dollars: number): number {
  SetFunds(i32(G.TotalFunds - dollars));
  return 0;
}

export function SetFunds(dollars: number): number {
  G.TotalFunds = i32(dollars);
  UpdateFunds();
  return 0;
}

/* Mac: calloc(size). Headless: a zeroed byte buffer. */
export function NewPtr(size: number): Uint8Array {
  return new Uint8Array(size);
}

/* w_hlhandlers.c */
export function GameStarted(): number {
  InvalidateMaps();
  InvalidateEditors();
  // gettimeofday(&start_time, NULL): wall clock, not sim state

  switch (Startup) {
    case -2: /* Load a city */
      // LoadCity(StartupName) needs a file system; headless there is no file to load by name,
      // so this takes the C failure path (falls through to case -1).
      StartupName = null;
    // falls through
    case -1:
      if (StartupName !== null) {
        setCityName(StartupName);
        StartupName = null;
      } else {
        setCityName("NowHere");
      }
      DoPlayNewCity();
      break;
    case 0:
      DoReallyStartGame();
      break;
    default: /* scenario number */
      DoStartScenario(Startup);
      break;
  }
  return 0;
}

export function DoPlayNewCity(): number {
  Eval("UIPlayNewCity");
  return 0;
}

export function DoReallyStartGame(): number {
  Eval("UIReallyStartGame");
  return 0;
}

export function DoStartLoad(): number {
  Eval("UIStartLoad");
  return 0;
}

export function DoStartScenario(scenario: number): number {
  Eval(`UIStartScenario ${scenario}`);
  return 0;
}

/* Tcl-side in the original (calls back FireBomb); headless no-op, as in the oracle. */
export function DropFireBombs(): number {
  Eval("DropFireBombs");
  return 0;
}

export function InitGame(): number {
  // heat_steps is a w_main.c global not tracked in G (cellular-automaton toy, not sim state)
  G.sim_skips = G.sim_skip = G.sim_paused = G.sim_paused_speed = 0;
  setSpeed(0);
  return 0;
}

export function ReallyQuit(): number {
  // sim_exit(0): process exit; headless no-op
  return 0;
}
