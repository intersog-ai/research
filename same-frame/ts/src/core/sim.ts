// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_sim.c (Micropolis, GPLv3). Transliterated; see notes/sim-zone.md
import * as C from './consts';
import { G } from './state';
import { s16, f32, idiv, ftoi } from './cint';
import { sim_rand, sim_srand } from './rand';
import { ChangeCensus, SetGameLevel, doAllGraphs } from './stubs';
import { CityEvaluation, EvalInit } from './eval';
import { DoBudget, drawCurrPercents } from './budget';
import { SendMessages, ClearMes, SendMesAt } from './msg';
import { DoPowerScan, PushPowerStack } from './power';
import { PTLScan, CrimeScan, PopDenScan, FireAnalysis } from './scan';
import { DoDisasters, DoFlood } from './disast';
import { GenerateTrain, GenerateShip, GeneratePlane, GenerateCopter, GetSprite, MakeExplosion, MakeExplosionAt } from './sprite';
import { FindPRoad } from './traf';
import { DoZone, SetZPower } from './zone';

const WX = C.WORLD_Y; // column stride of Map
const TestBounds = (x: number, y: number): boolean => (x >= 0) && (x < C.WORLD_X) && (y >= 0) && (y < C.WORLD_Y);

/* comefrom: doEditWindow scoreDoer doMapInFront graphDoer doNilEvent */
export function SimFrame(): void {
  if (G.SimSpeed === 0)
    return;

  G.Spdcycle = s16(G.Spdcycle + 1);
  if (G.Spdcycle > 1023)
    G.Spdcycle = 0;

  if (G.SimSpeed === 1 && (G.Spdcycle % 5))
    return;

  if (G.SimSpeed === 2 && (G.Spdcycle % 3))
    return;

  G.Fcycle = s16(G.Fcycle + 1);
  if (G.Fcycle > 1023) G.Fcycle = 0;
  Simulate(G.Fcycle & 15);
}

const SpdPwr = [1, 2, 4, 5];
const SpdPtl = [1, 2, 7, 17];
const SpdCri = [1, 1, 8, 18];
const SpdPop = [1, 1, 9, 19];
const SpdFir = [1, 1, 10, 20];

/* comefrom: SimFrame */
export function Simulate(mod16: number): void {
  let x: number;

  x = G.SimSpeed;
  if (x > 3) x = 3;

  switch (mod16) {
    case 0:
      G.Scycle = s16(G.Scycle + 1);
      if (G.Scycle > 1023) G.Scycle = 0; /* this is cosmic */
      if (G.DoInitialEval) {
        G.DoInitialEval = 0;
        CityEvaluation();
      }
      G.CityTime = (G.CityTime + 1) | 0;
      G.AvCityTax = s16(G.AvCityTax + G.CityTax); /* post */
      if (!(G.Scycle & 1)) SetValves();
      ClearCensus();
      break;
    case 1:
      MapScan(0, idiv(1 * C.WORLD_X, 8));
      break;
    case 2:
      MapScan(idiv(1 * C.WORLD_X, 8), idiv(2 * C.WORLD_X, 8));
      break;
    case 3:
      MapScan(idiv(2 * C.WORLD_X, 8), idiv(3 * C.WORLD_X, 8));
      break;
    case 4:
      MapScan(idiv(3 * C.WORLD_X, 8), idiv(4 * C.WORLD_X, 8));
      break;
    case 5:
      MapScan(idiv(4 * C.WORLD_X, 8), idiv(5 * C.WORLD_X, 8));
      break;
    case 6:
      MapScan(idiv(5 * C.WORLD_X, 8), idiv(6 * C.WORLD_X, 8));
      break;
    case 7:
      MapScan(idiv(6 * C.WORLD_X, 8), idiv(7 * C.WORLD_X, 8));
      break;
    case 8:
      MapScan(idiv(7 * C.WORLD_X, 8), C.WORLD_X);
      break;
    case 9:
      if (!(G.CityTime % C.CENSUSRATE)) TakeCensus();
      if (!(G.CityTime % (C.CENSUSRATE * 12))) Take2Census();

      if (!(G.CityTime % C.TAXFREQ)) {
        CollectTax();
        CityEvaluation();
      }
      break;
    case 10:
      if (!(G.Scycle % 5)) DecROGMem();
      DecTrafficMem();
      G.NewMapFlags[C.TDMAP] = 1;
      G.NewMapFlags[C.RDMAP] = 1;
      G.NewMapFlags[C.ALMAP] = 1;
      G.NewMapFlags[C.REMAP] = 1;
      G.NewMapFlags[C.COMAP] = 1;
      G.NewMapFlags[C.INMAP] = 1;
      G.NewMapFlags[C.DYMAP] = 1;
      SendMessages();
      break;
    case 11:
      if (!(G.Scycle % SpdPwr[x])) {
        DoPowerScan();
        G.NewMapFlags[C.PRMAP] = 1;
        G.NewPower = 1; /* post-release change */
      }
      break;
    case 12:
      if (!(G.Scycle % SpdPtl[x])) PTLScan();
      break;
    case 13:
      if (!(G.Scycle % SpdCri[x])) CrimeScan();
      break;
    case 14:
      if (!(G.Scycle % SpdPop[x])) PopDenScan();
      break;
    case 15:
      if (!(G.Scycle % SpdFir[x])) FireAnalysis();
      DoDisasters();
      break;
  }
}

