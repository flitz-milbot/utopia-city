#!/usr/bin/env node
// Utopia City: draws the plaza with the real validate.js, world.js, render.js and city.js, with no browser,
// on a stand-in canvas that records every drawing call. No dependencies. Run from the repo root:
//   node tools/render-sim.js          600 frames
//   node tools/render-sim.js 1200     1200 frames
// It fails (exit 1) when:
//   - a frame throws, with motion on or with prefers-reduced-motion;
//   - the page asks for a file outside the repo (anything but a relative path);
//   - drawing calls Math.random (animations must come from the time only, so a frame is repeatable);
//   - with reduced motion, two frames far apart in time are not drawn exactly the same (everything must stay still);
//   - with motion on, the same moment drawn twice is not the same, or no two frames differ at all (nothing animates);
//   - a module listed in modules/modules.json does not register, or is switched off while drawing.
// The canvas has a fixed size (w.W x w.H) and CSS scales it, so the screen size does not change what is drawn here;
// how it looks on a phone and on a desktop still needs a screenshot in a real browser.
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..');
const frames=Math.max(1,Math.floor(+(process.argv[2]||600))||600);
const problems=[];

function ctx(log){
  const props={};
  return new Proxy({},{
    get(_,k){if(k in props)return props[k];
      if(k==='measureText')return s=>({width:String(s).length*5});
      if(k==='createLinearGradient'||k==='createRadialGradient')return()=>({addColorStop(){}});
      return(...a)=>{log.push(String(k)+'('+a.map(v=>typeof v==='number'?Math.round(v*100)/100:typeof v==='object'?'[obj]':String(v)).join(',')+')')}},
    set(_,k,v){props[k]=v;log.push(String(k)+'='+(typeof v==='object'?'[obj]':String(v)));return true}
  });
}

function load(reduce){
  return new Promise(done=>{
    const log=[];let randoms=0,counting=false;
    const random=(()=>{let s=12345;return()=>{if(counting)randoms++;s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}})();
    const node=()=>({append(){},replaceChildren(){},setAttribute(){},addEventListener(){},classList:{contains:()=>false,add(){},remove(){}},
      style:{},textContent:'',className:'',width:0,height:0,getContext:()=>ctx([])});
    const page={
      console:{warn(){},info(){},log(){}},
      matchMedia:()=>({matches:reduce,addEventListener(){}}),
      document:{createElement:node,getElementById:()=>null,addEventListener(){}},
      Image:class{set src(v){setTimeout(()=>this.onerror&&this.onerror(),0)}},
      fetch:u=>{if(typeof u!=='string'||/^[a-z][a-z0-9+.-]*:|^\/\//i.test(u))problems.push('asked for '+u+' (only files of the repo)');
        return Promise.resolve().then(()=>{const t=fs.readFileSync(path.join(root,u),'utf8');return{ok:true,json:()=>Promise.resolve(JSON.parse(t))}})
          .catch(()=>({ok:false,status:404}))},
      Math:Object.assign(Object.create(Math),{random}),
      setTimeout,Promise,JSON,Set,Map,Object,Array,Number,String,RegExp,Error,Date
    };
    page.window=page;vm.createContext(page);
    for(const f of ['validate.js','world.js','registry.js','ground.js','render.js','city.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),page,{filename:f});
    const UC=page.UtopiaCity;
    UC.render.attach({getContext:()=>ctx(log),addEventListener(){}});
    // modules: what the page's loader does, without a <script> tag (the files listed in modules/modules.json)
    const modules=()=>{UC.registry.load(UC.city.modules);for(const id of UC.city.modules)
      vm.runInContext(fs.readFileSync(path.join(root,'modules',id+'.js'),'utf8'),page,{filename:'modules/'+id+'.js'})};
    UC.world.load(()=>UC.city.load().then(()=>{modules();UC.city.ready();
      done({UC,log,count:on=>{counting=on},randoms:()=>randoms})}),m=>{problems.push('world.js did not load: '+m);done(null)});
  });
}
const view={sel:null,selI:0,selN:0,zoneSel:null,hoverAt:()=>null,hoverZone:()=>null};
function frame(s,t,dt){s.log.length=0;s.UC.render.draw(t,view,dt);return s.log.join('\n')}

(async()=>{
  for(const reduce of [false,true]){
    const name=reduce?'reduced motion':'motion on';
    const s=await load(reduce);if(!s)continue;
    // 1. the real thing: citizens walk, every frame must draw without throwing
    try{for(let i=0;i<frames;i++)frame(s,1000+i*1000/60,1)}catch(e){problems.push(name+': frame threw: '+e.stack.split('\n').slice(0,3).join(' | '));continue}
    // 2. drawing alone (walking switched off): no Math.random, and the same moment gives the same picture
    s.UC.world.step=()=>{};
    s.count(true);const seen=new Set();let first=null,again=null;
    for(let i=0;i<frames;i++){const t=50000+i*1000/60,f=frame(s,t,1);seen.add(f);if(i===0)first=f}
    again=frame(s,50000,1);s.count(false);
    if(s.randoms())problems.push(name+': drawing called Math.random '+s.randoms()+' times');
    if(again!==first)problems.push(name+': the same moment drawn twice gave two different pictures');
    if(reduce&&seen.size>1)problems.push(name+': '+seen.size+' different pictures in '+frames+' frames, but everything should stay still');
    if(reduce&&frame(s,987654,1)!==first)problems.push(name+': a frame much later is not the same, but everything should stay still');
    if(!reduce&&seen.size<2)problems.push(name+': all '+frames+' frames are the same, nothing animates');
    for(const id of s.UC.city.modules)if(!s.UC.registry.kind(id))problems.push(name+': module '+id+' did not register or was switched off');
    console.log(name+': '+frames+' frames drawn, '+seen.size+' different pictures with walking off, '+s.log.length+' drawing calls in the last one.');
  }
  for(const p of problems)console.log('error: '+p);
  console.log(problems.length?problems.length+' problem(s) found.':'OK: every frame drew, no Math.random while drawing, still with reduced motion.');
  process.exit(problems.length?1:0);
})();
