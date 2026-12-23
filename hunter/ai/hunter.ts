// Hunter bots: extra players driven by local code, on the monsters' side (R2 AI mobs, Dec 21 2026).
// Player movement physics (run speed, strafing) come from the 1993 player code; this file only presses the buttons.
// Knowledge rule: a hunter knows where the player is only when it, or a monster on its side, has seen him (no wall vision).
const F = 65536;
export interface HunterSkill { reactTics: number; aimErr: number; strafeSwitch: number; prefDist: number; respawns: number; hear?: number; nav?: (mo: any, x: number, y: number) => boolean; duel?: number; vary?: boolean; }
export const DEFAULT_SKILL: HunterSkill = { reactTics: 6, aimErr: 4, strafeSwitch: 0.05, prefDist: 260, respawns: 2 };
// Tactics a coach may change between games. Reaction time and aim are NOT in here, so learning can never mean "shoots better".
export interface Plan { dist: number; flip: number; side: 'left' | 'right' | 'both'; approach: 'direct' | 'flank_left' | 'flank_right' | 'behind'; fire_within: number; retreat_hp: number; with_monsters: number; weapon: 'shotgun' | 'chaingun'; ambush?: { t: number; x: number; y: number }[]; rules?: { near: number[]; wait: number[] }[]; }
export const DEFAULT_PLAN: Plan = { dist: 260, flip: 0.05, side: 'both', approach: 'direct', fire_within: 2000, retreat_hp: 0, with_monsters: 0, weapon: 'shotgun' };
export function makeHunters(C: any, Q: any, slots: number[], rnd: () => number, skill: HunterSkill = DEFAULT_SKILL, plan: Plan | null = null) {
  if (plan) skill = { ...skill, prefDist: plan.dist, strafeSwitch: plan.flip };
  const s = C.s;
  const st = slots.map(k => ({ k, seenT: -999, react: 0, strafe: rnd() < .5 ? 1 : -1, bp: null as any, bpT: -999, goal: null as any, role: 'advance', roleUntil: 0, deadT: -1, dead: false, amb: null as any, cut: null as any, spawned: false, unstickUntil: 0, unstickSide: 1, bestD: 1e9, progT: 0, respawnsLeft: skill.respawns, lx: 0, ly: 0, stuck: 0 }));
  let last: { x: number; y: number; t: number } | null = null;
  const stats = { hunterKills: 0, hunterDeaths: 0, hunterShots: 0, hides: 0, seenTics: 0, pathFail: 0, unstick: 0, relocate: 0, ambushes: 0, ambushHits: 0, cuts: 0, cutHits: 0, detours: 0, breaks: 0 };
  let press = 0, quiet = 1;
  function knowledge(n: number) {
    const p0 = s.players[0].mo; if (!p0) return;
    for (const h of st) { const mo = s.players[h.k].mo; if (mo && s.players[h.k].health > 0 && C.sight(mo, p0)) { last = { x: p0.x, y: p0.y, t: n }; return; } }
    if (skill.hear && n > 70 && n - Math.max(last ? last.t : 0, press - 350) > skill.hear * quiet) { last = { x: p0.x, y: p0.y, t: n }; press = n + 350; if (skill.vary) quiet = .7 + rnd() * .7; for (const h of st) { h.amb = null; h.cut = null; } return; }  // too quiet for too long: they heard you, come straight for 10 s
    if (n % 8) return;
    for (const m of Q.mobs()) if (m.target === p0 && C.sight(m, p0)) { last = { x: p0.x, y: p0.y, t: n }; return; }
  }
  // put a (re)spawned hunter somewhere far from the player, out of his sight, so the hunt starts with a search
  function arm(pl: any) { const w = plan && plan.weapon === 'chaingun' ? 3 : 2; pl.weaponowned[2] = pl.weaponowned[3] = 1; pl.ammo[0] = 200; pl.ammo[1] = 50; pl.pendingweapon = w; pl.armorpoints = 50; pl.armortype = 1; }
  function hide(mo: any, dmin = 40, dmax = 90) {
    const p0 = s.players[0].mo; if (!p0) return;
    const g = Q.grid(16, 56, 1, 1), from = Q.cell(g, p0.x, p0.y); if (from < 0) return;
    const fl = Q.flood(g, from); const cand: number[] = [];
    for (let c = 0; c < fl.dist.length; c++) if (fl.dist[c] >= dmin && fl.dist[c] <= dmax) cand.push(c);
    for (let tries = 0; tries < 30 && cand.length; tries++) {
      const q = Q.pos(g, cand[Math.floor(rnd() * cand.length)]);
      const c0 = Q.cell(g, q.x, q.y); if (c0 < 0 || Q.flood(g, c0).dist[from] < 0) continue;   // one-way drops: he must be able to walk back
      if (C.teleport(mo, q.x, q.y) && !C.sight(mo, p0)) { stats.hides++; return; }
    }
  }
  // the rule whose "near" point is closest to where he was last seen
  function rule(p: { x: number; y: number } | null) {
    if (!p || !plan || !plan.rules) return null; let b: any = null, bd = 450;
    for (const q of plan.rules) { const d = Math.hypot(q.near[0] - p.x / F, q.near[1] - p.y / F); if (d < bd) { bd = d; b = q; } }
    if (b && skill.vary && rnd() < .35) { const o = plan.rules.filter(q => q !== b && Math.hypot(q.near[0] - p.x / F, q.near[1] - p.y / F) < 450); if (o.length) return o[Math.floor(rnd() * o.length)]; }
    return b;
  }
  // ambush: wait out of sight near a place where this player is expected at second t (map units). Learned from his own earlier games.
  function ambush(h: any, mo: any, n: number) {
    h.amb = null; const p0 = s.players[0].mo; if (!plan || !p0) return false;
    const ru = plan.rules && rule(n < 70 ? p0 : last), list = ru ? [{ t: n / 35 + 9, x: ru.wait[0], y: ru.wait[1] }] : plan.ambush; if (!list) return false;
    const now = n / 35, a = list.filter(q => q.t > now + 3 && q.t < now + 40).sort((x, y) => x.t - y.t)[0]; if (!a) return false;
    const g = Q.grid(16, 56, 1, 1), at = Q.cell(g, a.x * F | 0, a.y * F | 0), pc = Q.cell(g, p0.x, p0.y); if (at < 0 || pc < 0) return false;
    const fl = Q.flood(g, at, 14), fp = Q.flood(g, pc); const cand: number[] = [];
    for (let c = 0; c < fl.dist.length; c++) if (fl.dist[c] >= 4 && fl.dist[c] <= 14 && fp.dist[c] >= 14) cand.push(c);
    for (let tries = 0; tries < 30 && cand.length; tries++) {
      const c = cand[Math.floor(rnd() * cand.length)], q = Q.pos(g, c);
      if (Q.flood(g, c, 30).dist[at] < 0) continue;
      if (C.teleport(mo, q.x, q.y) && !C.sight(mo, p0)) { h.amb = { x: a.x * F, y: a.y * F, until: (a.t + 12) * 35 }; stats.ambushes++; return true; }
    }
    return false;
  }
  // --- moving with eyes open (3D game only, skill.nav): the hunter looks one way and walks another, and checks the floor ahead
  const nav = skill.nav;
  const clear = (mo: any, tx: number, ty: number) => { const dx = tx - mo.x, dy = ty - mo.y, k = Math.max(1, Math.ceil(Math.hypot(dx, dy) / F / 10)); for (let i = 1; i <= k; i++) if (!nav!(mo, (mo.x + dx * i / k) | 0, (mo.y + dy * i / k) | 0)) return false; return true; };
  const walk = (mo: any, wx: number, wy: number) => { const a = (mo.angle >>> 0) / 4294967296 * 2 * Math.PI, r = Math.atan2(wy, wx) - a; return [Math.round(Math.cos(r) * 50), Math.round(-Math.sin(r) * 40)]; };
  // --- variety (skill.vary): how he fights and which way he comes changes by chance. Never his aim, reaction or speed.
  const between = (a: number, b: number) => Math.round((a + rnd() * (b - a)) * 35);
  function mood(h: any, n: number) {
    if (n >= (h.moodT || 0)) { const r = rnd(); h.dist = r < .3 ? 110 : r < .7 ? skill.prefDist : 460; h.moodT = n + between(2.5, 7); }
    if (n >= (h.stepT || 0)) { const r = rnd(); if (r < .72) h.strafe = -h.strafe; h.still = r > .9; h.stepT = n + (r < .3 ? between(.15, .4) : between(.5, 1.6)); }
  }
  // another way round: a square off the shortest route, not much longer, close to where the player was
  function detour(h: any, mo: any, tx: number, ty: number, n: number) {
    h.via = null; const g = Q.grid(16, 56, 1, 1), a = mine(g, mo), b = Q.cell(g, tx, ty); if (a < 0 || b < 0) return; const fa = Q.flood(g, a), fb = Q.flood(g, b, 40), D = fa.dist[b]; if (D < 6) return;
    const c: number[] = []; for (let i = 0; i < fb.dist.length; i++) { const x = fa.dist[i], y = fb.dist[i]; if (y >= 5 && y <= 26 && x > 3 && x + y >= D * 1.15 + 2 && x + y <= D * 1.9 + 14) c.push(i); }
    if (c.length) { const q = Q.pos(g, c[Math.floor(rnd() * c.length)]); h.via = { x: q.x, y: q.y, until: n + 35 * 7 }; stats.detours++; }
  }
  // wanted direction in a duel; if a wall is there, try the other side, then the nearest free direction, then the way to the player
  function duel(h: any, mo: any, p0: any, fwd: number, n: number): number[] {
    const a = Math.atan2(p0.y - mo.y, p0.x - mo.x), L = 40 * F, free = (t: number) => clear(mo, mo.x + Math.cos(t) * L, mo.y + Math.sin(t) * L);
    const dir = (side: number) => Math.atan2(-side * 40, fwd) + a;
    if (n < (h.dodge || 0) && free(h.dodgeA)) return walk(mo, Math.cos(h.dodgeA), Math.sin(h.dodgeA));
    let t = dir(h.strafe); if (free(t)) return walk(mo, Math.cos(t), Math.sin(t));
    stats.unstick++; h.strafe = -h.strafe; t = dir(h.strafe); if (free(t)) return walk(mo, Math.cos(t), Math.sin(t));
    for (const o of [.5, 1, 1.5, 2, 2.6]) for (const g of rnd() < .5 ? [1, -1] : [-1, 1]) if (free(t + o * g)) { h.dodge = n + 14; h.dodgeA = t + o * g; return walk(mo, Math.cos(h.dodgeA), Math.sin(h.dodgeA)); }
    const q = pathStep(h, mo, p0.x, p0.y, n); return q ? walk(mo, q.x - mo.x, q.y - mo.y) : [fwd, h.strafe * 40];
  }
  function turnTo(mo: any, tx: number, ty: number, err = 0) {
    const e = (C.angleTo(mo.x, mo.y, tx, ty) - (mo.angle >>> 0) + err * 11930465) | 0;
    return [Math.max(-12, Math.min(12, Math.round(e / 16777216))), Math.abs(e) / 11930465];
  }
  // the square he can really step onto from here, not one behind a wall
  function mine(g: any, mo: any) { const i = Math.floor((mo.x / F - g.x0) / 32), j = Math.floor((mo.y / F - g.y0) / 32); let b = -1, bd = 1e9;
    for (let y = j - 1; y <= j + 1; y++) for (let x = i - 1; x <= i + 1; x++) { const c = y * g.W + x; if (x < 0 || y < 0 || x >= g.W || y >= g.H || !g.ok[c]) continue; const q = Q.pos(g, c), d = Math.hypot(q.x - mo.x, q.y - mo.y); if (d < bd && clear(mo, q.x, q.y)) { bd = d; b = c; } }
    return b >= 0 ? b : Q.cell(g, mo.x, mo.y); }
  function pathStep(h: any, mo: any, tx: number, ty: number, n: number) {
    const g = Q.grid(16, 56, 1, 1);
    if (!h.bp || n - h.bpT > 20) { h.bpT = n; h.bp = null; const from = nav ? mine(g, mo) : Q.cell(g, mo.x, mo.y), to = Q.cell(g, tx, ty); if (from >= 0 && to >= 0) { const fl = Q.flood(g, from); if (fl.dist[to] >= 0) h.bp = { p: Q.path(fl, to), i: 0 }; } }
    if (!h.bp) return null;
    if (nav) {   // go for the farthest of the next points he can walk to in a straight line; a point counts as reached only when he stands on it
      const N = h.bp.p.length - 1, P = (i: number) => Q.pos(g, h.bp.p[i]), at = (q: any) => Math.hypot(q.x - mo.x, q.y - mo.y) / F;
      let ci = -1; for (let i = Math.min(h.bp.i + 5, N); i >= h.bp.i; i--) { const q = P(i); if (at(q) > 5 && clear(mo, q.x, q.y)) { ci = i; break; } }
      if (ci < 0) { while (h.bp.i < N && at(P(h.bp.i)) < 20) h.bp.i++; ci = h.bp.i; } else h.bp.i = ci;
      let door = false; for (let i = Math.max(0, ci - 1); i <= Math.min(ci + 3, N); i++) if (g.ok[h.bp.p[i]] === 2) door = true;
      return { ...P(ci), door };
    }
    while (h.bp.i < h.bp.p.length - 1) { const q = Q.pos(g, h.bp.p[h.bp.i]); if (Math.hypot(q.x - mo.x, q.y - mo.y) / F < 36) h.bp.i++; else break; }
    let ci = Math.min(h.bp.i + 1, h.bp.p.length - 1); let door = false; for (let i = h.bp.i; i <= Math.min(ci + 2, h.bp.p.length - 1); i++) if (g.ok[h.bp.p[i]] === 2) door = true;
    return { ...Q.pos(g, h.bp.p[ci]), door };
  }
  // walk to the next point; when he hardly moves for a third of a second, sidestep along whatever is free
  function go(h: any, mo: any, q: any, u: number, n: number): number[] {
    if (n - (h.gT || 0) > 12) { if (n - (h.gT || 0) < 16 && Math.hypot(mo.x - h.gx, mo.y - h.gy) / F < 20 && !q.door) { const t = Math.atan2(q.y - mo.y, q.x - mo.x); h.bp = null; stats.unstick++; for (const o of [.7, 1.2, 1.7, 2.4]) { const g = rnd() < .5 ? 1 : -1, a = t + o * g; if (clear(mo, mo.x + Math.cos(a) * 40 * F, mo.y + Math.sin(a) * 40 * F)) { h.dodge = n + 10; h.dodgeA = a; break; } } } h.gT = n; h.gx = mo.x; h.gy = mo.y; }
    const [f, sd] = n < (h.dodge || 0) ? walk(mo, Math.cos(h.dodgeA), Math.sin(h.dodgeA)) : walk(mo, q.x - mo.x, q.y - mo.y); return [f, sd, u, q.door && n % 10 < 2 ? 2 : 0];
  }
  // returns [forward, side, angleturnHighByte, buttons] for slot h
  function cmd(h: any, n: number): number[] {
    const pl = s.players[h.k], mo = pl.mo, p0 = s.players[0].mo;
    if (!mo || !p0) return [0, 0, 0, 0];
    if (pl.playerstate === 1 || pl.health <= 0) {           // dead: respawn after 2 s while respawns are left
      if (!h.dead) { h.dead = true; h.deadT = n; stats.hunterDeaths++; }
      if (h.respawnsLeft > 0 && n - h.deadT > 70 && n % 4 === 0) return [0, 0, 0, 2];
      return [0, 0, 0, 0];
    }
    if (h.dead) { h.dead = false; h.respawnsLeft--; h.spawned = false; }
    if (!h.spawned) { h.spawned = true; if (!ambush(h, mo, n)) hide(mo); if (plan) arm(pl); }
    const sees = C.sight(mo, p0);
    if (sees) {
      if (h.amb) { stats.ambushHits++; h.amb = null; }
      if (h.cut) { if (n <= h.cut.until) stats.cutHits++; h.cut = null; }
      stats.seenTics++; h.progT = n; h.bestD = 1e9;
      if (h.seenT < 0 || n - h.seenT > 35) h.react = n + skill.reactTics;
      h.seenT = n;
      const d = Math.hypot(p0.x - mo.x, p0.y - mo.y) / F;
      if (plan && plan.side !== 'both' && rnd() < 0.8) h.strafe = plan.side === 'left' ? -1 : 1;
      if (skill.vary) mood(h, n); else if (rnd() < skill.strafeSwitch) h.strafe = -h.strafe;
      const err = (rnd() * 2 - 1) * skill.aimErr;
      const [u, e] = turnTo(mo, p0.x, p0.y, err);
      const pd = skill.vary ? h.dist : skill.prefDist; let fwd = d > pd + 80 ? 50 : d < pd - 80 ? -40 : 0;
      const told = skill.nav && n < h.roleUntil ? h.role : '';   // a live order lasts 8 seconds at most
      if (skill.nav ? told === 'rush' : h.role === 'rush') fwd = 50;
      if (told === 'retreat') fwd = -50; else if (told === 'flank_left') h.strafe = -1; else if (told === 'flank_right') h.strafe = 1;
      let hold = false;
      if (plan) {
        if (pl.health <= plan.retreat_hp) fwd = -50;                                                                  // hurt: back off, keep shooting
        if (plan.with_monsters && d > 200 && !Q.mobs().some((m: any) => m.target === p0 && C.sight(m, p0))) { fwd = -40; hold = true; } // wait for company
        if (d > plan.fire_within) hold = true;
      }
      const fire = !hold && n >= h.react && e < Math.max(4, 1500 / d) ? 1 : 0;
      if (fire) stats.hunterShots++;
      if (nav) { if (h.hp > pl.health && n > (h.dodge || 0) && rnd() < .5) h.strafe = -h.strafe; h.hp = pl.health; const v = skill.duel ?? 1;
        if (skill.vary) {
          h.via = null; if (!(n < (h.nextBreak || 0))) { if (h.nextBreak && pl.health < 80 && rnd() < .4 && !h.flee) { detour(h, mo, p0.x, p0.y, n); if (h.via) { h.flee = { ...h.via, until: n + between(1.5, 3.5) }; stats.breaks++; } } h.nextBreak = n + between(4, 9); }
          if (h.flee && n > h.flee.until) h.flee = null;
          if (h.flee) { const q = pathStep(h, mo, h.flee.x, h.flee.y, n); if (q) { const [f, sd] = walk(mo, q.x - mo.x, q.y - mo.y); return [Math.round(f * v), Math.round(sd * v), u, fire]; } }   // breaks off, still shooting
          if (h.still && fwd === 0) return [0, 0, u, fire];
        }
        const [f, sd] = duel(h, mo, p0, fwd, n); return [Math.round(f * v), Math.round(sd * v), u, fire]; }   // duel: how fast he sidesteps in a gunfight; running after you is always full speed
      return [fwd, h.strafe * 40, u, fire];              // circle-strafe: side move while turning onto the target
    }
    const lost = h.seenT > 0; h.seenT = -1;
    if (skill.vary && last && !h.amb) {
      if (h.flee) { h.via = { ...h.flee, until: n + 35 * 3 }; h.flee = null; } else if (lost && rnd() < .5) detour(h, mo, last.x, last.y, n); else if (n >= (h.wayT || 0) && !h.via) { h.wayT = n + between(5, 10); if (rnd() < .45) detour(h, mo, last.x, last.y, n); }
      if (h.via && (n > h.via.until || Math.hypot(h.via.x - mo.x, h.via.y - mo.y) / F < 40)) h.via = null;
      if (h.via) { const q = pathStep(h, mo, h.via.x, h.via.y, n); if (q) { h.progT = n; const [u] = turnTo(mo, q.x, q.y); return go(h, mo, q, u, n); } h.via = null; }
    }
    if (h.amb) {                                            // lie in wait, facing the spot; give up when he is late or passed by
      if (n > h.amb.until) h.amb = null;
      else { h.progT = n; const [u] = turnTo(mo, h.amb.x | 0, h.amb.y | 0); return [0, 0, u, 0]; }
    }
    const told = skill.nav && n < h.roleUntil ? h.role : '';
    if (told === 'retreat' && last) { h.progT = n; const [u] = turnTo(mo, last.x, last.y); return [0, 0, u, 0]; }   // out of sight already: wait for him, gun up
    if (plan && plan.rules && last && n > press && !(told && told !== 'advance')) {                       // he got away: cut him off where he goes next
      if (!h.cut || n > h.cut.until) { const q = !h.cut || n > h.cut.until + 140 ? rule(last) : null; if (q) { h.cut = { x: q.wait[0] * F, y: q.wait[1] * F, fx: last.x, fy: last.y, until: n + 35 * 8 }; stats.cuts++; } }
      if (h.cut && n <= h.cut.until) {
        if (Math.hypot(h.cut.x - mo.x, h.cut.y - mo.y) / F < 90) { h.progT = n; const [u] = turnTo(mo, h.cut.fx | 0, h.cut.fy | 0); return [0, 0, u, 0]; }
        const q = pathStep(h, mo, h.cut.x | 0, h.cut.y | 0, n);
        if (q) { h.progT = n; const [u, e] = turnTo(mo, q.x, q.y); if (nav) return go(h, mo, q, u, n); return [e < 45 ? 50 : 10, 0, u, q.door && n % 10 < 2 ? 2 : 0]; }
        h.cut.until = n - 1;
      }
    }
    // not visible: go where the side last saw him, or flank per Claude's role
    let tx: number, ty: number;
    if (last) {
      tx = last.x; ty = last.y;
      if (plan && plan.approach !== 'direct' && Math.hypot(mo.x - last.x, mo.y - last.y) / F > 220 && n - h.progT < 120) {
        const a = Math.atan2(mo.y - last.y, mo.x - last.x) + (plan.approach === 'flank_left' ? 1.4 : plan.approach === 'flank_right' ? -1.4 : 3.0);
        tx = last.x + Math.cos(a) * 260 * F; ty = last.y + Math.sin(a) * 260 * F;
      }
      if ((h.role === 'flank_left' || h.role === 'flank_right') && n < h.roleUntil) {
        const a = Math.atan2(mo.y - last.y, mo.x - last.x) + (h.role === 'flank_left' ? 1.4 : -1.4);
        tx = last.x + Math.cos(a) * 300 * F; ty = last.y + Math.sin(a) * 300 * F;
      }
    } else { tx = p0.x; ty = p0.y; if (n % 35) return [0, 0, 2, 0]; }   // before first sighting: idle scan
    const dt = Math.hypot(tx - mo.x, ty - mo.y) / F;
    if (dt < h.bestD - 48) { h.bestD = dt; h.progT = n; }
    if (n - h.progT > 175) { hide(mo, 15, 40); h.progT = n; h.bestD = 1e9; h.bp = null; stats.relocate++; }
    const q = pathStep(h, mo, tx | 0, ty | 0, n);
    if (!q) { stats.pathFail++; h.noPath = (h.noPath || 0) + 1; if (h.noPath > 40) { h.noPath = 0; hide(mo, 15, 60); h.progT = n; h.bestD = 1e9; h.bp = null; stats.relocate++; } return [25, 0, 3, n % 20 < 2 ? 2 : 0]; }
    const [u, e] = turnTo(mo, q.x, q.y);
    if (n % 35 === 0) { h.stuck = Math.hypot(mo.x - h.lx, mo.y - h.ly) / F < 24 ? h.stuck + 1 : 0; h.lx = mo.x; h.ly = mo.y;
      if (h.stuck >= 2) { h.unstickUntil = n + 30; h.unstickSide = rnd() < .5 ? 1 : -1; h.bp = null; stats.unstick++; }
    }
    if (n < h.unstickUntil) return n < h.unstickUntil - 15 ? [-30, h.unstickSide * 40, 0, 2] : [40, h.unstickSide * 40, u, 2];
    h.noPath = 0; if (nav) return go(h, mo, q, u, n);
    return [e < 45 ? 50 : 10, 0, u, q.door && n % 10 < 2 ? 2 : 0];
  }
  return {
    slots, st, stats,
    setup() { if (plan) { for (const h of st) arm(s.players[h.k]); return; } for (const h of st) { const pl = s.players[h.k]; pl.weaponowned[2] = pl.weaponowned[3] = 1; pl.ammo[0] = 200; pl.ammo[1] = 50; pl.pendingweapon = 2; pl.armorpoints = 50; pl.armortype = 1; } },
    tick(n: number) { knowledge(n); if (process.env.HDBG && n % 140 === 0) for (const h of st) { const mo = s.players[h.k].mo, p0 = s.players[0].mo; if (mo && p0) console.error(n, h.k, Math.round(mo.x / F), Math.round(mo.y / F), 'd', Math.round(Math.hypot(mo.x - p0.x, mo.y - p0.y) / F), 'last', last ? n - last.t : null, 'bp', h.bp ? h.bp.i + '/' + h.bp.p.length : null, 'hp', s.players[h.k].health); } return st.map(h => cmd(h, n)); },
    order(slot: number, role: string, n: number) { const h = st.find(x => x.k === slot); if (h) { h.role = role; h.roleUntil = n + 35 * 8; } },
    mobs() { return st.map(h => s.players[h.k].mo).filter((m: any) => m && m.health > 0); },
  };
}
