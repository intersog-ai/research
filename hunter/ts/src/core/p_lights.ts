// Port of p_lights.c (1997 source release, GPLv2). Transliterated; see notes/world.md
import { G } from './state';
import { line_t, sector_t, fireflicker_t, lightflash_t, strobe_t, glow_t } from './defs';
import * as C from './consts';
import { s16 } from './cint';
import { P_Random } from './m_random';
import { P_AddThinker } from './p_tick';
import { P_FindMinSurroundingLight, P_FindSectorFromLineTag, getNextSector } from './p_spec';

//
// FIRELIGHT FLICKER
//

//
// T_FireFlicker
//
export function T_FireFlicker(flick: fireflicker_t): void {
    let amount: number;

    if ((flick.count = (flick.count - 1) | 0))
        return;

    amount = (P_Random() & 3) * 16;

    if (flick.sector.lightlevel - amount < flick.minlight)
        flick.sector.lightlevel = s16(flick.minlight);
    else
        flick.sector.lightlevel = s16(flick.maxlight - amount);

    flick.count = 4;
}

//
// P_SpawnFireFlicker
//
export function P_SpawnFireFlicker(sector: sector_t): void {
    let flick: fireflicker_t;

    // Note that we are resetting sector attributes.
    // Nothing special about it during gameplay.
    sector.special = 0;

    flick = new fireflicker_t(); // Z_Malloc (PU_LEVSPEC)

    P_AddThinker(flick);

    flick.function = T_FireFlicker;
    flick.sector = sector;
    flick.maxlight = sector.lightlevel;
    flick.minlight = (P_FindMinSurroundingLight(sector, sector.lightlevel) + 16) | 0;
    flick.count = 4;
}

//
// BROKEN LIGHT FLASHING
//

//
// T_LightFlash
// Do flashing lights.
//
export function T_LightFlash(flash: lightflash_t): void {
    if ((flash.count = (flash.count - 1) | 0))
        return;

    if (flash.sector.lightlevel === flash.maxlight) {
        flash.sector.lightlevel = s16(flash.minlight);
        flash.count = (P_Random() & flash.mintime) + 1;
    } else {
        flash.sector.lightlevel = s16(flash.maxlight);
        flash.count = (P_Random() & flash.maxtime) + 1;
    }

}

//
// P_SpawnLightFlash
// After the map has been loaded, scan each sector
// for specials that spawn thinkers
//
export function P_SpawnLightFlash(sector: sector_t): void {
    let flash: lightflash_t;

    // nothing special about it during gameplay
    sector.special = 0;

    flash = new lightflash_t(); // Z_Malloc (PU_LEVSPEC)

    P_AddThinker(flash);

    flash.function = T_LightFlash;
    flash.sector = sector;
    flash.maxlight = sector.lightlevel;

    flash.minlight = P_FindMinSurroundingLight(sector, sector.lightlevel);
    flash.maxtime = 64;
    flash.mintime = 7;
    flash.count = (P_Random() & flash.maxtime) + 1;
}

//
// STROBE LIGHT FLASHING
//

//
// T_StrobeFlash
//
export function T_StrobeFlash(flash: strobe_t): void {
    if ((flash.count = (flash.count - 1) | 0))
        return;

    if (flash.sector.lightlevel === flash.minlight) {
        flash.sector.lightlevel = s16(flash.maxlight);
        flash.count = flash.brighttime;
    } else {
        flash.sector.lightlevel = s16(flash.minlight);
        flash.count = flash.darktime;
    }

}

