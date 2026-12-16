// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_scan.c (Micropolis, GPLv3). Transliterated; see notes/scan-power-traf.md
import * as C from './consts';
import { G } from './state';
import { s16, i32, idiv } from './cint';
import { Rand16 } from './sim';
import { DoFreePop, RZPop, CZPop, IZPop } from './zone';

/* Map Updates */

/* comefrom: Simulate SpecialInit */
export function FireAnalysis(): void {		/* Make firerate map from firestation map  */
  let x: number, y: number;

  SmoothFSMap();
  SmoothFSMap();
  SmoothFSMap();
  for (x = 0; x < C.SmX; x++)
    for (y = 0; y < C.SmY; y++)
      G.FireRate[x * C.SmY + y] = G.FireStMap[x * C.SmY + y];

  G.NewMapFlags[C.DYMAP] = G.NewMapFlags[C.FIMAP] = 1;
}

/* comefrom: Simulate SpecialInit */
export function PopDenScan(): void {		/*  sets: PopDensity, , , ComRate  */
  let Xtot: number, Ytot: number, Ztot: number;   // QUAD
  let x: number, y: number, z: number;            // short

  ClrTemArray();
  Xtot = 0;
  Ytot = 0;
  Ztot = 0;
  for (x = 0; x < C.WORLD_X; x++)
    for (y = 0; y < C.WORLD_Y; y++) {
      z = G.Map[x * C.WORLD_Y + y];
      if (z & C.ZONEBIT) {
        z = z & C.LOMASK;
        G.SMapX = x;
        G.SMapY = y;
        z = s16(GetPDen(z) << 3);
        if (z > 254)
          z = 254;
        G.tem[(x >> 1) * C.HWLDY + (y >> 1)] = z;   // Byte store wraps
        Xtot = i32(Xtot + x);
        Ytot = i32(Ytot + y);
        Ztot = i32(Ztot + 1);
      }
    }
  DoSmooth();			/* T1 -> T2 */
  DoSmooth2();			/* T2 -> T1 */
  DoSmooth();			/* T1 -> T2 */

  for (x = 0; x < C.HWLDX; x++)
    for (y = 0; y < C.HWLDY; y++)
      G.PopDensity[x * C.HWLDY + y] = G.tem2[x * C.HWLDY + y] << 1;   // Byte store wraps

  DistIntMarket();		/* set ComRate w/ (/ComMap) */

  if (Ztot) {			/* Find Center of Mass for City */
    G.CCx = s16(idiv(Xtot, Ztot));
    G.CCy = s16(idiv(Ytot, Ztot));
  } else {
    G.CCx = C.HWLDX;		/* if pop=0 center of Map is CC */
    G.CCy = C.HWLDY;
  }
  G.CCx2 = G.CCx >> 1;
  G.CCy2 = G.CCy >> 1;
  G.NewMapFlags[C.DYMAP] = G.NewMapFlags[C.PDMAP] = G.NewMapFlags[C.RGMAP] = 1;
}

/* comefrom: PopDenScan */
export function GetPDen(Ch9: number): number {
  let pop: number;

  if (Ch9 === C.FREEZ) {
    // C passes Ch9 to DoFreePop(void); the extra K&R argument is ignored.
    pop = i32(DoFreePop());
    return (pop);
  }
  if (Ch9 < C.COMBASE) {
    pop = i32(RZPop(Ch9));
    return (pop);
  }
  if (Ch9 < C.INDBASE) {
    pop = i32(CZPop(Ch9) << 3);
    return (pop);
  }
  if (Ch9 < C.PORTBASE) {
    pop = i32(IZPop(Ch9) << 3);
    return (pop);
  }
  return (0);
}

