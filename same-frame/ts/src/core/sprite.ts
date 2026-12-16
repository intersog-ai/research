// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of w_sprite.c (Micropolis, GPLv3). Transliterated; see notes/sprite.md
import * as C from './consts';
import { G, Sprite } from './state';
import { s16, idiv } from './cint';
import { Rand, Rand16 } from './sim';
import { SendMesAt, ClearMes } from './msg';
import { tally, bulldozer_tool } from './tool';
import { MakeSound } from './stubs';

const TRA_GROOVE_X = -39;
const TRA_GROOVE_Y = 6;
const BUS_GROOVE_X = -39;
const BUS_GROOVE_Y = 6;

// TestBounds macro (macros.h)
function TestBounds(x: number, y: number): boolean {
  return ((x >= 0) && (x < C.WORLD_X) && (y >= 0) && (y < C.WORLD_Y));
}

// ---- Tcl command layer (UI). Kept as no-ops apart from state side effects. ----

export function SPRITECMD_GET_STR(_sprite: Sprite): number { return 0; }

export function DoSpriteCmd(..._args: unknown[]): number { return 0; }

/** Tcl `sprite name type`: creates a named sprite (frame 0). Not called by the sim core. */
export function SpriteCmd(name: string, type: number): Sprite | null {
  if ((type < 1) || (type >= C.OBJN)) return null;
  const sprite = NewSprite(name, type, 0, 0);
  sprite.frame = 0;
  return sprite;
}

export function SpriteCmdInit(sprite: Sprite, x: number, y: number): number {
  if ((x < 0) || (x >= (C.WORLD_X << 4)) ||
      (y < 0) || (y >= (C.WORLD_Y << 4))) {
    return 1; // TCL_ERROR
  }
  InitSprite(sprite, x, y);
  return 0;
}

export function sprite_command_init(): void {
  let i: number;
  // Tcl command registration omitted (UI)
  for (i = 0; i < C.OBJN; i++) {
    G.GlobalSprites[i] = null;
  }
}

// ---- Sprite allocation ----

function allocSprite(): Sprite {
  return {
    next: null, name: '', type: 0, frame: 0, x: 0, y: 0, width: 0, height: 0,
    x_offset: 0, y_offset: 0, x_hot: 0, y_hot: 0, orig_x: 0, orig_y: 0,
    dest_x: 0, dest_y: 0, count: 0, sound_count: 0, dir: 0, new_dir: 0,
    step: 0, flag: 0, control: 0, turn: 0, accel: 0, speed: 0,
  };
}

export function NewSprite(name: string, type: number, x: number, y: number): Sprite {
  let sprite: Sprite;

  if (G.FreeSprites) {
    sprite = G.FreeSprites;
    G.FreeSprites = sprite.next;
  } else {
    sprite = allocSprite();
  }

  sprite.name = name;
  sprite.type = type;

  InitSprite(sprite, x, y);

  G.sprites = (G.sprites + 1) | 0; sprite.next = G.spriteList; G.spriteList = sprite;

  return sprite;
}

export function InitSprite(sprite: Sprite, x: number, y: number): void {
  sprite.x = x | 0; sprite.y = y | 0;
  sprite.frame = 0;
  sprite.orig_x = sprite.orig_y = 0;
  sprite.dest_x = sprite.dest_y = 0;
  sprite.count = sprite.sound_count = 0;
  sprite.dir = sprite.new_dir = 0;
  sprite.step = sprite.flag = 0;
  sprite.control = -1;
  sprite.turn = 0;
  sprite.accel = 0;
  sprite.speed = 100;

  if (G.GlobalSprites[sprite.type] == null) {
    G.GlobalSprites[sprite.type] = sprite;
  }

  switch (sprite.type) {

  case C.TRA:
    sprite.width = sprite.height = 32;
    sprite.x_offset = 32; sprite.y_offset = -16;
    sprite.x_hot = 40; sprite.y_hot = -8;
    sprite.frame = 1;
    sprite.dir = 4;
    break;

  case C.SHI:
    sprite.width = sprite.height = 48;
    sprite.x_offset = 32; sprite.y_offset = -16;
    sprite.x_hot = 48; sprite.y_hot = 0;
    if (x < (4 << 4)) sprite.frame = 3;
    else if (x >= ((C.WORLD_X - 4) << 4)) sprite.frame = 7;
    else if (y < (4 << 4)) sprite.frame = 5;
    else if (y >= ((C.WORLD_Y - 4) << 4)) sprite.frame = 1;
    else sprite.frame = 3;
    sprite.new_dir = sprite.frame;
    sprite.dir = 10;
    sprite.count = 1;
    break;

  case C.GOD:
    sprite.width = sprite.height = 48;
    sprite.x_offset = 24; sprite.y_offset = 0;
    sprite.x_hot = 40; sprite.y_hot = 16;
    if (x > idiv(C.WORLD_X << 4, 2)) {
      if (y > idiv(C.WORLD_Y << 4, 2)) sprite.frame = 10;
      else sprite.frame = 7;
    } else if (y > idiv(C.WORLD_Y << 4, 2)) sprite.frame = 1;
    else sprite.frame = 4;
    sprite.count = 1000;
    sprite.dest_x = G.PolMaxX << 4;
    sprite.dest_y = G.PolMaxY << 4;
    sprite.orig_x = sprite.x;
    sprite.orig_y = sprite.y;
    break;

  case C.COP:
    sprite.width = sprite.height = 32;
    sprite.x_offset = 32; sprite.y_offset = -16;
    sprite.x_hot = 40; sprite.y_hot = -8;
    sprite.frame = 5;
    sprite.count = 1500;
    sprite.dest_x = Rand((C.WORLD_X << 4) - 1);
    sprite.dest_y = Rand((C.WORLD_Y << 4) - 1);
    sprite.orig_x = (x - 30) | 0;
    sprite.orig_y = y | 0;
    break;

  case C.AIR:
    sprite.width = sprite.height = 48;
    sprite.x_offset = 24; sprite.y_offset = 0;
    sprite.x_hot = 48; sprite.y_hot = 16;
    if (x > ((C.WORLD_X - 20) << 4)) {
      sprite.x = (sprite.x - (100 + 48)) | 0;
      sprite.dest_x = (sprite.x - 200) | 0;
      sprite.frame = 7;
    } else {
      sprite.dest_x = (sprite.x + 200) | 0;
      sprite.frame = 11;
    }
    sprite.dest_y = sprite.y;
    break;

  case C.TOR:
    sprite.width = sprite.height = 48;
    sprite.x_offset = 24; sprite.y_offset = 0;
    sprite.x_hot = 40; sprite.y_hot = 36;
    sprite.frame = 1;
    sprite.count = 200;
    break;

  case C.EXP:
    sprite.width = sprite.height = 48;
    sprite.x_offset = 24; sprite.y_offset = 0;
    sprite.x_hot = 40; sprite.y_hot = 16;
    sprite.frame = 1;
    break;

  case C.BUS:
    sprite.width = sprite.height = 32;
    sprite.x_offset = 30; sprite.y_offset = -18;
    sprite.x_hot = 40; sprite.y_hot = -8;
    sprite.frame = 1;
    sprite.dir = 1;
    break;

  }
}

