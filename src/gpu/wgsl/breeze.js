import { breeze, meadowLight, meadowAir, meadowTone, fieldTexture, meadowReach } from '../../core/mobile.js';
import { meadowProfile } from '../../game/meadow-profile.js';

export const fieldLight = meadowLight && breeze;

// Bake the four interval slopes into the shader. A saturated ramp per
// interval lets the compiler fold flat calibration channels into constants.
function profileChannel(index) {
  const delta=meadowProfile.slice(1).map((r,i)=>(r[index]-meadowProfile[i][index]).toFixed(6));
  return `${meadowProfile[0][index].toFixed(6)}+dot(intervals,vec4f(${delta.join(',')}))`;
}

// px spans both ground axes. At flight height a pixel can span an entire
// stand. Keep the roots fixed using the two mip chains already sampled by
// the terrain. Only the light travelling over their tips moves with wind.
const distantGrass=/* wgsl */`
        let reach=smoothstep(.18,.60,px)*(1.-smoothstep(8.,19.,px))*thickness*(1.-.76*lay);
        if(reach>0.){
          // Tufts merge into patches of about five and ten metres. Their
          // contours vary with the wider root bed, breaking up repeated tiles.
          let opening=mix(nMid.a,nFar.b,.23+.51*meadowDistance);
          let stand=smoothstep(.24,.76,opening+.22*(nFar.a-.5)+.13*(rootBed-.5));
          // A cooler lee and a sun-facing shoulder. The broad front is
          // already moving with the actual wind that bends nearby stems.
          let shoulderLight=clamp(.46+.36*front.y*(1.-smoothstep(4.,9.,px))+.36*(stand-.5),0.,1.);
          let folded=shoulderLight*ridge;
          let goldTip=mix(tip,vec3f(.68,.54,.18),.16*strawBed);
          let rooted=gc*(vec3f(1.)+(stand-.48)*vec3f(.39,.31,.19));
          let detailed=mix(rooted,goldTip*(.63+.37*slopeLight),folded*(.22+.25*stand));
          let base=mix(green,tip,(.085+.16*ridge)*thickness)*(.72+.28*slopeLight);
          let intervals=clamp(vec4f(px)*vec4f(2.,1.,.5,.25)-vec4f(1.),vec4f(0.),vec4f(1.));
          let fit=vec2f(${profileChannel(0)},${profileChannel(1)});
          let tinted=max(vec3f(0.),fit.x*(base+fit.y*(detailed-base)));
          gc=mix(gc,tinted,reach);
        }`;

// Use identical pigment and gust thresholds on the actual blade and the
// cover left at its feet. This also keeps the outer ring a match in flight.
const oatTip = meadowTone ?
  'mix(select(vec3f(.358,.549,.069),vec3f(.228,.434,.105),F.grass[0].w>0.),select(vec3f(.78,.596,.166),vec3f(.694,.51,.153),F.grass[0].w>0.),dry)' :
  'mix(vec3f(.358,.549,.069),vec3f(.78,.596,.166),dry)';
const crest = lean => `smoothstep(.12,.51,length(${lean}))`;

// One moving wind field for the flower stems, the three grass meshes and
// the meadow on the terrain. q and drift are both in world metres.
export const fieldWind = /* wgsl */`
fn movingFront(p:vec2f) -> vec2f {
  // Offset the shoulders of each gust along its length. A second,
  // shorter wave catches the first one as it crosses the slope.
  let fold=sin(dot(p,vec2f(.054,.151)))+.54*sin(dot(p,vec2f(.117,-.068)));
  let broad=sin(dot(p,vec2f(.145,.041))+.94*fold);
  let curl=sin(dot(p,vec2f(.314,.116))-.57*fold+.72*broad);
  let crest=.5+.34*broad+.16*curl;
  return vec2f(crest, .66*curl-.32*fold);
}
fn meadowFront(p:vec2f) -> f32 { return movingFront(p).x; }
fn bendInFront(wave:vec2f, wnd:vec2f) -> vec2f {
  let sp=length(wnd);
  let fwd=wnd/max(sp,.01);
  let crosswind=vec2f(-fwd.y,fwd.x);
  let breeze=(1.-exp(-sp*.082))*(.245+1.42*wave.x);
  // A strong local brush or vortex takes control of the entire bend.
  let pressure=smoothstep(7.,22.,sp);
  let bend=min(.985,mix(breeze,.88+.068*wave.y,pressure));
  return bend*(fwd+crosswind*(.29*wave.y*(1.-pressure)));
}
fn meadowLean(q:vec2f, wnd:vec2f, drift:vec2f) -> vec2f {
  return bendInFront(movingFront(q-drift),wnd);
}`;