/* comefrom: Simulate SpecialInit */
export function PTLScan(): void {   	/* Does pollution, terrain, land value   */
  let ptot: number, LVtot: number;   // QUAD
  let x: number, y: number, z: number, dis: number;   // int
  let Plevel: number, LVflag: number, loc: number, zx: number, zy: number, Mx: number, My: number, pnum: number, LVnum: number, pmax: number;

  for (x = 0; x < C.QWX; x++)
    for (y = 0; y < C.QWY; y++)
      G.Qtem[x * C.QWY + y] = 0;
  LVtot = 0;
  LVnum = 0;
  for (x = 0; x < C.HWLDX; x++)
    for (y = 0; y < C.HWLDY; y++) {
      Plevel = 0;
      LVflag = 0;
      zx = x << 1;
      zy = y << 1;
      for (Mx = zx; Mx <= zx + 1; Mx++)
        for (My = zy; My <= zy + 1; My++) {
          if ((loc = (G.Map[Mx * C.WORLD_Y + My] & C.LOMASK))) {
            if (loc < C.RUBBLE) {
              G.Qtem[(x >> 1) * C.QWY + (y >> 1)] += 15;	/* inc terrainMem */ // Byte wraps
              continue;
            }
            Plevel += GetPValue(loc);
            if (loc >= C.ROADBASE)
              LVflag++;
          }
        }
/* XXX ???
      if (Plevel < 0)
	Plevel = 250;
*/
      if (Plevel > 255)
        Plevel = 255;
      G.tem[x * C.HWLDY + y] = Plevel;
      if (LVflag) {			/* LandValue Equation */
        dis = 34 - GetDisCC(x, y);
        dis = dis << 2;
        dis += (G.TerrainMem[(x >> 1) * C.QWY + (y >> 1)]);
        dis -= (G.PollutionMem[x * C.HWLDY + y]);
        if (G.CrimeMem[x * C.HWLDY + y] > 190) dis -= 20;
        if (dis > 250) dis = 250;
        if (dis < 1) dis = 1;
        G.LandValueMem[x * C.HWLDY + y] = dis;
        LVtot = i32(LVtot + dis);
        LVnum++;
      } else
        G.LandValueMem[x * C.HWLDY + y] = 0;
    }

  if (LVnum)
    G.LVAverage = s16(idiv(LVtot, LVnum));
  else
    G.LVAverage = 0;

  DoSmooth();
  DoSmooth2();
  pmax = 0;
  pnum = 0;
  ptot = 0;
  for (x = 0; x < C.HWLDX; x++) {
    for (y = 0; y < C.HWLDY; y++) {
      z = G.tem[x * C.HWLDY + y];
      G.PollutionMem[x * C.HWLDY + y] = z;
      if (z) {				/*  get pollute average  */
        pnum++;
        ptot = i32(ptot + z);
        /* find max pol for monster  */
        if ((z > pmax) ||
            ((z === pmax) && (!(Rand16() & 3)))) {
          pmax = z;
          G.PolMaxX = x << 1;
          G.PolMaxY = y << 1;
        }
      }
    }
  }
  if (pnum)
    G.PolluteAverage = s16(idiv(ptot, pnum));
  else
    G.PolluteAverage = 0;

  SmoothTerrain();

  G.NewMapFlags[C.DYMAP] = G.NewMapFlags[C.PLMAP] = G.NewMapFlags[C.LVMAP] = 1;
}

/* comefrom: PTLScan */
export function GetPValue(loc: number): number {
  if (loc < C.POWERBASE) {
    if (loc >= C.HTRFBASE) return (/* 25 */ 75);	/* heavy traf  */
    if (loc >= C.LTRFBASE) return (/* 10 */ 50);	/* light traf  */
    if (loc < C.ROADBASE) {
      if (loc > C.FIREBASE) return (/* 60 */ 90);
      /* XXX: Why negative pollution from radiation? */
      if (loc >= C.RADTILE) return (/* -40 */ 255);	/* radioactivity  */
    }
    return (0);
  }
  if (loc <= C.LASTIND) return (0);
  if (loc < C.PORTBASE) return (50);	/* Ind  */
  if (loc <= C.LASTPOWERPLANT) return (/* 60 */ 100);	/* prt, aprt, cpp */
  return (0);
}

/* comefrom: PTLScan DistIntMarket */
export function GetDisCC(x: number, y: number): number {
  let xdis: number, ydis: number, z: number;   // short

  if (x > G.CCx2)
    xdis = s16(x - G.CCx2);
  else
    xdis = s16(G.CCx2 - x);

  if (y > G.CCy2)
    ydis = s16(y - G.CCy2);
  else
    ydis = s16(G.CCy2 - y);

  z = s16(xdis + ydis);
  if (z > 32)
    return (32);
  else
    return (z);
}

