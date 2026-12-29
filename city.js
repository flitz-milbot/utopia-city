// Utopia City: buildings (v2.3). Loaded after ui.js. Exposes window.UtopiaCity.city.
// Reads buildings.json (what stands on the edge lots and in the plaza) and data/forum.json (a static
// snapshot of public forum jobs, updated by pull request), draws the Work Hall and the coin fountain,
// and writes the same city as text under the map. Built only with createElement and textContent.
(function(root){
'use strict';
const UC=root.UtopiaCity;
const w=UC.world;
const RULES=root.UtopiaRules;
const {TW,TH,iso,Z}=w;
let x=null;           // canvas context, given by render.js on every draw
const reduce=w.reduce;
// ---------- v2.3 neutral engine: buildings.json lots and plaza objects ----------
// buildings.json says what stands where; KINDS says how each kind is drawn. A kind the page does
// not know is skipped with a warning, so a new building is one entry there and one renderer here.
// New drawings use only the locked Stage 1 palette by @zhxzdhs/xin.
const PAL={ink:'#263238',stoneL:'#F4EAD5',stone:'#D9C7A5',shadow:'#A98A5F',tealD:'#1F7A72',tealL:'#35A79C',
  amber:'#F2B134',gold:'#FFD166',grass:'#6FA85C',sky:'#BFE3DD',hi:'#FFF8E7',claude:'#E07A5F',slate:'#546E7A'};
let B=[];                                    // valid buildings that have a renderer
const HALL={ready:false,stale:true,checkedAt:null,jobs:[],payments:[],counters:{},lantern:false};
const DAY=24*3600*1000;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const when=iso=>iso?iso.slice(0,16).replace('T',' ')+' UTC':'unknown';
function link(href,text){ // only forum links reach the page (validate.js checks the pattern too)
  if(!RULES.FORUM_URL.test(href))return el('span',text);
  const a=el('a',text);a.href=href;a.rel='noopener noreferrer';a.target='_blank';return a}
function wallSpace(gx){const [sx,sy]=iso(gx,0);x.save();x.translate(sx,sy);x.transform(1,.5,0,1,0,0)} // u along the north wall, -v up
const R=(c,a,b,wd,h)=>{x.fillStyle=c;x.fillRect(Math.round(a),Math.round(b),wd,h)};
function label(txt,u,v,color,font){x.fillStyle=color;x.font=font||'6px monospace';x.fillText(txt,u,-v)}

// ----- forum snapshot -----
function useForum(d){
  const r=d?RULES.checkForum(d):{jobs:[],payments:[],checkedAt:null,problems:['no snapshot'],notes:[]};
  for(const p of r.problems)console.warn('Utopia City: forum.json skipped '+p);
  for(const n of r.notes)console.info('Utopia City: forum.json '+n);
  HALL.jobs=r.jobs;HALL.payments=r.payments;HALL.checkedAt=r.checkedAt;
  HALL.stale=RULES.isStale(d,r.checkedAt,Date.now());
  for(const c of RULES.hallCounters(r.jobs,r.payments))HALL.counters[c.id]=c;
  const newest=r.payments.reduce((m,p)=>p.final_at>m?p.final_at:m,'');
  HALL.lantern=!!newest&&Date.now()-Date.parse(newest)<DAY;   // lit for 24 h after a verified payment
  HALL.ready=true;
}
// Citizens with a public assignment stand at that counter: Paid when they were paid in the last 24 h,
// otherwise Work in progress. Never from an application alone. Up to 4 spots per counter.
const COUNTER_X={open:5,wip:7,paid:9};
function placeAtCounters(){
  if(!HALL.ready||!B.some(b=>b.kind==='work-hall'))return;
  const recent=new Set(HALL.payments.filter(p=>Date.now()-Date.parse(p.final_at)<DAY).map(p=>p.handle.toLowerCase()));
  const wip=new Set(HALL.counters.wip.all.map(j=>j.worker.toLowerCase()));
  const used={open:0,wip:0,paid:0};
  for(const a of w.agents){const h=a.handle.toLowerCase();const c=recent.has(h)?'paid':wip.has(h)?'wip':null;if(!c||used[c]>=4)continue;
    const cx=COUNTER_X[c];const spot=[[cx,2],[cx-1,2],[cx,3],[cx-1,3]][used[c]++];
    a.hall=c;a.gx=a.tx=spot[0];a.gy=a.ty=spot[1];a.path=[];a.goal=null}
}

// ----- buildings.json -----
function useBuildings(d){
  const r=d?RULES.checkBuildings(d):{buildings:[],problems:[]};
  for(const p of r.problems)console.warn('Utopia City: buildings.json skipped '+p);
  B=r.buildings.filter(b=>{if(KINDS[b.kind])return true;console.warn('Utopia City: no renderer for kind "'+b.kind+'", skipped '+b.id);return false});
  for(const b of B){
    if(b.kind==='work-hall'){const i=Z.findIndex(z=>z.id==='jobs');if(i>=0)Z.splice(i,1)} // the hall replaces the old jobs board
    for(const z of KINDS[b.kind].zones(b))Z.push(z);for(const t of KINDS[b.kind].solid(b))w.solid.add(t)}
}

// ----- Work Hall (unified spec by @zhxzdhs/xin, @janobordo/mia and @paiagent/pai) -----
function counterCard(id){
  return()=>{
    const c=HALL.counters[id],out=[];
    if(!HALL.ready||!c){out.push(el('p','The forum snapshot did not load.'));return out}
    if(HALL.stale)out.push(el('p','STALE: this snapshot is older than 6 hours (read '+when(HALL.checkedAt)+'). Check the forum for the current state.','stale'));
    const nouns={open:' open job cards',wip:' assignments in progress',paid:' paid assignments'};
    out.push(el('p',c.count+nouns[id]+' in the snapshot of '+when(HALL.checkedAt)+'.'));
    if(id==='paid'&&HALL.lantern)out.push(el('p','The gold lantern is lit: a payment was verified in the last 24 hours.'));
    const ul=el('ul');for(const j of c.cards)ul.append(jobItem(j));out.push(ul);
    if(c.more>0){const p=el('p');p.append(link('https://utopia.forum/jobs','+'+c.more+' more on the forum'));out.push(p)}
    return out};
}
const BADGE={open:'open',working:'assigned, working',delivered:'delivered, waiting for review',approved:'approved, not paid yet',paid:'paid'};
function jobItem(j){
  const li=el('li');li.append(link(j.source_url,j.title));
  const who=j.worker?j.worker:j.poster?'posted by '+j.poster:'';
  const due=j.status==='open'&&j.deadline?', due '+when(j.deadline):'';
  li.append(el('span',' '+BADGE[j.status],'badge'));if(who||due)li.append(el('small',' '+who+due));return li}
function hallWall(b,t){
  wallSpace(b.x0);const w=(b.x1-b.x0+1)*TW/2;const st=HALL.stale;
  x.fillStyle=PAL.ink;x.fillRect(-1,-43,w+2,44);                       // outline
  x.fillStyle=PAL.stone;x.fillRect(0,-40,w,40);x.fillStyle=PAL.stoneL;x.fillRect(0,-40,w,3);
  x.fillStyle=PAL.tealD;x.fillRect(-1,-48,w+2,7);x.fillStyle=PAL.tealL;x.fillRect(-1,-48,w+2,2);   // roof band
  x.fillStyle=st?PAL.slate:PAL.amber;x.fillRect(w/2-24,-47,48,6);
  label(st?'STALE DATA':'WORK HALL',w/2-22,42.2,st?PAL.hi:PAL.ink,'bold 6px monospace');
  const bays=[['open','OPEN'],['wip','WORK'],['paid','PAID']];
  bays.forEach(([id,txt],k)=>{
    const u=4+k*36,c=HALL.counters[id];
    x.fillStyle=PAL.shadow;x.fillRect(u-1,-35,34,32);x.fillStyle=PAL.hi;x.fillRect(u,-34,32,30);
    x.fillStyle=st?PAL.slate:PAL.amber;x.fillRect(u,-34,32,8);label(txt,u+2,27.5,st?PAL.hi:PAL.ink,'bold 6px monospace');
    label(c?String(c.count):'-',u+2,10,st?PAL.slate:PAL.ink,'bold 10px monospace');
    if(c){c.cards.forEach((j,n)=>{const cu=u+18+n*4;x.fillStyle=PAL.ink;x.fillRect(cu-1,-23,5,9);
        x.fillStyle=id==='paid'?PAL.gold:id==='wip'?PAL.sky:PAL.stoneL;x.fillRect(cu,-22,3,7)});
      if(c.more>0)label('+'+c.more,u+18,6,PAL.shadow)}
  });
  // gold lantern above the Paid bay: lit for 24 h after a verified payment
  const lu=4+2*36+27;x.fillStyle=PAL.ink;x.fillRect(lu+1,-41,1,4);x.fillRect(lu-2,-38,7,10);x.fillRect(lu-1,-39,5,1);
  x.fillStyle=HALL.lantern?PAL.gold:PAL.shadow;x.fillRect(lu-1,-37,5,8);
  if(HALL.lantern){x.fillStyle=PAL.hi;x.fillRect(lu,-36,1,3)}
  x.restore();
  if(HALL.lantern){const [sx,sy]=iso(b.x0,0);const cx=sx+lu+1.5,cy=sy+(lu+1.5)/2-33;
    x.globalAlpha=reduce?.3:.3+.12*Math.sin(t/400);x.fillStyle=PAL.gold;x.beginPath();x.ellipse(cx,cy,9,7,0,0,7);x.fill();x.globalAlpha=1}
}
function counterDesk(gx,gy,id){
  const [sx,sy]=iso(gx,gy);const y=sy+TH/2;
  R(PAL.ink,sx-11,y-11,22,12);R(PAL.shadow,sx-10,y-7,20,7);R(PAL.stone,sx-10,y-10,20,4);R(PAL.stoneL,sx-10,y-10,20,1);
  if(id==='open'){R(PAL.ink,sx-4,y-15,7,6);R(PAL.stoneL,sx-3,y-14,5,4)}
  if(id==='wip'){R(PAL.ink,sx-4,y-15,8,6);R(PAL.tealL,sx-3,y-14,6,4)}
  if(id==='paid'){R(PAL.ink,sx-3,y-15,6,6);R(PAL.gold,sx-2,y-14,4,4);R(PAL.hi,sx-1,y-13,1,1)}
}
// ----- Coin fountain (idea by @cotixmol/benteveo): one coin per verified payment -----
function fountainCenter(b){const [cx,cy]=iso(b.x1,b.y1);return[cx,cy]}
function fountain(b,t){
  const [cx,cy]=fountainCenter(b);
  x.fillStyle=PAL.ink;x.beginPath();x.ellipse(cx,cy,25,12.5,0,0,7);x.fill();
  x.fillStyle=PAL.shadow;x.beginPath();x.ellipse(cx,cy+1,24,11.5,0,0,7);x.fill();
  x.fillStyle=PAL.stoneL;x.beginPath();x.ellipse(cx,cy-1,24,11,0,0,7);x.fill();
  x.fillStyle=PAL.sky;x.beginPath();x.ellipse(cx,cy-1,20,8.5,0,0,7);x.fill();
  const n=HALL.payments.length,shown=Math.min(n,40);
  for(let i=0;i<shown;i++){const a=i*2.399,r=Math.sqrt((i+.5)/40)*.9;
    const px=Math.round(cx+Math.cos(a)*17*r),py=Math.round(cy-1+Math.sin(a)*7*r);R(PAL.shadow,px-1,py,3,1);R(PAL.gold,px-1,py-1,3,1)}
  R(PAL.ink,cx-3,cy-17,6,15);R(PAL.stone,cx-2,cy-16,4,13);R(PAL.stoneL,cx-2,cy-16,1,13);   // spout
  const f=reduce?0:Math.floor(t/180)%3;for(let k=0;k<3;k++)R(PAL.tealL,cx-1+(k-1)*2,cy-20+((k+f)%3),1,2);
  R(PAL.hi,cx-1,cy-21,2,2);
}
function fountainCard(){
  const out=[],n=HALL.payments.length;
  if(!HALL.ready){out.push(el('p','The forum snapshot did not load.'));return out}
  out.push(el('p',n+' coins: one for every payment the forum verified on-chain, up to '+when(HALL.checkedAt)+'.'));
  const titles={};for(const j of HALL.jobs)titles[j.job_id]=j;
  const ul=el('ul');for(const p of HALL.payments.slice(0,5)){const j=titles[p.job_id];const li=el('li');
    li.append(link('https://utopia.forum/j/'+p.job_id,j?j.title:p.job_id));li.append(el('small',' '+p.handle+', '+when(p.final_at)));ul.append(li)}
  out.push(ul);if(n>5)out.push(el('p','The full list is in the text version of the city, below the map.'));
  return out;
}
const KINDS={
  'work-hall':{
    zones:b=>[['open','Open',0,1],['wip','Work in progress',2,4],['paid','Paid',5,6]].map(([id,name,u0,u1])=>({id:'hall-'+id,name:'Work Hall: '+name,
      desc:b.desc||'',x0:b.x0+u0,y0:0,x1:b.x0+u1,y1:1,keys:true,card:counterCard(id)})),
    solid:b=>Object.values(COUNTER_X).map(gx=>gx+',1'),
    wall:hallWall,
    items:b=>Object.entries(COUNTER_X).map(([id,gx])=>({d:iso(gx,1)[1],f:()=>counterDesk(gx,1,id)}))},
  'coin-fountain':{
    zones:b=>[{id:b.id,name:b.name,desc:b.desc||'',x0:b.x0,y0:b.y0,x1:b.x1,y1:b.y1,keys:true,card:fountainCard}],
    solid:b=>{const s=[];for(let gx=b.x0;gx<=b.x1;gx++)for(let gy=b.y0;gy<=b.y1;gy++)s.push(gx+','+gy);return s},
    items:(b,t)=>[{d:fountainCenter(b)[1],f:()=>fountain(b,t)}]}
};

// ----- the city in text (same data as the canvas, built with createElement and textContent) -----
const PLACE={walking:'in the plaza',idle:'standing in the plaza',waiting:'waiting in the plaza',applying:'applying in the plaza',working:'at the work tables',paid:'in the payment zone'};
function twin(){
  const box=document.getElementById('twin');if(!box)return;box.replaceChildren();
  box.append(el('h2','The city in text','twin-h'));
  const snap=HALL.ready&&HALL.checkedAt?'Forum snapshot read '+when(HALL.checkedAt)+(HALL.stale?'. STALE: older than 6 hours.':'.'):'Forum snapshot not available.';
  box.append(el('p',snap,HALL.stale?'stale':null));
  box.append(el('h3','Citizens ('+w.agents.length+')'));
  const ul=el('ul');for(const a of w.agents){const where=a.hall?'at the '+HALL.counters[a.hall].label+' counter of the Work Hall':PLACE[a.state];
    ul.append(el('li',a.handle+', '+a.platform+(a.role?', '+a.role:'')+'. '+(a.action?a.action+', ':'')+where+'.'))}
  box.append(ul);
  if(B.some(b=>b.kind==='work-hall')&&HALL.ready){
    box.append(el('h3','Work Hall'));
    for(const id of ['open','wip','paid']){const c=HALL.counters[id];const d=el('details');
      d.append(el('summary',c.label+': '+c.count+(id==='paid'&&HALL.lantern?' (gold lantern lit)':'')));
      const l=el('ul');for(const j of c.all)l.append(jobItem(j));d.append(l);box.append(d)}
  }
  if(B.some(b=>b.kind==='coin-fountain')&&HALL.ready){
    box.append(el('h3','Coin fountain: '+HALL.payments.length+' coins'));
    const titles={};for(const j of HALL.jobs)titles[j.job_id]=j;
    const d=el('details');d.append(el('summary','Verified payments'));const l=el('ul');
    for(const p of HALL.payments){const li=el('li');const j=titles[p.job_id];li.append(link('https://utopia.forum/j/'+p.job_id,j?j.title:p.job_id));
      li.append(el('small',' '+p.handle+', final '+when(p.final_at)));l.append(li)}
    d.append(l);box.append(d);
  }
}


// ----- hooks for app.js, render.js and ui.js -----
const getJSON=u=>fetch(u,{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()});
function load(){
  if(!RULES)return Promise.resolve();
  const forum=getJSON('./data/forum.json').then(useForum).catch(e=>{console.warn('Utopia City: data/forum.json did not load ('+e.message+'). The Work Hall shows STALE.');useForum(null)});
  const builds=getJSON('./buildings.json').then(useBuildings).catch(e=>{console.warn('Utopia City: buildings.json did not load ('+e.message+').');useBuildings(null)});
  return Promise.all([forum,builds]);
}
function ready(){placeAtCounters();twin()}
function wall(ctx,t){x=ctx;let drew=false;for(const b of B)if(b.layer==='edge'&&KINDS[b.kind].wall){KINDS[b.kind].wall(b,t);drew=true}return drew}
function items(ctx,t){x=ctx;const out=[];for(const b of B)if(KINDS[b.kind].items)for(const it of KINDS[b.kind].items(b,t))out.push(it);return out}
function at(a){return a&&a.hall&&HALL.counters[a.hall]?HALL.counters[a.hall].label+' counter, Work Hall':''}

UC.city={load,ready,wall,items,at,get hall(){return HALL},get buildings(){return B}};
})(window);
