import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 60000,
  use: {
    baseURL: process.env.WITHUS_TEST_URL || "http://127.0.0.1:5174",
    viewport: { width: 390, height: 844 },
    headless: true,
    launchOptions: { args: ["--no-proxy-server"] },
  },
  reporter: "list",
  workers: 1,
});
