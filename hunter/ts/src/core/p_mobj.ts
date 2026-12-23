// Port of p_mobj.c (1997 source release, GPLv2). Transliterated; see notes/objects.md
import { isModern, modernMove } from './modern.ts';
import { G } from './state';
import { mobj_t, player_t, mapthing_t, subsector_t, thinker_t } from './defs';
import * as C from './consts';
import { states, mobjinfo, finesine, finecosine } from './data';
import type { state_t, mobjinfo_t } from './data';
import { FixedMul, idiv } from './cint';
import { ACTIONS } from './actions';
import { P_Random } from './m_random';
import { I_Error, S_StartSound, S_StopSound, ST_Start, HU_Start } from './stubs';
import { P_AddThinker, P_RemoveThinker } from './p_tick';
import { P_SetThingPosition, P_UnsetThingPosition, P_AproxDistance } from './p_maputl';
import { P_TryMove, P_SlideMove, P_CheckPosition, P_AimLineAttack } from './p_map';
import { R_PointInSubsector, R_PointToAngle2 } from './r_main';
import { G_PlayerReborn } from './g_game';
import { P_SetupPsprites } from './p_pspr';

// int test; (p_mobj.c file-scope global, unused; not in state.ts)
G.test ??= 0;

// C `st - states`: index of a state_t object in states[].
const stateIndex = new Map<state_t, number>();
states.forEach((s, i) => stateIndex.set(s, i));

// C struct assignment `a = b` of a mapthing_t (copies the fields, does not share the object).
function copy_mapthing(dst: mapthing_t, src: mapthing_t): void {
    dst.x = src.x; dst.y = src.y; dst.angle = src.angle; dst.type = src.type; dst.options = src.options;
}

//
// P_SetMobjState
// Returns true if the mobj is still present.
//
export function P_SetMobjState(mobj: mobj_t, state: number): number {
    let st: state_t;

    do {
        if (state === C.S_NULL) {
            mobj.state = null as any;   // (state_t *) S_NULL
            P_RemoveMobj(mobj);
            return 0;
        }

        st = states[state];
        mobj.state = st;
        mobj.tics = st.tics;
        mobj.sprite = st.sprite;
        mobj.frame = st.frame;

        // Modified handling.
        // Call action functions when the state is set
        const a = st.action;
        if (a)
            ACTIONS[a](mobj);

        state = st.nextstate;
    } while (!mobj.tics);

    return 1;
}

//
// P_ExplodeMissile
//
export function P_ExplodeMissile(mo: mobj_t): void {
    mo.momx = mo.momy = mo.momz = 0;

    P_SetMobjState(mo, mobjinfo[mo.type].deathstate);

    mo.tics -= P_Random() & 3;

    if (mo.tics < 1)
        mo.tics = 1;

    mo.flags &= ~C.MF_MISSILE;

    if (mo.info.deathsound)
        S_StartSound(mo, mo.info.deathsound);
}

//
// P_XYMovement
//
const STOPSPEED = 0x1000;
const FRICTION = 0xe800;

