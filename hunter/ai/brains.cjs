// Rule-based stand-ins that answer in the same format a model call would.
exports.none=null;
exports.stub=(snap,Q)=>{const out=[];const M=snap.mobs;const melee=M.filter(m=>['demon','spectre','lostsoul'].includes(m.kind));const ranged=M.filter(m=>!melee.includes(m));
 const seeing=M.filter(m=>m.sees).length;let side=0;
 for(const m of melee){if(m.d<220||seeing>=3)out.push({id:m.id,do:'advance'});else out.push({id:m.id,do:side++%2?'flank_left':'flank_right'})}
 for(const m of ranged){
  if(m.hp<=35&&m.sees&&m.d>160)out.push({id:m.id,do:'cover'});
  else if(m.sees&&m.d<=700&&Math.abs(m.bearing)<30&&side<Math.ceil(ranged.length/2))out.push({id:m.id,do:side++%2?'flank_left':'flank_right'});
  else if(m.sees)out.push({id:m.id,do:'hold'});
  else if(seeing===0&&ranged.length<3&&m.d<400)out.push({id:m.id,do:'hold'});
  else out.push({id:m.id,do:side++%3===0?'advance':side%2?'flank_left':'flank_right'});}
 return out};
exports.hold=(snap)=>snap.mobs.filter(m=>m.sees).map(m=>({id:m.id,do:'hold'}));
exports.advance=(snap)=>snap.mobs.map(m=>({id:m.id,do:'advance'}));

// v2: standing roles. Local code holds and shoots on sight at once; the brain only assigns who goes where.
exports.local=()=>[];
exports.roles=(snap)=>{const out=[];const M=snap.mobs;let k=0;const seeing=M.filter(m=>m.sees).length;
 for(const m of M){const melee=['demon','spectre','lostsoul'].includes(m.kind);
  if(melee)out.push({id:m.id,do:m.d<200||seeing>=2?'rush':(k++%2?'flank_left':'flank_right')});
  else if(m.sees)out.push({id:m.id,do:'hold'});
  else if(m.hp<=35)out.push({id:m.id,do:'cover'});
  else out.push({id:m.id,do:['flank_left','flank_right','advance'][k++%3]});}
 return out};
