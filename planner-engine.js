/* KSS planning estimates. No structural analysis or crane capacity verification. */
(function(root,factory){const api=factory();if(typeof module!=='undefined')module.exports=api;else root.KSSPlanner=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const PHASES=['STUB','MAIN','COLD','SECONDARY','FINISH'];
const GATES=['Revision and scope','Temporary stability (every lift and shift end)','Crane duties and lift plan','Connections, restraints and releases','Concurrent work and access','Resources and sequence','RAMS and change control'];
const DEFAULT={paid:10,hook:8.5,stub:6,mainCrew:8,coldCrew:3,labour:'',craneRate:'',plantRate:'',fixed:'',moveBase:15,moveStep:5,coldLag:1,craneMarkup:20,plantMarkup:10,start:'',craneHire:'continuous'};
const validNumber=(v,min,max)=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max;
const split=s=>String(s||'').split(/[;|]/).map(x=>x.trim()).filter(Boolean);
const round=(v,n=2)=>Math.round(v*10**n)/10**n;
function settings(s){const a={...DEFAULT,...s},errors=[];for(const [k,min,max] of [['paid',1,24],['hook',.25,24],['stub',0,365],['mainCrew',1,100],['coldCrew',1,100],['labour',0,10000],['moveBase',0,480],['moveStep',0,480],['coldLag',0,30],['craneMarkup',0,1000],['plantMarkup',0,1000]]){if(!validNumber(a[k],min,max))errors.push(k==='labour'?'Enter your labour rate (£ per man-hour)':'Invalid '+k);else a[k]=Number(a[k])}if(a.hook>a.paid)errors.push('Hook capacity cannot exceed paid shift');for(const k of ['stub','mainCrew','coldCrew','coldLag'])if(!Number.isInteger(a[k]))errors.push(k+' must be a whole number');for(const k of ['craneRate','plantRate','fixed']){if(a[k]===''||a[k]===null) a[k]=null;else if(!validNumber(a[k],0,1e8))errors.push('Invalid '+k);else a[k]=Number(a[k])}if(a.start){const t=new Date(a.start+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(a.start)||isNaN(t)||t.toISOString().slice(0,10)!==a.start)errors.push('Invalid start date')}if(!['continuous','active'].includes(a.craneHire))errors.push('Invalid crane booking mode');return {a,errors}}
function inspect(p){
 const {a,errors}=settings(p.settings),ids=new Map(),guidMap=new Map(),scope=new Map((p.scope||[]).map(s=>[s.guid,s])),zones=p.zones||[],issues=[...errors],warn=[];
 if(!zones.length||new Set(zones).size!==zones.length||zones.length>12||zones.some(z=>!String(z).trim()))issues.push('Enter 1–12 distinct work zones.');
 if(!p.events?.length)issues.push('No installation activities entered.');
 if((p.events||[]).length>3000)issues.push('Maximum 3,000 activities per project.');
 for(const e of p.events||[]){
  if(!e.id||String(e.id).startsWith('@')||ids.has(e.id))issues.push('Missing or duplicate activity ID: '+e.id);ids.set(e.id,e);
  if(!PHASES.includes(e.phase))issues.push(e.id+': invalid phase');
  if(!zones.includes(e.zone)||!zones.includes(e.end||e.zone))issues.push(e.id+': unknown work zone');
  if(!validNumber(e.minutes,1,1440)||!Number.isInteger(+e.minutes))issues.push(e.id+': enter positive whole minutes');
  if(!['0','1',0,1].includes(e.crane)||!['0','1',0,1].includes(e.lifts))issues.push(e.id+': crane/lift must be 0 or 1');
  if(+e.lifts===1&&+e.crane!==1)issues.push(e.id+': installation hook lift requires crane');
  if(!['A','V','R','C','M'].includes(e.evidence))issues.push(e.id+': invalid evidence status');if(e.evidence==='V'&&!String(e.note||'').trim())issues.push(e.id+': verified input needs an evidence reference');
  // M inputs may be used only as labelled concept, never as validated values.
  for(const g of split(e.guids)){if(guidMap.has(g))issues.push('Duplicate GUID '+g+' in '+guidMap.get(g)+' and '+e.id);else guidMap.set(g,e.id);if(scope.size&&!scope.has(g))issues.push(e.id+': unknown model GUID '+g)}
 }
 const exclusionMap=new Map();for(const ex of p.exclusions||[]){if(!scope.has(ex.guid))issues.push('Unknown excluded GUID '+ex.guid);if(!String(ex.reason||'').trim())issues.push('Exclusion reason missing '+ex.guid);if(guidMap.has(ex.guid)||exclusionMap.has(ex.guid))issues.push('Duplicate or mapped exclusion '+ex.guid);exclusionMap.set(ex.guid,ex.reason)}
 for(const e of p.events||[])for(const dep of split(e.deps)){if(!ids.has(dep))issues.push(e.id+': predecessor '+dep+' missing');if(dep===e.id)issues.push(e.id+': self-dependency')}
 if(!issues.length){const indeg=new Map([...ids.keys()].map(id=>[id,0])),next=new Map([...ids.keys()].map(id=>[id,[]]));for(const e of p.events)for(const dep of split(e.deps)){indeg.set(e.id,indeg.get(e.id)+1);next.get(dep).push(e.id)}const ready=[...indeg].filter(x=>x[1]===0).map(x=>x[0]);let seen=0;while(ready.length){const id=ready.pop();seen++;for(const v of next.get(id)){indeg.set(v,indeg.get(v)-1);if(!indeg.get(v))ready.push(v)}}if(seen!==ids.size)issues.push('Predecessor graph contains a cycle.')}
 const unmatched=[...scope.values()].filter(x=>!guidMap.has(x.guid)&&!exclusionMap.has(x.guid));
 const unverified=(p.events||[]).filter(e=>e.evidence!=='V').length;
 if(unmatched.length)warn.push(unmatched.length+' model occurrences not mapped or excluded');
 if(!scope.size&&!String(p.scopeEvidence||'').trim())warn.push('No model scope or external scope reference supplied');
 if(unverified)warn.push(unverified+' activities have non-verified duration/mapping evidence');
 if(p.source?.exceptions)warn.push(p.source.exceptions+' model import exceptions require reconciliation');
 if(a.craneRate===null||a.plantRate===null||a.fixed===null)warn.push('Enter actual crane/plant/fixed rates (explicit 0 if not applicable) to calculate full cost.');
 if(!p.source?.revision)warn.push('Governing revision not recorded.');
 if(p.source?.alh){
  const rafterZones=new Map();
  for(const o of scope.values())if(o.role==='RAFTER'){const z=o.zone; if(!rafterZones.has(z))rafterZones.set(z,[]);rafterZones.get(z).push(o.guid)}
  for(const [z,guids] of rafterZones){const mapped=guids.map(g=>guidMap.get(g));if(guids.length!==2||!mapped[0]||mapped[0]!==mapped[1])issues.push('Zone '+z+': paired rafters must share one event');else {const e=ids.get(mapped[0]);if(e.phase!=='MAIN'||+e.lifts!==1||+e.crane!==1)issues.push('Zone '+z+': paired rafter requires one main crane lift event')}}
 }
 return{a,issues,warn,unmatched,mapped:guidMap.size,excluded:exclusionMap.size,unverified};
}
function orders(zones,baseline=''){
 const out=[],seen=new Set();function add(name,o){const key=o.join('|');if(seen.has(key))return;seen.add(key);out.push({name,order:o,key})}
 const base=baseline.split(/[;,|]/).map(x=>x.trim()).filter(Boolean);if(base.length===zones.length&&new Set(base).size===zones.length&&base.every(z=>zones.includes(z)))add('User baseline',base);
 add('Forward',zones.slice());add('Reverse',zones.slice().reverse());
 if(zones.length<=7){function rec(o,l,h){if(o.length===zones.length){add('Contiguous '+o.join('–'),o);return}if(l>0)rec([...o,zones[l-1]],l-1,h);if(h<zones.length-1)rec([...o,zones[h+1]],l,h+1)}for(let i=0;i<zones.length;i++)rec([zones[i]],i,i)}else for(let i=1;i<zones.length-1;i++){add('Near start '+zones[i],[...zones.slice(0,i+1).reverse(),...zones.slice(i+1)]);add('Near end '+zones[i],[...zones.slice(i),...zones.slice(0,i).reverse()])}
 return out;
}
function schedule(p,c,check,scale=1){
 if(check.issues.length)return{...c,error:check.issues[0]};
 const s=check.a,paid=Math.round(s.paid*60),hook=Math.round(s.hook*60),rank=new Map(c.order.map((x,i)=>[x,i])),pos=new Map(p.zones.map((x,i)=>[x,i])),book={main:new Map(),cold:new Map(),crane:new Map()},entries=[],endById=new Map(),byId=new Map(p.events.map(e=>[e.id,e])),phaseEnd={},phaseStart={},stageEnd=new Map();let plannedMoves=0;
 const day=x=>Math.floor(x/paid),displayEnd=x=>Math.max(0,Math.ceil(x/paid));
 function findSlot(start,dur,resources){
  const cap=resources.includes('crane')?hook:paid;if(dur>cap)throw Error('Activity '+dur+' min exceeds '+cap+' min resource window; split non-lift work or review lift duration.');
  let t=Math.max(0,start); for(let tries=0;tries<12000;tries++){let d=day(t),m=t%paid;if(d>10000)throw Error('Programme exceeds 10,000 workdays');if(m+dur>cap){t=(d+1)*paid;continue}let blocked=m;for(const r of resources)for(const iv of book[r].get(d)||[])if(m<iv[1]&&m+dur>iv[0])blocked=Math.max(blocked,iv[1]);if(blocked>m){t=d*paid+blocked;continue}for(const r of resources){let b=book[r].get(d)||[];b.push([m,m+dur]);book[r].set(d,b)}return t}throw Error('Resource slot not found');
 }
 function place(e,start,move=false){
  const duration=Math.ceil(+e.minutes*(move?1:scale)),crew=e.phase==='COLD'?'cold':'main',res=[crew];if(+e.crane)res.push('crane');const deps=split(e.deps);for(const id of deps){if(!endById.has(id))throw Error(e.id+': predecessor '+id+' not available in this phase/order');start=Math.max(start,endById.get(id))}
  let t;try{t=findSlot(start,duration,res)}catch(err){throw Error(e.id+': '+err.message)}const finish=t+duration;const entry={...e,start:t,finish,day:day(t)+1,minute:t%paid,duration,crew,move};entries.push(entry);endById.set(e.id,finish);phaseStart[e.phase]=Math.min(phaseStart[e.phase]??Infinity,t);phaseEnd[e.phase]=Math.max(phaseEnd[e.phase]??0,finish);return finish;
 }
 function group(es,start){let pending=es.slice(),end=start;while(pending.length){const i=pending.findIndex(e=>split(e.deps).every(x=>endById.has(x)));if(i<0)throw Error('Phase/zone dependency conflicts with order at '+pending[0].id);const [e]=pending.splice(i,1);end=Math.max(end,place(e,start))}return end}
 const groupRank=e=>Math.max(rank.get(e.zone),rank.get(e.end||e.zone));
 try{
  let stubEnd=group(p.events.filter(e=>e.phase==='STUB'),0),stubDays=Math.max(s.stub,displayEnd(stubEnd));const startMain=stubDays*paid;let prev=startMain,lastZone=null;
  for(let i=0;i<c.order.length;i++){
   const zone=c.order[i],es=p.events.filter(e=>e.phase==='MAIN'&&groupRank(e)===i);
   if(es.length&&lastZone!==null){const minutes=Math.round(s.moveBase+s.moveStep*Math.abs(pos.get(zone)-pos.get(lastZone)));if(minutes>0){prev=place({id:'@MOVE-'+i,phase:'MAIN',type:'Estimated crane move',zone,end:zone,minutes,crane:1,lifts:0,guids:'',deps:'',evidence:'A'},prev,true);plannedMoves++}}
   prev=group(es,prev);stageEnd.set(zone,prev);if(es.length)lastZone=zone;
  }
  const mainEnd=prev;
  // Cold work can follow only the corresponding completed main zone, with the stated whole-shift handover lag.
  let coldPending=p.events.filter(e=>e.phase==='COLD').sort((a,b)=>groupRank(a)-groupRank(b));while(coldPending.length){let i=coldPending.findIndex(e=>split(e.deps).every(x=>endById.has(x)));if(i<0)throw Error('Cold-roll predecessor not available at '+coldPending[0].id);const [e]=coldPending.splice(i,1),zone=c.order[groupRank(e)],release=(displayEnd(stageEnd.get(zone)??startMain)+s.coldLag)*paid;place(e,Math.max(startMain,release))}
  let after=Math.max(mainEnd,phaseEnd.COLD||0);after=group(p.events.filter(e=>e.phase==='SECONDARY'),after);after=group(p.events.filter(e=>e.phase==='FINISH'),after);
  const totalDays=Math.max(stubDays,displayEnd(after)),mainDays=phaseEnd.MAIN===undefined?0:displayEnd(phaseEnd.MAIN)-stubDays,coldDays=phaseEnd.COLD===undefined?0:displayEnd(phaseEnd.COLD)-day(phaseStart.COLD);
  // Whole paid shifts (not hook hours). Stub allowance reserves main crew throughout even if estimated work completes early.
  const mainBooked=new Set([...book.main.keys(),...Array.from({length:stubDays},(_,i)=>i)]),coldBooked=new Set(book.cold.keys()),craneActive=[...book.crane.keys()].sort((a,b)=>a-b),craneDays=craneActive.length?(s.craneHire==='continuous'?craneActive.at(-1)-craneActive[0]+1:craneActive.length):0;
  const mainHours=mainBooked.size*s.mainCrew*s.paid,coldHours=coldBooked.size*s.coldCrew*s.paid,labourHours=mainHours+coldHours,labourCost=labourHours*s.labour;
  const liftHours=entries.filter(e=>+e.lifts===1).reduce((n,e)=>n+e.duration,0)/60,occupiedHours=entries.filter(e=>+e.crane===1).reduce((n,e)=>n+e.duration,0)/60,moveHours=entries.filter(e=>e.move).reduce((n,e)=>n+e.duration,0)/60;
  const lifts=entries.reduce((n,e)=>n+Number(e.lifts),0),mainLifts=entries.filter(e=>e.phase==='MAIN').reduce((n,e)=>n+Number(e.lifts),0),mainLiftDays=new Set(entries.filter(e=>e.phase==='MAIN'&&+e.lifts).map(e=>e.day)).size;
  const direct=s.craneRate===null||s.plantRate===null||s.fixed===null?null:labourCost+craneDays*s.craneRate+totalDays*s.plantRate+s.fixed;
  const price=direct===null?null:direct+craneDays*s.craneRate*s.craneMarkup/100+totalDays*s.plantRate*s.plantMarkup/100;
  entries.sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id));
  return {...c,entries,totalDays,stubDays,mainDays,coldDays,secondaryDays:phaseEnd.SECONDARY===undefined?0:displayEnd(phaseEnd.SECONDARY)-day(phaseStart.SECONDARY),finishDays:phaseEnd.FINISH===undefined?0:displayEnd(phaseEnd.FINISH)-day(phaseStart.FINISH),lifts,mainLifts,mainLiftDays,liftsPerDay:mainLiftDays?mainLifts/mainLiftDays:0,mainHours,coldHours,labourHours,labourCost,craneDays,cranePaid:craneDays*s.paid,liftHours,occupiedHours,moveHours,utilisation:craneDays?liftHours/(craneDays*s.paid)*100:0,plannedMoves,direct,price,stubOverrun:stubDays>s.stub};
 }catch(e){return{...c,error:e.message}}
}
function compare(p){const check=inspect(p);if(check.issues.length)return{check,results:[]};const candidates=orders(p.zones,p.baseline||''),results=candidates.map(c=>schedule(p,c,check));results.sort((a,b)=>Boolean(a.error)-Boolean(b.error)||((a.price??Infinity)-(b.price??Infinity)||0)||(a.totalDays??Infinity)-(b.totalDays??Infinity)||(a.labourHours??Infinity)-(b.labourHours??Infinity)||(b.utilisation||0)-(a.utilisation||0)||a.order.join('|').localeCompare(b.order.join('|')));return {check,results}}
function workDate(start,day){if(!start)return '';let d=new Date(start+'T00:00:00Z');let count=0;while(true){if(d.getUTCDay()!==0&&d.getUTCDay()!==6){if(++count===day)return d.toISOString().slice(0,10)}d.setUTCDate(d.getUTCDate()+1)}}
function stamp(p,c){const content=JSON.stringify([p.source,p.zones,p.settings,p.events,p.exclusions,p.scopeEvidence,c.key]);let h=2166136261;for(let i=0;i<content.length;i++)h=Math.imul(h^content.charCodeAt(i),16777619);return (h>>>0).toString(16)}
function reviewStatus(p,c,check){if(c.error)return'FAIL – schedule';let r=p.reviews?.[c.key];if(r&&r.stamp===stamp(p,c)&&r.gates.some(g=>g.status==='FAIL'))return'FAIL – reviewer';if(check.warn.length||!r||r.stamp!==stamp(p,c)||r.gates.length!==GATES.length||!r.gates.every(g=>g.status==='RECORDED'&&g.who.trim()&&g.ref.trim()))return'HOLD';return'Reviews recorded';}
return{PHASES,GATES,DEFAULT,split,round,inspect,orders,schedule,compare,workDate,stamp,reviewStatus}
});