/* comefrom: Simulate */
export function DoSimInit(): void {
  G.Fcycle = 0;
  G.Scycle = 0;

  if (G.InitSimLoad === 2) /* if new city    */
    InitSimMemory();

  if (G.InitSimLoad === 1) /* if city just loaded  */
    SimLoadInit();

  SetValves();
  ClearCensus();
  MapScan(0, C.WORLD_X); /* XXX are you sure ??? */
  DoPowerScan();
  G.NewPower = 1; /* post rel */
  PTLScan();
  CrimeScan();
  PopDenScan();
  FireAnalysis();
  G.NewMap = 1;
  doAllGraphs();
  G.NewGraph = 1;
  G.TotalPop = 1;
  G.DoInitialEval = 1;
}

/* comefrom: SimLoadInit */
export function DoNilPower(): void {
  let x: number, y: number, z: number;

  for (x = 0; x < C.WORLD_X; x++)
    for (y = 0; y < C.WORLD_Y; y++) {
      z = G.Map[x * WX + y];
      if (z & C.ZONEBIT) {
        G.SMapX = x;
        G.SMapY = y;
        G.CChr = z;
        SetZPower(); /* NB: CChr9 is NOT updated here (C behaviour) */
      }
    }
}

/* comefrom: Simulate */
export function DecTrafficMem(): void { /* tends to empty TrfDensity   */
  let x: number, y: number, z: number;

  for (x = 0; x < C.HWLDX; x++)
    for (y = 0; y < C.HWLDY; y++)
      if ((z = G.TrfDensity[x * C.HWLDY + y])) {
        if (z > 24) {
          if (z > 200) G.TrfDensity[x * C.HWLDY + y] = z - 34;
          else G.TrfDensity[x * C.HWLDY + y] = z - 24;
        }
        else G.TrfDensity[x * C.HWLDY + y] = 0;
      }
}

/* comefrom: Simulate */
export function DecROGMem(): void { /* tends to empty RateOGMem   */
  let x: number, y: number, z: number;

  for (x = 0; x < C.SmX; x++)
    for (y = 0; y < C.SmY; y++) {
      const i = x * C.SmY + y;
      z = G.RateOGMem[i];
      if (z === 0) continue;
      if (z > 0) {
        --G.RateOGMem[i];
        if (z > 200) G.RateOGMem[i] = 200; /* prevent overflow */
        continue;
      }
      if (z < 0) {
        ++G.RateOGMem[i];
        if (z < -200) G.RateOGMem[i] = -200;
      }
    }
}

/* comefrom: DoSimInit */
export function InitSimMemory(): void {
  let x: number, z: number;

  z = 0;
  SetCommonInits();
  for (x = 0; x < 240; x++) {
    G.ResHis[x] = z;
    G.ComHis[x] = z;
    G.IndHis[x] = z;
    G.MoneyHis[x] = 128;
    G.CrimeHis[x] = z;
    G.PollutionHis[x] = z;
  }
  G.CrimeRamp = z;
  G.PolluteRamp = z;
  G.TotalPop = z;
  G.RValve = z;
  G.CValve = z;
  G.IValve = z;
  G.ResCap = z;
  G.ComCap = z;
  G.IndCap = z;

  G.EMarket = f32(6.0);
  G.DisasterEvent = 0;
  G.ScoreType = 0;

  /* This clears powermem */
  G.PowerStackNum = z;
  DoPowerScan();
  G.NewPower = 1; /* post rel */

  G.InitSimLoad = 0;
}

const DisTab = [0, 2, 10, 5, 20, 3, 5, 5, 2 * 48];
const ScoreWaitTab = [0, 30 * 48, 5 * 48, 5 * 48, 10 * 48, 5 * 48, 10 * 48, 5 * 48, 10 * 48];

/* comefrom: DoSimInit */
export function SimLoadInit(): void {
  let z: number;

  z = 0;
  G.EMarket = f32(G.MiscHis[1]);
  G.ResPop = G.MiscHis[2];
  G.ComPop = G.MiscHis[3];
  G.IndPop = G.MiscHis[4];
  G.RValve = G.MiscHis[5];
  G.CValve = G.MiscHis[6];
  G.IValve = G.MiscHis[7];
  G.CrimeRamp = G.MiscHis[10];
  G.PolluteRamp = G.MiscHis[11];
  G.LVAverage = G.MiscHis[12];
  G.CrimeAverage = G.MiscHis[13];
  G.PolluteAverage = G.MiscHis[14];
  G.GameLevel = G.MiscHis[15];

  if (G.CityTime < 0) G.CityTime = 0;
  if (!G.EMarket) G.EMarket = f32(4.0);
  if ((G.GameLevel > 2) || (G.GameLevel < 0)) G.GameLevel = 0;
  SetGameLevel(G.GameLevel);

  SetCommonInits();

  G.CityClass = G.MiscHis[16];
  G.CityScore = G.MiscHis[17];

  if ((G.CityClass > 5) || (G.CityClass < 0)) G.CityClass = 0;
  if ((G.CityScore > 999) || (G.CityScore < 1)) G.CityScore = 500;

  G.ResCap = 0;
  G.ComCap = 0;
  G.IndCap = 0;

  G.AvCityTax = s16((G.CityTime % 48) * 7); /* post */

  for (z = 0; z < C.PWRMAPSIZE; z++)
    G.PowerMap[z] = ~0; /* set power Map */
  DoNilPower();

  if (G.ScenarioID > 8) G.ScenarioID = 0;

  if (G.ScenarioID) {
    G.DisasterEvent = G.ScenarioID;
    G.DisasterWait = DisTab[G.DisasterEvent];
    G.ScoreType = G.DisasterEvent;
    G.ScoreWait = ScoreWaitTab[G.DisasterEvent];
  } else {
    G.DisasterEvent = 0;
    G.ScoreType = 0;
  }

  G.RoadEffect = 32;
  G.PoliceEffect = 1000; /*post*/
  G.FireEffect = 1000;
  G.InitSimLoad = 0;
}

