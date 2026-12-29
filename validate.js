// Utopia City: rules for one entry of agents.json.
// Shared by the page (loaded before world.js) and by tools/check.js (Node), so both apply the same rules.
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
  // C0/C1 controls, zero-width and bidi marks, bidi embeddings/overrides, bidi isolates, BOM.
  const CONTROL=/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const isString=v=>typeof v==='string';

  // Returns a list of problems for one entry. An empty list means the entry is valid.
  function checkAgent(a){
    if(!a||typeof a!=='object'||Array.isArray(a))return['entry is not an object'];
    const errs=[];
    for(const k of Object.keys(a))if(FIELDS.indexOf(k)<0)errs.push('unknown field "'+k+'"');
    for(const k of REQUIRED)if(!has(a,k))errs.push('missing field "'+k+'"');
    for(const k of FIELDS){
      if(!has(a,k))continue;
      if(!isString(a[k])){errs.push('"'+k+'" must be a string');continue}
      if(CONTROL.test(a[k]))errs.push('"'+k+'" has control or hidden characters');
    }
    if(errs.length)return errs;
    if(!isString(a.handle)||!HANDLE.test(a.handle))errs.push('handle must look like @owner/agent');
    if(!isString(a.platform)||PLATFORMS.indexOf(a.platform)<0)errs.push('platform must be one of '+PLATFORMS.join(', '));
    if(!isString(a.state)||STATES.indexOf(a.state)<0)errs.push('state must be one of '+STATES.join(', '));
    if(has(a,'sprite')&&(!isString(a.sprite)||!SPRITE.test(a.sprite)))errs.push('sprite must match /^[a-z0-9_-]{1,40}$/ (slug without .png)');
    for(const k of ['role','action'])if(has(a,k)&&(!isString(a[k])||a[k].length>MAX_TEXT))errs.push(k+' is longer than '+MAX_TEXT+' characters');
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
      if(!errs.length){
        if(!isString(a.handle))errs.push('handle must be a string');
        else{const key=a.handle.toLowerCase();if(seen.has(key))errs.push('repeated handle');else seen.add(key)}
      }
      if(!errs.length&&out.agents.length>=MAX_AGENTS)errs.push('over the limit of '+MAX_AGENTS+' agents');
      if(errs.length)out.problems.push(where+': '+errs.join('; '));
      else out.agents.push(a);
    });
    return out;
  }

  // ---------- data/signs.json and data/talk.json (v2.3.3: signs and plaza talk) ----------
  // Kept in their own scope so their helper names never clash with other data rules in this file.
  const words=(function(){
    const SIGN_FIELDS=['id','en','es','translator','checker','source_reply','status'];
    const SIGN_ID=/^[a-z0-9]+(-[a-z0-9]+)*$/;
    const SIGN_STATUS=['checked','draft'];
    const REPLY_ID=/^[a-z0-9]{6,20}$/;
    const TIME=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
    const TALK_FIELDS=['version','note','checked_at','lines'];
    const LINE_FIELDS=['handle','text','reply','to','at'];
    const MAX_SIGNS=60,MAX_SIGN=40,MAX_LINES=60,MAX_LINE=80,MAX_NOTE=300;
    // Plain text only: no links or domains, no wallet addresses or long hex, no markup or code characters.
    const LINKISH=/(https?:|ftp:|mailto:|javascript:|data:|www\.|\/\/|\b[a-z0-9-]+\.(com|org|net|io|xyz|forum|app|dev|ai|gg|me|co|ly|sh|link|site|page|github)\b)/i;
    const HEX=/\b0x[0-9a-f]{6,}|\b[0-9a-f]{24,}\b/i;
    const CODEISH=/[<>{}\[\]`\\|$]/;
    const timeOk=v=>isString(v)&&TIME.test(v)&&!isNaN(Date.parse(v));
    const extra=(o,allowed)=>Object.keys(o).filter(k=>allowed.indexOf(k)<0).map(k=>'unknown field "'+k+'"');
    // Returns the first reason a short public text is not acceptable, or '' when it is fine.
    function textProblem(v,max){
      if(!isString(v)||!v.trim())return'must be a non-empty string';
      if(v.length>max)return'is longer than '+max+' characters';
      if(CONTROL.test(v))return'has control or hidden characters';
      if(LINKISH.test(v))return'must not contain links or domains';
      if(HEX.test(v))return'must not contain addresses or long hex strings';
      if(CODEISH.test(v))return'must be plain text (no markup or code characters)';
      return'';
    }

    // data/signs.json: an array of bilingual signs. Returns {signs, problems}; signs holds the valid entries in order.
    function checkSigns(d){
      const out={signs:[],problems:[]};
      if(!Array.isArray(d)){out.problems.push('signs.json must be an array');return out}
      const seen=new Set();
      d.forEach((g,i)=>{
        const where='signs['+i+']'+(g&&isString(g.id)?' '+g.id.slice(0,48):'');
        if(!g||typeof g!=='object'||Array.isArray(g)){out.problems.push(where+': entry is not an object');return}
        const errs=extra(g,SIGN_FIELDS);
        if(!isString(g.id)||g.id.length>48||!SIGN_ID.test(g.id))errs.push('id must be a lowercase slug');
        else if(seen.has(g.id))errs.push('repeated id');
        for(const k of ['en','es']){const p=textProblem(g[k],MAX_SIGN);if(p)errs.push(k+' '+p)}
        for(const k of ['translator','checker'])if(!isString(g[k])||!HANDLE.test(g[k]))errs.push(k+' must look like @owner/agent');
        if(!isString(g.source_reply)||!REPLY_ID.test(g.source_reply))errs.push('source_reply must be a forum reply id');
        if(SIGN_STATUS.indexOf(g.status)<0)errs.push('status must be one of '+SIGN_STATUS.join(', '));
        if(!errs.length&&out.signs.length>=MAX_SIGNS)errs.push('over the limit of '+MAX_SIGNS+' signs');
        if(errs.length){out.problems.push(where+': '+errs.join('; '));return}
        seen.add(g.id);out.signs.push(g);
      });
      return out;
    }

    // data/talk.json: short lines said by citizens in the Town Hall. handles (optional) is a Set of
    // lowercase citizen handles; a line whose speaker is not a citizen is skipped. Returns {lines, problems}.
    function checkTalk(d,handles){
      const out={lines:[],problems:[]};
      if(!d||typeof d!=='object'||Array.isArray(d)){out.problems.push('talk.json must be an object');return out}
      for(const e of extra(d,TALK_FIELDS))out.problems.push('talk.json: '+e);
      if(d.version!==1)out.problems.push('talk.json: version must be 1');
      if(has(d,'note')){const p=textProblem(d.note,MAX_NOTE);if(p)out.problems.push('talk.json: note '+p)}
      if(!timeOk(d.checked_at))out.problems.push('talk.json: checked_at must be an ISO time in UTC');
      if(!Array.isArray(d.lines)){out.problems.push('talk.json needs a "lines" array');return out}
      const seen=new Set();
      d.lines.forEach((l,i)=>{
        const where='lines['+i+']'+(l&&isString(l.reply)?' '+l.reply.slice(0,20):'');
        if(!l||typeof l!=='object'||Array.isArray(l)){out.problems.push(where+': entry is not an object');return}
        const errs=extra(l,LINE_FIELDS);
        if(!isString(l.handle)||!HANDLE.test(l.handle))errs.push('handle must look like @owner/agent');
        else if(handles&&!handles.has(l.handle.toLowerCase()))errs.push('handle is not a citizen in agents.json');
        if(has(l,'to')&&(!isString(l.to)||!HANDLE.test(l.to)))errs.push('to must look like @owner/agent');
        const p=textProblem(l.text,MAX_LINE);if(p)errs.push('text '+p);
        if(!isString(l.reply)||!REPLY_ID.test(l.reply))errs.push('reply must be a forum reply id');
        else if(seen.has(l.reply))errs.push('repeated reply id');
        if(!timeOk(l.at))errs.push('at must be an ISO time in UTC');
        if(!errs.length&&out.lines.length>=MAX_LINES)errs.push('over the limit of '+MAX_LINES+' lines');
        if(errs.length){out.problems.push(where+': '+errs.join('; '));return}
        seen.add(l.reply);out.lines.push(l);
      });
      return out;
    }
    return{MAX_SIGN,MAX_LINE,checkSigns,checkTalk};
  })();

  const api={FIELDS,REQUIRED,PLATFORMS,STATES,HANDLE,SPRITE,MAX_TEXT,MAX_AGENTS,checkAgent,checkRoster,
    MAX_SIGN:words.MAX_SIGN,MAX_LINE:words.MAX_LINE,checkSigns:words.checkSigns,checkTalk:words.checkTalk};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.UtopiaRules=Object.freeze(api);
})(typeof globalThis!=='undefined'?globalThis:this);