//
// P_SpawnStrobeFlash
// After the map has been loaded, scan each sector
// for specials that spawn thinkers
//
export function P_SpawnStrobeFlash(sector: sector_t, fastOrSlow: number, inSync: number): void {
    let flash: strobe_t;

    flash = new strobe_t(); // Z_Malloc (PU_LEVSPEC)

    P_AddThinker(flash);

    flash.sector = sector;
    flash.darktime = fastOrSlow;
    flash.brighttime = C.STROBEBRIGHT;
    flash.function = T_StrobeFlash;
    flash.maxlight = sector.lightlevel;
    flash.minlight = P_FindMinSurroundingLight(sector, sector.lightlevel);

    if (flash.minlight === flash.maxlight)
        flash.minlight = 0;

    // nothing special about it during gameplay
    sector.special = 0;

    if (!inSync)
        flash.count = (P_Random() & 7) + 1;
    else
        flash.count = 1;
}

//
// Start strobing lights (usually from a trigger)
//
export function EV_StartLightStrobing(line: line_t): void {
    let secnum: number;
    let sec: sector_t;

    secnum = -1;
    while ((secnum = P_FindSectorFromLineTag(line, secnum)) >= 0) {
        sec = G.sectors[secnum];
        if (sec.specialdata)
            continue;

        P_SpawnStrobeFlash(sec, C.SLOWDARK, 0);
    }
}

//
// TURN LINE'S TAG LIGHTS OFF
//
export function EV_TurnTagLightsOff(line: line_t): void {
    let i: number;
    let j: number;
    let min: number;
    let sector: sector_t;
    let tsec: sector_t | null;
    let templine: line_t;

    for (j = 0; j < G.numsectors; j++) {
        sector = G.sectors[j];
        if (sector.tag === line.tag) {
            min = sector.lightlevel;
            for (i = 0; i < sector.linecount; i++) {
                templine = sector.lines[i];
                tsec = getNextSector(templine, sector);
                if (!tsec)
                    continue;
                if (tsec.lightlevel < min)
                    min = tsec.lightlevel;
            }
            sector.lightlevel = s16(min);
        }
    }
}

//
// TURN LINE'S TAG LIGHTS ON
//
export function EV_LightTurnOn(line: line_t, bright: number): void {
    let i: number;
    let j: number;
    let sector: sector_t;
    let temp: sector_t | null;
    let templine: line_t;

    for (i = 0; i < G.numsectors; i++) {
        sector = G.sectors[i];
        if (sector.tag === line.tag) {
            // bright = 0 means to search
            // for highest light level
            // surrounding sector
            // C quirk kept: bright is the parameter itself, so the value found for the first
            // tagged sector carries over to the following ones.
            if (!bright) {
                for (j = 0; j < sector.linecount; j++) {
                    templine = sector.lines[j];
                    temp = getNextSector(templine, sector);

                    if (!temp)
                        continue;

                    if (temp.lightlevel > bright)
                        bright = temp.lightlevel;
                }
            }
            sector.lightlevel = s16(bright);
        }
    }
}

//
// Spawn glowing light
//

export function T_Glow(g: glow_t): void {
    switch (g.direction) {
        case -1:
            // DOWN
            g.sector.lightlevel = s16(g.sector.lightlevel - C.GLOWSPEED);
            if (g.sector.lightlevel <= g.minlight) {
                g.sector.lightlevel = s16(g.sector.lightlevel + C.GLOWSPEED);
                g.direction = 1;
            }
            break;

        case 1:
            // UP
            g.sector.lightlevel = s16(g.sector.lightlevel + C.GLOWSPEED);
            if (g.sector.lightlevel >= g.maxlight) {
                g.sector.lightlevel = s16(g.sector.lightlevel - C.GLOWSPEED);
                g.direction = -1;
            }
            break;
    }
}

export function P_SpawnGlowingLight(sector: sector_t): void {
    let g: glow_t;

    g = new glow_t(); // Z_Malloc (PU_LEVSPEC)

    P_AddThinker(g);

    g.sector = sector;
    g.minlight = P_FindMinSurroundingLight(sector, sector.lightlevel);
    g.maxlight = sector.lightlevel;
    g.function = T_Glow;
    g.direction = -1;

    sector.special = 0;
}
