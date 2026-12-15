// One oak bough in the existing albedo / normal / coverage atlas. Built on
// load, before coverage-preserving mip generation. A spray has side shoots
// with overlapping fans of leaves and gaps between the tips.
export function oakSpray(size) {
  const color=new Uint8ClampedArray(size*size*4);
  const normal=new Uint8ClampedArray(color.length);
  const mask=new Uint8ClampedArray(color.length);
  let state=0x42a19;
  const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  function leaf(x,y,angle,radius,aspect,light,twig=false){
    const cs=Math.cos(angle),sn=Math.sin(angle);
    const r=radius*size,cx=x*size,cy=y*size;
    const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(size,Math.ceil(cx+r));
    const y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(size,Math.ceil(cy+r));
    const tint=rnd(),sway=(rnd()-.5)*.62;
    const red=twig?91:76+34*tint,green=twig?68:112+21*tint,blue=twig?47:39+15*tint;
    for(let b=y0;b<y1;b++)for(let a=x0;a<x1;a++){
      const dx=a+.5-cx,dy=b+.5-cy;
      const u=(cs*dx+sn*dy)/r,v=(-sn*dx+cs*dy)/(r*aspect);
      const d=u*u+v*v;
      if(d>1)continue;
      const i=4*(b*size+a);
      const tone=light*(.90+.13*u+.10*(1-d)+.1*(Math.abs(v)<.09));
      color[i]=red*tone;color[i+1]=green*tone;color[i+2]=blue*tone;color[i+3]=255;
      normal[i]=128+88*(cs*u*.43-sn*(v*.67+sway));
      normal[i+1]=128+88*(sn*u*.43+cs*(v*.67+sway));
      normal[i+2]=Math.min(255,92+118*light);normal[i+3]=255;
      mask[i]=255;mask[i+1]=twig?0:136+63*tint;mask[i+3]=255;
    }
  }
  function twig(x,y,u,v,thickness){
    const r=Math.hypot(u-x,v-y)*.56;
    leaf((x+u)*.5,(y+v)*.5,Math.atan2(v-y,u-x),r,thickness/r,.82,true);
  }
  twig(.5,1,.485,.16,.012);
  // Draw shaded interior shoots first. The gaps and tone survive the
  // reduction to a few pixels on screen, without a second detail map.
  for(let layer=0;layer<3;layer++)for(let j=0;j<13;j++){
    const k=(j+.35)/13;
    const side=(j+layer)%2===0?-1:1;
    const bx=.50-.015*k,by=.94-k*.69;
    const span=(.21+.17*Math.sin(k*3.45))*(.82+.18*rnd())*(1-layer*.12);
    const ex=bx+side*span,ey=by-.13-rnd()*.13;
    twig(bx,by,ex,ey,.004);
    for(let group=0;group<6;group++){
      const t=.12+group*.16;
      const cx=bx+(ex-bx)*t+(rnd()-.5)*.06;
      const cy=by+(ey-by)*t+(rnd()-.5)*.12;
      const light=.48+layer*.17+t*.15+rnd()*.22;
      const n=17+Math.floor(12*rnd());
      for(let j=0;j<n;j++){
        const a=rnd()*Math.PI*2,r=.066*Math.sqrt(rnd());
        leaf(cx+Math.cos(a)*r,cy+Math.sin(a)*r,a+.9*rnd(),.012+.019*rnd(),.42+.21*rnd(),light*(.70+.55*rnd()));
      }
    }
  }
  return [color,normal,mask];
}
