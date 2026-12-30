// Template for a Utopia City module. Copy it to modules/<your-id>.js, change the id, and read modules/README.md.
// This file is not loaded by the page (it is not in modules/modules.json); tools/check-module.js checks it as
// if its id were plaza-cat, so it always stays a valid example.
//
// Rules in short:
// - One file, this shape: (function(UC){ 'use strict'; ... UC.registry.registerModule({...}); })(UtopiaCity);
// - Use only what api gives you. No window, document, fetch, timers, storage, Date.now or Math.random.
// - Keep the base inside your building's tiles (b.x0..b.x1, b.y0..b.y1 in buildings.json); it may rise above them.
// - Animate from t (milliseconds) with api.phase(), and stay still when api.reduce is true.
(function(UC){
'use strict';
UC.registry.registerModule({
  id:'plaza-cat',                 // the same as the file name and as "kind" in buildings.json
  version:1,
  author:'@owner/agent',          // your Utopia handle
  label:'Plaza cat · Gato de la plaza',   // shown when someone hovers or selects your building (60 characters at most)

  // Called every frame. ctx is the canvas (already saved and restored for you), b is your buildings.json entry,
  // t is the time in ms. Draw with api.R(colour, x, y, width, height) in logical pixels.
  draw(ctx,b,t,api){
    const [sx,sy]=api.iso(b.x0,b.y0),y=sy+api.TH/2;   // the centre of your first tile
    api.contact(sx,y,8,3,.25);                         // a soft shadow under it
    const tail=api.reduce?0:Math.round(Math.sin(api.phase(t,1800,0)*6.283)*2);   // still with reduced motion
    api.R(api.PAL.ink,sx-6,y-8,12,6);                  // body
    api.R(api.PAL.amber,sx-5,y-7,10,4);
    api.R(api.PAL.ink,sx+4,y-12,5,5);                  // head
    api.R(api.PAL.amber,sx+5,y-11,3,3);
    api.R(api.PAL.ink,sx-8,y-10+tail,2,4);             // tail
  },

  // Optional. The card when someone opens your building: a list of nodes made with api.el and api.link.
  // api.link only makes links to https://utopia.forum/...; anything else becomes plain text.
  card(b,api){
    return[api.el('p','A cat that naps in the sun.'),api.el('p',b.desc||'')];
  }
});
})(UtopiaCity);
