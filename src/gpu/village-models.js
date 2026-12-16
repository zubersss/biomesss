// Preprocessed Quaternius sources. Unpack once when a world loads.
// Each corner holds three i16 positions, three signed normal bytes,
// the original material/limb, bend weight and colour slot, then u16 indices.
import { models } from './village-data.js';

export function unpackModel(name) {
  const bytes = Uint8Array.from(atob(models[name]), c => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const count = view.getUint16(0,true);
  const v = [];
  for (let i=2; i<2+count*12; i+=12) {
    v.push([view.getInt16(i,true)/6000,view.getInt16(i+2,true)/6000,view.getInt16(i+4,true)/6000,
      view.getInt8(i+6)/127,view.getInt8(i+7)/127,view.getInt8(i+8)/127,bytes[i+9],bytes[i+10]/100,bytes[i+11]]);
  }
  return {v,idx:new Uint16Array(bytes.buffer,2+count*12)};
}

export const outfits = ['MFarmer','FMedieval','MAdventurer','FAdventurer'];
export function outfitIndex(rows, o) {
  return ((rows[o+47] >>> 9) & 1) + ((rows[o+11] & 2) ? 2 : 0);
}

// Add the existing handheld pieces unchanged, including their weights.
// Separate index ranges let the game draw only the outfits actually in view.
export function dressPeople(props, people) {
  const m = { v:[], idx:[], ranges:[] };
  const accessories = [];
  for (let i=0; i<props.idx.length; i+=3) {
    const part = props.v[props.idx[i]*8+6];
    if (part >= 10 && (part < 17 || part > 19)) accessories.push(props.idx[i],props.idx[i+1],props.idx[i+2]);
  }
  const propMap = new Map();
  const handheld = accessories.map(id => {
    if (!propMap.has(id)) {
      propMap.set(id,m.v.length/8);
      m.v.push(...props.v.slice(id*8,id*8+8));
    }
    return propMap.get(id);
  });
  for (let i=0; i<outfits.length; i++) {
    const mesh = people ? people[i] : unpackModel(outfits[i]), start=m.idx.length, base=m.v.length/8;
    if (people) {
      for (const f of mesh.v) m.v.push(f);
    } else {
      for (const [x,y,z,nx,ny,nz,part,w,material] of mesh.v) m.v.push(x,y,z,nx,ny,nz,part+32*material,w);
    }
    for (const id of mesh.idx) m.idx.push(base+id);
    m.idx.push(...handheld);
    m.ranges.push({start,count:m.idx.length-start});
  }
  return m;
}

// Fit the art to each biome's existing shadow and collision dimensions.
// Name, trunk part, height, crown radius, side lean. Trunk indices come first.
const species = {
  oak:['CommonTree_1',24,14,6.2], birch:['BirchTree_3',22,13,3.8],
  broadleaf:['CommonTree_3',10,15,5.6], kapok:['CommonTree_1',12,29,10.2],
  pine:['PineTree_1',4,11,3.5], douglas:['PineTree_3',18,19,4.9],
  ponderosa:['PineTree_3',26,15,4.2], larch:['PineTree_1',20,13,3.4],
  palm:['PalmTree_1',0,10,4.5], leanpalm:['PalmTree_1',28,9,4.3,2.7],
  junglepalm:['PalmTree_1',30,12,4.5], thorn:['CommonTree_1',6,7,4.6],
  bush:['Bush_1',32,1.32,1.12], shrub:['Bush_1',9,1.0,0.77],
  woodfern:['Plant_1',33,0.66,0.72], aloe:['Plant_1',2,0.78,0.62],
};
export function plantModel(name) {
  const spec = species[name];
  if (!spec) return null;
  const [source,part,height,radius,lean=0] = spec;
  const {v,idx} = unpackModel(source);
  let top=0, wide=0;
  for (const [x,y,z] of v) { top=Math.max(top,y); wide=Math.max(wide,Math.hypot(x,z)); }
  const sy=height/top, sx=radius/wide, out=[];
  for (const [x,y,z,nx,ny,nz,group] of v) {
    const t=Math.max(0,y/top);
    const wind=group ? t*(0.64+0.36*t) : t*t*0.58;
    const slot=part+(group && height>2 ? 1 : 0);
    const tone=group===2 ? 0.27 : group ? 0.38+0.53*t : 0.39;
    const len=Math.hypot(nx/sx,ny/sy,nz/sx)||1;
    out.push(x*sx+lean*t,y*sy,z*sx,nx/(sx*len),ny/(sy*len),nz/(sx*len),wind,slot+tone,-1,0);
  }
  let trunk=0;
  while (trunk<idx.length && v[idx[trunk]][6]===0) trunk++;
  return {v:out,idx,trunk};
}

export function meadowModel(m, grass) {
  const {v,idx} = unpackModel(grass ? 'Grass_Short':'Flowers');
  // Centres of the three yellow discs in the source mesh. The shader
  // expects petals as offsets around each centre so it can close the cup.
  const centres=[[-.016,.717,-.030],[-.155,.538,-.374],[-.239,.637,-.079]];
  for (const [x,y,z,nx,ny,nz,group] of v) {
    if (grass) {
      const t=Math.max(0,y*1.45);
      m.vert(x*1.52,t,z*1.52,Math.sign(nx),0,0,0,0,Math.floor(x*11+z*4),Math.min(1,t*1.7));
    } else {
      const petal=group===3, centre=group===4;
      const t=Math.max(0,y/0.82);
      // Keep each flower's petals on its original stem under wind and frost.
      if (!petal && !centre) {
        m.vert((x+0.115)*0.61,t,(z+0.195)*0.61,0,0,0,0,0,0,0.4+0.6*t);
        continue;
      }
      let best=Infinity, disc=0;
      for (let i=0; i<centres.length; i++) {
        const [a,b,c]=centres[i], d=(x-a)**2+(y-b)**2+(z-c)**2;
        if (d < best) { best=d; disc=i; }
      }
      const [a,b,c]=centres[disc];
      m.vert((a+0.115)*0.61,b/0.82,(c+0.195)*0.61,(x-a)*7.5,(y-b)*5,(z-c)*7.5,
        petal ? 1 : 2,0.17+disc*0.29,0,0.4+0.6*t);
    }
  }
  for (const i of idx) m.idx.push(i);
  return m;
}