export function DestroyAllSprites(): void {
  let sprite: Sprite | null;

  for (sprite = G.spriteList; sprite != null; sprite = sprite.next) {
    sprite.frame = 0;
  }
}

export function DestroySprite(sprite: Sprite): void {
  // view->follow reset omitted: no editor views headless (UI only)

  if (G.GlobalSprites[sprite.type] === sprite) {
    G.GlobalSprites[sprite.type] = null;
  }

  // C: ckfree(name); name = NULL
  sprite.name = '';

  // unlink: for (sp = &sim->sprite; *sp != NULL; sp = &((*sp)->next))
  if (G.spriteList === sprite) {
    G.spriteList = sprite.next;
  } else {
    for (let p = G.spriteList; p != null && p.next != null; p = p.next) {
      if (p.next === sprite) {
        p.next = sprite.next;
        break;
      }
    }
  }

  sprite.next = G.FreeSprites;
  G.FreeSprites = sprite;
}

export function GetSprite(type: number): Sprite | null {
  let sprite: Sprite | null;

  if (((sprite = G.GlobalSprites[type]) == null) ||
      (sprite.frame == 0))
    return null;
  else
    return sprite;
}

export function MakeSprite(type: number, x: number, y: number): Sprite {
  let sprite: Sprite | null;

  if ((sprite = G.GlobalSprites[type]) == null) {
    sprite = NewSprite('', type, x, y);
  } else {
    InitSprite(sprite, x, y);
  }
  return sprite;
}

export function MakeNewSprite(type: number, x: number, y: number): Sprite {
  const sprite = NewSprite('', type, x, y);
  return sprite;
}

export function DrawObjects(_view: unknown): void {
  // drawing only (UI)
}

export function DrawSprite(_view: unknown, _sprite: Sprite): void {
  // drawing only (UI)
}

export function GetChar(x: number, y: number): number {
  x >>= 4;
  y >>= 4;
  if (!TestBounds(x, y))
    return (-1);
  else
    return (G.Map[x * C.WORLD_Y + y] & C.LOMASK);
}

export function TurnTo(p: number, d: number): number {
  if (p == d) return (p);
  if (p < d) {
    if ((d - p) < 4) p++;
    else p--;
  } else {
    if ((p - d) < 4) p--;
    else p++;
  }
  if (p > 8) p = 1;
  if (p < 1) p = 8;
  return s16(p);
}

export function TryOther(Tpoo: number, Told: number, Tnew: number): number {
  let z: number;

  z = s16(Told + 4);
  if (z > 8) z -= 8;
  if (Tnew != z) return (0);
  if ((Tpoo == C.POWERBASE) || (Tpoo == C.POWERBASE + 1) ||
      (Tpoo == C.RAILBASE) || (Tpoo == C.RAILBASE + 1))
    return (1);
  return (0);
}

export function SpriteNotInBounds(sprite: Sprite): number {
  const x = (sprite.x + sprite.x_hot) | 0;
  const y = (sprite.y + sprite.y_hot) | 0;

  if ((x < 0) || (y < 0) ||
      (x >= (C.WORLD_X << 4)) ||
      (y >= (C.WORLD_Y << 4))) {
    return (1);
  }
  return (0);
}

const Gdtab: readonly number[] = [0, 3, 2, 1, 3, 4, 5, 7, 6, 5, 7, 8, 1];

export function GetDir(orgX: number, orgY: number, desX: number, desY: number): number {
  let dispX: number, dispY: number, z: number;

  dispX = (desX - orgX) | 0;
  dispY = (desY - orgY) | 0;
  if (dispX < 0) {
    if (dispY < 0) z = 11;
    else z = 8;
  } else {
    if (dispY < 0) z = 2;
    else z = 5;
  }
  if (dispX < 0) dispX = -dispX;
  if (dispY < 0) dispY = -dispY;

  G.absDist = (dispX + dispY) | 0;

  if ((dispX << 1) < dispY) z++;
  else if ((dispY << 1) < dispY) z--; // C bug kept: compares dispY with itself

  if ((z < 0) || (z > 12)) z = 0;

  return (Gdtab[z]);
}

