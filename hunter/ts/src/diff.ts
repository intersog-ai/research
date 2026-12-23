// Field-level diff at one tic. Usage: npx tsx src/diff.ts g01 <tic>
// Runs the oracle with ORACLE_DUMP=<tic> and the TS core with the same dump, then prints the first differing fields.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { run } from './core/run';
const [id, ticS] = process.argv.slice(2); const tic = +ticS;
const R = new URL('../../', import.meta.url).pathname;
execSync(`cp ${R}golden/demos/${id}.lmp ${R}oracle/wad/ && cd ${R}oracle/wad && HOME=/tmp/r2home DOOMWADDIR=. ORACLE_OUT=/dev/null ORACLE_DUMP=${tic} ORACLE_DUMPFILE=/tmp/cdump_${id}.txt ORACLE_MAXTICS=${tic + 1} ../build/${process.env.ORACLE_BIN || "oracle"} -config oracle.cfg -playdemo ${id} >/dev/null 2>&1; rm -f ${id}.lmp`);
const c = readFileSync(`/tmp/cdump_${id}.txt`, 'utf8').split('\n').filter(Boolean);
const r = run({ iwad: R + 'oracle/wad/doom2.wad', demo: R + `golden/demos/${id}.lmp`, maxtics: tic + 1, dump: tic });
const t = r.dump || [];
if (r.error) console.log('TS error:', r.error.split('\n').slice(0, 6).join('\n'));
let shown = 0; let thinker = -1;
for (let i = 0; i < Math.max(c.length, t.length) && shown < 25; i++) {
  if (c[i]?.startsWith('th.kind')) thinker++;
  if (c[i] !== t[i]) { console.log(`#${i} (thinker ${thinker}) C: ${c[i]}   TS: ${t[i]}`); shown++; }
}
console.log(`C fields ${c.length}, TS fields ${t.length}, shown ${shown} differences`);
