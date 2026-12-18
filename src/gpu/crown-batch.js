// The 96 m spatial index remains immutable. In the transition band sort
// just the visible instances, without reordering the map or cut records.
export const CROWN_CAP = 8192;
export class CrownBatch {
  constructor(data) {
    this.buffer = new Float32Array(4*CROWN_CAP);
    this.reset(data);
  }
  reset(data) {
    this.data = data;
    this.last = new Uint8Array(data.length / 4);
    this.begin();
  }
  begin() {
    this.front = 0;
    this.back = CROWN_CAP;
  }
  add(first,count,cam,rise,limit,width,seen) {
    const src=this.data, dst=this.buffer;
    for(let i=first;i<first+count;i++) {
      const j=i*4, scale=src[j+2];
      if(scale<=0)continue;
      const x=src[j], z=src[j+1], r=width*scale+1;
      if(!seen(x-r,z-r,2*r))continue;
      const own=src[j+3], dx=cam.x-x, dz=cam.z-z;
      // Each tree has its own handoff, with a dead band for hovering.
      // Projected area stays close to the original species budget.
      const previous=this.last[i];
      const edge=limit*(.93+.14*own)+(previous===1?3:previous===2?-3:0);
      const near=dx*dx+dz*dz+rise*rise<edge*edge;
      this.last[i]=near?1:2;
      const o=4*(near?this.front++:--this.back);
      dst[o]=x; dst[o+1]=z; dst[o+2]=scale; dst[o+3]=own;
    }
  }
  upload(queue,inst,first) {
    if(this.front)queue.writeBuffer(inst,first*16,this.buffer,0,4*this.front);
    if(this.back<CROWN_CAP)queue.writeBuffer(inst,(first+this.back)*16,this.buffer,this.back*4,(CROWN_CAP-this.back)*4);
  }
}
