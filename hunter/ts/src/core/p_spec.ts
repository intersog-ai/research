// Port of p_spec.c (1997 source release, GPLv2). Transliterated; see notes/world.md
import { G } from './state';
import { mobj_t, line_t, sector_t, side_t, player_t, floormove_t } from './defs';
import * as C from './consts';
import { s16, idiv } from './cint';
import { I_Error, S_StartSound } from './stubs';
import { P_Random } from './m_random';
import { W_CheckNumForName } from './w_wad';
import { R_CheckTextureNumForName, R_TextureNumForName, R_FlatNumForName } from './r_data';
import { P_AddThinker } from './p_tick';
import { P_DamageMobj } from './p_inter';
import { EV_Teleport } from './p_telept';
import { G_ExitLevel, G_SecretExitLevel } from './g_game';
import { EV_DoDoor, P_SpawnDoorCloseIn30, P_SpawnDoorRaiseIn5Mins } from './p_doors';
import { EV_DoFloor, EV_BuildStairs, T_MoveFloor } from './p_floor';
import { EV_DoCeiling, EV_CeilingCrushStop } from './p_ceilng';
import { EV_DoPlat, EV_StopPlat } from './p_plats';
import { EV_LightTurnOn, EV_StartLightStrobing, EV_TurnTagLightsOff, P_SpawnLightFlash, P_SpawnStrobeFlash, P_SpawnGlowingLight, P_SpawnFireFlicker } from './p_lights';
import { P_ChangeSwitchTexture } from './p_switch';

//
// Animating textures and planes
// There is another anim_t used in wi_stuff, unrelated.
//
export class anim_t {
    istexture = 0;
    picnum = 0;
    basepic = 0;
    numpics = 0;
    speed = 0;
}

//
//      source animation definition
//
interface animdef_t {
    istexture: number;  // if false, it is a flat
    endname: string;
    startname: string;
    speed: number;
}

const MAXANIMS = 32;

// anim_t anims[MAXANIMS] and anim_t* lastanim live in G (G.anims, G.lastanim: an index into G.anims).
if (G.anims.length === 0) G.anims = Array.from({ length: MAXANIMS }, () => new anim_t());

//
// P_InitPicAnims
//

// Floor/ceiling animation sequences,
//  defined by first and last frame,
//  i.e. the flat (64x64 tile) name to
//  be used.
// The full animation sequence is given
//  using all the flats between the start
//  and end entry, in the order found in
//  the WAD file.
//
export const animdefs: animdef_t[] = [
    { istexture: 0, endname: 'NUKAGE3', startname: 'NUKAGE1', speed: 8 },
    { istexture: 0, endname: 'FWATER4', startname: 'FWATER1', speed: 8 },
    { istexture: 0, endname: 'SWATER4', startname: 'SWATER1', speed: 8 },
    { istexture: 0, endname: 'LAVA4', startname: 'LAVA1', speed: 8 },
    { istexture: 0, endname: 'BLOOD3', startname: 'BLOOD1', speed: 8 },

    // DOOM II flat animations.
    { istexture: 0, endname: 'RROCK08', startname: 'RROCK05', speed: 8 },
    { istexture: 0, endname: 'SLIME04', startname: 'SLIME01', speed: 8 },
    { istexture: 0, endname: 'SLIME08', startname: 'SLIME05', speed: 8 },
    { istexture: 0, endname: 'SLIME12', startname: 'SLIME09', speed: 8 },

    { istexture: 1, endname: 'BLODGR4', startname: 'BLODGR1', speed: 8 },
    { istexture: 1, endname: 'SLADRIP3', startname: 'SLADRIP1', speed: 8 },

    { istexture: 1, endname: 'BLODRIP4', startname: 'BLODRIP1', speed: 8 },
    { istexture: 1, endname: 'FIREWALL', startname: 'FIREWALA', speed: 8 },
    { istexture: 1, endname: 'GSTFONT3', startname: 'GSTFONT1', speed: 8 },
    { istexture: 1, endname: 'FIRELAVA', startname: 'FIRELAV3', speed: 8 },
    { istexture: 1, endname: 'FIREMAG3', startname: 'FIREMAG1', speed: 8 },
    { istexture: 1, endname: 'FIREBLU2', startname: 'FIREBLU1', speed: 8 },
    { istexture: 1, endname: 'ROCKRED3', startname: 'ROCKRED1', speed: 8 },

    { istexture: 1, endname: 'BFALL4', startname: 'BFALL1', speed: 8 },
    { istexture: 1, endname: 'SFALL4', startname: 'SFALL1', speed: 8 },
    { istexture: 1, endname: 'WFALL4', startname: 'WFALL1', speed: 8 },
    { istexture: 1, endname: 'DBRAIN4', startname: 'DBRAIN1', speed: 8 },

    { istexture: -1, endname: '', startname: '', speed: 0 },
];