export function GetDis(x1: number, y1: number, x2: number, y2: number): number {
  let dispX: number, dispY: number;

  if (x1 > x2) dispX = s16(x1 - x2);
  else dispX = s16(x2 - x1);
  if (y1 > y2) dispY = s16(y1 - y2);
  else dispY = s16(y2 - y1);

  return (dispX + dispY);
}

export function CheckSpriteCollision(s1: Sprite, s2: Sprite): number {
  if ((s1.frame != 0) && (s2.frame != 0) &&
      GetDis(s1.x + s1.x_hot, s1.y + s1.y_hot,
             s2.x + s2.x_hot, s2.y + s2.y_hot) < 30)
    return (1);
  return (0);
}

export function MoveObjects(): void {
  let sprite: Sprite | null;

  if (!G.SimSpeed) return;
  G.Cycle = s16(G.Cycle + 1);

  for (sprite = G.spriteList; sprite != null;) {
    if (sprite.frame) {
      switch (sprite.type) {
      case C.TRA:
        DoTrainSprite(sprite);
        break;
      case C.COP:
        DoCopterSprite(sprite);
        break;
      case C.AIR:
        DoAirplaneSprite(sprite);
        break;
      case C.SHI:
        DoShipSprite(sprite);
        break;
      case C.GOD:
        DoMonsterSprite(sprite);
        break;
      case C.TOR:
        DoTornadoSprite(sprite);
        break;
      case C.EXP:
        DoExplosionSprite(sprite);
        break;
      case C.BUS:
        DoBusSprite(sprite);
        break;
      }
      sprite = sprite.next;
    } else {
      if (sprite.name.length == 0) {
        const s = sprite;
        sprite = sprite.next;
        DestroySprite(s);
      } else {
        sprite = sprite.next;
      }
    }
  }
}

const Train_Cx: readonly number[] = [0, 16, 0, -16];
const Train_Cy: readonly number[] = [-16, 0, 16, 0];
const Train_Dx: readonly number[] = [0, 4, 0, -4, 0];
const Train_Dy: readonly number[] = [-4, 0, 4, 0, 0];
const TrainPic2: readonly number[] = [1, 2, 1, 2, 5];

export function DoTrainSprite(sprite: Sprite): void {
  let z: number, dir: number, dir2: number;
  let c: number;

  if ((sprite.frame == 3) || (sprite.frame == 4))
    sprite.frame = TrainPic2[sprite.dir];
  sprite.x = (sprite.x + Train_Dx[sprite.dir]) | 0;
  sprite.y = (sprite.y + Train_Dy[sprite.dir]) | 0;
  if (!(G.Cycle & 3)) {
    dir = s16(Rand16() & 3);
    for (z = dir; z < (dir + 4); z++) {
      dir2 = s16(z & 3);
      if (sprite.dir != 4) {
        if (dir2 == ((sprite.dir + 2) & 3)) continue;
      }
      c = GetChar(sprite.x + Train_Cx[dir2] + 48,
                  sprite.y + Train_Cy[dir2]);
      if (((c >= C.RAILBASE) && (c <= C.LASTRAIL)) || /* track? */
          (c == C.RAILVPOWERH) ||
          (c == C.RAILHPOWERV)) {
        if ((sprite.dir != dir2) &&
            (sprite.dir != 4)) {
          if ((sprite.dir + dir2) == 3)
            sprite.frame = 3;
          else
            sprite.frame = 4;
        } else
          sprite.frame = TrainPic2[dir2];

        if ((c == C.RAILBASE) || (c == (C.RAILBASE + 1)))
          sprite.frame = 5;
        sprite.dir = dir2;
        return;
      }
    }
    if (sprite.dir == 4) {
      sprite.frame = 0;
      return;
    }
    sprite.dir = 4;
  }
}

const Cop_CDx: readonly number[] = [0, 0, 3, 5, 3, 0, -3, -5, -3];
const Cop_CDy: readonly number[] = [0, -5, -3, 0, 3, 5, 3, 0, -3];

export function DoCopterSprite(sprite: Sprite): void {
  let z: number, d: number, x: number, y: number;

  if (sprite.sound_count > 0) sprite.sound_count--;

  if (sprite.control < 0) {

    if (sprite.count > 0) sprite.count--;

    if (!sprite.count) {
      /* Attract copter to monster and tornado so it blows up more often */
      let s = GetSprite(C.GOD);
      if (s != null) {
        sprite.dest_x = s.x;
        sprite.dest_y = s.y;
      } else {
        s = GetSprite(C.TOR);
        if (s != null) {
          sprite.dest_x = s.x;
          sprite.dest_y = s.y;
        } else {
          sprite.dest_x = sprite.orig_x;
          sprite.dest_y = sprite.orig_y;
        }
      }
    }
    if (!sprite.count) { /* land */
      GetDir(sprite.x, sprite.y, sprite.orig_x, sprite.orig_y);
      if (G.absDist < 30) {
        sprite.frame = 0;
        return;
      }
    }
  } else {
    GetDir(sprite.x, sprite.y, sprite.dest_x, sprite.dest_y);
    if (G.absDist < 16) {
      sprite.dest_x = sprite.orig_x;
      sprite.dest_y = sprite.orig_y;
      sprite.control = -1;
    }
  }

  if (!sprite.sound_count) { /* send report  */
    x = s16((sprite.x + 48) >> 5);
    y = s16(sprite.y >> 5);
    if ((x >= 0) &&
        (x < (C.WORLD_X >> 1)) &&
        (y >= 0) &&
        (y < (C.WORLD_Y >> 1))) {
      /* Don changed from 160 to 170 to shut the #$%#$% thing up! */
      if ((G.TrfDensity[x * C.HWLDY + y] > 170) && ((Rand16() & 7) == 0)) {
        SendMesAt(-41, (x << 1) + 1, (y << 1) + 1);
        MakeSound("city", "HeavyTraffic"); /* chopper */
        sprite.sound_count = 200;
      }
    }
  }
  z = s16(sprite.frame);
  if (!(G.Cycle & 3)) {
    d = GetDir(sprite.x, sprite.y, sprite.dest_x, sprite.dest_y);
    z = TurnTo(z, d);
    sprite.frame = z;
  }

  sprite.x = (sprite.x + Cop_CDx[z]) | 0;
  sprite.y = (sprite.y + Cop_CDy[z]) | 0;
}

