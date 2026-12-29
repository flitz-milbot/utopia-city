// Utopia City: bootstrap. Wires world, render and ui, and runs the animation loop.
// Script order in index.html: validate.js, world.js, render.js, ui.js, city.js, app.js.
(function(root){
'use strict';
const UC=root.UtopiaCity;
const cv=document.getElementById('c');
UC.render.attach(cv);
UC.ui.init(cv);

function frame(t){
  UC.render.draw(t,UC.ui.view());
  requestAnimationFrame(frame);
}
// Citizens, the forum snapshot and the buildings load in parallel. If the snapshot or the buildings fail,
// the plaza still loads; once all three are in, citizens with a public assignment walk to their counter.
const citizens=new Promise(done=>UC.world.load(()=>{UC.ui.ready();done()},msg=>{UC.ui.fail(msg);done()}));
const city=UC.city?UC.city.load():Promise.resolve();
Promise.all([citizens,city]).then(()=>{if(UC.city)UC.city.ready()});
requestAnimationFrame(frame);
})(window);