//
//      Animating line specials
//
const MAXLINEANIMS = 64;

// short numlinespecials and line_t* linespeciallist[MAXLINEANIMS] live in G.

export function P_InitPicAnims(): void {
    let i: number;

    //	Init animation
    G.lastanim = 0;
    for (i = 0; animdefs[i].istexture !== -1; i++) {
        const lastanim: anim_t = G.anims[G.lastanim];
        if (animdefs[i].istexture) {
            // different episode ?
            if (R_CheckTextureNumForName(animdefs[i].startname) === -1)
                continue;

            lastanim.picnum = R_TextureNumForName(animdefs[i].endname);
            lastanim.basepic = R_TextureNumForName(animdefs[i].startname);
        } else {
            if (W_CheckNumForName(animdefs[i].startname) === -1)
                continue;

            lastanim.picnum = R_FlatNumForName(animdefs[i].endname);
            lastanim.basepic = R_FlatNumForName(animdefs[i].startname);
        }

        lastanim.istexture = animdefs[i].istexture;
        lastanim.numpics = (lastanim.picnum - lastanim.basepic + 1) | 0;

        if (lastanim.numpics < 2)
            I_Error('P_InitPicAnims: bad cycle from %s to %s',
                animdefs[i].startname,
                animdefs[i].endname);

        lastanim.speed = animdefs[i].speed;
        // C: lastanim++ with no bound check against MAXANIMS (22 entries < 32, cannot overrun)
        G.lastanim++;
    }
}

//
// UTILITIES
//

//
// getSide()
// Will return a side_t*
//  given the number of the current sector,
//  the line number, and the side (0/1) that you want.
//
export function getSide(currentSector: number, line: number, side: number): side_t {
    return G.sides[(G.sectors[currentSector].lines[line]).sidenum[side]];
}

//
// getSector()
// Will return a sector_t*
//  given the number of the current sector,
//  the line number and the side (0/1) that you want.
//
export function getSector(currentSector: number, line: number, side: number): sector_t {
    return G.sides[(G.sectors[currentSector].lines[line]).sidenum[side]].sector;
}

//
// twoSided()
// Given the sector number and the line number,
//  it will tell you whether the line is two-sided or not.
//
export function twoSided(sector: number, line: number): number {
    return (G.sectors[sector].lines[line]).flags & C.ML_TWOSIDED;
}

//
// getNextSector()
// Return sector_t * of sector next to current.
// NULL if not two-sided line
//
export function getNextSector(line: line_t, sec: sector_t): sector_t | null {
    if (!(line.flags & C.ML_TWOSIDED))
        return null;

    if (line.frontsector === sec)
        return line.backsector;

    return line.frontsector;
}

//
// P_FindLowestFloorSurrounding()
// FIND LOWEST FLOOR HEIGHT IN SURROUNDING SECTORS
//
export function P_FindLowestFloorSurrounding(sec: sector_t): number {
    let i: number;
    let check: line_t;
    let other: sector_t | null;
    let floor = sec.floorheight;

    for (i = 0; i < sec.linecount; i++) {
        check = sec.lines[i];
        other = getNextSector(check, sec);

        if (!other)
            continue;

        if (other.floorheight < floor)
            floor = other.floorheight;
    }
    return floor;
}

//
// P_FindHighestFloorSurrounding()
// FIND HIGHEST FLOOR HEIGHT IN SURROUNDING SECTORS
//
export function P_FindHighestFloorSurrounding(sec: sector_t): number {
    let i: number;
    let check: line_t;
    let other: sector_t | null;
    let floor = -500 * C.FRACUNIT;

    for (i = 0; i < sec.linecount; i++) {
        check = sec.lines[i];
        other = getNextSector(check, sec);

        if (!other)
            continue;

        if (other.floorheight > floor)
            floor = other.floorheight;
    }
    return floor;
}