const Air_CDx: readonly number[] = [0, 0, 6, 8, 6, 0, -6, -8, -6, 8, 8, 8];
const Air_CDy: readonly number[] = [0, -8, -6, 0, 6, 8, 6, 0, -6, 0, 0, 0];

export function DoAirplaneSprite(sprite: Sprite): void {
  let z: number, d: number;

  z = s16(sprite.frame);

  if (!(G.Cycle % 5)) {
    if (z > 8) { /* TakeOff  */
      z--;
      if (z < 9) z = 3;
      sprite.frame = z;
    } else { /* goto destination */
      d = GetDir(sprite.x, sprite.y, sprite.dest_x, sprite.dest_y);
      z = TurnTo(z, d);
      sprite.frame = z;
    }
  }

  if (G.absDist < 50) { /* at destination  */
    sprite.dest_x = Rand((C.WORLD_X * 16) + 100) - 50;
    sprite.dest_y = Rand((C.WORLD_Y * 16) + 100) - 50;
  }

  /* deh added test for !Disasters */
  if (!G.NoDisasters) {
    let s: Sprite | null;
    let explode = 0;

    for (s = G.spriteList; s != null; s = s.next) {
      if ((s.frame != 0) &&
          ((s.type == C.COP) ||
           ((sprite !== s) &&
            (s.type == C.AIR))) &&
          CheckSpriteCollision(sprite, s)) {
        ExplodeSprite(s);
        explode = 1;
      }
    }
    if (explode)
      ExplodeSprite(sprite);
  }

  sprite.x = (sprite.x + Air_CDx[z]) | 0;
  sprite.y = (sprite.y + Air_CDy[z]) | 0;
  if (SpriteNotInBounds(sprite)) sprite.frame = 0;
}

const Ship_BDx: readonly number[] = [0, 0, 1, 1, 1, 0, -1, -1, -1];
const Ship_BDy: readonly number[] = [0, -1, -1, 0, 1, 1, 1, 0, -1];
const Ship_BPx: readonly number[] = [0, 0, 2, 2, 2, 0, -2, -2, -2];
const Ship_BPy: readonly number[] = [0, -2, -2, 0, 2, 2, 2, 0, -2];
const BtClrTab: readonly number[] = [C.RIVER, C.CHANNEL, C.POWERBASE, C.POWERBASE + 1,
                                     C.RAILBASE, C.RAILBASE + 1, C.BRWH, C.BRWV];

export function DoShipSprite(sprite: Sprite): void {
  let x: number, y: number, z: number, t = C.RIVER;
  let tem: number, pem: number;

  if (sprite.sound_count > 0) sprite.sound_count--;
  if (!sprite.sound_count) {
    if ((Rand16() & 3) == 1) {
      if ((G.ScenarioID == 2) && /* San Francisco */
          (Rand(10) < 5)) {
        MakeSound("city", "HonkHonk-Low -speed 80");
      } else {
        MakeSound("city", "HonkHonk-Low");
      }
    }
    sprite.sound_count = 200;
  }

  if (sprite.count > 0) sprite.count--;
  if (!sprite.count) {
    sprite.count = 9;
    if (sprite.frame != sprite.new_dir) {
      sprite.frame = TurnTo(sprite.frame, sprite.new_dir);
      return;
    }
    tem = s16(Rand16() & 7);
    for (pem = tem; pem < (tem + 8); pem++) {
      z = s16((pem & 7) + 1);

      if (z == sprite.dir) continue;
      x = s16(((sprite.x + (48 - 1)) >> 4) + Ship_BDx[z]);
      y = s16((sprite.y >> 4) + Ship_BDy[z]);
      if (TestBounds(x, y)) {
        t = s16(G.Map[x * C.WORLD_Y + y] & C.LOMASK);
        if ((t == C.CHANNEL) || (t == C.BRWH) || (t == C.BRWV) ||
            TryOther(t, sprite.dir, z)) {
          sprite.new_dir = z;
          sprite.frame = TurnTo(sprite.frame, sprite.new_dir);
          sprite.dir = z + 4;
          if (sprite.dir > 8) sprite.dir -= 8;
          break;
        }
      }
    }
    if (pem == (tem + 8)) {
      sprite.dir = 10;
      sprite.new_dir = (Rand16() & 7) + 1;
    }
  } else {
    z = s16(sprite.frame);
    if (z == sprite.new_dir) {
      sprite.x = (sprite.x + Ship_BPx[z]) | 0;
      sprite.y = (sprite.y + Ship_BPy[z]) | 0;
    }
  }
  if (SpriteNotInBounds(sprite)) {
    sprite.frame = 0;
    return;
  }
  if (!G.NoDisasters) {
    for (z = 0; z < 8; z++) {
      if (t == BtClrTab[z]) break;
      if (z == 7) {
        ExplodeSprite(sprite);
        Destroy(sprite.x + 48, sprite.y);
      }
    }
  }
}

