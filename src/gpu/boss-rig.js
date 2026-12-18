// Rest coordinates are in units of body height, facing -Z. Each joint
// keeps its pivot in model space so adjoining carved pieces share an axis.
export const MAX_JOINTS = 32;
export const POSE_FLOATS = 12 + 16*MAX_JOINTS;
const TAU = 2*Math.PI;
const clamp = n => Math.min(1,Math.max(0,n));
const ease = n => n*n*(3-2*n);

// A rigid palette is sufficient for articulated armour, stone and chitin.
// Compose parent * translate * yaw * pitch * roll into the upload array.
function joint(out,i,parent,x,y,z,yaw,pitch,roll) {
  const a=Math.cos(yaw), b=Math.sin(yaw), c=Math.cos(pitch), d=Math.sin(pitch);
  const e=Math.cos(roll), f=Math.sin(roll);
  for(let k=0;k<4;k++){
    const u=k===0 ? a*e-b*d*f : k===1 ? -a*f-b*d*e : k===2 ? -b*c : x;
    const v=k===0 ? c*f : k===1 ? c*e : k===2 ? -d : y;
    const w=k===0 ? b*e+a*d*f : k===1 ? -b*f+a*d*e : k===2 ? a*c : z;
    if(parent<0) {
      out[i]=u; out[i+1]=v; out[i+2]=w;
    } else {
      for(let j=0;j<3;j++) out[i+j]=out[parent+j]*u+out[parent+4+j]*v+out[parent+8+j]*w+
        (k===3 ? out[parent+12+j] : 0);
    }
    out[i+3]=k===3 ? 1 : 0;
    i+=4;
  }
}