export function P_XYMovement(mo: mobj_t): void {
    let ptryx: number;
    let ptryy: number;
    let player: player_t | null;
    let xmove: number;
    let ymove: number;

    if (!mo.momx && !mo.momy) {
        if (mo.flags & C.MF_SKULLFLY) {
            // the skull slammed into something
            mo.flags &= ~C.MF_SKULLFLY;
            mo.momx = mo.momy = mo.momz = 0;

            P_SetMobjState(mo, mo.info.spawnstate);
        }
        return;
    }

    player = mo.player;

    if (isModern(mo)) {
        modernMove(mo);
        if (!mo.momx && !mo.momy && !player!.cmd.forwardmove && !player!.cmd.sidemove && ((stateIndex.get(player!.mo!.state)! - C.S_PLAY_RUN1) >>> 0) < 4)
            P_SetMobjState(mo, C.S_PLAY);
        return;
    }

    if (mo.momx > C.MAXMOVE)
        mo.momx = C.MAXMOVE;
    else if (mo.momx < -C.MAXMOVE)
        mo.momx = -C.MAXMOVE;

    if (mo.momy > C.MAXMOVE)
        mo.momy = C.MAXMOVE;
    else if (mo.momy < -C.MAXMOVE)
        mo.momy = -C.MAXMOVE;

    xmove = mo.momx;
    ymove = mo.momy;

    do {
        // C quirk kept: only positive moves are split in halves.
        if (xmove > idiv(C.MAXMOVE, 2) || ymove > idiv(C.MAXMOVE, 2)) {
            ptryx = (mo.x + idiv(xmove, 2)) | 0;
            ptryy = (mo.y + idiv(ymove, 2)) | 0;
            xmove >>= 1;
            ymove >>= 1;
        }
        else {
            ptryx = (mo.x + xmove) | 0;
            ptryy = (mo.y + ymove) | 0;
            xmove = ymove = 0;
        }

        if (!P_TryMove(mo, ptryx, ptryy)) {
            // blocked move
            if (mo.player) {	// try to slide along it
                P_SlideMove(mo);
            }
            else if (mo.flags & C.MF_MISSILE) {
                // explode a missile
                if (G.ceilingline &&
                    G.ceilingline.backsector &&
                    G.ceilingline.backsector.ceilingpic === G.skyflatnum) {
                    // Hack to prevent missiles exploding
                    // against the sky.
                    // Does not handle sky floors.
                    P_RemoveMobj(mo);
                    return;
                }
                P_ExplodeMissile(mo);
            }
            else
                mo.momx = mo.momy = 0;
        }
    } while (xmove || ymove);

    // slow down
    if (player && player.cheats & C.CF_NOMOMENTUM) {
        // debug option for no sliding at all
        mo.momx = mo.momy = 0;
        return;
    }

    if (mo.flags & (C.MF_MISSILE | C.MF_SKULLFLY))
        return; 	// no friction for missiles ever

    if (mo.z > mo.floorz)
        return;		// no friction when airborne

    if (mo.flags & C.MF_CORPSE) {
        // do not stop sliding
        //  if halfway off a step with some momentum
        if (mo.momx > idiv(C.FRACUNIT, 4)
            || mo.momx < -idiv(C.FRACUNIT, 4)
            || mo.momy > idiv(C.FRACUNIT, 4)
            || mo.momy < -idiv(C.FRACUNIT, 4)) {
            if (mo.floorz !== mo.subsector.sector.floorheight)
                return;
        }
    }

    if (mo.momx > -STOPSPEED
        && mo.momx < STOPSPEED
        && mo.momy > -STOPSPEED
        && mo.momy < STOPSPEED
        && (!player
            || (player.cmd.forwardmove === 0
                && player.cmd.sidemove === 0))) {
        // if in a walking frame, stop moving
        // C: (unsigned)((player->mo->state - states) - S_PLAY_RUN1) < 4
        if (player && ((stateIndex.get(player.mo!.state)! - C.S_PLAY_RUN1) >>> 0) < 4)
            P_SetMobjState(player.mo!, C.S_PLAY);

        mo.momx = 0;
        mo.momy = 0;
    }
    else {
        mo.momx = FixedMul(mo.momx, FRICTION);
        mo.momy = FixedMul(mo.momy, FRICTION);
    }
}

