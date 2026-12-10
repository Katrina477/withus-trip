// Development-only LAN entry: one browser origin, private backend, no credentials in URLs.
const os = require("node:os");
const net = require("node:net");
const { spawn } = require("node:child_process");
const isPrivate = (ip) =>
  /^10\./.test(ip) ||
  /^192\.168\./.test(ip) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
const addresses = Object.entries(os.networkInterfaces()).flatMap(
  ([name, rows]) =>
    rows
      .filter((a) => a.family === "IPv4" && !a.internal && isPrivate(a.address))
      .map((a) => ({ name, address: a.address })),
);
const extraOrigins = (process.env.WITHUS_ALLOWED_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const origins = [
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  ...addresses.map((a) => `http://${a.address}:5174`),
  ...extraOrigins,
];
async function free(port) {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", () =>
      reject(Error(`端口 ${port} 已占用，请先停止已有 WithUs 服务后重试。`)),
    );
    s.listen(port, "0.0.0.0", () => s.close(resolve));
  });
}
(async () => {
  await free(8787);
  await free(5174);
  const env = {
    ...process.env,
    NODE_ENV: "development",
    WITHUS_COOKIE_SECURE: "false",
    VITE_WITHUS_API_URL: "/api",
    WITHUS_PROXY_TARGET: "http://127.0.0.1:8787",
    PORT: "8787",
    WITHUS_HOST: "127.0.0.1",
    WITHUS_ALLOWED_ORIGINS: origins.join(","),
  };
  const api = spawn(process.execPath, ["server/index.cjs"], {
    stdio: "inherit",
    env,
    windowsHide: true,
  });
  const h5 =
    process.platform === "win32"
      ? spawn(
          "cmd.exe",
          ["/d", "/s", "/c", "npm run dev:h5 -- --port 5174 --strictPort"],
          { stdio: "inherit", env, windowsHide: true },
        )
      : spawn(
          "npm",
          ["run", "dev:h5", "--", "--port", "5174", "--strictPort"],
          { stdio: "inherit", env },
        );
  console.log("WithUs 本机：http://localhost:5174/");
  for (const a of addresses)
    console.log(`同一局域网 ${a.name}：http://${a.address}:5174/`);
  console.log(
    "手机服务地址保持 /api。HTTP 仅限可信局域网课堂测试；公网必须 HTTPS。",
  );
  const stop = () => {
    api.kill();
    h5.kill();
  };
  process.once("SIGINT", () => {
    stop();
    process.exit();
  });
  process.once("SIGTERM", () => {
    stop();
    process.exit();
  });
  for (const p of [api, h5]) {
    p.once("error", (e) => {
      console.error(e.message);
      stop();
      process.exitCode = 1;
    });
    p.once("exit", (code) => {
      stop();
      process.exitCode = code || 0;
    });
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
