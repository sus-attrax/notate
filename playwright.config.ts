import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  use: {
    ...devices['Pixel 5'],
    baseURL: 'http://localhost:4173/notate/',
    locale: 'de-DE',
    permissions: ['microphone'],
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/notate/', reuseExistingServer: true },
});