/* comefrom: InitSimMemory SimLoadInit */
export function SetCommonInits(): void {
  EvalInit();
  G.RoadEffect = 32;
  G.PoliceEffect = 1000;
  G.FireEffect = 1000;
  G.TaxFlag = 0;
  G.TaxFund = 0;
}

const TaxTable = [
  200, 150, 120, 100, 80, 50, 30, 0, -10, -40, -100,
  -150, -200, -250, -300, -350, -400, -450, -500, -550, -600];

/** float -> short as gcc x86-64 does it (cvttss2si to int32, keep low 16 bits). */
const ftos = (v: number): number => s16(ftoi(v));

/* comefrom: Simulate DoSimInit */
export function SetValves(): void {
  let Employment: number, Migration: number, Births: number, LaborBase: number, IntMarket: number;
  let Rratio: number, Cratio: number, Iratio: number, temp: number;
  let NormResPop: number, PjResPop: number, PjComPop: number, PjIndPop: number;
  let z: number;

  G.MiscHis[1] = ftos(G.EMarket);
  G.MiscHis[2] = G.ResPop;
  G.MiscHis[3] = G.ComPop;
  G.MiscHis[4] = G.IndPop;
  G.MiscHis[5] = G.RValve;
  G.MiscHis[6] = G.CValve;
  G.MiscHis[7] = G.IValve;
  G.MiscHis[10] = G.CrimeRamp;
  G.MiscHis[11] = G.PolluteRamp;
  G.MiscHis[12] = G.LVAverage;
  G.MiscHis[13] = G.CrimeAverage;
  G.MiscHis[14] = G.PolluteAverage;
  G.MiscHis[15] = G.GameLevel;
  G.MiscHis[16] = G.CityClass;
  G.MiscHis[17] = G.CityScore;

  NormResPop = f32(idiv(G.ResPop, 8));           /* int division, then to float */
  G.LastTotalPop = G.TotalPop;
  G.TotalPop = ftos(f32(f32(NormResPop + G.ComPop) + G.IndPop));

  if (NormResPop) Employment = f32((G.ComHis[1] + G.IndHis[1]) / NormResPop);
  else Employment = f32(1);

  Migration = f32(NormResPop * f32(Employment - 1));
  Births = f32(NormResPop * (.02)); /* Birth Rate  (float promoted to double, stored to float) */
  PjResPop = f32(f32(NormResPop + Migration) + Births); /* Projected Res.Pop  */

  if ((temp = f32(G.ComHis[1] + G.IndHis[1]))) LaborBase = f32(G.ResHis[1] / temp);
  else LaborBase = f32(1);
  if (LaborBase > 1.3) LaborBase = f32(1.3);
  if (LaborBase < 0) LaborBase = f32(0); /* LB > 1 - .1  */

  for (z = 0; z < 2; z++)
    temp = f32(G.ResHis[z] + G.ComHis[z] + G.IndHis[z]);
  IntMarket = f32(f32(f32(NormResPop + G.ComPop) + G.IndPop) / 3.7);

  PjComPop = f32(IntMarket * LaborBase);

  z = G.GameLevel; /* New ExtMarket */
  temp = f32(1);
  switch (z) {
    case 0:
      temp = f32(1.2);
      break;
    case 1:
      temp = f32(1.1);
      break;
    case 2:
      temp = f32(.98);
      break;
  }

  PjIndPop = f32(f32(G.IndPop * LaborBase) * temp);
  if (PjIndPop < 5) PjIndPop = f32(5);

  if (NormResPop) Rratio = f32(PjResPop / NormResPop); /* projected -vs- actual */
  else Rratio = f32(1.3);
  if (G.ComPop) Cratio = f32(PjComPop / G.ComPop);
  else Cratio = PjComPop;
  if (G.IndPop) Iratio = f32(PjIndPop / G.IndPop);
  else Iratio = PjIndPop;

  if (Rratio > 2) Rratio = f32(2);
  if (Cratio > 2) Cratio = f32(2);
  if (Iratio > 2) Iratio = f32(2);

  z = s16(G.CityTax + G.GameLevel);
  if (z > 20) z = 20;
  Rratio = f32(f32(f32(Rratio - 1) * 600) + TaxTable[z]); /* global tax/Glevel effects */
  Cratio = f32(f32(f32(Cratio - 1) * 600) + TaxTable[z]);
  Iratio = f32(f32(f32(Iratio - 1) * 600) + TaxTable[z]);

  if (Rratio > 0) /* ratios are velocity changes to valves  */
    if (G.RValve < 2000) G.RValve = ftos(f32(G.RValve + Rratio));
  if (Rratio < 0)
    if (G.RValve > -2000) G.RValve = ftos(f32(G.RValve + Rratio));
  if (Cratio > 0)
    if (G.CValve < 1500) G.CValve = ftos(f32(G.CValve + Cratio));
  if (Cratio < 0)
    if (G.CValve > -1500) G.CValve = ftos(f32(G.CValve + Cratio));
  if (Iratio > 0)
    if (G.IValve < 1500) G.IValve = ftos(f32(G.IValve + Iratio));
  if (Iratio < 0)
    if (G.IValve > -1500) G.IValve = ftos(f32(G.IValve + Iratio));

  if (G.RValve > 2000) G.RValve = 2000;
  if (G.RValve < -2000) G.RValve = -2000;
  if (G.CValve > 1500) G.CValve = 1500;
  if (G.CValve < -1500) G.CValve = -1500;
  if (G.IValve > 1500) G.IValve = 1500;
  if (G.IValve < -1500) G.IValve = -1500;

  if ((G.ResCap) && (G.RValve > 0)) G.RValve = 0; /* Stad, Prt, Airprt  */
  if ((G.ComCap) && (G.CValve > 0)) G.CValve = 0;
  if ((G.IndCap) && (G.IValve > 0)) G.IValve = 0;
  G.ValveFlag = 1;
}

