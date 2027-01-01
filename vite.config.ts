import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import viteCompression from 'vite-plugin-compression';

const NON_PRECACHE_URLS = new Set(['version.json', 'manifest.webmanifest']);
const NON_PRECACHE_PATTERNS = [
  /^assets\/web-llm\.worker-.*\.js(?:\.map)?$/,
  // Big pieces few visits need. They download when their feature opens, not behind everyone's first visit.
  /^assets\/(?:web-llm|tesseract|jspdf|MeadowSim|AdminDevTool|email-template-editor|use-rendered-email)[-.].*\.js$/,
];

const shouldPrecache = (url: string) => (
  !NON_PRECACHE_URLS.has(url) &&
  !NON_PRECACHE_PATTERNS.some((pattern) => pattern.test(url))
);

/** Libraries every page needs. Anything else is split along the page that uses it. */
const VENDOR_CHUNKS: Record<string, string> = {
  react: 'vendor-react',
  'react-dom': 'vendor-react',
  scheduler: 'vendor-react',
  'react-router': 'vendor-react',
  '@refinedev/core': 'vendor-refine',
  '@refinedev/react-router': 'vendor-refine',
  '@refinedev/supabase': 'vendor-refine',
  '@tanstack/react-query': 'vendor-refine',
  '@tanstack/query-core': 'vendor-refine',
  '@supabase/supabase-js': 'vendor-supabase',
  '@supabase/auth-js': 'vendor-supabase',
  '@supabase/realtime-js': 'vendor-supabase',
  '@supabase/postgrest-js': 'vendor-supabase',
  '@supabase/storage-js': 'vendor-supabase',
  '@supabase/functions-js': 'vendor-supabase',
  'framer-motion': 'vendor-motion',
  'motion-dom': 'vendor-motion',
  'motion-utils': 'vendor-motion',
  'date-fns': 'vendor-date',
  i18next: 'vendor-i18n',
  'react-i18next': 'vendor-i18n',
  // Loaded on demand only; named so the offline cache can leave it out.
  '@mlc-ai/web-llm': 'web-llm',
};

type PwaManifestEntry = string | { url: string };
type PwaApiPlugin = {
    api?: {
        extendManifestEntries?: (fn: (entries: PwaManifestEntry[]) => PwaManifestEntry[]) => void;
    };
};

const pwaPlugins = VitePWA({
    injectRegister: false,
    registerType: 'autoUpdate',
    includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'google44489daa6fb5786d.html'],
    manifest: {
        name: 'FairPay - Expense Splitting Made Easy',
        short_name: 'FairPay',
        description: 'Split expenses fairly with friends and groups',
        theme_color: '#00716F',
        background_color: '#EDF2F1',
        display: 'standalone',
        icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
    },
    workbox: {
        globPatterns: ['**/*.{js,css,ico,svg,woff2}'],
        globIgnores: [
            '**/version.json',
            '**/manifest.webmanifest',
            '**/web-llm.worker-*.js',
            '**/web-llm.worker-*.js.map',
        ],
        manifestTransforms: [
            async (entries) => ({
                manifest: entries.filter(({ url }) => shouldPrecache(url)),
                warnings: [],
            }),
        ],
        navigateFallback: null,
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024, // 10 MB — covers large vendor/web-llm chunks
        runtimeCaching: [
            // Navigation requests always go to network (SPA)
            {
                urlPattern: ({ request }) => request.mode === 'navigate',
                handler: 'NetworkOnly',
            },
            // Google Fonts stylesheet — serve from cache, revalidate in background
            {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                handler: 'StaleWhileRevalidate',
                options: {
                    cacheName: 'google-fonts-stylesheets',
                    expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                    },
                    cacheableResponse: { statuses: [0, 200] },
                },
            },
            // Google Fonts files — cache-first, virtually immutable
            {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                    cacheName: 'google-fonts-files',
                    expiration: {
                        maxEntries: 30,
                        maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                    },
                    cacheableResponse: { statuses: [0, 200] },
                },
            },
            // Local woff2/woff/ttf fonts (precached by globPatterns, but belt-and-suspenders)
            {
                urlPattern: /\.(woff2?|ttf|otf|eot)$/i,
                handler: 'CacheFirst',
                options: {
                    cacheName: 'font-cache',
                    expiration: {
                        maxEntries: 20,
                        maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                    },
                    cacheableResponse: { statuses: [0, 200] },
                },
            },
            // Supabase REST API — network-first with fast fallback to cache
            {
                urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/.*/i,
                handler: 'NetworkFirst',
                options: {
                    cacheName: 'supabase-api-cache',
                    expiration: {
                        maxEntries: 150,
                        maxAgeSeconds: 60 * 5, // 5 minutes
                    },
                    // Fall back to cache quickly so offline/slow connections still work
                    networkTimeoutSeconds: 4,
                },
            },
            // Supabase Storage (avatars, attachments) — serve stale, update in background
            {
                urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/.*/i,
                handler: 'StaleWhileRevalidate',
                options: {
                    cacheName: 'supabase-storage-cache',
                    expiration: {
                        maxEntries: 300,
                        maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
                    },
                    cacheableResponse: { statuses: [0, 200] },
                },
            },
            // Images with a fixed name (logo, illustrations, third-party): show the saved one, fetch the current one behind it
            {
                urlPattern: /\.(png|jpg|jpeg|svg|gif|webp|avif|ico)$/i,
                handler: 'StaleWhileRevalidate',
                options: {
                    cacheName: 'image-cache',
                    expiration: {
                        maxEntries: 150,
                        maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
                    },
                    cacheableResponse: { statuses: [0, 200] },
                },
            },
        ],
    },
});

