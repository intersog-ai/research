// One 3D round: a person against the monsters and Claude's hunter(s). First to `goal` hunter kills wins; you have one life.
import { fits } from '../../../ts/src/core/modern';
import { C } from '../../../ai/adapter';
import { makeHunters, DEFAULT_SKILL, DEFAULT_PLAN } from '../../../ai/hunter';
import makeSquad from '../../../ai/squad.cjs';
import { SND } from '../../../ts/src/core/stubs';
import { P_GiveAmmo } from '../../../ts/src/core/p_inter';
import { P_RemoveMobj } from '../../../ts/src/core/p_mobj';
import * as K from '../../../ts/src/core/consts';
import { states } from '../../../ts/src/core/data';
export { learnRules } from '../../play/core';
const F = 65536, s = C.s;
export const stateName = new Map<any, string>(), typeName: string[] = [], sfxName: string[] = [];
for (const [k, v] of Object.entries(K)) { if (typeof v !== 'number') continue; if (k.startsWith('S_')) { if (states[v]) stateName.set(states[v], k); } else if (k.startsWith('MT_')) typeName[v] = k; else if (k.startsWith('sfx_')) sfxName[v] = k.slice(4).toUpperCase(); }
export const flatName = (n: number) => s.lumpinfo ? s.lumpinfo[s.firstflat + s.flattranslation[n]].name : '';
export function create(wad: Uint8Array, o: { map: number; skill: number; seed: number; hunters: number; react: number; aim: number; goal: number; plan: any; maxTics: number; soft?: number; heal?: number; classic?: boolean; even?: boolean; fast?: boolean; duel?: number; vary?: boolean }) {
  const Q = (makeSquad as any)(C); Q.setStanding(true);
  let rs = (o.seed * 7919 + 13) >>> 0; const rnd = () => { rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; return rs / 4294967296; };
  const NH = o.hunters, W = 4 * (1 + NH), slots = Array.from({ length: NH }, (_, i) => i + 1);
  const buf = new Uint8Array(13 + W * (o.maxTics + 400) + 1); buf.set([110, o.skill, 1, o.map, 0, 0, 0, 0, 0, 1, NH > 0 ? 1 : 0, NH > 1 ? 1 : 0, 0]); buf[13 + W] = 128; if (o.fast) buf[6] = 1;   // the original's own "fast monsters" switch
  s.hunterSlots.clear(); for (const k of slots) s.hunterSlots.add(k);
  C.start(wad, 'PLAY', buf);
  (C as any).solidEdges = !o.classic;
  const H = makeHunters(C, Q, slots, rnd, { ...DEFAULT_SKILL, reactTics: o.react, aimErr: o.aim, respawns: 99, hear: 35 * 14, nav: o.classic ? undefined : fits, duel: o.duel, vary: !o.classic && o.vary !== false }, { ...DEFAULT_PLAN, ...(o.plan || {}) } as any);
  // The hunt runs on the 1993 co-op rules, where a placed weapon you own can't be taken. Here it gives its ammo and is gone, as in a single player game.
  const GUN: Record<number, number> = { [K.MT_SHOTGUN]: 2, [K.MT_CHAINGUN]: 3, [K.MT_SUPERSHOTGUN]: 8, [K.MT_MISC27]: 4, [K.MT_MISC28]: 5, [K.MT_MISC26]: 7, [K.MT_MISC25]: 6 }, NAME = ['', '', 'shotgun', 'chaingun', 'rocket launcher', 'plasma gun', 'BFG', 'chainsaw', 'super shotgun'];
  function shelf(p: any) {
    const m = p.mo; for (let t: any = s.thinkercap.next, nx: any; t !== s.thinkercap; t = nx) { nx = t.next; const w = t.info && t.function !== -1 ? GUN[t.type] : undefined; if (w === undefined || !(t.flags & 1) || t.flags & 0x20000 || !p.weaponowned[w]) continue;
      if (Math.abs(t.x - m.x) >= t.radius + m.radius || Math.abs(t.y - m.y) >= t.radius + m.radius || t.z - m.z > m.height || t.z - m.z < -8 * F) continue;
      const a = [0, 0, 1, 0, 3, 2, 2, -1, 1][w], got = p.ammo[a] !== undefined && P_GiveAmmo(p, a, 2); if (a < 0 || got) { P_RemoveMobj(t); p.bonuscount += 6; if (got) p.message = 'Ammo from the ' + NAME[w]; if (SND.cb) SND.cb(m, K.sfx_itemup); } }
  }
  const obs = { hunterDmg: 0, seen: 0, left: 0, right: 0, fwd: 0, back: 0, still: 0 }, track: number[][] = [], inputs: number[] = [];
  let n = 0, hp = 100, taken = 0, over = '';
  const soft = o.soft ?? 1;   // share of the hunter's damage that counts (difficulty)
  // aim: exact view direction, [angle 0..65535, slope * 4096]. The 1993 command only turns in steps of 1.4 degrees, so shots missed the crosshair.
  let exits = 0, downs = 0;
  // Live orders: snap() is what Claude gets to see, command() carries out its answer. Both are written down so a round can be replayed.
  const ORD: Record<string, string> = { A: 'advance', R: 'rush', L: 'flank_left', F: 'flank_right', C: 'cover', B: 'retreat', H: 'hold' }, orders: any[] = []; let shot: any = null;
  function snap() {
    const q = Q.snapshot(1200, 12), mo = s.players[0].mo, face = (mo.angle >>> 0) / 4294967296 * 360, was = track[track.length - 2]; shot = { q, n };
    return { t: q.t, player: { ...q.player, moved: was ? Math.round(Math.hypot(mo.x / F - was[1], mo.y / F - was[2])) : 0 }, mobs: q.mobs,
      hunters: slots.map((k, i) => { const m = s.players[k].mo; if (!m || s.players[k].health <= 0) return null; const b = (Math.atan2(m.y - mo.y, m.x - mo.x) * 180 / Math.PI - face + 720) % 360; return { id: 'XY'[i], hp: s.players[k].health, d: Math.round(Math.hypot(m.x - mo.x, m.y - mo.y) / F), bearing: Math.round(b > 180 ? b - 360 : b), sees: C.sight(m, mo) ? 1 : 0 }; }).filter(Boolean) };
  }
  function command(line: string) {
    if (!shot || over) return 0; const ints: any[] = []; let k = 0;
    for (const t of String(line).slice(0, 300).split(/[^0-9A-Z]+/)) { const m = /^([XY]|\d{1,4})([ARLFCBH])$/.exec(t); if (!m) continue; k++; if (m[1] === 'X' || m[1] === 'Y') { const sl = slots[m[1] === 'X' ? 0 : 1]; if (sl) H.order(sl, m[2] === 'C' || m[2] === 'H' ? 'retreat' : ORD[m[2]], n); } else ints.push({ id: +m[1], do: ORD[m[2]] }); }
    Q.apply(ints, shot.q); orders.push([shot.n, n, line]); return k;
  }
  function step(cmd: number[], aim?: number[]) {
    if (over) return over; const A = aim || [0, 0]; inputs.push(cmd[0] & 255, cmd[1] & 255, cmd[2] & 255, cmd[3] & 255, A[0] & 255, A[0] >> 8 & 255, A[1] & 255, A[1] >> 8 & 255);
    const p = s.players[0]; let hc: number[][] = slots.map(() => [0, 0, 0, 0]);
    if (n > 1 && p.mo) {
      if (n === 2) { p.weaponowned[2] = 1; p.ammo[0] = 100; p.ammo[1] = 50; p.pendingweapon = 2; p.armorpoints = 100; p.armortype = 1; hp = p.health; H.setup(); }
      hc = H.tick(n); if (n % 70 === 0) track.push([Math.round(n / 35), Math.round(p.mo.x / F), Math.round(p.mo.y / F), p.health]);
    }
    const q = Math.max(s.demo_p, 13), d = s.demobuffer as Uint8Array;
    if (d) { for (let i = 0; i < 4; i++) { d[q + i] = cmd[i] & 255; hc.forEach((c, j) => { d[q + 4 + 4 * j + i] = c[i] & 255; }); } d[q + W] = 128; }
    (s as any).modern = !o.classic; (s as any).modernHunter = !o.classic && o.even !== false; if (soft < 1) (s as any).hunterShare = soft;
    if (aim && p.mo && p.playerstate === 0 && !p.mo.reactiontime) { p.mo.angle = (aim[0] << 16) >>> 0; if (d) d[q + 2] = 0; (s as any).freeSlope = aim[1] << 4; } else (s as any).freeSlope = undefined;
    const sees = n > 2 && p.mo && slots.some(k => s.players[k].mo && s.players[k].health > 0 && C.sight(s.players[k].mo, p.mo));
    C.tic(); s.gametic++; n++; if (s.gameaction === 6) { s.gameaction = 0; exits++; }   // the exit switch: there is no next level here
    if (n > 3 && p.mo && p.health > 0) shelf(p);
    if (n > 3) {
      if (H.stats.hunterDeaths > downs) { downs = H.stats.hunterDeaths; if (o.heal && p.mo && p.health > 0 && p.health < 100) p.health = p.mo.health = hp = Math.min(100, p.health + o.heal); }   // a hunter down gives health back
      const h = p.health;
      if (h < hp) { taken += hp - h; const by = p.attacker; if (by && by.player && by !== p.mo) obs.hunterDmg += hp - h; } hp = h;
      if (sees) { obs.seen++; if (cmd[1] < -5) obs.left++; else if (cmd[1] > 5) obs.right++; if (cmd[0] > 10) obs.fwd++; else if (cmd[0] < -10) obs.back++; if (!cmd[0] && !cmd[1]) obs.still++; }
      if (h <= 0 || p.playerstate === 1) over = 'dead'; else if (H.stats.hunterDeaths >= o.goal) over = 'won'; else if (s.gamestate !== 0) over = 'left'; else if (n >= o.maxTics) over = 'time';
    }
    return over;
  }
  return { G: s, H, step, inputs, orders, snap, command, fits, warp: (x: number, y: number) => C.teleport(s.players[0].mo, x, y), SND, sight: (m: any) => C.sight(m, s.players[0].mo), get n() { return n; }, get exits() { return exits; }, get kills() { return H.stats.hunterDeaths; }, slots,
    result: () => ({ secs: +(n / 35).toFixed(1), end: over, hunterKills: H.stats.hunterDeaths, kills: s.players[0].killcount, taken, ...obs, ambushes: H.stats.ambushes, ambushHits: H.stats.ambushHits, cuts: H.stats.cuts, cutHits: H.stats.cutHits, track, orders: orders.length, detours: H.stats.detours, breaks: H.stats.breaks }) };
}