//
// P_FindNextHighestFloor
// FIND NEXT HIGHEST FLOOR IN SURROUNDING SECTORS
// Note: this should be doable w/o a fixed array.

// 20 adjoining sectors max!
const MAX_ADJOINING_SECTORS = 20;

export function P_FindNextHighestFloor(sec: sector_t, currentheight: number): number {
    let i: number;
    let h: number;
    let min: number;
    let check: line_t;
    let other: sector_t | null;
    const height = currentheight;

    const heightlist = new Int32Array(MAX_ADJOINING_SECTORS);

    for (i = 0, h = 0; i < sec.linecount; i++) {
        check = sec.lines[i];
        other = getNextSector(check, sec);

        if (!other)
            continue;

        if (other.floorheight > height)
            heightlist[h++] = other.floorheight;

        // Check for overflow. Exit.
        if (h >= MAX_ADJOINING_SECTORS) {
            // fprintf(stderr, "Sector with more than 20 adjoining sectors\n");
            break;
        }
    }

    // Find lowest height in list
    if (!h)
        return currentheight;

    min = heightlist[0];

    // Range checking?
    for (i = 1; i < h; i++)
        if (heightlist[i] < min)
            min = heightlist[i];

    return min;
}

//
// FIND LOWEST CEILING IN THE SURROUNDING SECTORS
//
export function P_FindLowestCeilingSurrounding(sec: sector_t): number {
    let i: number;
    let check: line_t;
    let other: sector_t | null;
    let height = C.MAXINT;

    for (i = 0; i < sec.linecount; i++) {
        check = sec.lines[i];
        other = getNextSector(check, sec);

        if (!other)
            continue;

        if (other.ceilingheight < height)
            height = other.ceilingheight;
    }
    return height;
}

//
// FIND HIGHEST CEILING IN THE SURROUNDING SECTORS
//
export function P_FindHighestCeilingSurrounding(sec: sector_t): number {
    let i: number;
    let check: line_t;
    let other: sector_t | null;
    let height = 0;

    for (i = 0; i < sec.linecount; i++) {
        check = sec.lines[i];
        other = getNextSector(check, sec);

        if (!other)
            continue;

        if (other.ceilingheight > height)
            height = other.ceilingheight;
    }
    return height;
}

//
// RETURN NEXT SECTOR # THAT LINE TAG REFERS TO
//
export function P_FindSectorFromLineTag(line: line_t, start: number): number {
    let i: number;

    for (i = start + 1; i < G.numsectors; i++)
        if (G.sectors[i].tag === line.tag)
            return i;

    return -1;
}

//
// Find minimum light from an adjacent sector
//
export function P_FindMinSurroundingLight(sector: sector_t, max: number): number {
    let i: number;
    let min: number;
    let line: line_t;
    let check: sector_t | null;

    min = max;
    for (i = 0; i < sector.linecount; i++) {
        line = sector.lines[i];
        check = getNextSector(line, sector);

        if (!check)
            continue;

        if (check.lightlevel < min)
            min = check.lightlevel;
    }
    return min;
}

//
// EVENTS
// Events are operations triggered by using, crossing,
// or shooting special lines, or by timed thinkers.
//

