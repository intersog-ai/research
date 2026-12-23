// Port of r_data.c (1997 source release, GPLv2). Transliterated; see notes/game.md
// Only the parts the game core reads: texture names and heights, flat numbers, the translation tables.
// Column lookup, composites, sprite lumps and colormaps belong to the renderer and are not ported.
import { G } from './state';
import * as C from './consts';
import { I_Error } from './stubs';
import { W_CacheLumpName, W_CheckNumForName, W_GetNumForName, W_LumpLength } from './w_wad';

// texpatch_t
export class texpatch_t { originx = 0; originy = 0; patch = 0; }
// texture_t: name is the 8 name bytes up to the first NUL
export class texture_t { name = ''; width = 0; height = 0; patchcount = 0; patches: texpatch_t[] = []; }

G.texturewidthmask ??= new Int32Array(0); // int* texturewidthmask (non-static global in r_data.c)

function name8(data: Uint8Array, ofs: number): string {
  let s = '';
  for (let i = 0; i < 8; i++) {
    const c = data[ofs + i];
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}
const dvOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

// Renderer only (column caches): not ported.
export function R_DrawColumnInCache(): void { throw new Error('R_DrawColumnInCache: not ported (renderer)'); }
export function R_GenerateComposite(texnum: number): void { throw new Error('R_GenerateComposite: not ported (renderer)'); }
export function R_GenerateLookup(texnum: number): void { throw new Error('R_GenerateLookup: not ported (renderer)'); }
export function R_GetColumn(tex: number, col: number): never { throw new Error('R_GetColumn: not ported (renderer)'); }

//
// R_InitTextures
// Initializes the texture list
//  with the textures from the world map.
//
export function R_InitTextures(): void {
  let mtexture: number;          // byte offset of the maptexture_t in maptex
  let texture: texture_t;
  let mpatch: number;            // byte offset of the mappatch_t
  let patch: texpatch_t;

  let i: number;
  let j: number;

  let maptex: Uint8Array | null;
  let maptex2: Uint8Array | null;
  let maptex1: Uint8Array;

  let name: string;
  let names: Uint8Array;
  let name_p: number;

  let patchlookup: Int32Array;

  let totalwidth: number;
  let nummappatches: number;
  let offset: number;
  let maxoff: number;
  let maxoff2: number;
  let numtextures1: number;
  let numtextures2: number;

  let directory: number;         // byte offset into maptex

  let temp1: number;
  let temp2: number;
  let temp3: number;

  // Load the patch names from pnames.lmp.
  names = W_CacheLumpName('PNAMES', C.PU_STATIC);
  nummappatches = dvOf(names).getInt32(0, true);
  name_p = 4;
  patchlookup = new Int32Array(nummappatches);

  for (i = 0; i < nummappatches; i++) {
    name = name8(names, name_p + i * 8);
    patchlookup[i] = W_CheckNumForName(name);
  }
  // Z_Free (names);

  // Load the map texture definitions from textures.lmp.
  // The data is contained in one or two lumps,
  //  TEXTURE1 for shareware, plus TEXTURE2 for commercial.
  maptex = maptex1 = W_CacheLumpName('TEXTURE1', C.PU_STATIC);
  numtextures1 = dvOf(maptex).getInt32(0, true);
  maxoff = W_LumpLength(W_GetNumForName('TEXTURE1'));
  directory = 4;

  if (W_CheckNumForName('TEXTURE2') !== -1) {
    maptex2 = W_CacheLumpName('TEXTURE2', C.PU_STATIC);
    numtextures2 = dvOf(maptex2).getInt32(0, true);
    maxoff2 = W_LumpLength(W_GetNumForName('TEXTURE2'));
  } else {
    maptex2 = null;
    numtextures2 = 0;
    maxoff2 = 0;
  }
  G.numtextures = (numtextures1 + numtextures2) | 0;

  G.textures = new Array<texture_t>(G.numtextures);
  G.texturewidthmask = new Int32Array(G.numtextures);
  G.textureheight = new Int32Array(G.numtextures);

  totalwidth = 0;

  //	Really complex printing shit...
  temp1 = W_GetNumForName('S_START');  // P_???????
  temp2 = W_GetNumForName('S_END') - 1;
  temp3 = ((temp2 - temp1 + 63) / 64 | 0) + ((G.numtextures + 63) / 64 | 0);
  void temp3; // only used for the progress printout

  for (i = 0; i < G.numtextures; i++, directory += 4) {
    if (i === numtextures1) {
      // Start looking in second texture file.
      maptex = maptex2;
      maxoff = maxoff2;
      directory = 4;
    }

    const mt = maptex as Uint8Array;
    const dv = dvOf(mt);
    offset = dv.getInt32(directory, true);

    if (offset > maxoff)
      I_Error('R_InitTextures: bad texture directory');

    mtexture = offset;

    texture = G.textures[i] = new texture_t();

    // maptexture_t: name[8] @0, masked @8, width @12, height @14, columndirectory @16, patchcount @20, patches @22
    texture.width = dv.getInt16(mtexture + 12, true);
    texture.height = dv.getInt16(mtexture + 14, true);
    texture.patchcount = dv.getInt16(mtexture + 20, true);

    texture.name = name8(mt, mtexture);
    mpatch = mtexture + 22;

    for (j = 0; j < texture.patchcount; j++, mpatch += 10) {
      patch = new texpatch_t();
      texture.patches.push(patch);
      patch.originx = dv.getInt16(mpatch, true);
      patch.originy = dv.getInt16(mpatch + 2, true);
      patch.patch = patchlookup[dv.getInt16(mpatch + 4, true)];
      if (patch.patch === -1) {
        I_Error('R_InitTextures: Missing patch in texture %s', texture.name);
      }
    }
    // texturecolumnlump[i], texturecolumnofs[i]: renderer, not allocated

    j = 1;
    while (j * 2 <= texture.width)
      j <<= 1;

    G.texturewidthmask[i] = j - 1;
    G.textureheight[i] = texture.height << C.FRACBITS;

    totalwidth += texture.width;
  }

  // Z_Free (maptex1); Z_Free (maptex2);

  // Precalculate whatever possible.
  // R_GenerateLookup (i) for each texture: renderer, skipped.

  // Create translation table for global animation.
  G.texturetranslation = new Int32Array(G.numtextures + 1);

  for (i = 0; i < G.numtextures; i++)
    G.texturetranslation[i] = i;
}

//
// R_InitFlats
//
export function R_InitFlats(): void {
  let i: number;

  G.firstflat = W_GetNumForName('F_START') + 1;
  G.lastflat = W_GetNumForName('F_END') - 1;
  G.numflats = G.lastflat - G.firstflat + 1;

  // Create translation table for global animation.
  G.flattranslation = new Int32Array(G.numflats + 1);

  for (i = 0; i < G.numflats; i++)
    G.flattranslation[i] = i;
}

// Renderer only: not ported.
export function R_InitSpriteLumps(): void { throw new Error('R_InitSpriteLumps: not ported (renderer)'); }
export function R_InitColormaps(): void { throw new Error('R_InitColormaps: not ported (renderer)'); }

//
// R_InitData
// Locates all the lumps
//  that will be used by all views
// Must be called after W_Init.
//
export function R_InitData(): void {
  R_InitTextures();
  R_InitFlats();
  // R_InitSpriteLumps (); R_InitColormaps (); renderer only, skipped
}

//
// R_FlatNumForName
// Retrieval, get a flat number for a flat name.
//
export function R_FlatNumForName(name: string): number {
  let i: number;

  i = W_CheckNumForName(name);

  if (i === -1) {
    I_Error('R_FlatNumForName: %s not found', name.substring(0, 8));
  }
  return i - G.firstflat;
}

// strncasecmp (a, b, 8) == 0, with C tolower (ASCII only)
function strncaseeq8(a: string, b: string): boolean {
  for (let k = 0; k < 8; k++) {
    let x = k < a.length ? a.charCodeAt(k) : 0;
    let y = k < b.length ? b.charCodeAt(k) : 0;
    if (x >= 65 && x <= 90) x += 32;
    if (y >= 65 && y <= 90) y += 32;
    if (x !== y) return false;
    if (x === 0) return true;
  }
  return true;
}

//
// R_CheckTextureNumForName
// Check whether texture is available.
// Filter out NoTexture indicator.
//
export function R_CheckTextureNumForName(name: string): number {
  let i: number;

  // "NoTexture" marker.
  if (name[0] === '-')
    return 0;

  for (i = 0; i < G.numtextures; i++)
    if (strncaseeq8(G.textures[i].name, name))
      return i;

  return -1;
}

//
// R_TextureNumForName
// Calls R_CheckTextureNumForName,
//  aborts with error message.
//
export function R_TextureNumForName(name: string): number {
  let i: number;

  i = R_CheckTextureNumForName(name);

  if (i === -1) {
    I_Error('R_TextureNumForName: %s not found', name);
  }
  return i;
}

//
// R_PrecacheLevel
// Preloads graphics only (no game state). The stub in stubs.ts is what p_setup calls.
//
export { R_PrecacheLevel } from './stubs';
