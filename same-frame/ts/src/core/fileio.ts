// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_fileio.c (Micropolis, GPLv3). Transliterated; see notes/tool-con-gen-fileio.md
// Files are passed as bytes instead of paths. The byte-order logic is kept as in C on a little-endian
// x86-64 host: fread() of a short gives the little-endian interpretation of the two file bytes, then
// _swap_shorts() flips them, so the net effect is a big-endian read. In this build QUAD = int (32 bit)
// and `long` = 64 bit (the oracle is x86-64); see the notes for how that affects HALF_SWAP_LONGS.
import * as C from './consts';
import { G } from './state';
import { f32, i32 } from './cint';
import { SetFunds } from './wstubs';
import { setSpeed, setSkips, ChangeCensus, InvalidateEditors, InvalidateMaps, UpdateFunds, Eval, Kick, SetGameLevel, setAnyCityName, setCityName } from './stubs';
import { InitFundingLevel } from './budget';
import { InitWillStuff } from './init';
import { DoSimInit } from './sim';

/* char *CityFileName (w_main.c / oracle stubs.c). Not in G; kept here, with a reset helper for s_gen.c. */
export let CityFileName: string | null = null;
export function _clearCityFileName(): void { CityFileName = null; }

/** Stand-in for FILE*: a byte buffer and a read position (or a growable output for saving). */
export interface CFile { bytes: Uint8Array; pos: number; }

// NOOP_ON_BE: the oracle host is little-endian, so the swaps always run.

/** _swap_shorts(short *buf, int len): buf is (array, offset). */
export function _swap_shorts(buf: Int16Array, off: number, len: number): void {
  let i: number;
  /* Flip bytes in each short! */
  for (i = 0; i < len; i++) {
    const b = buf[off];
    buf[off] = ((b & 0xFF) << 8) | ((b & 0xFF00) >> 8); // Int16Array store truncates to short
    off++;
  }
}

/** _swap_longs(long *buf, int len). `long` is 64-bit here; values are JS numbers (only low 32 bits used). */
export function _swap_longs(buf: number[], off: number, len: number): void {
  let i: number;
  /* Flip bytes in each long! */
  for (i = 0; i < len; i++) {
    const l = buf[off];
    // 64-bit long: no sign bit is reached by the shifts, so the result is the unsigned 32-bit byte swap
    // of the low word (the high 32 bits are masked away by 0xff000000, which is an unsigned int).
    const lo = l >>> 0;
    buf[off] =
      (((lo & 0x000000ff) * 0x1000000) +
       ((lo & 0x0000ff00) << 8) +
       ((lo & 0x00ff0000) >>> 8) +
       ((lo & 0xff000000) >>> 24));
    off++;
  }
}

/** _half_swap_longs(long *buf, int len). 64-bit long: result is in [0, 2^32): (low16 << 16) | bits 16..31. */
export function _half_swap_longs(buf: number[], off: number, len: number): void {
  let i: number;
  /* Flip bytes in each long! */
  for (i = 0; i < len; i++) {
    const lo = buf[off] >>> 0; // (l & 0xffff0000) uses an unsigned-int mask, so only bits 0..31 survive
    buf[off] =
      ((lo & 0x0000ffff) * 65536) +
      ((lo & 0xffff0000) >>> 16);
    off++;
  }
}

/** _load_short: fread `len` shorts (host = little-endian), then swap to "intel". */
export function _load_short(buf: Int16Array, off: number, len: number, f: CFile): number {
  const avail = Math.floor((f.bytes.length - f.pos) / 2);
  const n = avail < len ? avail : len;
  for (let i = 0; i < n; i++) {
    buf[off + i] = f.bytes[f.pos] | (f.bytes[f.pos + 1] << 8);
    f.pos += 2;
  }
  if (n !== len)
    return 0;

  _swap_shorts(buf, off, len); /* to intel */

  return 1;
}

