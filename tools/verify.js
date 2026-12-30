#!/usr/bin/env node
// Utopia City: one command before a pull request. No dependencies. Run from the repo root:
//   node tools/verify.js                    run everything below; exits with 1 if anything fails
//   node tools/verify.js --write-baseline   rewrite tools/baseline.txt after an intended change (see below)
// It runs, in order:
//   1. node --check on every .js file in the repo root and in tools/ (each file parses)
//   2. node tools/check.js (data, sprites, credits/, modules/ and page scripts, with the rules in validate.js)
//      and node tools/check-module.js (every module listed in modules/modules.json, then its own bad cases)
//   3. node tools/walk-sim.js 60 1 5 (no shared tile and no citizen on a solid tile, seeds 1 to 5)
//      and compares each seed's end fingerprint with tools/baseline.txt.
//   4. node tools/render-sim.js 600 (600 frames draw, no Math.random while drawing, still with reduced motion)
// The fingerprint is where every citizen stands after 60 simulated minutes. It depends on world.js, city.js,
// agents.json, buildings.json, data/seats.json and data/forum.json. A pull request that changes none of them
// must keep it. One that changes them on purpose (a new citizen, a new seat, a new snapshot, a walking fix)
// runs --write-baseline and says why in its description, so the reviewer sees the walking changed on purpose.
'use strict';
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const root=path.join(__dirname,'..'),BASE=path.join(__dirname,'baseline.txt');
const MINUTES='60',FIRST='1',SEEDS='5';
const write=process.argv.includes('--write-baseline');
let failed=0;
const node=args=>spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
const step=(name,ok,detail)=>{console.log((ok?'ok    ':'FAIL  ')+name);if(!ok){failed++;if(detail)console.log(detail.trimEnd().replace(/^/gm,'      '))}};

// 1. every script parses
const js=d=>fs.readdirSync(path.join(root,d)).filter(f=>f.endsWith('.js')).map(f=>path.join(d,f));
const bad=[];
for(const f of js('.').concat(js('tools'),js('modules'))){const r=node(['--check',f]);if(r.status!==0)bad.push(f+'\n'+(r.stderr||''))}
step('node --check: every .js file parses',!bad.length,bad.join('\n'));

// 2. data and page rules
{const r=node(['tools/check.js']);step('tools/check.js',r.status===0,r.stdout+(r.stderr||''))}
{const r=node(['tools/check-module.js']);step('tools/check-module.js',r.status===0,r.stdout+(r.stderr||''))}
{const r=node(['tools/check-module.js','--self-test']);step('tools/check-module.js --self-test (bad modules must fail)',r.status===0,r.stdout+(r.stderr||''))}

// 3. walking, and the fingerprint against the baseline
{
  const r=node(['tools/walk-sim.js',MINUTES,FIRST,SEEDS]);
  const got=[...r.stdout.matchAll(/^seed (\d+): .* end fingerprint ([0-9a-f]{8})\./gm)].map(m=>'seed '+m[1]+' '+m[2]);
  step('tools/walk-sim.js '+MINUTES+' '+FIRST+' '+SEEDS,r.status===0&&got.length===+SEEDS,r.stdout+(r.stderr||''));
  if(r.status===0&&got.length===+SEEDS){
    if(write){
      fs.writeFileSync(BASE,'# End fingerprints of node tools/walk-sim.js '+MINUTES+' '+FIRST+' '+SEEDS+'. Written by node tools/verify.js --write-baseline.\n'
        +'# Change it only together with a change to walking, citizens, seats, buildings or the forum snapshot, and say why in the PR.\n'+got.join('\n')+'\n');
      console.log('      tools/baseline.txt rewritten: '+got.join(', '));
    }else{
      const want=fs.existsSync(BASE)?fs.readFileSync(BASE,'utf8').split('\n').filter(l=>/^seed \d+ [0-9a-f]{8}$/.test(l)):[];
      const diff=got.filter((g,i)=>g!==want[i]).map(g=>{const w=want.find(l=>l.split(' ')[1]===g.split(' ')[1]);return g.split(' ').slice(0,2).join(' ')+': baseline '+(w?w.split(' ')[2]:'missing')+', now '+g.split(' ')[2]});
      step('walk-sim fingerprints match tools/baseline.txt',!diff.length&&want.length===got.length,
        diff.join('\n')+'\nIf the walking changed on purpose, run node tools/verify.js --write-baseline and say why in the pull request.');
    }
  }
}

// 4. drawing
{const r=node(['tools/render-sim.js','600']);step('tools/render-sim.js 600',r.status===0,r.stdout+(r.stderr||''))}

console.log(failed?failed+' step(s) failed.':'OK: everything passed.');
process.exit(failed?1:0);
