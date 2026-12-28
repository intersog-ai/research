// Cloudflare Pages Function: POST /replay {job}. It takes the round from the game server by its one-time number, plays it again and answers with what really happened.
// The number is random and works once, so nobody else can make this address do any work.
import { replay, Bad } from './replay.js';
import { mapFor } from './rules.js';
const gz = async b => b[0] === 31 && b[1] === 139 ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;
const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export async function onRequestPost({ request, env }) {
  let id = ''; try { const t = await request.text(); if (t.length > 200) return out({ error: 'bad' }, 400); id = JSON.parse(t).job; } catch { return out({ error: 'bad' }, 400); } if (typeof id !== 'string' || !ID.test(id)) return out({ error: 'bad' }, 400);
  const q = await fetch((env.GAME_API || 'https://canyoubeatai.app') + '/v2/hunt/job/' + id); if (!q.ok) return out({ error: 'no such job' }, 404); const j = await q.json();
  try { const file = async f => { const r = await env.ASSETS.fetch(new URL('/replay-data/' + f, request.url)); if (!r.ok) throw new Error('missing ' + f); return gz(new Uint8Array(await r.arrayBuffer())); }, m = mapFor(j.round);
    const inputs = Uint8Array.from(atob(j.inputs), c => c.charCodeAt(0)), [base, level] = await Promise.all([file('base.bin'), m === 1 ? null : file('m' + String(m).padStart(2, '0') + '.bin')]);
    return out({ release: RELEASE, ...await replay(window.makeCore, base, level, { ...j, inputs }) });
  } catch (e) { if (e instanceof Bad) return out({ release: RELEASE, bad: e.message }); console.error(e); return out({ release: RELEASE, failed: String(e && e.message || e).slice(0, 200) }); }
}
