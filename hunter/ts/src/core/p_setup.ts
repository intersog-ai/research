// Port of p_setup.c (1997 source release, GPLv2). Transliterated; see notes/game.md
import { G } from './state';
import * as C from './consts';
import { FixedDiv, idiv } from './cint';
import { vertex_t, seg_t, subsector_t, sector_t, node_t, mapthing_t, line_t, side_t } from './defs';
import { I_Error, S_Start, R_PrecacheLevel } from './stubs';
import { W_CacheLumpNum, W_GetNumForName, W_LumpLength, W_Reload } from './w_wad';
import { R_FlatNumForName, R_TextureNumForName } from './r_data';
import { M_ClearBox, M_AddToBox } from './m_bbox';
import { P_InitThinkers } from './p_tick';
import { P_SpawnMapThing } from './p_mobj';
import { P_SpawnSpecials, P_InitPicAnims } from './p_spec';
import { P_InitSwitchList } from './p_switch';
import { G_DeathMatchSpawnPlayer } from './g_game';

// Map lump records (doomdata.h), all little-endian shorts.
const sizeof_mapvertex_t = 4;
const sizeof_mapseg_t = 12;
const sizeof_mapsubsector_t = 4;
const sizeof_mapsector_t = 26;
const sizeof_mapnode_t = 28;
const sizeof_mapthing_t = 10;
const sizeof_maplinedef_t = 14;
const sizeof_mapsidedef_t = 30;

const dvOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
// char name[8] from a lump, up to the first NUL (the C passes the 8 bytes; every callee strncpy's 8)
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
// P_LoadVertexes
//
export function P_LoadVertexes(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let ml: number;
  let li: vertex_t;

  // Determine number of lumps:
  //  total lump length / vertex record length.
  G.numvertexes = idiv(W_LumpLength(lump), sizeof_mapvertex_t);

  // Allocate zone memory for buffer.
  G.vertexes = new Array<vertex_t>(G.numvertexes);

  // Load data into cache.
  data = W_CacheLumpNum(lump, C.PU_STATIC);
  const dv = dvOf(data);

  ml = 0;

  // Copy and convert vertex coordinates,
  // internal representation as fixed.
  for (i = 0; i < G.numvertexes; i++, ml += sizeof_mapvertex_t) {
    li = G.vertexes[i] = new vertex_t();
    li.x = dv.getInt16(ml, true) << C.FRACBITS;
    li.y = dv.getInt16(ml + 2, true) << C.FRACBITS;
  }

  // Free buffer memory.
  // Z_Free (data);
}

//
// P_LoadSegs
//
export function P_LoadSegs(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let ml: number;
  let li: seg_t;
  let ldef: line_t;
  let linedef: number;
  let side: number;

  G.numsegs = idiv(W_LumpLength(lump), sizeof_mapseg_t);
  G.segs = new Array<seg_t>(G.numsegs);
  data = W_CacheLumpNum(lump, C.PU_STATIC);
  const dv = dvOf(data);

  ml = 0;
  for (i = 0; i < G.numsegs; i++, ml += sizeof_mapseg_t) {
    li = G.segs[i] = new seg_t();
    li.v1 = G.vertexes[dv.getInt16(ml, true)];
    li.v2 = G.vertexes[dv.getInt16(ml + 2, true)];

    li.angle = (dv.getInt16(ml + 4, true) << 16) >>> 0;   // angle_t
    li.offset = dv.getInt16(ml + 10, true) << 16;
    linedef = dv.getInt16(ml + 6, true);
    ldef = G.lines[linedef];
    li.linedef = ldef;
    side = dv.getInt16(ml + 8, true);
    li.sidedef = G.sides[ldef.sidenum[side]];
    li.frontsector = G.sides[ldef.sidenum[side]].sector;
    if (ldef.flags & C.ML_TWOSIDED)
      li.backsector = G.sides[ldef.sidenum[side ^ 1]].sector;
    else
      li.backsector = null;
  }

  // Z_Free (data);
}

