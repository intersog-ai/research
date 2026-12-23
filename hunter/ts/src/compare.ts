// Compare the TypeScript core with the oracle's golden runs. Usage: npx tsx src/compare.ts all|g01 [--dump]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { run } from './core/run';
const GOLD = new URL('../../golden/', import.meta.url).pathname;
const IWAD = process.env.IWAD || new URL('../../oracle/wad/doom2.wad', import.meta.url).pathname;
const ids = process.argv[2] === 'all' || !process.argv[2]
  ? readFileSync(GOLD + 'runs.txt', 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split(' ')[0])
  : process.argv.slice(2).filter(a => !a.startsWith('--'));
let total = 0, ok = 0;
for (const id of ids) {
  const gold = readFileSync(GOLD + `${process.env.HASHES || 'hashes'}/${id}.txt`, 'utf8').split('\n').filter(l => l && !l.startsWith('#'));
  // each run gets a fresh process state: run them one id per process via the cli for full isolation
  const r = run({ iwad: IWAD, demo: GOLD + `demos/${id}.lmp` });
  let firstBad = -1;
  for (let i = 0; i < Math.max(gold.length, r.lines.length); i++) if (gold[i] !== r.lines[i]) { firstBad = i; break; }
  const tics = gold.length - 1; total += tics;
  if (firstBad < 0) { ok += tics; console.log(`${id} OK ${tics} tics`); }
  else console.log(`${id} DIVERGES at line ${firstBad}: gold=${gold[firstBad]} ts=${r.lines[firstBad]}${r.error ? '\n  error: ' + r.error.split('\n').slice(0, 4).join('\n  ') : ''}`);
  if (ids.length > 1) break; // one run per process (module state is global); use compare-all.sh for many
}
console.log(`matched ${ok} of ${total} tics`);