/** _load_long: fread `len` longs (8 bytes each on x86-64), then swap. Unused by the game. */
export function _load_long(buf: number[], off: number, len: number, f: CFile): number {
  if (f.bytes.length - f.pos < len * 8) return 0;
  for (let i = 0; i < len; i++) {
    const b = f.bytes, p = f.pos;
    buf[off + i] = (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0; // low word; high word ignored
    f.pos += 8;
  }

  _swap_longs(buf, off, len); /* to intel */

  return 1;
}

/** Output side: append `len` shorts after swapping to MAC (big-endian bytes), then swap back. */
export function _save_short(buf: Int16Array, off: number, len: number, f: CFile): number {

  _swap_shorts(buf, off, len); /* to MAC */

  // fwrite: little-endian bytes of the (swapped) shorts
  for (let i = 0; i < len; i++) {
    const v = buf[off + i];
    f.bytes[f.pos++] = v & 0xff;
    f.bytes[f.pos++] = (v >> 8) & 0xff;
  }

  _swap_shorts(buf, off, len); /* back to intel */

  return 1;
}

export function _save_long(buf: number[], off: number, len: number, f: CFile): number {

  _swap_longs(buf, off, len); /* to MAC */

  for (let i = 0; i < len; i++) {
    const v = buf[off + i] >>> 0;
    f.bytes[f.pos++] = v & 0xff; f.bytes[f.pos++] = (v >>> 8) & 0xff;
    f.bytes[f.pos++] = (v >>> 16) & 0xff; f.bytes[f.pos++] = (v >>> 24) & 0xff;
    f.bytes[f.pos++] = 0; f.bytes[f.pos++] = 0; f.bytes[f.pos++] = 0; f.bytes[f.pos++] = 0;
  }

  _swap_longs(buf, off, len); /* back to intel */

  return 1;
}

/** _load_file(filename, dir): here the file contents are passed directly. */
export function _load_file(bytes: Uint8Array | null | undefined): number {
  let size: number;

  if (bytes == null) {
    return (0); /* fopen failed */
  }
  const f: CFile = { bytes, pos: 0 };

  size = bytes.length;

  switch (size) {
    case 27120: /* Normal city */
      break;

    case 99120: /* 2x2 city */
      break;

    case 219120: /* 3x3 city */
      break;

    default:
      return (0);
  }

  if ((_load_short(G.ResHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_load_short(G.ComHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_load_short(G.IndHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_load_short(G.CrimeHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_load_short(G.PollutionHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_load_short(G.MoneyHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_load_short(G.MiscHis, 0, C.MISCHISTLEN / 2, f) === 0) ||
      (_load_short(G.Map, 0, C.WORLD_X * C.WORLD_Y, f) < 0)) { /* C quirk: `< 0` is never true */

    /* TODO:  report error */
    return (0);
  }

  return (1);
}

/** *(QUAD *)(MiscHis + i) on a little-endian host: MiscHis[i] is the low half. */
function quadAt(i: number): number {
  return ((G.MiscHis[i] & 0xffff) | (G.MiscHis[i + 1] << 16)) | 0;
}
function setQuadAt(i: number, v: number): void {
  G.MiscHis[i] = v & 0xffff;        // Int16Array wraps
  G.MiscHis[i + 1] = (v >>> 16) & 0xffff;
}

export function loadFile(bytes: Uint8Array | null | undefined): number {
  const l: number[] = [0]; /* long l (64-bit) */

  if (_load_file(bytes) === 0)
    return (0);

  /* total funds is a long.....    MiscHis is array of shorts */
  /* total funds is being put in the 50th & 51th word of MiscHis */
  /* find the address, cast the ptr to a lontPtr, take contents */

  l[0] = quadAt(50);
  _half_swap_longs(l, 0, 1);
  SetFunds(i32(l[0])); /* SetFunds(int) truncates the 64-bit long */

  l[0] = quadAt(8);
  _half_swap_longs(l, 0, 1);
  G.CityTime = i32(l[0]);

  G.autoBulldoze = G.MiscHis[52]; /* flag for autoBulldoze */
  G.autoBudget = G.MiscHis[53]; /* flag for autoBudget */
  G.autoGo = G.MiscHis[54]; /* flag for autoGo */
  G.UserSoundOn = G.MiscHis[55]; /* flag for the sound on/off */
  G.CityTax = G.MiscHis[56];
  G.SimSpeed = G.MiscHis[57];
  //  sim_skips = sim_skip = 0;
  ChangeCensus();
  G.MustUpdateOptions = 1;

  /* yayaya */

  l[0] = quadAt(58);
  _half_swap_longs(l, 0, 1);
  G.policePercent = f32(l[0] / 65536.0);

  l[0] = quadAt(60);
  _half_swap_longs(l, 0, 1);
  G.firePercent = f32(l[0] / 65536.0);

  l[0] = quadAt(62);
  _half_swap_longs(l, 0, 1);
  G.roadPercent = f32(l[0] / 65536.0);

  /* C quirk kept: recomputed without HALF_SWAP_LONGS (little-endian x86 result). InitFundingLevel()
     below resets all three to 1.0 anyway. */
  G.policePercent = f32(quadAt(58) / 65536.0); /* and 59 */
  G.firePercent = f32(quadAt(60) / 65536.0); /* and 61 */
  G.roadPercent = f32(quadAt(62) / 65536.0); /* and 63 */

  if (G.CityTime < 0)
    G.CityTime = 0;
  if ((G.CityTax > 20) || (G.CityTax < 0))
    G.CityTax = 7;
  if ((G.SimSpeed < 0) || (G.SimSpeed > 3))
    G.SimSpeed = 3;

  setSpeed(G.SimSpeed);
  setSkips(0);

  InitFundingLevel();

  /* set the scenario id to 0 */
  InitWillStuff();
  G.ScenarioID = 0;
  G.InitSimLoad = 1;
  G.DoInitialEval = 0;
  DoSimInit();
  InvalidateEditors();
  InvalidateMaps();

  return (1);
}

/** saveFile(filename): returns the file bytes (null on failure). Mutates MiscHis like the C code. */
export function saveFile(_filename?: string): Uint8Array | null {
  const l: number[] = [0];
  const f: CFile = { bytes: new Uint8Array(27120), pos: 0 };

  /* total funds is a long.....    MiscHis is array of ints */
  /* total funds is bien put in the 50th & 51th word of MiscHis */
  /* find the address, cast the ptr to a lontPtr, take contents */

  l[0] = G.TotalFunds | 0;
  _half_swap_longs(l, 0, 1);
  setQuadAt(50, l[0]);

  l[0] = G.CityTime | 0;
  _half_swap_longs(l, 0, 1);
  setQuadAt(8, l[0]);

  G.MiscHis[52] = G.autoBulldoze; /* flag for autoBulldoze */
  G.MiscHis[53] = G.autoBudget; /* flag for autoBudget */
  G.MiscHis[54] = G.autoGo; /* flag for autoGo */
  G.MiscHis[55] = G.UserSoundOn; /* flag for the sound on/off */
  G.MiscHis[57] = G.SimSpeed;
  G.MiscHis[56] = G.CityTax; /* post release */

  /* yayaya */

  l[0] = Math.trunc(f32(G.policePercent * 65536)) | 0;
  _half_swap_longs(l, 0, 1);
  setQuadAt(58, l[0]);

  l[0] = Math.trunc(f32(G.firePercent * 65536)) | 0;
  _half_swap_longs(l, 0, 1);
  setQuadAt(60, l[0]);

  l[0] = Math.trunc(f32(G.roadPercent * 65536)) | 0;
  _half_swap_longs(l, 0, 1);
  setQuadAt(62, l[0]);

  if ((_save_short(G.ResHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_save_short(G.ComHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_save_short(G.IndHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_save_short(G.CrimeHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_save_short(G.PollutionHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_save_short(G.MoneyHis, 0, C.HISTLEN / 2, f) === 0) ||
      (_save_short(G.MiscHis, 0, C.MISCHISTLEN / 2, f) === 0) ||
      (_save_short(G.Map, 0, C.WORLD_X * C.WORLD_Y, f) < 0)) {

    /* TODO:  report error */
    return null;
  }

  return f.bytes;
}

/** Scenario file names (res/snro.NNN), for callers that fetch the bytes. */
export const ScenarioFiles = ['', 'snro.111', 'snro.222', 'snro.333', 'snro.444', 'snro.555', 'snro.666', 'snro.777', 'snro.888'];

/**
 * LoadScenario(short s). `getBytes(fname)` returns the contents of res/<fname> (or null);
 * alternatively pass the bytes directly. The C code ignores a failed _load_file.
 */
export function LoadScenario(s: number, bytes: Uint8Array | ((fname: string) => Uint8Array | null) | null): number {
  let name = '', fname = '';

  CityFileName = null;

  SetGameLevel(0);

  if ((s < 1) || (s > 8)) s = 1;

  switch (s) {
    case 1:
      name = "Dullsville";
      fname = "snro.111";
      G.ScenarioID = 1;
      G.CityTime = ((1900 - 1900) * 48) + 2;
      SetFunds(5000);
      break;
    case 2:
      name = "San Francisco";
      fname = "snro.222";
      G.ScenarioID = 2;
      G.CityTime = ((1906 - 1900) * 48) + 2;
      SetFunds(20000);
      break;
    case 3:
      name = "Hamburg";
      fname = "snro.333";
      G.ScenarioID = 3;
      G.CityTime = ((1944 - 1900) * 48) + 2;
      SetFunds(20000);
      break;
    case 4:
      name = "Bern";
      fname = "snro.444";
      G.ScenarioID = 4;
      G.CityTime = ((1965 - 1900) * 48) + 2;
      SetFunds(20000);
      break;
    case 5:
      name = "Tokyo";
      fname = "snro.555";
      G.ScenarioID = 5;
      G.CityTime = ((1957 - 1900) * 48) + 2;
      SetFunds(20000);
      break;
    case 6:
      name = "Detroit";
      fname = "snro.666";
      G.ScenarioID = 6;
      G.CityTime = ((1972 - 1900) * 48) + 2;
      SetFunds(20000);
      break;
    case 7:
      name = "Boston";
      fname = "snro.777";
      G.ScenarioID = 7;
      G.CityTime = ((2010 - 1900) * 48) + 2;
      SetFunds(20000);
      break;
    case 8:
      name = "Rio de Janeiro";
      fname = "snro.888";
      G.ScenarioID = 8;
      G.CityTime = ((2047 - 1900) * 48) + 2;
      SetFunds(20000);
      break;
  }

  setAnyCityName(name);
  //  sim_skips = sim_skip = 0;
  InvalidateMaps();
  InvalidateEditors();
  setSpeed(3);
  G.CityTax = 7;
  // gettimeofday(&start_time, NULL);

  _load_file(typeof bytes === 'function' ? bytes(fname) : bytes);

  InitWillStuff();
  InitFundingLevel();
  UpdateFunds();
  InvalidateEditors();
  InvalidateMaps();
  G.InitSimLoad = 1;
  G.DoInitialEval = 0;
  DoSimInit();
  DidLoadScenario();
  Kick();
  return 0;
}

export function DidLoadScenario(): number {
  Eval("UIDidLoadScenario");
  return 0;
}

/** C rindex() basename logic: strip from the last '.', then take what follows the last '/'. */
function cityNameFromPath(filename: string): string {
  let cp = filename.lastIndexOf('.');
  if (cp >= 0)
    filename = filename.substring(0, cp);
  cp = filename.lastIndexOf('/');
  if (cp >= 0)
    return filename.substring(cp + 1);
  return filename;
}

export function LoadCity(bytes: Uint8Array | null | undefined, filename: string): number {
  if (loadFile(bytes)) {
    CityFileName = filename;

    setCityName(cityNameFromPath(filename));
    // gettimeofday(&start_time, NULL);

    InvalidateMaps();
    InvalidateEditors();
    DidLoadCity();
    return (1);
  } else {
    const msg = `Unable to load a city from the file named "${filename ? filename : "(null)"}". `;
    DidntLoadCity(msg);
    return (0);
  }
}

export function DidLoadCity(): number {
  Eval("UIDidLoadCity");
  return 0;
}

export function DidntLoadCity(msg: string): number {
  Eval(`UIDidntLoadCity {${msg}}`);
  return 0;
}

/** SaveCity(): with no file system, the bytes go to `sink` (if given). Returns the bytes or null. */
export function SaveCity(sink?: (name: string, bytes: Uint8Array) => void): Uint8Array | null {
  if (CityFileName == null) {
    DoSaveCityAs();
    return null;
  } else {
    const b = saveFile(CityFileName);
    if (b) {
      if (sink) sink(CityFileName, b);
      DidSaveCity();
    } else {
      const msg = `Unable to save the city to the file named "${CityFileName ? CityFileName : "(null)"}". `;
      DidntSaveCity(msg);
    }
    return b;
  }
}

export function DoSaveCityAs(): number {
  Eval("UISaveCityAs");
  return 0;
}

export function DidSaveCity(): number {
  Eval("UIDidSaveCity");
  return 0;
}

export function DidntSaveCity(msg: string): number {
  Eval(`UIDidntSaveCity {${msg}}`);
  return 0;
}

export function SaveCityAs(filename: string, sink?: (name: string, bytes: Uint8Array) => void): Uint8Array | null {
  CityFileName = filename;

  const b = saveFile(CityFileName);
  if (b) {
    if (sink) sink(CityFileName, b);
    setCityName(cityNameFromPath(filename));
    DidSaveCity();
  } else {
    const msg = `Unable to save the city to the file named "${CityFileName ? CityFileName : "(null)"}". `;
    DidntSaveCity(msg);
  }
  return b;
}
