import { defineConfig } from "vite";
import uni from "@dcloudio/vite-plugin-uni";
// Only HBuilderX supplies the linked space. Explicit LAN builds keep their endpoint.
if (process.env.UNI_PLATFORM === "mp-weixin" && !process.env.VITE_WITHUS_API_URL) {
  const spaces = JSON.parse(process.env.UNI_CLOUD_SPACES || "[]");
  if (spaces[0]?.provider === "alipay" && spaces[0]?.name === "withus") {
    process.env.VITE_WITHUS_API_URL = "unicloud";
  }
}
export default defineConfig({
  build: process.env.UNI_PLATFORM === "mp-weixin" ? { minify: false } : {},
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
