// Node driver for the harness: the twin of the oracle loop.
import { readFileSync } from 'node:fs';
import { G } from './state';
import { QuitSignal } from './stubs';
import { G_Ticker } from './g_game';
import { boot, hashState, setDump, setCurtic, dumpOut } from './harness';
export interface RunOptions { iwad: string; demo: string; maxtics?: number; dump?: number; onTic?: (tic: number, hash: number) => boolean | void; }
export function run(o: RunOptions): { lines: string[]; dump: string[] | null; error?: string } {
  const name = o.demo.replace(/^.*\//, '').replace(/\.lmp$/i, '');
  boot(readFileSync(o.iwad), name, readFileSync(o.demo));
  const lines: string[] = [];
  setDump(o.dump ?? -1, o.dump !== undefined);
  const max = o.maxtics ?? 1000000;
  try {
    for (;;) {
      G_Ticker();
      setCurtic(G.gametic);
      const hv = hashState();
      lines.push(`${G.gametic} ${hv.toString(16).padStart(8, '0')}`);
      if (o.onTic && o.onTic(G.gametic, hv) === false) break;
      G.gametic++;
      if (G.gametic >= max) break;
    }
  } catch (e) {
    if (!(e instanceof QuitSignal)) return { lines, dump: dumpOut, error: String((e as Error).stack || e) };
  }
  lines.push(`end ${G.gametic}`);
  return { lines, dump: dumpOut };
}
