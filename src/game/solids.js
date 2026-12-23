// What stands in the way of a body and of the eye: tree trunks, house walls
// and the practice tower. Trunks near the player are kept in one short list,
// so a jungle of 100,000 trees costs a look at a handful a frame.
const TURN=2*Math.PI;
// Measured from the meshes at size 1: [radius at the chest, height that
// blocks a flyer, then the trunk's centre line as height, x, x...].
const TRUNKS={
  palm:[.31,9,0,0,3.5,.19,9,.7],leanpalm:[.20,7,0,0,1,1.44,2,2.14,3.5,2.77,7,3.3],
  junglepalm:[.25,11,0,0,2,.18,5,.5,11,.9],pine:[.25,8],douglas:[.57,16],larch:[.21,9],
  birch:[.20,9],oak:[.45,4,0,0,2,.22,4,.4],ponderosa:[.36,11],thorn:[.22,2.6,0,0,1,.14,2.6,.4],
  broadleaf:[.44,8],kapok:[.90,22],
};
// The gallery pine of the snow world (gpu/pine.js) has a slimmer stem, to one side of its spot.
const SNOW_PINE=[.16,8,0,-.58,8,-.6];
const LIST=48, NEAR=16, STEP=4;

function centre(line,y){
  if(line.length<5)return 0;
  for(let i=4;i<line.length;i+=2)if(y<line[i]){
    const t=(y-line[i-2])/(line[i]-line[i-2]);
    return line[i-1]+(line[i+1]-line[i-1])*Math.max(0,t);
  }
  return line[line.length-1];
}

export class Solids {
  constructor(){
    this.on=true;this.out=new Float64Array(2);this.reset();
  }
  reset(){this.x=this.z=NaN;this.n=0;this.age=0;this.plants=null;
    this.tree??=Array.from({length:LIST},()=>({i:0,line:null}));}
  // The window moved: every place in it is renumbered.
  shift(){this.x=NaN;}
  _look(map,x,z){
    const P=map.plants,D=P?.data;
    this.x=x;this.z=z;this.n=0;this.age=0;this.plants=P;
    if(!D||!P.kinds)return;
    const st=P.chunk||64,half=st*.75;
    for(const k of P.kinds){
      const line=k.name==='pine'&&this.snowPines?SNOW_PINE:TRUNKS[k.name];if(!line)continue;
      const ch=k.chunks;
      for(let c=0;c<ch.length;c+=4){
        if(Math.abs(ch[c+2]-x)>half+NEAR||Math.abs(ch[c+3]-z)>half+NEAR)continue;
        for(let i=ch[c],e=i+ch[c+1];i<e;i++){
          const a=D[i*4]-x,b=D[i*4+1]-z;
          if(a*a+b*b>NEAR*NEAR||this.n===LIST)continue;
          const t=this.tree[this.n++];t.i=i;t.line=line;
        }
      }
    }
  }
  near(map,x,z){
    // (a fresh look every half second too: trees burn, regrow and change size)
    if(this.plants!==map.plants||!(Math.abs(x-this.x)<STEP&&Math.abs(z-this.z)<STEP)||++this.age>15)this._look(map,x,z);
    return this.n;
  }
  // How far a body of radius r at height y has to move to stand clear.
  trunks(map,x,z,y,r){
    const o=this.out;o[0]=o[1]=0;
    if(!this.on||!this.near(map,x,z))return false;
    const D=map.plants.data;let hit=false;
    for(let j=0;j<this.n;j++){
      const t=this.tree[j],k=t.i*4,size=D[k+2];
      if(size<=.3)continue;
      const bx=D[k],bz=D[k+1];
      if(Math.abs(bx-x)>5||Math.abs(bz-z)>5)continue;
      const up=y-map.solidAt(bx,bz);
      if(up>t.line[1]*size||up<-3)continue;
      const lean=centre(t.line,Math.max(0,up+.8)/size)*size,a=D[k+3]*TURN;
      const dx=x+o[0]-bx-lean*Math.cos(a),dz=z+o[1]-bz-lean*Math.sin(a);
      const d=Math.sqrt(dx*dx+dz*dz),reach=t.line[0]*size+r;
      if(d>=reach)continue;
      const s=d>1e-3?(reach-d)/d:0;
      o[0]+=d>1e-3?dx*s:reach;o[1]+=dz*s;hit=true;
    }
    return hit;
  }
  // Distance the eye may hang back along a ray before a wall is between it
  // and the player. Houses are boxes to the eaves with a roof wedge above.
  eye(folk,keep,x,y,z,dx,dy,dz,length,pad){
    let free=length;
    const houses=folk?.houses;
    if(houses)for(let i=0;i<houses.length;i++){
      const h=houses[i];
      if(h.cut||h.damage>=.7)continue;
      const X=h.x-x,Z=h.z-z,far=h.w+h.d+length;
      if(X*X+Z*Z>far*far)continue;
      const c=Math.cos(h.yaw||0),s=Math.sin(h.yaw||0);
      const ox=-(X*c+Z*s),oz=X*s-Z*c,vx=dx*c+dz*s,vz=dz*c-dx*s,oy=y-h.y;
      let near=0,out=free;
      for(let q=0;q<3;q++){
        const p=q===0?ox:q===1?oz:oy,v=q===0?vx:q===1?vz:dy;
        const hi=q===0?h.w*.5+pad:q===1?h.d*.5+pad:h.hh+.18*Math.min(h.w,h.d)+pad,lo=q===2?-2:-hi;
        if(Math.abs(v)<1e-7){if(p<lo||p>hi)out=-1;continue;}
        const a=(lo-p)/v,b=(hi-p)/v;
        near=Math.max(near,Math.min(a,b));out=Math.min(out,Math.max(a,b));
      }
      // Starting inside (a doorway, the porch) never slams the eye in.
      if(near>.01&&near<out)free=Math.min(free,near);
    }
    if(keep?.bound){
      const ox=x-keep.x,oz=z-keep.z,r=2.9+pad,a=dx*dx+dz*dz,b=ox*dx+oz*dz,q=ox*ox+oz*oz-r*r,det=b*b-a*q;
      if(q>0&&a>1e-6&&det>0){
        const t=(-b-Math.sqrt(det))/a,h=y+dy*t;
        if(t>0&&t<free&&h<keep.cap+pad&&h>keep.y-1)free=t;
      }
    }
    return Math.max(.8,free-(free<length?.12:0));
  }
}
