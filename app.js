// Utopia City: bootstrap. Wires world, render and ui, and runs the animation loop.
// Script order in index.html: validate.js, world.js, render.js, ui.js, city.js, app.js.
(function(root){
'use strict';
const UC=root.UtopiaCity;
const cv=document.getElementById('c');
UC.render.attach(cv);
UC.ui.init(cv);

// dt = time since the last frame in 60 Hz frames (1 = 16.7 ms), so walking runs at the same speed on 60, 120 or 144 Hz screens.
// Capped at 6 frames (100 ms): after a hidden tab or a stall, citizens resume instead of jumping across the plaza.
let last=null;
function frame(t){
  const dt=last===null?1:Math.min(Math.max(t-last,0),100)/(1000/60);
  last=t;
  UC.render.draw(t,UC.ui.view(),dt);
  requestAnimationFrame(frame);
}
// Citizens, the forum snapshot and the buildings load in parallel. If the snapshot or the buildings fail,
// the plaza still loads; once all three are in, citizens with a public assignment walk to their counter.
const citizens=new Promise(done=>UC.world.load(()=>{UC.ui.ready();done()},msg=>{UC.ui.fail(msg);done()}));
const city=UC.city?UC.city.load():Promise.resolve();
Promise.all([citizens,city]).then(()=>{if(UC.city)UC.city.ready();UC.ui.count()}); // count() adds the snapshot to the line above the map
requestAnimationFrame(frame);
})(window);
