// Shared types for the TypeScript transliteration of the 1997 game core (GPLv2).
// Field names match the C structs exactly. C pointers become object references (or null).
// C `state_t*` becomes a `state_t` object from data.ts (states[n]); NULL becomes null.
import type { state_t, mobjinfo_t } from './data';

// thinker_t: C keeps an action function pointer; -1 marks a removed thinker (P_RemoveThinker).
export type ThinkFn = ((t: any) => void) | null | -1;
export class thinker_t {
  prev: thinker_t = null as any;
  next: thinker_t = null as any;
  function: ThinkFn = null;
}

export class vertex_t { x = 0; y = 0; }
export class degenmobj_t { x = 0; y = 0; z = 0; }

export class sector_t {
  floorheight = 0; ceilingheight = 0;
  floorpic = 0; ceilingpic = 0;          // short
  lightlevel = 0; special = 0; tag = 0;   // short
  soundtraversed = 0;
  soundtarget: mobj_t | null = null;
  blockbox = new Int32Array(4);
  soundorg = new degenmobj_t();
  validcount = 0;
  thinglist: mobj_t | null = null;
  specialdata: thinker_t | null = null;  // void*: a ceiling, door, floor or plat thinker
  linecount = 0;
  lines: line_t[] = [];
}

export class side_t {
  textureoffset = 0; rowoffset = 0;
  toptexture = 0; bottomtexture = 0; midtexture = 0; // short
  sector: sector_t = null as any;
}

export class line_t {
  v1: vertex_t = null as any; v2: vertex_t = null as any;
  dx = 0; dy = 0;
  flags = 0; special = 0; tag = 0;        // short
  sidenum = new Int16Array(2);            // short sidenum[2]; -1 means no side
  bbox = new Int32Array(4);
  slopetype = 0;
  frontsector: sector_t | null = null;
  backsector: sector_t | null = null;
  validcount = 0;
  specialdata: any = null;
}

export class subsector_t { sector: sector_t = null as any; numlines = 0; firstline = 0; }

export class seg_t {
  v1: vertex_t = null as any; v2: vertex_t = null as any;
  offset = 0; angle = 0;                  // angle is angle_t (unsigned)
  sidedef: side_t = null as any; linedef: line_t = null as any;
  frontsector: sector_t = null as any; backsector: sector_t | null = null;
}

export class node_t {
  x = 0; y = 0; dx = 0; dy = 0;
  bbox = [new Int32Array(4), new Int32Array(4)];
  children = new Uint16Array(2);
}

export class mapthing_t { x = 0; y = 0; angle = 0; type = 0; options = 0; } // all short

export class ticcmd_t {
  forwardmove = 0;  // signed char
  sidemove = 0;     // signed char
  angleturn = 0;    // short
  consistancy = 0;  // short
  chatchar = 0;     // byte
  buttons = 0;      // byte
}

export class pspdef_t { state: state_t | null = null; tics = 0; sx = 0; sy = 0; }

export class mobj_t extends thinker_t {
  x = 0; y = 0; z = 0;
  snext: mobj_t | null = null; sprev: mobj_t | null = null;
  angle = 0;                              // angle_t, keep as unsigned (>>> 0)
  sprite = 0; frame = 0;
  bnext: mobj_t | null = null; bprev: mobj_t | null = null;
  subsector: subsector_t = null as any;
  floorz = 0; ceilingz = 0; radius = 0; height = 0;
  momx = 0; momy = 0; momz = 0;
  validcount = 0;
  type = 0;
  info: mobjinfo_t = null as any;
  tics = 0;
  state: state_t = null as any;
  flags = 0; health = 0;
  movedir = 0; movecount = 0;
  target: mobj_t | null = null;
  reactiontime = 0; threshold = 0;
  player: player_t | null = null;
  lastlook = 0;
  spawnpoint = new mapthing_t();
  tracer: mobj_t | null = null;
}

export class player_t {
  mo: mobj_t | null = null;
  playerstate = 0;
  cmd = new ticcmd_t();
  viewz = 0; viewheight = 0; deltaviewheight = 0; bob = 0;
  health = 0; armorpoints = 0; armortype = 0;
  powers = new Int32Array(6);             // NUMPOWERS
  cards = new Int32Array(6);              // NUMCARDS, boolean
  backpack = 0;
  frags = new Int32Array(4);
  readyweapon = 0; pendingweapon = 0;
  weaponowned = new Int32Array(9);        // NUMWEAPONS, boolean
  ammo = new Int32Array(4); maxammo = new Int32Array(4);
  attackdown = 0; usedown = 0; cheats = 0; refire = 0;
  killcount = 0; itemcount = 0; secretcount = 0;
  message: string | null = null;
  damagecount = 0; bonuscount = 0;
  attacker: mobj_t | null = null;
  extralight = 0; fixedcolormap = 0; colormap = 0;
  psprites = [new pspdef_t(), new pspdef_t()]; // NUMPSPRITES
  didsecret = 0;
}

// Sector special thinkers (p_spec.h). Each extends thinker_t, as the C structs start with a thinker_t.
export class ceiling_t extends thinker_t { type = 0; sector: sector_t = null as any; bottomheight = 0; topheight = 0; speed = 0; crush = 0; direction = 0; tag = 0; olddirection = 0; }
export class vldoor_t extends thinker_t { type = 0; sector: sector_t = null as any; topheight = 0; speed = 0; direction = 0; topwait = 0; topcountdown = 0; }
export class floormove_t extends thinker_t { type = 0; crush = 0; sector: sector_t = null as any; direction = 0; newspecial = 0; texture = 0; floordestheight = 0; speed = 0; }
export class plat_t extends thinker_t { sector: sector_t = null as any; speed = 0; low = 0; high = 0; wait = 0; count = 0; status = 0; oldstatus = 0; crush = 0; tag = 0; type = 0; }
export class lightflash_t extends thinker_t { sector: sector_t = null as any; count = 0; maxlight = 0; minlight = 0; maxtime = 0; mintime = 0; }
export class strobe_t extends thinker_t { sector: sector_t = null as any; count = 0; minlight = 0; maxlight = 0; darktime = 0; brighttime = 0; }
export class glow_t extends thinker_t { sector: sector_t = null as any; minlight = 0; maxlight = 0; direction = 0; }
export class fireflicker_t extends thinker_t { sector: sector_t = null as any; count = 0; maxlight = 0; minlight = 0; }

// p_local.h
export class divline_t { x = 0; y = 0; dx = 0; dy = 0; }
export class intercept_t { frac = 0; isaline = 0; d: { thing: mobj_t | null; line: line_t | null } = { thing: null, line: null }; }
