// Port of p_floor.c (1997 source release, GPLv2). Transliterated; see notes/world.md
import { G } from './state';
import { line_t, sector_t, side_t, floormove_t } from './defs';
import * as C from './consts';
import { s16, idiv } from './cint';
import { S_StartSound } from './stubs';
import { P_AddThinker, P_RemoveThinker } from './p_tick';
import { P_ChangeSector } from './p_map';
import {
    P_FindSectorFromLineTag, P_FindHighestFloorSurrounding, P_FindLowestFloorSurrounding,
    P_FindLowestCeilingSurrounding, P_FindNextHighestFloor, twoSided, getSide, getSector,
} from './p_spec';

//
// FLOORS
//

//
// Move a plane (floor or ceiling) and check for crushing
//
// boolean crush and the boolean result of P_ChangeSector: C compares them with `== true` (1).
export function T_MovePlane(sector: sector_t, speed: number, dest: number, crush: number,
    floorOrCeiling: number, direction: number): number {
    let flag: number;
    let lastpos: number;

    switch (floorOrCeiling) {
        case 0:
            // FLOOR
            switch (direction) {
                case -1:
                    // DOWN
                    if (((sector.floorheight - speed) | 0) < dest) {
                        lastpos = sector.floorheight;
                        sector.floorheight = dest;
                        flag = Number(P_ChangeSector(sector, crush));
                        if (flag === 1) {
                            sector.floorheight = lastpos;
                            P_ChangeSector(sector, crush);
                            //return crushed;
                        }
                        return C.pastdest;
                    } else {
                        lastpos = sector.floorheight;
                        sector.floorheight = (sector.floorheight - speed) | 0;
                        flag = Number(P_ChangeSector(sector, crush));
                        if (flag === 1) {
                            sector.floorheight = lastpos;
                            P_ChangeSector(sector, crush);
                            return C.crushed;
                        }
                    }
                    break;

                case 1:
                    // UP
                    if (((sector.floorheight + speed) | 0) > dest) {
                        lastpos = sector.floorheight;
                        sector.floorheight = dest;
                        flag = Number(P_ChangeSector(sector, crush));
                        if (flag === 1) {
                            sector.floorheight = lastpos;
                            P_ChangeSector(sector, crush);
                            //return crushed;
                        }
                        return C.pastdest;
                    } else {
                        // COULD GET CRUSHED
                        lastpos = sector.floorheight;
                        sector.floorheight = (sector.floorheight + speed) | 0;
                        flag = Number(P_ChangeSector(sector, crush));
                        if (flag === 1) {
                            if (Number(crush) === 1)
                                return C.crushed;
                            sector.floorheight = lastpos;
                            P_ChangeSector(sector, crush);
                            return C.crushed;
                        }
                    }
                    break;
            }
            break;

        case 1:
            // CEILING
            switch (direction) {
                case -1:
                    // DOWN
                    if (((sector.ceilingheight - speed) | 0) < dest) {
                        lastpos = sector.ceilingheight;
                        sector.ceilingheight = dest;
                        flag = Number(P_ChangeSector(sector, crush));

                        if (flag === 1) {
                            sector.ceilingheight = lastpos;
                            P_ChangeSector(sector, crush);
                            //return crushed;
                        }
                        return C.pastdest;
                    } else {
                        // COULD GET CRUSHED
                        lastpos = sector.ceilingheight;
                        sector.ceilingheight = (sector.ceilingheight - speed) | 0;
                        flag = Number(P_ChangeSector(sector, crush));

                        if (flag === 1) {
                            if (Number(crush) === 1)
                                return C.crushed;
                            sector.ceilingheight = lastpos;
                            P_ChangeSector(sector, crush);
                            return C.crushed;
                        }
                    }
                    break;

                case 1:
                    // UP
                    if (((sector.ceilingheight + speed) | 0) > dest) {
                        lastpos = sector.ceilingheight;
                        sector.ceilingheight = dest;
                        flag = Number(P_ChangeSector(sector, crush));
                        if (flag === 1) {
                            sector.ceilingheight = lastpos;
                            P_ChangeSector(sector, crush);
                            //return crushed;
                        }
                        return C.pastdest;
                    } else {
                        lastpos = sector.ceilingheight;
                        sector.ceilingheight = (sector.ceilingheight + speed) | 0;
                        flag = Number(P_ChangeSector(sector, crush));
                        // UNUSED (#if 0 in C): the crushed check for a rising ceiling.
                    }
                    break;
            }
            break;

    }
    return C.ok;
}

