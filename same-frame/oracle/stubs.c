/* Headless stubs for Micropolis sim core (oracle build). UI, Tcl and X calls are no-ops. */
#include "sim.h"
char *CityFileName = NULL;
short Graph10Max, Graph120Max;
QUAD LastR, LastC, LastI, LastCityMonth, LastCityTime, LastCityYear, LastFunds;
short MustUpdateOptions; short NewGraph; char *ResourceDir = "res";
int Startup = 0; char *StartupName = NULL; int UpdateDelayed = 0; int heat_steps = 0;
Sim *sim = NULL; int sim_paused = 0, sim_paused_speed = 3, sim_skip = 0, sim_skips = 0;
struct timeval start_time; Tcl_Interp *tk_mainInterp = NULL;
int DoAnimation = 0;
int Eval(char *s){ return 0; }
int Kick(void){ return 0; }
int MakeSound(char *a, char *b){ return 0; }
int MakeSoundOn(void *v, char *a, char *b){ return 0; }
int DoEarthQuake(void){ return 0; }
int DoNewGame(void){ return 0; }
int DoUpdateHeads(void){ return 0; }
int UpdateFunds(void){ return 0; }
int ChangeEval(void){ EvalChanged = 1; return 0; }
int ChangeCensus(void){ CensusChanged = 1; return 0; }
int EventuallyRedrawView(void *v){ return 0; }
int InvalidateEditors(void){ return 0; }
int InvalidateMaps(void){ return 0; }
int ResetLastKeys(void){ return 0; }
int Pause(void){ return 0; }
int doAllGraphs(void){ return 0; }
int ViewToPixelCoords(void *v, int x, int y, int *ox, int *oy){ *ox=x; *oy=y; return 0; }
void *NewInk(void){ return calloc(1,4096); } int FreeInk(void *i){ return 0; }
int StartInk(void *i, int x, int y){ return 0; } int AddInk(void *i, int x, int y){ return 0; }
int sim_exit(int v){ exit(v); }
int makeDollarDecimalStr(char *num, char *out){ strcpy(out, num); return 0; }
int GetIndString(char *str, int id, short num){ sprintf(str, "#%d.%d", id, num); return 0; }
int setSpeed(short s){ if(s<0)s=0; if(s>3)s=3; SimMetaSpeed=s; SimSpeed=s; return 0; }
int setSkips(int k){ sim_skips=k; sim_skip=0; return 0; }
int SetGameLevel(short l){ GameLevel=l; return 0; }
int setAnyCityName(char *n){ CityName=n; return 0; }
int setCityName(char *n){ setAnyCityName(n); return 0; }
int InitGraphMax(void){ int x;
  ResHisMax=ComHisMax=IndHisMax=0;
  for(x=118;x>=0;x--){ if(ResHis[x]>ResHisMax)ResHisMax=ResHis[x]; if(ComHis[x]>ComHisMax)ComHisMax=ComHis[x]; if(IndHis[x]>IndHisMax)IndHisMax=IndHis[x];
    if(ResHis[x]<0)ResHis[x]=0; if(ComHis[x]<0)ComHis[x]=0; if(IndHis[x]<0)IndHis[x]=0; }
  Graph10Max=ResHisMax; if(ComHisMax>Graph10Max)Graph10Max=ComHisMax; if(IndHisMax>Graph10Max)Graph10Max=IndHisMax;
  Res2HisMax=Com2HisMax=Ind2HisMax=0;
  for(x=238;x>=120;x--){ if(ResHis[x]>Res2HisMax)Res2HisMax=ResHis[x]; if(ComHis[x]>Com2HisMax)Com2HisMax=ComHis[x]; if(IndHis[x]>Ind2HisMax)Ind2HisMax=IndHis[x];
    if(ResHis[x]<0)ResHis[x]=0; if(ComHis[x]<0)ComHis[x]=0; if(IndHis[x]<0)IndHis[x]=0; }
  Graph120Max=Res2HisMax; if(Com2HisMax>Graph120Max)Graph120Max=Com2HisMax; if(Ind2HisMax>Graph120Max)Graph120Max=Ind2HisMax;
  return 0; }
int HistoryInitialized=0; unsigned char *History10[HISTORIES], *History120[HISTORIES];
int initGraphs(void){ int i; if(!HistoryInitialized){ HistoryInitialized=1; for(i=0;i<HISTORIES;i++){ History10[i]=malloc(120); History120[i]=malloc(120);} } return 0; }
/* P-F5: wall-clock seeding replaced by a pinned seed, same mixing as the original (time ^ sim_rand()). */
unsigned int PinnedSeed = 0;
int RandomlySeedRand(void){ SeedRand(PinnedSeed ^ sim_rand()); return 0; }