// Keep the crease fixed to the root. Curve the middle less than the tip
// and shorten the projected height as a blade reaches out. Powers blend
// to the laid pose in the caller, preserving the stored recovery time.
export const bladeBend = /* wgsl */`
  if(kind==4){
    let arc=clamp(t,0.,1.2);
    let sweep=arc*(.20+.80*arc);
    let motion=1.-clamp(i2.x,0.,1.);
    let windLean=lean*(.92+.13*r2);
    side=windLean*hgt*sweep;
    y=hgt*arc*(1.-.47*l2*arc*arc);
    // The last few centimetres trail the main curve. No motion at t=0.
    side+=vec2f(-lean.y,lean.x)*(motion*flex*.054*sweep*arc*hgt);
  }`;

// The dry fraction, shadow at the base and the moving light at the
// tips are shared across blades in a tuft. Lower contrast as their
// projected width falls below a pixel, before the terrain takes over.
export const bladeColour = /* wgsl */`
    let straw=i3.x;
    let crest=${crest('i1.xy')};
    let farBlade=smoothstep(.009,.080,distance(i0.xyz,F.cam.xyz)*F.misc.w);
    let dry=straw*(.62+.38*straw);
    let base=mix(F.grass[0].rgb,F.grass[1].rgb,dry);
    let stem=mix(base*vec3f(.37,.50,.72),base*vec3f(1.26,1.44,.96),smoothstep(.01,.91,t));
    let tip=${fieldLight ? oatTip : 'mix(vec3f(.401,.595,.064),vec3f(.85,.636,.181),dry)'};
    let shoulder=smoothstep(.44,1.04,t);
    let band=crest*(.70+.30*i3.y);
    ${fieldTexture ? `// The waxy upper third catches the sky. Let overlapping
    // leaves share the crest while the shaded undersides stay cool.
    let opening=band*shoulder;
    let sunTip=mix(tip,vec3f(.67,.59,.19),(.11+.17*straw)*opening);
    let lit=mix(stem*vec3f(.92,.98,1.10),sunTip,(.098+.87*band)*shoulder);` :
    'let lit=mix(stem,tip,(.065+.80*band)*shoulder);'}
    let tuft=mix(base,tip,${fieldLight ? '.085+.40*band' : '.10+.30*band'});
    c=mix(lit*(.88+.19*r2+.06*r),tuft,farBlade*.84);
    c*=.78+.43*crest;
    c=mix(c,mix(tip,vec3f(.79,.605,.21),.46),hl0.y*(.39+.38*straw)*(1.-farBlade));
`;

export const bladeSurface = /* wgsl */`
    // Only resolved blades carry a midrib. A glint belongs to the warm
    // side of the leaf and dies down towards the root.
    let x=abs(v.uv.x);
    let t=v.uv.y;
    let keel=1.-smoothstep(.02,.34,x);
    let tipLight=smoothstep(.52,1.02,t);
    ${fieldLight ? `// A folded blade has a lighter and darker flank. Keep the fold
    // on its own side as the grass turns, then filter to the mean.
    let shade=1.+v.uv.w*(.108*keel-.12*x*x+.069*tipLight+.085*v.uv.x);` :
    'let shade=1.+v.uv.w*(.075*keel-.115*x*x+.064*tipLight);'}
    ${fieldTexture ? `// Taper the vein into the tip. Apply detail only where
    // the blade has width on screen, leaving atmospheric light alone.
    let vein=1.-smoothstep(.04,.21,abs(x-.54+.09*t));
    let rib=v.uv.w*(1.-tipLight)*(.09*keel-.067*vein);
    return vec4f(v.color*(shade+rib)+v.airA,1.);` :
    'return vec4f(v.color*shade+v.airA,1.);'}`;