//
// P_LoadSubsectors
//
export function P_LoadSubsectors(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let ms: number;
  let ss: subsector_t;

  G.numsubsectors = idiv(W_LumpLength(lump), sizeof_mapsubsector_t);
  G.subsectors = new Array<subsector_t>(G.numsubsectors);
  data = W_CacheLumpNum(lump, C.PU_STATIC);
  const dv = dvOf(data);

  ms = 0;
  // memset (subsectors,0, ...): new objects start zeroed

  for (i = 0; i < G.numsubsectors; i++, ms += sizeof_mapsubsector_t) {
    ss = G.subsectors[i] = new subsector_t();
    ss.numlines = dv.getInt16(ms, true);
    ss.firstline = dv.getInt16(ms + 2, true);
  }

  // Z_Free (data);
}

//
// P_LoadSectors
//
export function P_LoadSectors(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let ms: number;
  let ss: sector_t;

  G.numsectors = idiv(W_LumpLength(lump), sizeof_mapsector_t);
  G.sectors = new Array<sector_t>(G.numsectors);
  // memset (sectors, 0, ...): new objects start zeroed
  data = W_CacheLumpNum(lump, C.PU_STATIC);
  const dv = dvOf(data);

  ms = 0;
  for (i = 0; i < G.numsectors; i++, ms += sizeof_mapsector_t) {
    ss = G.sectors[i] = new sector_t();
    ss.floorheight = dv.getInt16(ms, true) << C.FRACBITS;
    ss.ceilingheight = dv.getInt16(ms + 2, true) << C.FRACBITS;
    ss.floorpic = (R_FlatNumForName(name8(data, ms + 4)) << 16) >> 16;     // short
    ss.ceilingpic = (R_FlatNumForName(name8(data, ms + 12)) << 16) >> 16; // short
    ss.lightlevel = dv.getInt16(ms + 20, true);
    ss.special = dv.getInt16(ms + 22, true);
    ss.tag = dv.getInt16(ms + 24, true);
    ss.thinglist = null;
  }

  // Z_Free (data);
}

//
// P_LoadNodes
//
export function P_LoadNodes(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let j: number;
  let k: number;
  let mn: number;
  let no: node_t;

  G.numnodes = idiv(W_LumpLength(lump), sizeof_mapnode_t);
  G.nodes = new Array<node_t>(G.numnodes);
  data = W_CacheLumpNum(lump, C.PU_STATIC);
  const dv = dvOf(data);

  mn = 0;

  for (i = 0; i < G.numnodes; i++, mn += sizeof_mapnode_t) {
    no = G.nodes[i] = new node_t();
    no.x = dv.getInt16(mn, true) << C.FRACBITS;
    no.y = dv.getInt16(mn + 2, true) << C.FRACBITS;
    no.dx = dv.getInt16(mn + 4, true) << C.FRACBITS;
    no.dy = dv.getInt16(mn + 6, true) << C.FRACBITS;
    for (j = 0; j < 2; j++) {
      no.children[j] = dv.getUint16(mn + 24 + j * 2, true);
      for (k = 0; k < 4; k++)
        no.bbox[j][k] = dv.getInt16(mn + 8 + (j * 4 + k) * 2, true) << C.FRACBITS;
    }
  }

  // Z_Free (data);
}

