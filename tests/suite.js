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
