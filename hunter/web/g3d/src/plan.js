// Between rounds: the last rounds go to Claude, a checked plan comes back. If Claude can't be reached, the simple rule plans, and the page says so.
const API = window.HUNT_API === undefined ? '' : window.HUNT_API || location.origin;
const num = (v, a, b, d) => Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d;
export function checkPlan(p) { p = p || {}; const xy = a => Array.isArray(a) && a.length === 2 && a.every(v => Number.isFinite(+v)) ? a.map(v => Math.round(num(v, -8000, 8000, 0))) : null;
  return { rules: (p.rules || []).slice(0, 14).map(r => ({ near: xy(r.near), wait: xy(r.wait) })).filter(r => r.near && r.wait), dist: num(p.dist, 120, 600, 250), side: p.side === 'left' ? 'left' : 'right', retreat_hp: num(p.retreat_hp, 0, 60, 20), weapon: ['shotgun', 'chaingun'].includes(p.weapon) ? p.weapon : 'shotgun' }; }
export function logText(rounds) { return rounds.slice(-4).map(r => { const s = Math.max(1, r.seen); return `Round ${r.round}: ended ${r.end} after ${r.secs} s. Hunter was put down ${r.hunterKills} times and did ${r.hunterDmg} of ${r.taken} damage. While the hunter saw the player: strafed left ${Math.round(100 * r.left / s)}%, right ${Math.round(100 * r.right / s)}%, forward ${Math.round(100 * r.fwd / s)}%, back ${Math.round(100 * r.back / s)}%, stood still ${Math.round(100 * r.still / s)}%.\nPath [second, x, y, health]: ${JSON.stringify(r.track.slice(0, 90))}`; }).join('\n\n'); }
const LOCAL = window.HUNT_LOCAL;   // private test copy: the same calls answered inside the page
export const online = !!(API || LOCAL);
export async function api(path, body, ms = 9000) { if (LOCAL) { const j = await LOCAL(path, body); if (j.error) throw Object.assign(new Error(j.error), { shown: true }); return j; } const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(API + '/v1/hunt' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal } : { signal: c.signal }), j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error || 'The server said no.'), { shown: true }); return j; } finally { clearTimeout(k); } }
// During the round: every few seconds Claude sees who stands where and gives orders. No answer in time: everyone keeps to the built-in rules.
let busy = false, asked = -999, fails = 0; export const liveReset = () => { asked = -140; busy = false; fails = 0; };
export function live(game, run, say) {
  if (!API || !run.id || busy || fails > 2 || game.n - asked < 210 || game.n < 70) return; const sn = game.snap(); if (!sn.hunters.length && !sn.mobs.length) return; busy = true; asked = game.n; const g = game, n0 = game.n;
  api('/orders', { run: run.id, round: run.round, snap: sn }, 5000).then(j => { if (j.fallback) { fails = 9; say('', j.reason); return; } fails = 0; if (g.n - n0 < 175 && g.command(j.line)) say(j.say); }).catch(e => { fails++; console.warn('orders', e.message); }).finally(() => { busy = false; });
}
export async function planFrom(rounds, learn, run) {
  const ask = window.HUNT_ASK || (API && run ? async () => { const j = await api('/plan', { run, rounds: rounds.slice(-4).map(({ plan, ...r }) => r) }, 25000); if (j.fallback || !j.text) throw new Error(j.reason || 'no plan'); return j.text; } : null);
  if (ask) try { const t = await ask(logText(rounds)), j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), p = checkPlan(j); if (p.rules.length) return { plan: p, report: String(j.report || '').slice(0, 420), by: 'Written by Claude from your last rounds' }; } catch (e) { console.warn('plan', e); }
  return { plan: { rules: learn(rounds.map(r => r.track)) }, report: 'The hunter will wait where you were most often six seconds later.', by: 'Claude could not be reached, so the simple rule planned this round' };
}