/* comefrom: Simulate SpecialInit */
export function CrimeScan(): void {
  let numz: number;   // short
  let totz: number;   // QUAD
  let x: number, y: number, z: number;   // short
  let cmax: number;   // short

  SmoothPSMap();
  SmoothPSMap();
  SmoothPSMap();
  totz = 0;
  numz = 0;
  cmax = 0;
  for (x = 0; x < C.HWLDX; x++)
    for (y = 0; y < C.HWLDY; y++) {
      if ((z = G.LandValueMem[x * C.HWLDY + y])) {
        numz = s16(numz + 1);
        z = 128 - z;
        z = s16(z + G.PopDensity[x * C.HWLDY + y]);
        if (z > 300) z = 300;
        z = s16(z - G.PoliceMap[(x >> 2) * C.SmY + (y >> 2)]);
        if (z > 250) z = 250;
        if (z < 0) z = 0;
        G.CrimeMem[x * C.HWLDY + y] = z;
        totz = i32(totz + z);
        if ((z > cmax) ||
            ((z === cmax) && (!(Rand16() & 3)))) {
          cmax = z;
          G.CrimeMaxX = x << 1;
          G.CrimeMaxY = y << 1;
        }
      } else {
        G.CrimeMem[x * C.HWLDY + y] = 0;
      }
    }
  if (numz)
    G.CrimeAverage = s16(idiv(totz, numz));
  else
    G.CrimeAverage = 0;
  for (x = 0; x < C.SmX; x++)
    for (y = 0; y < C.SmY; y++)
      G.PoliceMapEffect[x * C.SmY + y] = G.PoliceMap[x * C.SmY + y];
  G.NewMapFlags[C.DYMAP] = G.NewMapFlags[C.CRMAP] = G.NewMapFlags[C.POMAP] = 1;
}

/* comefrom: PTLScan */
export function SmoothTerrain(): void {
  const Qtem = G.Qtem, QWY = C.QWY, QWX = C.QWX;
  if (G.DonDither & 1) {
    let x: number, y = 0, z = 0, dir = 1;   // int

    for (x = 0; x < QWX; x++) {
      for (; y !== QWY && y !== -1; y += dir) {
        z = i32(z + (Qtem[((x === 0) ? x : (x - 1)) * QWY + y] +
             Qtem[((x === (QWX - 1)) ? x : (x + 1)) * QWY + y] +
             Qtem[x * QWY + ((y === 0) ? (0) : (y - 1))] +
             Qtem[x * QWY + ((y === (QWY - 1)) ? y : (y + 1))] +
             (Qtem[x * QWY + y] << 2)));
        G.TerrainMem[x * QWY + y] = (z >>> 0) >>> 3;   // (unsigned char)(((unsigned)z) >>3)
        z &= 0x7;
      }
      dir = -dir;
      y += dir;
    }
  } else {
    let x: number, y: number, z: number;   // short

    for (x = 0; x < QWX; x++)
      for (y = 0; y < QWY; y++) {
        z = 0;
        if (x > 0) z += Qtem[(x - 1) * QWY + y];
        if (x < (QWX - 1)) z += Qtem[(x + 1) * QWY + y];
        if (y > 0) z += Qtem[x * QWY + (y - 1)];
        if (y < (QWY - 1)) z += Qtem[x * QWY + (y + 1)];
        // C: (unsigned char)((z >>2) + Qtem[x][y]) >>1 -- the cast binds before >>1, so the sum wraps to 8 bits first.
        G.TerrainMem[x * QWY + y] = (((z >> 2) + Qtem[x * QWY + y]) & 0xff) >> 1;
      }
  }
}

/* comefrom: PopDenScan */
export function DoSmooth(): void {        /* smooths data in tem[x][y] into tem2[x][y]  */
  const tem = G.tem, tem2 = G.tem2, HWLDX = C.HWLDX, HWLDY = C.HWLDY;
  if (G.DonDither & 2) {
    let x: number, y = 0, z = 0, dir = 1;   // int

    for (x = 0; x < HWLDX; x++) {
      for (; y !== HWLDY && y !== -1; y += dir) {
        z = i32(z + (tem[((x === 0) ? x : (x - 1)) * HWLDY + y] +
             tem[((x === (HWLDX - 1)) ? x : (x + 1)) * HWLDY + y] +
             tem[x * HWLDY + ((y === 0) ? (0) : (y - 1))] +
             tem[x * HWLDY + ((y === (HWLDY - 1)) ? y : (y + 1))] +
             tem[x * HWLDY + y]));
        tem2[x * HWLDY + y] = (z >>> 0) >>> 2;   // (unsigned char)(((unsigned int)z) >>2), store wraps
        z &= 3;
      }
      dir = -dir;
      y += dir;
    }
  } else {
    let x: number, y: number, z: number;   // short

    for (x = 0; x < HWLDX; x++) {
      for (y = 0; y < HWLDY; y++) {
        z = 0;
        if (x > 0) z += tem[(x - 1) * HWLDY + y];
        if (x < (HWLDX - 1)) z += tem[(x + 1) * HWLDY + y];
        if (y > 0) z += tem[x * HWLDY + (y - 1)];
        if (y < (HWLDY - 1)) z += tem[x * HWLDY + (y + 1)];
        z = (z + tem[x * HWLDY + y]) >> 2;
        if (z > 255) z = 255;
        tem2[x * HWLDY + y] = z;
      }
    }
  }
}

