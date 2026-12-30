import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

const commit = () => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'lokal';
  }
};

export default defineConfig({
  base: '/notate/',
  define: { __VERSION__: JSON.stringify(`${new Date().toISOString().slice(0, 10)} (${commit()})`) },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Notate',
        short_name: 'Notate',
        description: 'Musikalische Ideen festhalten: Aufnahmen, Noten, Akkorde',
        lang: 'de',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#2f5d62',
        background_color: '#eef1f4',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
