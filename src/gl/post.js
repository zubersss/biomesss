import {HalfFloatType,NoToneMapping} from 'three';
import {EffectComposer,RenderPass,EffectPass,BloomEffect,ToneMappingEffect,ToneMappingMode} from 'postprocessing';
import {film} from '../core/mobile.js';

export function finish(renderer,scene,eye){
  if(!film || !renderer.extensions.has('EXT_color_buffer_float'))return null;
  // The base renderer has antialias disabled. Keep the HDR target single-sampled.
  renderer.toneMapping=NoToneMapping;
  const composer=new EffectComposer(renderer,{multisampling:0,frameBufferType:HalfFloatType});
  const bloom=new BloomEffect({
    luminanceThreshold:1.65,luminanceSmoothing:.22,mipmapBlur:true,
    levels:3,radius:.56,resolutionScale:.5,intensity:.32
  });
  const tone=new ToneMappingEffect({mode:ToneMappingMode.AGX});
  composer.addPass(new RenderPass(scene,eye));
  composer.addPass(new EffectPass(eye,bloom,tone));
  return composer;
}
