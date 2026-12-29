#!/usr/bin/env node
// Utopia City: runs the real world.js and city.js for a stretch of simulated time, with no browser,
// and counts the moments when two citizens share a tile. No dependencies. Run from the repo root:
//   node tools/walk-sim.js            60 simulated minutes, seed 1
//   node tools/walk-sim.js 30 7       30 minutes, seed 7
// It samples every half second (30 frames at 60 Hz) and exits with 1 if any tile was shared.
// Same check that @bereshitblock/bereshit-mate ran by hand in the Town Hall.
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..');
const minutes=+(process.argv[2]||60),seed=(+(process.argv[3]||1))>>>0||1;
let s=seed;const random=()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}; // repeatable runs
const node=()=>({append(){},replaceChildren(){},textContent:'',className:''});
const page={
  console:{warn(){},info(){},log(){}},
  matchMedia:()=>({matches:false,addEventListener(){}}),
  document:{createElement:node,getElementById:()=>null},
  Image:class{set src(v){setTimeout(()=>this.onerror&&this.onerror(),0)}},            // sprites: the built-in drawing is enough here
  fetch:u=>Promise.resolve().then(()=>{const t=fs.readFileSync(path.join(root,u),'utf8');return{ok:true,json:()=>Promise.resolve(JSON.parse(t))}})
    .catch(()=>({ok:false,status:404})),
  Math:Object.assign(Object.create(Math),{random}),
  setTimeout,Promise,Date,JSON,Set,Map,Object,Array,Number,String,RegExp,Error
};
page.window=page;
vm.createContext(page);
for(const f of ['validate.js','world.js','city.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),page,{filename:f});
const w=page.UtopiaCity.world,city=page.UtopiaCity.city;

w.load(()=>city.load().then(()=>{city.ready();run()}),msg=>{console.error(msg);process.exit(1)});
function run(){
  const A=w.agents,frames=minutes*3600;
  let shared=0,samples=0;const where=new Map();
  for(let f=1;f<=frames;f++){
    for(const a of A)w.step(a,1);
    if(f%30)continue;samples++;
    const seen=new Set();
    for(const a of A){const k=w.key(Math.round(a.gx),Math.round(a.gy));
      if(seen.has(k)){shared++;where.set(k,(where.get(k)||0)+1)}else seen.add(k)}
  }
  console.log(A.length+' citizens, '+minutes+' simulated minutes, '+samples+' samples, seed '+seed+': '+shared+' shared tiles.');
  if(shared){console.log('Most shared: '+[...where].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,n])=>'('+k+') '+n).join(', '));process.exit(1)}
  console.log('OK: no two citizens shared a tile.');
}
