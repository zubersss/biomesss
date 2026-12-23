// Opens a browser with WebGPU for the tests that run shaders for real: Google Chrome where it is installed, else the
// Chromium that Playwright brings, drawing with the software GPU (a cloud machine has neither Chrome nor a GPU).
import { chromium } from 'playwright';

const GPU = ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist'];
const SOFTWARE = [...GPU, '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'];

export async function gpuBrowser(extra = []) {
  try {
    return await chromium.launch({ channel: 'chrome', headless: true, args: [...GPU, ...extra] });
  } catch (error) {
    if (!/not found|is not installed|install chrome/i.test(error.message)) throw error;
    return chromium.launch({ headless: true, args: [...SOFTWARE, ...extra] });
  }
}