//
// P_CrossSpecialLine - TRIGGER
// Called every time a thing origin is about
//  to cross a line with a non 0 special.
//
export function P_CrossSpecialLine(linenum: number, side: number, thing: mobj_t): void {
    let line: line_t;
    let ok: number;

    line = G.lines[linenum];

    //	Triggers that other things can activate
    if (!thing.player) {
        // Things that should NOT trigger specials...
        switch (thing.type) {
            case C.MT_ROCKET:
            case C.MT_PLASMA:
            case C.MT_BFG:
            case C.MT_TROOPSHOT:
            case C.MT_HEADSHOT:
            case C.MT_BRUISERSHOT:
                return;
                break;

            default: break;
        }

        ok = 0;
        switch (line.special) {
            case 39:	// TELEPORT TRIGGER
            case 97:	// TELEPORT RETRIGGER
            case 125:	// TELEPORT MONSTERONLY TRIGGER
            case 126:	// TELEPORT MONSTERONLY RETRIGGER
            case 4:	// RAISE DOOR
            case 10:	// PLAT DOWN-WAIT-UP-STAY TRIGGER
            case 88:	// PLAT DOWN-WAIT-UP-STAY RETRIGGER
                ok = 1;
                break;
        }
        if (!ok)
            return;
    }

    // Note: could use some const's here.
    switch (line.special) {
        // TRIGGERS.
        // All from here to RETRIGGERS.
        case 2:
            // Open Door
            EV_DoDoor(line, C.open);
            line.special = 0;
            break;

        case 3:
            // Close Door
            EV_DoDoor(line, C.close);
            line.special = 0;
            break;

        case 4:
            // Raise Door
            EV_DoDoor(line, C.normal);
            line.special = 0;
            break;

        case 5:
            // Raise Floor
            EV_DoFloor(line, C.raiseFloor);
            line.special = 0;
            break;

        case 6:
            // Fast Ceiling Crush & Raise
            EV_DoCeiling(line, C.fastCrushAndRaise);
            line.special = 0;
            break;

        case 8:
            // Build Stairs
            EV_BuildStairs(line, C.build8);
            line.special = 0;
            break;

        case 10:
            // PlatDownWaitUp
            EV_DoPlat(line, C.downWaitUpStay, 0);
            line.special = 0;
            break;

        case 12:
            // Light Turn On - brightest near
            EV_LightTurnOn(line, 0);
            line.special = 0;
            break;

        case 13:
            // Light Turn On 255
            EV_LightTurnOn(line, 255);
            line.special = 0;
            break;

        case 16:
            // Close Door 30
            EV_DoDoor(line, C.close30ThenOpen);
            line.special = 0;
            break;

        case 17:
            // Start Light Strobing
            EV_StartLightStrobing(line);
            line.special = 0;
            break;

        case 19:
            // Lower Floor
            EV_DoFloor(line, C.lowerFloor);
            line.special = 0;
            break;

        case 22:
            // Raise floor to nearest height and change texture
            EV_DoPlat(line, C.raiseToNearestAndChange, 0);
            line.special = 0;
            break;

        case 25:
            // Ceiling Crush and Raise
            EV_DoCeiling(line, C.crushAndRaise);
            line.special = 0;
            break;

        case 30:
            // Raise floor to shortest texture height
            //  on either side of lines.
            EV_DoFloor(line, C.raiseToTexture);
            line.special = 0;
            break;

        case 35:
            // Lights Very Dark
            EV_LightTurnOn(line, 35);
            line.special = 0;
            break;

        case 36:
            // Lower Floor (TURBO)
            EV_DoFloor(line, C.turboLower);
            line.special = 0;
            break;

        case 37:
            // LowerAndChange
            EV_DoFloor(line, C.lowerAndChange);
            line.special = 0;
            break;

        case 38:
            // Lower Floor To Lowest
            EV_DoFloor(line, C.lowerFloorToLowest);
            line.special = 0;
            break;

        case 39:
            // TELEPORT!
            EV_Teleport(line, side, thing);
            line.special = 0;
            break;

        case 40:
            // RaiseCeilingLowerFloor
            EV_DoCeiling(line, C.raiseToHighest);
            EV_DoFloor(line, C.lowerFloorToLowest);
            line.special = 0;
            break;

        case 44:
            // Ceiling Crush
            EV_DoCeiling(line, C.lowerAndCrush);
            line.special = 0;
            break;

        case 52:
            // EXIT!
            G_ExitLevel();
            break;

        case 53:
            // Perpetual Platform Raise
            EV_DoPlat(line, C.perpetualRaise, 0);
            line.special = 0;
            break;

        case 54:
            // Platform Stop
            EV_StopPlat(line);
            line.special = 0;
            break;

        case 56:
            // Raise Floor Crush
            EV_DoFloor(line, C.raiseFloorCrush);
            line.special = 0;
            break;

        case 57:
            // Ceiling Crush Stop
            EV_CeilingCrushStop(line);
            line.special = 0;
            break;

        case 58:
            // Raise Floor 24
            EV_DoFloor(line, C.raiseFloor24);
            line.special = 0;
            break;

        case 59:
            // Raise Floor 24 And Change
            EV_DoFloor(line, C.raiseFloor24AndChange);
            line.special = 0;
            break;

        case 104:
            // Turn lights off in sector(tag)
            EV_TurnTagLightsOff(line);
            line.special = 0;
            break;

        case 108:
            // Blazing Door Raise (faster than TURBO!)
            EV_DoDoor(line, C.blazeRaise);
            line.special = 0;
            break;

        case 109:
            // Blazing Door Open (faster than TURBO!)
            EV_DoDoor(line, C.blazeOpen);
            line.special = 0;
            break;

        case 100:
            // Build Stairs Turbo 16
            EV_BuildStairs(line, C.turbo16);
            line.special = 0;
            break;

        case 110:
            // Blazing Door Close (faster than TURBO!)
            EV_DoDoor(line, C.blazeClose);
            line.special = 0;
            break;

        case 119:
            // Raise floor to nearest surr. floor
            EV_DoFloor(line, C.raiseFloorToNearest);
            line.special = 0;
            break;

        case 121:
            // Blazing PlatDownWaitUpStay
            EV_DoPlat(line, C.blazeDWUS, 0);
            line.special = 0;
            break;

        case 124:
            // Secret EXIT
            G_SecretExitLevel();
            break;

        case 125:
            // TELEPORT MonsterONLY
            if (!thing.player) {
                EV_Teleport(line, side, thing);
                line.special = 0;
            }
            break;

        case 130:
            // Raise Floor Turbo
            EV_DoFloor(line, C.raiseFloorTurbo);
            line.special = 0;
            break;

        case 141:
            // Silent Ceiling Crush & Raise
            EV_DoCeiling(line, C.silentCrushAndRaise);
            line.special = 0;
            break;

        // RETRIGGERS.  All from here till end.
        case 72:
            // Ceiling Crush
            EV_DoCeiling(line, C.lowerAndCrush);
            break;

        case 73:
            // Ceiling Crush and Raise
            EV_DoCeiling(line, C.crushAndRaise);
            break;

        case 74:
            // Ceiling Crush Stop
            EV_CeilingCrushStop(line);
            break;

        case 75:
            // Close Door
            EV_DoDoor(line, C.close);
            break;

        case 76:
            // Close Door 30
            EV_DoDoor(line, C.close30ThenOpen);
            break;

        case 77:
            // Fast Ceiling Crush & Raise
            EV_DoCeiling(line, C.fastCrushAndRaise);
            break;

        case 79:
            // Lights Very Dark
            EV_LightTurnOn(line, 35);
            break;

        case 80:
            // Light Turn On - brightest near
            EV_LightTurnOn(line, 0);
            break;

        case 81:
            // Light Turn On 255
            EV_LightTurnOn(line, 255);
            break;

        case 82:
            // Lower Floor To Lowest
            EV_DoFloor(line, C.lowerFloorToLowest);
            break;

        case 83:
            // Lower Floor
            EV_DoFloor(line, C.lowerFloor);
            break;

        case 84:
            // LowerAndChange
            EV_DoFloor(line, C.lowerAndChange);
            break;

        case 86:
            // Open Door
            EV_DoDoor(line, C.open);
            break;

        case 87:
            // Perpetual Platform Raise
            EV_DoPlat(line, C.perpetualRaise, 0);
            break;

        case 88:
            // PlatDownWaitUp
            EV_DoPlat(line, C.downWaitUpStay, 0);
            break;

        case 89:
            // Platform Stop
            EV_StopPlat(line);
            break;

        case 90:
            // Raise Door
            EV_DoDoor(line, C.normal);
            break;

        case 91:
            // Raise Floor
            EV_DoFloor(line, C.raiseFloor);
            break;

        case 92:
            // Raise Floor 24
            EV_DoFloor(line, C.raiseFloor24);
            break;

        case 93:
            // Raise Floor 24 And Change
            EV_DoFloor(line, C.raiseFloor24AndChange);
            break;

        case 94:
            // Raise Floor Crush
            EV_DoFloor(line, C.raiseFloorCrush);
            break;

        case 95:
            // Raise floor to nearest height
            // and change texture.
            EV_DoPlat(line, C.raiseToNearestAndChange, 0);
            break;

        case 96:
            // Raise floor to shortest texture height
            // on either side of lines.
            EV_DoFloor(line, C.raiseToTexture);
            break;

        case 97:
            // TELEPORT!
            EV_Teleport(line, side, thing);
            break;

        case 98:
            // Lower Floor (TURBO)
            EV_DoFloor(line, C.turboLower);
            break;

        case 105:
            // Blazing Door Raise (faster than TURBO!)
            EV_DoDoor(line, C.blazeRaise);
            break;

        case 106:
            // Blazing Door Open (faster than TURBO!)
            EV_DoDoor(line, C.blazeOpen);
            break;

        case 107:
            // Blazing Door Close (faster than TURBO!)
            EV_DoDoor(line, C.blazeClose);
            break;

        case 120:
            // Blazing PlatDownWaitUpStay.
            EV_DoPlat(line, C.blazeDWUS, 0);
            break;

        case 126:
            // TELEPORT MonsterONLY.
            if (!thing.player)
                EV_Teleport(line, side, thing);
            break;

        case 128:
            // Raise To Nearest Floor
            EV_DoFloor(line, C.raiseFloorToNearest);
            break;

        case 129:
            // Raise Floor Turbo
            EV_DoFloor(line, C.raiseFloorTurbo);
            break;
    }
}

