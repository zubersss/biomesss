import { palette } from '../village-data.js';
import { homes, houseTone, lantern } from '../../core/mobile.js';

export const villageMap = homes ? /* wgsl */`
@group(1) @binding(7) var tVillage : texture_2d_array<f32>;
fn localPaint(uv:vec2f, dx:vec2f, dy:vec2f, layer:i32) -> vec3f {
  let footprint = max(dot(dx,dx),dot(dy,dy));
  let level = clamp(0.5 * log2(max(1.0,footprint)), 0.0, select(6.0,4.0,layer==0));
  return textureSampleLevel(tVillage,sArt,uv/512.0,layer,level).rgb;
}` : '';

// The source colours share the eight-float vertex layout with the old
// distance mesh. Use the village dyes on cloth, hair and skin.
export const tailoring = /* wgsl */`
  let fabric = i32(pw.x + 0.5) / 32;
  ${homes ? `if (pw.x >= 8388608.0) {
    let uv = (i32(pw.x) >> 5) & 262143;
    o.loc = vec3f(f32(uv & 511)+0.5, f32(uv >> 9)+0.5, 0.0);
    let cloth = select(0.0, 0.61, part==0 || part==8 || ((part==2 || part==3) && q.y>0.22));
    let dye = mix(vec3f(0.40,0.74,0.95),vec3f(1.0,0.48,0.29),h5);
    o.colA = mix(vec3f(1.0),dye*(vec3f(0.32)+top*2.2),cloth)*pop;
    o.colB = o.colA;
    o.fx2.w = 27.0;
  } else` : ''} if (fabric > 0) {
    var shade = vec3f(0.3);
    switch (fabric) {
      case 1: { shade = skin * vec3f(0.96,0.87,0.81); }
      case 2: { shade = hairC * 0.7; }
      case 3: { shade = mix(top,vec3f(0.21,0.31,0.34),0.32); }
      ${palette.map((p,i)=>'case '+(i+4)+': { shade = vec3f('+p.map(v=>(v/255).toFixed(3)).join(',')+'); }').join('\n      ')}
      default: {}
    }
    o.colA = shade * pop;
    o.colB = o.colA;
    o.fx2.w = 26.0; // already coloured, skip procedural face and garment painting
  }`;

// Keep all of the weather, fire and damage shading after the joinery.
// Detail fades as it approaches a pixel.
export const architecture = /* wgsl */`
  if (pwG < 0.19) {
    let detailK = 1.0 - smoothstep(0.075,0.19,pwG);
    let trim = mix(vec3f(0.23,0.133,0.076),vec3f(0.37,0.225,0.126),h1);
    let frame = select(trim,vec3f(0.85,0.76,0.57),style == 1 || style == 3);
    var paint = base;
    if (part == 0 && wallish && style <= 3) {
      let halfSpan = select(D,W,frontish)*0.5;
      let end = halfSpan - abs(u);
      let lintel = Hw - L.y;
      if (end < 0.16 || lintel < 0.16) { paint = frame; }
      if (style == 2 && L.y > 0.35 && L.y < Hw) {
        if (abs(end-0.39*lintel)<0.085 || abs(lintel-0.4)<0.058) { paint=trim; }
      }
      if (style == 3 && !frontish) {
        if (abs(fract(u/3.0)-0.5)<0.022 || abs(L.y-0.27)<0.08) { paint=frame; }
      }
      if (style < 3) {
        var dx = select(abs(u),abs(abs(u)-W*0.3),front);
        var dy = L.y-1.55;
        var wh = vec2f(0.30,0.30);
        if (style == 1) {
          dx = select(abs(u),abs(abs(u-doorU)-1.30),front); dy=L.y-1.275;
          wh=vec2f(0.32,0.325);
        }
        if (style == 2) {
          dx = select(abs(u),abs(abs(u)-W*0.3),frontish); dy=L.y-1.425;
          wh=vec2f(0.42,0.425);
        }
        if (abs(dy)<wh.y && dx>wh.x && dx<wh.x+0.23) {
          paint = mix(trim,vec3f(0.10,0.26,0.23),h2) * (0.84+0.16*stripe(dy,0.15,0.22));
        }
        if (dx < wh.x+0.10 && abs(dy)<wh.y+0.09) { paint=frame; }
        if (dx < wh.x-0.01 && abs(dy)<wh.y-0.01) {
          let glass=mix(vec3f(0.042,0.060,0.074),vec3f(0.15,0.3,0.36),smoothstep(-0.2,0.33,dy));
          paint=select(glass,vec3f(0.78,0.66,0.47),min(dx,abs(dy))<0.038);
        }
        if (abs(dy+wh.y+0.08)<0.065 && dx<wh.x+0.16) { paint=frame*1.22; }
        let du=abs(u-doorU);
        if (front && du<0.57 && L.y<2.10) {
          paint=trim*0.7;
          if (du<0.43 && L.y<1.92) {
            paint=vec3f(0.40,0.21,0.102)*(0.67+0.33*stripe(u-doorU,0.18,0.11));
            if (abs(L.y-0.36)<0.044 || abs(L.y-1.60)<0.044) { paint*=0.64; }
            if (abs(u-doorU-0.29)<0.046 && abs(L.y-1.04)<0.055) { paint=vec3f(0.95,0.62,0.19); }
          }
        }
      }
    }
    if (part == 5 && style == 2 && (abs(u)<0.08 || L.y-Hw<0.14 || abs(abs(u)-(L.y-Hw)*1.25)<0.09)) { paint=trim; }
    if (part == 1 && style >= 1 && style <= 4) {
      let row=floor((L.y-Hw)*4.0);
      let tile=fract((select(L.x,L.z,style==3)+0.22*row)/0.46);
      let overlap=fract((L.y-Hw)*4.0);
      paint*=0.78+0.22*smoothstep(0.0,0.22,overlap)+0.09*tile;
      if (tile<0.056) { paint*=0.73; }
    }
    if (style == 4 && part == 0) { paint*=0.72+0.28*stripe(L.y,0.22,0.10); }
    if (style == 5 && part == 0 && abs(abs(L.y-Hw*0.55)-0.19)<0.027) { paint=trim; }
    if (style == 6 && part == 1) { paint*=0.66+0.4*fract((L.y-Hw)*2.75); }
    base=mix(base,paint,detailK);
  }`;

