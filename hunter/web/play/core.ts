// One playable round for the browser: a person against the monsters and one hunter. No network calls.
import { C } from '../../ai/adapter';
import { makeHunters, DEFAULT_SKILL, DEFAULT_PLAN } from '../../ai/hunter';
import makeSquad from '../../ai/squad.cjs';
const F = 65536, s = C.s;
export function create(wad: Uint8Array, o: { map: number; skill: number; seed: number; react: number; aim: number; respawns: number; ambush: any[] | null; plan?: any; maxTics: number }) {
  const Q = (makeSquad as any)(C); Q.setStanding(true);
  let rs = (o.seed * 7919 + 13) >>> 0; const rnd = () => { rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; return rs / 4294967296; };
  const buf = new Uint8Array(13 + 8 * (o.maxTics + 400) + 1); buf.set([110, o.skill, 1, o.map, 0, 0, 0, 0, 0, 1, 1, 0, 0]); buf[13 + 8] = 128;
  s.hunterSlots.add(1); C.start(wad, 'PLAY', buf);
  const H = makeHunters(C, Q, [1], rnd, { ...DEFAULT_SKILL, reactTics: o.react, aimErr: o.aim, respawns: o.respawns }, { ...DEFAULT_PLAN, ...(o.ambush ? { ambush: o.ambush } : {}), ...(o.plan || {}) } as any);
  const obs = { hunterDmg: 0, seen: 0, hurtHunter: 0, left: 0, right: 0, fwd: 0, back: 0, still: 0 }; const track: number[][] = [];
  let n = 0, hp = 100, hhp = 100, taken = 0, over = '';
  function step(cmd: number[]) {
    if (over) return over;
    const p = s.players[0]; let hc = [0, 0, 0, 0];
    if (n > 1 && p.mo) {
      if (n === 2) { p.weaponowned[2] = p.weaponowned[3] = 1; p.ammo[0] = 200; p.ammo[1] = 50; p.pendingweapon = 2; p.armorpoints = 100; p.armortype = 1; hp = p.health; H.setup(); }
      hc = H.tick(n)[0];
      if (n % 70 === 0) track.push([n / 35, Math.round(p.mo.x / F), Math.round(p.mo.y / F), p.health]);
    }
    const q = Math.max(s.demo_p, 13), d = s.demobuffer as Uint8Array;
    if (d) { for (let i = 0; i < 4; i++) { d[q + i] = cmd[i] & 255; d[q + 4 + i] = hc[i] & 255; } d[q + 8] = 128; }
    const hm = s.players[1].mo, sees = n > 2 && hm && p.mo && s.players[1].health > 0 && C.sight(hm, p.mo);
    C.tic(); s.gametic++; n++;
    if (n > 3) {
      const h = p.health, hh = s.players[1].health;
      if (h < hp) { taken += hp - h; const by = p.attacker; if (by && by.player && by !== p.mo) obs.hunterDmg += hp - h; }
      if (hh < hhp) obs.hurtHunter += hhp - Math.max(0, hh); hp = h; hhp = hh;
      if (sees) { obs.seen++; if (cmd[1] < -5) obs.left++; else if (cmd[1] > 5) obs.right++; if (cmd[0] > 10) obs.fwd++; else if (cmd[0] < -10) obs.back++; if (!cmd[0] && !cmd[1]) obs.still++; }
      if (h <= 0 || p.playerstate === 1) over = 'dead'; else if (s.gamestate !== 0) over = 'exit'; else if (n >= o.maxTics) over = 'survived';
    }
    return over;
  }
  return { G: s, step, sight: (m: any) => C.sight(m, s.players[0].mo), get n() { return n; },
    result: () => ({ secs: +(n / 35).toFixed(1), end: over, kills: s.players[0].killcount, taken, ...obs, hunterDeaths: H.stats.hunterDeaths, ambushes: H.stats.ambushes, ambushHits: H.stats.ambushHits, cuts: H.stats.cuts, cutHits: H.stats.cutHits, track }) };
}
// The simple learner: where was this player most often, in each 8 second window of his earlier rounds?
export function learn(tracks: number[][][]) {
  const out: any[] = [], B = 256;
  for (let t0 = 4; t0 < 120; t0 += 8) {
    const k = new Map<string, number[][]>();
    for (const tr of tracks) for (const [t, x, y] of tr) if (t >= t0 && t < t0 + 8) { const b = Math.floor(x / B) + ',' + Math.floor(y / B); k.set(b, [...(k.get(b) || []), [x, y]]); }
    const best = [...k.values()].sort((a, b) => b.length - a.length)[0]; if (best) { const q = best[best.length >> 1]; out.push({ t: t0 + 4, x: q[0], y: q[1] }); }
  }
  return out;
}

// The same idea as rules: from each place he visited, where was he most often 6 seconds later.
export function learnRules(tracks: number[][][]) {
  const m = new Map<string, { from: number[][]; to: Map<string, number[][]> }>(), k = (p: number[]) => Math.floor(p[1] / 256) + ',' + Math.floor(p[2] / 256);
  for (const tr of tracks) for (let i = 0; i + 3 < tr.length; i++) { const a = tr[i], b = tr[i + 3], e = m.get(k(a)) || { from: [], to: new Map() }; e.from.push(a); e.to.set(k(b), [...(e.to.get(k(b)) || []), b]); m.set(k(a), e); }
  const mean = (v: number[][]) => [1, 2].map(j => Math.round(v.reduce((s, p) => s + p[j], 0) / v.length));
  return [...m.values()].map(e => ({ near: mean(e.from), wait: mean([...e.to.values()].sort((a, b) => b.length - a.length)[0]) }));
}
