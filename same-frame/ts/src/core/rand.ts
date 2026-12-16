// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// rand.c: sim_rand / sim_srand. 32-bit unsigned LCG; result is bits 8..23 (SIM_RAND_MAX = 0xffff).
import { G } from './state';
export function sim_rand(): number {
  G.rngNext = (Math.imul(G.rngNext, 1103515245) + 12345) >>> 0;
  return (G.rngNext % ((0xffff + 1) << 8)) >>> 8;
}
export function sim_srand(seed: number): void { G.rngNext = seed >>> 0; }
