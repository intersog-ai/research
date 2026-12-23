// Every non-static file-scope global of the ported C files lives here, with its C initial value.
// Read and write G.<name>. Do not keep module-level copies of these. Statics local to one file stay in that module.
import { thinker_t, player_t, mapthing_t, divline_t, intercept_t, mobj_t, line_t, sector_t, vertex_t, seg_t, subsector_t, node_t, side_t } from './defs';

const thinkercap = new thinker_t();
thinkercap.prev = thinkercap; thinkercap.next = thinkercap;

export const G: any = {
  // m_random.c
  rndindex: 0, prndindex: 0,
  // doomstat.c / d_main.c (game flags)
  gamemode: 2 /* commercial: the oracle loads doom2.wad (Freedoom phase 2) */, gamemission: 0, language: 0, modifiedgame: 0,
  nomonsters: 0, respawnparm: 0, fastparm: 0, devparm: 0,
  startskill: 0, startepisode: 0, startmap: 0, advancedemo: 0,
  // g_game.c
  gameaction: 0, gamestate: 0, gameskill: 0, respawnmonsters: 0, gameepisode: 0, gamemap: 0,
  paused: 0, sendpause: 0, sendsave: 0, usergame: 0, timingdemo: 0, nodrawers: 0, noblit: 0, starttime: 0, viewactive: 0,
  deathmatch: 0, netgame: 0, playeringame: new Int32Array(4),
  players: [new player_t(), new player_t(), new player_t(), new player_t()],
  consoleplayer: 0, displayplayer: 0, gametic: 0, levelstarttic: 0,
  totalkills: 0, totalitems: 0, totalsecret: 0,
  demoname: '', demorecording: 0, demoplayback: 0, netdemo: 0,
  demobuffer: null as Uint8Array | null, demo_p: 0 /* index into demobuffer */, demoend: 0,
  singledemo: 0, precache: 1, wminfo: {} as any, secretexit: 0,
  bodyque: new Array<mobj_t | null>(32).fill(null), bodyqueslot: 0,
  defdemoname: '', d_skill: 0, d_episode: 0, d_map: 0,
  // p_tick.c
  leveltime: 0, thinkercap,
  // p_setup.c
  numvertexes: 0, vertexes: [] as vertex_t[], numsegs: 0, segs: [] as seg_t[],
  numsectors: 0, sectors: [] as sector_t[], numsubsectors: 0, subsectors: [] as subsector_t[],
  numnodes: 0, nodes: [] as node_t[], numlines: 0, lines: [] as line_t[], numsides: 0, sides: [] as side_t[],
  blockmaplump: null as Int16Array | null, blockmap: 0 /* offset into blockmaplump (C: blockmaplump+4) */,
  bmapwidth: 0, bmapheight: 0, bmaporgx: 0, bmaporgy: 0,
  blocklinks: [] as (mobj_t | null)[], rejectmatrix: null as Uint8Array | null,
  deathmatchstarts: Array.from({ length: 10 }, () => new mapthing_t()), deathmatch_p: 0,
  playerstarts: Array.from({ length: 4 }, () => new mapthing_t()),
  // p_map.c
  tmbbox: new Int32Array(4), tmthing: null as mobj_t | null, tmflags: 0, tmx: 0, tmy: 0,
  floatok: 0, tmfloorz: 0, tmceilingz: 0, tmdropoffz: 0, ceilingline: null as line_t | null,
  spechit: new Array<line_t | null>(8).fill(null), numspechit: 0,
  spechitStrict: false,
  hunterSlots: new Set<number>(),
  mobHook: null as null | { goal: (m: mobj_t) => { x: number; y: number } | null; hold: (m: mobj_t) => boolean }, spechitOverflows: 0, onSpechitOverflow: null as null | ((n: number, ld: line_t) => void),
  bestslidefrac: 0, secondslidefrac: 0, bestslideline: null as line_t | null, secondslideline: null as line_t | null,
  slidemo: null as mobj_t | null, tmxmove: 0, tmymove: 0,
  linetarget: null as mobj_t | null, shootthing: null as mobj_t | null, shootz: 0, la_damage: 0, attackrange: 0, aimslope: 0,
  usething: null as mobj_t | null, bombsource: null as mobj_t | null, bombspot: null as mobj_t | null, bombdamage: 0,
  crushchange: 0, nofit: 0,
  // p_maputl.c
  opentop: 0, openbottom: 0, openrange: 0, lowfloor: 0,
  intercepts: Array.from({ length: 128 }, () => new intercept_t()), intercept_p: 0 /* index into intercepts */,
  trace: new divline_t(), earlyout: 0, ptflags: 0,
  // p_sight.c
  sightzstart: 0, topslope: 0, bottomslope: 0, strace: new divline_t(), t2x: 0, t2y: 0, sightcounts: new Int32Array(2),
  // p_enemy.c
  soundtarget: null as mobj_t | null, corpsehit: null as mobj_t | null, vileobj: null as mobj_t | null, viletryx: 0, viletryy: 0,
  braintargets: new Array<mobj_t | null>(32).fill(null), numbraintargets: 0, braintargeton: 0,
  // p_mobj.c
  itemrespawnque: Array.from({ length: 128 }, () => new mapthing_t()), itemrespawntime: new Int32Array(128), iquehead: 0, iquetail: 0,
  // p_pspr.c
  swingx: 0, swingy: 0, bulletslope: 0,
  // p_user.c
  onground: 0,
  // p_ceilng.c / p_plats.c
  activeceilings: new Array<any>(30).fill(null), activeplats: new Array<any>(30).fill(null),
  // p_spec.c
  levelTimer: 0, levelTimeCount: 0, numlinespecials: 0, linespeciallist: new Array<line_t | null>(64).fill(null),
  anims: [] as any[], lastanim: 0,
  // p_switch.c
  switchlist: new Int32Array(100), numswitches: 0, buttonlist: [] as any[],
  // r_data.c (only what the game core reads)
  numtextures: 0, textures: [] as any[], textureheight: new Int32Array(0), texturetranslation: new Int32Array(0),
  numflats: 0, firstflat: 0, lastflat: 0, flattranslation: new Int32Array(0),
  // r_sky.c
  skyflatnum: 0, skytexture: 0,
  // r_main.c
  validcount: 1,
  // w_wad.c
  lumpinfo: [] as { name: string; position: number; size: number }[], numlumps: 0, wad: null as Uint8Array | null,
};
