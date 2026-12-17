import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'supabase', test: /node_modules\/@supabase/ },
            {
              name: 'motion',
              test: /node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//,
            },
            {
              name: 'react',
              test: /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'fonts/*.woff2',
        'brand/generated/favicon-32.png',
        'brand/generated/apple-touch-icon.png',
        'brand/generated/icon-192.png',
        'brand/generated/icon-512.png',
        'brand/generated/icon-maskable-512.png',
        'brand/generated/logo-light.png',
        'brand/generated/logo-dark.png',
        'brand/generated/login-hero-bg.webp',
        'brand/generated/login-hero-bg-light.webp',
        'brand/generated/home-hero-dark.jpg',
        'brand/generated/home-hero-light.jpg',
        'brand/generated/hero-suv.webp',
      ],
      workbox: {
        importScripts: ['/notifications.js'],
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//],
      },
      manifest: {
        id: '/',
        name: 'SafarBook',
        short_name: 'SafarBook',
        description: 'SafarBook - Booking and trip manager for vehicle owners',
        theme_color: '#0B1F3A',
        background_color: '#0B1F3A',
        display: 'standalone',
        orientation: 'any',
        scope: '/',
        start_url: '/',
        categories: ['business', 'productivity'],
        prefer_related_applications: false,
        icons: [
          {
            src: '/brand/generated/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/brand/generated/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/brand/generated/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
