// R2 oracle: runs the unchanged 1997 game core headless and prints one state hash per tic.
// State order is defined in docs/STATE.md; the TypeScript port must feed the same ints in the same order.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "doomdef.h"
#include "doomstat.h"
#include "d_main.h"
#include "g_game.h"
#include "p_local.h"
#include "p_spec.h"
#include "r_state.h"
#include "m_random.h"

extern int prndindex;
void T_FireFlicker(fireflicker_t* flick);
extern boolean advancedemo;
void D_DoAdvanceDemo(void);

static unsigned h;
static FILE* dumpf;
static int dumptic = -1;
static int curtic;
static void V(const char* name, int v) {
  unsigned u = (unsigned)v; int i;
  for (i = 0; i < 4; i++) { h ^= (u >> (8*i)) & 0xff; h *= 16777619u; }
  if (dumpf && curtic == dumptic) fprintf(dumpf, "%s %d\n", name, v);
}

static int mobjindex(mobj_t* m) {
  thinker_t* t; int i = 0;
  if (!m) return -1;
  for (t = thinkercap.next; t != &thinkercap; t = t->next, i++)
    if ((mobj_t*)t == m) return i;
  return -2; // dangling pointer to a freed mobj
}
static int sectorindex(sector_t* s) { return s ? (int)(s - sectors) : -1; }

static int kindof(thinker_t* t) {
  actionf_p1 f = t->function.acp1;
  if (t->function.acv == (actionf_v)(-1)) return 0;
  if (f == (actionf_p1)P_MobjThinker) return 1;
  if (f == (actionf_p1)T_MoveCeiling) return 2;
  if (f == (actionf_p1)T_VerticalDoor) return 3;
  if (f == (actionf_p1)T_MoveFloor) return 4;
  if (f == (actionf_p1)T_PlatRaise) return 5;
  if (f == (actionf_p1)T_LightFlash) return 6;
  if (f == (actionf_p1)T_StrobeFlash) return 7;
  if (f == (actionf_p1)T_Glow) return 8;
  if (f == (actionf_p1)T_FireFlicker) return 9;
  if (f == NULL) return 10; // in stasis (ceilings and plats paused)
  return 99;
}

