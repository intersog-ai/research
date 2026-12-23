// Port of p_plats.c (1997 source release, GPLv2). Transliterated; see notes/world.md
import { G } from './state';
import { line_t, sector_t, plat_t } from './defs';
import * as C from './consts';
import { idiv } from './cint';
import { I_Error, S_StartSound } from './stubs';
import { P_Random } from './m_random';
import { P_AddThinker, P_RemoveThinker } from './p_tick';
import { P_FindSectorFromLineTag, P_FindNextHighestFloor, P_FindLowestFloorSurrounding, P_FindHighestFloorSurrounding } from './p_spec';
import { T_MovePlane } from './p_floor';

// plat_t* activeplats[MAXPLATS]: G.activeplats

//
// Move a plat up and down
//
export function T_PlatRaise(plat: plat_t): void {
    let res: number;

    switch (plat.status) {
        case C.up:
            res = T_MovePlane(plat.sector,
                plat.speed,
                plat.high,
                plat.crush, 0, 1);

            if (plat.type === C.raiseAndChange
                || plat.type === C.raiseToNearestAndChange) {
                if (!(G.leveltime & 7))
                    S_StartSound(plat.sector.soundorg,
                        C.sfx_stnmov);
            }

            if (res === C.crushed && (!plat.crush)) {
                plat.count = plat.wait;
                plat.status = C.down;
                S_StartSound(plat.sector.soundorg,
                    C.sfx_pstart);
            } else {
                if (res === C.pastdest) {
                    plat.count = plat.wait;
                    plat.status = C.waiting;
                    S_StartSound(plat.sector.soundorg,
                        C.sfx_pstop);

                    switch (plat.type) {
                        case C.blazeDWUS:
                        case C.downWaitUpStay:
                            P_RemoveActivePlat(plat);
                            break;

                        case C.raiseAndChange:
                        case C.raiseToNearestAndChange:
                            P_RemoveActivePlat(plat);
                            break;

                        default:
                            break;
                    }
                }
            }
            break;

        case C.down:
            res = T_MovePlane(plat.sector, plat.speed, plat.low, 0, 0, -1);

            if (res === C.pastdest) {
                plat.count = plat.wait;
                plat.status = C.waiting;
                S_StartSound(plat.sector.soundorg, C.sfx_pstop);
            }
            break;

        case C.waiting:
            if (!(plat.count = (plat.count - 1) | 0)) {
                if (plat.sector.floorheight === plat.low)
                    plat.status = C.up;
                else
                    plat.status = C.down;
                S_StartSound(plat.sector.soundorg, C.sfx_pstart);
            }
        // fall through
        case C.in_stasis:
            break;
    }
}