/* comefrom: PopDenScan */
export function DoSmooth2(): void {        /* smooths data in tem2[x][y] into tem[x][y]  */
  const tem = G.tem, tem2 = G.tem2, HWLDX = C.HWLDX, HWLDY = C.HWLDY;
  if (G.DonDither & 4) {
    let x: number, y = 0, z = 0, dir = 1;   // int

    for (x = 0; x < HWLDX; x++) {
      for (; y !== HWLDY && y !== -1; y += dir) {
        z = i32(z + (tem2[((x === 0) ? x : (x - 1)) * HWLDY + y] +
            tem2[((x === (HWLDX - 1)) ? x : (x + 1)) * HWLDY + y] +
            tem2[x * HWLDY + ((y === 0) ? (0) : (y - 1))] +
            tem2[x * HWLDY + ((y === (HWLDY - 1)) ? y : (y + 1))] +
            tem2[x * HWLDY + y]));
        // C quirk kept: (unsigned char)(((unsigned char)z) >>2) -- z truncated to 8 bits BEFORE the shift
        tem[x * HWLDY + y] = (z & 0xff) >> 2;
        z &= 3;
      }
      dir = -dir;
      y += dir;
    }
  } else {
    let x: number, y: number, z: number;   // short

    for (x = 0; x < HWLDX; x++) {
      for (y = 0; y < HWLDY; y++) {
        z = 0;
        if (x > 0) z += tem2[(x - 1) * HWLDY + y];
        if (x < (HWLDX - 1)) z += tem2[(x + 1) * HWLDY + y];
        if (y > 0) z += tem2[x * HWLDY + (y - 1)];
        if (y < (HWLDY - 1)) z += tem2[x * HWLDY + (y + 1)];
        z = (z + tem2[x * HWLDY + y]) >> 2;
        if (z > 255) z = 255;
        tem[x * HWLDY + y] = z;
      }
    }
  }
}

/* comefrom: PopDenScan */
export function ClrTemArray(): void {
  let x: number, y: number, z: number;

  z = 0;
  for (x = 0; x < C.HWLDX; x++)
    for (y = 0; y < C.HWLDY; y++)
      G.tem[x * C.HWLDY + y] = z;
}

/* comefrom: FireAnalysis */
export function SmoothFSMap(): void {
  const M = G.FireStMap, SmX = C.SmX, SmY = C.SmY;
  let x: number, y: number, edge: number;   // short

  for (x = 0; x < SmX; x++)
    for (y = 0; y < SmY; y++) {
      edge = 0;
      if (x) edge = s16(edge + M[(x - 1) * SmY + y]);
      if (x < (SmX - 1)) edge = s16(edge + M[(x + 1) * SmY + y]);
      if (y) edge = s16(edge + M[x * SmY + (y - 1)]);
      if (y < (SmY - 1)) edge = s16(edge + M[x * SmY + (y + 1)]);
      edge = s16((edge >> 2) + M[x * SmY + y]);
      G.STem[x * SmY + y] = edge >> 1;
    }
  for (x = 0; x < SmX; x++)
    for (y = 0; y < SmY; y++)
      M[x * SmY + y] = G.STem[x * SmY + y];
}

/* comefrom: CrimeScan */
export function SmoothPSMap(): void {
  const M = G.PoliceMap, SmX = C.SmX, SmY = C.SmY;
  let x: number, y: number, edge: number;   // implicit int (K&R `register x, y, edge;`), NOT short

  for (x = 0; x < SmX; x++)
    for (y = 0; y < SmY; y++) {
      edge = 0;
      if (x) edge += M[(x - 1) * SmY + y];
      if (x < (SmX - 1)) edge += M[(x + 1) * SmY + y];
      if (y) edge += M[x * SmY + (y - 1)];
      if (y < (SmY - 1)) edge += M[x * SmY + (y + 1)];
      edge = (edge >> 2) + M[x * SmY + y];
      G.STem[x * SmY + y] = edge >> 1;   // Int16Array store wraps to short
    }
  for (x = 0; x < SmX; x++)
    for (y = 0; y < SmY; y++)
      M[x * SmY + y] = G.STem[x * SmY + y];
}

/* comefrom: PopDenScan */
export function DistIntMarket(): void {
  let x: number, y: number, z: number;   // short

  for (x = 0; x < C.SmX; x++)
    for (y = 0; y < C.SmY; y++) {
      z = GetDisCC(x << 2, y << 2);
      z = s16(z << 2);
      z = s16(64 - z);
      G.ComRate[x * C.SmY + y] = z;
    }
}
