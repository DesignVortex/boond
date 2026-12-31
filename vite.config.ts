import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const FALLBACK_PUBLIC_SUPABASE_URL = 'https://iduvrjkeispucclylbpk.supabase.co';
const FALLBACK_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable__3B1ULcLokK16L-SKtZ4yA_KZLcAbzo';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const supabaseUrl = env.VITE_SUPABASE_URL || FALLBACK_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    FALLBACK_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  return {
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
        supabasePublishableKey,
      ),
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
