import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { startServer } = require("../server/index.cjs");
const origin = "http://localhost:5174";
test("HttpOnly web sessions recover identity and selected trip after API restart, then revoke on logout", async () => {
  const dbPath = join(
    mkdtempSync(join(tmpdir(), "withus-session-")),
    "db.sqlite",
  );
  let app = await startServer({ port: 0, dbPath });
  const call = async (action, args = {}, cookie = "") =>
    fetch(`http://127.0.0.1:${app.port}/api`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "X-WithUs-Web": "1",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify({ action, ...args }),
    });
  try {
    const response = await call("register", {
      email: "web@test.invalid",
      password: "session-password",
      name: "Web",
    });
    const cookie = response.headers.get("set-cookie");
    assert.ok(cookie, "registration must set a persistent HttpOnly cookie");
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    assert.match(cookie, /Max-Age=604800/);
    const reg = await response.json();
    assert.equal(reg.data.token, undefined);
    const pair = cookie.split(";")[0];
    const created = await (
      await call(
        "createTrip",
        {
          form: {
            name: "Session trip",
            destination: "泉州",
            startDate: "2026-12-12",
            endDate: "2026-12-13",
            budget: 10000,
          },
        },
        pair,
      )
    ).json();
    assert.equal(created.ok, true);
    await app.close();
    app = await startServer({ port: 0, dbPath });
    const recovered = await (await call("getSession", {}, pair)).json();
    assert.equal(recovered.data.user.id, reg.data.user.id);
    assert.equal(recovered.data.lastTripId, created.data.id);
    const logout = await call("logout", {}, pair);
    assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
    assert.equal(
      (await (await call("getSession", {}, pair)).json()).code,
      "AUTH",
    );
  } finally {
    await app.close();
  }
});
test("cookie authentication rejects CSRF, absent Origin, plain text and body-token substitution", async () => {
  const app = await startServer({ port: 0, dbPath: ":memory:" });
  const post = (data, headers = {}) =>
    fetch(`http://127.0.0.1:${app.port}/api`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "X-WithUs-Web": "1",
        ...headers,
      },
      body: JSON.stringify(data),
    });
  try {
    const reg = await post({
      action: "register",
      email: "csrf@test.invalid",
      password: "session-password",
      name: "CSRF",
    });
    const cookie = reg.headers.get("set-cookie");
    assert.ok(cookie);
    const Cookie = cookie.split(";")[0];
    for (const headers of [
      { Origin: "https://attacker.invalid" },
      { Origin: "" },
      { "X-WithUs-Web": "" },
      { "Content-Type": "text/plain" },
    ]) {
      const denied = await post(
        { action: "listTrips" },
        { Cookie, ...headers },
      );
      assert.equal(denied.status, 403);
    }
    const substituted = await post(
      { action: "getSession", token: "forged" },
      { Cookie },
    );
    assert.equal((await substituted.json()).ok, true);
    const invalid = await post(
      { action: "getSession" },
      { Cookie: "withus_session=forged" },
    );
    assert.equal((await invalid.json()).code, "AUTH");
  } finally {
    await app.close();
  }
});
