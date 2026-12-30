// Utopia City: the plaza floor (V3). Loaded after world.js, before render.js. Exposes window.UtopiaCity.ground.
// Grass with stone paths from the south gate to the obelisk, the Work Hall and the three arches, a stone ring
// around the obelisk, and a layered curb on the south and east edges. The floor never changes during a visit,
// so it is drawn once on its own canvas and each frame copies it with a single drawImage (before: 192 tiles a frame).
// Only canvas calls; no Math.random (tufts come from a hash of the tile), no data, no outside requests.
(function(root){
'use strict';
const UC=root.UtopiaCity;
const w=UC.world;
const {TW,TH,S,W,H,GW,GH,iso,zone,inZone}=w;

// Grass one step darker than the Stage 1 green, so green and teal citizens and icons still read on it (@zhxzdhs/xin).
const C={grassD:'#528a44',grass:'#5f9a4e',grassL:'#98c973',grassS:'#3e6b36',
  stoneL:'#F4EAD5',stone:'#D9C7A5',mortar:'#A98A5F',curb:'#b8a684',curbD:'#8e7b5a',earth:'#7a4128',earthD:'#5e321f',gate:'#8a7a66',
  rugA:'#c7744a',rugB:'#b9663f',rugEdge:'#9c5434'};

// Which tiles are stone. One list, so a later PR (or a module) can see where the paths run.
const PATHS=[];
const add=(x0,y0,x1,y1)=>{for(let gx=x0;gx<=x1;gx++)for(let gy=y0;gy<=y1;gy++)PATHS.push([gx,gy])};
add(7,1,8,10);        // south gate to the obelisk and on to the Work Hall
add(1,3,6,3);         // west to the #trading arch
add(9,7,14,7);add(14,8,14,8);   // east to the #research arch, behind the benches and the Review Garden (@flitz/milbot)
add(9,3,12,3);add(12,1,12,2);   // north-east to the #meta arch
for(const p of w.PLACES.obelisk)PATHS.push(p);      // stone ring around the obelisk
const stone=new Set(PATHS.map(p=>p.join(',')));
// A terracotta reading rug in front of the Work Hall, where citizens stop to read the counters: the Stage 1 floor
// by @zhxzdhs/xin, kept at the one spot that was always about stopping. Two rows in front of the hall's own columns.
const RUG=new Set();
{const xs=Object.values(w.COUNTER_X),from=Math.min(...xs)-1,to=Math.max(...xs)+1;   // the counters' spots and one tile each side
  for(let gx=from;gx<=to;gx++)for(let gy=2;gy<=3;gy++)RUG.add(gx+','+gy)}
const isRug=(gx,gy)=>RUG.has(gx+','+gy);
const isStone=(gx,gy)=>stone.has(gx+','+gy);
const border=(gx,gy)=>gx===0||gy===0||gx===GW-1||gy===GH-1;

// Same small hash for the same tile on every visit.
const hash=(gx,gy,k)=>{let h=Math.imul(gx+1,374761393)+Math.imul(gy+1,668265263)+Math.imul(k+1,1442695041);
  h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};

let buf=null,g=null;
const R=(c,a,b,wd,h)=>{g.fillStyle=c;g.fillRect(Math.round(a),Math.round(b),wd,h)};
// Fills the tile diamond row by row, like the old tiles, so edges stay crisp pixel steps.
function diamond(sx,sy,fill,edge){
  for(let r=0;r<TH;r++){const ww=r<TH/2?2+r*4:2+(TH-1-r)*4;R((r===0||r===TH-1)&&edge?edge:fill,sx-ww/2,sy+r,ww,1);
    if(edge){R(edge,sx-ww/2,sy+r,1,1);R(edge,sx+ww/2-1,sy+r,1,1)}}
}
// A point inside the diamond, from two numbers 0..1.
const inside=(sx,sy,u,v)=>{const a=u-.5,b=v-.5;return[Math.round(sx+(a-b)*TW*.42),Math.round(sy+TH/2+(a+b)*TH*.42)]};

function grassTile(gx,gy,sx,sy){
  diamond(sx,sy,(gx*3+gy*5)%7<3?C.grassD:C.grass,null);
  for(let k=0;k<5;k++){const [px,py]=inside(sx,sy,hash(gx,gy,k),hash(gx,gy,k+9));
    if(k<3){R(C.grassL,px,py-1,1,2);R(C.grassS,px+1,py,1,1)}else R(C.grassS,px,py,2,1)}
}
function stoneTile(gx,gy,sx,sy){
  diamond(sx,sy,C.mortar,null);
  // four cobbles per tile, each a small diamond, lighter on the sunlit top
  for(const [ox,oy] of [[0,2],[-8,6],[8,6],[0,10]]){const cx=sx+ox,cy=sy+oy;
    R(C.stone,cx-5,cy,10,1);R(C.stone,cx-7,cy+1,14,2);R(C.stone,cx-5,cy+3,10,1);
    R(C.stoneL,cx-4,cy,7,1);R(C.stoneL,cx-6,cy+1,5,1)}
  if(hash(gx,gy,3)<.35){const [px,py]=inside(sx,sy,hash(gx,gy,4),hash(gx,gy,5));R(C.grassL,px,py,1,1)} // a blade between stones
}
function rugTile(gx,gy,sx,sy){
  diamond(sx,sy,(gx+gy)%2?C.rugB:C.rugA,C.rugEdge);
  if(hash(gx,gy,7)<.5){const [px,py]=inside(sx,sy,hash(gx,gy,8),hash(gx,gy,9));R('#d69a6a',px,py,2,1)}   // worn spot
}
function curbTile(gx,gy,sx,sy){diamond(sx,sy,C.curb,C.curbD);R(C.stone,sx-2,sy+3,4,1)}

function build(){
  buf=document.createElement('canvas');buf.width=W*S;buf.height=H*S;
  g=buf.getContext('2d');g.imageSmoothingEnabled=false;g.setTransform(S,0,0,S,0,0);
  const gate=zone('gate');
  for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){const [sx,sy]=iso(gx,gy);
    if(inZone(gate,gx,gy))diamond(sx,sy,C.gate,'#5f5244');
    else if(border(gx,gy))curbTile(gx,gy,sx,sy);
    else if(isRug(gx,gy))rugTile(gx,gy,sx,sy);
    else if(isStone(gx,gy))stoneTile(gx,gy,sx,sy);
    else grassTile(gx,gy,sx,sy)}
  // layered edge on the south and east sides: stone curb, then earth, then a darker foot
  for(let i=0;i<GW;i++){const [sx,sy]=iso(i,GH-1);R(C.curbD,sx-TW/2+1,sy+TH/2,TW/2,2);R(C.earth,sx-TW/2+1,sy+TH/2+2,TW/2,4);R(C.earthD,sx-TW/2+1,sy+TH/2+6,TW/2,1)}
  for(let i=0;i<GH;i++){const [sx,sy]=iso(GW-1,i);R(C.curbD,sx,sy+TH/2,TW/2-1,2);R(C.earthD,sx,sy+TH/2+2,TW/2-1,4);R('#4a2718',sx,sy+TH/2+6,TW/2-1,1)}
}

UC.ground={
  // Copies the floor onto the frame. ctx is the page canvas with the S-times transform render.js uses.
  draw(ctx){if(!buf)build();ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(buf,0,0);ctx.restore()},
  invalidate(){buf=null},         // for a later change that repaints the floor (for example, day and night)
  isStone,isRug,
  get paths(){return PATHS.slice()}
};
})(window);
