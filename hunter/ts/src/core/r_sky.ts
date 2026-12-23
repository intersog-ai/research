// Port of r_sky.c (1997 source release, GPLv2). Transliterated; see notes/game.md
import { G } from './state';
import * as C from './consts';

//
// sky mapping
//
// skyflatnum and skytexture are in G. skytexturemid is missing from G:
G.skytexturemid ??= 0;

//
// R_InitSkyMap
// Called whenever the view size changes.
//
export function R_InitSkyMap(): void {
  // skyflatnum = R_FlatNumForName ( SKYFLATNAME );
  // (commented out in the C: skyflatnum is set by G_DoLoadLevel)
  G.skytexturemid = 100 * C.FRACUNIT;
}
