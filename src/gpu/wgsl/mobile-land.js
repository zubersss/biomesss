// Phone-only portions of the existing painted terrain fragment shader.
// Use the same simulation fields, close-up materials, weather and lighting.
// All offsets are in world space. The three existing filtered noise samples
// carry both colour and shape, so distant details die away at their mip.
import { fields, swath, wild, lantern, sward, breeze, sandboxV2 } from '../../core/mobile.js';
import { fieldSurface, fieldLight } from './breeze.js';

export const fieldColour = breeze ? fieldSurface : /* wgsl */`
      let windSpeed=length(wnd);
      let windDir=F.wind.xy;
      ${fields ? `// Reuse the bend already needed by the flowers. At distance
      // the broad front replaces the high frequency eddies.
      let slopeWind=length(fieldLean);
      var wave=smoothstep(0.12,0.60,slopeWind);
      if (px>=1.7 && B.x<=0.004) { wave=meadowFront(gw-F.drift.xy); }
      ${wild ? `// Aerial pixels contain many grass tips. Keep their mean
      // light level, varying gently with the length of grass below.
      let meadowDistance=smoothstep(.16,1.96,px);
      wave=mix(wave,.21+.24*nFar.g+.17*gk,meadowDistance*${sward?'.29':'.79'});` : ''}
      gustK=wave*smoothstep(0.2,5.6,windSpeed)*(1.0-smoothstep(6.0,17.0,px));`
      : `let band=dot(gw-F.drift.xy,windDir)/55.0 + nFar.g*1.5 + m1.r*.9;
      let wave=smoothstep(.3,1.0,.5+.5*sin(band*6.2832));
      gustK=wave*smoothstep(.45,.76,nFar.a)*smoothstep(1.0,7.0,windSpeed)*(1.0-smoothstep(25.0,60.0,px));`}
      let coverage=smoothstep(.02,.12,gk)*(.2+.8*alive)*(1.0-rockAmt*(1.0-grown))*
        (1.0-sandCover*(1.0-grown))*(1.0-smoothstep(.7,1.3,slope))*(1.0-smoothstep(1.5,3.0,abs(E.y)));
      if (bare && coverage>.001) {
        // Keep the large-scale biome colour aligned with the near blades.
        let dry=clamp(.42+(flNoise(gw/173.0,57u)-.5)*.7+${sward?'(flNoise(gw/31.,55u)-.5)*.30+(nMid.g-.5)*.12':'(nFar.a-.5)*.34+(nMid.g-.5)*.11'}+
          clamp(hollow*.08,-.25,.25)+farDry,0.0,1.0);
        let straw=${fields ? 'clamp(dry*dry*1.18+.05-.18*wet,0.0,1.0)' : 'dry'};
        var gc=mix(F.grass[0].rgb,F.grass[1].rgb,mix(${swath?'straw*(.68+.32*straw)':'straw'},.12,.85*ovg));
        gc *= (.84+.32*nNear.g)*(.9+.2*nMid.r);
        let detail=smoothstep(.04,.25,px);
        let grain=(nMid.b-.5)*.22+(nMid.a-.5)*.17;
        gc*=vec3f(1.0)+detail*(vec3f(grain)+(nFar.g-.5)*vec3f(.28,.08,-.14));
        let lean=mix(min(length(fieldLean),1.0),min(windSpeed*.042,1.0),smoothstep(.45,1.7,px));
        ${fields ? `// Fine thatch in the troughs, sunlit tips along the crests.
        let fibre=dot(nNear.rg-.5,windDir)*.24+(nMid.g-.5)*.19;
        gc*=.80+.28*lean+fibre*(1.0-smoothstep(.18,.84,px));
        gc+=gustK*(.42+.58*nMid.a)*vec3f(.086,.101,.023)*alive;` : 'gc*=.88+.30*lean;'}
        let sheen=gustK*(.45+.55*abs(dot(windDir,view.xz)))*(1.0-.5*view.y)*smoothstep(.3,1.5,px);
        gc=mix(gc,gc*vec3f(1.16,1.16,1.08)+vec3f(.05,.06,.055),sheen);
        ${swath ? `// At distance the ground carries the same backlit band
        // as the physical blades. Vary with the actual slope and exposure.
        let tufts=clamp(.52+.82*(nMid.g-.5)+.65*(nFar.r-.5),0.,1.);
        let tip=mix(vec3f(.23,.43,.042),vec3f(.71,.60,.087),straw);
        let glint=gustK*gustK*${wild ? '(.23+.44*tufts)' : '(.16+.72*tufts)'};
        let thickness=smoothstep(.06,.56,gk)*alive;
        gc=mix(gc,tip,glint*.42*thickness);
        let angle=clamp(dot(n,F.sunDir.xyz),0.,1.);
        gc*=.67+.31*angle+.16*tufts+.23*glint;
        let tuftDetail=mix(nMid.b,nFar.b,smoothstep(.35,1.7,px));
        ${wild ? `// Carry fine highlights into the gaps between the
        // middle tufts. Broader bands follow the same wind as the tips.
        var fibreBand=tuftDetail;
        if(px<.52){
          // Fixed roots in world space. The tips follow the actual lean
          // and relax with the tufts instead of sliding with the camera.
          let root=gw-fieldLean*(.11+.56*gk);
          let grainUV=vec2f(.11*root.x+.043*root.y,.41*root.y-.16*root.x);
          let comb=textureSampleLevel(tNoise,sTri,grainUV,log2(max(1.,px*18.)));
          let strands=comb.b*.69+comb.a*.31;
          gc*=1.+(strands-.5)*.54*(1.-smoothstep(.08,.52,px));
          fibreBand=mix(strands,tuftDetail,smoothstep(.12,.52,px));
        }
        let edge=smoothstep(.49,.79,fibreBand)*smoothstep(.05,.42,lean);
        gc*=.84+.32*tuftDetail;
        gc=mix(gc,tip,(.12+.18*thickness)*edge);
        let brushed=wave*thickness*(1.-.84*meadowDistance);
        gc+=vec3f(.053,.078,.008)*brushed*(.43+edge);
        ` : 'gc*=1.+(tuftDetail-.5)*.51*smoothstep(.06,.40,px);'}
        let under=smoothstep(.25,13.,F.flora[7].z-distance(xz,F.flora[7].xy));
        ${sward?`// Carry the lit shoulders and shaded bases of the physical
        // ribbons out through the last ring using the existing mip samples.
        let foldLight=smoothstep(.22,.78,wave+.31*(nMid.b-.5));
        let ridge=thickness*(.14+.86*foldLight);
        let lay=clamp(length(lodged),0.,1.);
        let fibreLine=smoothstep(.26,.78,tuftDetail+.29*(nMid.a-.5));
        let upLight=mix(vec3f(.158,.394,.061),vec3f(.69,.502,.108),straw);
        let warmed=mix(gc,upLight,thickness*(.11+.18*ridge+.124*fibreLine));
        gc=mix(gc,warmed,1.-.82*under);
        gc*=mix(.77+.12*fibreLine+.22*ridge,.64+.07*fibreLine,under);
        gc=mix(gc,gc*vec3f(.73,.81,.73)+vec3f(.027,.029,.009),lay*.68);
        `:`gc*=mix(${wild ? '.75,.68' : '.87,.63'},under);`}` : `let under=smoothstep(.3,9.0,F.flora[7].z-distance(xz,F.flora[7].xy));
        gc*=1.0-.42*under;
        gc*=mix(vec3f(1.0),vec3f(.70,.76,.68),(1.0-under)*(1.0-smoothstep(120.0,200.0,dist))*smoothstep(.05,.3,gk));`}
        c=mix(c,gc,coverage);
      }
      canopy=coverage*alive*smoothstep(.05,.4,gk)*(1.0-smoothstep(300.0,900.0,dist));
`;

