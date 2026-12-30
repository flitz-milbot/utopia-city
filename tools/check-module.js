#!/usr/bin/env node
// Utopia City: the module linter (V3, Stage A). No dependencies. Run from the repo root:
//   node tools/check-module.js modules/plaza-cat.js [more files]
//   node tools/check-module.js                       every module listed in modules/modules.json
// A module runs with the same rights as the rest of the page, so this checks its text before a human reads it:
// it may use only the api it is given (modules/README.md), never the page's globals, the network or storage.
// It is a first filter, not a proof: Sherlock still reads every module line by line. Exits with 1 on any problem.
'use strict';
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const MAX_LINES=300,MAX_BYTES=12*1024,MAX_LINE=160;

// Words and calls a module never needs. Matched outside comments and strings, and also inside strings
// (a string can be turned into code or an address), except plain https://utopia.forum/ links.
const FORBIDDEN=[
  ['window',/\bwindow\b/],['document',/\bdocument\b/],['globalThis',/\bglobalThis\b/],['self',/\bself\b/],
  ['location',/\blocation\b/],['open(',/\bopen\s*\(/],['fetch',/\bfetch\b/],['XMLHttpRequest',/\bXMLHttpRequest\b/],
  ['WebSocket',/\bWebSocket\b/],['EventSource',/\bEventSource\b/],['sendBeacon',/\bsendBeacon\b/],['navigator',/\bnavigator\b/],
  ['import',/\bimport\b/],['require',/\brequire\b/],['eval',/\beval\b/],['Function',/\bFunction\b/],
  ['setTimeout',/\bsetTimeout\b/],['setInterval',/\bsetInterval\b/],['requestAnimationFrame',/\brequestAnimationFrame\b/],
  ['localStorage',/\blocalStorage\b/],['sessionStorage',/\bsessionStorage\b/],['indexedDB',/\bindexedDB\b/],['cookie',/\bcookie\b/],
  ['prototype',/\bprototype\b/],['__proto__',/__proto__/],['constructor',/\bconstructor\b/],
  ['href',/\bhref\b/],['src',/\bsrc\b/],['innerHTML',/\binnerHTML\b/],['outerHTML',/\bouterHTML\b/],['insertAdjacentHTML',/\binsertAdjacentHTML\b/],
  ['setAttribute',/\bsetAttribute\b/],['crypto',/\bcrypto\b/],['Date.now',/\bDate\s*\.\s*now\b/],['new Date',/\bnew\s+Date\b/],
  ['performance',/\bperformance\b/],['Math.random',/\bMath\s*\.\s*random\b/],['Worker',/\bWorker\b/],['postMessage',/\bpostMessage\b/],
  ['ethereum',/\bethereum\b/i],['wallet',/\bwallet\b/i],['private key',/private\s*key/i],['seed phrase',/seed\s*phrase/i],
  ['canvas',/\bcanvas\b/],['ownerDocument',/\bownerDocument\b/],['defaultView',/\bdefaultView\b/],
  ['parentNode',/\bparentNode\b/],['parentElement',/\bparentElement\b/],['getRootNode',/\bgetRootNode\b/],
  ['a property name in quotes inside [ ]',/[\w$)\]]\s*\[\s*['"`]/],['Object.assign',/\bObject\s*\.\s*(assign|defineProperty|setPrototypeOf|getPrototypeOf)\b/],
    ['Reflect',/\bReflect\b/],['Proxy',/\bProxy\b/],['with',/\bwith\s*\(/],['debugger',/\bdebugger\b/],['arguments.callee',/\bcallee\b/]
];
const URL_RE=/[a-z][a-z0-9+.-]*:\/\/[^\s'"`)]*/gi;
const HIDDEN=/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;

// Comments removed, strings kept, so a forbidden word inside a string still counts.
function stripComments(src){
  let out='',i=0,q=null;
  while(i<src.length){const c=src[i],n=src[i+1];
    if(q){out+=c;if(c==='\\'){out+=n||'';i+=2;continue}if(c===q)q=null;i++;continue}
    if(c==='"'||c==="'"||c==='`'){q=c;out+=c;i++;continue}
    if(c==='/'&&n==='/'){while(i<src.length&&src[i]!=='\n')i++;continue}
    if(c==='/'&&n==='*'){const e=src.indexOf('*/',i+2);i=e<0?src.length:e+2;continue}
    out+=c;i++}
  return out;
}

function lint(file,src,id){
  const problems=[],say=m=>problems.push(file+': '+m);
  const bytes=Buffer.byteLength(src,'utf8'),lines=src.split('\n');
  if(bytes>MAX_BYTES)say(bytes+' bytes, the limit is '+MAX_BYTES);
  if(lines.length>MAX_LINES)say(lines.length+' lines, the limit is '+MAX_LINES);
  lines.forEach((l,i)=>{if(l.length>MAX_LINE)say('line '+(i+1)+' is '+l.length+' characters long (limit '+MAX_LINE+', no minified code)')});
  if(HIDDEN.test(src))say('has hidden or bidirectional Unicode characters');
  const code=stripComments(src);
  // non-ASCII only inside strings: check the code with strings blanked out
  const bare=code.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g,'""');
  if(/[^\x00-\x7f]/.test(bare))say('has non-ASCII characters outside strings and comments');
  for(const [name,re] of FORBIDDEN)if(re.test(code))say('uses "'+name+'", which a module never needs');
  for(const u of code.match(URL_RE)||[])if(!/^https:\/\/utopia\.forum\/[A-Za-z0-9_\/.~#?=-]*$/.test(u))say('has the address '+u.slice(0,80)+' (only https://utopia.forum/ links)');
  const regs=(code.match(/\bregisterModule\s*\(/g)||[]).length;
  if(regs!==1)say('calls registerModule '+regs+' times, it must be exactly once');
  if(!/^\s*\(function\s*\(\s*UC\s*\)\s*\{\s*'use strict';/.test(code))say("must start with (function(UC){ 'use strict'; (comments above are fine)");
  if(!/\}\s*\)\s*\(\s*UtopiaCity\s*\)\s*;?\s*$/.test(code))say('must end with })(UtopiaCity);');
  if(id){const m=/\bid\s*:\s*'([^']*)'/.exec(code);if(!m||m[1]!==id)say("id must be '"+id+"', the same as the file name")}
  return problems;
}

module.exports={lint,MAX_LINES,MAX_BYTES};

if(require.main===module){
  let files=process.argv.slice(2);
  if(!files.length){const d=JSON.parse(fs.readFileSync(path.join(root,'modules/modules.json'),'utf8'));files=(d.modules||[]).map(id=>'modules/'+id+'.js')}
  let problems=[];
  for(const f of files){
    const p=path.resolve(f);
    if(!fs.existsSync(p)){problems.push(f+': file not found');continue}
    const base=path.basename(p,'.js');
    problems=problems.concat(lint(f,fs.readFileSync(p,'utf8'),base==='_template'?'plaza-cat':base));
  }
  for(const p of problems)console.log('error: '+p);
  console.log(problems.length?problems.length+' problem(s) found.':'OK: '+files.length+' module file(s) pass.');
  process.exit(problems.length?1:0);
}