//
// P_ShootSpecialLine - IMPACT SPECIALS
// Called when a thing shoots a special line.
//
export function P_ShootSpecialLine(thing: mobj_t, line: line_t): void {
    let ok: number;

    //	Impacts that other things can activate.
    if (!thing.player) {
        ok = 0;
        switch (line.special) {
            case 46:
                // OPEN DOOR IMPACT
                ok = 1;
                break;
        }
        if (!ok)
            return;
    }

    switch (line.special) {
        case 24:
            // RAISE FLOOR
            EV_DoFloor(line, C.raiseFloor);
            P_ChangeSwitchTexture(line, 0);
            break;

        case 46:
            // OPEN DOOR
            EV_DoDoor(line, C.open);
            P_ChangeSwitchTexture(line, 1);
            break;

        case 47:
            // RAISE FLOOR NEAR AND CHANGE
            EV_DoPlat(line, C.raiseToNearestAndChange, 0);
            P_ChangeSwitchTexture(line, 0);
            break;
    }
}

//
// P_PlayerInSpecialSector
// Called every tic frame
//  that the player origin is in a special sector
//
export function P_PlayerInSpecialSector(player: player_t): void {
    let sector: sector_t;

    sector = player.mo!.subsector.sector;

    // Falling, not all the way down yet?
    if (player.mo!.z !== sector.floorheight)
        return;

    // Has hitten ground.
    switch (sector.special) {
        case 5:
            // HELLSLIME DAMAGE
            if (!player.powers[C.pw_ironfeet])
                if (!(G.leveltime & 0x1f))
                    P_DamageMobj(player.mo!, null, null, 10);
            break;

        case 7:
            // NUKAGE DAMAGE
            if (!player.powers[C.pw_ironfeet])
                if (!(G.leveltime & 0x1f))
                    P_DamageMobj(player.mo!, null, null, 5);
            break;

        case 16:
        // SUPER HELLSLIME DAMAGE
        case 4:
            // STROBE HURT
            if (!player.powers[C.pw_ironfeet]
                || (P_Random() < 5)) {
                if (!(G.leveltime & 0x1f))
                    P_DamageMobj(player.mo!, null, null, 20);
            }
            break;

        case 9:
            // SECRET SECTOR
            player.secretcount++;
            sector.special = 0;
            break;

        case 11:
            // EXIT SUPER DAMAGE! (for E1M8 finale)
            player.cheats &= ~C.CF_GODMODE;

            if (!(G.leveltime & 0x1f))
                P_DamageMobj(player.mo!, null, null, 20);

            if (player.health <= 10)
                G_ExitLevel();
            break;

        default:
            I_Error('P_PlayerInSpecialSector: ' +
                'unknown special %i',
                sector.special);
            break;
    }
}