//
// P_ZMovement
//
export function P_ZMovement(mo: mobj_t): void {
    let dist: number;
    let delta: number;

    // check for smooth step up
    if (mo.player && mo.z < mo.floorz) {
        mo.player.viewheight = (mo.player.viewheight - ((mo.floorz - mo.z) | 0)) | 0;

        mo.player.deltaviewheight
            = ((C.VIEWHEIGHT - mo.player.viewheight) | 0) >> 3;
    }

    // adjust height
    mo.z = (mo.z + mo.momz) | 0;

    if (mo.flags & C.MF_FLOAT
        && mo.target) {
        // float down towards target if too close
        if (!(mo.flags & C.MF_SKULLFLY)
            && !(mo.flags & C.MF_INFLOAT)) {
            dist = P_AproxDistance((mo.x - mo.target.x) | 0,
                (mo.y - mo.target.y) | 0);

            delta = (((mo.target.z + (mo.height >> 1)) | 0) - mo.z) | 0;

            if (delta < 0 && dist < ((-Math.imul(delta, 3)) | 0))
                mo.z = (mo.z - C.FLOATSPEED) | 0;
            else if (delta > 0 && dist < Math.imul(delta, 3))
                mo.z = (mo.z + C.FLOATSPEED) | 0;
        }

    }

    // clip movement
    if (mo.z <= mo.floorz) {
        // hit the floor

        // Note (id):
        //  somebody left this after the setting momz to 0,
        //  kinda useless there.
        if (mo.flags & C.MF_SKULLFLY) {
            // the skull slammed into something
            mo.momz = (-mo.momz) | 0;
        }

        if (mo.momz < 0) {
            if (mo.player
                && mo.momz < -C.GRAVITY * 8) {
                // Squat down.
                // Decrease viewheight for a moment
                // after hitting the ground (hard),
                // and utter appropriate sound.
                mo.player.deltaviewheight = mo.momz >> 3;
                S_StartSound(mo, C.sfx_oof);
            }
            mo.momz = 0;
        }
        mo.z = mo.floorz;

        if ((mo.flags & C.MF_MISSILE)
            && !(mo.flags & C.MF_NOCLIP)) {
            P_ExplodeMissile(mo);
            return;
        }
    }
    else if (!(mo.flags & C.MF_NOGRAVITY)) {
        if (mo.momz === 0)
            mo.momz = -C.GRAVITY * 2;
        else
            mo.momz = (mo.momz - C.GRAVITY) | 0;
    }

    if (((mo.z + mo.height) | 0) > mo.ceilingz) {
        // hit the ceiling
        if (mo.momz > 0)
            mo.momz = 0;
        {
            mo.z = (mo.ceilingz - mo.height) | 0;
        }

        if (mo.flags & C.MF_SKULLFLY) {	// the skull slammed into something
            mo.momz = (-mo.momz) | 0;
        }

        if ((mo.flags & C.MF_MISSILE)
            && !(mo.flags & C.MF_NOCLIP)) {
            P_ExplodeMissile(mo);
            return;
        }
    }
}

//
// P_NightmareRespawn
//
export function P_NightmareRespawn(mobj: mobj_t): void {
    let x: number;
    let y: number;
    let z: number;
    let ss: subsector_t;
    let mo: mobj_t;
    let mthing: mapthing_t;

    x = mobj.spawnpoint.x << C.FRACBITS;
    y = mobj.spawnpoint.y << C.FRACBITS;

    // somthing is occupying it's position?
    if (!P_CheckPosition(mobj, x, y))
        return;	// no respwan

    // spawn a teleport fog at old spot
    // because of removal of the body?
    mo = P_SpawnMobj(mobj.x,
        mobj.y,
        mobj.subsector.sector.floorheight, C.MT_TFOG);
    // initiate teleport sound
    S_StartSound(mo, C.sfx_telept);

    // spawn a teleport fog at the new spot
    ss = R_PointInSubsector(x, y);

    mo = P_SpawnMobj(x, y, ss.sector.floorheight, C.MT_TFOG);

    S_StartSound(mo, C.sfx_telept);

    // spawn the new monster
    mthing = mobj.spawnpoint;

    // spawn it
    if (mobj.info.flags & C.MF_SPAWNCEILING)
        z = C.ONCEILINGZ;
    else
        z = C.ONFLOORZ;

    // inherit attributes from deceased one
    mo = P_SpawnMobj(x, y, z, mobj.type);
    copy_mapthing(mo.spawnpoint, mobj.spawnpoint);
    mo.angle = Math.imul(C.ANG45, idiv(mthing.angle, 45)) >>> 0;

    if (mthing.options & C.MTF_AMBUSH)
        mo.flags |= C.MF_AMBUSH;

    mo.reactiontime = 18;

    // remove the old monster,
    P_RemoveMobj(mobj);
}

