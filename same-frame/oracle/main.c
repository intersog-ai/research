/* oracle: headless Micropolis reference.
   usage: oracle gen <seed> <frames> [script] | oracle load <city.cty> <seed> <frames> [script]
   Prints one JSON line per frame with state hashes. Script lines: "<frame> <tool> <x> <y>". */
#include "sim.h"
extern void InitFundingLevel(void);
extern int initMapArrays(void);
extern unsigned int rng_state(void);
extern Sim *sim;
extern short Fcycle, Scycle, Spdcycle, RValve, CValve, IValve, CityScore, CityClass;
extern QUAD CityPop, TotalFunds, CityTime; extern short Cycle; extern float EMarket, roadPercent, policePercent, firePercent; extern short CashFlow;
static unsigned int h;
static void hb(const void *p, int n){ const unsigned char *c=p; while(n--){ h^=*c++; h*=16777619u; } }
static unsigned int hmap(void){ int x,y; h=2166136261u; for(x=0;x<WORLD_X;x++) for(y=0;y<WORLD_Y;y++) hb(&Map[x][y],2); return h; }
static unsigned int hbyte(Byte **m, int w, int hh){ int x,y; h=2166136261u; for(x=0;x<w;x++) for(y=0;y<hh;y++) hb(&m[x][y],1); return h; }
static unsigned int hsm(short m[SmX][SmY]){ h=2166136261u; hb(m, sizeof(short)*SmX*SmY); return h; }
static unsigned int hhist(void){ h=2166136261u; hb(ResHis,HISTLEN); hb(ComHis,HISTLEN); hb(IndHis,HISTLEN); hb(MoneyHis,HISTLEN); hb(CrimeHis,HISTLEN); hb(PollutionHis,HISTLEN); return h; }
static unsigned int hspr(int *n){ SimSprite *s; h=2166136261u; *n=0; for(s=sim->sprite;s;s=s->next){ (*n)++; hb(&s->type,4); hb(&s->frame,4); hb(&s->x,4); hb(&s->y,4); hb(&s->dir,4); hb(&s->count,4);} return h; }
static void rawb(FILE*o,const char*n,Byte**m,int w,int hh){int x,y;fprintf(o,"\"%s\":[",n);for(x=0;x<w;x++)for(y=0;y<hh;y++)fprintf(o,"%s%d",(x||y)?",":"",m[x][y]);fprintf(o,"],");}
static void raws(FILE*o,const char*n,short*a,int len){int i;fprintf(o,"\"%s\":[",n);for(i=0;i<len;i++)fprintf(o,"%s%d",i?",":"",a[i]);fprintf(o,"],");}
static void fulldump(int f){ char fn[64]; int x,y; FILE*o; SimSprite*s; sprintf(fn,"full_%d.json",f); o=fopen(fn,"w"); fprintf(o,"{\"Map\":[");
  for(x=0;x<WORLD_X;x++)for(y=0;y<WORLD_Y;y++)fprintf(o,"%s%d",(x||y)?",":"",Map[x][y]); fprintf(o,"],");
  rawb(o,"PopDensity",PopDensity,HWLDX,HWLDY); rawb(o,"TrfDensity",TrfDensity,HWLDX,HWLDY); rawb(o,"PollutionMem",PollutionMem,HWLDX,HWLDY); rawb(o,"LandValueMem",LandValueMem,HWLDX,HWLDY); rawb(o,"CrimeMem",CrimeMem,HWLDX,HWLDY); rawb(o,"TerrainMem",TerrainMem,QWX,QWY);
  raws(o,"RateOGMem",&RateOGMem[0][0],SmX*SmY); raws(o,"FireStMap",&FireStMap[0][0],SmX*SmY); raws(o,"PoliceMap",&PoliceMap[0][0],SmX*SmY); raws(o,"PoliceMapEffect",&PoliceMapEffect[0][0],SmX*SmY); raws(o,"FireRate",&FireRate[0][0],SmX*SmY); raws(o,"ComRate",&ComRate[0][0],SmX*SmY);
  raws(o,"ResHis",ResHis,240); raws(o,"ComHis",ComHis,240); raws(o,"IndHis",IndHis,240); raws(o,"MoneyHis",MoneyHis,240); raws(o,"CrimeHis",CrimeHis,240); raws(o,"PollutionHis",PollutionHis,240); raws(o,"MiscHis",MiscHis,120); raws(o,"PowerMap",PowerMap,850);
  fprintf(o,"\"sprites\":["); for(s=sim->sprite;s;s=s->next) fprintf(o,"{\"type\":%d,\"frame\":%d,\"x\":%d,\"y\":%d,\"dir\":%d,\"count\":%d,\"new_dir\":%d,\"step\":%d,\"flag\":%d,\"control\":%d,\"turn\":%d,\"accel\":%d,\"speed\":%d,\"dest_x\":%d,\"dest_y\":%d,\"orig_x\":%d,\"orig_y\":%d,\"sound_count\":%d}%s",s->type,s->frame,s->x,s->y,s->dir,s->count,s->new_dir,s->step,s->flag,s->control,s->turn,s->accel,s->speed,s->dest_x,s->dest_y,s->orig_x,s->orig_y,s->sound_count,s->next?",":"");
  fprintf(o,"],\"scalars\":{\"CityTime\":%d,\"TotalFunds\":%d,\"CityTax\":%d,\"RValve\":%d,\"CValve\":%d,\"IValve\":%d,\"ResPop\":%d,\"ComPop\":%d,\"IndPop\":%d,\"TotalPop\":%d,\"CrimeAverage\":%d,\"PolluteAverage\":%d,\"LVAverage\":%d,\"RoadEffect\":%d,\"PoliceEffect\":%d,\"FireEffect\":%d,\"TaxFund\":%d,\"RoadFund\":%d,\"PoliceFund\":%d,\"FireFund\":%d,\"CityScore\":%d,\"CityPop\":%d,\"CashFlow\":%d,\"EMarket\":%.9g,\"roadPercent\":%.9g,\"policePercent\":%.9g,\"firePercent\":%.9g,\"Scycle\":%d,\"Fcycle\":%d,\"Spdcycle\":%d,\"Cycle\":%d,\"rng\":%u}}\n",
   (int)CityTime,(int)TotalFunds,CityTax,RValve,CValve,IValve,ResPop,ComPop,IndPop,TotalPop,CrimeAverage,PolluteAverage,LVAverage,RoadEffect,PoliceEffect,FireEffect,(int)TaxFund,(int)RoadFund,(int)PoliceFund,(int)FireFund,CityScore,(int)CityPop,CashFlow,EMarket,roadPercent,policePercent,firePercent,Scycle,Fcycle,Spdcycle,Cycle,rng_state());
  fclose(o); }
