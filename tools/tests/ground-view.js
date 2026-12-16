// Check the actual phone link, then leave the close-up with normal input.
g.pause(true);
const {camera:c,engine:e,touch:t,gpu}=g;
const want=new URLSearchParams(location.search).get('relief')!=='0';
if(!!e.aaa.micro!==want)throw Error('unexpected relief mode');
if(Math.abs(c.altitude-.0254)>.00001)throw Error('not a close-up');
await h.show(2);
await window.__shot('lens');
console.log('row macro',e.aaa.groundPack,c.near,c.altitude,c.y);
t.lookDX=4;
await h.show(2);
if(c.near!==.25||c.altitude<.29)throw Error('lens did not reset');
await window.__shot('out');
console.log('row normal',c.near,c.altitude,c.y);
return {errors:gpu.errors};
