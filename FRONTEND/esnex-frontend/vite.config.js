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
