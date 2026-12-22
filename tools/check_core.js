// Health check of a window: empty slots, hard conflicts, leave mornings, rest, 3am->7am, nights in a row, hours.
(()=>{const A=%FROM%,B=%TO%;const sh=Object.values(S.shifts).filter(s=>s.end>A&&s.start<B).sort((a,b)=>a.start-b.start);
const act=Object.values(S.workers).filter(w=>w.active!==false&&!w.noShifts&&!w.end);const c=buildCtx();const N=id=>S.workers[id]?.name||'—';const o=[];
const D=s=>fDayS(s.start)+' '+fT(s.start)+' '+typeOf(s).name;
o.push('EMPTY: '+(sh.filter(s=>s.slots.some(z=>!z.w)).map(D).join('; ')||'none'));
const rest=[],lm=[],hard=[];sh.forEach(s=>s.slots.forEach((z,i)=>issues(s,i,c).forEach(x=>{const d=D(s)+' '+N(z.w);if(x.b)hard.push(d+': '+x.t);else if(x.lm)lm.push(d+(s.end>leaveMorningOf(z.w,s)-4*36e5?' PAST 06:00':''));else{const m=x.t.match(/חסרות ([\d.]+)/);if(m)rest.push(d+' -'+m[1]+'h')}})));
o.push('HARD: '+(hard.join('; ')||'none'));o.push('LEAVE MORNING ('+lm.length+'): '+lm.join('; '));o.push('REST ('+rest.length+'): '+rest.join('; '));
const b37=[],nights=[],hrs=[];for(const w of act){const l=sh.filter(s=>s.slots.some(z=>z.w===w.id));
 for(let i=1;i<l.length;i++){const e=new Date(l[i-1].end),st=new Date(l[i].start);if((l[i].start-l[i-1].end)/36e5<6&&e.getHours()>=2&&e.getHours()<=4&&st.getHours()>=6&&st.getHours()<=8)b37.push(w.name+' '+fDayS(l[i].start))}
 const nd=[...new Set(l.filter(s=>{const h=new Date(s.start).getHours();return h>=22||h<5}).map(s=>Math.floor((s.start-8*36e5+new Date(s.start).getTimezoneOffset()*-6e4)/864e5)))].sort((a,b)=>a-b);let run=1;for(let i=1;i<nd.length;i++){run=nd[i]-nd[i-1]===1?run+1:1;if(run>=3)nights.push(w.name+' '+run)}
 hrs.push(w.name+' '+Math.round(l.reduce((a,s)=>a+(Math.min(s.end,B)-Math.max(s.start,A))/36e5,0))+'h')}
o.push('3am->7am: '+(b37.join('; ')||'none'));o.push('3+ NIGHTS IN A ROW: '+(nights.join('; ')||'none'));o.push('HOURS IN WINDOW: '+hrs.join(' | '));
return JSON.stringify({log:o.join('\n'),out:{}})})()
