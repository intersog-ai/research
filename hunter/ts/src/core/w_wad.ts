// Port of w_wad.c (1997 source release, GPLv2). Transliterated; see notes/game.md
// Files are passed in memory as {name, data} instead of being opened by name.
// A lumpinfo_t is {name, handle, position, size}; handle is the file's bytes (C: a file descriptor), or null
// for a reloadable file (C: -1).
import { G } from './state';
import { I_Error } from './stubs';

export interface wadfile_t { name: string; data: Uint8Array | null; }
export interface lumpinfo_t { name: string; handle: Uint8Array | null; position: number; size: number; }

// G.lumpinfo and G.numlumps are the C globals lumpinfo and numlumps.
G.lumpcache ??= [] as (Uint8Array | null)[]; // void** lumpcache (non-static global in w_wad.c)
G.reloadlump ??= 0;
G.reloadname ??= null as string | null;
let reloadfile: Uint8Array | null = null; // stands in for re-opening reloadname from disk

// C toupper in the C locale: only a-z change.
function toupper(c: string): string {
  const k = c.charCodeAt(0);
  return k >= 97 && k <= 122 ? String.fromCharCode(k - 32) : c;
}

// C mutates the string in place; a JS string is immutable, so this returns the result.
export function strupr(s: string): string {
  let r = '';
  for (let i = 0; i < s.length; i++) r += toupper(s[i]);
  return r;
}

export function filelength(handle: Uint8Array): number {
  return handle.length;
}

// Returns dest (C fills char dest[8]; no terminating NUL when the base is 8 chars).
export function ExtractFileBase(path: string): string {
  let src = path.length - 1;
  let length: number;
  let dest = '';

  // back up until a \ or the start
  while (src !== 0
    && path[src - 1] !== '\\'
    && path[src - 1] !== '/') {
    src--;
  }

  // copy up to eight characters
  length = 0;

  while (src < path.length && path[src] !== '\0' && path[src] !== '.') {
    if (++length === 9)
      I_Error('Filename base of %s >8 chars', path);

    dest += toupper(path[src++]);
  }
  return dest;
}

