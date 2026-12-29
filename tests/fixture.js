// A made-up team for the tests (no real people): 12 people, three recurring tasks starting today (Israel time),
// one approved leave plan and one absence. Times are relative to today so the tests run on any date.
const H=3600e3;
function ilParts(t){const p={};for(const x of new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jerusalem',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date(t)))p[x.type]=+x.value;return p}
// Israel wall-clock time -> ms
function il(y,m,d,h=0){const u=Date.UTC(y,m-1,d,h);let t=u;for(let i=0;i<3;i++){const p=ilParts(t);t+=u-Date.UTC(p.year,p.month-1,p.day,p.hour%24,p.minute)}return t}
function key(t){const p=ilParts(t);return `${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`}
module.exports=function make(now=Date.now(),variant=''){
  const p=ilParts(now),day0=il(p.year,p.month,p.day),at=(d,h)=>{const q=ilParts(day0+d*24*H+12*H);return il(q.year,q.month,q.day,h)},k=d=>key(day0+d*24*H+12*H);
  const workers={};
  for(let i=1;i<=12;i++)workers['w'+i]={name:'עובד '+i,active:true,quals:i<=3?['leader']:i<=6?['driver']:i===7?['medic']:[],prefs:[],unavail:[],start:k(-30)};
  workers.w11.unavail=[{s:at(3,8),e:at(4,8),note:'תור'}];workers.w12.noLeave=true;
  const tasktypes={
    patrol:{name:'סיור',durH:8,slots:['leader','driver','',''],weight:1,restH:8,restPrefH:16,nightRunMax:2,color:2},
    kitchen:{name:'מטבח',durH:12,slots:['',''],weight:1.5,restH:12,color:5},
    gate:{name:'ש״ג',durH:4,slots:[''],weight:1,restH:4,color:8}};
  const series={
    sp:{typeId:'patrol',start:at(0,4),end:null,everyH:8,durH:8,slots:['leader','driver','',''],skip:[],exclude:[]},
    sk:{typeId:'kitchen',start:at(0,7),end:null,everyH:24,durH:12,slots:['',''],skip:[],exclude:[]},
    sg:{typeId:'gate',start:at(0,0),end:null,everyH:4,durH:4,slots:[''],skip:[],exclude:[]}};
  const config={main:{quals:[{id:'leader',name:'מפקד',short:'מפקד'},{id:'driver',name:'נהג',short:'נהג'},{id:'medic',name:'חובש'}],restRatio:2,prefTol:6}};
  const leaveplans={lp1:{name:'תוכנית בדיקה',status:'approved',start:k(0),days:14,off:{w1:[k(2),k(3)],w5:[k(5),k(6)],w8:[k(9),k(10)]},minPresent:6,minQual:{leader:1},maxGap:10,createdAt:now-H}};
  if(variant==='rules'){
    // standby team like a ready squad (always 4, a fixed driver) beside a second standby that takes any shortage
    config.main.quals.push({id:'sdrv',name:'נהג כוננות'},{id:'srepl',name:'מחליף נהג'});
    for(const w of Object.values(workers))w.quals=[...w.quals,'srepl'];
    tasktypes.ready={name:'כיתת כוננות',durH:8,slots:['leader','sdrv','',''],weight:0,color:1};
    tasktypes.second={name:'כוננות ב',durH:8,slots:['','','',''],weight:0,color:3};
    delete tasktypes.patrol;delete tasktypes.kitchen;delete series.sp;delete series.sk;
    series.sr={typeId:'ready',start:at(0,6),end:null,everyH:8,durH:8,slots:['leader','sdrv','',''],skip:[],exclude:[]};
    series.s2={typeId:'second',start:at(0,6),end:null,everyH:8,durH:8,slots:['','','',''],skip:[],exclude:[]};
    // w9 is the fixed driver, w10 the next one; both away on day 5
    leaveplans.lp1.off={w9:[k(2),k(3),k(5)],w10:[k(5)],w5:[k(5),k(6)]};
    config.main.rules=[{id:'r1',kind:'owner',types:['ready'],q:'sdrv',people:['w9','w10'],dual:true,fallbackQ:'srepl'},
      {id:'r2',kind:'maxRun',types:['ready'],n:2,exempt:['w9']},{id:'r3',kind:'order',first:['ready'],last:['second']}];
    config.main.returnFirst=true;
  }
  return {workers,tasktypes,series,config,leaveplans,shifts:{},leavereq:{},art:{}};
};
if(require.main===module)process.stdout.write(JSON.stringify(module.exports(Date.now(),process.argv[2]||'')));
