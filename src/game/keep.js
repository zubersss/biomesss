// One summoned watchtower. Each stone has its own velocity and pitch.
// Fixed capacity and a coarse rubble height grid avoid all-pairs contacts.
export const MAX_STONES = 176;
const N = 14, R = 2.42, H = 0.84, TAU = 2*Math.PI;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export class Keep {
  constructor() {
    this.blocks = Array.from({length: MAX_STONES}, () => ({}));
    this.pile = new Float32Array(32*32);
    this.reset();
  }
  reset() { this.n = this.bound = this.age = this.moving = this.courses = 0; this.pile.fill(0); }
  raise(map,x,z,angle) {
    this.reset(); this.x=x; this.z=z; this.y=map.solidAt(x,z); this.courses=12;
    for(let j=0;j<12;j++){
      const band=j===0||j===8||j===10;
      for(let i=0;i<N;i++) {
        if(j===11 && i%2)continue;
        if((j===5||j===6||j===9) && (i===0||i===7))continue;
        const a=angle + (i+(j%2 && j<10?.5:0))*TAU/N;
        const b=this.blocks[this.n++];
        b.x=x+Math.sin(a)*R; b.z=z+Math.cos(a)*R;
        b.y=this.y+(j+.5)*H; b.row=j; b.yaw=a; b.pitch=0;
        b.vx=b.vy=b.vz=b.spin=0; b.state=0; b.delay=0;
        b.w=band?1.25:1.11; b.h=H-.024; b.d=band?1.04:.68;
        b.tint=band?-.15:.72+.26*(.5+.5*Math.sin(i*23.5+j*74.3));
        if(j===0) { const foot=Math.min(this.y,map.solidAt(b.x,b.z))-.24; b.h+=this.y-foot; b.y-=(this.y-foot)*.5; }
      }
    }
    this.bound=this.n;
  }
  shift(dx,dz) {
    if(!this.n)return;
    this.x-=dx;this.z-=dz;
    for(let i=0;i<this.n;i++){const b=this.blocks[i];b.x-=dx;b.z-=dz;}
  }
  // Test the original masonry cylinder, not the surrounding air.
  ray(cam,limit) {
    if(!this.bound)return 0;
    const x=cam.x-this.x,z=cam.z-this.z,a=cam.dx**2+cam.dz**2;
    const h=x*cam.dx+z*cam.dz,d=h*h-a*(x*x+z*z-8.41);
    if(d<0||a<.00001)return 0;
    const near=Math.max(.2,(-h-Math.sqrt(d))/a),far=Math.min(limit,(-h+Math.sqrt(d))/a);
    const top=this.y+this.courses*H;
    const t=cam.dy<0?Math.max(near,(top-cam.y)/cam.dy):near;
    const y=cam.y+t*cam.dy;
    return t<=far&&y>=this.y-.35&&y<=top+.01?t:0;
  }
  breakAt(x,y,z,r,blade=false) {
    if(!this.n)return 0;
    const row=clamp(Math.floor((y-this.y)/H),0,11);
    const hits=this.bound&&Math.hypot(this.x-x,this.z-z)<=r+2.9&&y<this.y+this.courses*H+r&&y>=this.y-r;
    const bottom=blade?row:clamp(Math.floor((y-this.y-r)/H),0,11);
    let count=0;
    for(let i=0;i<this.n;i++){
      const b=this.blocks[i], whole=b.state===0;
      const dx=b.x-x,dz=b.z-z,dist=Math.hypot(dx,dz,b.y-y);
      if(whole?(!hits||b.row<bottom):dist>r+1)continue;
      if(whole)this.bound--;
      const k=(i*.618034)%1, force=blade?1.7:2+13*Math.max(0,1-dist/(r+3));
      b.vx=dx*force/Math.max(1,dist)+Math.sin(i*7.5)*1.7;
      b.vz=dz*force/Math.max(1,dist)+Math.cos(i*2.4)*1.7;
      b.vy=(.35+.85*k)*force; b.spin=(k-.5)*force;
      b.delay=whole?(b.row-bottom)*(blade?.047:.021):0;
      b.state=1;count++;
    }
    if(hits)this.courses=Math.min(this.courses,bottom);
    if(count){this.moving=1;this.pile.fill(0);}
    return count;
  }
  step(dt,map,loop,player,powers) {
    if(!this.n)return;
    this.age+=dt;
    const dx=player.x-this.x,dz=player.z-this.z,d=Math.hypot(dx,dz);
    if(d>280){this.reset();return;}
    if(this.bound&&d<3.26&&player.y<this.y+this.courses*H&&player.y>this.y-2){
      player.x=this.x+(d?dx/d:1)*3.26;player.z=this.z+(d?dz/d:0)*3.26;
    }
    if(this.bound===this.n)return;
    if(!this.moving&&!loop.life){
      let disturbed=false;
      if(powers?.b)for(let j=3;j<96;j+=12)if(powers.b[j]===4||powers.b[j]===1){disturbed=true;break;}
      if(!disturbed)return;
    }
    this.moving=0;
    for(let i=0;i<this.n;i++){
      const b=this.blocks[i];if(!b.state)continue;
      if(loop.life>0 && Math.abs(b.y-loop.y)<1.1 && (b.x-loop.x)**2+(b.z-loop.z)**2<loop.r*loop.r && b.vy<=0){
        b.y=loop.top;b.vy=Math.max(-26,b.vy);b.spin+=.4;b.state=1;
      }
      const field=powers?.b;
      if(field)for(let j=0;j<96;j+=12){
        const kind=field[j+3];if(kind!==4&&kind!==1)continue;
        const x=field[j]-b.x,z=field[j+1]-b.z,r=field[j+2],s=Math.hypot(x,z);
        if(s>=r||r<=0)continue;
        const f=dt*(1-s/r)*Math.min(38,Math.abs(field[j+6]));
        if(kind===4&&field[j+7]===2){
          b.vx+=x*f*.34;b.vz+=z*f*.34;b.vy+=f*(1+clamp((field[j+10]+3-b.y)*.32,-2,2));b.state=1;
        }else if(kind===1&&f>dt*13){
          b.vx+=f*(field[j+7]===1?z/(s||1):field[j+4]);b.vz+=f*(field[j+7]===1?-x/(s||1):field[j+5]);b.state=1;
        }
      }
      if(b.state!==1)continue;
      this.moving++;
      if((b.delay-=dt)>0)continue;
      b.vy-=16*dt;b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=b.vy*dt;
      b.pitch+=dt*b.spin;b.yaw+=dt*b.spin*.43;
      const cx=Math.floor(b.x-this.x+16),cz=Math.floor(b.z-this.z+16);
      const cell=cx<0||cz<0||cx>=32||cz>=32?-1:cz*32+cx;
      const floor=map.solidAt(b.x,b.z)+b.h*.48+(cell>=0?this.pile[cell]:0);
      if(b.y<floor&&b.vy<0){
        b.y=floor;b.vx*=.6;b.vz*=.6;b.spin*=.58;b.vy*=-.26;
        if(b.vy<.7&&Math.abs(b.vx)+Math.abs(b.vz)<1.4){
          b.state=2;b.vy=b.vx=b.vz=0;
          if(cell>=0)this.pile[cell]=Math.min(2.4,this.pile[cell]+.42);
        }
      }
    }
  }
}