//
// P_MobjThinker
//
export function P_MobjThinker(mobj: mobj_t): void {
    // momentum movement
    if (mobj.momx
        || mobj.momy
        || (mobj.flags & C.MF_SKULLFLY)) {
        P_XYMovement(mobj);

        // FIXME: decent NOP/NULL/Nil function pointer please.
        if (mobj.function === -1)
            return;		// mobj was removed
    }
    if ((mobj.z !== mobj.floorz)
        || mobj.momz) {
        P_ZMovement(mobj);

        // FIXME: decent NOP/NULL/Nil function pointer please.
        if (mobj.function === -1)
            return;		// mobj was removed
    }

    // cycle through states,
    // calling action functions at transitions
    if (mobj.tics !== -1) {
        mobj.tics--;

        // you can cycle through multiple states in a tic
        if (!mobj.tics)
            if (!P_SetMobjState(mobj, mobj.state.nextstate))
                return;		// freed itself
    }
    else {
        // check for nightmare respawn
        if (!(mobj.flags & C.MF_COUNTKILL))
            return;

        if (!G.respawnmonsters)
            return;

        mobj.movecount++;

        if (mobj.movecount < 12 * 35)
            return;

        if (G.leveltime & 31)
            return;

        if (P_Random() > 4)
            return;

        P_NightmareRespawn(mobj);
    }

}

//
// P_SpawnMobj
//
export function P_SpawnMobj(x: number, y: number, z: number, type: number): mobj_t {
    let mobj: mobj_t;
    let st: state_t;
    let info: mobjinfo_t;

    // Z_Malloc + memset 0: every field of a new mobj_t starts at 0 or null.
    mobj = new mobj_t();
    info = mobjinfo[type];

    mobj.type = type;
    mobj.info = info;
    mobj.x = x;
    mobj.y = y;
    mobj.radius = info.radius;
    mobj.height = info.height;
    mobj.flags = info.flags;
    mobj.health = info.spawnhealth;

    if (G.gameskill !== C.sk_nightmare)
        mobj.reactiontime = info.reactiontime;

    mobj.lastlook = P_Random() % C.MAXPLAYERS;
    // do not set the state with P_SetMobjState,
    // because action routines can not be called yet
    st = states[info.spawnstate];

    mobj.state = st;
    mobj.tics = st.tics;
    mobj.sprite = st.sprite;
    mobj.frame = st.frame;

    // set subsector and/or block links
    P_SetThingPosition(mobj);

    mobj.floorz = mobj.subsector.sector.floorheight;
    mobj.ceilingz = mobj.subsector.sector.ceilingheight;

    if (z === C.ONFLOORZ)
        mobj.z = mobj.floorz;
    else if (z === C.ONCEILINGZ)
        mobj.z = (mobj.ceilingz - mobj.info.height) | 0;
    else
        mobj.z = z;

    mobj.function = P_MobjThinker;

    P_AddThinker(mobj);

    return mobj;
}

//
// P_RemoveMobj
//
// mapthing_t itemrespawnque[ITEMQUESIZE]; int itemrespawntime[ITEMQUESIZE];
// int iquehead; int iquetail;  -> G.itemrespawnque, G.itemrespawntime, G.iquehead, G.iquetail

export function P_RemoveMobj(mobj: mobj_t): void {
    if ((mobj.flags & C.MF_SPECIAL)
        && !(mobj.flags & C.MF_DROPPED)
        && (mobj.type !== C.MT_INV)
        && (mobj.type !== C.MT_INS)) {
        copy_mapthing(G.itemrespawnque[G.iquehead], mobj.spawnpoint);
        G.itemrespawntime[G.iquehead] = G.leveltime;
        G.iquehead = (G.iquehead + 1) & (C.ITEMQUESIZE - 1);

        // lose one off the end?
        if (G.iquehead === G.iquetail)
            G.iquetail = (G.iquetail + 1) & (C.ITEMQUESIZE - 1);
    }

    // unlink from sector and block lists
    P_UnsetThingPosition(mobj);

    // stop any playing sound
    S_StopSound(mobj);

    // free block
    P_RemoveThinker(mobj as thinker_t);
}

