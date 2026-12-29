// Loads the app page in jsdom with an in-memory database (queries, live listeners, 256 KiB document limit) and a
// fake downloads capability, runs a test script inside the page and prints what it returns.
// node tests/harness.js <page.html> <data dir | fixture.json> <script.js>
// env: TZ (device clock, default Asia/Jerusalem), VIEWER=team (not a manager), NODB=1 (public copy), HASH, BOOTMS
process.env.TZ=process.env.TZ||'Asia/Jerusalem';
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');const path=require('path');
const [HTML,R,CORE]=process.argv.slice(2);const store={},log=[],downloads=[];const qsubs=[],dsubs=[];
if(R&&R.endsWith('.json'))Object.assign(store,JSON.parse(fs.readFileSync(R,'utf8')));
else if(R&&fs.existsSync(R))for(const c of fs.readdirSync(R)){store[c]={};for(const f of fs.readdirSync(path.join(R,c)))store[c][f.slice(0,-5)]=JSON.parse(fs.readFileSync(path.join(R,c,f)))}
const clone=o=>o===undefined?undefined:JSON.parse(JSON.stringify(o));
const merge=(a,b)=>{for(const [k,v] of Object.entries(b)){if(v&&typeof v==='object'&&!Array.isArray(v)&&a[k]&&typeof a[k]==='object'&&!Array.isArray(a[k]))merge(a[k],v);else a[k]=clone(v)}return a};
function runQ(c,f){let l=Object.entries(store[c]||{}).map(([id,d])=>({id,d}));
  for(const [k,op,v] of f.w){l=l.filter(x=>{const a=x.d[k];return op==='<'?a<v:op==='<='?a<=v:op==='>'?a>v:op==='>='?a>=v:op==='=='?a===v:op==='!='?a!==v:true})}
  if(f.o){const [k,dir]=f.o;l.sort((x,y)=>((x.d[k]>y.d[k])-(x.d[k]<y.d[k]))*(dir==='desc'?-1:1))}else l.sort((x,y)=>x.id<y.id?-1:1);
  if(f.l)l=l.slice(0,f.l);const docs=l.map(x=>({id:x.id,exists:true,data:()=>clone(x.d),metadata:{fromCache:false}}));return {docs,size:docs.length,empty:!docs.length,metadata:{fromCache:false},docChanges:()=>[]}}
function fire(c){setTimeout(()=>{for(const s of qsubs)if(s.c===c)s.f(runQ(c,s.q));for(const s of dsubs)if(s.c===c)s.f(dsnap(c,s.id))},3)}
const dsnap=(c,id)=>{const d=store[c]?.[id];return {id,exists:!!d,data:()=>clone(d),metadata:{fromCache:false}}};
const size=b=>Buffer.byteLength(JSON.stringify(b));
const docRef=(c,id)=>({id,get:async()=>dsnap(c,id),
  set:async b=>{if(size(b)>262144)throw {code:'invalid_argument',message:'too large '+size(b)};log.push(['set',c,id]);(store[c]=store[c]||{})[id]=clone(b);fire(c)},
  update:async b=>{log.push(['update',c,id]);if(!store[c]?.[id])throw {code:'invalid_argument'};merge(store[c][id],b);if(size(store[c][id])>262144)throw {code:'invalid_argument'};fire(c)},
  delete:async()=>{log.push(['delete',c,id]);if(store[c])delete store[c][id];fire(c)},
  onSnapshot:f=>{dsubs.push({c,id,f});setTimeout(()=>f(dsnap(c,id)),3);return()=>{}}});
let n=0;
function query(c,q){return {where:(k,op,v)=>query(c,{...q,w:[...q.w,[k,op,v]]}),orderBy:(k,dir)=>query(c,{...q,o:[k,dir||'asc']}),limit:l=>query(c,{...q,l}),
  get:async()=>runQ(c,q),onSnapshot:f=>{qsubs.push({c,q,f});setTimeout(()=>f(runQ(c,q)),3);return()=>{}}}}
const db={collection:c=>({...query(c,{w:[]}),doc:id=>docRef(c,id||('new'+(++n)))}),doc:p=>{const [c,id]=p.split('/');return docRef(c,id)}};
const owner=process.env.VIEWER!=='team';
(async()=>{const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>{if(!/scrollTo|navigation/.test(e.message))errs.push(String(e.message||e).slice(0,300))});
  let page=fs.readFileSync(HTML,'utf8');if(process.env.PUBSNAP)page=page.replace(/<script type="application\/json" id="pubsnap">[\s\S]*?<\/script>/,()=>'<script type="application/json" id="pubsnap">'+fs.readFileSync(process.env.PUBSNAP,'utf8').replace(/</g,'\\u003c')+'</script>');
  const dom=new JSDOM('<!doctype html><html><head></head><body>'+page+'</body></html>',{url:'https://x.test/'+(process.env.HASH||''),runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){w.__log=log;w.__store=store;w.__dl=downloads;w.__errs=errs;
      if(process.env.NODB)return;
      w.claude={use:async k=>k==='db'?db:k==='user'?{isOwner:async()=>owner,canEdit:async()=>owner,id:async()=>owner?'u_owner':'u_team'}:k==='downloads'?{save:async o=>{const text=await new Promise(r=>{const fr=new w.FileReader();fr.onload=()=>r(fr.result);fr.readAsText(o.data)});downloads.push({filename:o.filename,text})}}:null}}});
  await new Promise(r=>setTimeout(r,+(process.env.BOOTMS||2500)));
  const out=await dom.window.eval(fs.readFileSync(CORE,'utf8'));console.log(out);if(errs.length)console.log('PAGE ERRORS',JSON.stringify(errs));
  if(process.env.SAVE_STORE){fs.writeFileSync(process.env.SAVE_STORE,JSON.stringify(store))}process.exit(0)})();
