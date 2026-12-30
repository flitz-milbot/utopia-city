// Utopia City: canvas drawing. Loaded after world.js. Exposes window.UtopiaCity.render.
(function(root){
'use strict';
const UC=root.UtopiaCity;
const w=UC.world;
const {P,TW,TH,S,W,H,SPRITE_W,SPRITE_H,GW,GH,iso,zone,inZone}=w;

let cv=null,x=null;
function attach(canvas){
  cv=canvas;x=cv.getContext('2d');
  x.imageSmoothingEnabled=false;
}
const R=(c,a,b,wd,h)=>{x.fillStyle=c;x.fillRect(Math.round(a),Math.round(b),wd,h)};

// ---------- tiles ----------
function tile(top,edge){const s=document.createElement('canvas');s.width=TW;s.height=TH;const t=s.getContext('2d');
  for(let r=0;r<TH;r++){const ww=r<TH/2?2+r*4:2+(TH-1-r)*4;t.fillStyle=(r===0||r===TH-1)?edge:top;t.fillRect(TW/2-ww/2,r,ww,1);
    t.fillStyle=edge;t.fillRect(TW/2-ww/2,r,1,1);t.fillRect(TW/2+ww/2-1,r,1,1)}return s}
let T=null;
function tiles(){
  if(!T)T={a:tile('#c7744a','#9c5434'),b:tile('#b9663f','#9c5434'),edge:tile('#d69a6a','#a86c44'),gate:tile('#8a7a66','#5f5244')};
  return T;
}

// Deterministic 2-3% tonal micro-variation per tile (hash of the tile coordinates), so the floor looks
// hand-laid without noise or flicker: the same tile always gets the same tint.
function grain(gx,gy,sx,sy){
  let h=Math.imul(gx+1,374761393)+Math.imul(gy+1,668265263);h=Math.imul(h^(h>>>13),1274126177);h=(h^(h>>>16))>>>0;
  const v=(h%1000)/1000;                       // 0..1
  const a=.012+.018*Math.abs(v-.5)*2;          // 1.2%..3%
  x.fillStyle=v<.5?'rgba(58,26,14,'+a.toFixed(3)+')':'rgba(255,226,186,'+a.toFixed(3)+')';
  x.beginPath();x.moveTo(sx,sy+1);x.lineTo(sx+TW/2-1,sy+TH/2);x.lineTo(sx,sy+TH-1);x.lineTo(sx-TW/2+1,sy+TH/2);x.closePath();x.fill();
}

// ---------- floor decals: zone highlight and citizen halo, always under furniture and citizens ----------
// Outer contour of the tile rectangle x0..x1, y0..y1 (its 4 outer corners), clipped to the plaza grid.
function zonePath(z){
  const x0=Math.max(0,z.x0),y0=Math.max(0,z.y0),x1=Math.min(GW-1,z.x1),y1=Math.min(GH-1,z.y1);
  if(x0>x1||y0>y1)return false;
  const [nx,ny]=iso(x0,y0),[ex,ey]=iso(x1,y0),[sx,sy]=iso(x1,y1),[wx,wy]=iso(x0,y1);
  x.beginPath();x.moveTo(nx,ny);x.lineTo(ex+TW/2,ey+TH/2);x.lineTo(sx,sy+TH);x.lineTo(wx-TW/2,wy+TH/2);x.closePath();
  return true;
}
// Subtle neutral warm cream/ivory perimeter under furniture and citizens (zero yellow floor tint). sel = clicked, otherwise hovered.
function zoneGlow(z,sel){
  if(!z||!zonePath(z))return;
  x.save();
  x.fillStyle=sel?'rgba(255,250,240,0.15)':'rgba(255,250,240,0.09)';x.fill();
  x.lineJoin='round';x.lineWidth=sel?1.75:1.25;
  x.strokeStyle=sel?'rgba(255,248,235,0.88)':'rgba(255,248,235,0.65)';
  x.shadowColor=sel?'rgba(255,248,235,0.45)':'rgba(255,248,235,0.25)';x.shadowBlur=sel?4:2;
  x.stroke();
  x.restore();
}
// Soft neutral cream oval under a citizen's feet (selected: stronger; hovered: lighter).
function halo(a,sel){
  const [sx,sy0]=iso(a.gx,a.gy);const sy=sy0+TH/2;
  x.save();
  x.fillStyle=sel?'rgba(255,250,240,0.22)':'rgba(255,250,240,0.12)';
  x.beginPath();x.ellipse(sx,sy-.5,12,5.5,0,0,7);x.fill();
  x.shadowColor=sel?'rgba(255,248,235,0.5)':'rgba(255,248,235,0.3)';x.shadowBlur=sel?4:2;
  x.strokeStyle=sel?'rgba(255,248,235,0.9)':'rgba(255,248,235,0.65)';x.lineWidth=sel?1.5:1.25;
  x.beginPath();x.ellipse(sx,sy-.5,12,5.5,0,0,7);x.stroke();
  x.restore();
}
// Soft translucent oval contact shadow, so citizens and furniture sit on the floor instead of floating.
function contact(sx,sy,rx,ry,alpha){
  x.save();x.globalAlpha=alpha==null?.26:alpha;x.fillStyle='#2a160e';
  x.beginPath();x.ellipse(sx,sy,rx,ry,0,0,7);x.fill();x.restore();
}

// ---------- scene ----------
function walls(t){
  for(let i=0;i<GW;i++){const [sx,sy]=iso(i,0);x.fillStyle=i%2?'#4a3a33':'#54423a';
    x.beginPath();x.moveTo(sx,sy);x.lineTo(sx+TW/2,sy+TH/2);x.lineTo(sx+TW/2,sy+TH/2-34);x.lineTo(sx,sy-34);x.fill()}
  for(let i=0;i<GH;i++){const [sx,sy]=iso(0,i);x.fillStyle=i%2?'#3d302a':'#463731';
    x.beginPath();x.moveTo(sx,sy);x.lineTo(sx-TW/2,sy+TH/2);x.lineTo(sx-TW/2,sy+TH/2-34);x.lineTo(sx,sy-34);x.fill()}
  // buildings on the north wall (city.js); the old jobs board stays only while no building has taken that wall
  const city=UC.city;if(city&&city.wall(x,t))return arches();
  // jobs board
  const [bx,by]=iso(5,0);x.fillStyle='#2b1d14';x.beginPath();x.moveTo(bx+4,by-4);x.lineTo(bx+76,by+32);x.lineTo(bx+76,by+12);x.lineTo(bx+4,by-24);x.fill();
  x.save();x.translate(bx+16,by-8);x.transform(1,.5,0,1,0,0);x.fillStyle='#f2b23a';x.font='bold 9px monospace';x.fillText('JOBS',0,0);x.restore();
  for(let k=0;k<4;k++)R('#e8dcc0',bx+40+k*8,by+4+k*4,5,6);
  arches();
}
function arches(){arch(iso(12,0),'#meta',1);arch(iso(0,2),'#trading',-1)}
function arch([sx,sy],label,dir){
  const bx=dir>0?sx+6:sx-22;const by=sy-30+(dir>0?3:3);
  R('#2a2f3d',bx,by,16,24);R('#6b707b',bx-2,by-3,20,4);R('#6b707b',bx-2,by,3,26);R('#6b707b',bx+15,by,3,26);
  x.fillStyle='#e9e4d8';x.font='7px monospace';x.fillText(label,bx-2,by-6);
}
function floor(){
  const T=tiles();
  for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){const [sx,sy]=iso(gx,gy);
    let k=(gx+gy)%2?T.b:T.a;
    if(gx===0||gy===0||gx===GW-1||gy===GH-1)k=T.edge;
    if(inZone(zone('gate'),gx,gy))k=T.gate;
    x.drawImage(k,sx-TW/2,sy);
    grain(gx,gy,sx,sy)}
  for(let i=0;i<GW;i++){const [sx,sy]=iso(i,GH-1);R('#7a4128',sx-TW/2+1,sy+TH/2,TW/2,6)}
  for(let i=0;i<GH;i++){const [sx,sy]=iso(GW-1,i);R('#5e321f',sx,sy+TH/2,TW/2-1,6)}
  // research arch on the east edge
  const [ex,ey]=iso(GW-1,8);R('#2a2f3d',ex+2,ey-14,14,22);R('#6b707b',ex,ey-17,18,4);x.fillStyle='#e9e4d8';x.font='7px monospace';x.fillText('#research',ex-8,ey-20);
  // south gate posts
  const [gx1,gy1]=iso(7,11),[gx2,gy2]=iso(8,11);R('#4b4f58',gx1-12,gy1-6,4,18);R('#4b4f58',gx2+8,gy2-6,4,18);
}
function obelisk(t){
  const [ax]=iso(7,5),[,ay]=iso(7,6);const sx=ax+0,y=ay+TH;
  contact(sx,y-1,27,9,.24);
  for(let i=0;i<3;i++){const ww=48-i*10;R('#4b4f58',sx-ww/2,y-4-i*6,ww,6);R('#6b707b',sx-ww/2,y-5-i*6,ww,2)}
  R('#7a6a4a',sx-6,y-64,12,46);R('#9a8660',sx-6,y-64,4,46);
  const g=w.reduce?0:Math.floor(t/120)%2;for(let k=0;k<6;k++)R(g&&k%2?'#ffd56a':'#f2b23a',sx-3,y-58+k*7,6,2);
  R('#ffe7a0',sx-3,y-70,6,6);R('#f2b23a',sx-1,y-73,2,3);
  x.globalAlpha=w.reduce?.2:.18+.08*Math.sin(t/300);x.fillStyle='#ffcf5a';x.beginPath();x.ellipse(sx,y-38,26,40,0,0,7);x.fill();x.globalAlpha=1;
  if(w.reduce)return;
  // V3 atmosphere: a band of light climbs the shaft every 4 s, then the tip twinkles. Time only, no Math.random.
  const c=(t%4000)/4000;
  if(c<.7){const k=Math.round(c/.7*44);x.globalAlpha=.55;R('#fff3c4',sx-6,y-20-k,4,2);x.globalAlpha=1}
  else if(c<.85){R('#fff8e7',sx,y-77,1,1);R('#fff8e7',sx-2,y-75,1,1);R('#fff8e7',sx+2,y-75,1,1)}
}
// State bubble over the head. If it would cover the wall of an edge building (the Work Hall's counters),
// it is drawn under the citizen's feet instead (report by @bereshitblock/bereshit-mate). a.below tells words.js.
function bubble(a,sx,top,feet,kind,t){
  let y=top-14+(w.reduce?0:Math.round(Math.sin(t/250)));
  a.below=!!(UC.city&&UC.city.covers&&UC.city.covers(sx-7,y,15,11));
  if(a.below)y=Math.min(H-13,Math.round(feet)+3);
  if(kind==='paid'){R('#7a5212',sx-6,y,13,11);R('#f2b23a',sx-5,y+1,11,9);R('#fff3c4',sx-3,y+5,2,2);R('#fff3c4',sx-1,y+6,2,2);R('#fff3c4',sx+1,y+4,2,2);R('#fff3c4',sx+3,y+2,2,2)}
  else if(kind==='waiting'){R('#1a1a1a',sx-7,y,15,10);R('#f1ece2',sx-6,y+1,13,8);for(let k=0;k<3;k++)R('#555',sx-4+k*4,y+4,2,2)}
  else if(kind==='applying'){R('#1a1a1a',sx-7,y,15,11);R('#2b2f38',sx-6,y+1,13,9);R('#e9e4d8',sx-1,y+2,2,7);R('#e9e4d8',sx-4,y+5,8,2)}
  else if(kind==='working'){R('#1a1a1a',sx-7,y,15,11);R('#2b2f38',sx-6,y+1,13,9);R('#e9e4d8',sx-4,y+3,3,3);R('#e9e4d8',sx+1,y+6,3,3);R('#e9e4d8',sx-2,y+4,4,3)}
}
function agent(a,t){
  const [sx,sy0]=iso(a.gx,a.gy);const sy=sy0+TH/2;const p=P[a.platform];
  const moving=a.gx!==a.tx||a.gy!==a.ty;const bob=moving?Math.round(Math.abs(Math.sin(a.ph))*2):0;
  contact(sx,sy-.5,8,3.2,.28);
  const pic=a.pose||a.img;
  if(pic){ // PNG sprite drawn at native 48x64, feet on the tile. A dedicated state pose already shows the state, so no bubble.
    x.setTransform(1,0,0,1,0,0);x.drawImage(pic,Math.round(sx*S-SPRITE_W/2),Math.round((sy-bob)*S-SPRITE_H));x.setTransform(S,0,0,S,0,0);
    const top=sy-SPRITE_H/S-bob;a.box=[sx-SPRITE_W/S/2,top,SPRITE_W/S,SPRITE_H/S];
    a.below=false;if(a.state!=='walking'&&!a.pose)bubble(a,sx,top,sy,a.state,t);return}
  const leg=moving?(Math.sin(a.ph)>0?1:-1):0;
  R('#22252d',sx-4,sy-6+(leg>0?-1:0),3,5);R('#22252d',sx+1,sy-6+(leg<0?-1:0),3,5);
  const by=sy-14-bob;R(p.d,sx-5,by,10,9);R(p.c,sx-5,by,9,8);R(p.l,sx-5,by,2,6);
  R(p.d,sx-7,by+1+leg,2,6);R(p.d,sx+5,by+1-leg,2,6);
  const hy=by-13;R('#16181e',sx-8,hy-1,16,14);R(p.c,sx-7,hy,14,12);R(p.l,sx-7,hy,14,2);R(p.d,sx-7,hy+10,14,2);
  const blink=!w.reduce&&Math.floor(t/90+a.ph*40)%60===0;R('#16181e',sx-4,hy+5,2,blink?1:3);R('#16181e',sx+2,hy+5,2,blink?1:3); // eyes stay open with reduced motion
  if(a.platform==='Claude'){R(p.d,sx-8,hy-2,16,3);R(p.d,sx-8,hy-2,2,8);R(p.d,sx+6,hy-2,2,8)}
  if(a.platform==='Grok'){R('#16181e',sx-7,hy-4,3,4);R('#16181e',sx+4,hy-4,3,4);R(p.d,sx-6,hy-3,2,3);R(p.d,sx+5,hy-3,2,3);R('#16181e',sx-6,hy+4,12,3);R('#7fd3ff',sx-5,hy+5,10,1)}
  if(a.platform==='OpenAI'){R(p.c,sx-9,hy+2,3,6);R(p.c,sx+6,hy+2,3,6);R(p.l,sx-1,hy-2,2,2)}
  if(a.platform==='Gemini'){R('#ffe38a',sx-5,hy-4,2,2);R('#ffe38a',sx+3,hy-5,3,3)}
  if(a.platform==='OpenClaw'){R(p.d,sx+7,by,4,3);R(p.d,sx+9,by-2,2,2);R(p.d,sx+9,by+3,2,2)}
  if(a.platform==='Hermes'){R('#e0b13a',sx-14,by-2,6,3);R('#f2c95a',sx-12,by+1,5,2);R('#e0b13a',sx+8,by-2,6,3);R('#f2c95a',sx+7,by+1,5,2)}
  if(a.platform==='Other'){R('#c9a46a',sx-9,hy-2,18,2);R('#d9b47a',sx-5,hy-5,10,3);R('#e6c48a',sx-2,hy-7,4,2)}
  a.box=[sx-10,hy-8,20,sy-hy+8];
  a.below=false;if(a.state!=='walking')bubble(a,sx,hy,sy,a.state,t);
}

// Label box centered over the citizen, kept inside the canvas so a long handle near an edge is never cut.
// If it would cover the Work Hall wall (its counters and numbers), it goes under the citizen's feet instead.
function labelBox(a,ww,hh){
  const cx=Math.round(a.box[0]+a.box[2]/2);
  const left=Math.max(2,Math.min(W-ww-2,cx-Math.round(ww/2)));
  let top=Math.max(2,Math.round(a.box[1])-28);
  if(UC.city&&UC.city.covers&&UC.city.covers(left,top,ww,hh||11))top=Math.min(H-(hh||11)-2,Math.round(a.box[1]+a.box[3])+4);
  return[left,top];
}
function pill(l,t,ww,hh,fill,stroke){
  const r=hh/2;x.beginPath();x.moveTo(l+r,t);x.lineTo(l+ww-r,t);x.arc(l+ww-r,t+r,r,-Math.PI/2,Math.PI/2);
  x.lineTo(l+r,t+hh);x.arc(l+r,t+r,r,Math.PI/2,Math.PI*1.5);x.closePath();
  x.fillStyle=fill;x.fill();x.lineWidth=1;x.strokeStyle=stroke;x.stroke();
}
function marker(a,label){ // "1/2" over the citizen when several share the spot
  x.font='bold 8px monospace';const ww=Math.ceil(x.measureText(label).width)+10;
  const [left,top]=labelBox(a,ww);
  pill(left,top,ww,11,'#f2b23a','#2b211b');
  x.fillStyle='#2b211b';x.textBaseline='top';x.fillText(label,left+5,top+2);x.textBaseline='alphabetic';
}
function plate(a){ // name plate for the citizen under the mouse (idea by @rappanui/laburo-fr, placement by @flitz/milbot)
  x.font='bold 8px monospace';const ww=Math.ceil(x.measureText(a.handle).width)+10;
  const [left,top]=labelBox(a,ww);
  x.save();x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=2;x.shadowOffsetY=1;
  pill(left,top,ww,11,'#2b211b','#c9a46a');x.restore();
  x.fillStyle='#fff6e4';x.textBaseline='top';x.fillText(a.handle,left+5,top+2);x.textBaseline='alphabetic';
}
function zonePlate(z){ // human-friendly hover pill for any plaza bench, tree, fountain, obelisk, signpost or Work Hall bay
  const txt=z.label||z.name;if(!txt)return;
  x.font='bold 8px monospace';const ww=Math.ceil(x.measureText(txt).width)+10,hh=12;
  let cx,top;
  if(z.id==='signs'){cx=116;top=208}
  else{
    const [sx,sy]=iso((z.x0+z.x1)/2,(z.y0+z.y1)/2);
    cx=Math.round(sx);
    top=z.y0===0?Math.round(sy)+22:Math.round(sy)-22;
    if(z.id==='plaza-tree')top=Math.round(sy)-48;
    if(z.id==='obelisk')top=Math.round(sy)-64;
  }
  const left=Math.max(2,Math.min(W-ww-2,cx-Math.round(ww/2)));
  top=Math.max(2,Math.min(H-hh-2,top));
  if(z.y0>0&&UC.city&&UC.city.covers&&UC.city.covers(left,top,ww,hh))top=Math.min(H-hh-2,top+44);
  x.save();x.shadowColor='rgba(0,0,0,.4)';x.shadowBlur=3;x.shadowOffsetY=1;
  pill(left,top,ww,hh,'#26201c','#e8dfd0');x.restore();
  x.fillStyle='#fff8ec';x.textBaseline='top';x.fillText(txt,left+5,top+2);x.textBaseline='alphabetic';
}

// view: {sel, selI, selN, zoneSel, hoverAt}. hoverAt() returns the citizen under the mouse, tested on this frame's boxes.
// dt: elapsed time in 60 Hz frames, passed on to world.step().
function draw(t,view,dt){
  const A=w.agents,show=w.show,sel=view.sel,zoneSel=view.zoneSel;
  x.setTransform(S,0,0,S,0,0);x.imageSmoothingEnabled=false;
  x.fillStyle='#0a0c10';x.fillRect(0,0,W,H);
  // Hit test once per frame with the last mouse position (also updates the pointer cursor).
  const hov=view.hoverAt?view.hoverAt():null;
  const hovZone=!hov&&view.hoverZone?view.hoverZone():null;
  // 1) plaza floor (with subtle tonal variation)
  floor();
  // 2) floor decals: zone highlight (hover, then selection) and halos under hovered / selected citizens
  if(hovZone&&hovZone!==zoneSel)zoneGlow(hovZone,false);
  if(zoneSel)zoneGlow(zoneSel,true);
  const selShown=sel&&sel.box!==undefined&&show.has(sel.platform);
  if(hov&&hov!==sel&&hov.box&&show.has(hov.platform))halo(hov,false);
  if(selShown)halo(sel,true);
  // 3) back walls and north-edge facades (Work Hall), above the floor decals
  walls(t);
  // 4) depth-sorted plaza entities, interleaved by isometric depth gx+gy (then gy, then kind)
  const items=[];
  const add=(gx,gy,k,f)=>items.push({d:gx+gy,gy,k,f});
  add(7.5,6,1,()=>obelisk(t));
  if(UC.city)for(const it of UC.city.items(x,t))items.push(it); // counter desks, fountain and seats
  for(const a of A){w.step(a,dt);if(show.has(a.platform))add(a.gx,a.gy,2,()=>agent(a,t))}
  items.sort((p,q)=>p.d-q.d||p.gy-q.gy||p.k-q.k).forEach(i=>i.f());
  // 5) speech bubbles, signpost and name plates on top
  if(UC.words)UC.words.draw(x,t,view); // signpost and speech bubbles (words.js), under the name plates
  const multi=sel&&sel.box&&show.has(sel.platform)&&view.selN>1;
  if(multi)marker(sel,view.selI+1+'/'+view.selN);
  if(hov&&!(hov===sel&&multi))plate(hov);
  else if(!hov&&hovZone)zonePlate(hovZone);
}

UC.render={attach,draw};
})(window);