//
// P_RespawnSpecials
//
export function P_RespawnSpecials(): void {
    let x: number;
    let y: number;
    let z: number;

    let ss: subsector_t;
    let mo: mobj_t;
    let mthing: mapthing_t;

    let i: number;

    // only respawn items in deathmatch
    if (G.deathmatch !== 2)
        return;	//

    // nothing left to respawn?
    if (G.iquehead === G.iquetail)
        return;

    // wait at least 30 seconds
    if (((G.leveltime - G.itemrespawntime[G.iquetail]) | 0) < 30 * 35)
        return;

    mthing = G.itemrespawnque[G.iquetail];

    x = mthing.x << C.FRACBITS;
    y = mthing.y << C.FRACBITS;

    // spawn a teleport fog at the new spot
    ss = R_PointInSubsector(x, y);
    mo = P_SpawnMobj(x, y, ss.sector.floorheight, C.MT_IFOG);
    S_StartSound(mo, C.sfx_itmbk);

    // find which type to spawn
    for (i = 0; i < C.NUMMOBJTYPES; i++) {
        if (mthing.type === mobjinfo[i].doomednum)
            break;
    }

    // spawn it
    // (C reads mobjinfo[NUMMOBJTYPES] past the end if no type matched; here that read throws.)
    if (mobjinfo[i].flags & C.MF_SPAWNCEILING)
        z = C.ONCEILINGZ;
    else
        z = C.ONFLOORZ;

    mo = P_SpawnMobj(x, y, z, i);
    copy_mapthing(mo.spawnpoint, mthing);
    mo.angle = Math.imul(C.ANG45, idiv(mthing.angle, 45)) >>> 0;

    // pull it from the que
    G.iquetail = (G.iquetail + 1) & (C.ITEMQUESIZE - 1);
}

//
// P_SpawnPlayer
// Called when a player is spawned on the level.
// Most of the player structure stays unchanged
//  between levels.
//
export function P_SpawnPlayer(mthing: mapthing_t): void {
    let p: player_t;
    let x: number;
    let y: number;
    let z: number;

    let mobj: mobj_t;

    let i: number;

    // not playing?
    if (!G.playeringame[mthing.type - 1])
        return;

    p = G.players[mthing.type - 1];

    if (p.playerstate === C.PST_REBORN)
        G_PlayerReborn(mthing.type - 1);

    x = mthing.x << C.FRACBITS;
    y = mthing.y << C.FRACBITS;
    z = C.ONFLOORZ;
    mobj = P_SpawnMobj(x, y, z, C.MT_PLAYER);

    // set color translations for player sprites
    if (mthing.type > 1)
        mobj.flags |= (mthing.type - 1) << C.MF_TRANSSHIFT;

    mobj.angle = Math.imul(C.ANG45, idiv(mthing.angle, 45)) >>> 0;
    mobj.player = p;
    mobj.health = p.health;

    p.mo = mobj;
    p.playerstate = C.PST_LIVE;
    p.refire = 0;
    p.message = null;
    p.damagecount = 0;
    p.bonuscount = 0;
    p.extralight = 0;
    p.fixedcolormap = 0;
    p.viewheight = C.VIEWHEIGHT;

    // setup gun psprite
    P_SetupPsprites(p);

    // give all cards in death match mode
    if (G.deathmatch)
        for (i = 0; i < C.NUMCARDS; i++)
            p.cards[i] = 1;

    if (mthing.type - 1 === G.consoleplayer) {
        // wake up the status bar
        ST_Start();
        // wake up the heads up text
        HU_Start();
    }
}

