// A second solid interval for a shot through rising rock. The channel
// floor remains the simulation bed, so water can still cross the passage.
// Heights use the same diagonal as the instanced roof faces.
const MAX=48;
const cellKey=(i,j)=>(j+32768)*65536+(i+32768);
function interpolate(h,u,v){
  return u+v<=1 ? h[0]+u*(h[1]-h[0])+v*(h[2]-h[0])
    :h[3]+(1-u)*(h[2]-h[3])+(1-v)*(h[1]-h[3]);
}
export class Strata {
  constructor(map){
    this.map=map;
    this.visible=[];this.cells=new Map();
    this.biome=({desert:1,snow:2,jungle:3})[map.meta?.id]||0;
    this.removed=0;
  }
  reset(){this.cells.clear();this.visible.length=0;this.removed=0;}
  sync(){
    const m=this.map,x=m.world?.x0||0,z=m.world?.z0||0,a=this.visible;
    a.length=0;
    for(const h of this.cells.values()){
      h.x=h.wx-x;h.z=h.wz-z;
      if(h.x>=0&&h.z>=0&&h.x+h.cell<m.size&&h.z+h.cell<m.size)a.push(h);
    }
    // If two previously distant cuts now share one active window,
    // retire the oldest shelf and leave an open trench in its place.
    if(a.length>MAX){
      for(let i=0;i<a.length-MAX;i++)this.cells.delete(a[i].key);
      a.splice(0,a.length-MAX);
    }
  }
  add(i,j,top,base){
    const m=this.map,c=m.cell,x=(i+.5)*c,z=(j+.5)*c;
    const wx=x+(m.world?.x0||0),wz=z+(m.world?.z0||0);
    const key=cellKey(Math.floor(wx/c),Math.floor(wz/c));
    if(this.cells.has(key))return;
    this.cells.set(key,{x,z,wx,wz,key,cell:c,biome:this.biome,top,base});
  }
  at(x,z){
    if(!this.visible.length)return null;
    const m=this.map,c=m.cell;
    if(x<c*.5||z<c*.5||x>=m.size-c*.5||z>=m.size-c*.5)return null;
    const i=Math.floor((x+(m.world?.x0||0))/c-.5),j=Math.floor((z+(m.world?.z0||0))/c-.5);
    return this.cells.get(cellKey(i,j));
  }
  height(h,x,z,upper){
    return interpolate(upper?h.top:h.base,(x-h.x)/h.cell,(z-h.z)/h.cell);
  }
  floor(x,z,y,base){
    const h=this.at(x,z);
    if(!h||y<this.height(h,x,z,false))return base;
    return Math.max(base,this.height(h,x,z,true));
  }
  block(x,y,z,pad=0){
    const h=this.at(x,z);
    return !!h&&y+pad>=this.height(h,x,z,false)&&y-pad<=this.height(h,x,z,true);
  }
  ray(c,limit){
    if(!this.visible.length)return limit;
    const steps=Math.ceil(limit/.48);
    for(let i=1;i<=steps;i++){
      const d=Math.min(i*.48,limit);
      if(this.block(c.x+c.dx*d,c.y+c.dy*d,c.z+c.dz*d))return d;
    }
    return limit;
  }
  ceiling(p,previousY){
    const h=this.at(p.x,p.z);if(!h)return;
    const lo=this.height(h,p.x,p.z,false);
    if(previousY<lo&&p.y+1.8>lo){
      p.y=Math.max(this.map.solidAt(p.x,p.z),lo-1.8);
      p.vy=Math.min(0,p.vy);
    }
  }
  // Shatter only the layer the shot meets. An impact high on a roof
  // shouldn't drill another crater in the passage underneath.
  breakAt(x,y,z,r){
    let count=0;
    for(const h of this.visible){
      const u=Math.max(0,Math.min(1,(x-h.x)/h.cell)),v=Math.max(0,Math.min(1,(z-h.z)/h.cell));
      const dx=x-h.x-u*h.cell,dz=z-h.z-v*h.cell;
      if(dx*dx+dz*dz>r*r)continue;
      const low=interpolate(h.base,u,v),high=interpolate(h.top,u,v);
      if(y+r<low||y-r>high)continue;
      this.cells.delete(h.key);count++;
    }
    if(count){this.removed+=count;this.sync();}
    return count;
  }
}