// Keep the same band of light on the soil between blades and in flight.
// Use the existing filtered material samples. The one close comb sample
// follows the lean and fades before reaching the distant shader.
export const fieldSurface = /* wgsl */`
      let windSpeed=length(wnd);
      let nearWave=${fieldLight ? crest('.90*fieldLean') : 'smoothstep(.133,.567,length(fieldLean))'};
      var wave=nearWave;
      if(px>.85){
        ${meadowReach?`// Remove the short curl as pixels grow. The .16 curl
        // term in front.x cancels against .66 in front.y, preserving
        // the longer wave without another trigonometric evaluation.
        let broad=(front.x-(.16/.66)*front.y*smoothstep(4.,9.,px))*smoothstep(.2,5.5,windSpeed);`:
        `let broad=${meadowAir?'front.x':'meadowFront(gw-F.drift.xy)'}*smoothstep(.2,5.5,windSpeed);`}
        wave=mix(nearWave,broad,smoothstep(.85,1.7,px));
      }
      let meadowDistance=smoothstep(.38,2.7,px);
      let lay=min(1.,length(lodged));
      gustK=wave*(1.-smoothstep(3.0,15.0,px));
      let coverage=smoothstep(.02,.12,gk)*(.2+.8*alive)*(1.-rockAmt*(1.-grown))*
        (1.-sandCover*(1.-grown))*(1.-smoothstep(.7,1.3,slope))*(1.-smoothstep(1.5,3.,abs(E.y)));
      if(bare && coverage>.001) {
        ${fieldLight ? `// Mirror the wetness and dryness of the grass compute shader.
        // nMid supplies filtered short-scale variation in place of the
        // random per-stem term, so the pattern stays fixed while flying.
        let drySoil=clamp(.42+(flNoise(gw/173.,57u)-.5)*.7+(flNoise(gw/31.,55u)-.5)*.30+
          (nMid.g-.5)*.12+clamp(hollow*.08,-.25,.25)+farDry,0.,1.);
        let growth=mix(drySoil,.12,.85*ovg);
        let straw=clamp(growth*growth*1.18+.05-.18*wet,0.,1.);
        let dry=straw*(.62+.38*straw);
        let green=mix(F.grass[0].rgb,F.grass[1].rgb,dry);
        let tip=${oatTip};
        let thickness=smoothstep(.06,.56,gk)*alive;
        let slopeLight=clamp(dot(n,F.sunDir.xyz),0.,1.);
        // Sheaves carry through at altitude. Their brighter shoulders
        // follow the wind, but the shaded roots stay on the same hillside.
        let sheaf=.52*nMid.g+.30*nFar.r+.18*nMid.a;
        let ridge=gustK*(1.-${meadowReach?'.17':'.36'}*meadowDistance);
        let shoulder=smoothstep(.33,.75,sheaf+.15*ridge);
        let brush=(.085+.40*ridge)*thickness;
        var gc=mix(green,tip,brush);
        gc*=.56+.29*slopeLight+.14*shoulder+.31*ridge;
        ${meadowAir ? `// The blue channels resolve patches of 1.3 m and 10 m. Don't
        // replace one with the other as soon as the camera lifts. Their
        // own mip chains filter the finer flecks as the footprint grows.
        let patchWeight=smoothstep(.10,.59,px)*(1.-smoothstep(3.,8.,px));
        let tuftFine=nMid.b-.5;
        let tuftBroad=nFar.b-.5;
        let scatter=tuftFine*(.68+.62*nFar.a)+(nMid.a-.5)*(.54-.43*nFar.g);
        // Trade the original smooth contrast for small clumps in the
        // middle distance. Keep the roots fixed under the travelling sunlit tips.
        let tuft=mix(tuftFine,tuftBroad,meadowDistance)*(.37-.19*patchWeight)+(nMid.r-.5)*.18;
        let tufts=clamp(scatter+.20*tuftBroad,-.29,.29);
        let tuftLight=patchWeight*tufts*(.66+.34*thickness)*(1.-.54*lay);
        gc*=vec3f(1.)+vec3f(1.03,.84,.63)*tuftLight;
        gc=mix(gc,tip*(.53+.45*slopeLight),max(0.,tuftLight)*(.17+.52*ridge));` :
        `let textureBand=mix(nMid.b,nFar.b,meadowDistance);
        let tuft=(textureBand-.5)*.37+(nMid.r-.5)*.18;`}
        // Resolve long bands at flying height instead of enlarging a
        // single blade. The packed low-frequency noise bends each band.
        ${fieldTexture ? `// Bend long swathes around the hill. Slow shifts of colour
        // belong to the root bed, narrow highlights to the moving crests.
        let rootBed=.62*nFar.g+.38*nMid.r;
        let strawBed=smoothstep(.36,.74,rootBed+.18*dry);
        let across=dot(gw,vec2f(-.23,.43))+(nFar.r-.5)*8.3+(nMid.g-.5)*1.9;
        let swale=mix(vec3f(.77,.95,1.19),vec3f(1.26,1.04,.84),strawBed);
        gc*=mix(vec3f(1.),swale,thickness);
        let gleam=shoulder*thickness*ridge*(1.-lay);
        gc+=vec3f(.087,.052,.011)*gleam*(.4+.6*strawBed);` :
        'let across=dot(gw,vec2f(-.32,.51))+(nFar.r-.5)*6.5+(nMid.g-.5)*2.3;'}
        let sweep=.5+.5*sin(across+1.2*wave);
        let litBand=shoulder*sweep*thickness*smoothstep(.09,.42,px)*(1.-smoothstep(${meadowReach?'2.1,6.1':'1.6,4.'},px));
        gc=mix(gc,tip*(.66+.28*slopeLight),litBand*${fieldTexture?'.37':'.24'});
        var fibres=(nNear.g-.5)*.21;
        if(px<.52){
          let root=gw-fieldLean*(.11+.56*gk);
          // The long axis spans 96 noise texels per metre. px measures
          // both ground axes. Use its half width to avoid crawling lines.
          let comb=textureSampleLevel(tNoise,sTri,vec2f(.076*root.x+.027*root.y,.35*root.y-.132*root.x),log2(max(1.,px*48.)));
          fibres+=(dot(comb.ba,vec2f(.72,.28))-.5)*(.77+.24*ridge);
        }
        gc*=1.+tuft+fibres*(1.-smoothstep(.08,.52,px));
        ${meadowReach?distantGrass:''}
        // Only occlude the roots. Tinting a whole camera-centred disc
        // made a shadow travel over the hills as meshes came and went.
        let roots=thickness*(1.-smoothstep(.015,.16,px));
        gc*=vec3f(1.)-vec3f(.23,.17,.12)*(roots*(1.-.5*ridge));
        ` : `let dry=clamp(.42+(flNoise(gw/173.,57u)-.5)*.7+(flNoise(gw/31.,55u)-.5)*.25+
            (nMid.g-.5)*.085+clamp(hollow*.076,-.22,.22)+farDry,0.,1.);
        let straw=clamp(dry*dry*1.18+.05-.18*wet,0.,1.);
        let gold=mix(straw*(.62+.38*straw),.12,.85*ovg);
        let green=mix(F.grass[0].rgb,F.grass[1].rgb,gold);
        let tip=mix(vec3f(.347,.552,.059),vec3f(.79,.585,.138),gold);
        let thickness=smoothstep(.06,.56,gk)*alive;
        let tufts=.59*nMid.g+.41*nFar.r;
        let slopeLight=clamp(dot(n,F.sunDir.xyz),0.,1.);
        let under=smoothstep(.25,13.,F.flora[7].z-distance(xz,F.flora[7].xy));
        let ridge=gustK*(1.-.47*meadowDistance);
        let brush=(.085+.43*ridge)*thickness;
        var gc=mix(green,tip,brush);
        gc*=.55+.33*slopeLight+.18*tufts+.29*ridge;
        let textureBand=mix(nMid.b,nFar.b,meadowDistance);
        let shortFibre=(nNear.g-.5)*(1.-smoothstep(.07,.51,px));
        gc*=1.+.30*(textureBand-.5)+.16*shortFibre+.14*(nMid.r-.5);
        if(px<.52){
          let root=gw-fieldLean*(.11+.56*gk);
          let comb=textureSampleLevel(tNoise,sTri,vec2f(.076*root.x+.027*root.y,.35*root.y-.132*root.x),log2(max(1.,px*19.)));
          let strands=comb.b*.72+comb.a*.28;
          gc*=1.+(strands-.5)*(.64+.19*ridge)*(1.-smoothstep(.11,.52,px));
        }
        gc=mix(gc,green*vec3f(.52,.65,.73),.72*under);`}
        gc*=1.-.17*lay;
        c=mix(c,gc,coverage);
      }
      canopy=coverage*alive*smoothstep(.05,.4,gk)*(1.-smoothstep(${meadowReach?'540.,1350.':'300.,900.'},dist));
`;
