import { BufferAttribute, BufferGeometry, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const SIDE = 32;
const key = (x,z) => x + z*65536;
const ring = [0,0, 0,-1, 1,0, 0,1, -1,0, 1,-1, 1,1, -1,1, -1,-1];

// Only the nearby base mesh goes into the tree. The simulation's live cover, imprints
// and cuts can move every frame. Every candidate contact is checked against those.
export class TerrainCollision {
  constructor(map, heightAt, worker, debug=false) {
    this.map=map; this.heightAt=heightAt; this.worker=worker; this.debug=debug;
    this.span=SIDE*map.cell; this.half=.5*map.cell;
    this.tiles=new Map(); this.generation=0; this.busy=false;
    this.cx=this.cz=NaN;
    this.ray=new Ray(); this.point=new Vector3(); this.limit=0;
    this.count=0; this.misses=0; this.total=0; this.frames=0; this.max=0;
    this.callbacks={
      intersectsBounds:box=>this.ray.intersectsBox(box),
      intersectsTriangle:tri=>{
        const ray=this.ray;
        if (ray.intersectTriangle(tri.a,tri.b,tri.c,false,this.point)) {
          const d=this.point.distanceTo(ray.origin);
          if(d<this.limit) this.limit=d;
        }
        return false;
      }
    };
    if(worker){
      worker.onmessage=e=>this.receive(e.data);
      worker.onerror=()=>{this.destroy();};
    }
  }
  clear() {
    this.generation++;
    for(const t of this.tiles.values())t.geometry.dispose();
    this.tiles.clear(); this.cx=this.cz=NaN;
  }
  destroy() {
    this.worker?.terminate(); this.worker=null; this.busy=false; this.clear();
  }
  // A sample on a tile seam is shared by both neighbours. Only retire
  // those tiles, and reject a stale worker result if that tile was pending.
  invalidate(i,j,w,h) {
    if(!this.worker)return;
    const x0=Math.floor((i-1)/SIDE), x1=Math.floor((i+w-1)/SIDE);
    const z0=Math.floor((j-1)/SIDE), z1=Math.floor((j+h-1)/SIDE);
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const id=key(x,z),t=this.tiles.get(id);
      if(t){t.geometry.dispose();this.tiles.delete(id);}
      if(this.busy&&this.pending===id)this.generation++;
    }
    this.request();
  }
  update(x,z) {
    if(!this.worker)return;
    const cx=Math.floor((x-this.half)/this.span), cz=Math.floor((z-this.half)/this.span);
    if(cx===this.cx && cz===this.cz)return;
    this.cx=cx;this.cz=cz;
    for(const [id,t] of this.tiles){
      if(Math.abs(t.x-cx)>1||Math.abs(t.z-cz)>1){t.geometry.dispose();this.tiles.delete(id);}
    }
    this.request();
  }
  request() {
    if(this.busy||!this.worker||!Number.isFinite(this.cx))return;
    const {ground,n,cell}=this.map;
    for(let i=0;i<ring.length;i+=2){
      const x=this.cx+ring[i],z=this.cz+ring[i+1];
      if(x<0||z<0||x*SIDE>=n||z*SIDE>=n||this.tiles.has(key(x,z)))continue;
      const heights=new Float32Array((SIDE+1)**2);
      for(let j=0;j<=SIDE;j++){
        const offset=Math.min(n-1,z*SIDE+j)*n;
        for(let k=0;k<=SIDE;k++)heights[j*(SIDE+1)+k]=ground[offset+Math.min(n-1,x*SIDE+k)];
      }
      this.busy=true;this.pending=key(x,z);
      this.worker.postMessage({x,z,cell,heights,side:SIDE,generation:this.generation},[heights.buffer]);
      break;
    }
  }
  receive({x,z,generation,positions,data}) {
    this.busy=false;
    if(this.worker && generation===this.generation && Math.abs(x-this.cx)<=1 && Math.abs(z-this.cz)<=1){
      const geometry=new BufferGeometry();
      geometry.setAttribute('position',new BufferAttribute(positions,3));
      const tree=MeshBVH.deserialize(data,geometry);
      this.tiles.set(key(x,z),{x,z,geometry,tree});
    }
    this.request();
  }
  // Find the first base-surface crossing on a finite segment in chunk-local metres.
  crossing(x,y,z,dx,dy,dz,length) {
    if(!this.tiles.size||length<.001)return length;
    const start=this.debug?performance.now():0;
    this.count++;
    const ray=this.ray, span=this.span, h=this.half;
    const x0=Math.floor((Math.min(x,x+dx*length)-h)/span), x1=Math.floor((Math.max(x,x+dx*length)-h)/span);
    const z0=Math.floor((Math.min(z,z+dz*length)-h)/span), z1=Math.floor((Math.max(z,z+dz*length)-h)/span);
    ray.direction.set(dx,dy,dz); this.limit=length;
    for(let j=Math.max(z0,this.cz-1);j<=Math.min(z1,this.cz+1);j++)for(let i=Math.max(x0,this.cx-1);i<=Math.min(x1,this.cx+1);i++){
      const t=this.tiles.get(key(i,j));
      if(!t){this.misses++;continue;}
      ray.origin.set(x-i*span-h,y,z-j*span-h);
      t.tree.shapecast(this.callbacks);
    }
    if(this.debug){const elapsed=performance.now()-start;this.total+=elapsed;this.max=Math.max(this.max,elapsed);}
    return this.limit;
  }
  // Never stop on a removed ridge or a cut. The normal height checks still run for
  // sand and ice built above the base terrain, and while the next tile is pending.
  cameraLimit(x,y,z,dx,dy,dz,length,pad){
    if(this.strata?.visible.length){
      for(let d=.8;d<length;d+=.4){
        if(this.strata.block(x+dx*d,y+dy*d,z+dz*d,pad))return Math.max(.8,d-.4);
      }
    }
    const d=this.crossing(x,y-pad,z,dx,dy,dz,length);
    if(d<length && this.heightAt(x+dx*d,z+dz*d)+pad+.06>=y+dy*d)return Math.max(.8,d-.14);
    return length;
  }
  skim(x,y,z,X,Y,Z,pad) {
    const dx=X-x,dy=Y-y,dz=Z-z, length=Math.hypot(dx,dy,dz);
    if(length<.6)return -Infinity;
    const d=this.crossing(x,y-pad,z,dx/length,dy/length,dz/length,length);
    if(d===length && length<this.map.cell*.55)return -Infinity;
    const steps=Math.min(48,Math.max(2,Math.ceil(length/(this.map.cell*.45))));
    let rise=-Infinity;
    for(let i=1;i<steps;i++){
      const t=i/steps;
      const ground=this.heightAt(x+t*dx,z+t*dz)+pad;
      if(ground>y+t*dy)rise=Math.max(rise,ground);
    }
    return rise;
  }
  report(){
    return 'terrain collision: '+this.tiles.size+' tiles, '+this.count+' sweeps, '+this.misses+' missing tiles'+
      (this.debug?', BVH ms/frame '+(this.total/Math.max(1,this.frames)).toFixed(3)+', worst query '+this.max.toFixed(3):'');
  }
}
