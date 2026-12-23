// Adapted from Quaternius Stylized Nature MegaKit. See tools/aaa/prepare-fields.mjs.
import shapes from './meadow-shapes.json' with {type:'json'};
import { sward, breeze, meadowLight, meadowTone, clearLight, crispGround } from '../core/mobile.js';

// Bake the same light-facing normals for phone and desktop meadows.
const bladeNormals = meadowTone || (clearLight && breeze);

// The stem joint is shared with the blade. Store across, rise and
// distance along the rib in the three free leaf attributes. The same
// joint bends every corner, including the leaf tip.
export function stemLeaves(m,detail,sunflower) {
  if(detail===2)return;
  const n=sunflower ? (detail?3:5) : (detail?1:3);
  for(let i=0;i<n;i++){
    const a=.42+i*2.399963, dx=Math.cos(a),dz=Math.sin(a);
    const t=(sunflower ? .25:.26)+i*(sunflower ? .134:.184);
    const len=(sunflower ? .61:.34)*(1-.081*i);
    const point=(along,across,rise)=>{
      const width=len*across*(sunflower ? .37:.24);
      return m.vert(dx*along*len-dz*width,t,dz*along*len+dx*width,
        across,rise*len,along,3,detail,0,.3+.7*along);
    };
    const root=point(0,0,0),end=point(1,0,-.11+.052*(i%3));
    const l=point(.44,-1,.09),mid=point(.42,0,.22),r=point(.43,1,.105);
    m.tri(root,l,mid);m.tri(root,mid,r);
    if(detail){m.tri(l,end,mid);m.tri(mid,end,r);continue;}
    const left=point(.72,-.64,.014),right=point(.71,.68,.036),ridge=point(.72,0,.106);
    m.tri(l,left,mid);m.tri(left,ridge,mid);m.tri(mid,ridge,r);m.tri(ridge,right,r);
    m.tri(left,end,ridge);m.tri(ridge,end,right);
  }
}

// Two-sided ribbons share a single winding. Spend the old reversed faces
// on a second layer of wispy stems. Only the close mesh needs seed awns.
export function fieldBlades(m,level,wild=false) {
  const ribbons=breeze && wild;
  // The seed head of a grass stalk: a slim ear about a quarter as long as its blade, its grains drawn by the shader
  // (bladeSurface). Until build 1240 the same two triangles made a lozenge as wide as it was tall, which stood in the
  // tall grass as pale yellow plates.
  // It grows from the blade's own tip, so no gust can part them.
  const ear=(point,tip,x,z)=>{
    const end=point(x,z,1.29,.16,0,1);
    m.tri(tip,point(x,z,1.09,-.27,-1,1),end);
    m.tri(tip,point(x,z,1.11,.29,1,1),end);
  };
  const count=(wild ? [15,10,6] : [18,10,4])[level], curved=(wild ? (ribbons?[7,3,0]:[8,3,0]) : [10,4,0])[level];
  for(let i=0;i<count;i++) {
    const layout=i%2 ? shapes.thin : shapes.tall;
    const [x,z,mx,mz,tx,tz,h,az]=layout[(i*5)%layout.length];
    const width=(breeze && wild ? [.033,.041,.052] : sward && wild ? [.029,.038,.052] : wild ? [.024,.032,.043] : [.023,.036,.077])[level]*(i%2 ? .84 : 1.10);
    // Derive normals before scaling by the LOD width, so retained
    // tips carry identical directions when their mesh switches.
    const nx=Math.cos(az*.001),nz=Math.sin(az*.001);
    const u=nx*width,v=nz*width;
    const height=breeze && wild ? .33+h*.00072 : sward && wild ? .28+h*.00086 : .23+h*.00082;
    // A gentle twist along the rib lets light catch both edges in
    // a gust. Only the shoulders move, leaving the root and tip shared.
    const twist=meadowLight && ribbons ? .78*Math.sin(i*2.4+.7) : 0;
    const point=(a,b,t,w,s,seed=0)=>{
      const skew=twist*t*w;
      // The horizontal normal follows the blade's twist. Store it in
      // the unused head depth and petal order once at mesh creation.
      const turn=twist*t;
      const inv=bladeNormals ? 1/Math.sqrt(1+turn*turn) : 0;
      return m.vert(a*.00136+u*w-v*skew,t*height,b*.00136+v*w+u*skew,
        s,seed,(-nz-nx*turn)*inv,0,(nx-nz*turn)*inv,i,t);
    };
    const a=point(x,z,0,-1,-1), b=point(x,z,0,1,1);
    if(i<curved) {
      if(ribbons && !level && i<2){
        // Trade one seed head and two low folds for an extra segment
        // on the longest blades. Every LOD retains the same tip.
        const c=point(.3*x+.7*mx,.3*z+.7*mz,.37,-.88,-1);
        const d=point(.3*x+.7*mx,.3*z+.7*mz,.37,.88,1);
        const e=point(.64*mx+.36*tx,.64*mz+.36*tz,.72,-.51,-1);
        const f=point(.64*mx+.36*tx,.64*mz+.36*tz,.72,.51,1);
        const tip=point(tx,tz,1,0,0);
        m.tri(a,b,d);m.tri(a,d,c);m.tri(c,d,f);m.tri(c,f,e);m.tri(e,f,tip);
        if(!i){
          if(crispGround){ear(point,tip,tx,tz);continue;}
          const end=point(tx,tz,1.108,.26,0,1);
          m.tri(tip,point(tx,tz,1.052,-.57,-1,1),end);
          m.tri(tip,point(tx,tz,1.050,.65,1,1),end);
        }
        continue;
      }
      const c=point(mx,mz,.54,-.72,-1),d=point(mx,mz,.54,.72,1);
      const top=point(tx,tz,1,0,0);
      m.tri(a,b,d);m.tri(a,d,c);m.tri(c,d,top);
      if(!level && (i===0 || i===7)) {
        if(crispGround){ear(point,top,tx,tz);continue;}
        const p=point(tx,tz,.97,0,0,1), end=point(tx,tz,1.16,.45,0,1);
        m.tri(p,point(tx,tz,1.055,-.66,-1,1),end);
        m.tri(p,point(tx,tz,1.065,.85,1,1),end);
      }
    } else m.tri(a,b,point(tx,tz,1,0,0));
  }
  return m;
}

