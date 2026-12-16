// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_zone.c (Micropolis, GPLv3). Transliterated; see notes/sim-zone.md
import * as C from './consts';
import { G } from './state';
import { s16, idiv } from './cint';
import { Rand, Rand16, Rand16Signed, DoSPZone, RepairZone } from './sim';
import { MakeTraf } from './traf';

const WX = C.WORLD_Y; // column stride of Map
const TestBounds = (x: number, y: number): boolean => (x >= 0) && (x < C.WORLD_X) && (y >= 0) && (y < C.WORLD_Y);
const SM = (x: number, y: number): number => (x >> 3) * C.SmY + (y >> 3);   // [SMapX>>3][SMapY>>3]
const HM = (x: number, y: number): number => (x >> 1) * C.HWLDY + (y >> 1); // [SMapX>>1][SMapY>>1]

/* Zone Stuff */

export function DoZone(): void {
  let ZonePwrFlg: number;

  ZonePwrFlg = SetZPower(); /* Set Power Bit in Map from PowerMap */
  if (ZonePwrFlg) G.PwrdZCnt = s16(G.PwrdZCnt + 1);
  else G.unPwrdZCnt = s16(G.unPwrdZCnt + 1);

  if (G.CChr9 > C.PORTBASE) { /* do Special Zones  */
    DoSPZone(ZonePwrFlg);
    return;
  }
  if (G.CChr9 < C.HOSPITAL) {
    DoResidential(ZonePwrFlg);
    return;
  }
  if (G.CChr9 < C.COMBASE) {
    DoHospChur();
    return;
  }
  if (G.CChr9 < C.INDBASE) {
    DoCommercial(ZonePwrFlg);
    return;
  }
  DoIndustrial(ZonePwrFlg);
  return;
}

export function DoHospChur(): void {
  if (G.CChr9 === C.HOSPITAL) {
    G.HospPop = s16(G.HospPop + 1);
    if (!(G.CityTime & 15)) RepairZone(C.HOSPITAL, 3); /*post*/
    if (G.NeedHosp === -1)
      if (!Rand(20))
        ZonePlop(C.RESBASE);
  }
  if (G.CChr9 === C.CHURCH) {
    G.ChurchPop = s16(G.ChurchPop + 1);
    if (!(G.CityTime & 15)) RepairZone(C.CHURCH, 3); /*post*/
    if (G.NeedChurch === -1)
      if (!Rand(20))
        ZonePlop(C.RESBASE);
  }
}

const T = 1;
const F = 0;
const ASCBIT = (C.ANIMBIT | C.CONDBIT | C.BURNBIT);
const REGBIT = (C.CONDBIT | C.BURNBIT);

const AniThis = [T, F, T, T, F, F, T, T];
const DX1 = [-1, 0, 1, 0, 0, 0, 0, 1];
const DY1 = [-1, 0, -1, -1, 0, 0, -1, -1];
const DX2 = [-1, 0, 1, 1, 0, 0, 1, 1];   // unused in C too
const DY2 = [-1, 0, 0, -1, 0, 0, -1, 0]; // unused in C too
const AniTabA = [0, 0, 32, 40, 0, 0, 48, 56];
const AniTabB = [0, 0, 36, 44, 0, 0, 52, 60];
const AniTabC = [C.IND1, 0, C.IND2, C.IND4, 0, 0, C.IND6, C.IND8];
const AniTabD = [C.IND1, 0, C.IND3, C.IND5, 0, 0, C.IND7, C.IND9];
void DX2; void DY2;

export function SetSmoke(ZonePower: number): void {
  let z: number;

  if (G.CChr9 < C.IZB) return;
  z = (G.CChr9 - C.IZB) >> 3;
  z = z & 7;
  if (AniThis[z]) {
    const xx = G.SMapX + DX1[z];
    const yy = G.SMapY + DY1[z];
    if (TestBounds(xx, yy)) {
      if (ZonePower) {
        if ((G.Map[xx * WX + yy] & C.LOMASK) === AniTabC[z]) {
          G.Map[xx * WX + yy] =
            ASCBIT | (C.SMOKEBASE + AniTabA[z]);
          G.Map[xx * WX + yy] =
            ASCBIT | (C.SMOKEBASE + AniTabB[z]);
        }
      } else {
        if ((G.Map[xx * WX + yy] & C.LOMASK) > AniTabC[z]) {
          G.Map[xx * WX + yy] =
            REGBIT | AniTabC[z];
          G.Map[xx * WX + yy] =
            REGBIT | AniTabD[z];
        }
      }
    }
  }
}

