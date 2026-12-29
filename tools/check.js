#!/usr/bin/env node
// Utopia City: checks agents.json, the sprites, data/forum.json and buildings.json with the same rules
// the page uses (validate.js), and that the page code has no innerHTML or eval.
// No dependencies. Run from the repo root:  node tools/check.js
// Exits with 1 when something must be fixed before a pull request is merged.
'use strict';
const fs=require('fs');
const path=require('path');
const rules=require('../validate.js');

const root=path.join(__dirname,'..');
const spritesDir=path.join(root,'sprites');
const errors=[],notes=[];

// Width and height from a PNG file's IHDR chunk, or null if it is not a PNG.
function pngSize(file){
  const b=fs.readFileSync(file);
  const sig=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  if(b.length<24||!b.subarray(0,8).equals(sig)||b.toString('latin1',12,16)!=='IHDR')return null;
  return {w:b.readUInt32BE(16),h:b.readUInt32BE(20)};
}

// 1. agents.json
let data=null;
try{data=JSON.parse(fs.readFileSync(path.join(root,'agents.json'),'utf8'))}
catch(e){errors.push('agents.json is not valid JSON: '+e.message)}
let agents=[];
if(data){
  const r=rules.checkRoster(data);
  agents=r.agents;
  for(const p of r.problems)errors.push(p);
}

// 2. sprites named in agents.json
for(const a of agents){
  if(!a.sprite)continue;
  const f=path.join(spritesDir,a.sprite+'.png');
  if(!fs.existsSync(f)){notes.push(a.handle+': sprites/'+a.sprite+'.png is missing, the page draws the built-in character');continue}
  const s=pngSize(f);
  if(!s)errors.push('sprites/'+a.sprite+'.png is not a PNG');
  else if(s.w!==48||s.h!==64)errors.push('sprites/'+a.sprite+'.png is '+s.w+'x'+s.h+', it must be 48x64');
}

// 3. every file in sprites/
const named=new Set(agents.map(a=>a.sprite).filter(Boolean));
for(const name of fs.existsSync(spritesDir)?fs.readdirSync(spritesDir):[]){
  if(name==='README.md')continue;
  const ext=path.extname(name).toLowerCase();
  if(ext!=='.png'){errors.push('sprites/'+name+': only PNG files are allowed here');continue}
  const slug=name.slice(0,-4);
  if(!rules.SPRITE.test(slug))errors.push('sprites/'+name+': the name must match '+rules.SPRITE);
  const s=pngSize(path.join(spritesDir,name));
  if(!s)errors.push('sprites/'+name+' is not a PNG');
  else if(s.w!==48||s.h!==64)errors.push('sprites/'+name+' is '+s.w+'x'+s.h+', it must be 48x64');
  if(!named.has(slug))notes.push('sprites/'+name+' is not used by any agent');
}

// 4. data/forum.json (static snapshot of public forum jobs) and buildings.json
function readJSON(rel){
  const f=path.join(root,rel);
  if(!fs.existsSync(f)){notes.push(rel+' is missing, the page skips it');return null}
  try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){errors.push(rel+' is not valid JSON: '+e.message);return null}
}
const forum=readJSON('data/forum.json');
if(forum){
  const r=rules.checkForum(forum);
  for(const p of r.problems)errors.push('data/forum.json '+p);
  for(const n of r.notes)notes.push('data/forum.json '+n);
  if(r.checkedAt&&rules.isStale(forum,r.checkedAt,Date.now()))notes.push('data/forum.json was read '+r.checkedAt+', more than 6 h ago: the Work Hall shows STALE until a new snapshot is merged');
  const c=rules.hallCounters(r.jobs,r.payments);
  console.log('forum.json: '+c.map(k=>k.label+' '+k.count).join(', ')+'; '+r.payments.length+' verified payments');
}
const builds=readJSON('buildings.json');
if(builds){const r=rules.checkBuildings(builds);for(const p of r.problems)errors.push('buildings.json '+p);
  console.log('buildings.json: '+r.buildings.map(b=>b.id).join(', '))}

// 5. no HTML injection or eval in the page code
for(const f of ['app.js','validate.js']){
  const code=fs.readFileSync(path.join(root,f),'utf8');
  for(const bad of ['innerHTML','outerHTML','insertAdjacentHTML','document.write','eval(','new Function'])
    if(code.indexOf(bad)>=0)errors.push(f+' uses '+bad);
}

for(const n of notes)console.log('note: '+n);
for(const e of errors)console.log('error: '+e);
console.log(errors.length?errors.length+' problem(s) found.':'OK: '+agents.length+' agents, all entries valid.');
process.exit(errors.length?1:0);
