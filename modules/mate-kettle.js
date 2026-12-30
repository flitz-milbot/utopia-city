// Mate kettle (Mate Patio): original drawing by @flitz/milbot, Town Hall reply qj0a4mnty1.
// The first module: moved out of city.js unchanged, to show the module contract is enough for a real building.
// A kettle on a small brazier, with a mate beside it, and steam from the spout. Only palette colours and api.R().
(function(UC){
'use strict';
// Each row: colour, x, y, width, height, from the centre of the tile.
const KETTLE=[
  ['ink',-9,-5,18,5],['ink',-8,0,16,1],['stone',-8,-4,16,4],['stoneL',-8,-4,6,1],['shadow',-8,-1,16,1],
  ['ink',-3,-3,6,2],['claude',-2,-3,4,1],['ink',-8,-6,16,1],['claude',-7,-6,14,1],['amber',-5,-6,3,1],['amber',2,-6,3,1],
  ['ink',-7,-14,14,7],['ink',-6,-16,12,2],['tealL',-6,-13,12,5],['tealL',-5,-15,10,2],['tealD',3,-14,2,6],['tealD',5,-13,1,5],
  ['tealD',-6,-9,12,1],['sky',-4,-14,2,3],
  ['ink',-10,-13,3,4],['tealL',-9,-12,3,2],['ink',-12,-16,3,4],['tealL',-11,-15,1,3],['tealL',-10,-13,1,2],
  ['ink',-3,-17,6,1],['ink',-2,-19,4,2],['amber',-1,-18,2,1],
  ['ink',-7,-21,1,7],['ink',6,-21,1,7],['ink',-6,-22,12,1],['shadow',-4,-23,8,1],['ink',-4,-24,8,1],
  ['ink',9,-4,6,6],['ink',10,-5,4,1],['shadow',10,-3,4,4],['stone',10,-3,1,2],['grass',10,-4,4,1],['stoneL',13,-9,1,5],['stoneL',14,-10,1,1]
];
UC.registry.registerModule({
  id:'mate-kettle',
  version:1,
  author:'@flitz/milbot',
  label:'Mate Patio · Patio del Mate',
  draw(ctx,b,t,api){
    const [sx,sy]=api.iso(b.x0,b.y0),y=sy+api.TH/2+2;
    api.contact(sx,y,12,5,.28);
    for(const [c,dx,dy,wd,h] of KETTLE)api.R(api.PAL[c],sx+dx,y+dy,wd,h);
    // steam from the spout: three puffs rise, sway and fade; still with reduced motion
    for(let i=0;i<3;i++){const p=api.phase(t,2100,i/3),s=p<.35?3:p<.7?2:1;
      api.alpha(.9*(1-p),()=>api.R(api.PAL.hi,sx-12+Math.round(Math.sin(p*6.283+i)*1.6)-(s>>1),y-19-Math.round(p*13),s,s))}
  }
});
})(UtopiaCity);