export function DoIndustrial(ZonePwrFlg: number): void {
  let tpop: number, zscore: number, TrfGood: number;

  G.IndZPop = s16(G.IndZPop + 1);
  SetSmoke(ZonePwrFlg);
  tpop = s16(IZPop(G.CChr9));
  G.IndPop = s16(G.IndPop + tpop);
  if (tpop > Rand(5)) TrfGood = s16(MakeTraf(2));
  else TrfGood = 1;

  if (TrfGood === -1) {
    DoIndOut(tpop, Rand16() & 1);
    return;
  }

  if (!(Rand16() & 7)) {
    zscore = s16(G.IValve + EvalInd(TrfGood));
    if (!ZonePwrFlg) zscore = -500;
    if ((zscore > -350) &&
        (s16(zscore - 26380) > s16(Rand16Signed()))) {
      DoIndIn(tpop, Rand16() & 1);
      return;
    }
    if ((zscore < 350) &&
        (s16(zscore + 26380) < s16(Rand16Signed())))
      DoIndOut(tpop, Rand16() & 1);
  }
}

export function DoCommercial(ZonePwrFlg: number): void {
  let tpop: number, TrfGood: number;
  let zscore: number, locvalve: number, value: number;

  G.ComZPop = s16(G.ComZPop + 1);
  tpop = s16(CZPop(G.CChr9));
  G.ComPop = s16(G.ComPop + tpop);
  if (tpop > Rand(5)) TrfGood = s16(MakeTraf(1));
  else TrfGood = 1;

  if (TrfGood === -1) {
    value = s16(GetCRVal());
    DoComOut(tpop, value);
    return;
  }

  if (!(Rand16() & 7)) {
    locvalve = s16(EvalCom(TrfGood));
    zscore = s16(G.CValve + locvalve);
    if (!ZonePwrFlg) zscore = -500;

    if (TrfGood &&
        (zscore > -350) &&
        (s16(zscore - 26380) > s16(Rand16Signed()))) {
      value = s16(GetCRVal());
      DoComIn(tpop, value);
      return;
    }
    if ((zscore < 350) &&
        (s16(zscore + 26380) < s16(Rand16Signed()))) {
      value = s16(GetCRVal());
      DoComOut(tpop, value);
    }
  }
}

export function DoResidential(ZonePwrFlg: number): void {
  let tpop: number, zscore: number, locvalve: number, value: number, TrfGood: number;

  G.ResZPop = s16(G.ResZPop + 1);
  if (G.CChr9 === C.FREEZ) tpop = s16(DoFreePop());
  else tpop = s16(RZPop(G.CChr9));

  G.ResPop = s16(G.ResPop + tpop);
  if (tpop > Rand(35)) TrfGood = s16(MakeTraf(0));
  else TrfGood = 1;

  if (TrfGood === -1) {
    value = s16(GetCRVal());
    DoResOut(tpop, value);
    return;
  }

  if ((G.CChr9 === C.FREEZ) || (!(Rand16() & 7))) {
    locvalve = s16(EvalRes(TrfGood));
    zscore = s16(G.RValve + locvalve);
    if (!ZonePwrFlg) zscore = -500;

    if ((zscore > -350) &&
        (s16(zscore - 26380) > s16(Rand16Signed()))) {
      if ((!tpop) && (!(Rand16() & 3))) {
        MakeHosp();
        return;
      }
      value = s16(GetCRVal());
      DoResIn(tpop, value);
      return;
    }
    if ((zscore < 350) &&
        (s16(zscore + 26380) < s16(Rand16Signed()))) {
      value = s16(GetCRVal());
      DoResOut(tpop, value);
    }
  }
}

export function MakeHosp(): void {
  if (G.NeedHosp > 0) {
    ZonePlop(C.HOSPITAL - 4);
    G.NeedHosp = 0;
    return;
  }
  if (G.NeedChurch > 0) {
    ZonePlop(C.CHURCH - 4);
    G.NeedChurch = 0;
    return;
  }
}

export function GetCRVal(): number {
  let LVal: number;

  LVal = G.LandValueMem[HM(G.SMapX, G.SMapY)];
  LVal = s16(LVal - G.PollutionMem[HM(G.SMapX, G.SMapY)]);
  if (LVal < 30) return 0;
  if (LVal < 80) return 1;
  if (LVal < 150) return 2;
  return 3;
}

export function DoResIn(pop: number, value: number): void {
  let z: number;

  z = G.PollutionMem[HM(G.SMapX, G.SMapY)];
  if (z > 128) return;

  if (G.CChr9 === C.FREEZ) {
    if (pop < 8) {
      BuildHouse(value);
      IncROG(1);
      return;
    }
    if (G.PopDensity[HM(G.SMapX, G.SMapY)] > 64) {
      ResPlop(0, value);
      IncROG(8);
      return;
    }
    return;
  }
  if (pop < 40) {
    ResPlop(idiv(pop, 8) - 1, value);
    IncROG(8);
  }
}

