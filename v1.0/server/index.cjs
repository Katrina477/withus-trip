const http = require("node:http"),
  path = require("node:path"),
  fs = require("node:fs");
const { Repository } = require("./repository.cjs");
const {
  createCore,
} = require("../uniCloud-alipay/cloudfunctions/withus/core.cjs");
async function startServer({
  port = Number(process.env.PORT || 8787),
  dbPath = process.env.WITHUS_DB || path.join(__dirname, "data/withus.sqlite"),
  host = process.env.WITHUS_HOST || "127.0.0.1",
  allowedOrigins = (
    process.env.WITHUS_ALLOWED_ORIGINS ||
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:5175,http://127.0.0.1:5175"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  secureCookie = process.env.NODE_ENV === "production" ||
    process.env.WITHUS_COOKIE_SECURE === "true",
} = {}) {
  if (
    process.env.NODE_ENV === "production" &&
    (!process.env.WITHUS_ALLOWED_ORIGINS ||
      allowedOrigins.some((o) => !o.startsWith("https://")))
  )
    throw Error("生产环境必须配置 HTTPS WITHUS_ALLOWED_ORIGINS");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const repo = new Repository(dbPath),
    api = createCore(repo);
  const server = http.createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    const allowed = allowedOrigins;
    if (allowed.includes(req.headers.origin))
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-WithUs-Web");
    res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    if (req.url != "/api" || req.method !== "POST") {
      res.writeHead(404);
      return res.end(
        JSON.stringify({ ok: false, error: "Not found", code: "NOT_FOUND" }),
      );
    }
    let body = "";
    try {
      const web = req.headers["x-withus-web"] === "1";
      const cookieToken = (req.headers.cookie || "")
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith("withus_session="))
        ?.slice("withus_session=".length);
      if (
        (web || cookieToken) &&
        (!web ||
          !allowed.includes(req.headers.origin) ||
          !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
      ) {
        res.writeHead(403);
        return res.end(
          JSON.stringify({
            ok: false,
            code: "ORIGIN",
            error: "请求来源或格式不受信任",
          }),
        );
      }
      for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > 262144) throw Error("请求过大");
      }
      const input = JSON.parse(body);
      if (web) input.token = cookieToken || "";
      const result = await api(input);
      const setCookie = (value, age) =>
        res.setHeader(
          "Set-Cookie",
          `withus_session=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${secureCookie ? "; Secure" : ""}`,
        );
      if (
        web &&
        result.ok &&
        ["guest", "login", "register"].includes(input.action)
      ) {
        if (cookieToken) await api({ action: "logout", token: cookieToken });
        setCookie(result.data.token, 7 * 86400);
        delete result.data.token;
      } else if (
        web &&
        ((input.action === "logout" && result.ok) || result.code === "AUTH")
      ) {
        setCookie("", 0);
      }
      res.end(JSON.stringify(result));
    } catch (e) {
      res.writeHead(400);
      res.end(
        JSON.stringify({
          ok: false,
          error: "无效请求或请求过大",
          code: "BAD_REQUEST",
        }),
      );
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });
  return {
    port: server.address().port,
    close: () =>
      new Promise((resolve, reject) =>
        server.close((e) => {
          repo.close();
          e ? reject(e) : resolve();
        }),
      ),
  };
}
if (require.main === module)
  startServer().then((s) =>
    console.log("WithUs API http://127.0.0.1:" + s.port + "/api"),
  );
module.exports = { startServer };