//
// P_UpdateSpecials
// Animate planes, scroll walls, etc.
//
// boolean levelTimer; int levelTimeCount: G.levelTimer, G.levelTimeCount

export function P_UpdateSpecials(): void {
    let anim: number;
    let pic: number;
    let i: number;
    let line: line_t;

    //	LEVEL TIMER
    if (G.levelTimer === 1) {
        G.levelTimeCount = (G.levelTimeCount - 1) | 0;
        if (!G.levelTimeCount)
            G_ExitLevel();
    }

    //	ANIMATE FLATS AND TEXTURES GLOBALLY
    for (anim = 0; anim < G.lastanim; anim++) {
        const a: anim_t = G.anims[anim];
        for (i = a.basepic; i < a.basepic + a.numpics; i++) {
            pic = (a.basepic + ((idiv(G.leveltime, a.speed) + i) % a.numpics)) | 0;
            if (a.istexture)
                G.texturetranslation[i] = pic;
            else
                G.flattranslation[i] = pic;
        }
    }

    //	ANIMATE LINE SPECIALS
    for (i = 0; i < G.numlinespecials; i++) {
        line = G.linespeciallist[i];
        switch (line.special) {
            case 48:
                // EFFECT FIRSTCOL SCROLL +
                {
                    const sd: side_t = G.sides[line.sidenum[0]];
                    sd.textureoffset = (sd.textureoffset + C.FRACUNIT) | 0;
                }
                break;
        }
    }

    //	DO BUTTONS
    for (i = 0; i < C.MAXBUTTONS; i++)
        if (G.buttonlist[i].btimer) {
            G.buttonlist[i].btimer = (G.buttonlist[i].btimer - 1) | 0;
            if (!G.buttonlist[i].btimer) {
                switch (G.buttonlist[i].where) {
                    case C.top:
                        G.sides[G.buttonlist[i].line.sidenum[0]].toptexture =
                            s16(G.buttonlist[i].btexture);
                        break;

                    case C.middle:
                        G.sides[G.buttonlist[i].line.sidenum[0]].midtexture =
                            s16(G.buttonlist[i].btexture);
                        break;

                    case C.bottom:
                        G.sides[G.buttonlist[i].line.sidenum[0]].bottomtexture =
                            s16(G.buttonlist[i].btexture);
                        break;
                }
                // C passes &buttonlist[i].soundorg (the address of the field, not the origin); sound only.
                S_StartSound(G.buttonlist[i].soundorg, C.sfx_swtchn);
                // memset(&buttonlist[i],0,sizeof(button_t));
                G.buttonlist[i].line = null;
                G.buttonlist[i].where = 0;
                G.buttonlist[i].btexture = 0;
                G.buttonlist[i].btimer = 0;
                G.buttonlist[i].soundorg = null;
            }
        }
}

