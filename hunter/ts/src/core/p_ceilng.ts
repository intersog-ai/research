// Port of p_ceilng.c (1997 source release, GPLv2). Transliterated; see notes/world.md
import { G } from './state';
import { line_t, sector_t, ceiling_t } from './defs';
import * as C from './consts';
import { idiv } from './cint';
import { S_StartSound } from './stubs';
import { P_AddThinker, P_RemoveThinker } from './p_tick';
import { P_FindSectorFromLineTag, P_FindHighestCeilingSurrounding } from './p_spec';
import { T_MovePlane } from './p_floor';

//
// CEILINGS
//

// ceiling_t* activeceilings[MAXCEILINGS]: G.activeceilings

//
// T_MoveCeiling
//
export function T_MoveCeiling(ceiling: ceiling_t): void {
    let res: number;

    switch (ceiling.direction) {
        case 0:
            // IN STASIS
            break;
        case 1:
            // UP
            res = T_MovePlane(ceiling.sector,
                ceiling.speed,
                ceiling.topheight,
                0, 1, ceiling.direction);

            if (!(G.leveltime & 7)) {
                switch (ceiling.type) {
                    case C.silentCrushAndRaise:
                        break;
                    default:
                        S_StartSound(ceiling.sector.soundorg,
                            C.sfx_stnmov);
                        // ?
                        break;
                }
            }

            if (res === C.pastdest) {
                switch (ceiling.type) {
                    case C.raiseToHighest:
                        P_RemoveActiveCeiling(ceiling);
                        break;

                    case C.silentCrushAndRaise:
                        S_StartSound(ceiling.sector.soundorg,
                            C.sfx_pstop);
                    // fall through
                    case C.fastCrushAndRaise:
                    case C.crushAndRaise:
                        ceiling.direction = -1;
                        break;

                    default:
                        break;
                }
            }
            break;

        case -1:
            // DOWN
            res = T_MovePlane(ceiling.sector,
                ceiling.speed,
                ceiling.bottomheight,
                ceiling.crush, 1, ceiling.direction);

            if (!(G.leveltime & 7)) {
                switch (ceiling.type) {
                    case C.silentCrushAndRaise: break;
                    default:
                        S_StartSound(ceiling.sector.soundorg,
                            C.sfx_stnmov);
                }
            }

            if (res === C.pastdest) {
                switch (ceiling.type) {
                    case C.silentCrushAndRaise:
                        S_StartSound(ceiling.sector.soundorg,
                            C.sfx_pstop);
                    // fall through
                    case C.crushAndRaise:
                        ceiling.speed = C.CEILSPEED;
                    // fall through
                    case C.fastCrushAndRaise:
                        ceiling.direction = 1;
                        break;

                    case C.lowerAndCrush:
                    case C.lowerToFloor:
                        P_RemoveActiveCeiling(ceiling);
                        break;

                    default:
                        break;
                }
            } else // ( res != pastdest )
            {
                if (res === C.crushed) {
                    switch (ceiling.type) {
                        case C.silentCrushAndRaise:
                        case C.crushAndRaise:
                        case C.lowerAndCrush:
                            ceiling.speed = idiv(C.CEILSPEED, 8);
                            break;

                        default:
                            break;
                    }
                }
            }
            break;
    }
}

//
// EV_DoCeiling
// Move a ceiling up/down and all around!
//
export function EV_DoCeiling(line: line_t, type: number): number {
    let secnum: number;
    let rtn: number;
    let sec: sector_t;
    let ceiling: ceiling_t;

    secnum = -1;
    rtn = 0;

    //	Reactivate in-stasis ceilings...for certain types.
    switch (type) {
        case C.fastCrushAndRaise:
        case C.silentCrushAndRaise:
        case C.crushAndRaise:
            P_ActivateInStasisCeiling(line);
        // fall through
        default:
            break;
    }

    while ((secnum = P_FindSectorFromLineTag(line, secnum)) >= 0) {
        sec = G.sectors[secnum];
        if (sec.specialdata)
            continue;

        // new door thinker
        rtn = 1;
        ceiling = new ceiling_t(); // Z_Malloc (PU_LEVSPEC): some fields stay uninitialized in C
        P_AddThinker(ceiling);
        sec.specialdata = ceiling;
        ceiling.function = T_MoveCeiling;
        ceiling.sector = sec;
        ceiling.crush = 0;

        switch (type) {
            case C.fastCrushAndRaise:
                ceiling.crush = 1;
                ceiling.topheight = sec.ceilingheight;
                ceiling.bottomheight = (sec.floorheight + (8 * C.FRACUNIT)) | 0;
                ceiling.direction = -1;
                ceiling.speed = C.CEILSPEED * 2;
                break;

            case C.silentCrushAndRaise:
            case C.crushAndRaise:
                ceiling.crush = 1;
                ceiling.topheight = sec.ceilingheight;
            // fall through
            case C.lowerAndCrush:
            case C.lowerToFloor:
                ceiling.bottomheight = sec.floorheight;
                if (type !== C.lowerToFloor)
                    ceiling.bottomheight = (ceiling.bottomheight + 8 * C.FRACUNIT) | 0;
                ceiling.direction = -1;
                ceiling.speed = C.CEILSPEED;
                break;

            case C.raiseToHighest:
                ceiling.topheight = P_FindHighestCeilingSurrounding(sec);
                ceiling.direction = 1;
                ceiling.speed = C.CEILSPEED;
                break;
        }

        ceiling.tag = sec.tag;
        ceiling.type = type;
        P_AddActiveCeiling(ceiling);
    }
    return rtn;
}

//
// Add an active ceiling
//
export function P_AddActiveCeiling(c: ceiling_t): void {
    let i: number;

    for (i = 0; i < C.MAXCEILINGS; i++) {
        if (G.activeceilings[i] === null) {
            G.activeceilings[i] = c;
            return;
        }
    }
    // C: when all MAXCEILINGS slots are taken the ceiling is silently not tracked (no error, no overrun).
}

//
// Remove a ceiling's thinker
//
export function P_RemoveActiveCeiling(c: ceiling_t): void {
    let i: number;

    for (i = 0; i < C.MAXCEILINGS; i++) {
        if (G.activeceilings[i] === c) {
            G.activeceilings[i].sector.specialdata = null;
            P_RemoveThinker(G.activeceilings[i]);
            G.activeceilings[i] = null;
            break;
        }
    }
}

//
// Restart a ceiling that's in-stasis
//
export function P_ActivateInStasisCeiling(line: line_t): void {
    let i: number;

    for (i = 0; i < C.MAXCEILINGS; i++) {
        if (G.activeceilings[i]
            && (G.activeceilings[i].tag === line.tag)
            && (G.activeceilings[i].direction === 0)) {
            G.activeceilings[i].direction = G.activeceilings[i].olddirection;
            G.activeceilings[i].function
                = T_MoveCeiling;
        }
    }
}

//
// EV_CeilingCrushStop
// Stop a ceiling from crushing!
//
export function EV_CeilingCrushStop(line: line_t): number {
    let i: number;
    let rtn: number;

    rtn = 0;
    for (i = 0; i < C.MAXCEILINGS; i++) {
        if (G.activeceilings[i]
            && (G.activeceilings[i].tag === line.tag)
            && (G.activeceilings[i].direction !== 0)) {
            G.activeceilings[i].olddirection = G.activeceilings[i].direction;
            G.activeceilings[i].function = null;
            G.activeceilings[i].direction = 0;		// in-stasis
            rtn = 1;
        }
    }

    return rtn;
}
