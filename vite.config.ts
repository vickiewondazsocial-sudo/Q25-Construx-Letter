import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // PWA: precached app shell + installable manifest. Registration is
      // handled by <PwaInstallPrompt /> (virtual:pwa-register/react) so an
      // update prompt can be shown instead of silently reloading.
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icons/icon-192.png', 'icons/apple-touch-icon.png'],
        manifest: {
          name: 'Q25 Construx Letter — Official Correspondence Studio',
          short_name: 'Q25 Letter',
          description:
            'Official correspondence studio and letterhead archive for Q25 Luxury Construx (RC 8786514). Compose, preview on authentic letterhead, and export precision A4 PDFs.',
          id: '/',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#F7F5F0',
          theme_color: '#C9A227',
          categories: ['business', 'productivity'],
          icons: [
            {src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
            {src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {
              src: '/icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,png,svg,woff,woff2,ttf}'],
          // Letterhead photographs / signature are runtime-cached on first
          // view (CacheFirst below) instead of bloating the precache; the
          // wide logo.png is likewise only used inline in the page.
          globIgnores: [
            '**/assets/aistudio/**',
            '**/logo.png',
            '**/letter1.png',
            '**/letter2.png',
            '**/sign.png',
          ],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallback: '/index.html',
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {cacheName: 'google-fonts-stylesheets'},
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              // Same-origin images and PDF-export fonts: available offline
              // (letterhead preview / A4 export) after the first online view.
              // Firebase / Google API traffic is never matched here.
              urlPattern: ({url}: {url: URL}) =>
                url.origin === self.location.origin &&
                /\.(png|jpe?g|svg|webp|ttf|otf|woff2?)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                // v2: letterhead artwork replaced — bumped so installed
                // PWAs don't keep serving the old letter1/letter2 images
                // from the previous CacheFirst runtime cache.
                cacheName: 'q25-static-assets-v2',
                expiration: {maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
          ],
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
