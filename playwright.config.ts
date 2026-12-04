import { defineConfig } from '@playwright/test';

/**
 * Runs against the installed Chrome. Hardware WebGL by default: SwiftShader draws
 * a million points at well under one frame a second, too slow for the playback
 * test. Set E2E_SOFTWARE_GL=1 to force software WebGL (e.g. on a GPU-less CI box).
 */
const gl = process.env.E2E_SOFTWARE_GL
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5181',
    headless: true,
    channel: 'chrome',
    launchOptions: { args: gl },
  },
  webServer: {
    command: 'npm run dev -- --port 5181 --strictPort',
    url: 'http://localhost:5181',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