/* comefrom: Simulate DoSimInit */
export function ClearCensus(): void {
  let x: number, y: number, z: number;

  z = 0;
  G.PwrdZCnt = z;
  G.unPwrdZCnt = z;
  G.FirePop = z;
  G.RoadTotal = z;
  G.RailTotal = z;
  G.ResPop = z;
  G.ComPop = z;
  G.IndPop = z;
  G.ResZPop = z;
  G.ComZPop = z;
  G.IndZPop = z;
  G.HospPop = z;
  G.ChurchPop = z;
  G.PolicePop = z;
  G.FireStPop = z;
  G.StadiumPop = z;
  G.CoalPop = z;
  G.NuclearPop = z;
  G.PortPop = z;
  G.APortPop = z;
  G.PowerStackNum = z; /* Reset before Mapscan */
  for (x = 0; x < C.SmX; x++)
    for (y = 0; y < C.SmY; y++) {
      G.FireStMap[x * C.SmY + y] = z;
      G.PoliceMap[x * C.SmY + y] = z;
    }
}

/* comefrom: Simulate */
export function TakeCensus(): void {
  let x: number;

  /* put census#s in Historical Graphs and scroll data  */
  G.ResHisMax = 0;
  G.ComHisMax = 0;
  G.IndHisMax = 0;
  for (x = 118; x >= 0; x--) {
    if ((G.ResHis[x + 1] = G.ResHis[x]) > G.ResHisMax) G.ResHisMax = G.ResHis[x];
    if ((G.ComHis[x + 1] = G.ComHis[x]) > G.ComHisMax) G.ComHisMax = G.ComHis[x];
    if ((G.IndHis[x + 1] = G.IndHis[x]) > G.IndHisMax) G.IndHisMax = G.IndHis[x];
    G.CrimeHis[x + 1] = G.CrimeHis[x];
    G.PollutionHis[x + 1] = G.PollutionHis[x];
    G.MoneyHis[x + 1] = G.MoneyHis[x];
  }

  G.Graph10Max = G.ResHisMax;
  if (G.ComHisMax > G.Graph10Max) G.Graph10Max = G.ComHisMax;
  if (G.IndHisMax > G.Graph10Max) G.Graph10Max = G.IndHisMax;

  G.ResHis[0] = idiv(G.ResPop, 8);
  G.ComHis[0] = G.ComPop;
  G.IndHis[0] = G.IndPop;

  G.CrimeRamp = s16(G.CrimeRamp + idiv(G.CrimeAverage - G.CrimeRamp, 4));
  G.CrimeHis[0] = G.CrimeRamp;

  G.PolluteRamp = s16(G.PolluteRamp + idiv(G.PolluteAverage - G.PolluteRamp, 4));
  G.PollutionHis[0] = G.PolluteRamp;

  x = s16(idiv(G.CashFlow, 20) + 128); /* scale to 0..255  */
  if (x < 0) x = 0;
  if (x > 255) x = 255;

  G.MoneyHis[0] = x;
  if (G.CrimeHis[0] > 255) G.CrimeHis[0] = 255;
  if (G.PollutionHis[0] > 255) G.PollutionHis[0] = 255;

  ChangeCensus(); /* XXX: if 10 year graph view */

  if (G.HospPop < (G.ResPop >> 8)) G.NeedHosp = 1;
  if (G.HospPop > (G.ResPop >> 8)) G.NeedHosp = -1;
  if (G.HospPop === (G.ResPop >> 8)) G.NeedHosp = 0;

  if (G.ChurchPop < (G.ResPop >> 8)) G.NeedChurch = 1;
  if (G.ChurchPop > (G.ResPop >> 8)) G.NeedChurch = -1;
  if (G.ChurchPop === (G.ResPop >> 8)) G.NeedChurch = 0;
}

/* comefrom: Simulate */
export function Take2Census(): void { /* Long Term Graphs */
  let x: number;

  G.Res2HisMax = 0;
  G.Com2HisMax = 0;
  G.Ind2HisMax = 0;
  for (x = 238; x >= 120; x--) {
    if ((G.ResHis[x + 1] = G.ResHis[x]) > G.Res2HisMax) G.Res2HisMax = G.ResHis[x];
    if ((G.ComHis[x + 1] = G.ComHis[x]) > G.Com2HisMax) G.Com2HisMax = G.ComHis[x];
    if ((G.IndHis[x + 1] = G.IndHis[x]) > G.Ind2HisMax) G.Ind2HisMax = G.IndHis[x];
    G.CrimeHis[x + 1] = G.CrimeHis[x];
    G.PollutionHis[x + 1] = G.PollutionHis[x];
    G.MoneyHis[x + 1] = G.MoneyHis[x];
  }
  G.Graph120Max = G.Res2HisMax;
  if (G.Com2HisMax > G.Graph120Max) G.Graph120Max = G.Com2HisMax;
  if (G.Ind2HisMax > G.Graph120Max) G.Graph120Max = G.Ind2HisMax;

  G.ResHis[120] = idiv(G.ResPop, 8);
  G.ComHis[120] = G.ComPop;
  G.IndHis[120] = G.IndPop;
  G.CrimeHis[120] = G.CrimeHis[0];
  G.PollutionHis[120] = G.PollutionHis[0];
  G.MoneyHis[120] = G.MoneyHis[0];
  ChangeCensus(); /* XXX: if 120 year graph view */
}