//
// Do Platforms
//  "amount" is only used for SOME platforms.
//
export function EV_DoPlat(line: line_t, type: number, amount: number): number {
    let plat: plat_t;
    let secnum: number;
    let rtn: number;
    let sec: sector_t;

    secnum = -1;
    rtn = 0;

    //	Activate all <type> plats that are in_stasis
    switch (type) {
        case C.perpetualRaise:
            P_ActivateInStasis(line.tag);
            break;

        default:
            break;
    }

    while ((secnum = P_FindSectorFromLineTag(line, secnum)) >= 0) {
        sec = G.sectors[secnum];

        if (sec.specialdata)
            continue;

        // Find lowest & highest floors around sector
        rtn = 1;
        plat = new plat_t(); // Z_Malloc (PU_LEVSPEC): some fields stay uninitialized in C
        P_AddThinker(plat);

        plat.type = type;
        plat.sector = sec;
        plat.sector.specialdata = plat;
        plat.function = T_PlatRaise;
        plat.crush = 0;
        plat.tag = line.tag;

        switch (type) {
            case C.raiseToNearestAndChange:
                plat.speed = idiv(C.PLATSPEED, 2);
                sec.floorpic = G.sides[line.sidenum[0]].sector.floorpic;
                plat.high = P_FindNextHighestFloor(sec, sec.floorheight);
                plat.wait = 0;
                plat.status = C.up;
                // NO MORE DAMAGE, IF APPLICABLE
                sec.special = 0;

                S_StartSound(sec.soundorg, C.sfx_stnmov);
                break;

            case C.raiseAndChange:
                plat.speed = idiv(C.PLATSPEED, 2);
                sec.floorpic = G.sides[line.sidenum[0]].sector.floorpic;
                plat.high = (sec.floorheight + Math.imul(amount, C.FRACUNIT)) | 0;
                plat.wait = 0;
                plat.status = C.up;

                S_StartSound(sec.soundorg, C.sfx_stnmov);
                break;

            case C.downWaitUpStay:
                plat.speed = C.PLATSPEED * 4;
                plat.low = P_FindLowestFloorSurrounding(sec);

                if (plat.low > sec.floorheight)
                    plat.low = sec.floorheight;

                plat.high = sec.floorheight;
                plat.wait = 35 * C.PLATWAIT;
                plat.status = C.down;
                S_StartSound(sec.soundorg, C.sfx_pstart);
                break;

            case C.blazeDWUS:
                plat.speed = C.PLATSPEED * 8;
                plat.low = P_FindLowestFloorSurrounding(sec);

                if (plat.low > sec.floorheight)
                    plat.low = sec.floorheight;

                plat.high = sec.floorheight;
                plat.wait = 35 * C.PLATWAIT;
                plat.status = C.down;
                S_StartSound(sec.soundorg, C.sfx_pstart);
                break;

            case C.perpetualRaise:
                plat.speed = C.PLATSPEED;
                plat.low = P_FindLowestFloorSurrounding(sec);

                if (plat.low > sec.floorheight)
                    plat.low = sec.floorheight;

                plat.high = P_FindHighestFloorSurrounding(sec);

                if (plat.high < sec.floorheight)
                    plat.high = sec.floorheight;

                plat.wait = 35 * C.PLATWAIT;
                plat.status = P_Random() & 1;

                S_StartSound(sec.soundorg, C.sfx_pstart);
                break;
        }
        P_AddActivePlat(plat);
    }
    return rtn;
}

export function P_ActivateInStasis(tag: number): void {
    let i: number;

    for (i = 0; i < C.MAXPLATS; i++)
        if (G.activeplats[i]
            && (G.activeplats[i]).tag === tag
            && (G.activeplats[i]).status === C.in_stasis) {
            (G.activeplats[i]).status = (G.activeplats[i]).oldstatus;
            (G.activeplats[i]).function
                = T_PlatRaise;
        }
}

export function EV_StopPlat(line: line_t): void {
    let j: number;

    for (j = 0; j < C.MAXPLATS; j++)
        if (G.activeplats[j]
            && ((G.activeplats[j]).status !== C.in_stasis)
            && ((G.activeplats[j]).tag === line.tag)) {
            (G.activeplats[j]).oldstatus = (G.activeplats[j]).status;
            (G.activeplats[j]).status = C.in_stasis;
            (G.activeplats[j]).function = null;
        }
}

export function P_AddActivePlat(plat: plat_t): void {
    let i: number;

    for (i = 0; i < C.MAXPLATS; i++)
        if (G.activeplats[i] === null) {
            G.activeplats[i] = plat;
            return;
        }
    I_Error('P_AddActivePlat: no more plats!');
}

export function P_RemoveActivePlat(plat: plat_t): void {
    let i: number;
    for (i = 0; i < C.MAXPLATS; i++)
        if (plat === G.activeplats[i]) {
            (G.activeplats[i]).sector.specialdata = null;
            P_RemoveThinker((G.activeplats[i]));
            G.activeplats[i] = null;

            return;
        }
    I_Error('P_RemoveActivePlat: can\'t find plat!');
}
