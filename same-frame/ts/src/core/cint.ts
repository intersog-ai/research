// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// C integer and float semantics. Use these wherever the C code relies on width or rounding.
export const s16 = (v: number): number => (v << 16) >> 16;          // assign to `short`
export const u16 = (v: number): number => v & 0xffff;               // assign to `unsigned short`
export const s8 = (v: number): number => (v << 24) >> 24;           // assign to `char` (signed on x86)
export const u8 = (v: number): number => v & 0xff;                  // assign to `Byte` / `unsigned char`
export const i32 = (v: number): number => v | 0;                    // assign to `int` / QUAD (32-bit build)
export const u32 = (v: number): number => v >>> 0;                  // `unsigned int`
export const f32 = Math.fround;                                     // every `float` result
export const idiv = (a: number, b: number): number => Math.trunc(a / b); // C `/` on integers (truncates toward 0)
export const imod = (a: number, b: number): number => a % b;        // C `%` (sign follows dividend, same as JS)
export const ABS = (x: number): number => (x < 0 ? -x : x);
// (int)floatValue in C truncates toward zero
export const ftoi = (v: number): number => Math.trunc(v) | 0;