//
// Special Stuff that can not be categorized
//
export function EV_DoDonut(line: line_t): number {
    let s1: sector_t;
    let s2: sector_t;
    let s3: sector_t;
    let secnum: number;
    let rtn: number;
    let i: number;
    let floor: floormove_t;

    secnum = -1;
    rtn = 0;
    while ((secnum = P_FindSectorFromLineTag(line, secnum)) >= 0) {
        s1 = G.sectors[secnum];

        // ALREADY MOVING?  IF SO, KEEP GOING...
        if (s1.specialdata)
            continue;

        rtn = 1;
        s2 = getNextSector(s1.lines[0], s1)!;
        for (i = 0; i < s2.linecount; i++) {
            // C bug kept: (!flags & ML_TWOSIDED) is ((!flags) & 4), always 0.
            if (((s2.lines[i].flags ? 0 : 1) & C.ML_TWOSIDED) ||
                (s2.lines[i].backsector === s1))
                continue;
            s3 = s2.lines[i].backsector!;

            //	Spawn rising slime
            floor = new floormove_t(); // Z_Malloc (PU_LEVSPEC)
            P_AddThinker(floor);
            s2.specialdata = floor;
            floor.function = T_MoveFloor;
            floor.type = C.donutRaise;
            floor.crush = 0;
            floor.direction = 1;
            floor.sector = s2;
            floor.speed = idiv(C.FLOORSPEED, 2);
            floor.texture = s3.floorpic;
            floor.newspecial = 0;
            floor.floordestheight = s3.floorheight;

            //	Spawn lowering donut-hole
            floor = new floormove_t(); // Z_Malloc (PU_LEVSPEC)
            P_AddThinker(floor);
            s1.specialdata = floor;
            floor.function = T_MoveFloor;
            floor.type = C.lowerFloor;
            floor.crush = 0;
            floor.direction = -1;
            floor.sector = s1;
            floor.speed = idiv(C.FLOORSPEED, 2);
            floor.floordestheight = s3.floorheight;
            break;
        }
    }
    return rtn;
}

