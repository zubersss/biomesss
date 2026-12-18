import { splitParticles, basicParticles } from './wgsl/sim.js';

export function particleDriverError(e) {
  return e?.name === 'GPUPipelineError' && (e.reason !== 'validation' || /VK_ERROR_UNKNOWN/.test(e.message));
}

// Keep the half-million grain pool on drivers that reject a new shader.
// The alternate uses the same bind groups, draw counts and bank layout.
export async function grainPipeline(enabled, compile, warn = console.warn) {
  if (enabled) {
    try { return { pipeline: await compile(true), optimized: true }; }
    catch (error) {
      if (!particleDriverError(error)) throw error;
      warn('Retrying the earlier grain shader', error);
    }
  }
  return { pipeline: await compile(false), optimized: false };
}

// Vulkan can accept a valid shader module but fail while creating the
// native pipeline. Retry that failure only. Surface shader source errors.
export async function particlePipelines(path, single, compile, warn = console.warn) {
  const routes = path === 'single' ? ['single','split','basic'] : path === 'split' ? ['split','basic'] : ['basic'];
  for (const route of routes) {
    try {
      if (route === 'split') {
        const [move, birth] = splitParticles();
        const pipeline = await compile(' move', move);
        const spawn = await compile(' spawn', birth);
        return { route, pipeline, spawn };
      }
      const pipeline = route === 'single' ? await compile('', single) : await compile(' basic', basicParticles());
      return { route, pipeline };
    } catch (e) {
      if (!particleDriverError(e)) throw e;
      warn('Particle pipeline rejected by GPU (' + route + ')', e);
    }
  }
  // No other simulation stage depends on this cosmetic buffer. A fresh
  // WebGPU buffer starts at zero, so its sprites stay invisible.
  return { route: 'off', pipeline: null };
}