export const fieldStrokes = /* wgsl */`
      // At tuft and patch scale use the filtered colour and coverage already
      // in hand. Retain individual flower positions in the resolved band.
      if (strokes>0.0 && fine<1.0) {
        let fleck=mix(nNear.a,nMid.b,smoothstep(.2,1.4,px));
        ${fieldLight ? `// Resolve the colour mixtures before a single camera
        // movement can flip an entire flower from one species to another.
        let blend=vec2f(.04+.12*min(px,1.));
        let bandMix=smoothstep(tone-blend,tone+blend,vec2f(fleck));
        let hue=mix(c0,mix(c1,c2,bandMix.y),bandMix.x);` :
        'let hue=select(select(c2,c1,fleck<tone.y),c0,fleck<tone.x);'}
        var sc=mix(fcol,hue,select(.42,.8,kind>0))*(.84+.32*nNear.g);
        if(kind>0) {
          let petals=smoothstep(.24,.68,nMid.b*.6+nNear.a*.4);
          sc=mix(stems,sc,petals);
          sc=mix(sc,eye,eyeR*eyeR*.65*smoothstep(.05,.6,view.y));
        }
        fcol=mix(fcol,sc,strokes);
        cover*=1.0+(nMid.b-.5)*.48*strokes;
      }
`;

