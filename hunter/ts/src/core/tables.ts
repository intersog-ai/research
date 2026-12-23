// Port of tables.c (1997 source release, GPLv2). Transliterated; see notes/geometry.md
// Only SlopeDiv is code; the tables are dumped from the oracle into data.ts and re-exported here.
import * as C from './consts';
import { udiv } from './cint';
export { finesine, finecosine, finetangent, tantoangle } from './data';

// int SlopeDiv(unsigned num, unsigned den): all arithmetic is unsigned.
export function SlopeDiv(num: number, den: number): number {
  let ans: number;
  num = num >>> 0;
  den = den >>> 0;
  if (den < 512)
    return C.SLOPERANGE;
  ans = udiv((num << 3) >>> 0, den >>> 8);
  return ans <= C.SLOPERANGE ? ans : C.SLOPERANGE;
}
