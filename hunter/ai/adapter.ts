// Adapter: exposes the TypeScript core to the squad layer (squad.cjs) with the same interface the prototype used.
import { G } from '../ts/src/core/state';
import { G_Ticker } from '../ts/src/core/g_game';
import { boot } from '../ts/src/core/harness';
import { P_CheckSight } from '../ts/src/core/p_sight';
import { R_PointInSubsector, R_PointToAngle2 } from '../ts/src/core/r_main';
import { P_BlockLinesIterator } from '../ts/src/core/p_maputl';
import { PIT_CheckLine, P_TeleportMove } from '../ts/src/core/p_map';
import { P_MobjThinker, P_SetMobjState } from '../ts/src/core/p_mobj';
import { QuitSignal } from '../ts/src/core/stubs';

const HOOK: { goal: any; hold: any } = { goal: null, hold: null };
G.mobHook = { goal: (m) => (HOOK.goal ? HOOK.goal(m) : null), hold: (m) => (HOOK.hold ? !!HOOK.hold(m) : false) };

function lineCheck(t: any, x: number, y: number) {
  const f = R_PointInSubsector(x, y);
  G.tmthing = t; G.tmflags = t.flags; G.tmx = x; G.tmy = y;
  G.tmbbox[0] = y + t.radius; G.tmbbox[1] = y - t.radius; G.tmbbox[3] = x + t.radius; G.tmbbox[2] = x - t.radius;
  G.ceilingline = null; G.tmfloorz = G.tmdropoffz = f.sector.floorheight; G.tmceilingz = f.sector.ceilingheight;
  G.validcount++; G.numspechit = 0;
  const xl = (G.tmbbox[2] - G.bmaporgx) >> 23, xh = (G.tmbbox[3] - G.bmaporgx) >> 23;
  const yl = (G.tmbbox[1] - G.bmaporgy) >> 23, yh = (G.tmbbox[0] - G.bmaporgy) >> 23;
  for (let bx = xl; bx <= xh; bx++) for (let by = yl; by <= yh; by++) if (!P_BlockLinesIterator(bx, by, PIT_CheckLine)) return null;
  return { f: G.tmfloorz, c: G.tmceilingz, d: G.tmdropoffz };
}

export const C: any = {
  s: G, HOOK, MOBJ: P_MobjThinker, End: QuitSignal,
  start(iwad: Uint8Array, name: string, demo: Uint8Array) { boot(iwad, name, demo); },
  tic() { G_Ticker(); },
  lineCheck,
  teleport: (m: any, x: number, y: number) => P_TeleportMove(m, x, y),
  wake: (m: any) => P_SetMobjState(m, m.info.seestate),
  sight: (a: any, b: any) => P_CheckSight(a, b),
  subsector: (x: number, y: number) => R_PointInSubsector(x, y),
  angleTo: (x1: number, y1: number, x2: number, y2: number) => R_PointToAngle2(x1, y1, x2, y2),
};
