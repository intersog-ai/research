// Port of p_doors.c (1997 source release, GPLv2). Transliterated; see notes/world.md
import { G } from './state';
import { mobj_t, line_t, sector_t, player_t, thinker_t, vldoor_t, ceiling_t, floormove_t, plat_t } from './defs';
import * as C from './consts';
import { S_StartSound } from './stubs';
import { P_AddThinker, P_RemoveThinker } from './p_tick';
import { P_FindSectorFromLineTag, P_FindLowestCeilingSurrounding } from './p_spec';
import { T_MovePlane } from './p_floor';

// dstrings.h / d_englsh.h
const PD_BLUEO = 'You need a blue key to activate this object';
const PD_REDO = 'You need a red key to activate this object';
const PD_YELLOWO = 'You need a yellow key to activate this object';
const PD_BLUEK = 'You need a blue key to open this door';
const PD_REDK = 'You need a red key to open this door';
const PD_YELLOWK = 'You need a yellow key to open this door';

// EV_VerticalDoor casts sec->specialdata (void*) to vldoor_t* whatever thinker it is, and reads and
// writes door->direction. vldoor_t.direction is at byte offset 28 (thinker_t is 12 bytes on -m32).
// At offset 28 the other sector thinkers hold: ceiling_t.speed, floormove_t.newspecial, plat_t.wait.
// These two helpers read and write that same memory slot.
function door_direction_get(t: thinker_t): number {
    if (t instanceof vldoor_t) return t.direction;
    if (t instanceof ceiling_t) return t.speed;
    if (t instanceof floormove_t) return t.newspecial;
    if (t instanceof plat_t) return t.wait;
    throw new Error('EV_VerticalDoor: unknown specialdata type');
}
function door_direction_set(t: thinker_t, v: number): void {
    if (t instanceof vldoor_t) { t.direction = v; return; }
    if (t instanceof ceiling_t) { t.speed = v; return; }
    if (t instanceof floormove_t) { t.newspecial = v; return; }
    if (t instanceof plat_t) { t.wait = v; return; }
    throw new Error('EV_VerticalDoor: unknown specialdata type');
}

//
// VERTICAL DOORS
//

//
// T_VerticalDoor
//
export function T_VerticalDoor(door: vldoor_t): void {
    let res: number;

    switch (door.direction) {
        case 0:
            // WAITING
            if (!(door.topcountdown = (door.topcountdown - 1) | 0)) {
                switch (door.type) {
                    case C.blazeRaise:
                        door.direction = -1; // time to go back down
                        S_StartSound(door.sector.soundorg,
                            C.sfx_bdcls);
                        break;

                    case C.normal:
                        door.direction = -1; // time to go back down
                        S_StartSound(door.sector.soundorg,
                            C.sfx_dorcls);
                        break;

                    case C.close30ThenOpen:
                        door.direction = 1;
                        S_StartSound(door.sector.soundorg,
                            C.sfx_doropn);
                        break;

                    default:
                        break;
                }
            }
            break;

        case 2:
            //  INITIAL WAIT
            if (!(door.topcountdown = (door.topcountdown - 1) | 0)) {
                switch (door.type) {
                    case C.raiseIn5Mins:
                        door.direction = 1;
                        door.type = C.normal;
                        S_StartSound(door.sector.soundorg,
                            C.sfx_doropn);
                        break;

                    default:
                        break;
                }
            }
            break;

        case -1:
            // DOWN
            res = T_MovePlane(door.sector,
                door.speed,
                door.sector.floorheight,
                0, 1, door.direction);
            if (res === C.pastdest) {
                switch (door.type) {
                    case C.blazeRaise:
                    case C.blazeClose:
                        door.sector.specialdata = null;
                        P_RemoveThinker(door);  // unlink and free
                        S_StartSound(door.sector.soundorg,
                            C.sfx_bdcls);
                        break;

                    case C.normal:
                    case C.close:
                        door.sector.specialdata = null;
                        P_RemoveThinker(door);  // unlink and free
                        break;

                    case C.close30ThenOpen:
                        door.direction = 0;
                        door.topcountdown = 35 * 30;
                        break;

                    default:
                        break;
                }
            } else if (res === C.crushed) {
                switch (door.type) {
                    case C.blazeClose:
                    case C.close:		// DO NOT GO BACK UP!
                        break;

                    default:
                        door.direction = 1;
                        S_StartSound(door.sector.soundorg,
                            C.sfx_doropn);
                        break;
                }
            }
            break;

        case 1:
            // UP
            res = T_MovePlane(door.sector,
                door.speed,
                door.topheight,
                0, 1, door.direction);

            if (res === C.pastdest) {
                switch (door.type) {
                    case C.blazeRaise:
                    case C.normal:
                        door.direction = 0; // wait at top
                        door.topcountdown = door.topwait;
                        break;

                    case C.close30ThenOpen:
                    case C.blazeOpen:
                    case C.open:
                        door.sector.specialdata = null;
                        P_RemoveThinker(door);  // unlink and free
                        break;

                    default:
                        break;
                }
            }
            break;
    }
}