//
// P_SpawnMapThing
// The fields of the mapthing should
// already be in host byte order.
//
export function P_SpawnMapThing(mthing: mapthing_t): void {
    let i: number;
    let bit: number;
    let mobj: mobj_t;
    let x: number;
    let y: number;
    let z: number;

    // count deathmatch start positions
    if (mthing.type === 11) {
        // deathmatch_p is an index into deathmatchstarts
        if (G.deathmatch_p < 10) {
            copy_mapthing(G.deathmatchstarts[G.deathmatch_p], mthing);
            G.deathmatch_p++;
        }
        return;
    }

    // check for players specially
    if (mthing.type <= 4) {
        // save spots for respawning in network games
        // (type <= 0 would write before playerstarts[] in C)
        if (mthing.type - 1 < 0)
            throw new Error('OVERFLOW playerstarts');
        copy_mapthing(G.playerstarts[mthing.type - 1], mthing);
        if (!G.deathmatch)
            P_SpawnPlayer(mthing);

        return;
    }

    // check for apropriate skill level
    if (!G.netgame && (mthing.options & 16))
        return;

    if (G.gameskill === C.sk_baby)
        bit = 1;
    else if (G.gameskill === C.sk_nightmare)
        bit = 4;
    else
        bit = 1 << (G.gameskill - 1);

    if (!(mthing.options & bit))
        return;

    // find which type to spawn
    for (i = 0; i < C.NUMMOBJTYPES; i++)
        if (mthing.type === mobjinfo[i].doomednum)
            break;

    if (i === C.NUMMOBJTYPES)
        I_Error("P_SpawnMapThing: Unknown type %i at (%i, %i)",
            mthing.type,
            mthing.x, mthing.y);

    // don't spawn keycards and players in deathmatch
    if (G.deathmatch && mobjinfo[i].flags & C.MF_NOTDMATCH)
        return;

    // don't spawn any monsters if -nomonsters
    if (G.nomonsters
        && (i === C.MT_SKULL
            || (mobjinfo[i].flags & C.MF_COUNTKILL))) {
        return;
    }

    // spawn it
    x = mthing.x << C.FRACBITS;
    y = mthing.y << C.FRACBITS;

    if (mobjinfo[i].flags & C.MF_SPAWNCEILING)
        z = C.ONCEILINGZ;
    else
        z = C.ONFLOORZ;

    mobj = P_SpawnMobj(x, y, z, i);
    copy_mapthing(mobj.spawnpoint, mthing);

    if (mobj.tics > 0)
        mobj.tics = 1 + (P_Random() % mobj.tics);
    if (mobj.flags & C.MF_COUNTKILL)
        G.totalkills++;
    if (mobj.flags & C.MF_COUNTITEM)
        G.totalitems++;

    mobj.angle = Math.imul(C.ANG45, idiv(mthing.angle, 45)) >>> 0;
    if (mthing.options & C.MTF_AMBUSH)
        mobj.flags |= C.MF_AMBUSH;
}

//
// GAME SPAWN FUNCTIONS
//

//
// P_SpawnPuff
//
// extern fixed_t attackrange; -> G.attackrange

export function P_SpawnPuff(x: number, y: number, z: number): void {
    let th: mobj_t;

    // gcc evaluates the left P_Random() first (checked in p_mobj.o)
    const r1 = P_Random();
    const r2 = P_Random();
    z = (z + ((r1 - r2) << 10)) | 0;

    th = P_SpawnMobj(x, y, z, C.MT_PUFF);
    th.momz = C.FRACUNIT;
    th.tics -= P_Random() & 3;

    if (th.tics < 1)
        th.tics = 1;

    // don't make punches spark on the wall
    if (G.attackrange === C.MELEERANGE)
        P_SetMobjState(th, C.S_PUFF3);
}

//
// P_SpawnBlood
//
export function P_SpawnBlood(x: number, y: number, z: number, damage: number): void {
    let th: mobj_t;

    // gcc evaluates the left P_Random() first (checked in p_mobj.o)
    const r1 = P_Random();
    const r2 = P_Random();
    z = (z + ((r1 - r2) << 10)) | 0;
    th = P_SpawnMobj(x, y, z, C.MT_BLOOD);
    th.momz = C.FRACUNIT * 2;
    th.tics -= P_Random() & 3;

    if (th.tics < 1)
        th.tics = 1;

    if (damage <= 12 && damage >= 9)
        P_SetMobjState(th, C.S_BLOOD2);
    else if (damage < 9)
        P_SetMobjState(th, C.S_BLOOD3);
}

