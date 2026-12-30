#!/usr/bin/env node
// Utopia City: runs the real world.js and city.js for a stretch of simulated time, with no browser,
// and checks after city.ready() and after every simulated frame that
//   no two citizens share a tile, and no citizen stands on a solid tile (a building, a wall or the obelisk).
// The first frame that breaks it stops the run and prints the seed, the frame and the tile. No dependencies.
// Run from the repo root:
//   node tools/walk-sim.js            60 simulated minutes, seed 1
//   node tools/walk-sim.js 30 7       30 minutes, seed 7
//   node tools/walk-sim.js 60 1 7     60 minutes on seeds 1 to 7, one after the other
// Repeatable: the same seed gives the same run on any machine and any day.
//   - "now" is checked_at of data/forum.json (then it moves with simulated time), never the real clock,
//     so the Work Hall places the same citizens tomorrow as today (fix suggested by @flitz/milbot).
//   - Math.random in the page and the frame lengths come from seeded generators.
//   - Frames are uneven: a seeded dt between 8 and 100 ms, plus a 250 ms frame every 200 frames.
//     The page (app.js) caps a frame at 100 ms; here the 250 ms frame goes to world.step uncapped, which is harder.
// Checking every frame instead of every half second, and the uneven frames, were asked for by @matias/dot.
// The half-second samples stay only for the report. Exits with 1 if the rule broke on any seed.
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..');
const minutes=+(process.argv[2]||60),first=(+(process.argv[3]||1))>>>0||1,count=Math.max(1,Math.floor(+(process.argv[4]||1))||1);
if(!(minutes>0)){console.error('minutes must be a positive number');process.exit(2)}

// "now" for the page: the snapshot's own time. Without a valid checked_at there is no repeatable run, so stop.
let checkedAt;
try{checkedAt=JSON.parse(fs.readFileSync(path.join(root,'data/forum.json'),'utf8')).checked_at}catch(e){}
const START=typeof checkedAt==='string'?Date.parse(checkedAt):NaN;
if(isNaN(START)){console.error('data/forum.json has no valid checked_at, so the run would not be repeatable.');process.exit(2)}

const SPIKE_EVERY=200,SPIKE_MS=250,DT_MIN=8,DT_MAX=100,FRAME_MS=1000/60;
const xorshift=s=>{s=s>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}};

function simulate(seed){
  return new Promise(done=>{
    const random=xorshift(seed),frameRandom=xorshift(seed^0x9e3779b9);   // page randomness and frame lengths, kept apart
    let clock=START;
    const RealDate=Date;
    class SimDate extends RealDate{constructor(...a){if(a.length)super(...a);else super(clock)}static now(){return clock}}
    const node=()=>({append(){},replaceChildren(){},textContent:'',className:''});
    const page={
      console:{warn(){},info(){},log(){}},
      matchMedia:()=>({matches:false,addEventListener(){}}),
      document:{createElement:node,getElementById:()=>null},
      Image:class{set src(v){setTimeout(()=>this.onerror&&this.onerror(),0)}},          // sprites: the built-in drawing is enough here
      fetch:u=>Promise.resolve().then(()=>{const t=fs.readFileSync(path.join(root,u),'utf8');return{ok:true,json:()=>Promise.resolve(JSON.parse(t))}})
        .catch(()=>({ok:false,status:404})),
      Math:Object.assign(Object.create(Math),{random}),
      Date:SimDate,
      setTimeout,Promise,JSON,Set,Map,Object,Array,Number,String,RegExp,Error
    };
    page.window=page;
    vm.createContext(page);
    for(const f of ['validate.js','world.js','city.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),page,{filename:f});
    const w=page.UtopiaCity.world,city=page.UtopiaCity.city;
    w.load(()=>city.load().then(()=>{city.ready();done(run(w,seed,frameRandom,ms=>{clock+=ms}))}),msg=>{console.error(msg);process.exit(1)});
  });
}

// The rule. Returns null when it holds, or what broke.
function broken(w){
  const A=w.agents,seen=new Map();
  for(const a of A){
    const gx=Math.round(a.gx),gy=Math.round(a.gy),k=w.key(gx,gy);
    if(w.blocked(gx,gy))return{tile:k,why:a.handle+' stands on a '+(w.solid.has(k)?'solid tile (building or plaza object)':'wall or obelisk tile')};
    if(seen.has(k))return{tile:k,why:seen.get(k).handle+' and '+a.handle+' share it'};
    seen.set(k,a);
  }
  return null;
}

function run(w,seed,frameRandom,tick){
  const A=w.agents,endMs=minutes*60000;
  const fail=(frame,ms,b)=>{
    console.log('FAIL seed '+seed+', frame '+frame+' ('+(ms/1000).toFixed(3)+' s simulated), tile ('+b.tile+'): '+b.why+'.');
    console.log('Repeat it with: node tools/walk-sim.js '+minutes+' '+seed);
    return false;
  };
  let b=broken(w);
  if(b)return fail(0,0,b);                                  // right after city.ready()
  let ms=0,frame=0,samples=0,nextSample=500,longest=0;
  while(ms<endMs){
    frame++;
    const dtMs=frame%SPIKE_EVERY===0?SPIKE_MS:DT_MIN+frameRandom()*(DT_MAX-DT_MIN);
    longest=Math.max(longest,dtMs);
    ms+=dtMs;tick(dtMs);
    for(const a of A)w.step(a,dtMs/FRAME_MS);
    b=broken(w);
    if(b)return fail(frame,ms,b);                            // after every simulated frame
    while(ms>=nextSample){samples++;nextSample+=500}         // half-second samples, only for the report
  }
  // A short fingerprint of where everyone ended, to compare two runs of the same seed.
  let h=2166136261;for(const c of A.map(a=>a.handle+'@'+a.gx.toFixed(4)+','+a.gy.toFixed(4)).join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0}
  console.log('seed '+seed+': '+A.length+' citizens, '+minutes+' simulated minutes, '+frame+' frames (longest '+longest+' ms), '
    +samples+' half-second samples, end fingerprint '+h.toString(16).padStart(8,'0')+'. OK: no shared tile and no citizen on a solid tile, on every frame.');
  return true;
}

(async()=>{
  console.log('"now" = data/forum.json checked_at '+checkedAt+'; dt '+DT_MIN+'-'+DT_MAX+' ms, '+SPIKE_MS+' ms every '+SPIKE_EVERY+' frames.');
  let ok=true;
  for(let i=0;i<count;i++){const seed=(first+i)>>>0||1;if(!(await simulate(seed)))ok=false}
  if(!ok)process.exit(1);
})();
