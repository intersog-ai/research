// Squad layer for the R2 TypeScript core. Intents in, movement goals out. Physics, aim, damage and attack rolls stay 1993.
const F=65536, CELL=32, NAMES={0:'player',1:'rifleman',2:'shotgunner',3:'archvile',5:'revenant',8:'mancubus',10:'chaingunner',11:'imp',12:'demon',13:'spectre',14:'cacodemon',15:'baron',17:'knight',18:'lostsoul',19:'spiderboss',20:'arachnotron',21:'cyberdemon',22:'painelemental'};
const MELEE=new Set([12,13,18]);
module.exports=function(C){
 const s=C.s; let nav=null;
 const probe={flags:0,radius:0,height:0};
 // a door somebody can open by hand (keys included: everybody has them all). Doors worked by a far switch are walls until they are open.
 const HAND=new Set([1,26,27,28,31,32,33,34,117,118]);function manual(){for(let i=0;i<Math.min(s.numspechit,8);i++)if(HAND.has(s.spechit[i].special))return true;return false}
 // press now? Not while it is already going up or standing open: in the original a second press shuts it again
 function press(c,g){const q=pos(g,c);probe.radius=16*F;probe.height=56*F;probe.flags=4194304|4|2;const r=C.lineCheck(probe,q.x,q.y);if(!r||r.c-r.f>=56*F)return false;for(let i=0;i<Math.min(s.numspechit,8);i++){const l=s.spechit[i];if(!HAND.has(l.special)||!l.backsector)continue;const d=l.backsector.specialdata;if(!d||d.direction===-1)return true}return false}
 // grid of 32-unit cells, per size class
 function build(radius,height,dropoff,doors){
  const x0=s.bmaporgx/F,y0=s.bmaporgy/F,W=s.bmapwidth*128/CELL|0,H=s.bmapheight*128/CELL|0;
  const f=new Int32Array(W*H).fill(-32768*4),ok=new Uint8Array(W*H);
  probe.radius=radius*F;probe.height=height*F;probe.flags=4194304|4|2;probe.x=probe.y=0;
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const r=C.lineCheck(probe,(x0+(i+.5)*CELL)*F|0,(y0+(j+.5)*CELL)*F|0);
   if(!r)continue; const door=doors&&(r.c-r.f)<height*F&&s.numspechit>0&&(!C.solidEdges||manual());
   if((r.c-r.f)>=height*F||door){ if(dropoff||(r.f-r.d)<=24*F){ok[j*W+i]=door?2:1;f[j*W+i]=r.f/F|0;} } }
  return {x0,y0,W,H,f,ok,dropoff,radius,height};
 }
 const cache={};
 function grid(radius,height,dropoff,doors){const k=radius+'_'+height+dropoff+doors+'_'+(s.leveltime/350|0);const b=radius+'_'+height+dropoff+doors;
  if(cache[b]&&cache[b].k===k)return cache[b].g;const g=build(radius,height,dropoff,doors);cache[b]={k,g};return g;}
 const D8=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
 function cell(g,x,y){const i=Math.floor((x/F-g.x0)/CELL),j=Math.floor((y/F-g.y0)/CELL);
  if(i<0||j<0||i>=g.W||j>=g.H)return -1;let c=j*g.W+i;if(g.ok[c])return c;
  for(const[a,b]of D8){const k=(j+b)*g.W+i+a;if(g.ok[k])return k}return -1;}
 const pos=(g,c)=>({x:(g.x0+(c%g.W+.5)*CELL)*F|0,y:(g.y0+((c/g.W|0)+.5)*CELL)*F|0});
 // Two squares can both be free with a thin wall between them. With C.solidEdges set, the point halfway is checked too (once per map: walls do not move).
 const walls={};
 function open(g,c,k,d){const w=walls[g.radius]||(walls[g.radius]=new Int8Array(g.W*g.H*8));let v=w[c*8+d];if(!v){probe.radius=g.radius*F;probe.height=g.height*F;probe.flags=4194304|4|2;
   const i=c%g.W,j=c/g.W|0;v=C.lineCheck(probe,(g.x0+(i+.5+D8[d][0]/2)*CELL)*F|0,(g.y0+(j+.5+D8[d][1]/2)*CELL)*F|0)?1:2;w[c*8+d]=v;w[k*8+(d+4)%8]=v}return v===1}
 // breadth first from a cell over walkable neighbours; returns prev + dist
 function flood(g,from,max=1e9,step=24){const n=g.W*g.H,dist=new Int32Array(n).fill(-1),prev=new Int32Array(n).fill(-1),q=[from];dist[from]=0;
  for(let h=0;h<q.length;h++){const c=q[h];if(dist[c]>=max)continue;const i=c%g.W,j=c/g.W|0;
   for(let d=0;d<8;d++){const a=i+D8[d][0],b=j+D8[d][1];if(a<0||b<0||a>=g.W||b>=g.H)continue;const k=b*g.W+a;if(!g.ok[k]||dist[k]>=0)continue;
    if(C.solidEdges&&!open(g,c,k,d))continue;
    if(g.f[k]-g.f[c]>step||(!g.dropoff&&g.f[c]-g.f[k]>step))continue;
    if(d&1&&(!g.ok[j*g.W+a]||!g.ok[b*g.W+i]))continue;
    dist[k]=dist[c]+1;prev[k]=c;q.push(k)}}
  return {dist,prev};}
 // like flood, but a square he can see from t costs far more than a hidden one: the way round behind his back
 function quiet(g,from,t,max,price=7,step=24){const n=g.W*g.H,dist=new Int32Array(n).fill(-1),prev=new Int32Array(n).fill(-1),best=new Int32Array(n).fill(1e9),len=new Int32Array(n),B=[[from]],seen=new Map();best[from]=0;
  const vis=c=>{const i=c%g.W>>1,j=(c/g.W|0)>>1,k=j*4096+i;let v=seen.get(k);if(v===undefined){const q=pos(g,c);v=seesFrom(q.x,q.y,56*F,t)?1:0;seen.set(k,v)}return v};
  for(let w=0;w<B.length&&w<max*price;w++){const q=B[w];if(!q)continue;for(let h=0;h<q.length;h++){const c=q[h];if(dist[c]>=0||best[c]!==w)continue;dist[c]=w;if(len[c]>=max)continue;const i=c%g.W,j=c/g.W|0;
   for(let d=0;d<8;d++){const a=i+D8[d][0],b=j+D8[d][1];if(a<0||b<0||a>=g.W||b>=g.H)continue;const k=b*g.W+a;if(!g.ok[k]||dist[k]>=0)continue;if(C.solidEdges&&!open(g,c,k,d))continue;if(g.f[k]-g.f[c]>step||(!g.dropoff&&g.f[c]-g.f[k]>step))continue;if(d&1&&(!g.ok[j*g.W+a]||!g.ok[b*g.W+i]))continue;
    const v=w+1+(vis(k)?price:0);if(v<best[k]){best[k]=v;prev[k]=c;len[k]=len[c]+1;(B[v]||(B[v]=[])).push(k)}}}}
  return {dist,prev,len,vis};}
 function path(fl,to){const p=[];for(let c=to;c>=0;c=fl.prev[c])p.push(c);return p.reverse();}
 const eye={z:0,height:56*F,x:0,y:0,subsector:null};
 function seesFrom(x,y,h,target){eye.x=x;eye.y=y;eye.height=h;eye.subsector=C.subsector(x,y);eye.z=eye.subsector.sector.floorheight;return C.sight(eye,target)}
 function mobs(){const r=[];for(let t=s.thinkercap.next;t!==s.thinkercap;t=t.next)if(t.function===C.MOBJ&&t.flags&4194304&&t.health>0)r.push(t);return r}
 const awake=m=>m.target&&m.target.player;
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)/F;
 const ids=new Map();let next=1;const id=m=>{let v=ids.get(m);if(!v)ids.set(m,v=next++);return v};
 // compact state for the brain: what a call would carry
 function snapshot(range=1500,cap=16){const p=s.players[0],mo=p.mo;const near=mobs().filter(m=>awake(m)&&dist(m,mo)<range).sort((a,b)=>dist(a,mo)-dist(b,mo)).slice(0,cap);
  const face=(mo.angle>>>0)/4294967296*360;
  return {t:Math.round(s.leveltime/35),player:{hp:p.health,armor:p.armorpoints,weapon:p.readyweapon},mobs:near.map(m=>{
   const b=(Math.atan2(m.y-mo.y,m.x-mo.x)*180/Math.PI-face+720)%360;
   return {id:id(m),kind:NAMES[m.type]||('t'+m.type),hp:Math.round(100*m.health/m.info.spawnhealth),d:Math.round(dist(m,mo)),bearing:Math.round(b>180?b-360:b),sees:C.sight(m,mo)?1:0}}),_m:near};}
 // intents -> goal cells
 const plan=new Map();
 function apply(ints,snap){const mo=s.players[0].mo;for(const it of ints){const m=snap._m.find(q=>id(q)===it.id);if(!m||m.health<=0)continue;
   const cur=plan.get(m);const p={do:it.do,until:s.leveltime+35*(standing?8:3),path:null,i:0};
   if(it.do==='hold'){if(wits)plan.delete(m);else plan.set(m,p);continue}
   const g=grid(m.radius/F,m.height/F,m.flags&(1024|16384)?1:0,1),from=cell(g,m.x,m.y);if(from<0){plan.delete(m);continue}
   const fl=flood(g,from,60);let goal=-1;
   if(it.do==='advance'||it.do==='rush'){goal=cell(g,mo.x,mo.y);if(goal<0||fl.dist[goal]<0)goal=-1}
   else{const d0=dist(m,mo),base=Math.atan2(m.y-mo.y,m.x-mo.x);let best=1e9;const R=Math.max(160,Math.min(d0,MELEE.has(m.type)?256:448));
    for(let c=0;c<fl.dist.length;c++){if(fl.dist[c]<=0)continue;const q=pos(g,c),dx=(q.x-mo.x)/F,dy=(q.y-mo.y)/F,d=Math.hypot(dx,dy);let sc;
     if(it.do==='flank_left'||it.do==='flank_right'){if(Math.abs(d-R)>96)continue;let a=Math.atan2(dy,dx)-base;a=Math.atan2(Math.sin(a),Math.cos(a));const want=it.do==='flank_left'?1.4:-1.4;sc=Math.abs(a-want)*300+fl.dist[c]*8+Math.abs(d-R)*.5;if(Math.abs(a-want)>1.0)continue}
     else if(it.do==='cover'){if(fl.dist[c]>24||d<128)continue;sc=fl.dist[c]*32}
     else {if(d<d0+64)continue;sc=fl.dist[c]*32-d}
     if(sc<best){if((it.do==='cover'||it.do==='retreat')&&seesFrom(q.x,q.y,m.height,mo))continue;best=sc;goal=c}}}
   if(goal<0){p.fail=1;plan.delete(m);stats.noGoal++;continue}
   p.path=path(fl,goal);p.g=g;p.goal=pos(g,goal);if(it.do==='cover')p.until+=35*2;plan.set(m,p);stats.goals++;}
 }
 const stats={noGoal:0,goals:0,moves:0,hides:0,sides:0,calls:0};
 function live(m){const p=plan.get(m);if(!p)return null;if(s.leveltime>p.until||!awake(m)){plan.delete(m);return null}return p}
 C.HOOK.goal=m=>{const p=live(m);if(!p||!p.path)return null;
   while(p.i<p.path.length-1){const q=pos(p.g,p.path[p.i]);if(Math.hypot(q.x-m.x,q.y-m.y)/F<40)p.i++;else break}
   const k=Math.min(p.i+1,p.path.length-1);return pos(p.g,p.path[k])};
 let standing=false;
 // ---- wits: what monsters do between orders. Short bursts, sidesteps, cover when hurt, different sides, and only a few attack at once.
 // Never touches aim, damage or speed. o = { shooters, burst:[s,s], rest:[s,s] }, rnd = its own random stream so a round can be replayed.
 let wits=null; const mind=new Map();
 const ang=(a,b)=>{const d=Math.atan2(Math.sin(a-b),Math.cos(a-b));return Math.abs(d)};
 function spot(m,kind,others){   // kind: attack = a square that sees him, side = the same but close by, cover = one that does not
  const mo=s.players[0].mo,g=grid(m.radius/F,m.height/F,m.flags&(1024|16384)?1:0,1),from=cell(g,m.x,m.y);if(from<0)return null;
  const fl=flood(g,from,kind==='side'?9:kind==='cover'?16:46),view=(mo.angle>>>0)/4294967296*2*Math.PI,c=[];
  for(let k=0;k<fl.dist.length;k++){const w=fl.dist[k];if(w<(kind==='attack'?2:4))continue;const q=pos(g,k),dx=(q.x-mo.x)/F,dy=(q.y-mo.y)/F,d=Math.hypot(dx,dy);
   if(d<(kind==='cover'?200:240)||d>(kind==='cover'?1100:720))continue;const a=Math.atan2(dy,dx);let sc=w*(kind==='side'?.4:1)+wits.rnd()*5;
   for(const o of others){const e=Math.hypot(o.x-q.x,o.y-q.y)/F;if(e<170)sc+=(170-e)/10;if(kind!=='cover'&&ang(o.a,a)<.6)sc+=(0.6-ang(o.a,a))*16}
   if(kind==='attack'&&ang(a,view)>1.1)sc-=7;c.push([sc,k,q])}
  c.sort((x,y)=>x[0]-y[0]);
  for(let i=0,t=0;i<c.length&&t<36;i+=c.length>200?3:1,t++){const[,k,q]=c[i];if(seesFrom(q.x,q.y,m.height,mo)!==(kind!=='cover'))continue;return {path:path(fl,k),g,goal:q}}
  return null}
 const go=(m,p,secs)=>{plan.set(m,{do:'spot',until:s.leveltime+35*secs,path:p.path,g:p.g,goal:p.goal,i:0,own:1});stats.moves++;m.movecount=0};
 function think(){if(!wits)return;const n=s.leveltime,mo=s.players[0].mo;if(!mo||mo.health<=0)return;if(n%4)return;
  const M=mobs().filter(m=>awake(m)&&dist(m,mo)<1500),info=M.map(m=>{const p=plan.get(m),q=p&&p.goal||m,see=C.sight(m,mo);return {m,see,x:q.x,y:q.y,a:Math.atan2(q.y-mo.y,q.x-mo.x)}});
  // the one who sees you calls one more from nearby every two seconds, up to a small group
  if(n%70===0&&info.some(o=>o.see)&&M.length<wits.shooters+3){let b=null,bd=1100;const c0=info.find(o=>o.see).m;for(const m of mobs())if(!awake(m)&&m.info.seestate){const d=dist(m,c0);if(d<bd){bd=d;b=m}}if(b){b.target=mo;b.reactiontime=8;b.threshold=100;C.wake(b);stats.calls++}}
  let busy=info.filter(o=>!MELEE.has(o.m.type)&&(o.see||(mind.get(o.m)||{}).st==='attack')).length;
  for(let i=0;i<M.length;i++){const m=M[i],{see}=info[i];let w=mind.get(m);if(!w)mind.set(m,w={st:'new',t:0,hp:m.health});const hit=m.health<w.hp;w.hp=m.health;
   let p=plan.get(m);if(p&&(n>p.until)){plan.delete(m);p=null}if(p&&!p.own)continue;            // an order from Claude goes first
   if(p&&p.path){if(m.movecount>3)m.movecount=3;if(Math.hypot(p.goal.x-m.x,p.goal.y-m.y)/F<44){plan.delete(m);p=null}}
   if(HOLD(m)){m.movedir=8;m.angle=C.angleTo(m.x,m.y,mo.x,mo.y)>>>0}
   if((n/4+i)%2)continue;const others=info.filter((o,j)=>j!==i),R=(a)=>n+35*(a[0]+wits.rnd()*(a[1]-a[0])),d=dist(m,mo);
   if(MELEE.has(m.type)){if(p||n<w.t)continue;if(d<330||wits.rnd()<.35){w.t=n+50;plan.delete(m);const g=grid(m.radius/F,m.height/F,0,1),f=cell(g,m.x,m.y),to=cell(g,mo.x,mo.y);if(f>=0&&to>=0){const fl=flood(g,f,60);if(fl.dist[to]>1)go(m,{path:path(fl,to),g,goal:pos(g,to)},1.4)}continue}
    const q=spot(m,'attack',others);w.t=n+70;if(q)go(m,q,4);continue}
   if(see&&hit&&m.health<m.info.spawnhealth*.6&&w.st!=='hide'&&wits.rnd()<.7){const q=spot(m,'cover',others);if(q){go(m,q,4);w.st='hide';w.t=n+140;busy--;stats.hides++;continue}}
   if(w.st==='hide'||w.st==='wait'){if(w.st==='hide'&&p)continue;if(w.st==='hide'){w.st='wait';w.t=R(wits.rest)}if(see&&!p){w.st='fight';w.t=R(wits.burst)}else if(n<w.t)continue;else w.st='new'}
   if(see){if(w.st!=='fight'){if(p&&w.st==='side')continue;w.st='fight';w.t=R(wits.burst);plan.delete(m);continue}
    if(n<w.t)continue;const back=busy>wits.shooters,q=spot(m,back?'cover':'side',others);if(q){go(m,q,3);w.st=back?'hide':'side';if(back)busy--;stats[back?'hides':'sides']++}w.t=R(wits.burst);if(!q)w.st='fight';continue}
   if(p)continue;if(w.st==='fight'&&n<w.t+20)continue;                                            // lost him just now: stay on the corner a moment
   if(busy>=wits.shooters){w.st='wait';w.t=R(wits.rest);continue}
   const q=spot(m,'attack',others);if(q){go(m,q,7);w.st='attack';busy++}else{w.st='wait';w.t=n+50}}}
 const HOLD=m=>{const w=mind.get(m),p=plan.get(m);if(p)return p.path?false:true;return !!w&&!MELEE.has(m.type)&&w.st!=='new'};
 C.HOOK.hold=m=>{if(wits&&awake(m)){const p=live(m);if(p&&!p.own&&p.path&&Math.hypot(p.goal.x-m.x,p.goal.y-m.y)/F<48)plan.delete(m);return HOLD(m)}
   if(standing&&awake(m)&&!MELEE.has(m.type)&&m.info.missilestate){const q=plan.get(m);if(!(q&&q.do==='rush')&&dist(m,m.target)<900&&C.sight(m,m.target))return true}
   const p=live(m);if(!p)return false;if(p.do==='hold')return true;
   if(p.path&&p.do!=='advance'&&p.do!=='rush'&&Math.hypot(p.goal.x-m.x,p.goal.y-m.y)/F<48)return true;return false};
 return {setStanding:v=>{standing=v},setWits:o=>{wits=o},think,seesFrom,mind,snapshot,apply,mobs,awake,dist,grid,cell,flood,quiet,path,pos,press,stats,id,NAMES,MELEE,plan};
};
