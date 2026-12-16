// Only the light carried by the player needs a moving occluder. The terrain
// visibility grid is too coarse for a sleeve. Use the rig we already posed.
const joints = [0,11,19,3,7,13,15,21,23];
const widths = [.225,.192,.137,.163,.163,.116,.076,.116,.076];
export const SHADOW_FLOATS = 4*joints.length;

// Coordinates relative to the light, in the same Y rotation as traveller.js.
// A zero hip radius also covers the model failing to load or being hidden.
export function writeCaster(u, motion, yaw) {
  const start = u.length - SHADOW_FLOATS;
  if (!motion) { u[start+3] = 0; return; }
  const j=motion.joints, c=Math.cos(yaw), s=Math.sin(yaw);
  const x=u[68]-u[600], y=u[69]-u[601], z=u[70]-u[602];
  for (let i=0; i<joints.length; i++) {
    const b=joints[i]*3, p=start+4*i;
    u[p]   = x+c*j[b]-s*j[b+2];
    // Model the hem down to the sole. The ankle pivots are 12 cm above it.
    u[p+1] = y+j[b+1] - ((i===3 || i===4) ? .12 : 0);
    u[p+2] = z+s*j[b]+c*j[b+2];
    u[p+3] = widths[i];
  }
}

// A ray from the lamp to the shaded point. Project each joint pair into
// the plane normal to that ray. The source subtends a larger angle as a
// limb approaches the light, making the edge softer away from contact.
export const CASTER = /* wgsl */`
fn limbShade(a:vec4f,b:vec4f,ray:vec3f,len:f32,source:f32)->f32{
  let ab=b-a;
  let axis=ab.xyz-ray*dot(ab.xyz,ray);
  let t=clamp(-dot(a.xyz,axis)/max(.00001,dot(axis,axis)),0.,1.);
  let p=a+t*ab;
  let at=dot(p.xyz,ray);
  let r=p.w;
  let gap=length(p.xyz-ray*at);
  let blur=.028+source*clamp(1.-at/len,0.,1.);
  let coverage=1.-smoothstep(r-blur,r+blur,gap);
  let within=smoothstep(-r,0.,len-at)*smoothstep(.05,.4,at);
  return coverage*within*min(1.,r*r/(blur*blur));
}
fn travellerShade(ray:vec3f,len:f32)->f32{
  let hip=F.caster[0];
  let nearest=hip.xyz-ray*clamp(dot(hip.xyz,ray),0.,len);
  if(hip.w<=0. || dot(nearest,nearest)>2.89){return 1.;}
  let size=.14+.19*F.lampInfo.y;
  let neck=F.caster[1];
  let body=max(limbShade(hip,neck,ray,len,size),limbShade(neck,F.caster[2],ray,len,size));
  let robe=max(limbShade(hip,F.caster[3],ray,len,size),limbShade(hip,F.caster[4],ray,len,size));
  let arms=max(limbShade(F.caster[5],F.caster[6],ray,len,size),limbShade(F.caster[7],F.caster[8],ray,len,size));
  // The deformed snow can sit a little below the height under the feet.
  // Fade contact out with actual separation, including during takeoff.
  let foot=.5*(F.caster[3].xyz+F.caster[4].xyz)-ray*len;
  let contact=.62*(1.-smoothstep(.008,.225,dot(foot,foot)));
  return 1.-max(contact,.89*max(body,max(robe,arms)));
}
`;