//
// EV_DoLockedDoor
// Move a locked door up/down
//
export function EV_DoLockedDoor(line: line_t, type: number, thing: mobj_t): number {
    let p: player_t | null;

    p = thing.player;

    if (!p)
        return 0;

    switch (line.special) {
        case 99:	// Blue Lock
        case 133:
            if (!p)
                return 0;
            if (!p.cards[C.it_bluecard] && !p.cards[C.it_blueskull]) {
                p.message = PD_BLUEO;
                S_StartSound(null, C.sfx_oof);
                return 0;
            }
            break;

        case 134: // Red Lock
        case 135:
            if (!p)
                return 0;
            if (!p.cards[C.it_redcard] && !p.cards[C.it_redskull]) {
                p.message = PD_REDO;
                S_StartSound(null, C.sfx_oof);
                return 0;
            }
            break;

        case 136:	// Yellow Lock
        case 137:
            if (!p)
                return 0;
            if (!p.cards[C.it_yellowcard] &&
                !p.cards[C.it_yellowskull]) {
                p.message = PD_YELLOWO;
                S_StartSound(null, C.sfx_oof);
                return 0;
            }
            break;
    }

    return EV_DoDoor(line, type);
}

export function EV_DoDoor(line: line_t, type: number): number {
    let secnum: number, rtn: number;
    let sec: sector_t;
    let door: vldoor_t;

    secnum = -1;
    rtn = 0;

    while ((secnum = P_FindSectorFromLineTag(line, secnum)) >= 0) {
        sec = G.sectors[secnum];
        if (sec.specialdata)
            continue;

        // new door thinker
        rtn = 1;
        door = new vldoor_t(); // Z_Malloc (PU_LEVSPEC)
        P_AddThinker(door);
        sec.specialdata = door;

        door.function = T_VerticalDoor;
        door.sector = sec;
        door.type = type;
        door.topwait = C.VDOORWAIT;
        door.speed = C.VDOORSPEED;

        switch (type) {
            case C.blazeClose:
                door.topheight = P_FindLowestCeilingSurrounding(sec);
                door.topheight = (door.topheight - 4 * C.FRACUNIT) | 0;
                door.direction = -1;
                door.speed = C.VDOORSPEED * 4;
                S_StartSound(door.sector.soundorg,
                    C.sfx_bdcls);
                break;

            case C.close:
                door.topheight = P_FindLowestCeilingSurrounding(sec);
                door.topheight = (door.topheight - 4 * C.FRACUNIT) | 0;
                door.direction = -1;
                S_StartSound(door.sector.soundorg,
                    C.sfx_dorcls);
                break;

            case C.close30ThenOpen:
                door.topheight = sec.ceilingheight;
                door.direction = -1;
                S_StartSound(door.sector.soundorg,
                    C.sfx_dorcls);
                break;

            case C.blazeRaise:
            case C.blazeOpen:
                door.direction = 1;
                door.topheight = P_FindLowestCeilingSurrounding(sec);
                door.topheight = (door.topheight - 4 * C.FRACUNIT) | 0;
                door.speed = C.VDOORSPEED * 4;
                if (door.topheight !== sec.ceilingheight)
                    S_StartSound(door.sector.soundorg,
                        C.sfx_bdopn);
                break;

            case C.normal:
            case C.open:
                door.direction = 1;
                door.topheight = P_FindLowestCeilingSurrounding(sec);
                door.topheight = (door.topheight - 4 * C.FRACUNIT) | 0;
                if (door.topheight !== sec.ceilingheight)
                    S_StartSound(door.sector.soundorg,
                        C.sfx_doropn);
                break;

            default:
                break;
        }

    }
    return rtn;
}