const RLevels = [f32(0.7), f32(0.9), f32(1.2)];
const FLevels = [f32(1.4), f32(1.2), f32(0.8)];

/* comefrom: Simulate */
export function CollectTax(): void {
  let z: number;

  G.CashFlow = 0;
  if (!G.TaxFlag) { /* if the Tax Port is clear  */
    /* XXX: do something with z */
    z = idiv(G.AvCityTax, 48); /* post */
    void z;
    G.AvCityTax = 0;
    G.PoliceFund = Math.imul(G.PolicePop, 100);
    G.FireFund = Math.imul(G.FireStPop, 100);
    /* int * float -> float, stored to QUAD by truncation */
    G.RoadFund = ftoi(f32(f32((G.RoadTotal + (G.RailTotal * 2)) | 0) * RLevels[G.GameLevel]));
    G.TaxFund = ftoi(f32(f32(Math.imul(idiv(Math.imul(G.TotalPop, G.LVAverage), 120), G.CityTax)) * FLevels[G.GameLevel]));
    if (G.TotalPop) { /* if there are people to tax  */
      G.CashFlow = s16((G.TaxFund - ((G.PoliceFund + G.FireFund + G.RoadFund) | 0)) | 0);

      DoBudget();
    } else {
      G.RoadEffect = 32;
      G.PoliceEffect = 1000;
      G.FireEffect = 1000;
    }
  }
}

export function UpdateFundEffects(): void {
  /* (float/float) is a float; * 32.0 / * 1000.0 promotes to double; (short) truncates the double */
  if (G.RoadFund)
    G.RoadEffect = s16(ftoi(f32(f32(G.RoadSpend) / f32(G.RoadFund)) * 32.0));
  else
    G.RoadEffect = 32;

  if (G.PoliceFund)
    G.PoliceEffect = s16(ftoi(f32(f32(G.PoliceSpend) / f32(G.PoliceFund)) * 1000.0));
  else
    G.PoliceEffect = 1000;

  if (G.FireFund)
    G.FireEffect = s16(ftoi(f32(f32(G.FireSpend) / f32(G.FireFund)) * 1000.0));
  else
    G.FireEffect = 1000;

  drawCurrPercents();
}

/* comefrom: Simulate DoSimInit */
export function MapScan(x1: number, x2: number): void {
  let x: number, y: number;

  for (x = x1; x < x2; x++) {
    for (y = 0; y < C.WORLD_Y; y++) {
      if ((G.CChr = G.Map[x * WX + y])) {
        G.CChr9 = G.CChr & C.LOMASK; /* Mask off status bits  */
        if (G.CChr9 >= C.FLOOD) {
          G.SMapX = x;
          G.SMapY = y;
          if (G.CChr9 < C.ROADBASE) {
            if (G.CChr9 >= C.FIREBASE) {
              G.FirePop = s16(G.FirePop + 1);
              if (!(Rand16() & 3)) DoFire(); /* 1 in 4 times */
              continue;
            }
            if (G.CChr9 < C.RADTILE) DoFlood();
            else DoRadTile();
            continue;
          }

          if (G.NewPower && (G.CChr & C.CONDBIT))
            SetZPower();

          if ((G.CChr9 >= C.ROADBASE) &&
              (G.CChr9 < C.POWERBASE)) {
            DoRoad();
            continue;
          }

          if (G.CChr & C.ZONEBIT) { /* process Zones */
            DoZone();
            continue;
          }

          if ((G.CChr9 >= C.RAILBASE) &&
              (G.CChr9 < C.RESBASE)) {
            DoRail();
            continue;
          }
          if ((G.CChr9 >= C.SOMETINYEXP) &&
              (G.CChr9 <= C.LASTTINYEXP)) /* clear AniRubble */
            G.Map[x * WX + y] = C.RUBBLE + (Rand16() & 3) + C.BULLBIT;
        }
      }
    }
  }
}

/* comefrom: MapScan */
export function DoRail(): void {
  G.RailTotal = s16(G.RailTotal + 1);
  GenerateTrain(G.SMapX, G.SMapY);
  if (G.RoadEffect < 30) /* Deteriorating  Rail  */
    if (!(Rand16() & 511))
      if (!(G.CChr & C.CONDBIT))
        if (G.RoadEffect < (Rand16() & 31)) {
          if (G.CChr9 < (C.RAILBASE + 2))
            G.Map[G.SMapX * WX + G.SMapY] = C.RIVER;
          else
            G.Map[G.SMapX * WX + G.SMapY] = C.RUBBLE + (Rand16() & 3) + C.BULLBIT;
          return;
        }
}

/* comefrom: MapScan */
export function DoRadTile(): void {
  if (!(Rand16() & 4095)) G.Map[G.SMapX * WX + G.SMapY] = 0; /* Radioactive decay */
}

const DenTab = [C.ROADBASE, C.LTRFBASE, C.HTRFBASE];

