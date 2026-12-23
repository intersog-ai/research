// Replay a recorded MAP11 run that overflows spechit; compare with the C oracle's hashes up to its crash.
import { readFileSync } from 'node:fs';
import { run } from '../src/core/run';
import { G } from '../src/core/state';
const [demo, goldPath, strict] = process.argv.slice(2);
G.spechitStrict = strict === 'strict';
const events: string[] = [];
G.onSpechitOverflow = (n) => events.push(`tic ${G.gametic}: ${n} special lines in one move`);
const r = run({ iwad: new URL('../../oracle/wad/doom2.wad', import.meta.url).pathname, demo });
const gold = readFileSync(goldPath, 'utf8').split('\n').filter(l => l && !l.startsWith('#'));
let same = 0; while (same < gold.length && gold[same] === r.lines[same]) same++;
console.log(JSON.stringify({ demo: demo.split('/').pop(), strict: !!G.spechitStrict, tsLines: r.lines.length, oracleLinesBeforeCrash: gold.length, identicalPrefix: same, error: r.error?.split('\n')[0] ?? null, overflows: G.spechitOverflows, events: events.slice(0, 5) }));
