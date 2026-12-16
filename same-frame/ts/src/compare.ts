// Equivalence check: run the TS core with a golden run's inputs, compare every frame line to the oracle.
// usage: tsx src/compare.ts <runId|all> [--maxFrames N]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { run, ToolStep } from './core/harness';
const root = join(__dirname, '..', '..');
const runs = readFileSync(join(root, 'golden/runs.txt'), 'utf8').trim().split('\n').map(l => l.trim().split(/\s+/));
const build = (p = 'golden/build7.txt'): ToolStep[] => readFileSync(join(root, p), 'utf8').trim().split('\n').map(l => { const [f, tool, x, y] = l.split(/\s+/).map(Number); return { f, tool, x, y }; });
const want = process.argv[2] ?? 'all';
const maxIx = process.argv.indexOf('--maxFrames'); const maxF = maxIx > 0 ? +process.argv[maxIx + 1] : Infinity;
let failed = 0;
for (const [id, mode, a, b, c] of runs) {
  if (want !== 'all' && want !== id) continue;
  const gold = gunzipSync(readFileSync(join(root, 'golden', id + '.jsonl.gz'))).toString().trim().split('\n');
  const anim = mode.startsWith('anim_'); const disasters = mode.includes('dis_'); let m = mode.replace('anim_', '').replace('dis_', '');
  const fz = m.match(/fuzz(\d+)$/); const fuzzFile = fz ? `golden/fuzz${fz[1]}.txt` : null; m = m.replace(/fuzz\d+$/, '');
  const frames = Math.min(+(m === 'load' || m === 'scen' ? c : b), maxF);
  let first: string | null = null; let n = 0;
  try {
    const opts = m === 'scen'
      ? { mode: 'scen' as const, scenario: +a, scenarioFile: (fn: string) => new Uint8Array(readFileSync(join(root, 'res', fn))), seed: +b, frames: Math.min(+c, maxF), disasters, anim }
      : m === 'load'
      ? { mode: 'load' as const, city: new Uint8Array(readFileSync(join(root, 'cities', a))), cityName: a, seed: +b, frames, disasters, anim, script: fuzzFile ? build(fuzzFile) : [] }
      : { mode: 'gen' as const, seed: +a, frames, disasters, script: m === 'genbuild' ? build() : fuzzFile ? build(fuzzFile) : [] };
    run({ ...opts, onFrame: (line) => {
      if (first) return;
      const g = gold[n]; if (line !== g) {
        const A = JSON.parse(line), B = JSON.parse(g); const diff = Object.keys(B).filter(k => A[k] !== B[k]);
        first = `frame ${n}: ${diff.map(k => `${k} ts=${A[k]} c=${B[k]}`).join(', ')}`;
      }
      n++;
    } });
  } catch (e) { first = first ?? `exception at frame ${n}: ${(e as Error).stack?.split('\n').slice(0, 4).join(' | ')}`; }
  if (first) failed++;
  console.log(`${id} ${first ? 'DIVERGES ' + first : `MATCH ${n} frames`}`);
}
process.exit(failed ? 1 : 0);