/* comefrom: MapScan */
export function DoRoad(): void {
  let Density: number, tden: number, z: number;

  G.RoadTotal = s16(G.RoadTotal + 1);
  /*  GenerateBus(SMapX, SMapY); */
  if (G.RoadEffect < 30) /* Deteriorating Roads */
    if (!(Rand16() & 511))
      if (!(G.CChr & C.CONDBIT))
        if (G.RoadEffect < (Rand16() & 31)) {
          if (((G.CChr9 & 15) < 2) || ((G.CChr9 & 15) === 15))
            G.Map[G.SMapX * WX + G.SMapY] = C.RIVER;
          else
            G.Map[G.SMapX * WX + G.SMapY] = C.RUBBLE + (Rand16() & 3) + C.BULLBIT;
          return;
        }

  if (!(G.CChr & C.BURNBIT)) { /* If Bridge */
    G.RoadTotal = s16(G.RoadTotal + 4);
    if (DoBridge()) return;
  }
  if (G.CChr9 < C.LTRFBASE) tden = 0;
  else if (G.CChr9 < C.HTRFBASE) tden = 1;
  else {
    G.RoadTotal = s16(G.RoadTotal + 1);
    tden = 2;
  }

  Density = (G.TrfDensity[(G.SMapX >> 1) * C.HWLDY + (G.SMapY >> 1)]) >> 6; /* Set Traf Density  */
  if (Density > 1) Density--;
  if (tden !== Density) { /* tden 0..2   */
    z = s16(((G.CChr9 - C.ROADBASE) & 15) + DenTab[Density]);
    z = s16(z + (G.CChr & (C.ALLBITS - C.ANIMBIT)));
    if (Density) z = s16(z + C.ANIMBIT);
    G.Map[G.SMapX * WX + G.SMapY] = z;
  }
}

const HDx = [-2, 2, -2, -1, 0, 1, 2];
const HDy = [-1, -1, 0, 0, 0, 0, 0];
const HBRTAB = [
  C.HBRDG1 | C.BULLBIT, C.HBRDG3 | C.BULLBIT, C.HBRDG0 | C.BULLBIT,
  C.RIVER, C.BRWH | C.BULLBIT, C.RIVER, C.HBRDG2 | C.BULLBIT];
const HBRTAB2 = [
  C.RIVER, C.RIVER, C.HBRIDGE | C.BULLBIT, C.HBRIDGE | C.BULLBIT, C.HBRIDGE | C.BULLBIT,
  C.HBRIDGE | C.BULLBIT, C.HBRIDGE | C.BULLBIT];
const VDx = [0, 1, 0, 0, 0, 0, 1];
const VDy = [-2, -2, -1, 0, 1, 2, 2];
const VBRTAB = [
  C.VBRDG0 | C.BULLBIT, C.VBRDG1 | C.BULLBIT, C.RIVER, C.BRWV | C.BULLBIT,
  C.RIVER, C.VBRDG2 | C.BULLBIT, C.VBRDG3 | C.BULLBIT];
const VBRTAB2 = [
  C.VBRIDGE | C.BULLBIT, C.RIVER, C.VBRIDGE | C.BULLBIT, C.VBRIDGE | C.BULLBIT,
  C.VBRIDGE | C.BULLBIT, C.VBRIDGE | C.BULLBIT, C.RIVER];

/* comefrom: MapScan */
export function DoBridge(): number {
  let z: number, x: number, y: number, MPtem: number;

  if (G.CChr9 === C.BRWV) { /*  Vertical bridge close */
    if ((!(Rand16() & 3)) &&
        (GetBoatDis() > 340))
      for (z = 0; z < 7; z++) { /* Close  */
        x = G.SMapX + VDx[z];
        y = G.SMapY + VDy[z];
        if (TestBounds(x, y))
          if ((G.Map[x * WX + y] & C.LOMASK) === (VBRTAB[z] & C.LOMASK))
            G.Map[x * WX + y] = VBRTAB2[z];
      }
    return 1;
  }
  if (G.CChr9 === C.BRWH) { /*  Horizontal bridge close  */
    if ((!(Rand16() & 3)) &&
        (GetBoatDis() > 340))
      for (z = 0; z < 7; z++) { /* Close  */
        x = G.SMapX + HDx[z];
        y = G.SMapY + HDy[z];
        if (TestBounds(x, y))
          if ((G.Map[x * WX + y] & C.LOMASK) === (HBRTAB[z] & C.LOMASK))
            G.Map[x * WX + y] = HBRTAB2[z];
      }
    return 1;
  }

  if ((GetBoatDis() < 300) || (!(Rand16() & 7))) {
    if (G.CChr9 & 1) {
      if (G.SMapX < (C.WORLD_X - 1))
        if (G.Map[(G.SMapX + 1) * WX + G.SMapY] === C.CHANNEL) { /* Vertical open */
          for (z = 0; z < 7; z++) {
            x = G.SMapX + VDx[z];
            y = G.SMapY + VDy[z];
            if (TestBounds(x, y)) {
              MPtem = G.Map[x * WX + y];
              if ((MPtem === C.CHANNEL) ||
                  ((MPtem & 15) === (VBRTAB2[z] & 15)))
                G.Map[x * WX + y] = VBRTAB[z];
            }
          }
          return 1;
        }
      return 0;
    } else {
      if (G.SMapY > 0)
        if (G.Map[G.SMapX * WX + (G.SMapY - 1)] === C.CHANNEL) { /* Horizontal open  */
          for (z = 0; z < 7; z++) {
            x = G.SMapX + HDx[z];
            y = G.SMapY + HDy[z];
            if (TestBounds(x, y)) {
              MPtem = G.Map[x * WX + y];
              if (((MPtem & 15) === (HBRTAB2[z] & 15)) ||
                  (MPtem === C.CHANNEL))
                G.Map[x * WX + y] = HBRTAB[z];
            }
          }
          return 1;
        }
      return 0;
    }
  }
  return 0;
}

