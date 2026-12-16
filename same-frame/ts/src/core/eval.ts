// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_eval.c (Micropolis, GPLv3). Transliterated; see notes/eval-msg-disast-budget.md
import * as C from './consts';
import { G } from './state';
import { s16, i32, f32, idiv, ftoi } from './cint';
import { Rand } from './sim';
import { ChangeEval } from './stubs';

/* comefrom: SpecialInit Simulate */
export function CityEvaluation(): void {
  G.EvalValid = 0;
  if (G.TotalPop) {
    GetAssValue();
    DoPopNum();
    DoProblems();
    GetScore();
    DoVotes();
    ChangeEval();
  } else {
    EvalInit();
    ChangeEval();
  }
  G.EvalValid = 1;
}

/* comefrom: CityEvaluation SetCommonInits */
export function EvalInit(): void {
  let x: number, z: number;

  z = 0;
  G.CityYes = z;
  G.CityNo = z;
  G.CityPop = z;
  G.deltaCityPop = z;
  G.CityAssValue = z;
  G.CityClass = z;
  G.CityScore = 500;
  G.deltaCityScore = z;
  G.EvalValid = 1;
  for (x = 0; x < C.PROBNUM; x++)
    G.ProblemVotes[x] = z;
  for (x = 0; x < 4; x++)
    G.ProblemOrder[x] = z;
}

/* comefrom: CityEvaluation */
export function GetAssValue(): void {
  let z: number;

  z = i32(G.RoadTotal * 5);
  z = i32(z + G.RailTotal * 10);
  z = i32(z + G.PolicePop * 1000);
  z = i32(z + G.FireStPop * 1000);
  z = i32(z + G.HospPop * 400);
  z = i32(z + G.StadiumPop * 3000);
  z = i32(z + G.PortPop * 5000);
  z = i32(z + G.APortPop * 10000);
  z = i32(z + G.CoalPop * 3000);
  z = i32(z + G.NuclearPop * 6000);
  G.CityAssValue = Math.imul(z, 1000); // QUAD (32-bit) wraps
}

/* comefrom: CityEvaluation */
export function DoPopNum(): void {
  let OldCityPop: number;

  OldCityPop = G.CityPop;
  // long arithmetic (64-bit), stored to QUAD; max value fits in 32 bits
  G.CityPop = i32(((G.ResPop) + (G.ComPop * 8) + (G.IndPop * 8)) * 20);
  if (OldCityPop === -1) {
    OldCityPop = G.CityPop;
  }
  G.deltaCityPop = i32(G.CityPop - OldCityPop);

  G.CityClass = 0;                       /* village */
  if (G.CityPop > 2000) G.CityClass++;   /* town */
  if (G.CityPop > 10000) G.CityClass++;  /* city */
  if (G.CityPop > 50000) G.CityClass++;  /* capital */
  if (G.CityPop > 100000) G.CityClass++; /* metropolis */
  if (G.CityPop > 500000) G.CityClass++; /* megalopolis */
}

/* comefrom: CityEvaluation */
export function DoProblems(): void {
  let x: number, z: number;
  let ThisProb = 0, Max: number;

  for (z = 0; z < C.PROBNUM; z++)
    G.ProblemTable[z] = 0;
  G.ProblemTable[0] = G.CrimeAverage;              /* Crime */
  G.ProblemTable[1] = G.PolluteAverage;            /* Pollution */
  G.ProblemTable[2] = ftoi(G.LVAverage * 0.7);     /* Housing (short * double -> double -> short) */
  G.ProblemTable[3] = G.CityTax * 10;              /* Taxes (Int16Array wraps) */
  G.ProblemTable[4] = AverageTrf();                /* Traffic */
  G.ProblemTable[5] = GetUnemployment();           /* Unemployment */
  G.ProblemTable[6] = GetFire();                   /* Fire */
  VoteProblems();
  for (z = 0; z < C.PROBNUM; z++)
    G.ProblemTaken[z] = 0;
  for (z = 0; z < 4; z++) {
    Max = 0;
    for (x = 0; x < 7; x++) {
      if ((G.ProblemVotes[x] > Max) && (!G.ProblemTaken[x])) {
        ThisProb = x;
        Max = G.ProblemVotes[x];
      }
    }
    if (Max) {
      G.ProblemTaken[ThisProb] = 1;
      G.ProblemOrder[z] = ThisProb;
    } else {
      G.ProblemOrder[z] = 7;
      G.ProblemTable[7] = 0;
    }
  }
}