// The coarse mesh and the atlas converge on these colours once the
// projected UVs cover several unrelated charts. Colours are linear.
export const housePalette = /* wgsl */`
fn houseColour(style:i32, roof:bool, age:f32) -> vec3f {
  var plaster=vec3f(.50,.433,.32);
  var covering=vec3f(.292,.201,.080);  // sun-dried thatch
  if (style==0) {
    plaster=vec3f(.65,.435,.246); covering=vec3f(.71,.54,.35);
  } else if (style==2) {
    ${houseTone ? 'plaster=vec3f(.576,.472,.361); covering=vec3f(.076,.086,.109);' :
      'plaster=vec3f(.60,.485,.338); covering=vec3f(.084,.080,.083);'}
  } else if (style==6) {
    plaster=vec3f(.391,.304,.211); covering=vec3f(.183,.102,.047);
  }
  return select(plaster,covering,roof) * mix(vec3f(.92,.93,.97),vec3f(1.09,1.04,.99),age);
}`;

// Imported buildings keep the artist's painted windows, doors and roof
// courses. The legacy window shader uses different footprints. Layer 3
// below the midline holds loose props, including painted shields.
export const houseFinish = /* wgsl */`
    let props=v.sheet.z>2.5 && v.sheet.y>=256.;
    let tile=style==2 && v.sheet.x<209. && v.sheet.y<234.;
    let straw=(v.sheet.z<1.5 && v.sheet.y<130. && v.sheet.x<376.) ||
              (style==6 && v.sheet.x<384. && v.sheet.y<190.);
    let covering=!props && (tile || straw || (style==0 && ln.y>.65 && L.y>Hw*.55));
    let height=clamp(L.y/Hw,0.,1.);
    let distant=smoothstep(.36,.98,pwG);
    if (!props) {
      // Lift dark fired clay into blue slate. Retain the painted joints
      // and vary the wear between houses without moving it as they split.
      ${houseTone ? `if (tile) {
        // Preserve the dark tile joints. Lift the slate faces towards
        // sky blue and keep their highlights softer than the glass.
        base=base*vec3f(1.24,1.39,1.56)+vec3f(.009,.016,.032);
        gloss=.096;
      } else if (straw) {
        base*=mix(vec3f(.84,.79,.76),vec3f(1.12,1.005,.86),h2);
      } else if (wallish) {
        // Only the darker timbers pick up the warm stain. Plaster
        // remains a quiet limestone colour, cooler under the overhang.
        let timber=1.-smoothstep(.068,.216,paint.g);
        let cream=mix(vec3f(.91,.958,1.09),vec3f(1.04,.99,.96),h1);
        let oak=mix(vec3f(1.14,1.07,.98),vec3f(1.32,1.16,1.01),h2);
        base*=mix(cream,oak,timber);
      }
      // Casement backing only. The adjacent beams, door, masonry and
      // exposed cut faces never enter this part of the village atlas.
      if(v.sheet.w>.5 && pwG<.26){
        let pane=smoothstep(.038,.264,paint.g)*(1.-smoothstep(.075,.26,pwG));
        let evening=smoothstep(.36,.86,F.sunDir.w${lantern ? '-localSkyAt(v.world.xz)' : ''});
        let lightLevel=select(.51+.48*h1,.56+.38*h2,L.x>0.);
        windowLight=pane*evening*lightLevel*(1.-smoothstep(.08,.55,dmg))*
          (1.-max(max(v.fx.x,v.fx.y),v.fx.z));
        base=mix(base,base*vec3f(.65,.82,1.04),pane);
        gloss+=.135*pane;
      }` : `if (tile) {
        base=base*1.36+vec3f(.012,.016,.022);
        gloss=.115;
      } else if (straw) {
        base*=mix(vec3f(.84,.82,.78),vec3f(1.06,1.01,.92),h2);
      }`}
      let proxy=houseColour(style,covering,h1);
      base=mix(base,proxy*(.80+.20*height),distant*.84);
    }
    // Use the existing WorldArt height and normal planes on the nearest
    // facades. Anchor the grain to the model before it leans or breaks.
    // No detail fetch on a distant house or an unloaded WorldArt pack.
    let dim=textureDimensions(tArtNrm).x;
    if (!props && pwG<.145 && dim>=32u) {
      let fine=1.-smoothstep(.035,.145,pwG);
      let wood=!covering && (paint.g<.112 || paint.r>1.83*paint.g);
      let masonry=!covering && L.y<.43;
      let layer=select(select(select(6,7,wood),8,masonry),9,tile || straw);
      let across=select(vec3f(0.,0.,1.),vec3f(1.,0.,0.),frontish);
      let axis=select(across,vec3f(1.,0.,0.),abs(ln.y)>.92);
      let tangent=normalize(axis-ln*dot(axis,ln));
      let bitangent=cross(ln,tangent);
      let uv=vec2f(dot(L,tangent),dot(L,bitangent))*.56+vec2f(h1,h2);
      let lod=max(0.,log2(pwG*.56*f32(dim)));
      let detail=textureSampleLevel(tArtNrm,sArt,uv,layer,lod);
      let bump=detail.rg*2.-1.;
      let perturb=toWorld(tangent*bump.x+bitangent*bump.y,v.dims.w);
      n=normalize(n+perturb*fine*select(.32,.20,covering));
      base*=1.+fine*${houseTone ? '(.34*(detail.a-.5)-.26*(1.-detail.b))' :
        '(.25*(detail.a-.5)-.20*(1.-detail.b))'};
    }`;