static void hash_state(void) {
  thinker_t* t; int i, j, n = 0;
  h = 2166136261u;
  V("gametic", gametic); V("gamestate", gamestate); V("gameaction", gameaction);
  V("leveltime", leveltime); V("prndindex", prndindex);
  V("gameepisode", gameepisode); V("gamemap", gamemap);
  if (gamestate != GS_LEVEL) return;
  for (i = 0; i < MAXPLAYERS; i++) {
    player_t* p = &players[i];
    if (!playeringame[i]) continue;
    V("p.mo", mobjindex(p->mo)); V("p.playerstate", p->playerstate);
    V("p.viewz", p->viewz); V("p.viewheight", p->viewheight); V("p.deltaviewheight", p->deltaviewheight); V("p.bob", p->bob);
    V("p.health", p->health); V("p.armorpoints", p->armorpoints); V("p.armortype", p->armortype);
    for (j = 0; j < NUMPOWERS; j++) V("p.powers", p->powers[j]);
    for (j = 0; j < NUMCARDS; j++) V("p.cards", p->cards[j]);
    V("p.backpack", p->backpack); V("p.readyweapon", p->readyweapon); V("p.pendingweapon", p->pendingweapon);
    for (j = 0; j < NUMWEAPONS; j++) V("p.weaponowned", p->weaponowned[j]);
    for (j = 0; j < NUMAMMO; j++) { V("p.ammo", p->ammo[j]); V("p.maxammo", p->maxammo[j]); }
    V("p.attackdown", p->attackdown); V("p.usedown", p->usedown); V("p.refire", p->refire);
    V("p.killcount", p->killcount); V("p.itemcount", p->itemcount); V("p.secretcount", p->secretcount);
    V("p.damagecount", p->damagecount); V("p.bonuscount", p->bonuscount); V("p.attacker", mobjindex(p->attacker));
    V("p.extralight", p->extralight); V("p.fixedcolormap", p->fixedcolormap);
    for (j = 0; j < NUMPSPRITES; j++) {
      pspdef_t* ps = &p->psprites[j];
      V("ps.state", ps->state ? (int)(ps->state - states) : -1); V("ps.tics", ps->tics); V("ps.sx", ps->sx); V("ps.sy", ps->sy);
    }
  }
  for (t = thinkercap.next; t != &thinkercap; t = t->next) {
    int k = kindof(t);
    n++;
    V("th.kind", k);
    if (k == 1) {
      mobj_t* m = (mobj_t*)t;
      V("m.x", m->x); V("m.y", m->y); V("m.z", m->z); V("m.angle", (int)m->angle);
      V("m.sprite", m->sprite); V("m.frame", m->frame); V("m.floorz", m->floorz); V("m.ceilingz", m->ceilingz);
      V("m.radius", m->radius); V("m.height", m->height);
      V("m.momx", m->momx); V("m.momy", m->momy); V("m.momz", m->momz);
      V("m.type", m->type); V("m.tics", m->tics); V("m.state", m->state ? (int)(m->state - states) : -1);
      V("m.flags", m->flags); V("m.health", m->health); V("m.movedir", m->movedir); V("m.movecount", m->movecount);
      V("m.target", mobjindex(m->target)); V("m.reactiontime", m->reactiontime); V("m.threshold", m->threshold);
      V("m.player", m->player ? (int)(m->player - players) : -1); V("m.lastlook", m->lastlook);
      V("m.tracer", mobjindex(m->tracer)); V("m.sector", m->subsector ? sectorindex(m->subsector->sector) : -1);
    } else if (k == 2 || (k == 10 && 0)) {
      ceiling_t* c = (ceiling_t*)t;
      V("c.type", c->type); V("c.sector", sectorindex(c->sector)); V("c.bottom", c->bottomheight); V("c.top", c->topheight);
      V("c.speed", c->speed); V("c.crush", c->crush); V("c.direction", c->direction); V("c.tag", c->tag); V("c.olddir", c->olddirection);
    } else if (k == 3) {
      vldoor_t* d = (vldoor_t*)t;
      V("d.type", d->type); V("d.sector", sectorindex(d->sector)); V("d.top", d->topheight); V("d.speed", d->speed);
      V("d.direction", d->direction); V("d.topwait", d->topwait); V("d.topcountdown", d->topcountdown);
    } else if (k == 4) {
      floormove_t* f = (floormove_t*)t;
      V("f.type", f->type); V("f.crush", f->crush); V("f.sector", sectorindex(f->sector)); V("f.direction", f->direction);
      V("f.newspecial", f->newspecial); V("f.texture", f->texture); V("f.dest", f->floordestheight); V("f.speed", f->speed);
    } else if (k == 5) {
      plat_t* p = (plat_t*)t;
      V("pl.sector", sectorindex(p->sector)); V("pl.speed", p->speed); V("pl.low", p->low); V("pl.high", p->high);
      V("pl.wait", p->wait); V("pl.count", p->count); V("pl.status", p->status); V("pl.oldstatus", p->oldstatus);
      V("pl.crush", p->crush); V("pl.tag", p->tag); V("pl.type", p->type);
    } else if (k == 6) {
      lightflash_t* l = (lightflash_t*)t;
      V("lf.sector", sectorindex(l->sector)); V("lf.count", l->count); V("lf.max", l->maxlight); V("lf.min", l->minlight);
      V("lf.maxtime", l->maxtime); V("lf.mintime", l->mintime);
    } else if (k == 7) {
      strobe_t* s = (strobe_t*)t;
      V("st.sector", sectorindex(s->sector)); V("st.count", s->count); V("st.min", s->minlight); V("st.max", s->maxlight);
      V("st.dark", s->darktime); V("st.bright", s->brighttime);
    } else if (k == 8) {
      glow_t* g = (glow_t*)t;
      V("gl.sector", sectorindex(g->sector)); V("gl.min", g->minlight); V("gl.max", g->maxlight); V("gl.direction", g->direction);
    } else if (k == 9) {
      fireflicker_t* f = (fireflicker_t*)t;
      V("ff.sector", sectorindex(f->sector)); V("ff.count", f->count); V("ff.max", f->maxlight); V("ff.min", f->minlight);
    }
  }
  V("thinkers", n);
  for (i = 0; i < numsectors; i++) {
    sector_t* s = &sectors[i];
    V("s.floor", s->floorheight); V("s.ceiling", s->ceilingheight); V("s.floorpic", s->floorpic); V("s.ceilingpic", s->ceilingpic);
    V("s.light", s->lightlevel); V("s.special", s->special); V("s.tag", s->tag);
    V("s.soundtraversed", s->soundtraversed); V("s.soundtarget", mobjindex(s->soundtarget)); V("s.specialdata", s->specialdata != NULL);
  }
  for (i = 0; i < numlines; i++) { V("l.special", lines[i].special); V("l.flags", lines[i].flags); }
  for (i = 0; i < numsides; i++) {
    side_t* sd = &sides[i];
    V("sd.xoff", sd->textureoffset); V("sd.yoff", sd->rowoffset);
    V("sd.top", sd->toptexture); V("sd.bottom", sd->bottomtexture); V("sd.mid", sd->midtexture);
  }
}

static FILE* out;
static void finish(void) { if (out) { fprintf(out, "end %d\n", gametic); fclose(out); out = NULL; } }

void Oracle_Run(void) {
  const char* o = getenv("ORACLE_OUT");
  const char* d = getenv("ORACLE_DUMP");
  const char* lim = getenv("ORACLE_MAXTICS");
  int maxtics = lim ? atoi(lim) : 1000000;
  out = o ? fopen(o, "w") : stdout;
  if (d) { dumptic = atoi(d); dumpf = fopen(getenv("ORACLE_DUMPFILE") ? getenv("ORACLE_DUMPFILE") : "dump.txt", "w"); }
  atexit(finish);
  for (;;) {
    if (advancedemo) D_DoAdvanceDemo();
    G_Ticker();
    curtic = gametic;
    hash_state();
    fprintf(out, "%d %08x\n", gametic, h);
    { static int ls=-1, lm=-1, lps=-1;
      int ps = playeringame[0] ? players[0].playerstate : -1;
      if (gamestate != ls || gamemap != lm || (gamestate == GS_LEVEL && ps != lps)) {
        fprintf(out, "# tic %d gamestate %d map %d playerstate %d health %d kills %d\n", gametic, gamestate, gamemap, ps, players[0].health, players[0].killcount);
        ls = gamestate; lm = gamemap; lps = ps; } }
    gametic++;
    if (gametic >= maxtics) { finish(); exit(0); }
  }
}