static void dump(int f){ if(getenv("FULL") && atoi(getenv("FULL"))==f) fulldump(f);
  int ns; unsigned hs=hspr(&ns);
  printf("{\"f\":%d,\"t\":%d,\"fc\":%d,\"sc\":%d,\"funds\":%d,\"pop\":%d,\"res\":%d,\"com\":%d,\"ind\":%d,\"rv\":%d,\"cv\":%d,\"iv\":%d,\"score\":%d,\"cls\":%d,\"rng\":%u,"
    "\"map\":%u,\"pop_d\":%u,\"trf\":%u,\"pol\":%u,\"lv\":%u,\"crime\":%u,\"terr\":%u,\"rog\":%u,\"fst\":%u,\"pst\":%u,\"pfx\":%u,\"frate\":%u,\"crate\":%u,\"hist\":%u,\"spr\":%d,\"sprh\":%u}\n",
    f,(int)CityTime,Fcycle,Scycle,(int)TotalFunds,(int)CityPop,ResPop,ComPop,IndPop,RValve,CValve,IValve,CityScore,CityClass,rng_state(),
    hmap(),hbyte(PopDensity,HWLDX,HWLDY),hbyte(TrfDensity,HWLDX,HWLDY),hbyte(PollutionMem,HWLDX,HWLDY),hbyte(LandValueMem,HWLDX,HWLDY),hbyte(CrimeMem,HWLDX,HWLDY),
    hbyte(TerrainMem,QWX,QWY),hsm(RateOGMem),hsm(FireStMap),hsm(PoliceMap),hsm(PoliceMapEffect),hsm(FireRate),hsm(ComRate),hhist(),ns,hs);
}
extern short aniTile[];
static void anim_range(int lo,int hi){ int x,y; for(x=0;x<WORLD_X;x++)for(y=0;y<WORLD_Y;y++){ unsigned short v=Map[x][y]; if(v&ANIMBIT){ int t=v&LOMASK; if(t>=lo&&t<=hi){ Map[x][y]=(v&ALLBITS)|(aniTile[t]&LOMASK);} } } }
int do_tool(SimView *view, short state, short x, short y, short first);
int main(int argc, char **argv){
  int anim = getenv("ANIM")!=NULL; int seed, frames, f, sf=-1, st=0, sx=0, sy=0; FILE *scr=NULL; static SimView view;
  if(argc<4){ fprintf(stderr,"usage\n"); return 2; }
  sim=(Sim*)calloc(1,sizeof(Sim)); { extern unsigned int PinnedSeed; PinnedSeed = (unsigned)atoi(argv[1][0]=='g' ? argv[2] : argv[3]); }
  CityTax=7; CityTime=50; StartingYear=1900; NoDisasters=1; autoBulldoze=1; autoBudget=1; autoGo=0; UserSoundOn=0; ScenarioID=0;
  SimSpeed=3; InitSimLoad=2;
  initMapArrays(); initGraphs(); InitFundingLevel(); ClearMap(); InitWillStuff(); SetFunds(20000); GameLevel=0;
  if(!strcmp(argv[1],"gen")){ seed=atoi(argv[2]); frames=atoi(argv[3]); if(argc>4) scr=fopen(argv[4],"r");
    GenerateSomeCity(seed); }
  else if(!strcmp(argv[1],"scen")){ seed=atoi(argv[3]); frames=atoi(argv[4]); if(argc>5) scr=fopen(argv[5],"r");
    ResourceDir = getenv("RESDIR") ? getenv("RESDIR") : "res"; LoadScenario(atoi(argv[2])); SeedRand(seed); }
  else { seed=atoi(argv[3]); frames=atoi(argv[4]); if(argc>5) scr=fopen(argv[5],"r");
    if(!LoadCity(argv[2])){ fprintf(stderr,"load failed\n"); return 1; } SeedRand(seed); }
  NoDisasters = getenv("DISASTERS") ? 0 : 1;
  setSpeed(3); dump(0);
  if(scr && fscanf(scr,"%d %d %d %d",&sf,&st,&sx,&sy)!=4) sf=-1;
  for(f=1; f<=frames; f++){
    while(sf==f){ do_tool(NULL, st, sx<<4, sy<<4, 1); if(fscanf(scr,"%d %d %d %d",&sf,&st,&sx,&sy)!=4) sf=-1; }
    SimFrame(); MoveObjects(); if(anim){ if(getenv("ANIMLO")) anim_range(atoi(getenv("ANIMLO")),atoi(getenv("ANIMHI"))); else animateTiles(); } dump(f);
  }
  return 0;
}