export const paving = /* wgsl */`
    let verge=hw-abs(v.loc.y);
    let roadFade=1.0-smoothstep(0.08,0.28,mpp);
    if (hw >= 1.05 && (place==0 || place==3)) {
      let bed=mix(earth,vec3f(0.46,0.425,0.37),0.68);
      var paved=bed*(0.84+0.22*mott);
      if (roadFade>0.0) {
        let row=v.loc.x/0.39+0.06*mott;
        let cell=vec2f(row, v.loc.y/0.58+0.5*floor(row)+0.11*mott);
        let stone=abs(fract(cell)-0.5);
        let width=max(0.028,mpp*1.3);
        let seam=max(stone.x,stone.y)+0.12*min(stone.x,stone.y);
        let bevel=1.0-smoothstep(0.45-width,0.5+width,seam);
        let value=0.53+bevel*(0.28+0.42*vHash(floor(cell)));
        paved=mix(paved,bed*value,roadFade);
      }
      let kerb=1.0-smoothstep(0.07,0.16+mpp,abs(verge-0.29));
      col=mix(col,paved,smoothstep(0.07,0.4,verge));
      col=mix(col,bed*1.36,kerb*0.86);
      a=max(a,0.97*smoothstep(0.01,0.32,verge));
    } else {
      let rut=abs(abs(v.loc.y)-0.48*hw);
      col*=1.0-0.29*(1.0-smoothstep(0.06,0.19+mpp,rut));
      if (place==0 || place==3) { col=mix(col,vec3f(0.27,0.30,0.12),0.72*mott*(1.0-smoothstep(0.0,0.4*hw,abs(v.loc.y)))); }
    }`;
