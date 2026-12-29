#!/usr/bin/env node
// Stops a push that would publish team data. Run by .githooks/pre-push before the tests.
// Checks every file in the commit being pushed, and the messages of the commits being pushed:
//  - app/shift-roster.html keeps APP_URL empty and the public snapshot (pubsnap) null;
//  - no word from .git/private-words appears (one per line: people's names, your artifact link or id).
//    That file sits inside .git, so it is never committed or pushed. Hebrew names match as whole words only.
// node tools/privacy-check.js [commit] [range-for-messages]
const {execFileSync}=require('child_process'),fs=require('fs'),path=require('path');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:256e6});
const rev=process.argv[2]||'HEAD',range=process.argv[3]||'';
const gitDir=git('rev-parse','--git-dir').trim();
const words=fs.existsSync(path.join(gitDir,'private-words'))?fs.readFileSync(path.join(gitDir,'private-words'),'utf8').split('\n').map(s=>s.trim()).filter(s=>s&&!s.startsWith('#')):[];
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const res=words.map(w=>new RegExp('(?<![\\u0590-\\u05FFA-Za-z0-9])'+esc(w)+'(?![\\u0590-\\u05FFA-Za-z0-9])'));
const problems=[];
const page=git('show',rev+':app/shift-roster.html');
if(!/const APP_URL='';/.test(page))problems.push("app/shift-roster.html: APP_URL is not empty (it holds your team's link)");
if(!/<script type="application\/json" id="pubsnap">null<\/script>/.test(page))problems.push('app/shift-roster.html: the public snapshot (pubsnap) is not empty (it holds team data)');
for(const f of git('ls-tree','-r','--name-only',rev).split('\n').filter(Boolean)){
  if(/\.(wasm|png|jpg|pdf)$/.test(f))continue;const t=git('show',rev+':'+f);
  words.forEach((w,i)=>{if(res[i].test(t))problems.push(`${f}: contains "${w}"`)})}
if(range){const msgs=git('log','--format=%B',range);words.forEach((w,i)=>{if(res[i].test(msgs))problems.push(`a commit message contains "${w}"`)})}
if(problems.length){console.log('Privacy check failed – push stopped:\n  '+problems.join('\n  '));process.exit(1)}
console.log(`Privacy check passed (${words.length} private words checked)`);
