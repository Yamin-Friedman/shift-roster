// Run a "core" script inside the app against a local copy of the database.
// Usage: node run_core.js <shift-roster.html> <liveDir> <core.js> [FROM_ISO] [TO_ISO] [out.json]
// The core is evaluated inside the page (it can use S, buildCtx, issues, typeOf, ...).
// %FROM% / %TO% / %NOW% in the core are replaced with epoch ms. The core returns JSON {log, out}.
process.env.TZ = process.env.TZ || 'Asia/Jerusalem';
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');const path=require('path');
const [HTML,R,CORE,FROM,TO,OUT]=process.argv.slice(2);
const store={};
for(const c of ['workers','tasktypes','shifts','config','leaveplans','series','leavereq','art']){store[c]={};const d=path.join(R,c);if(fs.existsSync(d))for(const f of fs.readdirSync(d))store[c][f.slice(0,-5)]=JSON.parse(fs.readFileSync(path.join(d,f)))}
const clone=o=>JSON.parse(JSON.stringify(o));
const snap=c=>({docs:Object.entries(store[c]||{}).map(([id,d])=>({id,exists:true,data:()=>clone(d)})),metadata:{fromCache:false}});
const docRef=(c,id)=>({id,set:async()=>{},delete:async()=>{},onSnapshot:f=>{setTimeout(()=>{const d=store[c]?.[id];f({id,exists:!!d,data:()=>d&&clone(d),metadata:{fromCache:false}})},5);return()=>{}}});
const db={collection:c=>({doc:id=>docRef(c,id),onSnapshot:f=>{setTimeout(()=>f(snap(c)),5);return()=>{}}}),doc:p=>{const [c,id]=p.split('/');return docRef(c,id)}};
(async()=>{
  const dom=new JSDOM('<!doctype html><html><head></head><body>'+fs.readFileSync(HTML,'utf8')+'</body></html>',{url:'https://x.test/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(w){w.claude={use:async k=>k==='db'?db:k==='user'?{isOwner:async()=>true,canEdit:async()=>true}:null}}});
  await new Promise(r=>setTimeout(r,2500));
  const ms=s=>s?String(Date.parse(s)):'0';
  const src=fs.readFileSync(CORE,'utf8').replace(/%NOW%/g,String(Date.now())).replace(/%FROM%/g,FROM?ms(FROM):String(Date.now())).replace(/%TO%/g,TO?ms(TO):'9e15');
  const r=JSON.parse(dom.window.eval(src));console.log(r.log);if(OUT)fs.writeFileSync(OUT,JSON.stringify(r.out||{}));process.exit(0)})();
