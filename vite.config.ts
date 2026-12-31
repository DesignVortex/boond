import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const FALLBACK_PUBLIC_AUTH_URL =
  'https://ep-shiny-shadow-brzdmhgn.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth';
const FALLBACK_PUBLIC_API_URL =
  'https://br-green-dream-brwra0q3-api.compute.c-6.ap-southeast-1.aws.neon.tech/';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const neonAuthUrl =
    env.VITE_NEON_AUTH_URL || env.NEON_AUTH_BASE_URL || FALLBACK_PUBLIC_AUTH_URL;
  const fnSuffix = (env.NEON_FUNCTION_HOST_SUFFIX || '').replace(/^\.+/, '');
  const neonApiUrl =
    env.VITE_API_URL ||
    (env.NEON_BRANCH_ID && fnSuffix
      ? `https://${env.NEON_BRANCH_ID}-api.${fnSuffix}/`
      : FALLBACK_PUBLIC_API_URL);

  return {
    define: {
      'import.meta.env.VITE_NEON_AUTH_URL': JSON.stringify(neonAuthUrl),
      'import.meta.env.VITE_API_URL': JSON.stringify(neonApiUrl),
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icons/favicon.svg',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-512-maskable.png',
          'icons/apple-touch-icon.png',
        ],
        manifest: {
          name: 'boond — 100 Day Money Saving Challenge',
          short_name: 'boond',
          description:
            'Drop by drop, it fills. A digital savings box with 100-Day and 52-Week INR grids.',
          theme_color: '#2E0D42',
          background_color: '#2E0D42',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/icons/icon-512-maskable.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\/neon-auth\//, /^\/neondb\/auth\//],
        },
      }),
    ],
  };
});
