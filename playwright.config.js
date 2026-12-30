import { defineConfig, devices } from '@playwright/test';

const port = 4180;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: '.local/e2e-results',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  webServer: {
    // The tests fake every backend answer, so these values only have to look configured.
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:4999', VITE_SUPABASE_ANON_KEY: 'e2e-dummy-value' },
    command: `npx vite build --outDir .local/e2e-dist --emptyOutDir && npx vite preview --outDir .local/e2e-dist --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    timeout: 120000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
