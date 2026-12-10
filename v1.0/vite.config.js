import { defineConfig } from "vite";
import uni from "@dcloudio/vite-plugin-uni";
export default defineConfig({
  plugins: [uni.default ? uni.default() : uni()],
  server: {
    host: "0.0.0.0",
    port: 5174,
    strictPort: true,
    proxy: {
      "/api": {
        target: process.env.WITHUS_PROXY_TARGET || "http://127.0.0.1:8787",
        changeOrigin: false,
      },
    },
  },
});
