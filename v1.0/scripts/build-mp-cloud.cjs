// Build the mini program against the uniCloud function instead of the local HTTP API.
const { spawn } = require("node:child_process");
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const child = spawn(npx, ["uni", "build", "-p", "mp-weixin"], {
  stdio: "inherit",
  env: { ...process.env, VITE_WITHUS_API_URL: "unicloud" },
});
child.once("exit", (code) => {
  process.exit(code || 0);
});
child.once("error", (e) => {
  console.error(e.message);
  process.exit(1);
});