//
// P_LoadThings
//
export function P_LoadThings(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let mt: mapthing_t;
  let numthings: number;
  let spawn: boolean;

  data = W_CacheLumpNum(lump, C.PU_STATIC);
  numthings = idiv(W_LumpLength(lump), sizeof_mapthing_t);
  const dv = dvOf(data);

  for (i = 0; i < numthings; i++) {
    const o = i * sizeof_mapthing_t;
    spawn = true;

    // Do not spawn cool, new monsters if !commercial
    if (G.gamemode !== C.commercial) {
      switch (dv.getInt16(o + 6, true)) {
        case 68:	// Arachnotron
        case 64:	// Archvile
        case 88:	// Boss Brain
        case 89:	// Boss Shooter
        case 69:	// Hell Knight
        case 67:	// Mancubus
        case 71:	// Pain Elemental
        case 65:	// Former Human Commando
        case 66:	// Revenant
        case 84:	// Wolf SS
          spawn = false;
          break;
      }
    }
    if (spawn === false)
      break;   // C bug kept: break, not continue (stops loading all later things)

    // Do spawn all other stuff.
    // (C points mt into the lump; a fresh mapthing_t holds the same five shorts)
    mt = new mapthing_t();
    mt.x = dv.getInt16(o, true);
    mt.y = dv.getInt16(o + 2, true);
    mt.angle = dv.getInt16(o + 4, true);
    mt.type = dv.getInt16(o + 6, true);
    mt.options = dv.getInt16(o + 8, true);

    P_SpawnMapThing(mt);
  }

  // Z_Free (data);
}

//
// P_LoadLineDefs
// Also counts secret lines for intermissions.
//
export function P_LoadLineDefs(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let mld: number;
  let ld: line_t;
  let v1: vertex_t;
  let v2: vertex_t;

  G.numlines = idiv(W_LumpLength(lump), sizeof_maplinedef_t);
  G.lines = new Array<line_t>(G.numlines);
  // memset (lines, 0, ...): new objects start zeroed
  data = W_CacheLumpNum(lump, C.PU_STATIC);
  const dv = dvOf(data);

  mld = 0;
  for (i = 0; i < G.numlines; i++, mld += sizeof_maplinedef_t) {
    ld = G.lines[i] = new line_t();
    ld.flags = dv.getInt16(mld + 4, true);
    ld.special = dv.getInt16(mld + 6, true);
    ld.tag = dv.getInt16(mld + 8, true);
    v1 = ld.v1 = G.vertexes[dv.getInt16(mld, true)];
    v2 = ld.v2 = G.vertexes[dv.getInt16(mld + 2, true)];
    ld.dx = (v2.x - v1.x) | 0;
    ld.dy = (v2.y - v1.y) | 0;

    if (!ld.dx)
      ld.slopetype = C.ST_VERTICAL;
    else if (!ld.dy)
      ld.slopetype = C.ST_HORIZONTAL;
    else {
      if (FixedDiv(ld.dy, ld.dx) > 0)
        ld.slopetype = C.ST_POSITIVE;
      else
        ld.slopetype = C.ST_NEGATIVE;
    }

    if (v1.x < v2.x) {
      ld.bbox[C.BOXLEFT] = v1.x;
      ld.bbox[C.BOXRIGHT] = v2.x;
    } else {
      ld.bbox[C.BOXLEFT] = v2.x;
      ld.bbox[C.BOXRIGHT] = v1.x;
    }

    if (v1.y < v2.y) {
      ld.bbox[C.BOXBOTTOM] = v1.y;
      ld.bbox[C.BOXTOP] = v2.y;
    } else {
      ld.bbox[C.BOXBOTTOM] = v2.y;
      ld.bbox[C.BOXTOP] = v1.y;
    }

    ld.sidenum[0] = dv.getInt16(mld + 10, true);
    ld.sidenum[1] = dv.getInt16(mld + 12, true);

    if (ld.sidenum[0] !== -1)
      ld.frontsector = G.sides[ld.sidenum[0]].sector;
    else
      ld.frontsector = null;

    if (ld.sidenum[1] !== -1)
      ld.backsector = G.sides[ld.sidenum[1]].sector;
    else
      ld.backsector = null;
  }

  // Z_Free (data);
}

