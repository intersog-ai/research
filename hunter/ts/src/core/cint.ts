// Port helpers for the 1997 game core (GPLv2). C integer and fixed-point semantics on a 32-bit x86 build.
export const i32 = (v: number): number => v | 0;                    // assign to int / fixed_t
export const u32 = (v: number): number => v >>> 0;                  // assign to unsigned / angle_t
export const s16 = (v: number): number => (v << 16) >> 16;         // assign to short
export const u16 = (v: number): number => v & 0xffff;              // unsigned short
export const s8 = (v: number): number => (v << 24) >> 24;          // signed char (char is signed on x86)
export const u8 = (v: number): number => v & 0xff;                  // byte / unsigned char
export const idiv = (a: number, b: number): number => Math.trunc(a / b) | 0; // C int `/` truncates toward zero
export const udiv = (a: number, b: number): number => Math.floor((a >>> 0) / (b >>> 0)) >>> 0; // unsigned `/`
// C abs() on int: abs(MININT) stays MININT (two's complement), unlike Math.abs.
export const cabs = (x: number): number => (x < 0 ? (-x) | 0 : x | 0);
// FixedMul: ((long long)a * b) >> 16, exact. Split to stay inside double precision.
export function FixedMul(a: number, b: number): number {
  a |= 0; b |= 0;
  const al = a & 0xffff, ah = a >> 16;
  // a*b = ah*b*65536 + al*b ; >>16 (arithmetic) of the 64-bit product
  const lo = al * b;                     // |lo| < 2^47, exact
  const hi = ah * b;                     // |hi| < 2^46, exact
  // (hi*65536 + lo) >> 16 == hi + floor(lo / 65536)
  return (hi + Math.floor(lo / 65536)) | 0;
}
// FixedDiv and FixedDiv2 as in m_fixed.c (the C version, with the double division).
export function FixedDiv2(a: number, b: number): number {
  const c = (a / b) * 65536;
  if (c >= 2147483648.0 || c < -2147483648.0) throw new Error('FixedDiv: divide by zero');
  return Math.trunc(c) | 0;
}
export function FixedDiv(a: number, b: number): number {
  if ((cabs(a) >> 14) >= cabs(b)) return (a ^ b) < 0 ? -2147483648 : 2147483647;
  return FixedDiv2(a, b);
}