/* comefrom: DoProblems */
export function VoteProblems(): void {
  let x: number, z: number, count: number;

  for (z = 0; z < C.PROBNUM; z++)
    G.ProblemVotes[z] = 0;

  x = 0;
  z = 0;
  count = 0;
  while ((z < 100) && (count < 600)) {
    // C bug kept: x reaches PROBNUM (10), reading ProblemTable[10] out of bounds.
    // In the oracle binary that slot is bss padding (always 0), so the test is false
    // and ProblemVotes[10] is never written. Rand is still drawn.
    if (Rand(300) < (x < C.PROBNUM ? G.ProblemTable[x] : 0)) {
      G.ProblemVotes[x]++;
      z++;
    }
    x++;
    if (x > C.PROBNUM) x = 0;
    count++;
  }
}

/* comefrom: DoProblems */
export function AverageTrf(): number {
  let TrfTotal: number;
  let x: number, y: number, count: number;

  TrfTotal = 0;
  count = 1;
  for (x = 0; x < C.HWLDX; x++)
    for (y = 0; y < C.HWLDY; y++)
      if (G.LandValueMem[x * C.HWLDY + y]) {
        TrfTotal = i32(TrfTotal + G.TrfDensity[x * C.HWLDY + y]);
        count = s16(count + 1);
      }

  G.TrafficAverage = s16(ftoi(idiv(TrfTotal, count) * 2.4));
  return (G.TrafficAverage);
}

/* comefrom: DoProblems */
export function GetUnemployment(): number {
  let r: number;
  let b: number;

  b = s16((G.ComPop + G.IndPop) << 3);
  if (b)
    r = f32(f32(G.ResPop) / b);
  else
    return (0);

  b = s16(ftoi(f32(f32(r - 1) * 255)));
  if (b > 255)
    b = 255;
  return (b);
}

/* comefrom: DoProblems GetScore */
export function GetFire(): number {
  let z: number;

  z = s16(G.FirePop * 5);
  if (z > 255)
    return (255);
  else
    return (z);
}

/* comefrom: CityEvaluation */
export function GetScore(): void {
  let x: number, z: number;
  let OldCityScore: number;
  let SM: number, TM: number;

  OldCityScore = G.CityScore;
  x = 0;
  for (z = 0; z < 7; z++)
    x = i32(x + G.ProblemTable[z]); /* add 7 probs */

  x = idiv(x, 3); /* 7 + 2 average */
  if (x > 256) x = 256;

  z = (256 - x) * 4;
  if (z > 1000) z = 1000;
  if (z < 0) z = 0;

  if (G.ResCap) z = ftoi(z * 0.85);
  if (G.ComCap) z = ftoi(z * 0.85);
  if (G.IndCap) z = ftoi(z * 0.85);
  if (G.RoadEffect < 32) z = i32(z - (32 - G.RoadEffect));
  if (G.PoliceEffect < 1000) z = ftoi(z * (0.9 + (G.PoliceEffect / 10000.1)));
  if (G.FireEffect < 1000) z = ftoi(z * (0.9 + (G.FireEffect / 10000.1)));
  if (G.RValve < -1000) z = ftoi(z * 0.85);
  if (G.CValve < -1000) z = ftoi(z * 0.85);
  if (G.IValve < -1000) z = ftoi(z * 0.85);

  SM = f32(1.0);
  if ((G.CityPop === 0) || (G.deltaCityPop === 0))
    SM = f32(1.0);
  else if (G.deltaCityPop === G.CityPop)
    SM = f32(1.0);
  else if (G.deltaCityPop > 0)
    // gcc emits addss for "+ 1.0" here; identical to double add then round
    SM = f32(f32(f32(G.deltaCityPop) / f32(G.CityPop)) + 1.0);
  else if (G.deltaCityPop < 0)
    SM = f32(0.95 + f32(f32(G.deltaCityPop) / f32(i32(G.CityPop - G.deltaCityPop))));
  z = ftoi(f32(f32(z) * SM));
  z = i32(z - GetFire()); /* dec score for fires */
  z = i32(z - (G.CityTax));

  TM = f32(G.unPwrdZCnt + G.PwrdZCnt); /* dec score for unpowered zones */
  if (TM) SM = f32(f32(G.PwrdZCnt) / TM);
  else SM = f32(1.0);
  z = ftoi(f32(f32(z) * SM));

  if (z > 1000) z = 1000;
  if (z < 0) z = 0;

  G.CityScore = s16(idiv(G.CityScore + z, 2));

  G.deltaCityScore = s16(G.CityScore - OldCityScore);
}

/* comefrom: CityEvaluation */
export function DoVotes(): void {
  let z: number;

  G.CityYes = 0;
  G.CityNo = 0;
  for (z = 0; z < 100; z++) {
    if (Rand(1000) < G.CityScore)
      G.CityYes++;
    else
      G.CityNo++;
  }
}
