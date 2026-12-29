import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icon.svg',
        'icon-180.png',
        'icon-192.png',
        'icon-512.png',
        'art/fuchun-header.jpg',
        'art/castiglione-birds.jpg',
        'diagrams/atg-split-squat.jpg',
      ],
      manifest: {
        name: 'Workout',
        short_name: 'Workout',
        description: 'Shanshui ink-wash workout calendar, logger, and records.',
        start_url: '/',
        display: 'standalone',
        background_color: '#F5F1E9',
        theme_color: '#F5F1E9',
        orientation: 'portrait',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,ico}'],
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
  },
});
