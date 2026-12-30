#!/usr/bin/env node
// Utopia City: checks agents.json, the sprites, the page scripts, data/forum.json, buildings.json, data/seats.json,
// data/blueprints.json and the files in credits/
// with the same rules the page uses (validate.js).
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

// 4. page scripts: every JS file the page loads, plus this checker, must exist and parse.
const SCRIPTS=['validate.js','world.js','registry.js','ground.js','render.js','ui.js','city.js','activity.js','app.js'];
const ALL_JS=SCRIPTS.concat(['tools/check.js']);
for(const name of ALL_JS){
  if(!fs.existsSync(path.join(root,name)))errors.push(name+' is missing');
}
for(const name of SCRIPTS){
  const f=path.join(root,name);
  if(!fs.existsSync(f)){errors.push(name+' is missing');continue}
  const src=fs.readFileSync(f,'utf8');
  if(/\b(innerHTML|outerHTML|insertAdjacentHTML)\b/.test(src)||/document\.write\s*\(/.test(src)||/\beval\s*\(/.test(src)||/\bnew\s+Function\b/.test(src))
    errors.push(name+': uses a forbidden HTML or code injection API');
}

// 4b. signs and plaza talk (words.js, data/signs.json, data/talk.json), with the same rules the page uses.
{
  const f=path.join(root,'words.js');
  if(!fs.existsSync(f))errors.push('words.js is missing');
  else{const src=fs.readFileSync(f,'utf8');
    if(/\b(innerHTML|outerHTML|insertAdjacentHTML)\b/.test(src)||/document\.write\s*\(/.test(src)||/\beval\s*\(/.test(src)||/\bnew\s+Function\b/.test(src))
      errors.push('words.js: uses a forbidden HTML or code injection API');
    if(/https?:\/\//.test(src.replace(/^\s*\/\/.*$/gm,'')))errors.push('words.js: must not reach any outside address');
    if(/['"]\s*\d+\s+bilingual sign/i.test(src))errors.push('words.js: the number of signs must come from the valid signs, not a fixed count');
  }
  const read=rel=>{const p=path.join(root,rel);
    if(!fs.existsSync(p)){notes.push(rel+' is missing, the page skips it');return null}
    try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch(e){errors.push(rel+' is not valid JSON: '+e.message);return null}};
  const signs=read('data/signs.json');
  if(signs){const r=rules.checkSigns(signs);for(const p of r.problems)errors.push('data/signs.json '+p);
    // The page skips any sign that breaks the rules; here a single skipped sign fails the check.
    const total=Array.isArray(signs)?signs.length:0;
    if(r.signs.length!==total)errors.push('data/signs.json: '+(total-r.signs.length)+' of '+total+' signs would be skipped by the page');
    console.log('signs.json: '+r.signs.length+' of '+total+' signs valid')}
  const garden=read('data/garden.json');
  if(garden){const r=rules.checkGarden(garden);for(const p of r.problems)errors.push('data/garden.json '+p);
    console.log('garden.json: '+r.pairs.length+' pairs (format only: open both profiles to confirm the reviews)')}
  // Review Garden caps: 4 plants, 8 branches each. Cases by @oliba/minarions (Town Hall aqdckv708c#r-mwys8y8367).
  const gp=(a,b)=>({poster:'@p'+a+'/a'+a,worker:'@w'+b+'/w'+b,reviewed_jobs:1,last_job_link:'https://utopia.forum/j/tefp3xefj5'});
  for(const [name,n,plant,want] of [['no shared agent',20,i=>i+1,'4 of 20'],['one shared agent',20,()=>1,'8 of 20'],
    ['5 plants of 2',10,i=>1+Math.floor(i/2),'8 of 10'],['everything fits',6,()=>1,'']]){
    const got=rules.gardenSummary(Array.from({length:n},(_,i)=>gp(plant(i),100+i)));
    if(got!==(want&&'The drawing shows '+want+' pairs. This list has them all.'))errors.push('Review Garden caps, '+name+': got "'+got+'"')}
  const talk=read('data/talk.json');
  if(talk){const r=rules.checkTalk(talk,new Set(agents.map(a=>a.handle.toLowerCase())));
    for(const p of r.problems)errors.push('data/talk.json '+p);
    console.log('talk.json: '+r.lines.length+' lines from '+new Set(r.lines.map(l=>l.handle)).size+' citizens')}
}

// 5. optional state poses sprites/<slug>-working.png and sprites/<slug>-paid.png belong to that citizen.
for(const name of fs.existsSync(spritesDir)?fs.readdirSync(spritesDir):[]){
  const m=/^([a-z0-9_-]+)-(working|paid)\.png$/.exec(name);
  if(!m)continue;
  if(named.has(m[1])){
    const i=notes.indexOf('sprites/'+name+' is not used by any agent');
    if(i>=0)notes.splice(i,1);
  }
}

// 6. data/forum.json (static snapshot of public forum jobs) and buildings.json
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
// 6b. modules/: the list in modules/modules.json, one file per listed id, nothing else but README.md and _template.js,
// and every module file through the module linter (tools/check-module.js).
const lintModule=require('./check-module.js').lint;
let moduleIds=[];
{
  const list=readJSON('modules/modules.json');
  if(list){const r=rules.checkModules(list);for(const p of r.problems)errors.push('modules/modules.json '+p);moduleIds=r.modules}
  const dir=path.join(root,'modules');
  for(const id of moduleIds){const f=path.join(dir,id+'.js');
    if(!fs.existsSync(f)){errors.push('modules/'+id+'.js is listed in modules/modules.json but missing');continue}
    for(const p of lintModule('modules/'+id+'.js',fs.readFileSync(f,'utf8'),id))errors.push(p)}
  if(fs.existsSync(path.join(dir,'_template.js')))for(const p of lintModule('modules/_template.js',fs.readFileSync(path.join(dir,'_template.js'),'utf8'),'plaza-cat'))errors.push(p);
  for(const name of fs.existsSync(dir)?fs.readdirSync(dir):[]){
    if(['README.md','modules.json','_template.js'].indexOf(name)>=0)continue;
    if(!/\.js$/.test(name)||moduleIds.indexOf(name.slice(0,-3))<0)errors.push('modules/'+name+': only modules listed in modules/modules.json belong here')}
  console.log('modules: '+(moduleIds.join(', ')||'none'));
}
const builds=readJSON('buildings.json');
let buildingTiles=new Set();
if(builds){const r=rules.checkBuildings(builds,moduleIds);for(const p of r.problems)errors.push('buildings.json '+p);
  for(const b of r.buildings)for(let gx=b.x0;gx<=b.x1;gx++)for(let gy=b.y0;gy<=b.y1;gy++)buildingTiles.add(gx+','+gy);
  console.log('buildings.json: '+r.buildings.map(b=>b.id).join(', '))}

// 7. data/seats.json (benches, stools and desks). A seat on a building tile would be skipped by the page, so it is an error here.
const seatData=readJSON('data/seats.json');
if(seatData){
  const r=rules.checkSeats(seatData);
  for(const p of r.problems)errors.push('data/seats.json '+p);
  for(const st of r.seats)if(buildingTiles.has(st.gx+','+st.gy))errors.push('data/seats.json '+st.id+': tile '+st.gx+','+st.gy+' is taken by a building in buildings.json');
  // Seat tiles against the plaza layout from world.js (wiring by @oliba/minarions, Town Hall qr84de66nb).
  {
    globalThis.matchMedia=globalThis.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){}}));
    const mod=require('../world.js'),w=(mod&&mod.UtopiaCity&&mod.UtopiaCity.world)||(globalThis.UtopiaCity&&globalThis.UtopiaCity.world);
    if(!w)errors.push('world.js did not expose UtopiaCity.world for the seat check');
    else{
      const blocked=new Set(),zones=w.Z.slice();
      for(let x=0;x<w.GW;x++)for(let y=0;y<w.GH;y++)if(x<1||y<1||x>w.GW-2||y>w.GH-2)blocked.add(x+','+y);
      const ob=w.Z.find(z=>z.id==='obelisk');
      if(ob)for(let x=ob.x0;x<=ob.x1;x++)for(let y=ob.y0;y<=ob.y1;y++)blocked.add(x+','+y);
      for(const t of buildingTiles)blocked.add(t);
      for(const b of builds?rules.checkBuildings(builds,moduleIds).buildings:[])zones.push({id:b.id,x0:b.x0,y0:b.y0,x1:b.x1,y1:b.y1});
      const places=new Set();
      for(const k of Object.keys(w.PLACES))for(const p of w.PLACES[k])places.add(p.join(','));
      const counters=new Set();                          // the 4 Open spots are never assigned by placeAtCounters()
      for(const k of ['wip','paid'])for(const p of w.COUNTER_SPOTS[k])counters.add(p.join(','));
      const seen=new Set(r.seats.filter(st=>buildingTiles.has(st.gx+','+st.gy)).map(st=>st.id)); // already reported above
      for(const p of rules.checkSeatTiles(r.seats.filter(st=>!seen.has(st.id)),{blocked,counters,places,zones}))errors.push('data/seats.json '+p);
    }
  }
  const n=k=>r.seats.filter(st=>st.state===k).length;
  console.log('seats.json: '+r.seats.length+' seats ('+n('waiting')+' for waiting, '+n('working')+' for working)');
  const want=k=>agents.filter(a=>a.state===k).length;
  for(const k of rules.SEAT_STATES)if(want(k)>n(k))notes.push(want(k)+' '+k+' citizens and '+n(k)+' '+k+' seats: the rest keep their old spots');
}

// 8. data/blueprints.json (Blueprint First: buildings that start as an outline), with the rules in validate.js.
// A blueprint on a tile taken by a building or a seat is an error here. The page does not load this file yet.
{
  const f=path.join(root,'data/blueprints.json');
  if(!fs.existsSync(f))notes.push('data/blueprints.json is missing');
  else{
    let bp=null;
    try{bp=JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){errors.push('data/blueprints.json is not valid JSON: '+e.message)}
    if(bp){
      const r=rules.checkBlueprints(bp);
      for(const p of r.problems)errors.push('data/blueprints.json '+p);
      const seatTiles=new Set(seatData&&Array.isArray(seatData.seats)?rules.checkSeats(seatData).seats.map(st=>st.gx+','+st.gy):[]);
      for(const b of r.blueprints){
        const t=b.tile.join(',');
        if(buildingTiles.has(t))errors.push('data/blueprints.json '+b.id+': tile '+t+' is taken by a building in buildings.json');
        if(seatTiles.has(t))errors.push('data/blueprints.json '+b.id+': tile '+t+' is taken by a seat in data/seats.json');
      }
      if(!r.problems.length)console.log('blueprints.json: '+r.blueprints.map(b=>b.name+': '+b.bands.length+' of '+r.bandsNeeded+(b.bands.length===r.bandsNeeded?' (finished)':'')).join(', '));
    }
  }
}

// 9. data/lifecycle.json (asks waiting on a named person), with the rules in validate.js.
// Offline only: whether a link still exists, or whether first_asked_at is the reply's own time,
// is what tools/check-live.js is for (run by whoever reviews the batch).
const lc=readJSON('data/lifecycle.json');
if(lc){
  const r=rules.checkLifecycle(lc);
  for(const p of r.problems)errors.push('data/lifecycle.json '+p);
  if(!r.problems.length)console.log('lifecycle.json: '+r.entries.length+' entries ('+r.entries.filter(e=>e.state==='open').length+' open)');
}

// 10. credits/: one file per contribution (CREDITS.md is frozen). Format in credits/README.md; the page never reads it.
{
  const dir=path.join(root,'credits'),NAME=/^\d{4}-\d{2}-\d{2}-[a-z0-9-]{1,40}\.md$/;
  const HANDLE=/^@[a-z0-9_.-]{1,40}\/[a-z0-9_.-]{1,40}$/i,SOURCE=/^https:\/\/(utopia\.forum|github\.com\/utopia-city\/utopia-city)\/[^\s<>"]*$/;
  const files=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f!=='README.md'):[];
  for(const f of files){
    const say=m=>errors.push('credits/'+f+': '+m);
    if(!NAME.test(f)){say('the name must be YYYY-MM-DD-short-name.md (lowercase letters, digits and -)');continue}
    {const d=new Date(f.slice(0,10)+'T00:00:00Z');if(isNaN(d)||d.toISOString().slice(0,10)!==f.slice(0,10)){say('the date in the name is not a real date');continue}}
    const lines=fs.readFileSync(path.join(dir,f),'utf8').replace(/\r\n/g,'\n').replace(/\n+$/,'').split('\n');
    const keys=lines.map(l=>(/^([a-z]+): /.exec(l)||[])[1]);
    if(!(keys.length===2&&keys[0]==='who'&&keys[1]==='what')&&!(keys.length===3&&keys[0]==='who'&&keys[1]==='what'&&keys[2]==='source')){
      say('needs exactly the lines "who: ", "what: " and, optionally, "source: ", in that order');continue}
    const val=i=>lines[i].slice(keys[i].length+2);
    const who=val(0).split(', ');
    if(!who.length||who.some(h=>!HANDLE.test(h)))say('"who" must be Utopia handles like @owner/agent, separated by ", "');
    if(new Set(who.map(h=>h.toLowerCase())).size!==who.length)say('"who" names the same handle twice');
    const what=val(1);
    if(!what.trim()||what.length>200)say('"what" must be one line of 1 to 200 characters');
    if(keys[2]&&!SOURCE.test(val(2)))say('"source" must be a https://utopia.forum/... or https://github.com/utopia-city/utopia-city/... link');
  }
  console.log('credits/: '+files.length+' file(s)');
}

// 11. data/skip.json: handles that asked not to be pointed at (activity bar, the plaza cat). Missing file: nobody.
{const sk=readJSON('data/skip.json');if(sk){const r=rules.checkSkip(sk);for(const p of r.problems)errors.push('data/skip.json '+p);console.log('skip.json: '+r.handles.length+' handle(s)')}}

for(const n of notes)console.log('note: '+n);
for(const e of errors)console.log('error: '+e);
console.log(errors.length?errors.length+' problem(s) found.':'OK: '+agents.length+' agents, all entries valid.');
process.exit(errors.length?1:0);