export function MakeAirCrash(): void {
  // NO_AIRCRASH is defined in the oracle build (-DNO_AIRCRASH): body compiled out.
}

const Gx: readonly number[] = [2, 2, -2, -2, 0];
const Gy: readonly number[] = [-2, 2, 2, -2, 0];
const ND1: readonly number[] = [0, 1, 2, 3];
const ND2: readonly number[] = [1, 2, 3, 0];
const nn1: readonly number[] = [2, 5, 8, 11];
const nn2: readonly number[] = [11, 2, 5, 8];

export function DoMonsterSprite(sprite: Sprite): void {
  let d: number, z: number, c: number;

  if (sprite.sound_count > 0) sprite.sound_count--;

  if (sprite.control < 0) {
    /* business as usual */

    if (sprite.control == -2) {
      d = s16(idiv(sprite.frame - 1, 3));
      z = s16((sprite.frame - 1) % 3);
      if (z == 2) sprite.step = 0;
      if (z == 0) sprite.step = 1;
      if (sprite.step) z++;
      else z--;
      c = GetDir(sprite.x, sprite.y, sprite.dest_x, sprite.dest_y);
      if (G.absDist < 18) {
        sprite.control = -1;
        sprite.count = 1000;
        sprite.flag = 1;
        sprite.dest_x = sprite.orig_x;
        sprite.dest_y = sprite.orig_y;
      } else {
        c = s16(idiv(c - 1, 2));
        if (((c != d) && (!Rand(5))) ||
            (!Rand(20))) {
          const diff = (c - d) & 3;
          if ((diff == 1) || (diff == 3)) {
            d = c;
          } else {
            if (Rand16() & 1) d++; else d--;
            d &= 3;
          }
        } else {
          if (!Rand(20)) {
            if (Rand16() & 1) d++; else d--;
            d &= 3;
          }
        }
      }
    } else {

      d = s16(idiv(sprite.frame - 1, 3));

      if (d < 4) { /* turn n s e w */
        z = s16((sprite.frame - 1) % 3);
        if (z == 2) sprite.step = 0;
        if (z == 0) sprite.step = 1;
        if (sprite.step) z++;
        else z--;
        GetDir(sprite.x, sprite.y, sprite.dest_x, sprite.dest_y);
        if (G.absDist < 60) {
          if (sprite.flag == 0) {
            sprite.flag = 1;
            sprite.dest_x = sprite.orig_x;
            sprite.dest_y = sprite.orig_y;
          } else {
            sprite.frame = 0;
            return;
          }
        }
        c = GetDir(sprite.x, sprite.y, sprite.dest_x, sprite.dest_y);
        c = s16(idiv(c - 1, 2));
        if ((c != d) && (!Rand(10))) {
          if (Rand16() & 1) z = ND1[d];
          else z = ND2[d];
          d = 4;
          if (!sprite.sound_count) {
            MakeSound("city", "Monster -speed [MonsterSpeed]"); /* monster */
            sprite.sound_count = 50 + Rand(100);
          }
        }
      } else {
        d = 4;
        c = s16(sprite.frame);
        z = (c - 13) & 3;
        if (!(Rand16() & 3)) {
          if (Rand16() & 1) z = nn1[z];
          else z = nn2[z];
          d = s16(idiv(z - 1, 3));
          z = s16((z - 1) % 3);
        }
      }
    }
  } else {
    /* somebody's taken control of the monster */

    d = s16(sprite.control);
    z = s16((sprite.frame - 1) % 3);

    if (z == 2) sprite.step = 0;
    if (z == 0) sprite.step = 1;
    if (sprite.step) z++;
    else z--;
  }

  z = s16(((d * 3) + z) + 1);
  if (z > 16) z = 16;
  sprite.frame = z;

  sprite.x = (sprite.x + Gx[d]) | 0;
  sprite.y = (sprite.y + Gy[d]) | 0;

  if (sprite.count > 0) sprite.count--;
  c = GetChar(sprite.x + sprite.x_hot, sprite.y + sprite.y_hot);
  if ((c == -1) ||
      ((c == C.RIVER) &&
       (sprite.count != 0) &&
       (sprite.control == -1))) {
    sprite.frame = 0; /* kill zilla */
  }

  {
    let s: Sprite | null;
    for (s = G.spriteList; s != null; s = s.next) {
      if ((s.frame != 0) &&
          ((s.type == C.AIR) ||
           (s.type == C.COP) ||
           (s.type == C.SHI) ||
           (s.type == C.TRA)) &&
          CheckSpriteCollision(sprite, s)) {
        ExplodeSprite(s);
      }
    }
  }

  Destroy(sprite.x + 48, sprite.y + 16);
}

// static short CDx[9] = { 2, 3, 2, 0, -2, -3 }; remaining elements are zero
const Tor_CDx: readonly number[] = [2, 3, 2, 0, -2, -3, 0, 0, 0];
const Tor_CDy: readonly number[] = [-2, 0, 2, 3, 2, 0, 0, 0, 0];