// Name bytes of a directory entry: strncpy(lump_p->name, fileinfo->name, 8) stops at the first NUL.
function name8(data: Uint8Array, ofs: number): string {
  let s = '';
  for (let i = 0; i < 8; i++) {
    const c = data[ofs + i];
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

//
// W_AddFile
//
export function W_AddFile(file: wadfile_t): void {
  let filename = file.name;
  let i: number;
  let handle: Uint8Array | null;
  let length: number;
  let startlump: number;
  let fileinfo: { filepos: number; size: number; name: string }[];
  let storehandle: Uint8Array | null;

  // handle reload indicator.
  if (filename[0] === '~') {
    filename = filename.substring(1);
    G.reloadname = filename;
    G.reloadlump = G.numlumps;
  }

  if ((handle = file.data) === null) {
    console.log(` couldn't open ${filename}`);
    return;
  }

  startlump = G.numlumps;

  if (filename.substring(filename.length - 3).toLowerCase() !== 'wad') {
    // single lump file
    fileinfo = [{ filepos: 0, size: filelength(handle), name: ExtractFileBase(filename) }];
    G.numlumps++;
  } else {
    // WAD file
    const dv = new DataView(handle.buffer, handle.byteOffset, handle.byteLength);
    const identification = String.fromCharCode(handle[0], handle[1], handle[2], handle[3]);
    if (identification !== 'IWAD') {
      // Homebrew levels?
      if (identification !== 'PWAD') {
        I_Error("Wad file %s doesn't have IWAD or PWAD id\n", filename);
      }
      // ???modifiedgame = true;
    }
    const numlumps = dv.getInt32(4, true);
    const infotableofs = dv.getInt32(8, true);
    length = numlumps * 16;
    fileinfo = [];
    for (let k = 0; k < numlumps; k++) {
      const o = infotableofs + k * 16;
      fileinfo.push({ filepos: dv.getInt32(o, true), size: dv.getInt32(o + 4, true), name: name8(handle, o + 8) });
    }
    G.numlumps += numlumps;
  }

  // Fill in lumpinfo
  storehandle = G.reloadname ? null : handle;

  let f = 0;
  for (i = startlump; i < G.numlumps; i++, f++) {
    G.lumpinfo[i] = {
      handle: storehandle,
      position: fileinfo[f].filepos,
      size: fileinfo[f].size,
      name: fileinfo[f].name,
    } as lumpinfo_t;
  }

  if (G.reloadname)
    reloadfile = handle; // C closes the handle and re-opens reloadname on every read
}

//
// W_Reload
// Flushes any of the reloadable lumps in memory
//  and reloads the directory.
//
export function W_Reload(): void {
  let lumpcount: number;
  let i: number;
  let handle: Uint8Array | null;

  if (!G.reloadname)
    return;

  if ((handle = reloadfile) === null)
    I_Error("W_Reload: couldn't open %s", G.reloadname);

  const h = handle as Uint8Array;
  const dv = new DataView(h.buffer, h.byteOffset, h.byteLength);
  lumpcount = dv.getInt32(4, true);
  const infotableofs = dv.getInt32(8, true);

  // Fill in lumpinfo
  let f = 0;
  for (i = G.reloadlump; i < G.reloadlump + lumpcount; i++, f++) {
    if (G.lumpcache[i])
      G.lumpcache[i] = null; // Z_Free

    const o = infotableofs + f * 16;
    G.lumpinfo[i].position = dv.getInt32(o, true);
    G.lumpinfo[i].size = dv.getInt32(o + 4, true);
  }
}

//
// W_InitMultipleFiles
// Pass a list of files to use.
// The name searcher looks backwards, so a later file
//  does override all earlier ones.
//
export function W_InitMultipleFiles(filenames: wadfile_t[]): void {
  // open all the files, load headers, and count lumps
  G.numlumps = 0;

  // will be realloced as lumps are added
  G.lumpinfo = [];

  for (const f of filenames)
    W_AddFile(f);

  if (!G.numlumps)
    I_Error('W_InitFiles: no files found');

  // set up caching
  G.lumpcache = new Array<Uint8Array | null>(G.numlumps).fill(null);
}

//
// W_InitFile
// Just initialize from a single file.
//
export function W_InitFile(filename: wadfile_t): void {
  W_InitMultipleFiles([filename]);
}

//
// W_NumLumps
//
export function W_NumLumps(): number {
  return G.numlumps;
}

//
// W_CheckNumForName
// Returns -1 if name not found.
//
export function W_CheckNumForName(name: string): number {
  let name8s: string;

  // make the name into two integers for easy compares
  // strncpy (name8.s,name,8); name8.s[8] = 0;
  const nul = name.indexOf('\0');
  name8s = (nul >= 0 ? name.substring(0, nul) : name).substring(0, 8);

  // case insensitive
  name8s = strupr(name8s);

  // scan backwards so patch lump files take precedence
  let lump_p = G.numlumps;

  while (lump_p-- !== 0) {
    // the two int compares of the 8 name bytes (both NUL padded)
    if (G.lumpinfo[lump_p].name === name8s) {
      return lump_p;
    }
  }

  // TFB. Not found.
  return -1;
}

//
// W_GetNumForName
// Calls W_CheckNumForName, but bombs out if not found.
//
export function W_GetNumForName(name: string): number {
  let i: number;

  i = W_CheckNumForName(name);

  if (i === -1)
    I_Error('W_GetNumForName: %s not found!', name);

  return i;
}

//
// W_LumpLength
// Returns the buffer size needed to load the given lump.
//
export function W_LumpLength(lump: number): number {
  if (lump >= G.numlumps)
    I_Error('W_LumpLength: %i >= numlumps', lump);

  return G.lumpinfo[lump].size;
}

//
// W_ReadLump
// Loads the lump into the given buffer,
//  which must be >= W_LumpLength().
//
export function W_ReadLump(lump: number, dest: Uint8Array): void {
  let c: number;
  let l: lumpinfo_t;
  let handle: Uint8Array | null;

  if (lump >= G.numlumps)
    I_Error('W_ReadLump: %i >= numlumps', lump);

  l = G.lumpinfo[lump];

  if (l.handle === null) {
    // reloadable file, so use open / read / close
    if ((handle = reloadfile) === null)
      I_Error("W_ReadLump: couldn't open %s", G.reloadname);
  } else
    handle = l.handle;

  const h = handle as Uint8Array;
  const src = h.subarray(Math.min(l.position, h.length), Math.min(l.position + l.size, h.length));
  c = src.length;
  dest.set(src.subarray(0, Math.min(c, dest.length)));

  if (c < l.size)
    I_Error('W_ReadLump: only read %i of %i on lump %i', c, l.size, lump);
}

//
// W_CacheLumpNum
// Returns a view of the lump bytes (C: a zone block holding a copy). The tag is ignored (no zone).
//
export function W_CacheLumpNum(lump: number, tag: number): Uint8Array {
  if ((lump >>> 0) >= G.numlumps)
    I_Error('W_CacheLumpNum: %i >= numlumps', lump);

  if (!G.lumpcache[lump]) {
    // read the lump in
    const l: lumpinfo_t = G.lumpinfo[lump];
    const h = l.handle !== null ? l.handle : reloadfile;
    if (h !== null && l.position + l.size <= h.length) {
      // the lump bytes as they are in the file: a view, no copy
      G.lumpcache[lump] = h.subarray(l.position, l.position + l.size);
    } else {
      const ptr = new Uint8Array(W_LumpLength(lump));
      W_ReadLump(lump, ptr);
      G.lumpcache[lump] = ptr;
    }
  } else {
    // Z_ChangeTag (lumpcache[lump],tag);
  }

  return G.lumpcache[lump] as Uint8Array;
}

//
// W_CacheLumpName
//
export function W_CacheLumpName(name: string, tag: number): Uint8Array {
  return W_CacheLumpNum(W_GetNumForName(name), tag);
}

//
// W_Profile
// Writes waddump.txt from zone block tags; there is no zone here.
//
export function W_Profile(): void {
  throw new Error('W_Profile: not ported');
}
