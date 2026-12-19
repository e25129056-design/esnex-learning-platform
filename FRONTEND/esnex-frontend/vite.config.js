import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const analyze = mode === "analyze" || env.ANALYZE === "true";

  return {
    plugins: [
      react(),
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
