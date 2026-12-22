process.env.TZ='Asia/Jerusalem';
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const R=process.argv[2],MODE=process.argv[3],OUT=process.argv[4];
const store={workers:{},tasktypes:{},shifts:{},config:{},leaveplans:{},leavereq:{},series:{},art:{},leavepub:{}};
for(const c of ['workers','tasktypes','shifts','config','leaveplans','series','leavereq']) for(const f of fs.readdirSync(path.join(R,c))) store[c][f.slice(0,-5)]=JSON.parse(fs.readFileSync(path.join(R,c,f)));
const store0=JSON.parse(JSON.stringify(store.shifts));
const clone=o=>JSON.parse(JSON.stringify(o));const subs={};const emit=c=>(subs[c]||[]).forEach(f=>f());
const snap=c=>({docs:Object.entries(store[c]||{}).map(([id,d])=>({id,exists:true,data:()=>clone(d)})),metadata:{fromCache:false}});
const docRef=(c,id)=>({id,set:async d=>{(store[c]=store[c]||{})[id]=clone(d);setTimeout(()=>emit(c),0)},delete:async()=>{},onSnapshot:f=>{setTimeout(()=>{const d=store[c]?.[id];f({id,exists:!!d,data:()=>d&&clone(d),metadata:{fromCache:false}})},5);return()=>{}}});
const db={collection:c=>({doc:id=>docRef(c,id||Math.random().toString(36).slice(2)),onSnapshot:f=>{const g=()=>f(snap(c));(subs[c]=subs[c]||[]).push(g);setTimeout(g,5);return()=>{}}}),doc:p=>{const [c,id]=p.split('/');return docRef(c,id)}};
(async()=>{const vc=new VirtualConsole();
  const dom=new JSDOM('<!doctype html><html><head></head><body>'+fs.readFileSync('../shift-roster.html','utf8')+'</body></html>',{url:'https://x.test/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.claude={use:async k=>k==='db'?db:k==='user'?{isOwner:async()=>true,canEdit:async()=>true}:null}}});
  const w=dom.window;await sleep(2500);w.eval('S.canWrite=true;S.preview=false');if(process.env.IT){const src=w.eval('optimize.toString()').replace('const N=iters||Math.min(80000,5000+mov.length*600)','const N=iters||'+process.env.IT);w.eval('optimize='+src)}
  const defs=()=>w.eval(`(()=>{const c=buildCtx();let n=0,t=0;for(const s of Object.values(S.shifts))if(!isFree(s)&&s.start>Date.now())s.slots.forEach(x=>{if(x.w){const r=restCheck(c.iv[x.w],s.start,s.end,s.id);if(r.deficit>0.01){n++;t+=r.deficit}}});return n+' / '+t.toFixed(1)+'h'})()`);
  // clear conflicts
  const cleared=JSON.parse(w.eval(`JSON.stringify((()=>{const out=[];for(const s of Object.values(S.shifts)){if(s.start<=Date.now())continue;s.slots.forEach((x,i)=>{if(x.w&&S.workers[x.w]&&(unavailAt(S.workers[x.w],s.start,s.end)||(s.start>Date.now()&&nightRepeat(s,Object.values(S.shifts).filter(o=>o!==s&&o.start<s.start&&o.slots.some(y=>y.w===x.w))))))out.push([s.id,i,S.workers[x.w].name])})}return out})())`));
  console.log('conflicts',JSON.stringify(cleared));
  const ov={};for(const [id,i] of cleared){const s=ov[id]||(ov[id]=JSON.parse(w.eval(`JSON.stringify(S.shifts['${id}'])`)));s.slots[i].w=''}
  let ids=Object.keys(ov);
  if(process.env.UPTO){await w.eval(`(async()=>{for(const sr of Object.values(S.series))await ensureOne({...sr},${process.env.UPTO})})()`);await sleep(1500);console.log('generated',Object.keys(store.shifts).filter(k=>!store0[k]).length)}
  if(MODE==='empty'){ids=JSON.parse(w.eval(`JSON.stringify(Object.values(S.shifts).filter(s=>!isFree(s)&&s.start>Date.now()&&s.slots.some(x=>!x.w)).map(s=>s.id))`))}
  if(MODE==='all'){ids=JSON.parse(w.eval(`JSON.stringify(Object.values(S.shifts).filter(s=>!isFree(s)&&s.start>=Math.max(Date.now()+3600e3,${+process.env.FROM||0})&&s.start<${+process.env.TO||9e15}).map(s=>s.id))`));ids=[...new Set([...ids,...Object.keys(ov)])]}
  if(MODE.startsWith('win')){const [a,b]=MODE.slice(3).split('-');ids=JSON.parse(w.eval(`JSON.stringify(Object.values(S.shifts).filter(s=>!isFree(s)&&s.start>=new Date(2026,${+process.env.MON||11},${a},0).getTime()&&s.start<new Date(2026,${+process.env.MON||11},${b},12).getTime()).map(s=>s.id))`));ids=[...new Set([...ids,...Object.keys(ov)])]}
  await w.eval(`autoFill(${JSON.stringify(ids)},false,${JSON.stringify(ov)},'')`);await sleep(600);
  console.log(MODE,'window shifts',ids.length,'rest after',defs());
  for(const k of Object.keys(store.shifts))if(!store0[k])store0[k]={slots:store.shifts[k].slots.map(()=>({w:''})),start:store.shifts[k].start};
  const nm=JSON.parse(w.eval('JSON.stringify(Object.fromEntries(Object.values(S.workers).map(x=>[x.id,x.name])))'));let ch=0;const changed={};
  for(const [id,s] of Object.entries(store.shifts)){const a=store0[id];if(!a)continue;const x=a.slots.map(y=>y.w||''),y=s.slots.map(z=>z.w||'');if(JSON.stringify(x)!==JSON.stringify(y)){ch++;changed[id]=s;console.log(id,new Date(s.start).toLocaleString('he-IL',{weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}),w.eval(`typeOf(S.shifts['${id}']).name`),x.map(k=>nm[k]||'-').join(','),'→',y.map(k=>nm[k]||'-').join(','))}}
  console.log('changed shifts',ch);if(OUT)fs.writeFileSync(OUT,JSON.stringify(changed));
  const left=JSON.parse(w.eval(`JSON.stringify((()=>{const out=[];for(const s of Object.values(S.shifts)){if(s.start<=Date.now())continue;s.slots.forEach((x,i)=>{if(x.w&&S.workers[x.w]&&unavailAt(S.workers[x.w],s.start,s.end))out.push(s.id)})}return out})())`));console.log('conflicts left',left.length);
  process.exit(0)})();