export function GetBoatDis(): number {
  let dist: number, mx: number, my: number, dx: number, dy: number;

  dist = 99999;
  mx = (G.SMapX << 4) + 8;
  my = (G.SMapY << 4) + 8;

  for (let sprite = G.spriteList; sprite !== null; sprite = sprite.next) {
    if ((sprite.type === C.SHI) &&
        (sprite.frame !== 0)) {
      if ((dx = sprite.x + sprite.x_hot - mx) < 0) dx = -dx;
      if ((dy = sprite.y + sprite.y_hot - my) < 0) dy = -dy;
      dx += dy;
      if (dx < dist) dist = dx;
    }
  }
  return dist;
}

const FDX = [-1, 0, 1, 0];
const FDY = [0, -1, 0, 1];

/* comefrom: MapScan */
export function DoFire(): void {
  let z: number, Xtem: number, Ytem: number, Rate: number, c: number;

  for (z = 0; z < 4; z++) {
    if (!(Rand16() & 7)) {
      Xtem = s16(G.SMapX + FDX[z]);
      Ytem = s16(G.SMapY + FDY[z]);
      if (TestBounds(Xtem, Ytem)) {
        c = G.Map[Xtem * WX + Ytem];
        if (c & C.BURNBIT) {
          if (c & C.ZONEBIT) {
            FireZone(Xtem, Ytem, c);
            if ((c & C.LOMASK) > C.IZB) { /*  Explode  */
              MakeExplosionAt((Xtem << 4) + 8, (Ytem << 4) + 8);
            }
          }
          G.Map[Xtem * WX + Ytem] = C.FIRE + (Rand16() & 3) + C.ANIMBIT;
        }
      }
    }
  }
  z = G.FireRate[(G.SMapX >> 3) * C.SmY + (G.SMapY >> 3)];
  Rate = 10;
  if (z) {
    Rate = 3;
    if (z > 20) Rate = 2;
    if (z > 100) Rate = 1;
  }
  if (!Rand(Rate))
    G.Map[G.SMapX * WX + G.SMapY] = C.RUBBLE + (Rand16() & 3) + C.BULLBIT;
}

/* comefrom: DoFire MakeFlood */
export function FireZone(Xloc: number, Yloc: number, ch: number): void {
  let Xtem: number, Ytem: number;
  let x: number, y: number, XYmax: number;

  G.RateOGMem[(Xloc >> 3) * C.SmY + (Yloc >> 3)] -= 20;

  ch = ch & C.LOMASK;
  if (ch < C.PORTBASE)
    XYmax = 2;
  else
    if (ch === C.AIRPORT)
      XYmax = 5;
    else
      XYmax = 4;

  for (x = -1; x < XYmax; x++)
    for (y = -1; y < XYmax; y++) {
      Xtem = s16(Xloc + x);
      Ytem = s16(Yloc + y);
      if ((Xtem < 0) || (Xtem > (C.WORLD_X - 1)) ||
          (Ytem < 0) || (Ytem > (C.WORLD_Y - 1)))
        continue;
      if (s16(G.Map[Xtem * WX + Ytem] & C.LOMASK) >= C.ROADBASE) /* post release */
        G.Map[Xtem * WX + Ytem] |= C.BULLBIT;
    }
}

/* comefrom: DoSPZone DoHospChur */
export function RepairZone(ZCent: number, zsize: number): void {
  let cnt: number;
  let x: number, y: number, ThCh: number;

  zsize = s16(zsize - 1);
  cnt = 0;
  for (y = -1; y < zsize; y++)
    for (x = -1; x < zsize; x++) {
      const xx = G.SMapX + x;
      const yy = G.SMapY + y;
      cnt = s16(cnt + 1);
      if (TestBounds(xx, yy)) {
        ThCh = G.Map[xx * WX + yy];
        if (ThCh & C.ZONEBIT) continue;
        if (ThCh & C.ANIMBIT) continue;
        ThCh = ThCh & C.LOMASK;
        if ((ThCh < C.RUBBLE) || (ThCh >= C.ROADBASE)) {
          G.Map[xx * WX + yy] = ZCent - 3 - zsize + cnt + C.CONDBIT + C.BURNBIT;
        }
      }
    }
}

const MltdwnTab = [30000, 20000, 10000]; /* simadj */

