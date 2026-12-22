// Whole-rotation load per person (the app's fairness measure: weighted hours + credit for leave/absence).
// out = {workerId: load}; log = sorted table.
(()=>{const c=buildCtx();const act=Object.values(S.workers).filter(w=>w.active!==false&&!w.noShifts&&!w.end);
const r=act.map(w=>[w.name,c.load[w.id]||0]).sort((a,b)=>b[1]-a[1]);const v=r.map(x=>x[1]),m=v.reduce((a,b)=>a+b,0)/v.length;
return JSON.stringify({log:r.map(([n,l])=>n+' '+l.toFixed(1)+' ('+(l-m>=0?'+':'')+(l-m).toFixed(1)+')').join('\n')+'\nspread '+(Math.max(...v)-Math.min(...v)).toFixed(1),out:Object.fromEntries(Object.values(S.workers).map(w=>[w.id,c.load[w.id]||0]))})})()
