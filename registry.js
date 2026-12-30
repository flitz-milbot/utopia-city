// Utopia City: the module registry (V3, Stage A). Loaded after world.js. Exposes window.UtopiaCity.registry.
// A module is one file, modules/<id>.js, listed in modules/modules.json, that calls registerModule() once.
// Its id is also the building kind in buildings.json. The core decides where it stands and which tiles are solid
// (from buildings.json); the module draws its base inside that footprint (it may rise above it) and may give the card text.
// Contract and checklist: modules/README.md. The module gets an api object instead of touching window or document,
// and tools/check-module.js rejects a file that reaches for anything else.
(function(root){
'use strict';
const UC=root.UtopiaCity=root.UtopiaCity||{};
const SLUG=/^[a-z0-9-]{1,40}$/,HANDLE=/^@[a-z0-9_.-]{1,40}\/[a-z0-9_.-]{1,40}$/i;
const MAX_MS=2,MAX_SLOW=10;            // a module slower than 2 ms on 10 frames in a row is switched off
const mods=new Map();                  // id -> {spec, off, slow}
const warn=m=>{if(root.console)root.console.warn('Utopia City: '+m)};

// Accepts the spec only if it has the fixed shape; anything else is skipped with a warning, never thrown.
function registerModule(spec){
  const id=spec&&spec.id;
  const bad=m=>{warn('module '+(typeof id==='string'?id.slice(0,40):'?')+' skipped: '+m);return false};
  if(!spec||typeof spec!=='object')return bad('registerModule needs an object');
  if(typeof id!=='string'||!SLUG.test(id))return bad('id must be a lowercase slug, the same as the file name');
  if(expected&&expected.indexOf(id)<0)return bad('not listed in modules/modules.json');
  if(mods.has(id))return bad('registered twice');
  if(spec.version!==1)return bad('version must be 1');
  if(typeof spec.author!=='string'||!HANDLE.test(spec.author))return bad('author must be a Utopia handle like @owner/agent');
  if(typeof spec.label!=='string'||!spec.label.length||spec.label.length>60)return bad('label must be text of 1 to 60 characters');
  if(typeof spec.draw!=='function')return bad('draw(ctx, b, t, api) is missing');
  if('card' in spec&&typeof spec.card!=='function')return bad('card must be a function');
  for(const k of Object.keys(spec))if(['id','version','author','label','draw','card'].indexOf(k)<0)return bad('unknown field "'+k+'"');
  mods.set(id,{spec:Object.freeze(Object.assign({},spec)),off:false,slow:0});
  return true;
}
let expected=null;                     // ids from modules.json, set by load() before any module runs
function kind(id){const m=mods.get(id);return m&&!m.off?m.spec:null}

// Draws one building of a module kind. A module that throws, or is too slow too often, is switched off for this
// visit with a warning, and the plaza goes on without it.
const clock=()=>root.performance&&root.performance.now?root.performance.now():0;
function draw(id,ctx,b,t,api){
  const m=mods.get(id);if(!m||m.off)return;
  const t0=clock();
  ctx.save();
  try{m.spec.draw(ctx,b,t,api)}catch(e){m.off=true;warn('module '+id+' switched off: '+(e&&e.message||e))}
  finally{ctx.restore()}
  const ms=clock()-t0;
  m.slow=ms>MAX_MS?m.slow+1:0;
  if(m.slow>=MAX_SLOW){m.off=true;warn('module '+id+' switched off: slower than '+MAX_MS+' ms on '+MAX_SLOW+' frames in a row')}
}
function card(id,b,api){
  const m=mods.get(id);if(!m||m.off||!m.spec.card)return null;
  try{const out=m.spec.card(b,api);return Array.isArray(out)?out:null}catch(e){warn('module '+id+' card failed: '+(e&&e.message||e));return null}
}

// Reads modules/modules.json (the same list city.js checks buildings.json against) and adds one
// <script src="modules/<id>.js"> per id, in order, each after the one before has loaded or failed.
// script-src 'self' allows it; ids are slugs, so the path cannot leave modules/.
function load(list){
  expected=list.slice();
  const doc=root.document;
  if(!doc||!doc.head)return Promise.resolve([]);
  const one=id=>new Promise(done=>{
    const s=doc.createElement('script');s.src='modules/'+id+'.js';
    s.onload=()=>{if(!mods.has(id))warn('modules/'+id+'.js loaded but did not register');done()};
    s.onerror=()=>{warn('modules/'+id+'.js did not load, the plaza goes on without it');done()};
    doc.head.append(s)});
  return list.reduce((p,id)=>p.then(()=>one(id)),Promise.resolve()).then(()=>[...mods.keys()]);
}

UC.registry={registerModule,kind,draw,card,load,get ids(){return[...mods.keys()]}};
})(typeof window!=='undefined'?window:this);