export function DoComIn(pop: number, value: number): void {
  let z: number;

  z = G.LandValueMem[HM(G.SMapX, G.SMapY)];
  z = z >> 5;
  if (pop > z) return;

  if (pop < 5) {
    ComPlop(pop, value);
    IncROG(8);
  }
}

export function DoIndIn(pop: number, value: number): void {
  if (pop < 4) {
    IndPlop(pop, value);
    IncROG(8);
  }
}

export function IncROG(amount: number): void {
  G.RateOGMem[SM(G.SMapX, G.SMapY)] += amount << 2; // Int16Array store wraps like short
}

const Brdr = [0, 3, 6, 1, 4, 7, 2, 5, 8];

export function DoResOut(pop: number, value: number): void {
  let x: number, y: number, loc: number, z: number;

  if (!pop) return;
  if (pop > 16) {
    ResPlop(idiv(pop - 24, 8), value);
    IncROG(-8);
    return;
  }
  if (pop === 16) {
    IncROG(-8);
    G.Map[G.SMapX * WX + G.SMapY] = (C.FREEZ | C.BLBNCNBIT | C.ZONEBIT);
    for (x = G.SMapX - 1; x <= G.SMapX + 1; x++)
      for (y = G.SMapY - 1; y <= G.SMapY + 1; y++)
        if (x >= 0 && x < C.WORLD_X &&
            y >= 0 && y < C.WORLD_Y) {
          if ((G.Map[x * WX + y] & C.LOMASK) !== C.FREEZ)
            G.Map[x * WX + y] = C.LHTHR + value +
              Rand(2) + C.BLBNCNBIT;
        }
  }
  if (pop < 16) {
    IncROG(-1);
    z = 0;
    for (x = G.SMapX - 1; x <= G.SMapX + 1; x++)
      for (y = G.SMapY - 1; y <= G.SMapY + 1; y++) {
        if (x >= 0 && x < C.WORLD_X &&
            y >= 0 && y < C.WORLD_Y) {
          loc = G.Map[x * WX + y] & C.LOMASK;
          if ((loc >= C.LHTHR) && (loc <= C.HHTHR)) {
            G.Map[x * WX + y] = Brdr[z] +
              C.BLBNCNBIT + C.FREEZ - 4;
            return;
          }
        }
        z++;
      }
  }
}

export function DoComOut(pop: number, value: number): void {
  if (pop > 1) {
    ComPlop(pop - 2, value);
    IncROG(-8);
    return;
  }
  if (pop === 1) {
    ZonePlop(C.COMBASE);
    IncROG(-8);
  }
}

export function DoIndOut(pop: number, value: number): void {
  if (pop > 1) {
    IndPlop(pop - 2, value);
    IncROG(-8);
    return;
  }
  if (pop === 1) {
    ZonePlop(C.INDCLR - 4);
    IncROG(-8);
  }
}

export function RZPop(Ch9: number): number {
  let CzDen: number;

  CzDen = s16(idiv(Ch9 - C.RZB, 9) % 4);
  return ((CzDen * 8) + 16);
}

export function CZPop(Ch9: number): number {
  let CzDen: number;

  if (Ch9 === C.COMCLR) return 0;
  CzDen = s16((idiv(Ch9 - C.CZB, 9) % 5) + 1);
  return CzDen;
}

export function IZPop(Ch9: number): number {
  let CzDen: number;

  if (Ch9 === C.INDCLR) return 0;
  CzDen = s16((idiv(Ch9 - C.IZB, 9) % 4) + 1);
  return CzDen;
}

const ZeX = [0, -1, 0, 1, -1, 1, -1, 0, 1];
const ZeY = [0, -1, -1, -1, 0, 0, 1, 1, 1];

export function BuildHouse(value: number): void {
  let z: number, score: number, hscore: number, BestLoc: number;

  BestLoc = 0;
  hscore = 0;
  for (z = 1; z < 9; z++) {
    const xx = G.SMapX + ZeX[z];
    const yy = G.SMapY + ZeY[z];
    if (TestBounds(xx, yy)) {
      score = s16(EvalLot(xx, yy));
      if (score !== 0) {
        if (score > hscore) {
          hscore = score;
          BestLoc = z;
        }
        if ((score === hscore) && !(Rand16() & 7))
          BestLoc = z;
      }
    }
  }
  if (BestLoc) {
    const xx = G.SMapX + ZeX[BestLoc];
    const yy = G.SMapY + ZeY[BestLoc];
    if (TestBounds(xx, yy)) {
      G.Map[xx * WX + yy] = C.HOUSE + C.BLBNCNBIT + Rand(2) + (value * 3);
    }
  }
}

