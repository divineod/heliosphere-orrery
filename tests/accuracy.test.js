const C=require('../src/core.js'), CP=require('../src/data.js'), truth=require('./truth.json');
C.setCheckpoints(CP);
const iso=t=>new Date(C.msFromT(t)).toISOString().slice(0,16);
// 1. accuracy vs DE421
let s=C.loadCheckpoint(CP[126]); let E0=C.energy(s), maxM=0,maxE=0; const marks={730:0,1460:0,2920:0,7296:0};
let t1=Date.now();
for(let k=1;k<truth.length;k++){const r=truth[k]; C.advance(s,C.tFromJD(r[0]));
  const m=C.rel(s,2,1), tm=[r[13]-r[7],r[14]-r[8],r[15]-r[9]]; const e=C.rel(s,1,0), te=[r[7]-r[1],r[8]-r[2],r[9]-r[3]];
  maxM=Math.max(maxM,C.len(C.sub(m,tm))); maxE=Math.max(maxE,C.len(C.sub(e,te)));
  if(k in marks) console.log('after',k/4,'d: max Moon geocentric err',maxM.toFixed(1),'km; Earth helio err',maxE.toFixed(0),'km');}
console.log('5y integ ms',Date.now()-t1,'energy drift',((C.energy(s)-E0)/E0).toExponential(2));
// 2. eclipses
s=C.loadCheckpoint(CP[126]); 
for(const kind of ['lunar','solar']){let c=C.clone(s); for(let i=0;i<7;i++){const e=C.findEclipse(c,kind,400); if(!e)break; console.log(kind,iso(e.t),e.type,e.mag.toFixed(3)); c=C.stateAt(e.t+86400*5);}}
// phase
console.log('full',iso(C.findPhase(s,Math.PI)),'new',iso(C.findPhase(s,0)));
// 3. libration range
s=C.loadCheckpoint(CP[126]); let mn=[9,9],mx=[-9,-9];
for(let d=0;d<400;d+=0.25){C.advance(s,s.t+21600); const l=C.libration(s); mn=[Math.min(mn[0],l.lon),Math.min(mn[1],l.lat)]; mx=[Math.max(mx[0],l.lon),Math.max(mx[1],l.lat)];}
console.log('libration lon',mn[0].toFixed(2),mx[0].toFixed(2),'lat',mn[1].toFixed(2),mx[1].toFixed(2));
// 4. planner
const sites=[{name:'KSC',lat:28.57,lon:-80.65},{name:'Kourou',lat:5.24,lon:-52.77},{name:'Baikonur',lat:45.96,lon:63.31},{name:'Sydney',lat:-33.9,lon:151.2}];
for(const d of ['2026-11-14T14:05Z','2027-03-01T00:00Z','2028-07-20T06:00Z']) for(const site of sites){
  const b=C.stateAt(C.tFromMs(Date.parse(d))); t1=Date.now(); const p=C.planTransfer(b,site,{});
  if(!p.path){console.log(d,site.name,p.reason);continue;}
  console.log(d,site.name,'ok',p.ok,'err',p.err.toFixed(2),'launch',iso(p.tLaunch),'coast',((p.tTLI-p.tLaunch)/60).toFixed(1),'min dvTLI',p.dvTLI.toFixed(3),'tof',((p.tPeri-p.tTLI)/86400).toFixed(2),'d periAlt',(p.rPeri-1737.4).toFixed(1),'LOI',p.dvLOI.toFixed(3),'inc',(p.inc/C.D2R).toFixed(1),'pts',p.path.length,'ms',Date.now()-t1);
}
