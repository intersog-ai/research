// Port of p_switch.c (1997 source release, GPLv2). Transliterated; see notes/world.md
import { G } from './state';
import { mobj_t, line_t, degenmobj_t } from './defs';
import * as C from './consts';
import { s16 } from './cint';
import { I_Error, S_StartSound } from './stubs';
import { R_TextureNumForName } from './r_data';
import { G_ExitLevel, G_SecretExitLevel } from './g_game';
import { EV_VerticalDoor, EV_DoDoor, EV_DoLockedDoor } from './p_doors';
import { EV_DoFloor, EV_BuildStairs } from './p_floor';
import { EV_DoCeiling } from './p_ceilng';
import { EV_DoPlat } from './p_plats';
import { EV_LightTurnOn } from './p_lights';
import { EV_DoDonut } from './p_spec';

// p_spec.h: switchlist_t and button_t
interface switchlist_t {
    name1: string;
    name2: string;
    episode: number; // short
}

export class button_t {
    line: line_t | null = null;
    where = 0;          // bwhere_e
    btexture = 0;
    btimer = 0;
    soundorg: degenmobj_t | mobj_t | null = null;
}

//
// CHANGE THE TEXTURE OF A WALL SWITCH TO ITS OPPOSITE
//
export const alphSwitchList: switchlist_t[] = [
    // Doom shareware episode 1 switches
    { name1: 'SW1BRCOM', name2: 'SW2BRCOM', episode: 1 },
    { name1: 'SW1BRN1', name2: 'SW2BRN1', episode: 1 },
    { name1: 'SW1BRN2', name2: 'SW2BRN2', episode: 1 },
    { name1: 'SW1BRNGN', name2: 'SW2BRNGN', episode: 1 },
    { name1: 'SW1BROWN', name2: 'SW2BROWN', episode: 1 },
    { name1: 'SW1COMM', name2: 'SW2COMM', episode: 1 },
    { name1: 'SW1COMP', name2: 'SW2COMP', episode: 1 },
    { name1: 'SW1DIRT', name2: 'SW2DIRT', episode: 1 },
    { name1: 'SW1EXIT', name2: 'SW2EXIT', episode: 1 },
    { name1: 'SW1GRAY', name2: 'SW2GRAY', episode: 1 },
    { name1: 'SW1GRAY1', name2: 'SW2GRAY1', episode: 1 },
    { name1: 'SW1METAL', name2: 'SW2METAL', episode: 1 },
    { name1: 'SW1PIPE', name2: 'SW2PIPE', episode: 1 },
    { name1: 'SW1SLAD', name2: 'SW2SLAD', episode: 1 },
    { name1: 'SW1STARG', name2: 'SW2STARG', episode: 1 },
    { name1: 'SW1STON1', name2: 'SW2STON1', episode: 1 },
    { name1: 'SW1STON2', name2: 'SW2STON2', episode: 1 },
    { name1: 'SW1STONE', name2: 'SW2STONE', episode: 1 },
    { name1: 'SW1STRTN', name2: 'SW2STRTN', episode: 1 },

    // Doom registered episodes 2&3 switches
    { name1: 'SW1BLUE', name2: 'SW2BLUE', episode: 2 },
    { name1: 'SW1CMT', name2: 'SW2CMT', episode: 2 },
    { name1: 'SW1GARG', name2: 'SW2GARG', episode: 2 },
    { name1: 'SW1GSTON', name2: 'SW2GSTON', episode: 2 },
    { name1: 'SW1HOT', name2: 'SW2HOT', episode: 2 },
    { name1: 'SW1LION', name2: 'SW2LION', episode: 2 },
    { name1: 'SW1SATYR', name2: 'SW2SATYR', episode: 2 },
    { name1: 'SW1SKIN', name2: 'SW2SKIN', episode: 2 },
    { name1: 'SW1VINE', name2: 'SW2VINE', episode: 2 },
    { name1: 'SW1WOOD', name2: 'SW2WOOD', episode: 2 },

    // Doom II switches
    { name1: 'SW1PANEL', name2: 'SW2PANEL', episode: 3 },
    { name1: 'SW1ROCK', name2: 'SW2ROCK', episode: 3 },
    { name1: 'SW1MET2', name2: 'SW2MET2', episode: 3 },
    { name1: 'SW1WDMET', name2: 'SW2WDMET', episode: 3 },
    { name1: 'SW1BRIK', name2: 'SW2BRIK', episode: 3 },
    { name1: 'SW1MOD1', name2: 'SW2MOD1', episode: 3 },
    { name1: 'SW1ZIM', name2: 'SW2ZIM', episode: 3 },
    { name1: 'SW1STON6', name2: 'SW2STON6', episode: 3 },
    { name1: 'SW1TEK', name2: 'SW2TEK', episode: 3 },
    { name1: 'SW1MARB', name2: 'SW2MARB', episode: 3 },
    { name1: 'SW1SKULL', name2: 'SW2SKULL', episode: 3 },

    { name1: '', name2: '', episode: 0 },
];