//
// P_CheckMissileSpawn
// Moves the missile forward a bit
//  and possibly explodes it right there.
//
export function P_CheckMissileSpawn(th: mobj_t): void {
    th.tics -= P_Random() & 3;
    if (th.tics < 1)
        th.tics = 1;

    // move a little forward so an angle can
    // be computed if it immediately explodes
    th.x = (th.x + (th.momx >> 1)) | 0;
    th.y = (th.y + (th.momy >> 1)) | 0;
    th.z = (th.z + (th.momz >> 1)) | 0;

    if (!P_TryMove(th, th.x, th.y))
        P_ExplodeMissile(th);
}

//
// P_SpawnMissile
//
export function P_SpawnMissile(source: mobj_t, dest: mobj_t, type: number): mobj_t {
    let th: mobj_t;
    let an: number;     // angle_t
    let dist: number;

    th = P_SpawnMobj(source.x,
        source.y,
        (source.z + 4 * 8 * C.FRACUNIT) | 0, type);

    if (th.info.seesound)
        S_StartSound(th, th.info.seesound);

    th.target = source;	// where it came from
    an = R_PointToAngle2(source.x, source.y, dest.x, dest.y) >>> 0;

    // fuzzy player
    if (dest.flags & C.MF_SHADOW) {
        // gcc evaluates the left P_Random() first (checked in p_mobj.o)
        const r1 = P_Random();
        const r2 = P_Random();
        an = (an + ((r1 - r2) << 20)) >>> 0;
    }

    th.angle = an;
    an = an >>> C.ANGLETOFINESHIFT;
    th.momx = FixedMul(th.info.speed, finecosine[an]);
    th.momy = FixedMul(th.info.speed, finesine[an]);

    dist = P_AproxDistance((dest.x - source.x) | 0, (dest.y - source.y) | 0);
    dist = idiv(dist, th.info.speed);

    if (dist < 1)
        dist = 1;

    th.momz = idiv((dest.z - source.z) | 0, dist);
    P_CheckMissileSpawn(th);

    return th;
}

//
// P_SpawnPlayerMissile
// Tries to aim at a nearby monster
//
export function P_SpawnPlayerMissile(source: mobj_t, type: number): void {
    let th: mobj_t;
    let an: number;     // angle_t

    let x: number;
    let y: number;
    let z: number;
    let slope: number;

    // see which target is to be aimed at
    an = source.angle;
    slope = P_AimLineAttack(source, an, 16 * 64 * C.FRACUNIT);

    const free = (G as any).freeSlope;   // mouse aim, see P_BulletSlope
    if (free !== undefined && source === G.players[0].mo) {
        if (!G.linetarget || Math.abs(slope - free) > 7000) slope = free;
    } else if (!G.linetarget) {
        an = (an + (1 << 26)) >>> 0;
        slope = P_AimLineAttack(source, an, 16 * 64 * C.FRACUNIT);

        if (!G.linetarget) {
            an = (an - (2 << 26)) >>> 0;
            slope = P_AimLineAttack(source, an, 16 * 64 * C.FRACUNIT);
        }

        if (!G.linetarget) {
            an = source.angle;
            slope = 0;
        }
    }

    x = source.x;
    y = source.y;
    z = (source.z + 4 * 8 * C.FRACUNIT) | 0;

    th = P_SpawnMobj(x, y, z, type);

    if (th.info.seesound)
        S_StartSound(th, th.info.seesound);

    th.target = source;
    th.angle = an;
    th.momx = FixedMul(th.info.speed,
        finecosine[an >>> C.ANGLETOFINESHIFT]);
    th.momy = FixedMul(th.info.speed,
        finesine[an >>> C.ANGLETOFINESHIFT]);
    th.momz = FixedMul(th.info.speed, slope);

    P_CheckMissileSpawn(th);
}
