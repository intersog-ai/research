// Port of p_tick.c (1997 source release, GPLv2). Transliterated; see notes/objects.md
import { G } from './state';
import { thinker_t } from './defs';
import * as C from './consts';
import { P_PlayerThink } from './p_user';
import { P_UpdateSpecials } from './p_spec';
import { P_RespawnSpecials } from './p_mobj';

// menuactive is an m_menu.c global; the game core only reads it here. Not in state.ts.
G.menuactive ??= 0;

// int leveltime: G.leveltime
// thinker_t thinkercap: G.thinkercap (both the head and tail of the thinker list)

//
// THINKERS
// All thinkers should be allocated by Z_Malloc
// so they can be operated on uniformly.
// The actual structures will vary in size,
// but the first element must be thinker_t.
//

//
// P_InitThinkers
//
export function P_InitThinkers(): void {
    G.thinkercap.prev = G.thinkercap.next = G.thinkercap;
}

//
// P_AddThinker
// Adds a new thinker at the end of the list.
//
export function P_AddThinker(thinker: thinker_t): void {
    G.thinkercap.prev.next = thinker;
    thinker.next = G.thinkercap;
    thinker.prev = G.thinkercap.prev;
    G.thinkercap.prev = thinker;
}

//
// P_RemoveThinker
// Deallocation is lazy -- it will not actually be freed
// until its thinking turn comes up.
//
export function P_RemoveThinker(thinker: thinker_t): void {
    // FIXME: NOP.
    thinker.function = -1;
}

//
// P_AllocateThinker
// Allocates memory and adds a new thinker at the end of the list.
//
export function P_AllocateThinker(thinker: thinker_t): void {
}

//
// P_RunThinkers
//
export function P_RunThinkers(): void {
    let currentthinker: thinker_t;

    currentthinker = G.thinkercap.next;
    while (currentthinker !== G.thinkercap) {
        if (currentthinker.function === -1) {
            // time to remove it
            currentthinker.next.prev = currentthinker.prev;
            currentthinker.prev.next = currentthinker.next;
            // Z_Free (currentthinker): the C then reads ->next of the freed block,
            // which the zone allocator leaves intact; the object keeps its next here.
        } else {
            if (currentthinker.function)
                currentthinker.function(currentthinker);
        }
        currentthinker = currentthinker.next;
    }
}

//
// P_Ticker
//
export function P_Ticker(): void {
    let i: number;

    // run the tic
    if (G.paused)
        return;

    // pause if in menu and at least one tic has been run
    if (!G.netgame
        && G.menuactive
        && !G.demoplayback
        && G.players[G.consoleplayer].viewz !== 1) {
        return;
    }

    for (i = 0; i < C.MAXPLAYERS; i++)
        if (G.playeringame[i])
            P_PlayerThink(G.players[i]);

    P_RunThinkers();
    P_UpdateSpecials();
    P_RespawnSpecials();

    // for par times
    G.leveltime++;
}
