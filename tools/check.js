#!/usr/bin/env node
// Utopia City: checks agents.json and the sprites with the same rules the page uses (validate.js).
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

for(const n of notes)console.log('note: '+n);
for(const e of errors)console.log('error: '+e);
console.log(errors.length?errors.length+' problem(s) found.':'OK: '+agents.length+' agents, all entries valid.');
process.exit(errors.length?1:0);