export function ResPlop(Den: number, Value: number): void {
  let base: number;

  base = s16((((Value * 4) + Den) * 9) + C.RZB - 4);
  ZonePlop(base);
}

export function ComPlop(Den: number, Value: number): void {
  let base: number;

  base = s16((((Value * 5) + Den) * 9) + C.CZB - 4);
  ZonePlop(base);
}

export function IndPlop(Den: number, Value: number): void {
  let base: number;

  base = s16((((Value * 4) + Den) * 9) + (C.IZB - 4));
  ZonePlop(base);
}

const EDX = [0, 1, 0, -1];
const EDY = [-1, 0, 1, 0];

export function EvalLot(x: number, y: number): number {
  let z: number, score: number;

  /* test for clear lot */
  z = G.Map[x * WX + y] & C.LOMASK;
  if (z && ((z < C.RESBASE) || (z > C.RESBASE + 8)))
    return -1;
  score = 1;
  for (z = 0; z < 4; z++) {
    const xx = x + EDX[z];
    const yy = y + EDY[z];
    if (TestBounds(xx, yy) &&
        G.Map[xx * WX + yy] &&
        ((G.Map[xx * WX + yy] & C.LOMASK) <= C.LASTROAD)) {
      score++; /* look for road */
    }
  }
  return score;
}

const Zx = [-1, 0, 1, -1, 0, 1, -1, 0, 1];
const Zy = [-1, -1, -1, 0, 0, 0, 1, 1, 1];

/** C returns FALSE on fire, otherwise falls off the end (garbage int; no caller uses it). */
export function ZonePlop(base: number): number {
  let z: number, x: number;

  for (z = 0; z < 9; z++) { /* check for fire  */
    const xx = G.SMapX + Zx[z];
    const yy = G.SMapY + Zy[z];
    if (TestBounds(xx, yy)) {
      x = G.Map[xx * WX + yy] & C.LOMASK;
      if ((x >= C.FLOOD) && (x < C.ROADBASE)) return 0;
    }
  }
  for (z = 0; z < 9; z++) {
    const xx = G.SMapX + Zx[z];
    const yy = G.SMapY + Zy[z];
    if (TestBounds(xx, yy)) {
      G.Map[xx * WX + yy] = base + C.BNCNBIT;
    }
    base = s16(base + 1);
  }
  G.CChr = G.Map[G.SMapX * WX + G.SMapY];
  SetZPower(); /* NB: uses the stale CChr9 of the zone being replaced (C behaviour) */
  G.Map[G.SMapX * WX + G.SMapY] |= C.ZONEBIT + C.BULLBIT;
  return 1;
}

export function EvalRes(traf: number): number {
  let Value: number;

  if (traf < 0) return -3000;

  Value = G.LandValueMem[HM(G.SMapX, G.SMapY)];
  Value = s16(Value - G.PollutionMem[HM(G.SMapX, G.SMapY)]);

  if (Value < 0) Value = 0; /* Cap at 0 */
  else Value = s16(Value << 5);

  if (Value > 6000) Value = 6000; /* Cap at 6000 */

  Value = Value - 3000;
  return Value;
}

export function EvalCom(traf: number): number {
  let Value: number;

  if (traf < 0) return -3000;
  Value = G.ComRate[SM(G.SMapX, G.SMapY)];
  return Value;
}

export function EvalInd(traf: number): number {
  if (traf < 0) return -1000;
  return 0;
}

export function DoFreePop(): number {
  let count: number;
  let loc: number, x: number, y: number;

  count = 0;
  for (x = G.SMapX - 1; x <= G.SMapX + 1; x++)
    for (y = G.SMapY - 1; y <= G.SMapY + 1; y++) {
      if (x >= 0 && x < C.WORLD_X &&
          y >= 0 && y < C.WORLD_Y) {
        loc = G.Map[x * WX + y] & C.LOMASK;
        if ((loc >= C.LHTHR) && (loc <= C.HHTHR))
          count++;
      }
    }
  return count;
}

export function SetZPower(): number { /* set bit in MapWord depending on powermap  */
  let PowerWrd: number;

  /* TestPowerBit was taking alot of time so I inlined it. -Don */
  if ((G.CChr9 === C.NUCLEAR) ||
      (G.CChr9 === C.POWERPLANT) ||
      ((PowerWrd = ((G.SMapX >> 4) + (G.SMapY << 3)) | 0),
       ((PowerWrd < C.PWRMAPSIZE) &&
        (G.PowerMap[PowerWrd] & (1 << (G.SMapX & 15)))))) {
    G.Map[G.SMapX * WX + G.SMapY] = G.CChr | C.PWRBIT;
    return 1;
  } else {
    G.Map[G.SMapX * WX + G.SMapY] = G.CChr & (~C.PWRBIT);
    return 0;
  }
}