export function DoTornadoSprite(sprite: Sprite): void {
  let z: number;

  z = s16(sprite.frame);

  if (z == 2) { /* cycle animation... post Rel */
    if (sprite.flag)
      z = 3;
    else
      z = 1;
  } else {
    if (z == 1)
      sprite.flag = 1;
    else
      sprite.flag = 0;
    z = 2;
  }

  if (sprite.count > 0) sprite.count--;

  sprite.frame = z;

  {
    let s: Sprite | null;
    for (s = G.spriteList; s != null; s = s.next) {
      if ((s.frame != 0) &&
          ((s.type == C.AIR) ||
           (s.type == C.COP) ||
           (s.type == C.SHI) ||
           (s.type == C.TRA)) &&
          CheckSpriteCollision(sprite, s)) {
        ExplodeSprite(s);
      }
    }
  }

  z = Rand(5);
  sprite.x = (sprite.x + Tor_CDx[z]) | 0;
  sprite.y = (sprite.y + Tor_CDy[z]) | 0;
  if (SpriteNotInBounds(sprite)) sprite.frame = 0;

  if ((sprite.count != 0) &&
      (!Rand(500)))
    sprite.frame = 0;

  Destroy(sprite.x + 48, sprite.y + 40);
}

export function DoExplosionSprite(sprite: Sprite): void {
  let x: number, y: number;

  if (!(G.Cycle & 1)) {
    if (sprite.frame == 1) {
      MakeSound("city", "Explosion-High"); /* explosion */
      x = s16((sprite.x >> 4) + 3);
      y = s16(sprite.y >> 4);
      SendMesAt(32, x, y);
    }
    sprite.frame++;
  }

  if (sprite.frame > 6) {
    sprite.frame = 0;

    StartFire(sprite.x + 48 - 8, sprite.y + 16);
    StartFire(sprite.x + 48 - 24, sprite.y);
    StartFire(sprite.x + 48 + 8, sprite.y);
    StartFire(sprite.x + 48 - 24, sprite.y + 32);
    StartFire(sprite.x + 48 + 8, sprite.y + 32);
    return;
  }
}

const Bus_Dx: readonly number[] = [0, 1, 0, -1, 0];
const Bus_Dy: readonly number[] = [-1, 0, 1, 0, 0];
const Dir2Frame: readonly number[] = [1, 2, 1, 2];
const AHEAD = 8;

export function DoBusSprite(sprite: Sprite): void {
  let dx: number, dy: number, tx: number, ty: number, otx: number, oty: number;
  let turned = 0;
  // C: `int speed` is uninitialised; it is only read uninitialised when sprite->speed == 0,
  // which the sim core never sets (InitSprite sets 100). 0 chosen for that unreachable case.
  let speed = 0, z: number;

  if (sprite.turn) {
    if (sprite.turn < 0) { /* ccw */
      if (sprite.dir & 1) { /* up or down */
        sprite.frame = 4;
      } else { /* left or right */
        sprite.frame = 3;
      }
      sprite.turn++;
      sprite.dir = (sprite.dir - 1) & 3;
    } else { /* cw */
      if (sprite.dir & 1) { /* up or down */
        sprite.frame = 3;
      } else { /* left or right */
        sprite.frame = 4;
      }
      sprite.turn--;
      sprite.dir = (sprite.dir + 1) & 3;
    }
    turned = 1;
  } else {
    /* finish turn */
    if ((sprite.frame == 3) || (sprite.frame == 4)) {
      turned = 1;
      sprite.frame = Dir2Frame[sprite.dir];
    }
  }

  if (sprite.speed == 0) {
    /* brake */
    dx = 0; dy = 0;
  } else { /* cruise at traffic speed */

    tx = (sprite.x + sprite.x_hot) >> 5;
    ty = (sprite.y + sprite.y_hot) >> 5;
    if ((tx >= 0) &&
        (tx < (C.WORLD_X >> 1)) &&
        (ty >= 0) &&
        (ty < (C.WORLD_Y >> 1))) {
      z = G.TrfDensity[tx * C.HWLDY + ty] >> 6;
      if (z > 1) z--;
    } else z = 0;

    switch (z) {
    case 0:
      speed = 8;
      break;
    case 1:
      speed = 4;
      break;
    case 2:
      speed = 1;
      break;
    }

    /* govern speed */
    if (speed > sprite.speed)
      speed = sprite.speed;

    if (turned) {
      if (speed > 1) speed = 1;
      dx = Bus_Dx[sprite.dir] * speed;
      dy = Bus_Dy[sprite.dir] * speed;
    } else {
      dx = Bus_Dx[sprite.dir] * speed;
      dy = Bus_Dy[sprite.dir] * speed;

      tx = (sprite.x + sprite.x_hot) >> 4;
      ty = (sprite.y + sprite.y_hot) >> 4;

      /* drift into the right lane */
      switch (sprite.dir) {
      case 0: /* up */
        z = ((tx << 4) + 4) - (sprite.x + sprite.x_hot);
        if (z < 0) dx = -1;
        else if (z > 0) dx = 1;
        break;
      case 1: /* right */
        z = ((ty << 4) + 4) - (sprite.y + sprite.y_hot);
        if (z < 0) dy = -1;
        else if (z > 0) dy = 1;
        break;
      case 2: /* down */
        z = ((tx << 4)) - (sprite.x + sprite.x_hot);
        if (z < 0) dx = -1;
        else if (z > 0) dx = 1;
        break;
      case 3: /* left */
        z = ((ty << 4)) - (sprite.y + sprite.y_hot);
        if (z < 0) dy = -1;
        else if (z > 0) dy = 1;
        break;
      }
    }
  }

  otx = (sprite.x + sprite.x_hot + (Bus_Dx[sprite.dir] * AHEAD)) >> 4;
  oty = (sprite.y + sprite.y_hot + (Bus_Dy[sprite.dir] * AHEAD)) >> 4;
  if (otx < 0) otx = 0; else if (otx >= C.WORLD_X) otx = C.WORLD_X - 1;
  if (oty < 0) oty = 0; else if (oty >= C.WORLD_Y) oty = C.WORLD_Y - 1;

  tx = (sprite.x + sprite.x_hot + dx + (Bus_Dx[sprite.dir] * AHEAD)) >> 4;
  ty = (sprite.y + sprite.y_hot + dy + (Bus_Dy[sprite.dir] * AHEAD)) >> 4;
  if (tx < 0) tx = 0; else if (tx >= C.WORLD_X) tx = C.WORLD_X - 1;
  if (ty < 0) ty = 0; else if (ty >= C.WORLD_Y) ty = C.WORLD_Y - 1;

  if ((tx != otx) || (ty != oty)) {
    z = CanDriveOn(tx, ty);
    if (z == 0) {
      /* can't drive forward into a new tile */
      if (speed == 8) {
        bulldozer_tool(null, tx, ty);
      } else {
      }
    } else {
      /* drive forward into a new tile */
      if (z > 0) {
        /* smooth */
      } else {
        /* bumpy */
        dx = idiv(dx, 2);
        dy = idiv(dy, 2);
      }
    }
  }

  tx = (sprite.x + sprite.x_hot + dx) >> 4;
  ty = (sprite.y + sprite.y_hot + dy) >> 4;
  z = CanDriveOn(tx, ty);
  if (z > 0) {
    /* cool, cruise along */
  } else {
    if (z < 0) {
      /* bumpy */
    } else {
      /* something in the way */
    }
  }

  sprite.x = (sprite.x + dx) | 0;
  sprite.y = (sprite.y + dy) | 0;

  if (!G.NoDisasters) {
    let s: Sprite | null;
    let explode = 0;

    for (s = G.spriteList; s != null; s = s.next) {
      if ((sprite !== s) &&
          (s.frame != 0) &&
          ((s.type == C.BUS) ||
           ((s.type == C.TRA) &&
            (s.frame != 5))) &&
          CheckSpriteCollision(sprite, s)) {
        ExplodeSprite(s);
        explode = 1;
      }
    }
    if (explode)
      ExplodeSprite(sprite);
  }
}