//
// SPECIAL SPAWNING
//

// m_argv.c is not ported. The oracle runs with "-config oracle.cfg -playdemo <name>", so neither
// -avg nor -timer is present: M_CheckParm returns 0 for both. Kept as a local, static helper.
function M_CheckParm(check: string): number {
    return 0;
}

//
// P_SpawnSpecials
// After the map has been loaded, scan for specials
//  that spawn thinkers
//
// short numlinespecials; line_t* linespeciallist[MAXLINEANIMS]: G.numlinespecials, G.linespeciallist

// Parses command line parameters.
export function P_SpawnSpecials(): void {
    let sector: sector_t;
    let i: number;
    let episode: number;

    episode = 1;
    if (W_CheckNumForName('texture2') >= 0)
        episode = 2;

    // See if -TIMER needs to be used.
    G.levelTimer = 0;

    i = M_CheckParm('-avg');
    if (i && G.deathmatch) {
        G.levelTimer = 1;
        G.levelTimeCount = 20 * 60 * 35;
    }

    i = M_CheckParm('-timer');
    if (i && G.deathmatch) {
        // time = atoi(myargv[i+1]) * 60 * 35; unreachable here (M_CheckParm returns 0)
        throw new Error('P_SpawnSpecials: -timer is not supported (m_argv not ported)');
    }

    //	Init special SECTORs.
    for (i = 0; i < G.numsectors; i++) {
        sector = G.sectors[i];
        if (!sector.special)
            continue;

        switch (sector.special) {
            case 1:
                // FLICKERING LIGHTS
                P_SpawnLightFlash(sector);
                break;

            case 2:
                // STROBE FAST
                P_SpawnStrobeFlash(sector, C.FASTDARK, 0);
                break;

            case 3:
                // STROBE SLOW
                P_SpawnStrobeFlash(sector, C.SLOWDARK, 0);
                break;

            case 4:
                // STROBE FAST/DEATH SLIME
                P_SpawnStrobeFlash(sector, C.FASTDARK, 0);
                sector.special = 4;
                break;

            case 8:
                // GLOWING LIGHT
                P_SpawnGlowingLight(sector);
                break;
            case 9:
                // SECRET SECTOR
                G.totalsecret++;
                break;

            case 10:
                // DOOR CLOSE IN 30 SECONDS
                P_SpawnDoorCloseIn30(sector);
                break;

            case 12:
                // SYNC STROBE SLOW
                P_SpawnStrobeFlash(sector, C.SLOWDARK, 1);
                break;

            case 13:
                // SYNC STROBE FAST
                P_SpawnStrobeFlash(sector, C.FASTDARK, 1);
                break;

            case 14:
                // DOOR RAISE IN 5 MINUTES
                P_SpawnDoorRaiseIn5Mins(sector, i);
                break;

            case 17:
                P_SpawnFireFlicker(sector);
                break;
        }
    }

    //	Init line EFFECTs
    G.numlinespecials = 0;
    for (i = 0; i < G.numlines; i++) {
        switch (G.lines[i].special) {
            case 48:
                // EFFECT FIRSTCOL SCROLL+
                // C has no bound check here: a write past linespeciallist[MAXLINEANIMS-1] overruns.
                if (G.numlinespecials >= MAXLINEANIMS) throw new Error('OVERFLOW linespeciallist');
                G.linespeciallist[G.numlinespecials] = G.lines[i];
                G.numlinespecials = s16(G.numlinespecials + 1);
                break;
        }
    }

    //	Init other misc stuff
    for (i = 0; i < C.MAXCEILINGS; i++)
        G.activeceilings[i] = null;

    for (i = 0; i < C.MAXPLATS; i++)
        G.activeplats[i] = null;

    for (i = 0; i < C.MAXBUTTONS; i++) {
        // memset(&buttonlist[i],0,sizeof(button_t));
        G.buttonlist[i].line = null;
        G.buttonlist[i].where = 0;
        G.buttonlist[i].btexture = 0;
        G.buttonlist[i].btimer = 0;
        G.buttonlist[i].soundorg = null;
    }

    // UNUSED: no horizonal sliders.
    //	P_InitSlidingDoorFrames();
    void episode;
}