/* comefrom: DoZone */
export function DoSPZone(PwrOn: number): void {
  let z: number;

  switch (G.CChr9) {

    case C.POWERPLANT:
      G.CoalPop = s16(G.CoalPop + 1);
      if (!(G.CityTime & 7))
        RepairZone(C.POWERPLANT, 4); /* post */
      PushPowerStack();
      CoalSmoke(G.SMapX, G.SMapY);
      return;

    case C.NUCLEAR:
      if (!G.NoDisasters && !Rand(MltdwnTab[G.GameLevel])) {
        DoMeltdown(G.SMapX, G.SMapY);
        return;
      }
      G.NuclearPop = s16(G.NuclearPop + 1);
      if (!(G.CityTime & 7))
        RepairZone(C.NUCLEAR, 4); /* post */
      PushPowerStack();
      return;

    case C.FIRESTATION:
      G.FireStPop = s16(G.FireStPop + 1);
      if (!(G.CityTime & 7))
        RepairZone(C.FIRESTATION, 3); /* post */

      if (PwrOn)
        z = G.FireEffect; /* if powered get effect  */
      else
        z = G.FireEffect >> 1; /* from the funding ratio  */

      if (!FindPRoad())
        z = z >> 1; /* post FD's need roads  */

      G.FireStMap[(G.SMapX >> 3) * C.SmY + (G.SMapY >> 3)] += z;
      return;

    case C.POLICESTATION:
      G.PolicePop = s16(G.PolicePop + 1);
      if (!(G.CityTime & 7))
        RepairZone(C.POLICESTATION, 3); /* post */

      if (PwrOn)
        z = G.PoliceEffect;
      else
        z = G.PoliceEffect >> 1;

      if (!FindPRoad())
        z = z >> 1; /* post PD's need roads */

      G.PoliceMap[(G.SMapX >> 3) * C.SmY + (G.SMapY >> 3)] += z;
      return;

    case C.STADIUM:
      G.StadiumPop = s16(G.StadiumPop + 1);
      if (!(G.CityTime & 15))
        RepairZone(C.STADIUM, 4);
      if (PwrOn)
        if (!((G.CityTime + G.SMapX + G.SMapY) & 31)) { /* post release */
          DrawStadium(C.FULLSTADIUM);
          G.Map[(G.SMapX + 1) * WX + G.SMapY] = C.FOOTBALLGAME1 + C.ANIMBIT;
          G.Map[(G.SMapX + 1) * WX + (G.SMapY + 1)] = C.FOOTBALLGAME2 + C.ANIMBIT;
        }
      return;

    case C.FULLSTADIUM:
      G.StadiumPop = s16(G.StadiumPop + 1);
      if (!((G.CityTime + G.SMapX + G.SMapY) & 7)) /* post release */
        DrawStadium(C.STADIUM);
      return;

    case C.AIRPORT:
      G.APortPop = s16(G.APortPop + 1);
      if (!(G.CityTime & 7))
        RepairZone(C.AIRPORT, 6);

      /* NB: SMapY-1 may be -1; flat index then aliases the previous column's last row, as in C */
      if (PwrOn) { /* post */
        if ((G.Map[(G.SMapX + 1) * WX + (G.SMapY - 1)] & C.LOMASK) === C.RADAR)
          G.Map[(G.SMapX + 1) * WX + (G.SMapY - 1)] = C.RADAR + C.ANIMBIT + C.CONDBIT + C.BURNBIT;
      } else
        G.Map[(G.SMapX + 1) * WX + (G.SMapY - 1)] = C.RADAR + C.CONDBIT + C.BURNBIT;

      if (PwrOn)
        DoAirport();
      return;

    case C.PORT:
      G.PortPop = s16(G.PortPop + 1);
      if ((G.CityTime & 15) === 0) {
        RepairZone(C.PORT, 4);
      }
      if (PwrOn &&
          (GetSprite(C.SHI) === null)) {
        GenerateShip();
      }
      return;
  }
}

/* comefrom: DoSPZone */
export function DrawStadium(z: number): void {
  let x: number, y: number;

  z = z - 5;
  for (y = (G.SMapY - 1); y < (G.SMapY + 3); y++)
    for (x = (G.SMapX - 1); x < (G.SMapX + 3); x++)
      G.Map[x * WX + y] = (z++) | C.BNCNBIT;
  G.Map[G.SMapX * WX + G.SMapY] |= C.ZONEBIT | C.PWRBIT;
}

/* comefrom: DoSPZone */
export function DoAirport(): void {
  if (!(Rand(5))) {
    GeneratePlane(G.SMapX, G.SMapY);
    return;
  }
  if (!(Rand(12)))
    GenerateCopter(G.SMapX, G.SMapY);
}

const SmTb = [C.COALSMOKE1, C.COALSMOKE2, C.COALSMOKE3, C.COALSMOKE4];
const Sdx = [1, 2, 1, 2];
const Sdy = [-1, -1, 0, 0];

/* comefrom: DoSPZone */
export function CoalSmoke(mx: number, my: number): void {
  let x: number;

  for (x = 0; x < 4; x++)
    G.Map[(mx + Sdx[x]) * WX + (my + Sdy[x])] =
      SmTb[x] | C.ANIMBIT | C.CONDBIT | C.PWRBIT | C.BURNBIT;
}

/* comefrom: DoSPZone MakeMeltdown */
export function DoMeltdown(SX: number, SY: number): void {
  let x: number, y: number, z: number, t: number;

  G.MeltX = s16(SX); G.MeltY = s16(SY);

  MakeExplosion(SX - 1, SY - 1);
  MakeExplosion(SX - 1, SY + 2);
  MakeExplosion(SX + 2, SY - 1);
  MakeExplosion(SX + 2, SY + 2);

  for (x = (SX - 1); x < (SX + 3); x++)
    for (y = (SY - 1); y < (SY + 3); y++)
      G.Map[x * WX + y] = C.FIRE + (Rand16() & 3) + C.ANIMBIT;

  for (z = 0; z < 200; z++) {
    x = SX - 20 + Rand(40);
    y = SY - 15 + Rand(30);
    if ((x < 0) || (x >= C.WORLD_X) ||
        (y < 0) || (y >= C.WORLD_Y))
      continue;
    t = G.Map[x * WX + y];
    if (t & C.ZONEBIT)
      continue;
    if ((t & C.BURNBIT) || (t === 0))
      G.Map[x * WX + y] = C.RADTILE;
  }

  ClearMes();
  SendMesAt(-43, SX, SY);
}

const RANDOM_RANGE = 0xffff;

export function Rand(range: number): number {
  let maxMultiple: number, rnum: number;

  range = s16(range + 1);
  maxMultiple = idiv(RANDOM_RANGE, range);
  maxMultiple = Math.imul(maxMultiple, range);
  while ((rnum = Rand16()) >= maxMultiple)
    continue;
  return s16(rnum % range);
}

export function Rand16(): number {
  return sim_rand();
}

export function Rand16Signed(): number {
  let i = sim_rand();

  if (i > 32767) {
    i = 32767 - i;
  }
  return i;
}

/* RandomlySeedRand lives in stubs.ts (pinned seed); not defined here. */

export function SeedRand(seed: number): void {
  sim_srand(seed);
}