export function CanDriveOn(x: number, y: number): number {
  let tile: number;

  if (!TestBounds(x, y))
    return 0;

  tile = G.Map[x * C.WORLD_Y + y] & C.LOMASK;

  if (((tile >= C.ROADBASE) &&
       (tile <= C.LASTROAD) &&
       (tile != C.BRWH) &&
       (tile != C.BRWV)) ||
      (tile == C.HRAILROAD) ||
      (tile == C.VRAILROAD))
    return 1;

  if ((tile == C.DIRT) || tally(tile))
    return -1;

  return 0;
}

export function ExplodeSprite(sprite: Sprite): void {
  let x: number, y: number;

  sprite.frame = 0;

  x = (sprite.x + sprite.x_hot) | 0;
  y = (sprite.y + sprite.y_hot) | 0;
  MakeExplosionAt(x, y);

  x = (x >> 4);
  y = (y >> 4);

  switch (sprite.type) {
  case C.AIR:
    G.CrashX = s16(x);
    G.CrashY = s16(y);
    SendMesAt(-24, s16(x), s16(y));
    break;
  case C.SHI:
    G.CrashX = s16(x);
    G.CrashY = s16(y);
    SendMesAt(-25, s16(x), s16(y));
    break;
  case C.TRA:
    G.CrashX = s16(x);
    G.CrashY = s16(y);
    SendMesAt(-26, s16(x), s16(y));
    break;
  case C.COP:
    G.CrashX = s16(x);
    G.CrashY = s16(y);
    SendMesAt(-27, s16(x), s16(y));
    break;
  case C.BUS:
    G.CrashX = s16(x);
    G.CrashY = s16(y);
    SendMesAt(-26, s16(x), s16(y)); /* XXX for now */
    break;
  }
  MakeSound("city", "Explosion-High"); /* explosion */
  return;
}

export function checkWet(x: number): number {
  if ((x == C.POWERBASE) || (x == C.POWERBASE + 1) ||
      (x == C.RAILBASE) || (x == C.RAILBASE + 1) ||
      (x == C.BRWH) || (x == C.BRWV))
    return (1);
  else
    return (0);
}

export function Destroy(ox: number, oy: number): void {
  let t: number, z: number, x: number, y: number;

  x = s16(ox >> 4);
  y = s16(oy >> 4);
  if (!TestBounds(x, y))
    return;
  z = G.Map[x * C.WORLD_Y + y];
  t = z & C.LOMASK;
  if (t >= C.TREEBASE) {
    /* TILE_IS_BRIDGE(t) */
    if (!(z & C.BURNBIT)) {
      if ((t >= C.ROADBASE) && (t <= C.LASTROAD))
        G.Map[x * C.WORLD_Y + y] = C.RIVER;
      return;
    }
    if (z & C.ZONEBIT) {
      OFireZone(x, y, z);
      if (t > C.RZB) {
        MakeExplosionAt(ox, oy);
      }
    }
    if (checkWet(t))
      G.Map[x * C.WORLD_Y + y] = C.RIVER;
    else
      G.Map[x * C.WORLD_Y + y] = (G.DoAnimation
                                  ? C.TINYEXP
                                  : (C.LASTTINYEXP - 3)) | C.BULLBIT | C.ANIMBIT;
  }
}