//
// EV_VerticalDoor : open a door manually, no tag value
//
export function EV_VerticalDoor(line: line_t, thing: mobj_t): void {
    let player: player_t | null;
    let secnum: number;
    let sec: sector_t;
    let door: vldoor_t;
    let side: number;

    side = 0;	// only front sides can be used

    //	Check for locks
    player = thing.player;

    switch (line.special) {
        case 26: // Blue Lock
        case 32:
            if (!player)
                return;

            if (!player.cards[C.it_bluecard] && !player.cards[C.it_blueskull]) {
                player.message = PD_BLUEK;
                S_StartSound(null, C.sfx_oof);
                return;
            }
            break;

        case 27: // Yellow Lock
        case 34:
            if (!player)
                return;

            if (!player.cards[C.it_yellowcard] &&
                !player.cards[C.it_yellowskull]) {
                player.message = PD_YELLOWK;
                S_StartSound(null, C.sfx_oof);
                return;
            }
            break;

        case 28: // Red Lock
        case 33:
            if (!player)
                return;

            if (!player.cards[C.it_redcard] && !player.cards[C.it_redskull]) {
                player.message = PD_REDK;
                S_StartSound(null, C.sfx_oof);
                return;
            }
            break;
    }

    // if the sector has an active thinker, use it
    sec = G.sides[line.sidenum[side ^ 1]].sector;
    secnum = G.sectors.indexOf(sec); // sec-sectors (unused below, as in C)

    if (sec.specialdata) {
        // door = sec->specialdata: may be any sector thinker; see door_direction_get/set.
        const sd = sec.specialdata;
        switch (line.special) {
            case 1: // ONLY FOR "RAISE" DOORS, NOT "OPEN"s
            case 26:
            case 27:
            case 28:
            case 117:
                if ((G as any).modern && door_direction_get(sd) !== -1) {   // not in the 1997 source: use never closes a door, it keeps an open one open
                    if (door_direction_get(sd) === 0 && sd instanceof vldoor_t) (sd as vldoor_t).topcountdown = (sd as vldoor_t).topwait;
                } else if (door_direction_get(sd) === -1)
                    door_direction_set(sd, 1);	// go back up
                else {
                    if (!thing.player)
                        return;		// JDC: bad guys never close doors

                    door_direction_set(sd, -1);	// start going down immediately
                }
                return;
        }
    }

    // for proper sound
    switch (line.special) {
        case 117:	// BLAZING DOOR RAISE
        case 118:	// BLAZING DOOR OPEN
            S_StartSound(sec.soundorg, C.sfx_bdopn);
            break;

        case 1:	// NORMAL DOOR SOUND
        case 31:
            S_StartSound(sec.soundorg, C.sfx_doropn);
            break;

        default:	// LOCKED DOOR SOUND
            S_StartSound(sec.soundorg, C.sfx_doropn);
            break;
    }

    // new door thinker
    door = new vldoor_t(); // Z_Malloc (PU_LEVSPEC)
    P_AddThinker(door);
    sec.specialdata = door;
    door.function = T_VerticalDoor;
    door.sector = sec;
    door.direction = 1;
    door.speed = C.VDOORSPEED;
    door.topwait = C.VDOORWAIT;

    switch (line.special) {
        case 1:
        case 26:
        case 27:
        case 28:
            door.type = C.normal;
            break;

        case 31:
        case 32:
        case 33:
        case 34:
            door.type = C.open;
            line.special = 0;
            break;

        case 117:	// blazing door raise
            door.type = C.blazeRaise;
            door.speed = C.VDOORSPEED * 4;
            break;
        case 118:	// blazing door open
            door.type = C.blazeOpen;
            line.special = 0;
            door.speed = C.VDOORSPEED * 4;
            break;
    }

    // find the top and bottom of the movement range
    door.topheight = P_FindLowestCeilingSurrounding(sec);
    door.topheight = (door.topheight - 4 * C.FRACUNIT) | 0;
    void secnum;
}

//
// Spawn a door that closes after 30 seconds
//
export function P_SpawnDoorCloseIn30(sec: sector_t): void {
    let door: vldoor_t;

    door = new vldoor_t(); // Z_Malloc (PU_LEVSPEC): topheight and topwait stay uninitialized in C

    P_AddThinker(door);

    sec.specialdata = door;
    sec.special = 0;

    door.function = T_VerticalDoor;
    door.sector = sec;
    door.direction = 0;
    door.type = C.normal;
    door.speed = C.VDOORSPEED;
    door.topcountdown = 30 * 35;
}

//
// Spawn a door that opens after 5 minutes
//
export function P_SpawnDoorRaiseIn5Mins(sec: sector_t, secnum: number): void {
    let door: vldoor_t;

    door = new vldoor_t(); // Z_Malloc (PU_LEVSPEC)

    P_AddThinker(door);

    sec.specialdata = door;
    sec.special = 0;

    door.function = T_VerticalDoor;
    door.sector = sec;
    door.direction = 2;
    door.type = C.raiseIn5Mins;
    door.speed = C.VDOORSPEED;
    door.topheight = P_FindLowestCeilingSurrounding(sec);
    door.topheight = (door.topheight - 4 * C.FRACUNIT) | 0;
    door.topwait = C.VDOORWAIT;
    door.topcountdown = 5 * 60 * 35;
}

// UNUSED
// Separate into p_slidoor.c?
// The sliding door code (P_InitSlidingDoorFrames, P_FindSlidingDoorType, T_SlidingDoor,
// EV_SlidingDoor) is inside #if 0 in the C source: it is not compiled into the oracle.
// These exports exist only because SYMBOLS.md lists the names; nothing calls them.
export function P_InitSlidingDoorFrames(): void { throw new Error('P_InitSlidingDoorFrames: #if 0 in p_doors.c'); }
export function P_FindSlidingDoorType(line: line_t): number { throw new Error('P_FindSlidingDoorType: #if 0 in p_doors.c'); }
export function T_SlidingDoor(door: any): void { throw new Error('T_SlidingDoor: #if 0 in p_doors.c'); }
export function EV_SlidingDoor(line: line_t, thing: mobj_t): void { throw new Error('EV_SlidingDoor: #if 0 in p_doors.c'); }
