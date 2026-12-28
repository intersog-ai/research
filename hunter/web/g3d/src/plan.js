// Between rounds: the last rounds go to Claude, a checked plan comes back. If Claude can't be reached, the simple rule plans, and the page says so.
// Between rounds: the server reads the last rounds, Claude writes the plan.
const API = window.HUNT_API === undefined ? '' : window.HUNT_API || location.origin;
import { checkPlan, simple } from './rules.js'; export { checkPlan, simple };
export function logText(rounds) { return rounds.slice(-4).map(r => { const s = Math.max(1, r.seen); return `Round ${r.round}: ended ${r.end} after ${r.secs} s. Hunter was put down ${r.hunterKills} times and did ${r.hunterDmg} of ${r.taken} damage. While the hunter saw the player: strafed left ${Math.round(100 * r.left / s)}%, right ${Math.round(100 * r.right / s)}%, forward ${Math.round(100 * r.fwd / s)}%, back ${Math.round(100 * r.back / s)}%, stood still ${Math.round(100 * r.still / s)}%.\nPath [second, x, y, health]: ${JSON.stringify(r.track.slice(0, 90))}`; }).join('\n\n'); }
const LOCAL = window.HUNT_LOCAL;   // private test copy: the same calls answered inside the page
export const online = !!(API || LOCAL);
export async function api(path, body, ms = 9000) { if (LOCAL) { const j = await LOCAL(path, body); if (j.error) throw Object.assign(new Error(j.error), { shown: true }); return j; } const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(API + '/v2/hunt' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal } : { signal: c.signal }), j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error || 'The server said no.'), { shown: true, status: r.status }); return j; } finally { clearTimeout(k); } }
// During the round: every few seconds Claude sees who stands where and gives orders. No answer in time: everyone keeps to the built-in rules.
let busy = false, asked = -999, fails = 0; export const liveReset = () => { asked = -140; busy = false; fails = 0; };
export function live(game, run, say) {
  if (!API && !(LOCAL && window.HUNT_LIVE) || !run.id || busy || fails > 2 || game.n - asked < 210 || game.n < 70) return; const sn = game.snap(); if (!sn.hunters.length && !sn.mobs.length) return; busy = true; asked = game.n; const g = game, n0 = game.n, me = run.id, rd = run.round;
  api('/orders', { run: me, round: rd, n: n0, snap: sn }, 5000).then(j => { if (run.id !== me || run.round !== rd) return; if (j.fallback) { fails = 9; say('', j.reason); return; } fails = 0; if (g.n - n0 < 175 && g.command(j.line, j.say, j.why)) say(j.say); }).catch(e => { fails++; console.warn('orders', e.message); }).finally(() => { busy = false; });
}
// Claude reads positions as numbers. A sentence that repeats them says nothing to a person, so it is left out.
export const plain = t => { const a = String(t || '').match(/[^.!?]+(?:[.!?]+|$)/g) || []; return a.filter(x => !/-?\d{2,5}\s*,\s*(?:y\s*)?-?\d{2,5}|\b[xy]\s*(?:=|is|near|around|about|at|of)?\s*-?\d{2,5}/i.test(x)).join('').trim(); };
// The server knows the rounds already and keeps the plan it gives out. Without a server the simple rule plans here.
export async function planFrom(rounds, learn, run, fresh) {
  if (API && run) for (let i = 0; ; i++) try { const j = await api('/plan', { run }, 30000); return { plan: checkPlan(j.plan), report: plain(j.report) || 'He will wait where you were most often six seconds later.', by: j.by, next: j.next }; } catch (e) { console.warn('plan', e.message); if (i > 1 || e.status && e.status < 500 && e.status !== 429) throw e; await new Promise(r => setTimeout(r, 1500)); }
  const ask = window.HUNT_ASK; if (ask) try { const t = await ask(logText(rounds)), j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), p = checkPlan(j); if (p.rules.length) return { plan: p, report: plain(String(j.report || '').slice(0, 420)) || simple(rounds, learn).report, by: 'Written by Claude from your last rounds' }; } catch (e) { console.warn('plan', e); }
  return { ...simple(rounds, learn), by: 'Claude could not be reached, so the simple rule planned this round' };
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
// A finished round goes to the server as key presses. It plays the round again and says what counts.
export async function sendRound(run, game) { const b = { run: run.id, round: run.round, inputs: b64(Uint8Array.from(game.inputs)), orders: game.orders.map(o => [o[0], o[1]]), snaps: game.snaps };
  for (let i = 0; ; i++) try { return await api('/round', b, 40000); } catch (e) { console.warn('round', e.message); if (i > 2 || e.status && e.status < 500 && e.status !== 429) throw e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); } }