// int switchlist[MAXSWITCHES * 2]; int numswitches; button_t buttonlist[MAXBUTTONS]: in G.
// state.ts starts buttonlist as []; C starts it as MAXBUTTONS zeroed button_t.
if (G.buttonlist.length === 0) G.buttonlist = Array.from({ length: C.MAXBUTTONS }, () => new button_t());

//
// P_InitSwitchList
// Only called at game initialization.
//
export function P_InitSwitchList(): void {
    let i: number;
    let index: number;
    let episode: number;

    episode = 1;

    if (G.gamemode === C.registered)
        episode = 2;
    else
        if (G.gamemode === C.commercial)
            episode = 3;

    for (index = 0, i = 0; i < C.MAXSWITCHES; i++) {
        if (!alphSwitchList[i].episode) {
            G.numswitches = (index / 2) | 0;
            G.switchlist[index] = -1;
            break;
        }

        if (alphSwitchList[i].episode <= episode) {
            G.switchlist[index++] = R_TextureNumForName(alphSwitchList[i].name1);
            G.switchlist[index++] = R_TextureNumForName(alphSwitchList[i].name2);
        }
    }
}

//
// Start a button counting down till it turns off.
//
export function P_StartButton(line: line_t, w: number, texture: number, time: number): void {
    let i: number;

    // See if button is already pressed
    for (i = 0; i < C.MAXBUTTONS; i++) {
        if (G.buttonlist[i].btimer
            && G.buttonlist[i].line === line) {

            return;
        }
    }

    for (i = 0; i < C.MAXBUTTONS; i++) {
        if (!G.buttonlist[i].btimer) {
            G.buttonlist[i].line = line;
            G.buttonlist[i].where = w;
            G.buttonlist[i].btexture = texture;
            G.buttonlist[i].btimer = time;
            G.buttonlist[i].soundorg = line.frontsector!.soundorg;
            return;
        }
    }

    I_Error('P_StartButton: no button slots left!');
}

//
// Function that changes wall texture.
// Tell it if switch is ok to use again (1=yes, it's a button).
//
export function P_ChangeSwitchTexture(line: line_t, useAgain: number): void {
    let texTop: number;
    let texMid: number;
    let texBot: number;
    let i: number;
    let sound: number;

    if (!useAgain)
        line.special = 0;

    texTop = G.sides[line.sidenum[0]].toptexture;
    texMid = G.sides[line.sidenum[0]].midtexture;
    texBot = G.sides[line.sidenum[0]].bottomtexture;

    sound = C.sfx_swtchn;

    // EXIT SWITCH?
    if (line.special === 11)
        sound = C.sfx_swtchx;

    for (i = 0; i < G.numswitches * 2; i++) {
        if (G.switchlist[i] === texTop) {
            S_StartSound(G.buttonlist[0].soundorg, sound);
            G.sides[line.sidenum[0]].toptexture = s16(G.switchlist[i ^ 1]);

            if (useAgain)
                P_StartButton(line, C.top, G.switchlist[i], C.BUTTONTIME);

            return;
        } else {
            if (G.switchlist[i] === texMid) {
                S_StartSound(G.buttonlist[0].soundorg, sound);
                G.sides[line.sidenum[0]].midtexture = s16(G.switchlist[i ^ 1]);

                if (useAgain)
                    P_StartButton(line, C.middle, G.switchlist[i], C.BUTTONTIME);

                return;
            } else {
                if (G.switchlist[i] === texBot) {
                    S_StartSound(G.buttonlist[0].soundorg, sound);
                    G.sides[line.sidenum[0]].bottomtexture = s16(G.switchlist[i ^ 1]);

                    if (useAgain)
                        P_StartButton(line, C.bottom, G.switchlist[i], C.BUTTONTIME);

                    return;
                }
            }
        }
    }
}

