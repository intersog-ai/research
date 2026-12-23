// Export per-tic geometry and things for the film renderer. Usage: npx tsx src/export.ts <id> <out.jsonl>
import { writeFileSync } from 'node:fs';
import { run } from './core/run';
import { G } from './core/state';
const [id, out] = process.argv.slice(2);
const R = new URL('../../', import.meta.url).pathname;
const rows: string[] = []; let lastLines: any = null;
run({ iwad: R + 'oracle/wad/doom2.wad', demo: R + `golden/demos/${id}.lmp`, onTic: (tic, hash) => {
  const row: any = { t: tic, h: (hash >>> 0).toString(16).padStart(8, '0'), gs: G.gamestate };
  if (G.gamestate === 0) {
    if (lastLines !== G.lines) { lastLines = G.lines; row.L = G.lines.map((l: any) => [l.v1.x >> 16, l.v1.y >> 16, l.v2.x >> 16, l.v2.y >> 16, l.backsector ? 1 : 0, l.special ? 1 : 0]); }
    const th: any[] = [];
    for (let t: any = G.thinkercap.next; t !== G.thinkercap; t = t.next) {
      if (t.function === -1 || t.info === undefined) continue;
      th.push([t.x >> 16, t.y >> 16, (t.angle >>> 0) >>> 24, t.flags, t.type, t.health, t.radius >> 16, t.player ? 1 : 0]);
    }
    row.T = th; const p = G.players[0];
    row.p = [p.health, p.armorpoints, p.readyweapon, p.killcount, p.playerstate];
  }
  rows.push(JSON.stringify(row));
} });
writeFileSync(out, rows.join('\n'));
console.log(rows.length, 'tics');
