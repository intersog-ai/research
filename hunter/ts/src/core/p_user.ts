// Port of p_user.c (1997 source release, GPLv2). Transliterated; see notes/objects.md
import { isModern, modernSteer, M } from './modern.ts';
import { G } from './state';
import { player_t, ticcmd_t } from './defs';
import * as C from './consts';
import { finesine, finecosine, states } from './data';
import { FixedMul, idiv, udiv } from './cint';
import { P_SetMobjState } from './p_mobj';
import { P_MovePsprites } from './p_pspr';
import { R_PointToAngle2 } from './r_main';
import { P_PlayerInSpecialSector } from './p_spec';
import { P_UseLines } from './p_map';

// Index of the special effects (INVUL inverse) map.
const INVERSECOLORMAP = 32;

//
// Movement.
//

// 16 pixels of bob
const MAXBOB = 0x100000;

// boolean onground: G.onground

//
// P_Thrust
// Moves the given origin along a given angle.
//
export function P_Thrust(player: player_t, angle: number, move: number): void {
    angle = (angle >>> 0) >>> C.ANGLETOFINESHIFT;   // angle_t: unsigned shift

    player.mo!.momx = (player.mo!.momx + FixedMul(move, finecosine[angle])) | 0;
    player.mo!.momy = (player.mo!.momy + FixedMul(move, finesine[angle])) | 0;
}

//
// P_CalcHeight
// Calculate the walking / running height adjustment
//
export function P_CalcHeight(player: player_t): void {
    let angle: number;
    let bob: number;
    const mo = player.mo!;

    // Regular movement bobbing
    // (needs to be calculated for gun swing
    // even if not on ground)
    // OPTIMIZE: tablify angle
    // Note: a LUT allows for effects
    //  like a ramp with low health.
    player.bob =
        (FixedMul(mo.momx, mo.momx)
        + FixedMul(mo.momy, mo.momy)) | 0;

    player.bob >>= 2;

    if (player.bob > MAXBOB)
        player.bob = MAXBOB;

    if ((player.cheats & C.CF_NOMOMENTUM) || !G.onground) {
        player.viewz = (mo.z + C.VIEWHEIGHT) | 0;

        if (player.viewz > ((mo.ceilingz - 4 * C.FRACUNIT) | 0))
            player.viewz = (mo.ceilingz - 4 * C.FRACUNIT) | 0;

        player.viewz = (mo.z + player.viewheight) | 0;
        return;
    }

    angle = Math.imul(idiv(C.FINEANGLES, 20), G.leveltime) & C.FINEMASK;
    bob = FixedMul(idiv(player.bob, 2), finesine[angle]);
    if (isModern(mo)) bob = Math.trunc(bob * M.bob);

    // move viewheight
    if (player.playerstate === C.PST_LIVE) {
        player.viewheight = (player.viewheight + player.deltaviewheight) | 0;

        if (player.viewheight > C.VIEWHEIGHT) {
            player.viewheight = C.VIEWHEIGHT;
            player.deltaviewheight = 0;
        }

        if (player.viewheight < idiv(C.VIEWHEIGHT, 2)) {
            player.viewheight = idiv(C.VIEWHEIGHT, 2);
            if (player.deltaviewheight <= 0)
                player.deltaviewheight = 1;
        }

        if (player.deltaviewheight) {
            player.deltaviewheight = (player.deltaviewheight + idiv(C.FRACUNIT, 4)) | 0;
            if (!player.deltaviewheight)
                player.deltaviewheight = 1;
        }
    }
    player.viewz = (mo.z + player.viewheight + bob) | 0;

    if (player.viewz > ((mo.ceilingz - 4 * C.FRACUNIT) | 0))
        player.viewz = (mo.ceilingz - 4 * C.FRACUNIT) | 0;
}

//
// P_MovePlayer
//
export function P_MovePlayer(player: player_t): void {
    let cmd: ticcmd_t;
    const mo = player.mo!;

    cmd = player.cmd;

    // angle_t += int (short promoted, shifted as int): unsigned wrap
    mo.angle = (mo.angle + (cmd.angleturn << 16)) >>> 0;

    // Do not let the player control movement
    //  if not onground.
    G.onground = (mo.z <= mo.floorz) ? 1 : 0;

    if (isModern(mo)) modernSteer(mo, cmd, G.onground);
    else {
    if (cmd.forwardmove && G.onground)
        P_Thrust(player, mo.angle, cmd.forwardmove * 2048);

    if (cmd.sidemove && G.onground)
        P_Thrust(player, (mo.angle - C.ANG90) >>> 0, cmd.sidemove * 2048);
    }

    if ((cmd.forwardmove || cmd.sidemove)
        && mo.state === states[C.S_PLAY]) {
        P_SetMobjState(mo, C.S_PLAY_RUN1);
    }
}

//
// P_DeathThink
// Fall on your face when dying.
// Decrease POV height to floor height.
//
const ANG5 = udiv(C.ANG90, 18);

