import assert from 'node:assert/strict';
import {depthPhase,depthSample} from '../../src/core/cloud-phase.js';
const offsets=[0,.5,.25,.75];
for(let i=0;i<256;i++){
  const v=depthSample(i)/255;
  assert.ok(v>=.265&&v<=.735);
  assert.equal(depthSample(i)+depthSample(255-i),255);
  if(i)assert.ok(depthSample(i)>=depthSample(i-1));
  for(let k=0;k<4;k++){
    const frame=depthPhase(k);
    const turn=(Math.imul(frame>>>2,2654435769)>>>8)/16777216;
    assert.ok(Math.abs((v+offsets[k]+turn)%1-v)<.0004);
    assert.equal(depthPhase(k+4*70000),frame);
  }
}
