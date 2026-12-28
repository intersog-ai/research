// A round played again from its key presses alone. Everything else comes from the server's own notes, so a changed page changes nothing.
import { setup, simple, checkPlan, mapFor, MAX } from './rules.js';
import { swapMap } from './swap.js';
const s8 = v => v << 24 >> 24, s16 = v => v << 16 >> 16;
export class Bad extends Error {}
export function checkInputs(v) {
  if (v.length % 8 || v.length < 24 || v.length > 8 * MAX) throw new Bad('length');
  for (let i = 0; i < v.length; i += 8) { const f = s8(v[i]), s = s8(v[i + 1]), y = s16(v[i + 6] | v[i + 7] << 8); if (f < -50 || f > 50 || s < -40 || s > 40 || v[i + 3] > 63 || y < -12000 || y > 12000) throw new Bad('input'); if (i < 24 && (f || s || v[i + 2] || v[i + 3] || v[i + 4] || v[i + 5] || y)) throw new Bad('start'); }
}
const steps = (a, max, end) => { if (!Array.isArray(a) || a.length > max) throw new Bad('orders'); let l = 2; for (const n of a) { if (!Number.isInteger(n) || n <= l || n > end) throw new Bad('orders'); l = n; } return a; };
const hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
// j: level, round, seed, plan, tac, inputs (bytes), snaps [step], orders [[step asked, step applied, line]], before [earlier rounds in this building]
export async function replay(makeCore, base, level, j) {
  const v = j.inputs; checkInputs(v); const N = v.length / 8; steps(j.snaps, 200, N); steps((j.orders || []).map(o => o[1]), 200, N);
  for (const [a, b] of j.orders) if (!j.snaps.includes(a) || b < a || b - a >= 175) throw new Bad('orders');
  const core = makeCore(), g = core.create(mapFor(j.round) === 1 ? base : swapMap(base, level), setup(j.level, j.round, j.seed, j.plan || null, j.tac || undefined)); g.SND.cb = () => {};
  const see = {}, S = new Set(j.snaps), O = new Map(j.orders.map(o => [o[1], o[2]])); let n = 0, over = '', a0 = null, flick = 0, shots = 0;
  for (; n < N; n++) { if (over) throw new Bad('after the end');
    if (S.has(n)) { const t = g.snap(); see[n] = JSON.stringify(t); } if (O.has(n)) g.command(O.get(n));
    const i = n * 8, c = [s8(v[i]), s8(v[i + 1]), s8(v[i + 2]), v[i + 3]]; if (n < 3) { over = g.step([0, 0, 0, 0]); continue; }
    const yaw = v[i + 4] | v[i + 5] << 8, h0 = g.obs.hits, f0 = g.obs.shots; over = g.step(c, [yaw, s16(v[i + 6] | v[i + 7] << 8)]);
    // for the person who checks high scores: how often a hit came right after a jump of the aim of more than 20 degrees in one 29th of a second
    if (g.obs.shots > f0) shots++; if (g.obs.hits > h0 && a0 !== null && Math.abs(s16(yaw - a0)) > 3640) flick++; a0 = yaw; }
  const { moves, orders, ...r } = g.result(), before = (j.before || []).concat([r]), s = simple(before, core.learnRules);
  for (const k in see) see[k] = await hex(see[k]);
  return { end: over || 'quit', steps: N, r, see, simple: { plan: checkPlan(s.plan), report: s.report }, flick };
}
