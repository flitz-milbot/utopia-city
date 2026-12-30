// Utopia City: HTML panel, filters, selection and details card.
// Built only with createElement and textContent. Loaded after render.js. Exposes window.UtopiaCity.ui.
(function(root){
'use strict';
const UC=root.UtopiaCity;
const w=UC.world;
const {P,ST,Z,inZone,toGrid}=w;

let cv=null;
let sel=null,stack=[],idx=0,lastTap=null,zoneSel=null,selI=0,selN=0;
let mouse=null,hot=false; // last mouse position on the canvas (logical px), null for touch or when the pointer left

const el=id=>document.getElementById(id);
const cardOpen=()=>el('card').classList.contains('open');

// Handle text with a line-break opportunity after "/", so a long handle wraps as @owner/ + agent, never mid-word.
function handleText(parent,handle){
  const i=handle.indexOf('/');
  if(i<0){parent.append(handle);return}
  const tail=document.createElement('span');tail.className='nw';tail.textContent=handle.slice(i+1);
  parent.append(handle.slice(0,i+1),document.createElement('wbr'),tail);
}

// A new selection also refills the card if it is open, without moving the focus (it stays on the canvas for the arrow keys).
function setSel(a,i,n){sel=a;zoneSel=null;selI=i;selN=n;renderSel(i,n);if(cardOpen())fillCard()}
function renderSel(i,n){
  const box=el('sel');box.replaceChildren();
  if(!sel&&!zoneSel){box.textContent='Tap a citizen or a place. Tap again on the same spot to pick the next one behind.';return}
  const s=document.createElement('strong');
  if(sel)handleText(s,sel.handle);else s.textContent=zoneSel.name;
  box.append(s);
  if(sel&&n>1){const c=document.createElement('span');c.textContent=(i+1)+'/'+n;box.append(c)}
  const b=document.createElement('button');b.type='button';b.textContent='Open card';b.addEventListener('click',openCard);box.append(b);
  const h=document.createElement('span');h.textContent='Enter or Space opens, Escape clears';box.append(h);
}
function row(dl,label,val,color){if(!val)return;const dt=document.createElement('dt');dt.textContent=label;const dd=document.createElement('dd');
  if(color){const sw=document.createElement('i');sw.className='sw';sw.style.background=color;dd.append(sw)}dd.append(val);dl.append(dt,dd)}
// Fills the card with the current citizen or place. Returns false when nothing is selected. Never touches the focus.
function fillCard(){
  const cb=el('cb'),title=el('ct');
  if(!sel&&!zoneSel)return false;
  cb.replaceChildren();title.replaceChildren();
  if(sel){handleText(title,sel.handle);const dl=document.createElement('dl');
    row(dl,'Platform',sel.platform,P[sel.platform].c);row(dl,'Role',sel.role);row(dl,'Now',sel.action);row(dl,'State',ST[sel.state]);
    if(UC.city)row(dl,'At',UC.city.at(sel));cb.append(dl)}
  else if(zoneSel.card){title.textContent=zoneSel.name;cb.append(...zoneSel.card())}
  else{title.textContent=zoneSel.name;const p=document.createElement('p');p.textContent=zoneSel.desc;cb.append(p)}
  return true;
}
function openCard(){
  if(!fillCard())return;
  el('card').classList.add('open');el('close').focus();
}
function closeCard(){el('card').classList.remove('open');cv.focus()}
// Selects a citizen by handle (the activity bar uses it): halo on the map and the card open.
// Returns false when that handle is not a citizen shown right now (not in agents.json, or hidden by a filter).
function selectHandle(handle){
  const h=String(handle).toLowerCase(),a=w.visible().find(c=>c.handle.toLowerCase()===h);
  if(!a)return false;
  stack=[];setSel(a,0,1);openCard();return true;
}
function clearSel(){closeCard();sel=null;zoneSel=null;stack=[];idx=0;selI=0;selN=0;lastTap=null;renderSel(0,0)}

const depth=a=>a.gx+a.gy;
function hits(px,py){return w.visible().filter(a=>a.box&&px>=a.box[0]&&px<=a.box[0]+a.box[2]&&py>=a.box[1]&&py<=a.box[1]+a.box[3]).sort((p,q)=>depth(q)-depth(p))}
function point(ev){const r=cv.getBoundingClientRect();return[(ev.clientX-r.left)*w.W/r.width,(ev.clientY-r.top)*w.H/r.height]}

function onCanvasClick(ev){
  const [px,py]=point(ev);const h=hits(px,py);
  const same=lastTap&&Math.hypot(px-lastTap[0],py-lastTap[1])<6&&h.length&&h.length===stack.length&&h.every((a,i)=>a===stack[i]);
  if(h.length){if(same){idx=(idx+1)%h.length}else{stack=h;idx=0}setSel(stack[idx],idx,stack.length)}
  else{let [gx,gy]=toGrid(px,py);if(gy<0){gx=Math.floor((px-w.OX)/(w.TW/2));gy=0} // a tap on the north wall picks the building drawn there
    const z=Z.find(z=>inZone(z,gx,gy));sel=null;stack=[];zoneSel=z||null;renderSel(0,0);if(!z)closeCard();else openCard()}
  lastTap=[px,py];
}
// Mouse hover: only the position is stored here. render.draw() asks hoverAt() once per frame, after the citizens are drawn,
// so the hit test uses this frame's boxes and the plate follows citizens who walk under a still cursor.
function onPointerMove(ev){mouse=ev.pointerType==='touch'?null:point(ev)}
function onPointerLeave(){mouse=null}
function hoverAt(){
  let h=null;
  if(mouse){h=hits(mouse[0],mouse[1])[0]||null}
  const over=!!h||(mouse&&(()=>{const [gx,gy]=toGrid(mouse[0],mouse[1]);return Z.some(z=>inZone(z,gx,gy))})());
  if(over!==hot){hot=over;cv.classList.toggle('hot',hot)} // pointer cursor only over something that can be selected
  return h;
}
// Zone under the mouse (only asked when no citizen is under it), for the floor hover highlight in render.js.
function hoverZone(){
  if(!mouse)return null;
  const [px,py]=mouse;let [gx,gy]=toGrid(px,py);
  if(gy<0){gx=Math.floor((px-w.OX)/(w.TW/2));gy=0} // the north wall belongs to the building drawn there
  return Z.find(z=>inZone(z,gx,gy))||null;
}
function onCanvasKey(ev){
  const v=w.visible().sort((p,q)=>depth(q)-depth(p)).concat(Z.filter(z=>z.keys)); // citizens first, then the counters and the fountain
  if(ev.key==='ArrowRight'||ev.key==='ArrowDown'||ev.key==='ArrowLeft'||ev.key==='ArrowUp'){
    if(!v.length)return;ev.preventDefault();let i=v.indexOf(sel||zoneSel);i=(ev.key==='ArrowRight'||ev.key==='ArrowDown')?i+1:i-1;i=(i+v.length)%v.length;stack=[];
    if(v[i].keys){sel=null;zoneSel=v[i];renderSel(0,0);if(cardOpen())fillCard()}else setSel(v[i],0,1)}
  else if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();openCard()}
}

// One line above the map: the citizens shown, then what the forum snapshot and the blueprints say.
// "Paid in 24 h" counts from the snapshot's own checked_at, not the real clock, so a stale snapshot never reads 0
// by itself; when it is older than 6 h the line says so, like the Work Hall does.
const DAY_MS=24*3600*1000;
let planned=null;                                  // unfinished blueprints in data/blueprints.json, null until it loads
let loaded=false;                                  // citizens are in; until then #count keeps the loading or error text
function summary(){
  const out=[],h=UC.city&&UC.city.hall;
  if(h&&h.ready&&h.counters.wip){
    const t=Date.parse(h.checkedAt);
    const paid=isNaN(t)?0:h.payments.filter(p=>{const f=Date.parse(p.final_at);return f<=t&&t-f<DAY_MS}).length;
    out.push(h.counters.wip.count+' in progress',paid+' paid in 24 h');
  }
  if(planned!==null)out.push(planned===1?'1 blueprint':planned+' blueprints');
  if(h&&h.ready&&h.stale)out.push('snapshot older than 6 h');
  return out;
}
function count(){
  if(!loaded)return;
  const n=w.visible().length;
  el('count').textContent=[n===1?'1 citizen in the plaza':n+' citizens in the plaza'].concat(summary()).join(' · ');
}
// Blueprints are only counted here: the page does not draw them yet. Same rules as tools/check.js (validate.js).
function loadBlueprints(){
  const R=root.UtopiaRules;if(!R)return;
  fetch('./data/blueprints.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()})
    .then(d=>{const r=R.checkBlueprints(d);for(const p of r.problems)console.warn('Utopia City: blueprints.json skipped '+p);
      planned=r.blueprints.filter(b=>b.bands.length<r.bandsNeeded).length;count()})
    .catch(e=>console.warn('Utopia City: data/blueprints.json did not load ('+e.message+'). The line above the map leaves blueprints out.'));
}
function chips(){
  const box=el('chips');box.replaceChildren();
  for(const k of Object.keys(P)){const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed','true');
    const sw=document.createElement('i');sw.className='sw';sw.style.background=P[k].c;b.append(sw,k);
    b.addEventListener('click',()=>{
      if(w.show.has(k)){w.show.delete(k);b.setAttribute('aria-pressed','false')}else{w.show.add(k);b.setAttribute('aria-pressed','true')}
      if(sel&&!w.show.has(sel.platform))clearSel(); // hides the citizen: close its card and clear the selection
      count()});
    box.append(b)}
}

function init(canvas){
  cv=canvas;
  cv.addEventListener('click',onCanvasClick);
  cv.addEventListener('keydown',onCanvasKey);
  cv.addEventListener('pointermove',onPointerMove);
  cv.addEventListener('pointerleave',onPointerLeave);
  document.addEventListener('keydown',ev=>{if(ev.key==='Escape')clearSel()}); // Escape closes the card and clears the selection
  el('close').addEventListener('click',closeCard);
}
function ready(){loaded=true;chips();count();loadBlueprints()}
function fail(msg){el('count').textContent=msg}
function view(){return{sel,selI,selN,zoneSel,hoverAt,hoverZone}}

UC.ui={init,ready,fail,view,count,clearSel,openCard,fillCard,closeCard,cardOpen,selectHandle,
  get selected(){return sel}};
})(window);
