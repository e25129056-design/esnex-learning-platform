import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const analyze = mode === "analyze" || env.ANALYZE === "true";

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: [
          "icon.svg",
          "apple-touch-icon.png",
          "pwa-192x192.png",
          "pwa-512x512.png",
          "pwa-maskable-512x512.png",
        ],
        manifest: {
          id: "/",
          name: "ESNEX Learning",
          short_name: "ESNEX",
          description:
            "Prepare for WASSCE with online courses, realistic assessments, and protected offline lecture viewing.",
          theme_color: "#082B59",
          background_color: "#071326",
          display: "standalone",
          start_url: "/",
          scope: "/",
          icons: [
            {
              src: "/pwa-192x192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/pwa-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/pwa-maskable-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
        workbox: {
          // App-shell assets only; exclude heavy hero/subject media, videos, and API responses.
          globPatterns: ["**/*.{js,css,html,woff,woff2}"],
          globIgnores: ["**/stats.html", "**/questions/**", "**/audio/**"],
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/uploads\//,
            /^\/questions\//,
            /^\/audio\//,
            /^\/health$/,
            /^\/payment/,
            /^\/assessment-payment/,
            /^\/sitemap\.xml$/,
            /^\/robots\.txt$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "google-fonts-cache",
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "gstatic-fonts-cache",
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
          // Never intercept/cache API requests, auth endpoints, payments, or hosted videos.
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        },
        devOptions: {
          enabled: false,
          type: "module",
        },
      }),
      analyze &&
        visualizer({
          filename: "dist/stats.html",
          open: false,
          gzipSize: true,
          brotliSize: true,
        }),
    ].filter(Boolean),
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: "react-vendor",
                test: /(vite[\\/]preload-helper|[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/])/,
                priority: 40,
              },
              {
                name: "ui-vendor",
                test: /[\\/]node_modules[\\/](lucide-react|react-hot-toast|axios|clsx|tailwind-merge)[\\/]/,
                priority: 25,
              },
              {
                name: "markdown-vendor",
                test: /[\\/]node_modules[\\/](react-markdown|remark-|rehype-|micromark|mdast|unist|hast|vfile|unified|bail|trough|decode-named-character-reference|character-entities|property-information|space-separated-tokens|comma-separated-tokens|estree-util|devlop|is-plain-obj|parse-entities|stringify-entities|ccount|zwitch|longest-streak|markdown-table|inline-style-parser|style-to-js|style-to-object)/,
                priority: 25,
              },
              {
                name: "pdf-html2canvas",
                test: /[\\/]node_modules[\\/]html2canvas[\\/]/,
                priority: 30,
              },
              {
                name: "pdf-canvg",
                test: /[\\/]node_modules[\\/](canvg|svg-pathdata|rgbcolor|stackblur-canvas|raf|core-js|performance-now)[\\/]/,
                priority: 28,
              },
              {
                name: "pdf-jspdf",
                test: /[\\/]node_modules[\\/](jspdf|fflate|fast-png|iobuffer|pako|dompurify|btoa|atob)[\\/]/,
                priority: 26,
              },
              {
                name: "charts-d3",
                test: /[\\/]node_modules[\\/](d3-|victory-vendor|internmap|robust-predicates|delaunator)[\\/]/,
                priority: 28,
              },
              {
                name: "charts-state",
                test: /[\\/]node_modules[\\/](@reduxjs|redux|react-redux|reselect|immer|use-sync-external-store|es-toolkit|eventemitter3|decimal\.js-light|tiny-invariant)[\\/]/,
                priority: 26,
              },
              {
                name: "charts-recharts",
                test: /[\\/]node_modules[\\/]recharts[\\/]/,
                priority: 25,
              },
            ],
          },
        },
      },
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      strictPort: true,
      allowedHosts: true,
      proxy: {
        "/api": {
          target: env.VITE_DEV_API_PROXY_TARGET || "http://127.0.0.1:5001",
          changeOrigin: true,
          secure: false,
        },
        "/uploads": {
          target: env.VITE_DEV_API_PROXY_TARGET || "http://127.0.0.1:5001",
          changeOrigin: true,
          secure: false,
        },
        "/audio": {
          target: env.VITE_DEV_API_PROXY_TARGET || "http://127.0.0.1:5001",
          changeOrigin: true,
          secure: false,
        },
        "/questions": {
          target: env.VITE_DEV_API_PROXY_TARGET || "http://127.0.0.1:5001",
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
