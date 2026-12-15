// ez-tree 1.1 has generate(), so produce the two mesh levels here. Bake only geometry.
// Keep the library's image pack and generator off the phone.
import {Texture,TextureLoader} from 'three';
export async function generateLODs() {
  const load=TextureLoader.prototype.load;
  TextureLoader.prototype.load=()=>new Texture();
  try{
    const {Tree}=await import('@dgreenheck/ez-tree');
    return [false,true].map(cold=>[false,true].map(mid=>{
      const tree=new Tree(), o=tree.options, b=o.branch;
      o.seed=cold?413:196;
      o.bark.textured=false;
      b.levels=1;
      b.children[0]=mid?5:11;
      b.length[0]=9; b.length[1]=cold?2:3;
      b.radius[0]=.34; b.radius[1]=.115;
      b.start[1]=cold?.22:.45;
      b.sections[0]=mid?4:7; b.sections[1]=mid?1:3;
      b.segments[0]=mid?4:6; b.segments[1]=3;
      o.leaves.count=mid?2:4; o.leaves.size=cold?2.4:3.1;
      tree.generate();
      const vertices=[],indices=[],colors=[];
      for(const [i,g] of [tree.branchesMesh.geometry,tree.leavesMesh.geometry].entries()){
        const a=g.attributes.position.array, start=vertices.length/3;
        // Replace the textured leaf squares by clipped silhouettes. Keep the trunk indexed.
        if(i){
          for(let k=0;k<a.length;k+=12){
            const first=vertices.length/3;
            for(let j=0;j<8;j++){
              const l=k+3*(j>>1),r=k+3*((1+(j>>1))%4),t=j%2?.74:.26;
              const y=a[l+1]*(1-t)+a[r+1]*t, taper=cold?Math.max(.22,1.35-y*.106):1;
              vertices.push((a[l]*(1-t)+a[r]*t)*taper,y,(a[l+2]*(1-t)+a[r+2]*t)*taper);
              const light=.52+y*.06;
              colors.push(...(cold?[.09*light,.19*light,.15*light]:[.24*light,.35*light,.09*light]));
              if(j>=2)indices.push(first,first+j-1,first+j);
            }
          }
          continue;
        }
        for(let k=0;k<a.length;k+=3){
          const y=a[k+1], taper=cold?Math.max(.22,1.35-y*.106):1;
          vertices.push(a[k]*taper,y,a[k+2]*taper);
          colors.push(.16,.09,.045);
        }
        for(const j of g.index.array)indices.push(j+start);
      }
      return {vertices:vertices.map(x=>+x.toFixed(3)),indices,colors:colors.map(x=>+x.toFixed(3))};
    }));
  } finally {TextureLoader.prototype.load=load;}
}
