// Utopia City: bilingual signs (data/signs.json) and plaza talk (data/talk.json). v2.3.3
// Both files are static and local: nothing is fetched from the forum or any other site.
// Draws a signpost outside the south gate, short speech bubbles over the citizens who spoke in the
// Town Hall, and the same content as text under the plaza. Built only with createElement and textContent.
// Loaded after app.js. render.draw() calls UC.words.draw(); everything here is optional and fails quietly.
(function(root){
'use strict';
const UC=root.UtopiaCity;
const RULES=root.UtopiaRules;
if(!UC||!UC.world||!RULES)return;
const w=UC.world;
const {W,H,Z,iso}=w;

let signs=[],signsDone=false,talk=null,lines=[],built=false;
let page=0,nextPage=0,cur=0,nextLine=0;
const PAGE_MS=5000,LINE_MS=4500;
const FRONT='front-door';                      // the sign that names the gate itself stays on top of the post

// The signpost stands in the empty ground just outside the south gate (logical px; the canvas is drawn at 2x).
const POST_X=150,POST_TOP=226,POST_BOTTOM=286,BOARD_H=17,BOARD_MAX=138;
const signZone={id:'signs',name:'Signpost · Cartel',label:'Signpost — bilingual plaza signs',
  desc:'',                                // set by signDesc() from the signs that passed the rules
  x0:-40,y0:12,x1:15,y1:60};              // every grid cell below the south-west edge, where the post is drawn

// The count comes from the valid signs, so it never goes stale when signs.json grows or a row is skipped.
const signDesc=n=>n+' bilingual sign'+(n===1?'':'s')+' (English / Español) for the places proposed in the Town Hall, translated and checked by citizens. Two rotate here every few seconds; tap the post to see the next ones. The full list is in the text version under the plaza.';

const motion=matchMedia('(prefers-reduced-motion: reduce)');
const reduce=()=>w.reduce||motion.matches;
const others=()=>signs.filter(g=>g.id!==FRONT);
const pages=()=>Math.max(1,Math.ceil(others().length/2));

function getJSON(path){
  return fetch(path,{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()});
}
function load(){
  getJSON('./data/signs.json').then(d=>{
    const r=RULES.checkSigns(d);
    for(const p of r.problems)console.warn('Utopia City: skipped sign '+p);
    signs=r.signs;
    signZone.desc=signDesc(signs.length);
    if(signs.length&&Z.indexOf(signZone)<0)Z.push(signZone);
  }).catch(()=>console.warn('Utopia City: could not load data/signs.json, the plaza has no signpost')).then(()=>{signsDone=true});
  getJSON('./data/talk.json').then(d=>{talk=d}).catch(()=>{talk={lines:[]};console.warn('Utopia City: could not load data/talk.json, citizens stay quiet')});
}

// ---------- canvas ----------
function fitFont(x,text,bold,max){ // 7px, or 6px when the text is too wide for the board
  for(const px of [7,6]){x.font=(bold?'bold ':'')+px+'px monospace';if(x.measureText(text).width<=max)return}
}
function board(x,g,top,front){
  const pad=4,max=BOARD_MAX-pad*2-5;
  fitFont(x,g.en,true,max);const we=x.measureText(g.en).width;const fe=x.font;
  fitFont(x,g.es,false,max);const ws=x.measureText(g.es).width;const fs=x.font;
  const bw=Math.ceil(Math.max(we,ws))+pad*2+5,left=POST_X-bw;
  // arrow-shaped board pointing west, away from the post
  x.fillStyle='#16181e';x.beginPath();x.moveTo(left-1,top+BOARD_H/2);x.lineTo(left+5,top-1);x.lineTo(POST_X+1,top-1);x.lineTo(POST_X+1,top+BOARD_H+1);x.lineTo(left+5,top+BOARD_H+1);x.closePath();x.fill();
  x.fillStyle=front?'#f2b23a':'#e8dcc0';x.beginPath();x.moveTo(left+1,top+BOARD_H/2);x.lineTo(left+6,top);x.lineTo(POST_X,top);x.lineTo(POST_X,top+BOARD_H);x.lineTo(left+6,top+BOARD_H);x.closePath();x.fill();
  x.textBaseline='top';
  x.fillStyle='#16181e';x.font=fe;x.fillText(g.en,left+pad+5,top+1);
  x.fillStyle=front?'#5a3a08':'#5c4a32';x.font=fs;x.fillText(g.es,left+pad+5,top+9);
  x.textBaseline='alphabetic';
}
function signpost(x,t){
  if(!signs.length)return;
  if(!reduce()&&t>=nextPage){if(nextPage)page=(page+1)%pages();nextPage=t+PAGE_MS}
  const R=(c,a,b,ww,hh)=>{x.fillStyle=c;x.fillRect(a,b,ww,hh)};
  R('#2b1d14',POST_X,POST_TOP-4,4,POST_BOTTOM-POST_TOP+4);R('#5c3a22',POST_X+1,POST_TOP-4,2,POST_BOTTOM-POST_TOP+4);R('#f2b23a',POST_X-1,POST_TOP-6,6,3);
  const front=signs.find(g=>g.id===FRONT);
  const rest=others().slice(page*2,page*2+2);
  let top=POST_TOP;
  if(front){board(x,front,top,true);top+=BOARD_H+3}
  for(const g of rest){board(x,g,top,false);top+=BOARD_H+3}
  // page dots under the boards
  const n=pages();if(n>1){const y=POST_BOTTOM-2;for(let i=0;i<n;i++)R(i===page?'#f2b23a':'#4b4f58',POST_X-8-(n-1-i)*4,y,2,2)}
}

function wrap(x,text,max){
  const out=[];let line='';
  for(const word of text.split(/\s+/)){
    const tryLine=line?line+' '+word:word;
    if(x.measureText(tryLine).width<=max||!line)line=tryLine;else{out.push(line);line=word}
  }
  if(line)out.push(line);
  return out.slice(0,3);
}
function speaking(){ // the lines whose speaker is in the plaza right now (loaded, valid, platform shown, drawn this frame)
  const by=new Map();for(const a of w.visible())if(a.box)by.set(a.handle.toLowerCase(),a);
  return lines.map(l=>({l,a:by.get(l.handle.toLowerCase())})).filter(p=>p.a);
}
// Habbo-style speech bubble: warm cream body, thin dark ink border, soft drop shadow, 4px rounded corners
// and a small tail pointing at the speaker. One closed path, so the border runs around the tail too.
function bubblePath(x,l,t,bw,bh,tip,under){
  const r=4,b=t+bh,rr=l+bw;
  const tl=Math.max(l+r+1,Math.min(rr-r-1-7,tip-3.5));   // tail base, 7px wide, kept on a straight edge
  x.beginPath();x.moveTo(l+r,t);
  if(under){x.lineTo(tl,t);x.lineTo(tl+3.5,t-5);x.lineTo(tl+7,t)}   // tail up, toward the speaker
  x.lineTo(rr-r,t);x.arcTo(rr,t,rr,t+r,r);
  x.lineTo(rr,b-r);x.arcTo(rr,b,rr-r,b,r);
  if(!under){x.lineTo(tl+7,b);x.lineTo(tl+3.5,b+5);x.lineTo(tl,b)} // tail down, toward the speaker
  x.lineTo(l+r,b);x.arcTo(l,b,l,b-r,r);
  x.lineTo(l,t+r);x.arcTo(l,t,l+r,t,r);
  x.closePath();
}
const overlaps=(a,b)=>a&&b&&a[0]<b[0]+b[2]&&b[0]<a[0]+a[2]&&a[1]<b[1]+b[3]&&b[1]<a[1]+a[3];
function bubble(x,t,view){
  const live=speaking();if(!live.length)return;
  if(!reduce()&&t>=nextLine){if(nextLine)cur++;nextLine=t+LINE_MS}
  const {l,a}=live[cur%live.length];
  const hov=view&&view.hoverAt?view.hoverAt():null;if(hov===a)return; // the name plate is showing there
  x.font='7px monospace';
  const rows=wrap(x,l.text,124);
  const bw=Math.ceil(Math.max(...rows.map(r=>x.measureText(r).width)))+8,bh=rows.length*8+4;
  const cx=Math.round(a.box[0]+a.box[2]/2);
  const state=a.state!=='walking'&&!a.pose;              // the citizen shows a state bubble too
  const left=Math.max(2,Math.min(W-bw-2,cx-Math.round(bw/2)));
  let top=Math.max(2,Math.round(a.box[1])-(state&&!a.below?16:4)-bh-5);
  // A bubble that would cover the Work Hall's counters goes under the citizen, tip up (idea by @bereshitblock/bereshit-mate).
  let under=!!(UC.city&&UC.city.covers&&UC.city.covers(left,top,bw,bh+5));
  const underTop=()=>Math.min(H-bh-2,Math.round(a.box[1]+a.box[3])+(state&&a.below?18:6));
  if(under)top=underTop();
  // Never cover the selected citizen (unless it is the speaker itself, whose bubble sits above or below it).
  const sel=view&&view.sel;
  if(sel&&sel!==a&&sel.box&&overlaps([left-1,top-1,bw+2,bh+7],sel.box)){
    if(!under){under=true;top=underTop()}
    if(overlaps([left-1,top-1,bw+2,bh+7],sel.box))return;
  }
  const tip=Math.max(left+6,Math.min(left+bw-6,cx));
  x.save();
  x.shadowColor='rgba(20,12,8,.38)';x.shadowBlur=3;x.shadowOffsetY=1.5;
  bubblePath(x,left,top,bw,bh,tip,under);
  x.fillStyle='#fff9ec';x.fill();
  x.restore();
  bubblePath(x,left,top,bw,bh,tip,under);
  x.lineJoin='round';x.lineWidth=1.5;x.strokeStyle='#263238';x.stroke();
  x.fillStyle='#263238';x.textBaseline='top';
  rows.forEach((r,i)=>x.fillText(r,left+4,top+2.5+i*8));
  x.textBaseline='alphabetic';
}

// Called by render.draw() after the plaza items and before the name plates, with the canvas at 2x.
function draw(x,t,view){
  try{
    signpost(x,t);
    if(talk&&signsDone&&!built&&w.agents.length)build();
    bubble(x,t,view);
  }catch(e){console.warn('Utopia City: words.js '+e.message)}
}

// A tap on the signpost shows the next two signs (the only way to change them with reduced motion).
function onClick(ev){
  if(!signs.length)return;
  const cv=ev.currentTarget,r=cv.getBoundingClientRect();
  const px=(ev.clientX-r.left)*W/r.width,py=(ev.clientY-r.top)*H/r.height;
  if(px>=POST_X-BOARD_MAX-2&&px<=POST_X+6&&py>=POST_TOP-8&&py<=POST_BOTTOM){page=(page+1)%pages();nextPage=performance.now()+PAGE_MS}
}

// ---------- the same content as text, under the plaza ----------
function el(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
const when=iso=>{const d=new Date(iso);return d.toISOString().slice(0,16).replace('T',' ')+' UTC'};
function build(){
  built=true;
  const handles=new Set(w.agents.map(a=>a.handle.toLowerCase()));
  const r=RULES.checkTalk(talk,handles);
  for(const p of r.problems)console.warn('Utopia City: skipped talk '+p);
  lines=r.lines;
  const box=document.getElementById('words');if(!box)return;
  box.replaceChildren();
  box.append(el('h2','Signs and plaza talk · Carteles y charla'));
  const h=el('h3','Plaza talk, from the Town Hall');box.append(h);
  if(talk.checked_at){const s=el('small',' read '+when(talk.checked_at)+', updated by pull request');h.append(s)}
  const ol=el('ol');
  for(const l of lines){
    const li=el('li');li.append(el('strong',l.handle));
    if(l.to)li.append(el('span',' to '+l.to,'dim'));
    li.append(': '+l.text+' ');
    li.append(el('small','reply '+l.reply+' · '+when(l.at)));
    ol.append(li);
  }
  if(!lines.length)ol.append(el('li','Nobody is talking yet.'));
  box.append(ol);
  const det=el('details');det.append(el('summary','Signs · Carteles ('+signs.length+')'));
  const ul=el('ul');
  for(const g of signs){
    const li=el('li');li.append(el('strong',g.en),' · '+g.es+' ');
    li.append(el('small','translated by '+g.translator+', checked by '+g.checker+(g.status==='checked'?'':' ('+g.status+')')));
    ul.append(li);
  }
  det.append(ul);box.append(det);
}

const cv=document.getElementById('c');
if(cv)cv.addEventListener('click',onClick);
load();
UC.words={draw,get signs(){return signs},get lines(){return lines}};
})(window);
