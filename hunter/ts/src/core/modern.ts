// Modern movement for the person. NOT in the 1997 source: used only when G.modern is set (the 3D game). Every number here is ours.
import { G } from './state';
import * as C from './consts';
import { finecosine, finesine } from './data';
import { P_CheckPosition, P_TryMove } from './p_map';

export const M = {
  top: 1.5625 / (1 - 0.90625),   // top speed, map units per tic: exactly what the original reaches running straight ahead
  walk: 0.5,
  start: 0.40,                   // share of the missing speed gained per tic
  stop: 0.45,                    // share of the speed lost per tic with no key held (original: 0.094)
  air: 0.08,                     // steering in the air (original: none)
  sub: 6,                        // the move is made in steps of at most 6 units
  bob: 0.25,
  swap: 16,                      // weapon change, units per tic (original: 6)
};
export const isModern = (mo: any): boolean => (G as any).modern === true && !!mo && !!mo.player && (mo === G.players[0].mo || (G as any).modernHunter === true);

export function modernSteer(mo: any, cmd: any, onground: any): void {
  let f = cmd.forwardmove / 50, s = cmd.sidemove / 40; const n = Math.hypot(f, s); if (n > 1) { f /= n; s /= n; }
  const a = mo.angle >>> C.ANGLETOFINESHIFT, c = finecosine[a] / 65536, d = finesine[a] / 65536, F = C.FRACUNIT;
  const wx = (f * c + s * d) * M.top * F, wy = (f * d - s * c) * M.top * F, k = !onground ? (n ? M.air : 0) : n ? M.start : M.stop;
  mo.momx = Math.trunc(mo.momx + (wx - mo.momx) * k); mo.momy = Math.trunc(mo.momy + (wy - mo.momy) * k);
  if (!n && Math.hypot(mo.momx, mo.momy) < F / 4) mo.momx = mo.momy = 0;
}
export function fits(mo: any, x: number, y: number): boolean {
  const fl = mo.flags; mo.flags &= ~0x800;   // looking is not picking up
  const ok = P_CheckPosition(mo, x, y); mo.flags = fl; if (!ok) return false;
  return ((G.tmceilingz - G.tmfloorz) | 0) >= mo.height && ((G.tmceilingz - mo.z) | 0) >= mo.height && ((G.tmfloorz - mo.z) | 0) <= 24 * C.FRACUNIT;
}
const ANG = [8, 16, 26, 38, 50, 62, 74, 84].map(v => v * Math.PI / 180);
// Move in small steps. A blocked step turns along the wall by the smallest angle that is free and keeps the share of speed that points that way.
export function modernMove(mo: any): void {
  const F = C.FRACUNIT, lim = 30 * F; mo.momx = Math.max(-lim, Math.min(lim, mo.momx)); mo.momy = Math.max(-lim, Math.min(lim, mo.momy));
  const x0 = mo.x, y0 = mo.y, len = Math.hypot(mo.momx, mo.momy), n = Math.max(1, Math.ceil(len / (M.sub * F))); let dx = mo.momx / n, dy = mo.momy / n, hit = false;
  for (let i = 0; i < n; i++) {
    const go = (x: number, y: number) => P_TryMove(mo, (mo.x + Math.trunc(x)) | 0, (mo.y + Math.trunc(y)) | 0);
    if (go(dx, dy)) continue; hit = true;
    let best = 0, sg = 0;
    const rot = (t: number, g: number) => { const c = Math.cos(t), s = Math.sin(t) * g; return [(dx * c - dy * s) * c, (dx * s + dy * c) * c]; }, ok = (t: number, g: number) => { const [x, y] = rot(t, g); return fits(mo, (mo.x + Math.trunc(x)) | 0, (mo.y + Math.trunc(y)) | 0); };
    for (const t of ANG) { const l = ok(t, 1), r = ok(t, -1); if (l || r) { best = t; sg = l ? 1 : -1; break; } }
    if (sg) { let lo = 0; for (const t of ANG) if (t < best) lo = t; for (let k = 0; k < 4; k++) { const m = (lo + best) / 2; if (ok(m, sg)) best = m; else lo = m; } const [x, y] = rot(best, sg); if (go(x, y)) continue; }
    // straight into a wall: close the gap, then stop
    for (let k = 1; k < 5; k++) if (go(dx / 2 ** k, dy / 2 ** k)) break;
    break;
  }
  if (hit) { mo.momx = (mo.x - x0) | 0; mo.momy = (mo.y - y0) | 0; }
}
