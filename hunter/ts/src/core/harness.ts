// Twin of oracle/oracle.c: runs a demo through the TypeScript core and hashes the state after every tic,
// feeding the same ints in the same order (docs/STATE.md).
import { G } from './state';
import { states } from './data';
import { thinker_t, mobj_t } from './defs';
import { QuitSignal } from './stubs';
import { W_InitMultipleFiles } from './w_wad';
import { R_InitData } from './r_data';
import { R_InitSkyMap } from './r_sky';
import { P_Init } from './p_setup';
import { G_DeferedPlayDemo, G_Ticker } from './g_game';
import { P_MobjThinker } from './p_mobj';
import { T_MoveCeiling } from './p_ceilng';
import { T_VerticalDoor } from './p_doors';
import { T_MoveFloor } from './p_floor';
import { T_PlatRaise } from './p_plats';
import { T_LightFlash, T_StrobeFlash, T_Glow, T_FireFlicker } from './p_lights';

const stateIndex = new Map<any, number>();
states.forEach((s, i) => stateIndex.set(s, i));
const sidx = (s: any): number => (s ? (stateIndex.get(s) ?? -3) : -1);

let h = 0;
export let dumpTic = -1; export let dumpOut: string[] | null = null; let curtic = 0;
export function setDump(tic: number, on: boolean) { dumpTic = tic; dumpOut = on ? [] : null; }
export function setCurtic(t: number) { curtic = t; }
function V(name: string, v: number): void {
  const u = v >>> 0;
  for (let i = 0; i < 4; i++) { h ^= (u >>> (8 * i)) & 0xff; h = Math.imul(h, 16777619) >>> 0; }
  if (dumpOut && curtic === dumpTic) dumpOut.push(`${name} ${v | 0}`);
}
function bool(b: any): number { return b ? 1 : 0; }

let thinkerOrder: Map<thinker_t, number> = new Map();
function mobjindex(m: mobj_t | null): number {
  if (!m) return -1;
  const i = thinkerOrder.get(m);
  return i === undefined ? -2 : i;
}
let secArr: any = null; let secMap = new Map<any, number>();
const sectorindex = (s: any): number => {
  if (!s) return -1;
  if (secArr !== G.sectors) { secArr = G.sectors; secMap = new Map(); G.sectors.forEach((x: any, i: number) => secMap.set(x, i)); }
  return secMap.get(s) ?? -3;
};

function kindof(t: thinker_t): number {
  const f = t.function;
  if (f === -1) return 0;
  if (f === P_MobjThinker) return 1;
  if (f === T_MoveCeiling) return 2;
  if (f === T_VerticalDoor) return 3;
  if (f === T_MoveFloor) return 4;
  if (f === T_PlatRaise) return 5;
  if (f === T_LightFlash) return 6;
  if (f === T_StrobeFlash) return 7;
  if (f === T_Glow) return 8;
  if (f === T_FireFlicker) return 9;
  if (f === null) return 10;
  return 99;
}

