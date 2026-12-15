import * as T from 'three';
import {pilot} from '../core/mobile.js';
import {TravellerMotion,TRAVELLER_FLOATS,PALETTE_OFFSET} from '../game/traveller.js';

export function avatar(scene,asset){
  if(!asset){
    const body=new T.Mesh(new T.CapsuleGeometry(.29,1.1,4,8),new T.MeshLambertMaterial({color:0xe5e0d5}));
    scene.add(body);return (dt,p)=>body.position.set(p.x,p.y+.84,p.z);
  }
  const {bytes,meta}=asset,m=meta.lod[1],n=m.vertices,geo=new T.BufferGeometry();
  const data=new DataView(bytes,4096+m.v);
  function attribute(name,size,off,stride,read,scale=1){
    const a=new Float32Array(size*n);
    for(let i=0;i<n;i++)for(let j=0;j<size;j++)a[i*size+j]=data[read](32*i+off+j*stride,true)/scale;
    geo.setAttribute(name,new T.BufferAttribute(a,size));
  }
  attribute('position',3,0,4,'getFloat32');
  attribute('normal',3,12,1,'getInt8',127);
  attribute('uv',2,20,2,'getUint16',65535);
  attribute('joint',4,24,1,'getUint8');
  attribute('weight',4,28,1,'getUint8',255);
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes,4096+m.i,m.indices),1));
  const {size,offset}=meta.textures[0];
  const tex=new T.DataTexture(new Uint8Array(bytes,4096+offset,size*size*4),size,size);
  tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  const motion=new TravellerMotion(meta,bytes,4096), u=new Float32Array(TRAVELLER_FLOATS);
  const fu=new Float32Array(32),world={};
  const mat=new T.ShaderMaterial({
    uniforms:{bones:{value:u.subarray(PALETTE_OFFSET)},albedo:{value:tex}},
    vertexShader:`
      attribute vec4 joint,weight;
      uniform mat4 bones[24];
      varying vec2 coord;varying float light;
      void main(){
        ivec4 j=ivec4(joint);
        mat4 skin=bones[j.x]*weight.x+bones[j.y]*weight.y+bones[j.z]*weight.z+bones[j.w]*weight.w;
        coord=uv;
        vec3 n=normalize(mat3(modelMatrix*skin)*normal);
        light=.54+.65*max(0.,dot(n,vec3(.41,.83,.37)));
        gl_Position=projectionMatrix*modelViewMatrix*skin*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D albedo;
      varying vec2 coord; varying float light;
      void main(){
        gl_FragColor=vec4(texture2D(albedo,coord${pilot?',-0.38':''}).rgb*light,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const body=new T.Mesh(geo,mat);body.frustumCulled=false;
  scene.add(body);
  return (dt,p,c)=>{
    fu[17]=+p.fast;motion.step(dt,p,fu,world,c,u);
    body.position.set(p.x,p.y,p.z);body.rotation.y=-p.yaw;
  };
}
