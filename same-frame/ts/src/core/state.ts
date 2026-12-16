// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Shared simulation state: every file-scope global of the C sources, one object.
// Arrays are flat typed arrays; a C 2D array a[X][Y] maps to a[x*Y + y] (same memory order as C).
import * as C from './consts';
export interface Sprite { next: Sprite|null; name: string; type: number; frame: number; x: number; y: number; width: number; height: number; x_offset: number; y_offset: number; x_hot: number; y_hot: number; orig_x: number; orig_y: number; dest_x: number; dest_y: number; count: number; sound_count: number; dir: number; new_dir: number; step: number; flag: number; control: number; turn: number; accel: number; speed: number; }
export const G = {
  SMapX: 0, // s_alloc.c short
  SMapY: 0, // s_alloc.c short
  CChr: 0, // s_alloc.c short
  CChr9: 0, // s_alloc.c short
  RoadTotal: 0, // s_alloc.c short
  RailTotal: 0, // s_alloc.c short
  FirePop: 0, // s_alloc.c short
  ResPop: 0, // s_alloc.c short
  ComPop: 0, // s_alloc.c short
  IndPop: 0, // s_alloc.c short
  TotalPop: 0, // s_alloc.c short
  LastTotalPop: 0, // s_alloc.c short
  ResZPop: 0, // s_alloc.c short
  ComZPop: 0, // s_alloc.c short
  IndZPop: 0, // s_alloc.c short
  TotalZPop: 0, // s_alloc.c short
  HospPop: 0, // s_alloc.c short
  ChurchPop: 0, // s_alloc.c short
  StadiumPop: 0, // s_alloc.c short
  PolicePop: 0, // s_alloc.c short
  FireStPop: 0, // s_alloc.c short
  CoalPop: 0, // s_alloc.c short
  NuclearPop: 0, // s_alloc.c short
  PortPop: 0, // s_alloc.c short
  APortPop: 0, // s_alloc.c short
  NeedHosp: 0, // s_alloc.c short
  NeedChurch: 0, // s_alloc.c short
  CrimeAverage: 0, // s_alloc.c short
  PolluteAverage: 0, // s_alloc.c short
  LVAverage: 0, // s_alloc.c short
  CityTime: 0, // s_alloc.c QUAD
  StartingYear: 0, // s_alloc.c short
  Map: new Int16Array(C.WORLD_X*C.WORLD_Y), // s_alloc.c
  ResHisMax: 0, // s_alloc.c short
  Res2HisMax: 0, // s_alloc.c short
  ComHisMax: 0, // s_alloc.c short
  Com2HisMax: 0, // s_alloc.c short
  IndHisMax: 0, // s_alloc.c short
  Ind2HisMax: 0, // s_alloc.c short
  CensusChanged: 0, // s_alloc.c short
  MessagePort: 0, // s_alloc.c short
  MesX: 0, // s_alloc.c short
  MesY: 0, // s_alloc.c short
  RoadSpend: 0, // s_alloc.c QUAD
  PoliceSpend: 0, // s_alloc.c QUAD
  FireSpend: 0, // s_alloc.c QUAD
  RoadFund: 0, // s_alloc.c QUAD
  PoliceFund: 0, // s_alloc.c QUAD
  FireFund: 0, // s_alloc.c QUAD
  RoadEffect: 0, // s_alloc.c short
  PoliceEffect: 0, // s_alloc.c short
  FireEffect: 0, // s_alloc.c short
  TaxFund: 0, // s_alloc.c QUAD
  CityTax: 0, // s_alloc.c short
  TaxFlag: 0, // s_alloc.c short
  tileSynch: 0x01, // s_alloc.c unsigned char
  PopDensity: new Uint8Array(C.HWLDX*C.HWLDY), // s_alloc.c
  TrfDensity: new Uint8Array(C.HWLDX*C.HWLDY), // s_alloc.c
  PollutionMem: new Uint8Array(C.HWLDX*C.HWLDY), // s_alloc.c
  LandValueMem: new Uint8Array(C.HWLDX*C.HWLDY), // s_alloc.c
  CrimeMem: new Uint8Array(C.HWLDX*C.HWLDY), // s_alloc.c
  tem: new Uint8Array(C.HWLDX*C.HWLDY), // s_alloc.c
  tem2: new Uint8Array(C.HWLDX*C.HWLDY), // s_alloc.c
  TerrainMem: new Uint8Array(C.QWX*C.QWY), // s_alloc.c
  Qtem: new Uint8Array(C.QWX*C.QWY), // s_alloc.c
  RateOGMem: new Int16Array((C.SmX)*(C.SmY)), // s_alloc.c short[SmX][SmY]
  FireStMap: new Int16Array((C.SmX)*(C.SmY)), // s_alloc.c short[SmX][SmY]
  PoliceMap: new Int16Array((C.SmX)*(C.SmY)), // s_alloc.c short[SmX][SmY]
  PoliceMapEffect: new Int16Array((C.SmX)*(C.SmY)), // s_alloc.c short[SmX][SmY]
  FireRate: new Int16Array((C.SmX)*(C.SmY)), // s_alloc.c short[SmX][SmY]
  ComRate: new Int16Array((C.SmX)*(C.SmY)), // s_alloc.c short[SmX][SmY]
  STem: new Int16Array((C.SmX)*(C.SmY)), // s_alloc.c short[SmX][SmY]
  ResHis: new Int16Array(240), // s_alloc.c
  ComHis: new Int16Array(240), // s_alloc.c
  IndHis: new Int16Array(240), // s_alloc.c
  MoneyHis: new Int16Array(240), // s_alloc.c
  PollutionHis: new Int16Array(240), // s_alloc.c
  CrimeHis: new Int16Array(240), // s_alloc.c
  MiscHis: new Int16Array(120), // s_alloc.c
  PowerMap: new Int16Array(850), // s_alloc.c
  ShakeNow: 0, // s_disast.c short
  FloodCnt: 0, // s_disast.c short
  FloodX: 0, // s_disast.c short
  FloodY: 0, // s_disast.c short
  EvalValid: 0, // s_eval.c short
  CityYes: 0, // s_eval.c short
  CityNo: 0, // s_eval.c short
  ProblemTable: new Int16Array((C.PROBNUM)), // s_eval.c short[PROBNUM]
  ProblemTaken: new Int16Array((C.PROBNUM)), // s_eval.c short[PROBNUM]
  ProblemVotes: new Int16Array((C.PROBNUM)), // s_eval.c short[PROBNUM]
  ProblemOrder: new Int16Array((4)), // s_eval.c short[4]
  CityPop: 0, // s_eval.c QUAD
  deltaCityPop: 0, // s_eval.c QUAD
  CityAssValue: 0, // s_eval.c QUAD
  CityClass: 0, // s_eval.c short
  CityScore: 0, // s_eval.c short
  deltaCityScore: 0, // s_eval.c short
  AverageCityScore: 0, // s_eval.c short
  TrafficAverage: 0, // s_eval.c short
  XStart: 0, // s_gen.c short
  YStart: 0, // s_gen.c short
  MapX: 0, // s_gen.c short
  MapY: 0, // s_gen.c short
  Dir: 0, // s_gen.c short
  LastDir: 0, // s_gen.c short
  TreeLevel: -1, // s_gen.c int
  LakeLevel: -1, // s_gen.c int
  CurveLevel: -1, // s_gen.c int
  CreateIsland: -1, // s_gen.c int
  LastCityPop: 0, // s_msg.c QUAD
  LastCategory: 0, // s_msg.c short
  LastPicNum: 0, // s_msg.c short
  autoGo: 0, // s_msg.c short
  HaveLastMessage: 0, // s_msg.c short
  LastMessage: '' as string, // s_msg.c char[]
  PowerStackNum: 0, // s_power.c int
  PowerStackX: new Int8Array((C.PWRSTKSIZE)), // s_power.c char[PWRSTKSIZE]
  PowerStackY: new Int8Array((C.PWRSTKSIZE)), // s_power.c char[PWRSTKSIZE]
  MaxPower: 0, // s_power.c QUAD
  NumPower: 0, // s_power.c QUAD
  NewMap: 0, // s_scan.c short
  NewMapFlags: new Int16Array((C.NMAPS)), // s_scan.c short[NMAPS]
  CCx: 0, // s_scan.c short
  CCy: 0, // s_scan.c short
  CCx2: 0, // s_scan.c short
  CCy2: 0, // s_scan.c short
  PolMaxX: 0, // s_scan.c short
  PolMaxY: 0, // s_scan.c short
  CrimeMaxX: 0, // s_scan.c short
  CrimeMaxY: 0, // s_scan.c short
  DonDither: 0, // s_scan.c QUAD
  ValveFlag: 0, // s_sim.c short
  CrimeRamp: 0, // s_sim.c short
  PolluteRamp: 0, // s_sim.c short
  RValve: 0, // s_sim.c short
  CValve: 0, // s_sim.c short
  IValve: 0, // s_sim.c short
  ResCap: 0, // s_sim.c short
  ComCap: 0, // s_sim.c short
  IndCap: 0, // s_sim.c short
  CashFlow: 0, // s_sim.c short
  EMarket: 4, // s_sim.c float
  DisasterEvent: 0, // s_sim.c short
  DisasterWait: 0, // s_sim.c short
  ScoreType: 0, // s_sim.c short
  ScoreWait: 0, // s_sim.c short
  PwrdZCnt: 0, // s_sim.c short
  unPwrdZCnt: 0, // s_sim.c short
  NewPower: 0, // s_sim.c short
  AvCityTax: 0, // s_sim.c short
  Scycle: 0, // s_sim.c short
  Fcycle: 0, // s_sim.c short
  Spdcycle: 0, // s_sim.c short
  DoInitialEval: 0, // s_sim.c short
  MeltX: 0, // s_sim.c short
  MeltY: 0, // s_sim.c short
  PosStackN: 0, // s_traf.c short
  SMapXStack: new Int16Array((C.MAXDIS+1)), // s_traf.c short[MAXDIS+1]
  SMapYStack: new Int16Array((C.MAXDIS+1)), // s_traf.c short[MAXDIS+1]
  LDir: 0, // s_traf.c short
  Zsource: 0, // s_traf.c short
  TrafMaxX: 0, // s_traf.c short
  TrafMaxY: 0, // s_traf.c short
  specialBase: C.CHURCH, // w_tool.c short
  OverRide: 0, // w_tool.c int
  Expensive: 1000, // w_tool.c int
  Players: 1, // w_tool.c int
  Votes: 0, // w_tool.c int
  PendingTool: -1, // w_tool.c int
  PendingX: 0, // w_tool.c int
  PendingY: 0, // w_tool.c int
  CrashX: 0, // w_sprite.c short
  CrashY: 0, // w_sprite.c short
  absDist: 0, // w_sprite.c int
  Cycle: 0, // w_sprite.c short
  GlobalSprites: new Array<Sprite|null>(C.OBJN).fill(null), // w_sprite.c
  FreeSprites: null as Sprite|null, // w_sprite.c
  roadPercent: 0, // w_budget.c float
  policePercent: 0, // w_budget.c float
  firePercent: 0, // w_budget.c float
  roadValue: 0, // w_budget.c QUAD
  policeValue: 0, // w_budget.c QUAD
  fireValue: 0, // w_budget.c QUAD
  roadMaxValue: 0, // w_budget.c QUAD
  policeMaxValue: 0, // w_budget.c QUAD
  fireMaxValue: 0, // w_budget.c QUAD
  MustDrawCurrPercents: 0, // w_budget.c int
  MustDrawBudgetWindow: 0, // w_budget.c int
  TotalFunds: 0, // w_stubs.c QUAD
  PunishCnt: 0, // w_stubs.c short
  autoBulldoze: 0, // w_stubs.c short
  autoBudget: 0, // w_stubs.c short
  LastMesTime: 0, // w_stubs.c QUAD
  GameLevel: 0, // w_stubs.c short
  InitSimLoad: 0, // w_stubs.c short
  ScenarioID: 0, // w_stubs.c short
  SimSpeed: 0, // w_stubs.c short
  SimMetaSpeed: 0, // w_stubs.c short
  UserSoundOn: 0, // w_stubs.c short
  CityName: '' as string, // w_stubs.c char*
  NoDisasters: 0, // w_stubs.c short
  MesNum: 0, // w_stubs.c short
  EvalChanged: 0, // w_stubs.c short
  flagBlink: 0, // w_stubs.c short
  // headless stubs / sim.c globals
  Graph10Max: 0,
  Graph120Max: 0,
  MustUpdateOptions: 0,
  NewGraph: 0,
  UpdateDelayed: 0,
  sim_skip: 0,
  sim_skips: 0,
  sim_paused: 0,
  sim_paused_speed: 0,
  DoAnimation: 0,
  PinnedSeed: 0,
  HistoryInitialized: 0,
  LastR: 0, LastC: 0, LastI: 0, LastCityMonth: 0, LastCityTime: 0, LastCityYear: 0, LastFunds: 0,
  sprites: 0, // sim->sprites
  spriteList: null as Sprite|null, // sim->sprite (linked list head)
  rngNext: 1, // rand.c static `next`, unsigned 32-bit
};
export type State = typeof G;
