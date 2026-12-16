// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_alloc.c (Micropolis, GPLv3). Transliterated; see notes/eval-msg-disast-budget.md
// Globals live in state.ts (G). The arrays are preallocated there; initMapArrays keeps the
// zeroing semantics of the C allocation (fresh calloc for every array except Map, which is
// allocated only once, when mapPtr is still NULL).
import { G } from './state';

let mapPtr = false; // C: static `unsigned short *mapPtr` (non-NULL after the first call)

export function initMapArrays(): number {
  if (!mapPtr) {
    G.Map.fill(0); // NewPtr = calloc
    mapPtr = true;
  }

  G.PopDensity.fill(0);
  G.TrfDensity.fill(0);
  G.PollutionMem.fill(0);
  G.LandValueMem.fill(0);
  G.CrimeMem.fill(0);

  G.tem.fill(0);
  G.tem2.fill(0);

  G.TerrainMem.fill(0);
  G.Qtem.fill(0);

  G.ResHis.fill(0);
  G.ComHis.fill(0);
  G.IndHis.fill(0);
  G.MoneyHis.fill(0);
  G.PollutionHis.fill(0);
  G.CrimeHis.fill(0);
  G.MiscHis.fill(0);
  G.PowerMap.fill(0); /* power alloc */
  return 0; // C falls off the end of an int function (undefined value, unused)
}