//
// P_LoadSideDefs
//
export function P_LoadSideDefs(lump: number): void {
  let data: Uint8Array;
  let i: number;
  let msd: number;
  let sd: side_t;

  G.numsides = idiv(W_LumpLength(lump), sizeof_mapsidedef_t);
  G.sides = new Array<side_t>(G.numsides);
  // memset (sides, 0, ...): new objects start zeroed
  data = W_CacheLumpNum(lump, C.PU_STATIC);
  const dv = dvOf(data);

  msd = 0;
  for (i = 0; i < G.numsides; i++, msd += sizeof_mapsidedef_t) {
    sd = G.sides[i] = new side_t();
    sd.textureoffset = dv.getInt16(msd, true) << C.FRACBITS;
    sd.rowoffset = dv.getInt16(msd + 2, true) << C.FRACBITS;
    sd.toptexture = (R_TextureNumForName(name8(data, msd + 4)) << 16) >> 16;     // short
    sd.bottomtexture = (R_TextureNumForName(name8(data, msd + 12)) << 16) >> 16; // short
    sd.midtexture = (R_TextureNumForName(name8(data, msd + 20)) << 16) >> 16;    // short
    sd.sector = G.sectors[dv.getInt16(msd + 28, true)];
  }

  // Z_Free (data);
}

//
// P_LoadBlockMap
//
export function P_LoadBlockMap(lump: number): void {
  let i: number;
  let count: number;

  const data = W_CacheLumpNum(lump, C.PU_LEVEL);
  const dv = dvOf(data);
  count = idiv(W_LumpLength(lump), 2);
  // short* over the lump (a copy: the lump may start at an odd file offset)
  G.blockmaplump = new Int16Array(count);
  G.blockmap = 4;   // blockmap = blockmaplump+4

  for (i = 0; i < count; i++)
    G.blockmaplump[i] = dv.getInt16(i * 2, true);

  G.bmaporgx = G.blockmaplump[0] << C.FRACBITS;
  G.bmaporgy = G.blockmaplump[1] << C.FRACBITS;
  G.bmapwidth = G.blockmaplump[2];
  G.bmapheight = G.blockmaplump[3];

  // clear out mobj chains
  count = G.bmapwidth * G.bmapheight;
  G.blocklinks = new Array(count).fill(null);
}