export function hashState(): number {
  h = 2166136261;
  V('gametic', G.gametic); V('gamestate', G.gamestate); V('gameaction', G.gameaction);
  V('leveltime', G.leveltime); V('prndindex', G.prndindex);
  V('gameepisode', G.gameepisode); V('gamemap', G.gamemap);
  if (G.gamestate !== 0 /* GS_LEVEL */) return h;
  thinkerOrder = new Map();
  { let i = 0; for (let t = G.thinkercap.next; t !== G.thinkercap; t = t.next, i++) thinkerOrder.set(t, i); }
  for (let i = 0; i < 4; i++) {
    const p = G.players[i];
    if (!G.playeringame[i]) continue;
    V('p.mo', mobjindex(p.mo)); V('p.playerstate', p.playerstate);
    V('p.viewz', p.viewz); V('p.viewheight', p.viewheight); V('p.deltaviewheight', p.deltaviewheight); V('p.bob', p.bob);
    V('p.health', p.health); V('p.armorpoints', p.armorpoints); V('p.armortype', p.armortype);
    for (let j = 0; j < 6; j++) V('p.powers', p.powers[j]);
    for (let j = 0; j < 6; j++) V('p.cards', bool(p.cards[j]));
    V('p.backpack', bool(p.backpack)); V('p.readyweapon', p.readyweapon); V('p.pendingweapon', p.pendingweapon);
    for (let j = 0; j < 9; j++) V('p.weaponowned', bool(p.weaponowned[j]));
    for (let j = 0; j < 4; j++) { V('p.ammo', p.ammo[j]); V('p.maxammo', p.maxammo[j]); }
    V('p.attackdown', bool(p.attackdown)); V('p.usedown', bool(p.usedown)); V('p.refire', p.refire);
    V('p.killcount', p.killcount); V('p.itemcount', p.itemcount); V('p.secretcount', p.secretcount);
    V('p.damagecount', p.damagecount); V('p.bonuscount', p.bonuscount); V('p.attacker', mobjindex(p.attacker));
    V('p.extralight', p.extralight); V('p.fixedcolormap', p.fixedcolormap);
    for (let j = 0; j < 2; j++) { const ps = p.psprites[j]; V('ps.state', sidx(ps.state)); V('ps.tics', ps.tics); V('ps.sx', ps.sx); V('ps.sy', ps.sy); }
  }
  let n = 0;
  for (let t: any = G.thinkercap.next; t !== G.thinkercap; t = t.next) {
    const k = kindof(t); n++;
    V('th.kind', k);
    if (k === 1) {
      const m = t as mobj_t;
      V('m.x', m.x); V('m.y', m.y); V('m.z', m.z); V('m.angle', m.angle | 0);
      V('m.sprite', m.sprite); V('m.frame', m.frame); V('m.floorz', m.floorz); V('m.ceilingz', m.ceilingz);
      V('m.radius', m.radius); V('m.height', m.height);
      V('m.momx', m.momx); V('m.momy', m.momy); V('m.momz', m.momz);
      V('m.type', m.type); V('m.tics', m.tics); V('m.state', sidx(m.state));
      V('m.flags', m.flags); V('m.health', m.health); V('m.movedir', m.movedir); V('m.movecount', m.movecount);
      V('m.target', mobjindex(m.target)); V('m.reactiontime', m.reactiontime); V('m.threshold', m.threshold);
      V('m.player', m.player ? G.players.indexOf(m.player) : -1); V('m.lastlook', m.lastlook);
      V('m.tracer', mobjindex(m.tracer)); V('m.sector', m.subsector ? sectorindex(m.subsector.sector) : -1);
    } else if (k === 2) {
      V('c.type', t.type); V('c.sector', sectorindex(t.sector)); V('c.bottom', t.bottomheight); V('c.top', t.topheight);
      V('c.speed', t.speed); V('c.crush', bool(t.crush)); V('c.direction', t.direction); V('c.tag', t.tag); V('c.olddir', t.olddirection);
    } else if (k === 3) {
      V('d.type', t.type); V('d.sector', sectorindex(t.sector)); V('d.top', t.topheight); V('d.speed', t.speed);
      V('d.direction', t.direction); V('d.topwait', t.topwait); V('d.topcountdown', t.topcountdown);
    } else if (k === 4) {
      V('f.type', t.type); V('f.crush', bool(t.crush)); V('f.sector', sectorindex(t.sector)); V('f.direction', t.direction);
      V('f.newspecial', t.newspecial); V('f.texture', t.texture); V('f.dest', t.floordestheight); V('f.speed', t.speed);
    } else if (k === 5) {
      V('pl.sector', sectorindex(t.sector)); V('pl.speed', t.speed); V('pl.low', t.low); V('pl.high', t.high);
      V('pl.wait', t.wait); V('pl.count', t.count); V('pl.status', t.status); V('pl.oldstatus', t.oldstatus);
      V('pl.crush', bool(t.crush)); V('pl.tag', t.tag); V('pl.type', t.type);
    } else if (k === 6) {
      V('lf.sector', sectorindex(t.sector)); V('lf.count', t.count); V('lf.max', t.maxlight); V('lf.min', t.minlight);
      V('lf.maxtime', t.maxtime); V('lf.mintime', t.mintime);
    } else if (k === 7) {
      V('st.sector', sectorindex(t.sector)); V('st.count', t.count); V('st.min', t.minlight); V('st.max', t.maxlight);
      V('st.dark', t.darktime); V('st.bright', t.brighttime);
    } else if (k === 8) {
      V('gl.sector', sectorindex(t.sector)); V('gl.min', t.minlight); V('gl.max', t.maxlight); V('gl.direction', t.direction);
    } else if (k === 9) {
      V('ff.sector', sectorindex(t.sector)); V('ff.count', t.count); V('ff.max', t.maxlight); V('ff.min', t.minlight);
    }
  }
  V('thinkers', n);
  for (let i = 0; i < G.numsectors; i++) {
    const s = G.sectors[i];
    V('s.floor', s.floorheight); V('s.ceiling', s.ceilingheight); V('s.floorpic', s.floorpic); V('s.ceilingpic', s.ceilingpic);
    V('s.light', s.lightlevel); V('s.special', s.special); V('s.tag', s.tag);
    V('s.soundtraversed', s.soundtraversed); V('s.soundtarget', mobjindex(s.soundtarget)); V('s.specialdata', bool(s.specialdata));
  }
  for (let i = 0; i < G.numlines; i++) { V('l.special', G.lines[i].special); V('l.flags', G.lines[i].flags); }
  for (let i = 0; i < G.numsides; i++) {
    const sd = G.sides[i];
    V('sd.xoff', sd.textureoffset); V('sd.yoff', sd.rowoffset);
    V('sd.top', sd.toptexture); V('sd.bottom', sd.bottomtexture); V('sd.mid', sd.midtexture);
  }
  return h;
}

// Mirrors D_DoomMain's game-core setup (with -config oracle.cfg -playdemo <name>) and the oracle loop.
export function boot(iwad: Uint8Array, demoName: string, demo: Uint8Array): void {
  W_InitMultipleFiles([{ name: 'doom2.wad', data: iwad }, { name: demoName + '.lmp', data: demo }]);
  R_InitData();
  R_InitSkyMap();
  P_Init();
  // D_CheckNetGame, single player
  G.consoleplayer = G.displayplayer = 0;
  G.playeringame[0] = 1;
  G.singledemo = 1;
  G_DeferedPlayDemo(demoName);
}