// Thin storm films used to run the entire lake shader, even for zero
// reflection coverage. Use the current sky irradiance and local wave tilt.
// More than a hand's depth retains animated waves, glints, moving foam,
// curvature caustics, suspended sand and heat, all in this same pass.
export const phoneWater = /* wgsl */`
    let visible=wAmt*(1.0-ice);
    if (visible>.001) {
      let t=F.cam.w;
      let energy=smoothstep(.045,.115,depth);
      let up=normalize(vec3f(-waveTilt.x,1.0,-waveTilt.y));
      let shallowSky=mix(F.skyHorizon.rgb,F.skyTop.rgb,clamp(view.y,0.0,1.0))*(.35+.65*skyMap.y);
      let grazing=1.0-clamp(dot(up,view),0.0,1.0);
      let film=mix(col,shallowSky,.055+.44*grazing*grazing*grazing)
        + sunC*lit*pow(max(dot(up,hv),0.0),120.0)*.38;
      var water=film;
      ${lantern || sandboxV2?`var glimmer=vec3f(0.);
      if(anyLight() && energy<1.){
        let filmRay=reflect(-view,up);
        let filmFres=grazing*grazing*grazing;
        glimmer=dynLightsMirror(v.world,filmRay,filmFres);
        ${lantern?'glimmer+=lampMirror(v.world,filmRay,filmFres,.085,pxAcross);':''}
      }`:''}
      if (energy>.001 || speed>.5 || S.y>92.0) {
        let chop=smoothstep(.4,4.0,speed);
        let flowDir=wd*.35*(1.0-chop)+flow*.6;
        let phase=fract(t/3.0);
        let p2=fract(phase+.5);
        let lodW=log2(max(px*256.0/3.1,1.0));
        var rip=vec4f(.5);
        if(px<3.1) {
          let coords=wuv(xz,3.1);
          let a=textureSampleLevel(tNoise,sTri,coords-flowDir*(phase-.5)*.968,lodW);
          let b=textureSampleLevel(tNoise,sTri,coords-flowDir*(p2-.5)*.968+vec2f(.31,.17),lodW);
          rip=mix(a,b,abs(phase*2.0-1.0));
        }
        let detail=1.0-smoothstep(.16,.85,px);
        var fft=vec4f(.5,.5,0.0,.42);
        if (detail>.01 && energy>.05 && arrayLength(&waterPack)>=524288u) {
          fft=waterPackAt((xz+F.world.xy-F.drift.zw*.016)/14.0,t);
        }
        let wave=(rip.rg-.5)*(.11+.20*F.wind.w+.12*chop)+(fft.xy-.5)*detail*energy*.6-waveTilt;
        let wn=normalize(vec3f(wave.x,1.0,wave.y));
        let nv=clamp(dot(wn,view),0.0,1.0);
        let rd=reflect(-view,wn);
        let refl=mix(F.skyHorizon.rgb,F.skyTop.rgb,clamp(rd.y*1.4,0.0,1.0))*(.38+.62*skyMap.y);
        let f=1.0-nv;
        let d=max(depth,.7*smoothstep(.15,1.2,px)*smoothstep(.04,.25,depth));
        let tr=exp(-d*vec3f(1.6,.42,.30));
        let deep=mix(vec3f(.01,.16,.19),vec3f(.008,.075,.15),smoothstep(1.5,6.0,depth))*
          (sunC*(.25+.75*lit)*.35+skyL*.6);
        let focus=clamp(1.0/max(.34,abs(1.0+waveLap*depth*.24)),.45,2.7);
        let bed=col*(1.0+(focus-1.0)*detail*lit*(1.0-smoothstep(.8,3.0,depth)));
        let shoal=smoothstep(.01,.1,d)*(1.0-smoothstep(.25,1.4,d))*(1.0-snow);
        var wc=bed*tr*(1.0+.55*shoal*(.4+.6*lit))+deep*(1.0-tr.g);
        wc=mix(wc,refl,.02+.93*f*f*f*f*f);
        let glint=pow(max(dot(wn,hv),0.0),mix(48.0,190.0,detail));
        wc+=sunC*lit*glint*(.18+.7*detail);
        let breaker=smoothstep(.45,6.0,speed*speed-9.81*depth);
        let foam=max(breaker,smoothstep(2.5,7.0,speed)*.54)*smoothstep(.43,.78,rip.b-waveLap*.05)*.66
          + smoothstep(.24,.74,fft.z)*.42*smoothstep(3.5,14.0,F.wind.z)*detail*energy;
        let silt=breaker*sandCover*(1.0-snow)*(1.0-smoothstep(.15,1.1,depth))*detail;
        wc=mix(wc,vec3f(.36,.22,.10)*(skyL+sunC*lit*.55),.68*silt);
        let steam=smoothstep(92.0,108.0,S.y)*smoothstep(.32,.65,rip.b);
        wc=mix(wc,(sunC*(.3+.7*lit)+skyL)*.85,clamp(foam+steam*.8,0.0,1.0));
        water=mix(film,wc,max(energy,max(chop,steam)));
        ${lantern || sandboxV2?`if(anyLight()){
          let waveFres=f*f*f*f*f;
          var mirror=dynLightsMirror(v.world,rd,waveFres);
          ${lantern?'mirror+=lampMirror(v.world,rd,waveFres,.036+.07*chop,pxAcross);':''}
          glimmer=mix(glimmer,mirror,energy)*(1.-clamp(foam+steam*.8,0.,1.));
        }`:''}
      }
      ${lantern?'water=localLit(water,vec3f(.057,.165,.248),skyShift,1.);':''}
      ${lantern || sandboxV2?'water+=glimmer;':''}
      col=mix(col,water,visible);
    }
`;