//
// MOVE A FLOOR TO IT'S DESTINATION (UP OR DOWN)
//
export function T_MoveFloor(floor: floormove_t): void {
    let res: number;

    res = T_MovePlane(floor.sector,
        floor.speed,
        floor.floordestheight,
        floor.crush, 0, floor.direction);

    if (!(G.leveltime & 7))
        S_StartSound(floor.sector.soundorg,
            C.sfx_stnmov);

    if (res === C.pastdest) {
        floor.sector.specialdata = null;

        if (floor.direction === 1) {
            switch (floor.type) {
                case C.donutRaise:
                    floor.sector.special = s16(floor.newspecial);
                    floor.sector.floorpic = floor.texture;
                // fall through
                default:
                    break;
            }
        } else if (floor.direction === -1) {
            switch (floor.type) {
                case C.lowerAndChange:
                    floor.sector.special = s16(floor.newspecial);
                    floor.sector.floorpic = floor.texture;
                // fall through
                default:
                    break;
            }
        }
        P_RemoveThinker(floor);

        S_StartSound(floor.sector.soundorg,
            C.sfx_pstop);
    }

}

//
// HANDLE FLOOR TYPES
//
export function EV_DoFloor(line: line_t, floortype: number): number {
    let secnum: number;
    let rtn: number;
    let i: number;
    let sec: sector_t;
    let floor: floormove_t;

    secnum = -1;
    rtn = 0;
    while ((secnum = P_FindSectorFromLineTag(line, secnum)) >= 0) {
        sec = G.sectors[secnum];

        // ALREADY MOVING?  IF SO, KEEP GOING...
        if (sec.specialdata)
            continue;

        // new floor thinker
        rtn = 1;
        floor = new floormove_t(); // Z_Malloc (PU_LEVSPEC): newspecial, texture uninitialized in C
        P_AddThinker(floor);
        sec.specialdata = floor;
        floor.function = T_MoveFloor;
        floor.type = floortype;
        floor.crush = 0;

        switch (floortype) {
            case C.lowerFloor:
                floor.direction = -1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight =
                    P_FindHighestFloorSurrounding(sec);
                break;

            case C.lowerFloorToLowest:
                floor.direction = -1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight =
                    P_FindLowestFloorSurrounding(sec);
                break;

            case C.turboLower:
                floor.direction = -1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED * 4;
                floor.floordestheight =
                    P_FindHighestFloorSurrounding(sec);
                if (floor.floordestheight !== sec.floorheight)
                    floor.floordestheight = (floor.floordestheight + 8 * C.FRACUNIT) | 0;
                break;

            case C.raiseFloorCrush:
                floor.crush = 1;
            // fall through
            case C.raiseFloor:
                floor.direction = 1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight =
                    P_FindLowestCeilingSurrounding(sec);
                if (floor.floordestheight > sec.ceilingheight)
                    floor.floordestheight = sec.ceilingheight;
                floor.floordestheight = (floor.floordestheight - (8 * C.FRACUNIT) *
                    (floortype === C.raiseFloorCrush ? 1 : 0)) | 0;
                break;

            case C.raiseFloorTurbo:
                floor.direction = 1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED * 4;
                floor.floordestheight =
                    P_FindNextHighestFloor(sec, sec.floorheight);
                break;

            case C.raiseFloorToNearest:
                floor.direction = 1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight =
                    P_FindNextHighestFloor(sec, sec.floorheight);
                break;

            case C.raiseFloor24:
                floor.direction = 1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight = (floor.sector.floorheight +
                    24 * C.FRACUNIT) | 0;
                break;
            case C.raiseFloor512:
                floor.direction = 1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight = (floor.sector.floorheight +
                    512 * C.FRACUNIT) | 0;
                break;

            case C.raiseFloor24AndChange:
                floor.direction = 1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight = (floor.sector.floorheight +
                    24 * C.FRACUNIT) | 0;
                sec.floorpic = line.frontsector!.floorpic;
                sec.special = line.frontsector!.special;
                break;

            case C.raiseToTexture:
                {
                    let minsize = C.MAXINT;
                    let side: side_t;

                    floor.direction = 1;
                    floor.sector = sec;
                    floor.speed = C.FLOORSPEED;
                    for (i = 0; i < sec.linecount; i++) {
                        if (twoSided(secnum, i)) {
                            side = getSide(secnum, i, 0);
                            if (side.bottomtexture >= 0)
                                if (G.textureheight[side.bottomtexture] <
                                    minsize)
                                    minsize =
                                        G.textureheight[side.bottomtexture];
                            side = getSide(secnum, i, 1);
                            if (side.bottomtexture >= 0)
                                if (G.textureheight[side.bottomtexture] <
                                    minsize)
                                    minsize =
                                        G.textureheight[side.bottomtexture];
                        }
                    }
                    floor.floordestheight =
                        (floor.sector.floorheight + minsize) | 0;
                }
                break;

            case C.lowerAndChange:
                floor.direction = -1;
                floor.sector = sec;
                floor.speed = C.FLOORSPEED;
                floor.floordestheight =
                    P_FindLowestFloorSurrounding(sec);
                floor.texture = sec.floorpic;

                // C quirk kept: sec is reassigned inside this loop, so the loop bound
                // sec->linecount then reads the linecount of the sector just looked at.
                for (i = 0; i < sec.linecount; i++) {
                    if (twoSided(secnum, i)) {
                        if (getSide(secnum, i, 0).sector === G.sectors[secnum]) {
                            sec = getSector(secnum, i, 1);

                            if (sec.floorheight === floor.floordestheight) {
                                floor.texture = sec.floorpic;
                                floor.newspecial = sec.special;
                                break;
                            }
                        } else {
                            sec = getSector(secnum, i, 0);

                            if (sec.floorheight === floor.floordestheight) {
                                floor.texture = sec.floorpic;
                                floor.newspecial = sec.special;
                                break;
                            }
                        }
                    }
                }
            // fall through
            default:
                break;
        }
    }
    return rtn;
}

