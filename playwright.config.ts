import { defineConfig } from '@playwright/test';

/**
 * Browser integration tests. Run `npx playwright install chromium` once, then `npm run test:e2e`.
 * Set PW_CHROME=/path/to/chrome to use an existing Chrome instead of the bundled Chromium.
 * Tests run with software WebGL (SwiftShader) and low graphics so they work on CI without a GPU.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 180_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5199',
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      executablePath: process.env.PW_CHROME || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
    },
  },
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
