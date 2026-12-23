// Port of p_telept.c (1997 source release, GPLv2). Transliterated; see notes/objects.md
import { G } from './state';
import { thinker_t, mobj_t, line_t, sector_t } from './defs';
import * as C from './consts';
import { finesine, finecosine } from './data';
import { S_StartSound } from './stubs';
import { P_TeleportMove } from './p_map';
import { P_MobjThinker, P_SpawnMobj } from './p_mobj';

//
// TELEPORTATION
//
export function EV_Teleport(line: line_t, side: number, thing: mobj_t): number {
    let i: number;
    let tag: number;
    let m: mobj_t;
    let fog: mobj_t;
    let an: number;     // unsigned
    let thinker: thinker_t;
    let sector: sector_t;
    let oldx: number;
    let oldy: number;
    let oldz: number;

    // don't teleport missiles
    if (thing.flags & C.MF_MISSILE)
        return 0;

    // Don't teleport if hit back of line,
    //  so you can get out of teleporter.
    if (side === 1)
        return 0;

    tag = line.tag;
    for (i = 0; i < G.numsectors; i++) {
        if (G.sectors[i].tag === tag) {
            thinker = G.thinkercap.next;
            for (thinker = G.thinkercap.next;
                thinker !== G.thinkercap;
                thinker = thinker.next) {
                // not a mobj
                if (thinker.function !== P_MobjThinker)
                    continue;

                m = thinker as mobj_t;

                // not a teleportman
                if (m.type !== C.MT_TELEPORTMAN)
                    continue;

                sector = m.subsector.sector;
                // wrong sector (C: sector-sectors != i)
                if (sector !== G.sectors[i])
                    continue;

                oldx = thing.x;
                oldy = thing.y;
                oldz = thing.z;

                if (!P_TeleportMove(thing, m.x, m.y))
                    return 0;

                thing.z = thing.floorz;  //fixme: not needed?
                if (thing.player)
                    thing.player.viewz = (thing.z + thing.player.viewheight) | 0;

                // spawn teleport fog at source and destination
                fog = P_SpawnMobj(oldx, oldy, oldz, C.MT_TFOG);
                S_StartSound(fog, C.sfx_telept);
                an = m.angle >>> C.ANGLETOFINESHIFT;
                fog = P_SpawnMobj((m.x + 20 * finecosine[an]) | 0, (m.y + 20 * finesine[an]) | 0,
                    thing.z, C.MT_TFOG);

                // emit sound, where?
                S_StartSound(fog, C.sfx_telept);

                // don't move for a bit
                if (thing.player)
                    thing.reactiontime = 18;

                thing.angle = m.angle;
                thing.momx = thing.momy = thing.momz = 0;
                return 1;
            }
        }
    }
    return 0;
}
