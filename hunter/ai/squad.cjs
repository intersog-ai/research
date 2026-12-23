// Squad layer for the R2 TypeScript core. Intents in, movement goals out. Physics, aim, damage and attack rolls stay 1993.
const F=65536, CELL=32, NAMES={0:'player',1:'rifleman',2:'shotgunner',3:'archvile',5:'revenant',8:'mancubus',10:'chaingunner',11:'imp',12:'demon',13:'spectre',14:'cacodemon',15:'baron',17:'knight',18:'lostsoul',19:'spiderboss',20:'arachnotron',21:'cyberdemon',22:'painelemental'};
const MELEE=new Set([12,13,18]);
module.exports=function(C){
 const s=C.s; let nav=null;
 const probe={flags:0,radius:0,height:0};
 // grid of 32-unit cells, per size class
 function build(radius,height,dropoff,doors){
  const x0=s.bmaporgx/F,y0=s.bmaporgy/F,W=s.bmapwidth*128/CELL|0,H=s.bmapheight*128/CELL|0;
  const f=new Int32Array(W*H).fill(-32768*4),ok=new Uint8Array(W*H);
  probe.radius=radius*F;probe.height=height*F;probe.flags=4194304|4|2;probe.x=probe.y=0;
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const r=C.lineCheck(probe,(x0+(i+.5)*CELL)*F|0,(y0+(j+.5)*CELL)*F|0);
   if(!r)continue; const door=doors&&(r.c-r.f)<height*F&&s.numspechit>0;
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
   if(it.do==='hold'){plan.set(m,p);continue}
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
 const stats={noGoal:0,goals:0};
 function live(m){const p=plan.get(m);if(!p)return null;if(s.leveltime>p.until||!awake(m)){plan.delete(m);return null}return p}
 C.HOOK.goal=m=>{const p=live(m);if(!p||!p.path)return null;
   while(p.i<p.path.length-1){const q=pos(p.g,p.path[p.i]);if(Math.hypot(q.x-m.x,q.y-m.y)/F<40)p.i++;else break}
   const k=Math.min(p.i+1,p.path.length-1);return pos(p.g,p.path[k])};
 let standing=false;
 C.HOOK.hold=m=>{if(standing&&awake(m)&&!MELEE.has(m.type)&&m.info.missilestate){const q=plan.get(m);if(!(q&&q.do==='rush')&&dist(m,m.target)<900&&C.sight(m,m.target))return true}
   const p=live(m);if(!p)return false;if(p.do==='hold')return true;
   if(p.path&&p.do!=='advance'&&p.do!=='rush'&&Math.hypot(p.goal.x-m.x,p.goal.y-m.y)/F<48)return true;return false};
 return {setStanding:v=>{standing=v},snapshot,apply,mobs,awake,dist,grid,cell,flood,path,pos,stats,id,NAMES,MELEE,plan};
};
