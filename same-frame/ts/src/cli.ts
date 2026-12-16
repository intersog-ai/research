// node cli: tsx src/cli.ts gen <seed> <frames> [script] | load <city.cty> <seed> <frames> [script]
import { readFileSync } from 'node:fs';
import { run, ToolStep } from './core/harness';
const a = process.argv.slice(2);
const parseScript = (p?: string): ToolStep[] => p ? readFileSync(p, 'utf8').trim().split(/\s+/).map(Number).reduce((acc: ToolStep[], v, i, arr) => { if (i % 4 === 0) acc.push({ f: arr[i], tool: arr[i + 1], x: arr[i + 2], y: arr[i + 3] }); return acc; }, []) : [];
const disasters = !!process.env.DISASTERS; const anim = !!process.env.ANIM;
const onFrame = (l: string) => process.stdout.write(l + '\n');
if (a[0] === 'gen') run({ mode: 'gen', seed: +a[1], frames: +a[2], script: parseScript(a[3]), disasters, anim, onFrame });
else run({ mode: 'load', city: new Uint8Array(readFileSync(a[1])), cityName: a[1], seed: +a[2], frames: +a[3], script: parseScript(a[4]), disasters, anim, onFrame });
