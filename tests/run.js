#!/usr/bin/env node
// Automatic tests: node tests/run.js  (needs jsdom: cd tools && npm install)
// Runs the app on a made-up team as a manager under three device time zones, then as a team member and as a
// visitor of the public link, and checks scheduling, history, backups, change notices and the personal view.
const {execFileSync}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const root=path.join(__dirname,'..'),page=process.env.PAGE||path.join(root,'app/shift-roster.html'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'roster-test-'));
const fx=path.join(tmp,'fixture.json');fs.writeFileSync(fx,JSON.stringify(require('./fixture')()));
const fxr=path.join(tmp,'fixture-rules.json');fs.writeFileSync(fxr,JSON.stringify(require('./fixture')(Date.now(),'rules')));
const NODE_PATH=[process.env.NODE_PATH,path.join(root,'tools/node_modules'),path.join(root,'node_modules')].filter(Boolean).join(path.delimiter);
function run(mode,env,data=fx){const core=path.join(tmp,'core-'+mode+'.js');fs.writeFileSync(core,`window.__MODE=${JSON.stringify(mode)};`+fs.readFileSync(path.join(__dirname,'suite.js'),'utf8'));
  const out=execFileSync(process.execPath,[path.join(__dirname,'harness.js'),page,data,core],{env:{...process.env,NODE_PATH,...env},encoding:'utf8',maxBuffer:64e6,timeout:240000});
  const lines=out.trim().split('\n');const res=JSON.parse(lines[0]);if(lines[1])res.results.push(['no page errors',false,lines[1]]);return res}
let fail=0,total=0;const fps={};let pub=null;
const report=(label,r)=>{for(const [n,ok,d] of r.results){total++;if(!ok)fail++;console.log(`${ok?'ok  ':'FAIL'} [${label}] ${n}${!ok&&d?' — '+d:''}`)}};
const after=path.join(tmp,'after.json');
for(const tz of ['Asia/Jerusalem','UTC','America/New_York']){const r=run('owner',{TZ:tz,...(tz==='Asia/Jerusalem'?{SAVE_STORE:after}:{})});report('manager, '+tz,r);fps[tz]=r.fp;pub=pub||r.pub}
total++;const same=new Set(Object.values(fps)).size===1&&fps.UTC;if(!same)fail++;console.log(`${same?'ok  ':'FAIL'} times and days are the same on every device clock`);
const wid='w4';
report('team member',run('team',{VIEWER:'team',HASH:'#me-'+wid},after));
if(pub){const pf=path.join(tmp,'pub.json');fs.writeFileSync(pf,pub);report('public link',run('public',{NODB:'1',TZ:'UTC',HASH:'#me-'+wid,PUBSNAP:pf}))}
{const after2=path.join(tmp,'after-rules.json'),r=run('rules',{SAVE_STORE:after2},fxr);report('team rules',r);
  if(r.pub){const pf=path.join(tmp,'pub2.json');fs.writeFileSync(pf,r.pub);report('team rules, public link',run('rteam',{NODB:'1',HASH:'#me-w4',PUBSNAP:pf}))}}
console.log(`\n${total-fail}/${total} passed`);process.exit(fail?1:0);