//
// P_UseSpecialLine
// Called when a thing uses a special line.
// Only the front sides of lines are usable.
//
export function P_UseSpecialLine(thing: mobj_t, line: line_t, side: number): number {

    // Err...
    // Use the back sides of VERY SPECIAL lines...
    if (side) {
        switch (line.special) {
            case 124:
                // Sliding door open&close
                // UNUSED?
                break;

            default:
                return 0;
                break;
        }
    }

    // Switches that other things can activate.
    if (!thing.player) {
        // never open secret doors
        if (line.flags & C.ML_SECRET)
            return 0;

        switch (line.special) {
            case 1: 	// MANUAL DOOR RAISE
            case 32:	// MANUAL BLUE
            case 33:	// MANUAL RED
            case 34:	// MANUAL YELLOW
                break;

            default:
                return 0;
                break;
        }
    }

    // do something
    switch (line.special) {
        // MANUALS
        case 1:		// Vertical Door
        case 26:		// Blue Door/Locked
        case 27:		// Yellow Door /Locked
        case 28:		// Red Door /Locked

        case 31:		// Manual door open
        case 32:		// Blue locked door open
        case 33:		// Red locked door open
        case 34:		// Yellow locked door open

        case 117:		// Blazing door raise
        case 118:		// Blazing door open
            EV_VerticalDoor(line, thing);
            break;

        //UNUSED - Door Slide Open&Close
        // case 124:
        // EV_SlidingDoor (line, thing);
        // break;

        // SWITCHES
        case 7:
            // Build Stairs
            if (EV_BuildStairs(line, C.build8))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 9:
            // Change Donut
            if (EV_DoDonut(line))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 11:
            // Exit level
            P_ChangeSwitchTexture(line, 0);
            G_ExitLevel();
            break;

        case 14:
            // Raise Floor 32 and change texture
            if (EV_DoPlat(line, C.raiseAndChange, 32))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 15:
            // Raise Floor 24 and change texture
            if (EV_DoPlat(line, C.raiseAndChange, 24))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 18:
            // Raise Floor to next highest floor
            if (EV_DoFloor(line, C.raiseFloorToNearest))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 20:
            // Raise Plat next highest floor and change texture
            if (EV_DoPlat(line, C.raiseToNearestAndChange, 0))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 21:
            // PlatDownWaitUpStay
            if (EV_DoPlat(line, C.downWaitUpStay, 0))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 23:
            // Lower Floor to Lowest
            if (EV_DoFloor(line, C.lowerFloorToLowest))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 29:
            // Raise Door
            if (EV_DoDoor(line, C.normal))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 41:
            // Lower Ceiling to Floor
            if (EV_DoCeiling(line, C.lowerToFloor))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 71:
            // Turbo Lower Floor
            if (EV_DoFloor(line, C.turboLower))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 49:
            // Ceiling Crush And Raise
            if (EV_DoCeiling(line, C.crushAndRaise))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 50:
            // Close Door
            if (EV_DoDoor(line, C.close))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 51:
            // Secret EXIT
            P_ChangeSwitchTexture(line, 0);
            G_SecretExitLevel();
            break;

        case 55:
            // Raise Floor Crush
            if (EV_DoFloor(line, C.raiseFloorCrush))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 101:
            // Raise Floor
            if (EV_DoFloor(line, C.raiseFloor))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 102:
            // Lower Floor to Surrounding floor height
            if (EV_DoFloor(line, C.lowerFloor))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 103:
            // Open Door
            if (EV_DoDoor(line, C.open))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 111:
            // Blazing Door Raise (faster than TURBO!)
            if (EV_DoDoor(line, C.blazeRaise))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 112:
            // Blazing Door Open (faster than TURBO!)
            if (EV_DoDoor(line, C.blazeOpen))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 113:
            // Blazing Door Close (faster than TURBO!)
            if (EV_DoDoor(line, C.blazeClose))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 122:
            // Blazing PlatDownWaitUpStay
            if (EV_DoPlat(line, C.blazeDWUS, 0))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 127:
            // Build Stairs Turbo 16
            if (EV_BuildStairs(line, C.turbo16))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 131:
            // Raise Floor Turbo
            if (EV_DoFloor(line, C.raiseFloorTurbo))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 133:
        // BlzOpenDoor BLUE
        case 135:
        // BlzOpenDoor RED
        case 137:
            // BlzOpenDoor YELLOW
            if (EV_DoLockedDoor(line, C.blazeOpen, thing))
                P_ChangeSwitchTexture(line, 0);
            break;

        case 140:
            // Raise Floor 512
            if (EV_DoFloor(line, C.raiseFloor512))
                P_ChangeSwitchTexture(line, 0);
            break;

        // BUTTONS
        case 42:
            // Close Door
            if (EV_DoDoor(line, C.close))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 43:
            // Lower Ceiling to Floor
            if (EV_DoCeiling(line, C.lowerToFloor))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 45:
            // Lower Floor to Surrounding floor height
            if (EV_DoFloor(line, C.lowerFloor))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 60:
            // Lower Floor to Lowest
            if (EV_DoFloor(line, C.lowerFloorToLowest))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 61:
            // Open Door
            if (EV_DoDoor(line, C.open))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 62:
            // PlatDownWaitUpStay
            if (EV_DoPlat(line, C.downWaitUpStay, 1))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 63:
            // Raise Door
            if (EV_DoDoor(line, C.normal))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 64:
            // Raise Floor to ceiling
            if (EV_DoFloor(line, C.raiseFloor))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 66:
            // Raise Floor 24 and change texture
            if (EV_DoPlat(line, C.raiseAndChange, 24))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 67:
            // Raise Floor 32 and change texture
            if (EV_DoPlat(line, C.raiseAndChange, 32))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 65:
            // Raise Floor Crush
            if (EV_DoFloor(line, C.raiseFloorCrush))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 68:
            // Raise Plat to next highest floor and change texture
            if (EV_DoPlat(line, C.raiseToNearestAndChange, 0))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 69:
            // Raise Floor to next highest floor
            if (EV_DoFloor(line, C.raiseFloorToNearest))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 70:
            // Turbo Lower Floor
            if (EV_DoFloor(line, C.turboLower))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 114:
            // Blazing Door Raise (faster than TURBO!)
            if (EV_DoDoor(line, C.blazeRaise))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 115:
            // Blazing Door Open (faster than TURBO!)
            if (EV_DoDoor(line, C.blazeOpen))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 116:
            // Blazing Door Close (faster than TURBO!)
            if (EV_DoDoor(line, C.blazeClose))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 123:
            // Blazing PlatDownWaitUpStay
            if (EV_DoPlat(line, C.blazeDWUS, 0))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 132:
            // Raise Floor Turbo
            if (EV_DoFloor(line, C.raiseFloorTurbo))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 99:
        // BlzOpenDoor BLUE
        case 134:
        // BlzOpenDoor RED
        case 136:
            // BlzOpenDoor YELLOW
            if (EV_DoLockedDoor(line, C.blazeOpen, thing))
                P_ChangeSwitchTexture(line, 1);
            break;

        case 138:
            // Light Turn On
            EV_LightTurnOn(line, 255);
            P_ChangeSwitchTexture(line, 1);
            break;

        case 139:
            // Light Turn Off
            EV_LightTurnOn(line, 35);
            P_ChangeSwitchTexture(line, 1);
            break;

    }

    return 1;
}
