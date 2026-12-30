const assert=require('assert'),E=require('../planner-engine.js');
// the app ships with no labour rate; the tests supply one
const _E=require('../planner-engine.js');_E.DEFAULT.labour=50;

const ev=(id,phase,zone,minutes,crane=1,lifts=1,deps='')=>({id,type:'Test activity',phase,zone,end:zone,minutes,crane,lifts,deps,guids:'',evidence:'A',note:'synthetic'});
const base={name:'Test',source:{name:'test',revision:'TEST'},zones:['1','2','3'],scope:[],scopeEvidence:'Test fixture',events:[],exclusions:[],reviews:{},settings:{...E.DEFAULT,stub:6,moveBase:0,moveStep:0,coldLag:0,craneRate:3000,plantRate:0,fixed:0}};
let p={...base,events:[ev('s','STUB','1',25),...Array.from({length:120},(_,i)=>ev('m'+i,'MAIN',String(Math.floor(i/40)+1),20))]};
let r=E.compare(p);assert.equal(r.check.issues.length,0);let a=r.results.find(x=>x.key==='1|2|3');assert(!a.error);assert.equal(a.stubDays,6);assert.equal(a.mainDays,5);assert.equal(a.totalDays,11);assert.equal(a.mainLifts,120);assert.equal(a.mainHours,880);assert.equal(a.liftsPerDay,24);assert.equal(a.craneDays,11);assert.equal(E.reviewStatus(p,a,r.check),'HOLD');
p={...p,events:p.events.map(e=>e.phase==='MAIN'?{...e,minutes:24}:e)};a=E.compare(p).results.find(x=>x.key==='1|2|3');assert.equal(a.mainDays,6);assert.equal(a.totalDays,12);assert.equal(a.mainHours,960);
p={...base,settings:{...base.settings,stub:0},events:[ev('a','MAIN','1',60),ev('b','MAIN','2',60,1,1,'a'),ev('c','COLD','1',60,0,0,'a'),ev('d','MAIN','3',60,1,1,'b')]};r=E.compare(p);a=r.results.find(x=>x.key==='1|2|3');assert(!a.error);assert(r.results.find(x=>x.key==='3|2|1').error);assert.equal(a.lifts,3);assert(a.entries.find(x=>x.id==='c').start>=a.entries.find(x=>x.id==='a').finish);
let broken={...p,events:[ev('a','MAIN','1',20,1,1,'b'),ev('b','MAIN','1',20,1,1,'a')]};assert(E.inspect(broken).issues.some(x=>x.includes('cycle')));
broken={...p,events:[{...ev('a','MAIN','1',20),guids:'GUID'},{...ev('b','MAIN','2',20),guids:'GUID'}]};assert(E.inspect(broken).issues.some(x=>x.includes('Duplicate GUID')));
assert.equal(E.orders(['1','2','3','4','5','6','7']).length,64);assert.equal(E.workDate('2027-01-01',2),'2027-01-04');
p={...base,settings:{...base.settings,stub:0},events:[ev('a','MAIN','1',45),ev('b','MAIN','2',45)]};r=E.compare(p);a=r.results[0];assert(E.inspect(p).warn.length);assert.equal(E.reviewStatus(p,a,r.check),'HOLD');
console.log('PASS: 120-lift stub separation and cycle sensitivity; reverse dependency conflict; cold-roll handover; cycle and duplicate GUID detection; 64 orders; working calendar; review gating.');
