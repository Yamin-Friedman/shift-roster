process.env.TZ='Asia/Jerusalem';
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const store={workers:{},tasktypes:{},shifts:{},config:{},leaveplans:{},leavereq:{},series:{},art:{},leavepub:{}};
// Usage: node mkpub.js <liveDir> [shift-roster.html]  — rebuilds the embedded public snapshot in the HTML
const R=process.argv[2]||'../live';const HTML=process.argv[3]||'../shift-roster.html';for(const c of ['workers','tasktypes','shifts','config','leaveplans','art']) for(const f of fs.readdirSync(path.join(R,c))) store[c][f.slice(0,-5)]=JSON.parse(fs.readFileSync(path.join(R,c,f)));
const clone=o=>JSON.parse(JSON.stringify(o));
const snap=c=>({docs:Object.entries(store[c]||{}).map(([id,d])=>({id,exists:true,data:()=>clone(d)})),metadata:{fromCache:false}});
const docRef=(c,id)=>({id,set:async()=>{},delete:async()=>{},onSnapshot:f=>{setTimeout(()=>{const d=store[c]?.[id];f({id,exists:!!d,data:()=>d&&clone(d),metadata:{fromCache:false}})},5);return()=>{}}});
const db={collection:c=>({doc:id=>docRef(c,id),onSnapshot:f=>{setTimeout(()=>f(snap(c)),5);return()=>{}}}),doc:p=>{const [c,id]=p.split('/');return docRef(c,id)}};
(async()=>{const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(String(e.message||e)));
  const src=fs.readFileSync(HTML,'utf8');
  const dom=new JSDOM('<!doctype html><html><head></head><body>'+src+'</body></html>',{url:'https://x.test/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.claude={use:async k=>k==='db'?db:k==='user'?{isOwner:async()=>true}:null}}});
  const w=dom.window;await sleep(800);
  const snapJson=w.eval('JSON.stringify(buildPublicCopy(Date.now()))');const P=JSON.parse(snapJson);
  const out=src.replace(/<script type="application\/json" id="pubsnap">[\s\S]*?<\/script>/,()=>'<script type="application/json" id="pubsnap">'+snapJson.replace(/</g,'\\u003c')+'</script>');
  fs.writeFileSync(HTML,out);
  const lp=Object.values(P.leave||{})[0];
  console.log('shifts',Object.keys(P.shifts).length,'| workers',Object.keys(P.workers).length,'| art',Object.keys(P.art).length,'| leave plans',Object.keys(P.leave||{}).length,'| leave days',lp&&Object.values(lp.off).reduce((a,l)=>a+l.length,0),'| matches approved:',lp&&JSON.stringify(lp.off)===JSON.stringify(Object.fromEntries(Object.entries(Object.values(store.leaveplans).filter(p=>p.status==='approved').pop().off).map(([k,v])=>[k,[...v].sort()]))),'| errors',errs);
  process.exit(0)})();
