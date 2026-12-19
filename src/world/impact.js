// The original renderer samples a moving heightfield. Store edits in world cell
// coordinates, in small blocks, so a shot survives an evicted streaming tile.
// The existing ground-state stage layers sand, ice and compression over this.
import { Strata } from './strata.js';
const SIDE=16, N=SIDE*SIDE;
const blockKey=(x,z)=>(z+32768)*65536+(x+32768);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));

export class ImpactTerrain {
  constructor(map,sim,collision,stream){
    this.map=map;this.sim=sim;this.collision=collision;
    this.stream=stream;
    this.blocks=new Map();
    this.strata=new Strata(map);
    this.stamp=new Uint8Array(32*32*4);
    this.count=0;this.shards=0;this.splashes=0;this.healTime=0;
    map.terrainVersion=0;
    this.locate();
  }
  locate(){
    const m=this.map;
    this.i0=Math.round((m.world?.x0||0)/m.cell);
    this.j0=Math.round((m.world?.z0||0)/m.cell);
  }
  block(i,j){
    const bx=(i+this.i0)>>4,bz=(j+this.j0)>>4,key=blockKey(bx,bz);
    let b=this.blocks.get(key);
    if(!b){
      b={i:bx*SIDE,j:bz*SIDE,base:new Float32Array(N).fill(NaN),value:new Float32Array(N)};
      this.blocks.set(key,b);
    }
    return b;
  }
  // Write just the dirty rectangle with the native row stride. Loading both
  // copies of G directly would wipe the live compression layer on impact.
  send(i,j,w,h){
    const m=this.map;
    this.sim.device.queue.writeTexture({texture:this.sim.tGround,origin:[i,j,0]},
      m.ground,{offset:4*(j*m.n+i),bytesPerRow:4*m.n},[w,h,1]);
    this.sim.groundChanged?.(i,j,w,h);
    this.collision?.invalidate(i,j,w,h);
    this.scarCoarse(i,j,w,h);
  }
  // Propagate excavated ground scars into map.world.coarse (and GPU worldTex if attached)
  // so major craters, trenches and breached dam walls remain visible from 300 m+ aloft.
  scarCoarse(i,j,w,h){
    const W=this.map.world,cw=W?.coarse;
    if(!cw?.data||!cw.n||!(W.size>0))return;
    const m=this.map,cn=cw.n,cW=W.size/cn,x0=W.x0||0,z0=W.z0||0;
    const ci0=clamp(Math.floor((x0+i*m.cell)/cW),0,cn-1);
    const cj0=clamp(Math.floor((z0+j*m.cell)/cW),0,cn-1);
    const ci1=clamp(Math.floor((x0+(i+w)*m.cell)/cW),0,cn-1);
    const cj1=clamp(Math.floor((z0+(j+h)*m.cell)/cW),0,cn-1);
    const f=cw.f||(cw.f=new Float32Array(cw.data.buffer));
    let any=false;
    for(let cj=cj0;cj<=cj1;cj++)for(let ci=ci0;ci<=ci1;ci++){
      const gx0=clamp(Math.floor((ci*cW-x0)/m.cell),0,m.n-1);
      const gz0=clamp(Math.floor((cj*cW-z0)/m.cell),0,m.n-1);
      const gx1=clamp(Math.ceil(((ci+1)*cW-x0)/m.cell),gx0+1,m.n);
      const gz1=clamp(Math.ceil(((cj+1)*cW-z0)/m.cell),gz0+1,m.n);
      const ly=m.layers,ice=m.ice;
      let nh=Infinity;
      for(let gz=gz0;gz<gz1;gz++)for(let gx=gx0;gx<gx1;gx++){
        const idx=gz*m.n+gx;
        const h0=m.ground[idx]+(ly?ly[idx*4]+ly[idx*4+1]:0)+(ice?ice[idx]:0);
        if(h0<nh)nh=h0;
      }
      if(!Number.isFinite(nh))continue;
      const k=(cj*cn+ci)*4;
      if(Math.abs(f[k]-nh)>.15){f[k]=nh;any=true;}
    }
    if(any&&this.worldTex&&this.sim?.device?.queue){
      const cwW=ci1-ci0+1,cwH=cj1-cj0+1;
      this.sim.device.queue.writeTexture({texture:this.worldTex,origin:[ci0,cj0,0]},
        cw.data,{offset:16*(cj0*cn+ci0),bytesPerRow:16*cn},[cwW,cwH,1]);
    }
  }
  // Alpha on the existing flora texture was unused. Only upload it where
  // an impact exposed fresh earth, keeping the biome and damp channels.
  expose(i,j,w,h,reset=false){
    const {map:m,sim:s}=this;
    if(!s.tKind)return;
    if(w*h*4>this.stamp.length)this.stamp=new Uint8Array(w*h*4);
    const data=this.stamp;
    for(let z=j,o=0;z<j+h;z++)for(let x=i;x<i+w;x++,o+=4){
      const idx=z*m.n+x,u=x+this.i0,v=z+this.j0;
      const b=this.blocks.get(blockKey(u>>4,v>>4));
      const base=b?.base[(v&15)*SIDE+(u&15)];
      data[o]=m.bloomKind?.[idx]||0;data[o+1]=m.tall?.[idx]||0;data[o+2]=m.damp?.[idx]||0;
      data[o+3]=reset||!Number.isFinite(base)?0:clamp((base-m.ground[idx])*310,0,255);
    }
    s.device.queue.writeTexture({texture:s.tKind,origin:[i,j,0]},data,{bytesPerRow:4*w},[w,h,1]);
  }
  changed(){
    this.map.terrainVersion++;
    this.sim.wake();
  }
  // One footprint per hit. Bore extends the same cut into a capsule along
  // the aim. Material hardness and a low broken lip give the cut its profile.
  cut(x,z,r,force,dx=0,dz=0,boreY=null,grade=0){
    const m=this.map,c=m.cell,n=m.n;
    if(!(r>0&&force>0)||!Number.isFinite(x+z+r+force+dx+dz))return false;
    r=clamp(r,1.16*c,26);
    const span=r*1.2,depth=r*(.13+.38*Math.min(1,force)),dd=dx*dx+dz*dz;
    const i0=Math.max(0,Math.floor((x+Math.min(0,dx)-span)/c));
    const j0=Math.max(0,Math.floor((z+Math.min(0,dz)-span)/c));
    const i1=Math.min(n-1,Math.floor((x+Math.max(0,dx)+span)/c));
    const j1=Math.min(n-1,Math.floor((z+Math.max(0,dz)+span)/c));
    if(i0>i1||j0>j1)return false;
    // A near-horizontal shot into rising rock leaves a breakable roof
    // where all four corners have enough solid material above the cut.
    const stride=i1-i0+1;
    const tops=boreY!=null&&dd>c*c&&r>=c?new Float32Array(stride*(j1-j0+1)).fill(NaN):null;
    let dirty=false;
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const u=(i+.5)*c-x,v=(j+.5)*c-z;
      const t=dd?clamp((u*dx+v*dz)/dd,0,1):0;
      const d=Math.sqrt((u-dx*t)**2+(v-dz*t)**2)/r;
      if(d>=1.2)continue;
      const k=j*n+i,rock=clamp(m.soil[k*4+1],0,1);
      const seed=Math.imul(i+this.i0,73856093)^Math.imul(j+this.j0,19349663);
      const variation=.89+.22*((seed>>>8)&255)/255;
      const lip=.105*Math.max(0,1-Math.abs(d-.94)/.26);
      const bowl=Math.max(0,1-d*d*1.24)**1.55;
      let change=(lip-bowl)*depth*variation*(1-rock*.31)*(1-.35*t);
      if(tops&&d<.91){
        const bed=boreY+grade*t-.42*r+1.1*d*d;
        const drop=bed-m.ground[k];
        change=Math.min(change,drop*clamp((.91-d)/.33,0,1));
        if(d<.76&&drop< -4.5&&m.ground[k]>boreY+grade*t+4.2&&(m.cover?.[k]||0)<.75)
          tops[(j-j0)*stride+i-i0]=m.ground[k];
      }
      if(Math.abs(change)<.002)continue;
      const b=this.block(i,j),at=(j+this.j0-b.j)*SIDE+i+this.i0-b.i;
      if(!Number.isFinite(b.base[at]))b.base[at]=m.ground[k];
      m.ground[k]=clamp(m.ground[k]+change,b.base[at]-64,b.base[at]+4);
      b.value[at]=m.ground[k];dirty=true;
    }
    if(!dirty)return false;
    if(tops){
      const offsets=[0,1,stride,stride+1];
      for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
        const o=(j-j0)*stride+i-i0;
        if(!Number.isFinite(tops[o]+tops[o+1]+tops[o+stride]+tops[o+stride+1]))continue;
        const high=new Float32Array(4),low=new Float32Array(4);
        for(let v=0;v<4;v++){
          high[v]=tops[o+offsets[v]];
          // Spring the arch from the rock on either side of the channel.
          // Low rises lose their whole cap instead of leaving floating
          // slices of turf. The central passage retains full clearance.
          const px=(i+(v&1)+.5)*c-x,pz=(j+(v>>1)+.5)*c-z;
          const across=Math.abs(px*dz-pz*dx)/(r*Math.sqrt(dd));
          const support=clamp((across-.39)/.14,0,1);
          low[v]=m.ground[(j+(v>>1))*n+i+(v&1)]+3.45-3.62*support;
        }
        if(high.every((height,k)=>height>low[k]+.65))this.strata.add(i,j,high,low);
      }
      this.strata.sync();
    }
    this.send(i0,j0,i1-i0+1,j1-j0+1);
    this.expose(i0,j0,i1-i0+1,j1-j0+1);this.changed();this.count++;
    return true;
  }
  // Streaming can swap in an array that was prepared BEFORE the impact.
  // Reconcile overlapping cells too. Unchanged blocks need no GPU upload.
  sync(mode='move',powers=null,dt=0){
    this.locate();
    if(mode==='move')this.strata.sync();
    const m=this.map,n=m.n;
    let changed=false;
    for(const [key,b] of this.blocks){
      const i=b.i-this.i0,j=b.j-this.j0;
      if(i>=n||j>=n||i+SIDE<=0||j+SIDE<=0)continue;
      let dirty=false,empty=true;
      for(let k=0;k<N;k++){
        const base=b.base[k];
        if(!Number.isFinite(base))continue;
        const x=i+k%SIDE,z=j+(k>>4);
        if(x<0||z<0||x>=n||z>=n){empty=false;continue;}
        const idx=z*n+x;
        if(mode==='reset')b.value[k]=base;
        if(mode==='heal'){
          const wx=(x+.5)*m.cell,wz=(z+.5)*m.cell;
          const strength=Math.max(powers.timeAt(wx,wz).back,powers.reviveAt(wx,wz));
          if(strength>0){
            b.value[k]+=(base-b.value[k])*Math.min(1,dt*strength*3);
            if(Math.abs(base-b.value[k])<.025)b.value[k]=base;
          }
        }
        if(m.ground[idx]!==b.value[k]){m.ground[idx]=b.value[k];dirty=true;}
        if(base===b.value[k]){
          // This cell will leave the journal. Also clear any speculative
          // overlap prepared by the stream while the crater still existed.
          const job=this.stream?.job;
          if(job?.next.ground){
            const u=x-job.di,v=z-job.dj;
            if(u>=0&&u<n&&v>=0&&v<n)job.next.ground[v*n+u]=base;
          }
          b.base[k]=NaN;
        }
        else empty=false;
      }
      if(empty)this.blocks.delete(key);
      if(!dirty)continue;
      changed=true;
      const a=Math.max(i,0),d=Math.max(j,0);
      this.expose(a,d,Math.min(i+SIDE,n)-a,Math.min(j+SIDE,n)-d,mode==='reset');
      if(mode!=='reset')this.send(a,d,Math.min(i+SIDE,n)-a,Math.min(j+SIDE,n)-d);
    }
    if(changed)this.changed();
    if(mode==='reset'){
      this.strata.reset();
      this.blocks.clear();this.collision?.clear();
      this.count=this.shards=this.splashes=this.healTime=0;
    }
  }
  update(pw,dt){
    if(!this.blocks.size&&!this.strata.cells.size)return;
    for(let i=0;i<96;i+=12){
      if(pw.b[i+6]<=0)continue;
      if((pw.b[i+3]===16&&pw.b[i+7]===2)||(pw.b[i+3]===9&&pw.b[i+7]===4)){
        this.healTime+=dt;
        if(this.healTime>=.1){
          this.sync('heal',pw,this.healTime);this.healTime=0;
          const roofs=this.strata;
          for(const h of roofs.visible){
            const x=h.x+.5*h.cell,z=h.z+.5*h.cell;
            if(this.map.solidAt(x,z)>roofs.height(h,x,z,false)-2)roofs.cells.delete(h.key);
          }
          if(roofs.visible.length)roofs.sync();
        }
        return;
      }
    }
    this.healTime=0;
  }
}
