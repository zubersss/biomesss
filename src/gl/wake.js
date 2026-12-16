// WebGL exploration uses the two density maps for loose powder and spray.
// They share one atlas and an instanced draw. No float targets or depth copy.
import * as T from 'three';
import {WindWake,STRIDE} from '../core/wake.js';
import {fluidUrl,fluidSlices} from '../core/fluid.js';

async function opacityAtlas(signal){
  const response=await fetch(fluidUrl,{signal});
  if(!response.ok)throw Error('fluid pack unavailable');
  const layers=fluidSlices(new Uint8Array(await response.arrayBuffer()));
  if(!layers)throw Error('invalid fluid pack');
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=1024;
  const ctx=canvas.getContext('2d');
  for(let layer=0;layer<2;layer++){
    const image=await createImageBitmap(new Blob([layers[5+2*layer]],{type:'image/webp'}),
      {resizeWidth:512,resizeHeight:512,resizeQuality:'high'});
    ctx.drawImage(image,0,512*layer);
    image.close();
  }
  const atlas=new T.CanvasTexture(canvas);
  atlas.flipY=false;
  return atlas;
}

export function flightWake(scene,map){
  const abort=new AbortController(),pool=new WindWake(map);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setIndex([0,1,2,2,1,3]);
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  const batch=new T.InstancedInterleavedBuffer(pool.data.subarray(4),STRIDE);
  batch.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('centre',new T.InterleavedBufferAttribute(batch,4,0));
  geometry.setAttribute('motion',new T.InterleavedBufferAttribute(batch,4,4));
  geometry.setAttribute('tip',new T.InterleavedBufferAttribute(batch,4,8));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{atlas:{value:null},powder:{value:new T.Color(pool.snow?0xc5dbfc:0xd69b5a)}},
    vertexShader:`
      attribute vec4 centre,motion,tip;
      uniform vec3 powder;
      varying vec4 tint;
      varying vec2 coord,corner;
      varying float trail;
      void main(){
        vec4 eye=modelViewMatrix*vec4(centre.xyz,1.);
        float depth=-eye.z;
        bool mist=motion.w==1.||motion.w==2.;
        float radius=min(centre.w,max(0.,depth)*.17);
        vec2 q=position.xy;
        q.y*=motion.w==0.?.53:.90;
        vec2 axis=vec2(cos(motion.y),sin(motion.y));
        eye.xy+=radius*mat2(axis,vec2(-axis.y,axis.x))*q;
        gl_Position=projectionMatrix*eye;
        coord=position.xy*vec2(motion.y<0.?-.5:.5,-.5)+.5;
        float frame=floor(min(63.,motion.x*64.));
        corner=vec2(mod(frame,8.),floor(frame/8.)+(mist?8.:0.));
        tint=vec4(mist?vec3(.75,.89,1.):powder,motion.z*smoothstep(.85,4.,depth));
        trail=motion.w==1.?1.:0.;
        if(trail>0.){
          if(powder.b>powder.r)tint.rgb=vec3(.24,.55,.88);
          vec4 front=modelViewMatrix*vec4(tip.xyz,1.);
          vec4 tail=modelViewMatrix*vec4(centre.xyz,1.);
          tail=mix(tail,front,clamp((1.+tail.z)/max(.001,tail.z-front.z),0.,1.));
          front=mix(front,tail,clamp((1.+front.z)/max(.001,front.z-tail.z),0.,1.));
          vec2 axis=front.xy/max(.1,-front.z)-tail.xy/max(.1,-tail.z);
          vec2 normal=vec2(-axis.y,axis.x)*inversesqrt(max(.00001,dot(axis,axis)));
          eye=mix(tail,front,.5+.5*position.y);
          float age=mix(motion.x,tip.w,.5+.5*position.y);
          eye.xy+=normal*position.x*min(centre.w*(.38+.62*smoothstep(0.,.24,age)),max(0.,-eye.z)*.067);
          gl_Position=projectionMatrix*eye;
          coord=vec2(.5+.5*position.x,.32+age*.55);
          tint.a=motion.z*smoothstep(1.,3.8,-eye.z)*smoothstep(0.,.06,age)*(1.-smoothstep(.48,1.,age));
        }
      }
    `,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec4 tint;
      varying vec2 coord,corner;
      varying float trail;
      void main(){
        vec2 st=(corner+clamp(coord,.032,.968))/vec2(8.,16.);
        float lod=clamp(log2(max(1.,64.*max(fwidth(coord.x),fwidth(coord.y)))),0.,2.);
        float a=textureLod(atlas,st,lod).r;
        vec2 edge=abs(coord-.5);
        gl_FragColor=vec4(tint.rgb,tint.a*a*(1.-smoothstep(.005,.165,dot(edge,edge)))*.69);
        if(trail>0.){
          float falloff=max(0.,1.-4.*edge.x*edge.x);
          gl_FragColor.a=tint.a*falloff*falloff*(.62+.38*a);
          gl_FragColor.rgb+=vec3(.35*(1.-smoothstep(0.,.125,edge.x)));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const cloud=new T.Mesh(geometry,material);
  cloud.visible=false;
  geometry.boundingSphere=new T.Sphere();
  scene.add(cloud);
  opacityAtlas(abort.signal).then(texture=>{
    if(abort.signal.aborted)texture.dispose();
    else material.uniforms.atlas.value=texture;
  }).catch(err=>{if(!abort.signal.aborted)console.warn('Wake unavailable',err.message);});
  return {
    update(dt,p,wind,wet,scale){
      if(!material.uniforms.atlas.value)return;
      geometry.instanceCount=pool.update(dt,p,wind,wet,scale,null,null,null);
      cloud.visible=geometry.instanceCount>0;
      if(cloud.visible){
        const sphere=geometry.boundingSphere;
        sphere.center.set(p.x,p.y,p.z);
        let far=0;
        for(let j=4;j<4+STRIDE*pool.count;j+=STRIDE){
          const u=pool.data;
          far=Math.max(far,Math.hypot(p.x-u[j],p.y-u[j+1],p.z-u[j+2])+u[j+3]*1.42);
        }
        sphere.radius=far;
        batch.needsUpdate=true;
      }
    },
    dispose(){
      abort.abort();
      scene.remove(cloud);
      material.uniforms.atlas.value?.dispose();
      geometry.dispose();material.dispose();
    }
  };
}
