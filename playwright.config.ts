import { defineConfig, devices } from '@playwright/test';

const PORT = 4188;
/** WebKit only, because that is the engine Sift runs on. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 4,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  outputDir: 'node_modules/.cache/e2e',
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 1512, height: 945 }, trace: 'retain-on-failure' },
  projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1512, height: 945 } } }],
  webServer: {
    command: `bunx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