// Distant tufts occupy more ground, but a blade is still a blade. Keep
// their widths independent of how many the governor can afford. The
// painted surface supplies the missing coverage between narrow silhouettes.
export function fieldSpray(m,level,outer,wild=false) {
  const count=(outer ? [8,6,4] : [14,11,9])[level];
  const spread=outer ? 1.86 : .61;
  const width=sward && wild ? (outer ? .105:.058) : outer ? .073 : wild ? .048 : .035;
  for(let i=0;i<count;i++) {
    // A fixed sequence keeps the first blades when the level changes.
    const a=i*2.399963+.61, rad=spread*Math.sqrt(((i*7+3)%17+.45)/17);
    const x=Math.cos(a)*rad,z=Math.sin(a)*rad;
    const u=Math.cos(1.18+a),v=Math.sin(1.18+a);
    const source=(i%2 ? shapes.thin : shapes.tall)[i];
    const height=(sward && wild ? .46 : .36)+.62*source[6]*.001;
    const w=width*(.85+.09*(i%4));
    const vert=(ox,t,oz,across)=>m.vert(ox,t,oz,across,0,bladeNormals?-v:0,0,bladeNormals?u:1,i,t);
    m.tri(vert(x-w*u,0,z-w*v,-1), vert(x+w*u,0,z+w*v,1),
      vert(x+.001*(source[4]-source[0]),height,z+.001*(source[5]-source[1]),0));
  }
  return m;
}

// Five groups of three facets. Shared rim positions need separate indices
// between groups so blowing away one petal never stretches its neighbours.
export function fieldCup(m,x,z,h,f) {
  const p=shapes.cup;
  for(let j=0;j<5;j++) {
    const order=(j*3%5)*.19+.04;
    const root=m.vert(x,h,z,0,0,0,1,order,f,.05);
    let last;
    for(let i=0;i<=3;i++) {
      const k=(j*9 + i*3) % p.length;
      const r=i===0||i===3 ? .82:1;
      const rim=m.vert(x,h,z,p[k]*.0033*r,p[k+1]*.00165*r,p[k+2]*.0033*r,1,order,f,r);
      if(i) m.tri(root,last,rim);
      last=rim;
    }
  }
}

// Each ray comes away as a unit. The base tucks behind the seed disc.
// Slightly overlapping shoulders and successive rings of different length
// keep the sunlit petals readable head-on as well as from above.
export function fieldRays(m, sunflower, detail) {
  const count=(sunflower ? [19,10,6] : [15,8,5])[detail];
  const width=Math.PI/count, core=sunflower ? .43 : .25;
  for(let i=0;i<count;i++) {
    const a=i*2*width, stagger=i%2, drop=(i*.61803399+.08)%1;
    const curl=Math.sin(i*2.29)*.062;
    const at=(u,r,h,t)=>m.vert(0,1,0,Math.cos(a+u*width)*r,h,Math.sin(a+u*width)*r,1,drop,0,t);
    const foot=at(0,core*.79,-.018,.06);
    const tip=1.08-stagger*.12+curl;
    if(detail>0) {
      m.tri(foot,at(-1.08,tip,.018+curl,.95),at(1.08,tip,.065+curl,.86));
    } else if(meadowLight && breeze) {
      // Stagger two whorls, folding alternate petals to opposite sides
      // of the midrib. Keep the projected area of the simpler rays.
      const lift=.085+.065*stagger+curl, sign=stagger ? -1 : 1;
      const left=at(-1.30,.70,lift-.048*sign,.65);
      const right=at(1.30,.72,lift+.048*sign,.69);
      const shoulder=at(-.75,.94*tip,lift-.065,.90);
      const end=at(.17,tip,curl-.10+.11*stagger,1);
      m.tri(foot,left,right);m.tri(left,shoulder,right);m.tri(shoulder,end,right);
    } else {
      const rise=.046+curl+.048*stagger;
      const l=at(-1.35,.69,rise,.59), r=at(1.38,.71,rise+.043,.72);
      const end=at(.15,tip,curl-.074+.09*stagger,1);
      const shoulder=at(-.74,tip*.92,curl-.01+.08*stagger,.86);
      m.tri(foot,l,r);m.tri(l,shoulder,r);m.tri(shoulder,end,r);
    }
  }
}

// The down is grouped into radial fans so a half-stripped puffball
// breaks into irregular tufts instead of just shrinking in diameter.
export function down(m) {
  for(let i=0;i<34;i++) {
    const a=i*2.39996,y=(i+.5)/17-1,s=Math.sqrt(1-y*y);
    const x=s*Math.cos(a),z=s*Math.sin(a),order=(i*.381966+.09)%1;
    const point=(r,w,t)=>m.vert(0,1,0,r*x-w*Math.sin(a),r*y,r*z+w*Math.cos(a),1,order,0,t);
    m.tri(point(.64,0,.23),point(.99,-.11,.91),point(1.035,.10,1));
  }
}