export function P_DeathThink(player: player_t): void {
    let angle: number;  // angle_t
    let delta: number;  // angle_t
    const mo = player.mo!;

    P_MovePsprites(player);

    // fall to the ground
    if (player.viewheight > 6 * C.FRACUNIT)
        player.viewheight -= C.FRACUNIT;

    if (player.viewheight < 6 * C.FRACUNIT)
        player.viewheight = 6 * C.FRACUNIT;

    player.deltaviewheight = 0;
    G.onground = (mo.z <= mo.floorz) ? 1 : 0;
    P_CalcHeight(player);

    if (player.attacker && player.attacker !== mo) {
        angle = R_PointToAngle2(mo.x,
            mo.y,
            player.attacker.x,
            player.attacker.y) >>> 0;

        delta = (angle - mo.angle) >>> 0;

        if (delta < ANG5 || delta > ((-ANG5) >>> 0)) {
            // Looking at killer,
            //  so fade damage flash down.
            mo.angle = angle;

            if (player.damagecount)
                player.damagecount--;
        }
        else if (delta < C.ANG180)
            mo.angle = (mo.angle + ANG5) >>> 0;
        else
            mo.angle = (mo.angle - ANG5) >>> 0;
    }
    else if (player.damagecount)
        player.damagecount--;

    if (player.cmd.buttons & C.BT_USE)
        player.playerstate = C.PST_REBORN;
}

//
// P_PlayerThink
//
export function P_PlayerThink(player: player_t): void {
    let cmd: ticcmd_t;
    let newweapon: number;
    const mo = player.mo!;

    // fixme: do this in the cheat code
    if (player.cheats & C.CF_NOCLIP)
        mo.flags |= C.MF_NOCLIP;
    else
        mo.flags &= ~C.MF_NOCLIP;

    // chain saw run forward
    cmd = player.cmd;
    if (mo.flags & C.MF_JUSTATTACKED) {
        cmd.angleturn = 0;
        cmd.forwardmove = idiv(0xc800, 512);
        cmd.sidemove = 0;
        mo.flags &= ~C.MF_JUSTATTACKED;
    }

    if (player.playerstate === C.PST_DEAD) {
        P_DeathThink(player);
        return;
    }

    // Move around.
    // Reactiontime is used to prevent movement
    //  for a bit after a teleport.
    if (mo.reactiontime)
        mo.reactiontime--;
    else
        P_MovePlayer(player);

    P_CalcHeight(player);

    if (mo.subsector.sector.special)
        P_PlayerInSpecialSector(player);

    // Check for weapon change.

    // A special event has no other buttons.
    if (cmd.buttons & C.BT_SPECIAL)
        cmd.buttons = 0;

    if (cmd.buttons & C.BT_CHANGE) {
        // The actual changing of the weapon is done
        //  when the weapon psprite can do it
        //  (read: not in the middle of an attack).
        newweapon = (cmd.buttons & C.BT_WEAPONMASK) >> C.BT_WEAPONSHIFT;

        if (newweapon === C.wp_fist
            && player.weaponowned[C.wp_chainsaw]
            && !(player.readyweapon === C.wp_chainsaw
                && player.powers[C.pw_strength])) {
            newweapon = C.wp_chainsaw;
        }

        if ((G.gamemode === C.commercial)
            && newweapon === C.wp_shotgun
            && player.weaponowned[C.wp_supershotgun]
            && player.readyweapon !== C.wp_supershotgun) {
            newweapon = C.wp_supershotgun;
        }

        if (player.weaponowned[newweapon]
            && newweapon !== player.readyweapon) {
            // Do not go to plasma or BFG in shareware,
            //  even if cheated.
            if ((newweapon !== C.wp_plasma
                && newweapon !== C.wp_bfg)
                || (G.gamemode !== C.shareware)) {
                player.pendingweapon = newweapon;
            }
        }
    }

    // check for use
    if (cmd.buttons & C.BT_USE) {
        if (!player.usedown) {
            P_UseLines(player);
            player.usedown = 1;
        }
    }
    else
        player.usedown = 0;

    // cycle psprites
    P_MovePsprites(player);

    // Counters, time dependend power ups.

    // Strength counts up to diminish fade.
    if (player.powers[C.pw_strength])
        player.powers[C.pw_strength]++;

    if (player.powers[C.pw_invulnerability])
        player.powers[C.pw_invulnerability]--;

    if (player.powers[C.pw_invisibility])
        if (!--player.powers[C.pw_invisibility])
            mo.flags &= ~C.MF_SHADOW;

    if (player.powers[C.pw_infrared])
        player.powers[C.pw_infrared]--;

    if (player.powers[C.pw_ironfeet])
        player.powers[C.pw_ironfeet]--;

    if (player.damagecount)
        player.damagecount--;

    if (player.bonuscount)
        player.bonuscount--;

    // Handling colormaps.
    if (player.powers[C.pw_invulnerability]) {
        if (player.powers[C.pw_invulnerability] > 4 * 32
            || (player.powers[C.pw_invulnerability] & 8))
            player.fixedcolormap = INVERSECOLORMAP;
        else
            player.fixedcolormap = 0;
    }
    else if (player.powers[C.pw_infrared]) {
        if (player.powers[C.pw_infrared] > 4 * 32
            || (player.powers[C.pw_infrared] & 8)) {
            // almost full bright
            player.fixedcolormap = 1;
        }
        else
            player.fixedcolormap = 0;
    }
    else
        player.fixedcolormap = 0;
}