export class BossPose {
  constructor() { this.time=0; this.step=0; }
  write(out,rig,b,dt) {
    const h=b.height;
    const stride=Math.min(2.4,(b.speed || 0)/h);
    const p=clamp(b.progress||0), hit=clamp(b.hurt||0);
    const phase=clamp(((b.phase||1)-1)*.5);
    const t=this.time+=dt;
    const beast=b.index===1, stag=beast&&b.biome==='prairie', wolf=beast&&b.biome==='snow';
    const cat=beast&&b.biome==='jungle', scorpion=beast&&b.biome==='desert';
    const step=this.step+=dt*stride*TAU*(stag?.92:wolf?1.07:cat?.85:scorpion?1.36:1.25);
    const move=clamp(stride*2.3);
    const attack=b.action==='attack', windup=b.action==='windup';
    const ready=windup ? ease(p) : attack ? 1-ease(Math.min(1,p*4)) : 0;
    const strike=attack ? ease(Math.min(1,p*4))*(1-.42*ease(p)) : b.action==='recover' ? .58*(1-ease(p)) : 0;
    const fall=b.action==='defeated' ? ease(p) : 0;
    const stomp=b.attack==='stomp', leap=b.attack==='leap';
    const beat=Math.sin(t*2.7), walk=move*Math.sin(step);
    const bound=leap && attack ? Math.sin(Math.PI*p) : 0;
    const stretch=beast && attack && !leap ? Math.sin(Math.PI*p) : 0;
    out[0]=b.x; out[1]=b.y; out[2]=b.z; out[3]=h;
    out[4]=rig.light[0]; out[5]=rig.light[1]; out[6]=rig.light[2];
    out[7]=(.97+.13*beat+ready*1.45+strike*.76+phase*.45)*(1-fall);
    out[8]=hit; out[9]=phase; out[10]=t; out[11]=fall;
    for(let i=0;i<rig.joints.length;i++){
      const j=rig.joints[i], parent=rig.joints[j.parent];
      const s=j.side, a=j.order;
      let x=j.x-(parent?.x||0), y=j.y-(parent?.y||0), z=j.z-(parent?.z||0);
      let pitch=0, roll=0, yaw=0;
      switch(j.type){
        case 'body':
          yaw=b.yaw;
          pitch=.045*ready-.084*strike+.08*hit-.82*fall;
          roll=.031*walk;
          y+=.006*beat+.018*Math.abs(walk)-.046*ready-.16*fall;
          if(stag){pitch+=.15*ready-.1*strike; y+=.033*walk*walk+.044*ready;}
          if(wolf){pitch+=.055*ready-.07*strike; y+=.016*walk*walk;}
          if(cat){yaw+=.073*walk; pitch-=.10*ready; y-=.011*ready+.011*stretch;}
          if(scorpion){y+=.043*ready; roll=-.01*walk; pitch+=.054*strike;}
          break;
        case 'neck':
          pitch=.11*ready-.2*strike+.052*beat+.07*hit;
          yaw=.064*Math.sin(t*1.6);
          if(stag)pitch-=.38*ready+.11*strike;
          if(wolf)pitch+=.63*ready-.08*strike;
          if(cat){yaw-=.073*walk; pitch+=.066*ready+.09*stretch;}
          break;
        case 'jaw': pitch=-.06-.048*beat-(wolf?.62:stag?.09:.38)*ready-.20*strike; break;
        case 'arm':
          roll=s*(.12+.06*beat+.62*ready+.15*strike);
          pitch=-s*.27*walk+ready*1.76+.66*strike;
          if(stomp) pitch-=.79*ready;
          break;
        case 'forearm': pitch=.19+.08*beat+.49*ready+.36*strike; roll=s*.1*walk; break;
        case 'crook':
          pitch=.05*walk+.16*ready-.09*strike;
          y+=.16*ready-.057*strike; z-=.056*strike; break;
        case 'mantle':
          roll=s*(.074*beat+.69*ready+.20*strike); pitch=.14*walk+.3*strike; break;
        case 'shield':
          yaw=-.31-.72*ready+.58*strike; pitch=.14-.025*walk+.27*ready; break;
        case 'axe':
          // Raise the blade outside the crown so the windup reads head-on.
          pitch=.21*walk+1.13*ready+.31*strike;
          roll=s*(.12-.22*ready); yaw=.36*ready; z-=.11*strike; break;
        case 'bough':
          roll=s*(.03+.53*ready-.14*strike);
          pitch=-s*.22*walk+1.22*ready+.18*strike; break;
        case 'vine':
          pitch=.16*Math.sin(t*2.2+a*.77)+.13*s*walk-.60*ready+.33*strike;
          roll=.14*Math.sin(t*1.78+s+a*.91); break;
        case 'hip':
          if(beast){
            // Opposing pairs for the trot, sequential footfalls for the
            // stalking cat. The feet clear the surface on the return arc.
            const angle=step+(s<0 ? Math.PI:0)+a*(cat?1.68:wolf?2.79:Math.PI);
            const tuck=stag?.30:cat?.59:.44;
            pitch=move*(stag?.49:cat?.63:.55)*Math.sin(angle)-tuck*ready;
            pitch+=(a?-1:1)*(.75*bound+.34*stretch);
            y+=move*(stag?.066:.04)*Math.max(0,Math.cos(angle));
            if(!a && !stag)y+=(cat?.031:.014)*ready+.017*stretch;
            break;
          }
          pitch=s*(a ? -1 : 1)*walk*.48-.21*ready;
          y+=.047*move*Math.max(0,Math.sin(step-1.1)*s*(a ? -1 : 1));
          if(stomp&&s===1){pitch+=1.02*ready;y+=.077*ready;}
          if(leap)pitch+=strike*(a ? -.64 : .81);
          break;
        case 'knee':
          if(beast){
            const angle=step+(s<0 ? Math.PI:0)+a*(cat?1.68:wolf?2.79:Math.PI);
            pitch=(stag?.58:cat?1.04:.84)*ready-.46*bound;
            pitch-=move*(stag?.55:.39)*Math.max(0,Math.cos(angle));
            if(cat&&!a)y+=.029*ready+.014*stretch;
            break;
          }
          pitch=-.47*Math.max(0,s*(a ? -1 : 1)*walk)+.42*ready;
          if(stomp&&s===1)pitch-=1.24*ready;
          if(leap)pitch-=.38*strike;
          break;
        case 'paw':
          pitch=-.22*ready+.25*bound-.18*walk*s*(a?-1:1); break;
        case 'ear':
          roll=s*(.14*Math.sin(4*t+s)+.22*ready);
          pitch=-.63*strike-.15*ready; break;
        case 'quill':
          roll=s*(.13*beat-.58*ready+.46*strike);
          pitch=-.17-.44*strike;
          yaw=.1*s*Math.sin(2*t+a); break;
        case 'tail':
          yaw=.19*Math.sin(t*2.5-a*.71)+.18*s;
          pitch=.057*Math.cos(t*3.1-a*.55)+.093*ready-.20*strike;
          if(beast){
            yaw=(cat?.31:.17)*Math.sin(t*2.35-a*.86)+walk*.05;
            pitch+=stag?-.51*ready:cat?-.034*beat:.05*walk;
          }
          break;
        case 'sting':
          yaw=.041*Math.sin(3.4*t-.68*a);
          pitch=.023*Math.cos(t*2.3+a*.76)+.10*ready-.16*strike;
          break;
        case 'leg':
          yaw=.22*move*Math.sin(step+a*2.52+s*1.57)*s;
          roll=s*(.19*move*Math.max(0,Math.cos(step+a*2.52+s*1.57))+.18*bound);
          break;
        case 'tarsus':
          roll=s*(.17*move*Math.sin(step+a*2.52+s*1.57)-.34*bound);
          break;
        case 'claw':
          yaw=s*(.24+.31*ready-.41*strike+.04*beat);
          break;
        case 'pincer':
          yaw=s*(.13*beat+.47*ready-.26*strike);
          pitch=.35*ready-.14*strike;
          break;
        case 'flare':
          pitch=.17*Math.sin(8*t+a);
          roll=s*(.15*Math.cos(7*t+a*2)+.14*ready);
          y+=.016*Math.sin(6*t+a);
          break;
        case 'fan':
          roll=s*(.12*beat+.52*ready-.21*strike); break;
        case 'mothwing':
          yaw=s*(.15+.55*Math.sin(5.8*t-.48*a)+.34*ready-.46*strike);
          roll=s*(.05*beat+.12*ready-.08*strike); break;
        case 'rayfin':
          roll=s*(.23*Math.sin(2.8*t-.95*a)+.22*ready-.19*strike);
          pitch=.05*Math.sin(2.8*t-.95*a); break;
        case 'tendril':
          roll=.13*Math.sin(2.4*t+.9*a+s);
          pitch=.10*Math.cos(2.4*t+.9*a+s)+.09*ready; break;
        case 'petal':
          pitch=Math.cos(a)*(.08*beat-.33*ready+.28*strike);
          yaw=Math.sin(a)*(.08*beat-.33*ready+.28*strike); break;
        case 'orbit':
          // Integrate the angle rather than rescaling time at phase changes.
          j.angle+=dt*s*(.31+.18*a+.19*phase+.64*ready+1.5*strike);
          if(b.attack==='ring') j.angle+=dt*s*2*strike;
          roll=j.angle;
          yaw=.24*Math.sin(.93*t+a);
          pitch=.14*Math.cos(t+a);
          break;
        case 'shard':
          x+=.022*s*Math.sin(1.5*t+a); y+=.028*Math.sin(2.6*t+a);
          yaw=s*t; roll=.38*Math.sin(t+a); break;
      }
      joint(out,12+16*i,j.parent<0 ? -1 : 12+16*j.parent,x,y,z,yaw,pitch,roll);
    }
  }
}