//
// BUILD A STAIRCASE!
//
export function EV_BuildStairs(line: line_t, type: number): number {
    let secnum: number;
    let height: number;
    let i: number;
    let newsecnum: number;
    let texture: number;
    let ok: number;
    let rtn: number;

    let sec: sector_t;
    let tsec: sector_t;

    let floor: floormove_t;

    let stairsize = 0; // uninitialized in C for an unknown type; only build8 and turbo16 reach here
    let speed = 0;

    secnum = -1;
    rtn = 0;
    while ((secnum = P_FindSectorFromLineTag(line, secnum)) >= 0) {
        sec = G.sectors[secnum];

        // ALREADY MOVING?  IF SO, KEEP GOING...
        if (sec.specialdata)
            continue;

        // new floor thinker
        rtn = 1;
        floor = new floormove_t(); // Z_Malloc (PU_LEVSPEC): type, crush, newspecial, texture uninitialized in C
        P_AddThinker(floor);
        sec.specialdata = floor;
        floor.function = T_MoveFloor;
        floor.direction = 1;
        floor.sector = sec;
        switch (type) {
            case C.build8:
                speed = idiv(C.FLOORSPEED, 4);
                stairsize = 8 * C.FRACUNIT;
                break;
            case C.turbo16:
                speed = C.FLOORSPEED * 4;
                stairsize = 16 * C.FRACUNIT;
                break;
        }
        floor.speed = speed;
        height = (sec.floorheight + stairsize) | 0;
        floor.floordestheight = height;

        texture = sec.floorpic;

        // Find next sector to raise
        // 1.	Find 2-sided line with same sector side[0]
        // 2.	Other side is the next sector to raise
        do {
            ok = 0;
            for (i = 0; i < sec.linecount; i++) {
                if (!((sec.lines[i]).flags & C.ML_TWOSIDED))
                    continue;

                tsec = (sec.lines[i]).frontsector!;
                newsecnum = tsec === G.sectors[secnum] ? secnum : G.sectors.indexOf(tsec); // tsec-sectors

                if (secnum !== newsecnum)
                    continue;

                tsec = (sec.lines[i]).backsector!;
                newsecnum = G.sectors.indexOf(tsec); // tsec - sectors

                if (tsec.floorpic !== texture)
                    continue;

                height = (height + stairsize) | 0;

                if (tsec.specialdata)
                    continue;

                sec = tsec;
                secnum = newsecnum;
                floor = new floormove_t(); // Z_Malloc (PU_LEVSPEC)

                P_AddThinker(floor);

                sec.specialdata = floor;
                floor.function = T_MoveFloor;
                floor.direction = 1;
                floor.sector = sec;
                floor.speed = speed;
                floor.floordestheight = height;
                ok = 1;
                break;
            }
        } while (ok);
    }
    return rtn;
}