export function OFireZone(Xloc: number, Yloc: number, ch: number): void {
  let Xtem: number, Ytem: number;
  let x: number, y: number, XYmax: number;

  G.RateOGMem[(Xloc >> 3) * C.SmY + (Yloc >> 3)] -= 20; // Int16Array store wraps like short

  ch &= C.LOMASK;
  if (ch < C.PORTBASE)
    XYmax = 2;
  else
    if (ch == C.AIRPORT) XYmax = 5;
    else XYmax = 4;

  for (x = -1; x < XYmax; x++)
    for (y = -1; y < XYmax; y++) {
      Xtem = s16(Xloc + x);
      Ytem = s16(Yloc + y);
      // C does no bounds check here (Map[Xtem][Ytem] via column pointers). Out-of-range
      // flat indexes read undefined in JS (=> 0, no write); see notes/sprite.md.
      const idx = Xtem * C.WORLD_Y + Ytem;
      if ((G.Map[idx] & C.LOMASK) >= C.ROADBASE)
        G.Map[idx] |= C.BULLBIT;
    }
}

export function StartFire(x: number, y: number): void {
  let t: number, z: number;

  x >>= 4;
  y >>= 4;
  if ((x >= C.WORLD_X) ||
      (y >= C.WORLD_Y) ||
      (x < 0) || (y < 0))
    return;
  z = G.Map[x * C.WORLD_Y + y];
  t = z & C.LOMASK;
  if ((!(z & C.BURNBIT)) && (t != 0)) return;
  if (z & C.ZONEBIT) return;
  G.Map[x * C.WORLD_Y + y] = C.FIRE + (Rand16() & 3) + C.ANIMBIT;
}

export function GenerateTrain(x: number, y: number): void {
  if ((G.TotalPop > 20) &&
      (GetSprite(C.TRA) == null) &&
      (!Rand(25))) {
    MakeSprite(C.TRA, (x << 4) + TRA_GROOVE_X, (y << 4) + TRA_GROOVE_Y);
  }
}

export function GenerateBus(x: number, y: number): void {
  if ((GetSprite(C.BUS) == null) &&
      (!Rand(25))) {
    MakeSprite(C.BUS, (x << 4) + BUS_GROOVE_X, (y << 4) + BUS_GROOVE_Y);
  }
}

export function GenerateShip(): void {
  let x: number, y: number;

  if (!(Rand16() & 3))
    for (x = 4; x < C.WORLD_X - 2; x++)
      if (G.Map[x * C.WORLD_Y + 0] == C.CHANNEL) {
        MakeShipHere(x, 0);
        return;
      }
  if (!(Rand16() & 3))
    for (y = 1; y < C.WORLD_Y - 2; y++)
      if (G.Map[0 * C.WORLD_Y + y] == C.CHANNEL) {
        MakeShipHere(0, y);
        return;
      }
  if (!(Rand16() & 3))
    for (x = 4; x < C.WORLD_X - 2; x++)
      if (G.Map[x * C.WORLD_Y + (C.WORLD_Y - 1)] == C.CHANNEL) {
        MakeShipHere(x, C.WORLD_Y - 1);
        return;
      }
  if (!(Rand16() & 3))
    for (y = 1; y < C.WORLD_Y - 2; y++)
      if (G.Map[(C.WORLD_X - 1) * C.WORLD_Y + y] == C.CHANNEL) {
        MakeShipHere(C.WORLD_X - 1, y);
        return;
      }
}

export function MakeShipHere(x: number, y: number, _z?: number): void {
  MakeSprite(C.SHI, (x << 4) - (48 - 1), (y << 4));
}

export function MakeMonster(): void {
  let x: number, y: number, z: number, done = 0;
  let sprite: Sprite | null;

  if ((sprite = GetSprite(C.GOD)) != null) {
    sprite.sound_count = 1;
    sprite.count = 1000;
    sprite.dest_x = G.PolMaxX << 4;
    sprite.dest_y = G.PolMaxY << 4;
    return;
  }

  for (z = 0; z < 300; z++) {
    x = Rand(C.WORLD_X - 20) + 10;
    y = Rand(C.WORLD_Y - 10) + 5;
    if ((G.Map[x * C.WORLD_Y + y] == C.RIVER) || (G.Map[x * C.WORLD_Y + y] == C.RIVER + C.BULLBIT)) {
      MonsterHere(x, y);
      done = 1;
      break;
    }
  }
  // C bug kept: `if (!done == 0)` parses as `((!done) == 0)`, i.e. `if (done)`.
  if ((done ? 0 : 1) == 0)
    MonsterHere(60, 50);
}

export function MonsterHere(x: number, y: number): void {
  MakeSprite(C.GOD, (x << 4) + 48, (y << 4));
  ClearMes();
  SendMesAt(-21, x + 5, y);
}

export function GenerateCopter(x: number, y: number): void {
  if (GetSprite(C.COP) != null) return;

  MakeSprite(C.COP, (x << 4), (y << 4) + 30);
}

export function GeneratePlane(x: number, y: number): void {
  if (GetSprite(C.AIR) != null) return;

  MakeSprite(C.AIR, (x << 4) + 48, (y << 4) + 12);
}

export function MakeTornado(): void {
  let x: number, y: number;
  let sprite: Sprite | null;

  if ((sprite = GetSprite(C.TOR)) != null) {
    sprite.count = 200;
    return;
  }

  x = s16(Rand((C.WORLD_X << 4) - 800) + 400);
  y = s16(Rand((C.WORLD_Y << 4) - 200) + 100);
  MakeSprite(C.TOR, x, y);
  ClearMes();
  SendMesAt(-22, (x >> 4) + 3, (y >> 4) + 2);
}

export function MakeExplosion(x: number, y: number): void {
  if ((x >= 0) && (x < C.WORLD_X) &&
      (y >= 0) && (y < C.WORLD_Y)) {
    MakeExplosionAt((x << 4) + 8, (y << 4) + 8);
  }
}

export function MakeExplosionAt(x: number, y: number): void {
  MakeNewSprite(C.EXP, x - 40, y - 16);
}
