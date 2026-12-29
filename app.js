// Utopia City: bootstrap. Wires world, render and ui, and runs the animation loop.
// Script order in index.html: validate.js, world.js, render.js, ui.js, app.js.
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
UC.world.load(()=>UC.ui.ready(),msg=>UC.ui.fail(msg));
requestAnimationFrame(frame);
})(window);
