#include <stdio.h>
#include "doomdef.h"
#include "info.h"
#include "tables.h"
void Oracle_Run(void){}
void A_BFGSpray();
void A_BFGsound();
void A_BabyMetal();
void A_BossDeath();
void A_BrainAwake();
void A_BrainDie();
void A_BrainExplode();
void A_BrainPain();
void A_BrainScream();
void A_BrainSpit();
void A_BruisAttack();
void A_BspiAttack();
void A_CPosAttack();
void A_CPosRefire();
void A_Chase();
void A_CheckReload();
void A_CloseShotgun2();
void A_CyberAttack();
void A_Explode();
void A_FaceTarget();
void A_Fall();
void A_FatAttack1();
void A_FatAttack2();
void A_FatAttack3();
void A_FatRaise();
void A_Fire();
void A_FireBFG();
void A_FireCGun();
void A_FireCrackle();
void A_FireMissile();
void A_FirePistol();
void A_FirePlasma();
void A_FireShotgun();
void A_FireShotgun2();
void A_GunFlash();
void A_HeadAttack();
void A_Hoof();
void A_KeenDie();
void A_Light0();
void A_Light1();
void A_Light2();
void A_LoadShotgun2();
void A_Look();
void A_Lower();
void A_Metal();
void A_OpenShotgun2();
void A_Pain();
void A_PainAttack();
void A_PainDie();
void A_PlayerScream();
void A_PosAttack();
void A_Punch();
void A_Raise();
void A_ReFire();
void A_SPosAttack();
void A_SargAttack();
void A_Saw();
void A_Scream();
void A_SkelFist();
void A_SkelMissile();
void A_SkelWhoosh();
void A_SkullAttack();
void A_SpawnFly();
void A_SpawnSound();
void A_SpidRefire();
void A_StartFire();
void A_Tracer();
void A_TroopAttack();
void A_VileAttack();
void A_VileChase();
void A_VileStart();
void A_VileTarget();
void A_WeaponReady();
void A_XScream();
struct {const char*n; void* f;} acts[] = {
{"A_BFGSpray",(void*)A_BFGSpray},
{"A_BFGsound",(void*)A_BFGsound},
{"A_BabyMetal",(void*)A_BabyMetal},
{"A_BossDeath",(void*)A_BossDeath},
{"A_BrainAwake",(void*)A_BrainAwake},
{"A_BrainDie",(void*)A_BrainDie},
{"A_BrainExplode",(void*)A_BrainExplode},
{"A_BrainPain",(void*)A_BrainPain},
{"A_BrainScream",(void*)A_BrainScream},
{"A_BrainSpit",(void*)A_BrainSpit},
{"A_BruisAttack",(void*)A_BruisAttack},
{"A_BspiAttack",(void*)A_BspiAttack},
{"A_CPosAttack",(void*)A_CPosAttack},
{"A_CPosRefire",(void*)A_CPosRefire},
{"A_Chase",(void*)A_Chase},
{"A_CheckReload",(void*)A_CheckReload},
{"A_CloseShotgun2",(void*)A_CloseShotgun2},
{"A_CyberAttack",(void*)A_CyberAttack},
{"A_Explode",(void*)A_Explode},
{"A_FaceTarget",(void*)A_FaceTarget},
{"A_Fall",(void*)A_Fall},
{"A_FatAttack1",(void*)A_FatAttack1},
{"A_FatAttack2",(void*)A_FatAttack2},
{"A_FatAttack3",(void*)A_FatAttack3},
{"A_FatRaise",(void*)A_FatRaise},
{"A_Fire",(void*)A_Fire},
{"A_FireBFG",(void*)A_FireBFG},
{"A_FireCGun",(void*)A_FireCGun},
{"A_FireCrackle",(void*)A_FireCrackle},
{"A_FireMissile",(void*)A_FireMissile},
{"A_FirePistol",(void*)A_FirePistol},
{"A_FirePlasma",(void*)A_FirePlasma},
{"A_FireShotgun",(void*)A_FireShotgun},
{"A_FireShotgun2",(void*)A_FireShotgun2},
{"A_GunFlash",(void*)A_GunFlash},
{"A_HeadAttack",(void*)A_HeadAttack},
{"A_Hoof",(void*)A_Hoof},
{"A_KeenDie",(void*)A_KeenDie},
{"A_Light0",(void*)A_Light0},
{"A_Light1",(void*)A_Light1},
{"A_Light2",(void*)A_Light2},
{"A_LoadShotgun2",(void*)A_LoadShotgun2},
{"A_Look",(void*)A_Look},
{"A_Lower",(void*)A_Lower},
{"A_Metal",(void*)A_Metal},
{"A_OpenShotgun2",(void*)A_OpenShotgun2},
{"A_Pain",(void*)A_Pain},
{"A_PainAttack",(void*)A_PainAttack},
{"A_PainDie",(void*)A_PainDie},
{"A_PlayerScream",(void*)A_PlayerScream},
{"A_PosAttack",(void*)A_PosAttack},
{"A_Punch",(void*)A_Punch},
{"A_Raise",(void*)A_Raise},
{"A_ReFire",(void*)A_ReFire},
{"A_SPosAttack",(void*)A_SPosAttack},
{"A_SargAttack",(void*)A_SargAttack},
{"A_Saw",(void*)A_Saw},
{"A_Scream",(void*)A_Scream},
{"A_SkelFist",(void*)A_SkelFist},
{"A_SkelMissile",(void*)A_SkelMissile},
{"A_SkelWhoosh",(void*)A_SkelWhoosh},
{"A_SkullAttack",(void*)A_SkullAttack},
{"A_SpawnFly",(void*)A_SpawnFly},
{"A_SpawnSound",(void*)A_SpawnSound},
{"A_SpidRefire",(void*)A_SpidRefire},
{"A_StartFire",(void*)A_StartFire},
{"A_Tracer",(void*)A_Tracer},
{"A_TroopAttack",(void*)A_TroopAttack},
{"A_VileAttack",(void*)A_VileAttack},
{"A_VileChase",(void*)A_VileChase},
{"A_VileStart",(void*)A_VileStart},
{"A_VileTarget",(void*)A_VileTarget},
{"A_WeaponReady",(void*)A_WeaponReady},
{"A_XScream",(void*)A_XScream},
{0,0}};
static const char* an(void* f){int i; if(!f) return "null"; for(i=0;acts[i].n;i++) if(acts[i].f==f) return acts[i].n; return "?";}
int main(){int i;
 printf("{\"finetangent\":[");for(i=0;i<FINEANGLES/2;i++)printf("%s%d",i?",":"",finetangent[i]);
 printf("],\"finesine\":[");for(i=0;i<5*FINEANGLES/4;i++)printf("%s%d",i?",":"",finesine[i]);
 printf("],\"tantoangle\":[");for(i=0;i<=SLOPERANGE;i++)printf("%s%u",i?",":"",tantoangle[i]);
 printf("],\"states\":[");for(i=0;i<NUMSTATES;i++){state_t*s=&states[i];printf("%s[%d,%d,%d,\"%s\",%d,%d,%d]",i?",":"",s->sprite,s->frame,s->tics,an(s->action.acv),s->nextstate,s->misc1,s->misc2);}
 printf("],\"mobjinfo\":[");for(i=0;i<NUMMOBJTYPES;i++){mobjinfo_t*m=&mobjinfo[i];printf("%s[%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d]",i?",":"",m->doomednum,m->spawnstate,m->spawnhealth,m->seestate,m->seesound,m->reactiontime,m->attacksound,m->painstate,m->painchance,m->painsound,m->meleestate,m->missilestate,m->deathstate,m->xdeathstate,m->deathsound,m->speed,m->radius,m->height,m->mass,m->damage,m->activesound,m->flags,m->raisestate);}
 printf("],\"sprnames\":[");for(i=0;i<NUMSPRITES;i++)printf("%s\"%s\"",i?",":"",sprnames[i]);
 printf("]}\n");return 0;}
