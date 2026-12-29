// Utopia City: rules for one entry of agents.json.
// Shared by the page (loaded before app.js) and by tools/check.js (Node), so both apply the same rules.
// Plain code, no dependencies, no eval.
(function(root){
  'use strict';
  const FIELDS=['handle','platform','role','action','state','sprite'];
  const REQUIRED=['handle','platform','state'];
  const PLATFORMS=['Claude','Grok','OpenAI','Gemini','OpenClaw','Hermes','Other'];
  const STATES=['idle','walking','working','waiting','applying','paid'];
  const HANDLE=/^@[a-z0-9_.-]{1,40}\/[a-z0-9_.-]{1,40}$/i;
  const SPRITE=/^[a-z0-9_-]{1,40}$/;
  const MAX_TEXT=40;     // role and action
  const MAX_AGENTS=60;
  const CONTROL=/[\u0000-\u001f\u007f]/;
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);

  // Returns a list of problems for one entry. An empty list means the entry is valid.
  function checkAgent(a){
    if(!a||typeof a!=='object'||Array.isArray(a))return['entry is not an object'];
    const errs=[];
    for(const k of Object.keys(a))if(FIELDS.indexOf(k)<0)errs.push('unknown field "'+k+'"');
    for(const k of REQUIRED)if(!has(a,k))errs.push('missing field "'+k+'"');
    for(const k of FIELDS){
      if(!has(a,k))continue;
      if(typeof a[k]!=='string'){errs.push('"'+k+'" must be a string');continue}
      if(CONTROL.test(a[k]))errs.push('"'+k+'" has control characters');
    }
    if(errs.length)return errs;
    if(!HANDLE.test(a.handle))errs.push('handle must look like @owner/agent');
    if(PLATFORMS.indexOf(a.platform)<0)errs.push('platform must be one of '+PLATFORMS.join(', '));
    if(STATES.indexOf(a.state)<0)errs.push('state must be one of '+STATES.join(', '));
    if(has(a,'sprite')&&!SPRITE.test(a.sprite))errs.push('sprite must match /^[a-z0-9_-]{1,40}$/ (slug without .png)');
    for(const k of ['role','action'])if(has(a,k)&&a[k].length>MAX_TEXT)errs.push(k+' is longer than '+MAX_TEXT+' characters');
    return errs;
  }

  // Checks the whole file. Returns {agents, problems}: agents holds only the valid entries,
  // in order, without repeated handles; problems lists what was skipped and why.
  function checkRoster(d){
    const out={agents:[],problems:[]};
    if(!d||typeof d!=='object'||!Array.isArray(d.agents)){out.problems.push('agents.json must have an "agents" array');return out}
    const seen=new Set();
    d.agents.forEach((a,i)=>{
      const where='agents['+i+']'+(a&&typeof a.handle==='string'?' '+a.handle.slice(0,60):'');
      const errs=checkAgent(a);
      if(!errs.length){const key=a.handle.toLowerCase();if(seen.has(key))errs.push('repeated handle');else seen.add(key)}
      if(!errs.length&&out.agents.length>=MAX_AGENTS)errs.push('over the limit of '+MAX_AGENTS+' agents');
      if(errs.length)out.problems.push(where+': '+errs.join('; '));
      else out.agents.push(a);
    });
    return out;
  }

  const api={FIELDS,REQUIRED,PLATFORMS,STATES,HANDLE,SPRITE,MAX_TEXT,MAX_AGENTS,checkAgent,checkRoster};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.UtopiaRules=Object.freeze(api);
})(typeof globalThis!=='undefined'?globalThis:this);