const pwaApiPlugin = pwaPlugins[0] as PwaApiPlugin | undefined;
let hasPatchedPrecacheEntries = false;

export default defineConfig({
  define: {
    'import.meta.env.VITE_BUILD_HASH': JSON.stringify(process.env.VITE_BUILD_HASH || 'local-dev'),
  },
  plugins: [
    react(),
    tailwindcss(),

    ...pwaPlugins,
    {
        name: 'strip-pwa-metadata-from-precache',
        apply: 'build',
        buildStart() {
            if (hasPatchedPrecacheEntries) {
                return;
            }

            pwaApiPlugin?.api?.extendManifestEntries?.((entries) => (
                entries.filter((entry) => {
                    const url = typeof entry === 'string' ? entry : entry.url;
                            return shouldPrecache(url);
                })
            ));
            hasPatchedPrecacheEntries = true;
        },
    },
    viteCompression({
        verbose: true,
        disable: false,
        threshold: 10240, // Only compress files > 10KB
        algorithm: 'gzip',
        ext: '.gz',
        deleteOriginFile: false,
    }),
    viteCompression({
        verbose: true,
        disable: false,
        threshold: 10240,
        algorithm: 'brotliCompress',
        ext: '.br',
        deleteOriginFile: false,
    }),
  ],
    server: {
        port: parseInt(process.env.PORT || '3000', 10),
        host: true,
        strictPort: false,
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    optimizeDeps: {
        include: [
            'react',
            'react-dom',
            'react-router',
            '@supabase/supabase-js',
            '@refinedev/core',
            'date-fns',
        ],
        exclude: ['@refinedev/devtools', '@mlc-ai/web-llm'],
    },
    build: {
        target: 'esnext',

        cssMinify: 'lightningcss',
        cssCodeSplit: true,

        chunkSizeWarningLimit: 1000,

        minify: 'esbuild',

        esbuild: {
            drop: ['console', 'debugger'],
            legalComments: 'none',
        },

        sourcemap: false,

        rollupOptions: {
            output: {
                entryFileNames: 'assets/[name]-[hash].js',
                chunkFileNames: 'assets/[name]-[hash].js',
                assetFileNames: 'assets/[name]-[hash].[ext]',
                manualChunks(id: string) {
                    // Match the package itself, not the path: pnpm folder names list peers too
                    // (`recharts@3_react-dom@19`), which used to pull most libraries into vendor-react.
                    const name = id.split(/[\\/]node_modules[\\/]/).slice(1).pop()?.match(/^(@[^\\/]+[\\/])?[^\\/]+/)?.[0].replace('\\', '/');
                    return name ? VENDOR_CHUNKS[name] : undefined;
                },
            },

            treeshake: {
                moduleSideEffects: true,
                propertyReadSideEffects: false,
            },
        },

        reportCompressedSize: true,
    },
});
