// Writes Map snapshots (raw Int16, 120x100) every N frames plus a JSON line of stats, for the film renderer.
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { run } from '../core/harness';
import { G } from '../core/state';
const [city, seed, frames, every, anim, out] = process.argv.slice(2);
const buf: Buffer[] = []; const stats: string[] = []; let f = 0;
run({ mode: 'load', city: new Uint8Array(readFileSync(city)), cityName: city, seed: +seed, frames: +frames, disasters: true, anim: anim === '1',
  onFrame: () => { if (f % +every === 0) { buf.push(Buffer.from(G.Map.buffer.slice(0))); const spr: number[][] = []; for (let s = G.spriteList; s; s = s.next) if (s.frame) spr.push([s.type, s.frame, s.x + s.x_offset, s.y + s.y_offset]); stats.push(JSON.stringify({ f, pop: G.CityPop | 0, funds: G.TotalFunds | 0, t: G.CityTime, pol: G.PolluteAverage, spr })); } f++; } });
writeFileSync(out + '.bin', Buffer.concat(buf)); writeFileSync(out + '.jsonl', stats.join('\n') + '\n');
