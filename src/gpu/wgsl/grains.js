import {surge,localForces} from '../../core/mobile.js';

// Decorrelate latitude from spin and radial ordering. Integer hash is
// shared by the physical sphere and the shaded normals on its surface.
export const latitude=/* wgsl */`
fn grainLatitude(seed:f32)->f32 {
  var n=u32(seed*1048576.);
  n=(n^(n>>16u))*0x7feb352du;
  n=(n^(n>>15u))*0x846ca68bu;
  return f32(n>>8u)*(2./16777216.)-1.;
}
`;

// Surface exchange happens in the existing sand and snow stage. Depth is
// metres in the bed, millimetres in transit. Only transfer what's left
// after wind, runoff, steps and ordinary lift have taken their shares.
export const pickup = /* wgsl */`
  if (gc.x>0.0 && bare>0.0 && g0>=0.0) {
    let exposed=max(vec2f(sand,snow),vec2f(0.0));
    let free=vec2f(openSand*dry,bare*step(v0.z,0.02));
    let room=max(vec2f(0.0),vec2f(${surge?'2.70':'0.27'},0.57)-air.xy*.001);
    let taken=min(exposed*.24,room*min(1.0,2.7*gc.x))*free;
    sand-=taken.x;
    snow-=taken.y;
    air+=vec4f(taken*1000.0,0.0,0.0);
  }
  ${surge?`// Only a player's Whirl gets the stronger pickup. The same
  // mass leaves the bed and enters the air, including at a moving lip.
  // Protect crusts, wet sand, ice, snow and planted ground.
  if(sand>0. && openSand>0. && (U.whirls[0].w>0. || U.whirls[3].w>0.)
     ${localForces?'&& !outsidePower(cellPos(p),U.reach[1])':''}){
    let w0=U.whirls[0]; let w3=U.whirls[3];
    let d0=distance(cellPos(p),w0.xy)/max(.5,w0.z);
    let d3=distance(cellPos(p),w3.xy)/max(.5,w3.z);
    let lift=max((1.-smoothstep(.55,1.,d0))*w0.w,(1.-smoothstep(.55,1.,d3))*w3.w);
    let free=dry*(1.-.85*smoothstep(.15,.6,s0.z));
    let jet=smoothstep(4.,26.,lift);
    let supply=max(0.,min(sand*.24,2.7-air.x*.001));
    let take=min(supply,jet*(.009*es+dt*.24*free));
    sand-=take;
    air.x+=1000.*take;
    loft=max(loft,min(14.,lift*.18)*step(.00001,take));
  }`:''}
`;

// Natural snow lives at most nine seconds and sand less. The excess is
// time left in ballistic flight after release. A sandy shell in the grip
// is tagged 11 for one outward impulse. Each point keeps a spherical coordinate
// through the throw. The horizontal rotation is integrated by orbitDelta.
export const gatherShape = /* wgsl */`
    if (solid && mPower>0.0) {
      let compact=select(.36,.99,flake);
      let power=smoothstep(.0,.53,mPower);
      let radius=clamp(b.p.z*.215,.8,7.5)*(.44+.56*power);
      let latitude=grainLatitude(own);
      let distanceRatio=.14+.86*sqrt(u1);
      let radius3=radius*distanceRatio;
      let goal=radius3*sqrt(max(0.,1.-latitude*latitude));
      let lock=1.-smoothstep(.23,.50,d/max(.5,b.p.z));
      let fit=lock*smoothstep(0.,16.,b.d.z)*power;
      // Reference the aim, so points on opposite sides of a slope still
      // agree on the same centre. Do not aim below the current ground.
      let above=clamp(b.e.z-ground,-.65*radius,2.*radius);
      let lift=max(.22,above+1.70*radius+.6+latitude*radius3);
      grain=vec3f(lift,fit,compact);
      shell.z=mix(shell.z,goal,fit);
      shell.w=max(shell.w,fit);
    }
`;
export const bindGrain = /* wgsl */`
  if (grain.y>.0 && shell.w>=grip && shell.w>0.) {
    let r=max(length(shell.xy),.01);
    let dir=shell.xy/r;
    let cohesive=grain.z;
    let spin=mix(2.1+1.4*own,.84,cohesive);
    let rad=clamp((shell.z-r)*mix(4.,8.6,cohesive),-17.,12.);
    let spill=(1.-cohesive)*smoothstep(.53,.90,own);
    let tangent=vec2f(-dir.y,dir.x)*min(13.,spin*r);
    let v2=tangent+dir*(rad+spill*2.7);
    let vy=clamp((grain.x-hag)*5.8,-9.,17.)-spill*6.;
    want=mix(want,vec3f(v2.x,vy,v2.y),grain.y*(.80+.20*cohesive));
    drag=max(drag,grain.y*(7.+7.*cohesive));
    age=mix(age,.11,grain.y);
  }
`;
export const releaseGrain = /* wgsl */`
  if (solid && dtp>0. && tp.y<=.3) {
    if (grain.y>.68 && bh.w<=0.) {
      life=select(11.,10.18+.38*own,flake);
    } else if (pt.life>9.0 && pt.life<=11.0 && shell.w<.1) {
      // Short ballistic fall together, then feather out. A gust, new force
      // or an impact can split the clump before it reaches the ground.
      let kick=!flake && pt.life>=11.;
      let timer=select(pt.life,10.05+.43*own,kick);
      let shear=length(v.xz-pt.vel.xz);
      let cohesion=smoothstep(0.,.66,timer-9.)*(1.-smoothstep(1.,4.,shear));
      var freeVel=pt.vel+(gr.yzw-vec3f(0.,G0*gr.x,0.))*dtp;
      if(kick) {
        // Release the stored tangential motion with a small outward fan.
        let outward=vec2f(pt.vel.z,-pt.vel.x)/max(.6,length(pt.vel.xz));
        let fan=outward*(1.8+3.6*fract(50.*own));
        freeVel+=vec3f(fan.x,2.4*own-2.1,fan.y);
      }
      v=mix(v,freeVel,cohesion*(1.-min(1.,grip+bh.w)));
      life=timer-dtp*(1.+.26*shear);
      if (life<=9.) { life=1.15+.60*own; }
    }
  }
`;
