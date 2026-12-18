import assert from 'node:assert/strict';
import test from 'node:test';
import { riftWidth, riftSegments, widths } from '../../src/game/rift-shape.js';
import { Powers, PORTAL_TALL, PORTAL_SINK } from '../../src/game/powers.js';
import { OVAL_SEG } from '../../src/gpu/wgsl/portal.js';
import { STREAK_SEG } from '../../src/gpu/wgsl/streaks.js';

test('The light strip and portal share one closed aperture',()=>{
  assert.equal(OVAL_SEG,riftSegments);
  assert.equal(STREAK_SEG,riftSegments);
  assert.equal(riftWidth(-1),0);
  assert.equal(riftWidth(1),0);
  assert.equal(riftWidth(0),1);
  for(let i=0;i<widths.length;i++){
    assert(Math.abs(riftWidth(i*4/riftSegments-1)-widths[i])<1e-6);
    if(i>0){
      const y=i-riftSegments/4;
      assert(widths[i-1]*y-widths[i]*(y-1)>0,'fold in the aperture fan');
    }
  }
});

test('The player can cross the opening but cannot walk through its tapered sides',()=>{
  const portals=new Float32Array([5,7,2,1,30,8,45,1,0,0,20,20]);
  const ctx={portals,portalOpen:()=>true};
  const cross=(x,h)=>Powers.prototype.portalCross.call(ctx,0,.2,-.2,5+x,20+2*PORTAL_TALL*(.5-PORTAL_SINK+.5*h),7);
  for(const h of [-.72,-.4,.17,.7,.91]){
    for(const side of [-1,1]){
      const edge=2*riftWidth(h);
      assert(cross(side*(edge-.01),h));
      assert(!cross(side*(edge+.01),h));
    }
  }
});
