// Runs inside the page (see run.js). Returns JSON {results:[[name,ok,detail]], fp}.
(async()=>{const R=[],T=(name,ok,detail='')=>R.push([name,!!ok,String(detail).slice(0,300)]);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const MODE=window.__MODE;
try{
if(MODE==='owner'){
  S.preview=false;S.canWrite=true;render();
  for(let i=0;i<60&&shiftsArr().length<20;i++)await sleep(100);
  const sh=shiftsArr();T('recurring tasks create shifts',sh.length>=60,sh.length+' shifts');
  T('patrols at 04/12/20',sh.filter(s=>s.typeId==='patrol').every(s=>[4,12,20].includes(new ZD(s.start).getHours())),'');
  const ids=sh.filter(s=>s.start>Date.now()&&s.start<Date.now()+7*24*H).map(s=>s.id);
  await autoFill(ids,false,null,'בדיקה');await sleep(300);
  const c=buildCtx();let empty=0,hard=[];for(const s of shiftsArr().filter(s=>ids.includes(s.id)))(s.slots||[]).forEach((x,i)=>{if(!x.w)empty++;else for(const y of issues(s,i,c))if(y.b)hard.push(s.id+' '+y.t)});
  T('auto-fill fills the week',empty===0,empty+' empty');T('auto-fill breaks no hard rule',!hard.length,hard.slice(0,3).join('; '));
  T('qualified slots get qualified people',shiftsArr().every(s=>(s.slots||[]).every(x=>!x.w||!x.q||(S.workers[x.w].quals||[]).includes(x.q))));
  T('nobody on leave is scheduled',(()=>{for(const s of shiftsArr())for(const x of s.slots)if(x.w&&unavailAt(S.workers[x.w],s.start,s.end))return false;return true})());
  for(const v of ['schedule','timeline','fair','team','leave','history','settings']){S.view=v;let ok=true,err='';try{draw()}catch(e){ok=false;err=e.message}T('owner screen '+v+' draws',ok&&$('#main').innerHTML.length>200,err)}
  // series end: boundary shift follows
  const sp=S.series.sp,cutAt=zms(new ZD(Date.now()+3*24*H).getFullYear(),new ZD(Date.now()+3*24*H).getMonth(),new ZD(Date.now()+3*24*H).getDate(),8);
  const b=seriesBoundary(sp,cutAt,shiftsArr(),Date.now());T('series end cuts the boundary shift',b.length===1&&b[0].end===cutAt,JSON.stringify(b));
  T('DST: patrol hours kept over the spring clock change',seriesSlotsDue({id:'x',start:zms(2027,2,24,4),durH:8,everyH:8,end:null},zms(2027,2,29)).every(([k,a])=>[4,12,20].includes(new ZD(a).getHours())));
  // safe saves
  const s0=shiftsArr().find(s=>s.start>Date.now());T('saveSlots refuses a changed shift',await saveSlots(s0.id,slotKey([{q:'',w:'nobody'}]),s0.slots)==='conflict');
  // change history and restore
  await opFlush();await sleep(50);const n0=opsList().length;const s1=S.shifts[s0.id],other=Object.keys(S.workers).find(w=>!s1.slots.some(x=>x.w===w)&&!(S.workers[w].quals||[]).length);
  const j=s1.slots.findIndex(x=>!x.q);const was=s1.slots[j].w;
  await save('shifts',s1.id,{...s1,slots:s1.slots.map((x,i)=>i===j?{...x,w:other}:x)});await opFlush();await sleep(50);
  T('a change is logged',opsList().length===n0+1&&describeItem(opsList()[0].items[0]).includes(S.workers[other].name),opsList()[0]&&describeItem(opsList()[0].items[0]));
  let r=await restoreOp(opsList()[0],'all');await sleep(50);T('a change can be put back',S.shifts[s1.id].slots[j].w===was,JSON.stringify(r));
  T('putting back is logged too',opTitle(opsList()[0]).startsWith('החזרה'));
  await save('shifts',s1.id,{...S.shifts[s1.id],slots:S.shifts[s1.id].slots.map((x,i)=>i===j?{...x,w:other}:x)});await opFlush();await sleep(30);const opA=opsList()[0];
  await save('shifts',s1.id,{...S.shifts[s1.id],note:'later'});await opFlush();await sleep(30);
  T('a later change is reported as a conflict',(await restoreOp(opA)).conflicts?.length===1);
  r=await restoreOp(opA,'safe');await sleep(30);T('"only unchanged" leaves it',S.shifts[s1.id].slots[j].w===other&&r.skipped===1);
  // backups
  T('backup saved',await makeBackup('manual'));await sleep(50);const bk=Object.values(S.backups).sort((a,b)=>b.at-a.at)[0];
  T('backup parts fit a document',Object.values(__store.backupparts).every(d=>JSON.stringify(d).length<200000));
  const data=await loadBackup(bk.id);T('backup reads back identical',canon(data)===canon(backupData()));
  const gone=Object.keys(S.raw.shifts).slice(0,4);for(const id of gone)await remove('shifts',id);await save('workers','w3',{...S.workers.w3,name:'שונה'});await sleep(60);
  r=await restoreBackup(data,Object.keys(BK_COLS).concat('config'),'בדיקה');await sleep(100);
  T('restoring a backup brings everything back',canon(backupData())===canon(data),JSON.stringify(r));
  await backupDownload(bk.id);const f=__dl[__dl.length-1];T('backup downloads as a file',f&&JSON.parse(f.text).kind==='shift-roster-backup');
  // change notices
  S.notify=null;await housekeeping();await sleep(60);T('notice baseline created',!!__store.notify?.main&&notifyPending().length===0);
  const s2=shiftsArr().find(s=>s.start>Date.now()+H&&s.typeId==='gate'),w2=s2.slots[0].w,w3=Object.keys(S.workers).find(w=>w!==w2&&!S.workers[w].noShifts);
  await save('shifts',s2.id,{...s2,slots:[{...s2.slots[0],w:w3}]});await sleep(60);const pend=notifyPending();
  T('notice lists both people',pend.some(x=>x.w.id===w2&&x.d[0].k==='rm')&&pend.some(x=>x.w.id===w3&&x.d[0].k==='add'),pend.map(x=>x.w.name).join(','));
  await notifyMark(pend.map(x=>x.w.id));await sleep(60);T('marking clears the notice',notifyPending().length===0);
  // publish copy for the visitor test
  window.__pub=JSON.stringify(buildPublicCopy(Date.now()));T('public copy built',Object.keys(JSON.parse(window.__pub).shifts).length>10);
}

if(MODE==='rules'){
  S.preview=false;S.canWrite=true;render();
  for(let i=0;i<60&&shiftsArr().length<20;i++)await sleep(100);
  const now=Date.now(),wk=shiftsArr().filter(s=>s.start>now&&s.start<now+7*24*H);
  await autoFill(wk.map(s=>s.id),false,null,'בדיקה');await sleep(300);
  const ready=shiftsArr().filter(s=>s.typeId==='ready'&&s.start>now&&s.start<now+7*24*H),r1=cfg().rules[0];
  const all=shiftsArr();let bad=[];
  for(const s of ready){const i=ownerIdx(r1,s),p=ownerPick(r1,s,all.filter(o=>o.typeId!=='second'||!(o.slots||[]).some(x=>x.w==='w9'||x.w==='w10')));
    // the next one drives only if that keeps him within the run limit (he is not exempt)
    const w10ok=!unavailAt(S.workers.w10,s.start,s.end)&&!leaveMorningOf('w10',s)&&runLen(cfg().rules[1],s,ready.filter(o=>o.slots.some(x=>x.w==='w10')))<=2;
    const want=!unavailAt(S.workers.w9,s.start,s.end)&&!leaveMorningOf('w9',s)?'w9':w10ok?'w10':null;
    if(want&&s.slots[i].w!==want)bad.push(fDayS(s.start)+' '+fT(s.start)+' has '+wName(s.slots[i].w)+' not '+wName(want));
    if(!want&&(s.slots[i].q!=='srepl'||!s.slots[i].w))bad.push(fDayS(s.start)+' '+fT(s.start)+' fallback q='+s.slots[i].q+' w='+s.slots[i].w)}
  T('fixed driver drives, next one when he is away, replacement when both are',!bad.length,bad.slice(0,3).join('; '));
  T('both away at some point (fallback tested)',ready.some(s=>unavailAt(S.workers.w9,s.start,s.end)&&unavailAt(S.workers.w10,s.start,s.end)));
  let runs=[];for(const w of workArr()){if(w.id==='w9')continue;const mine=ready.filter(s=>s.slots.some(x=>x.w===w.id));for(const s of mine)if(runLen(cfg().rules[1],s,mine)>2)runs.push(w.name+' '+fDayS(s.start)+' '+fT(s.start))}
  T('nobody else does more than 2 standby shifts in a row',!runs.length,runs.slice(0,3).join('; '));
  const short=ready.filter(s=>s.slots.some(x=>!x.w)),sec=shiftsArr().filter(s=>s.typeId==='second'&&s.start>now&&s.start<now+7*24*H);
  T('the ready squad is always full',!short.length,short.length+' with empty places; second standby empty places: '+sec.reduce((a,s)=>a+s.slots.filter(x=>!x.w).length,0));
  // force a shortage: only 5 people free at one time; the ready squad (4) stays full, the second standby gets the rest
  {const rs=ready.find(s=>s.start>now+30*H),ss=sec.find(x=>x.start===rs.start),keep=new Set([...rs.slots.map(x=>x.w)].filter(Boolean).slice(0,2).concat(['w9']));
   const away=workArr().map(w=>w.id).filter(id=>!keep.has(id)).slice(0,workArr().length-5),old={};
   for(const id of away){old[id]=S.workers[id].unavail;S.workers[id].unavail=[...(old[id]||[]),{s:rs.start-H,e:rs.end+H,note:'t'}]}S.ver++;
   const ids=[rs.id,ss.id],ov={};for(const x of [rs,ss])ov[x.id]={...x,slots:x.slots.map(y=>({...y,w:'',lk:false}))};
   const R=await computeFill(ids,false,ov);for(const id of away)S.workers[id].unavail=old[id];S.ver++;
   const rr=R.work.find(x=>x.id===rs.id),s2=R.work.find(x=>x.id===ss.id);
   T('with too few people the ready squad stays full and the second standby is short',rr.slots.every(x=>x.w)&&s2.slots.some(x=>!x.w),rr.slots.map(x=>wName(x.w)).join('/')+' | '+s2.slots.map(x=>x.w?wName(x.w):'-').join('/'))}
  T('nobody is on two standby squads at once',!shiftsArr().some(s=>isFree(s)&&s.start>now&&s.slots.some((x,i)=>x.w&&issues(s,i,buildCtx()).some(y=>y.t.includes('בשתי כוננויות')))));
  const back=leaveRanges('w5').map(u=>u.e).find(e=>e>now);const k=dkey(back),day=shiftsArr().filter(s=>!isFree(s)&&s.start>=back&&s.start<dparse(dadd(k,1)));
  const firstW5=day.find(s=>s.slots.some(x=>x.w==='w5'));T('back from leave: first task of the day',firstW5&&firstW5.start===day[0].start,(firstW5?fT(firstW5.start):'none')+' vs '+(day[0]?fT(day[0].start):''));
  const rf=ruleFindings(now,now+7*24*H);T('health check: no rule findings after auto-fill',!rf.length,rf.slice(0,3).join('; '));
  // a manual change that breaks the owner rule is reported
  const s0=ready.find(s=>s.slots[ownerIdx(r1,s)].w==='w9'),i0=ownerIdx(r1,s0);
  await save('shifts',s0.id,{...s0,slots:s0.slots.map((x,i)=>i===i0?{...x,w:'w4'}:x)});await sleep(80);
  T('owner slot given to someone else is reported',ruleFindings(now,now+7*24*H).some(t=>t.includes(wName('w9'))));
  // rules editor
  S.view='settings';draw();T('settings lists the rules',$('#main').textContent.includes('תמיד ב'+qualName('sdrv'))&&$('#main').textContent.includes('לא יותר מ-2'));
  ruleModal(null);const m=$('#modal');m.querySelector('#r-kind').value='maxRun';m.querySelector('#r-kind').onchange();m.querySelector('#r-n').value='3';m.querySelector('[data-rm="gate"]').checked=true;m.querySelector('#r-save').click();await sleep(120);
  T('a new rule can be added',(cfg().rules||[]).some(r=>r.kind==='maxRun'&&r.n===3&&r.types[0]==='gate'),JSON.stringify(cfg().rules.slice(-1)));
  // sick call: w4 away for the next 24 hours, refilled
  const aff=shiftsArr().filter(s=>s.end>Date.now()&&s.start<Date.now()+24*H&&s.slots.some(x=>x.w==='w4'));
  sickModal('w4');const d=$('#modal');d.querySelector('#sk-calc').click();for(let i=0;i<80&&!d.querySelector('.skplan');i++)await sleep(100);
  T('sick call shows two options',d.querySelectorAll('.skplan').length===2,d.querySelector('#sk-out').textContent.slice(0,120));
  d.querySelector('#sk-go').click();for(let i=0;i<100&&S.workers.w4.unavail.length<1;i++)await sleep(100);await sleep(600);await opFlush();await sleep(80);
  T('sick call saves the absence',(S.workers.w4.unavail||[]).some(u=>u.note==='מחלה'));
  T('sick call refills his tasks',aff.length>0&&aff.every(s=>!S.shifts[s.id].slots.some(x=>x.w==='w4')),aff.length+' tasks');
  T('sick call is one history entry',opsList()[0]&&opsList()[0].label.includes('לא זמין')&&opsList()[0].items.some(it=>it.col==='workers'),opsList()[0]?.label);
  // people vs places
  const cap=capacity(dkey(Date.now()),28);T('people vs places: 28 days',cap.length===28&&cap.every(x=>isFinite(x.need)&&isFinite(x.on)),JSON.stringify(cap[0]));
  T('people vs places counts the standby squads',cap[1].need>=8,cap[1].need);
  const all0=capacity(dkey(Date.now()),3,()=>true);T('nobody on base shows as short',all0.every(x=>capLevel(x)==='b'));
  S.view='schedule';S.mode='tasks';draw();T('week card and people panel on the schedule screen',!!$('#main .week')&&!!$('#main .cap'));
  T('week summary text',weekText().startsWith('סיכום השבוע'),weekText().split('\n')[0]);
  S.view='leave';draw();T('leave plan screen shows people vs places',!!$('#main .cap'));
  // swap request applied by the manager from the link
  const s1=shiftsArr().find(s=>s.typeId==='gate'&&s.start>Date.now()+2*H&&s.slots[0].w),pid=s1.slots[0].w,cs=swapCands(s1,0,pid);
  T('swap candidates found',cs.length>0,cs.map(r=>r.w.name).join(','));
  location.hash=`#swap/${s1.id}/0/${cs[0].w.id}`;await sleep(150);draw();await sleep(50);
  T('swap link opens the confirm dialog',$('#modal').textContent.includes('אישור החלפה'),$('#modal').textContent.slice(0,80));
  $('#modal #sw-go').click();await sleep(200);T('swap applied and locked',S.shifts[s1.id].slots[0].w===cs[0].w.id&&S.shifts[s1.id].slots[0].lk);
  window.__pub=JSON.stringify(buildPublicCopy(Date.now()));
}
if(MODE==='rteam'){
  const wid=location.hash.slice(4);S.view='schedule';draw();
  const b=$('#main [data-act="cant"]');T('team: "can\'t make it" button on coming shifts',!!b);
  if(b){b.click();await sleep(80);const t=$('#modal').textContent;T('team: request lists who can swap',t.includes('יכולים להחליף')||t.includes('לא מצאתי'),t.slice(0,140));
    T('team: request message carries swap links when the app link is set',!APP_URL||$('#modal textarea').value.includes('#swap/'))}
}
if(MODE==='team'||MODE==='public'){
  const wid=location.hash.slice(4);T(MODE+': personal link opens that person',S.dayMode==='person'&&S.dayPerson===wid);
  T(MODE+': personal tools shown',!!$('#main [data-act="me-ics"]'));
  const now=Date.now(),cur=myShifts(wid,now,dataTo());T(MODE+': person has shifts',cur.length>0,cur.length);
  const f2=cur.map(fpOf).slice(1);ls.set('seen:'+wid,{to:dataTo(),at:now-H,l:f2});draw();
  T(MODE+': change since last visit shown',($('#main .menews')?.textContent||'').includes('נוספה'));
  $('#main [data-act="me-seen"]').click();await sleep(80);T(MODE+': dismissing it works',!$('#main .menews'));
  $('#main [data-act="me-ics"]').click();await sleep(300);const f=__dl[__dl.length-1];
  T(MODE+': calendar file',MODE==='public'||(f&&(f.text.match(/BEGIN:VEVENT/g)||[]).length===icsFor(wid).n),f?.filename);
  for(const v of ['schedule','leave']){S.view=v;let ok=true;try{draw()}catch(e){ok=false}T(MODE+' screen '+v+' draws',ok)}
  S.view='history';draw();T(MODE+': no history screen',S.view==='schedule');
}
// device-clock fingerprint: must be the same whatever TZ the device uses
const fp=[...shiftsArr().slice(0,80).map(s=>s.id+dkey(s.start)+fDayS(s.start)+fT(s.start)+fT(s.end)+timeFactor(s.start,s.end).toFixed(3)),
  ...Object.values(S.workers).map(w=>leaveRanges(w.id).map(u=>fDayS(u.s)+fT(u.s)+fT(u.e)).join(','))].join(';');
return JSON.stringify({results:R,fp,pub:window.__pub||null})}
catch(e){R.push(['no exception',false,e.stack]);return JSON.stringify({results:R,fp:''})}})()