//
// P_GroupLines
// Builds sector line lists and subsector sector numbers.
// Finds block bounding boxes for sectors.
//
export function P_GroupLines(): void {
  let linebuffer: line_t[];
  let i: number;
  let j: number;
  let total: number;
  let li: line_t;
  let sector: sector_t;
  let ss: subsector_t;
  let seg: seg_t;
  const bbox = new Int32Array(4);
  let block: number;

  // look up sector number for each subsector
  for (i = 0; i < G.numsubsectors; i++) {
    ss = G.subsectors[i];
    seg = G.segs[ss.firstline];
    ss.sector = seg.sidedef.sector;
  }

  // count number of lines in each sector
  total = 0;
  for (i = 0; i < G.numlines; i++) {
    li = G.lines[i];
    total++;
    (li.frontsector as sector_t).linecount++;

    if (li.backsector && li.backsector !== li.frontsector) {
      li.backsector.linecount++;
      total++;
    }
  }

  // build line tables for each sector
  // (C: one buffer of total pointers, each sector->lines points into it; here each sector gets its own array)
  linebuffer = new Array<line_t>(total);
  let lb = 0;
  for (i = 0; i < G.numsectors; i++) {
    sector = G.sectors[i];
    M_ClearBox(bbox);
    const start = lb;
    sector.lines = [];
    for (j = 0; j < G.numlines; j++) {
      li = G.lines[j];
      if (li.frontsector === sector || li.backsector === sector) {
        linebuffer[lb++] = li;
        sector.lines.push(li);
        M_AddToBox(bbox, li.v1.x, li.v1.y);
        M_AddToBox(bbox, li.v2.x, li.v2.y);
      }
    }
    if (lb - start !== sector.linecount)
      I_Error('P_GroupLines: miscounted');

    // set the degenmobj_t to the middle of the bounding box
    sector.soundorg.x = idiv((bbox[C.BOXRIGHT] + bbox[C.BOXLEFT]) | 0, 2);
    sector.soundorg.y = idiv((bbox[C.BOXTOP] + bbox[C.BOXBOTTOM]) | 0, 2);

    // adjust bounding box to map blocks
    block = (bbox[C.BOXTOP] - G.bmaporgy + C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
    block = block >= G.bmapheight ? G.bmapheight - 1 : block;
    sector.blockbox[C.BOXTOP] = block;

    block = (bbox[C.BOXBOTTOM] - G.bmaporgy - C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
    block = block < 0 ? 0 : block;
    sector.blockbox[C.BOXBOTTOM] = block;

    block = (bbox[C.BOXRIGHT] - G.bmaporgx + C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
    block = block >= G.bmapwidth ? G.bmapwidth - 1 : block;
    sector.blockbox[C.BOXRIGHT] = block;

    block = (bbox[C.BOXLEFT] - G.bmaporgx - C.MAXRADIUS) >> C.MAPBLOCKSHIFT;
    block = block < 0 ? 0 : block;
    sector.blockbox[C.BOXLEFT] = block;
  }
}

//
// P_SetupLevel
//
export function P_SetupLevel(episode: number, map: number, playermask: number, skill: number): void {
  let i: number;
  let lumpname: string;
  let lumpnum: number;

  G.totalkills = G.totalitems = G.totalsecret = G.wminfo.maxfrags = 0;
  G.wminfo.partime = 180;
  for (i = 0; i < C.MAXPLAYERS; i++) {
    G.players[i].killcount = G.players[i].secretcount
      = G.players[i].itemcount = 0;
  }

  // Initial height of PointOfView
  // will be set by player think.
  G.players[G.consoleplayer].viewz = 1;

  // Make sure all sounds are stopped before Z_FreeTags.
  S_Start();

  // Z_FreeTags (PU_LEVEL, PU_PURGELEVEL-1); (no zone)

  // UNUSED W_Profile ();
  P_InitThinkers();

  // if working with a devlopment map, reload it
  W_Reload();

  // find map name
  if (G.gamemode === C.commercial) {
    if (map < 10)
      lumpname = 'map0' + map;
    else
      lumpname = 'map' + map;
  } else {
    lumpname = 'E' + String.fromCharCode(48 + episode) + 'M' + String.fromCharCode(48 + map);
  }

  lumpnum = W_GetNumForName(lumpname);

  G.leveltime = 0;

  // note: most of this ordering is important
  P_LoadBlockMap(lumpnum + C.ML_BLOCKMAP);
  P_LoadVertexes(lumpnum + C.ML_VERTEXES);
  P_LoadSectors(lumpnum + C.ML_SECTORS);
  P_LoadSideDefs(lumpnum + C.ML_SIDEDEFS);

  P_LoadLineDefs(lumpnum + C.ML_LINEDEFS);
  P_LoadSubsectors(lumpnum + C.ML_SSECTORS);
  P_LoadNodes(lumpnum + C.ML_NODES);
  P_LoadSegs(lumpnum + C.ML_SEGS);

  G.rejectmatrix = W_CacheLumpNum(lumpnum + C.ML_REJECT, C.PU_LEVEL);
  P_GroupLines();

  G.bodyqueslot = 0;
  G.deathmatch_p = 0;   // deathmatch_p = deathmatchstarts
  P_LoadThings(lumpnum + C.ML_THINGS);

  // if deathmatch, randomly spawn the active players
  if (G.deathmatch) {
    for (i = 0; i < C.MAXPLAYERS; i++)
      if (G.playeringame[i]) {
        G.players[i].mo = null;
        G_DeathMatchSpawnPlayer(i);
      }
  }

  // clear special respawning que
  G.iquehead = G.iquetail = 0;

  // set up world state
  P_SpawnSpecials();

  // build subsector connect matrix
  //	UNUSED P_ConnectSubsectors ();

  // preload graphics
  if (G.precache)
    R_PrecacheLevel();
}

//
// P_Init
//
export function P_Init(): void {
  P_InitSwitchList();
  P_InitPicAnims();
  // R_InitSprites (sprnames); renderer only (sprite frame tables), skipped
}
