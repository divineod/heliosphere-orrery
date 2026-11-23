const C=require('../src/core.js'), CP=require('../src/data.js'); C.setCheckpoints(CP);
let fail=0,n=0,maxms=0; let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
for(let i=0;i<120;i++){const t=C.tFromMs(Date.parse('2026-01-01T00:00Z')+rnd()*86400e3*365*8); const site={lat:(rnd()*2-1)*(i%3==0?60:35),lon:rnd()*360-180};
 const b=C.stateAt(t); const t1=Date.now(); const p=C.planTransfer(b,site,{extra:[0.012,0.03,0.06][i%3],capture:i%2==0}); const ms=Date.now()-t1; maxms=Math.max(maxms,ms); n++;
 if(!p.ok||p.tTLI<p.tLaunch){fail++; console.log('FAIL',site.lat.toFixed(1),p.reason||p.err.toFixed(1), p.inc&&(p.inc/C.D2R).toFixed(1));}}
console.log('fails',fail,'/',n,'max ms',maxms);
