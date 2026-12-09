import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { startServer } = require("../server/index.cjs");
test("HTTP persistence, identity, privacy, protected fields and CAS", async () => {
  const dir = mkdtempSync(join(tmpdir(), "withus-"));
  let app = await startServer({ port: 0, dbPath: join(dir, "db.sqlite") });
  const api = async (action, args = {}) => {
    const r = await fetch(`http://127.0.0.1:${app.port}/api`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        confirmed: action === "saveTrip",
        ...args,
      }),
    });
    return r.json();
  };
  try {
    const a = (
      await api("register", {
        email: "a@example.com",
        name: "A",
        password: "longpassword1",
      })
    ).data;
    const b = (
      await api("register", {
        email: "b@example.com",
        name: "B",
        password: "longpassword2",
      })
    ).data;
    assert.ok(a.token);
    let trip = (
      await api("createTrip", {
        token: a.token,
        form: {
          name: "Trip",
          destination: "泉州",
          startDate: "2026-12-12",
          endDate: "2026-12-13",
          budget: 100000,
        },
      })
    ).data;
    assert.equal(
      (await api("getTrip", { token: b.token, tripId: trip.id })).code,
      "FORBIDDEN",
    );
    trip = (await api("joinTrip", { token: b.token, code: trip.inviteCode }))
      .data;
    const f = (
      await api("submitFeedback", {
        token: a.token,
        tripId: trip.id,
        text: "私密原文",
      })
    ).data;
    assert.equal(
      (await api("getFeedback", { token: b.token, feedbackId: f.id })).code,
      "FORBIDDEN",
    );
    assert.ok(
      !JSON.stringify(
        (await api("getTrip", { token: b.token, tripId: trip.id })).data,
      ).includes("私密原文"),
    );
    assert.equal(
      (
        await api("saveTrip", {
          token: a.token,
          tripId: trip.id,
          version: trip.version,
          trip: {
            proposals: [{ draft: { confirmations: [a.user.id, b.user.id] } }],
          },
        })
      ).ok,
      false,
    );
    const saved = await api("saveTrip", {
      token: a.token,
      tripId: trip.id,
      version: trip.version,
      trip: { budget: 200000 },
    });
    assert.equal(saved.ok, true);
    assert.equal(
      (
        await api("saveTrip", {
          token: b.token,
          tripId: trip.id,
          version: trip.version,
          trip: { budget: 300000 },
        })
      ).code,
      "CONFLICT",
    );
    assert.equal(
      (
        await api("saveTrip", {
          token: a.token,
          tripId: trip.id,
          version: saved.data.version,
          trip: {
            favorites: [{ id: "f", title: "place", likes: [b.user.id] }],
          },
        })
      ).ok,
      false,
    );
    await app.close();
    app = await startServer({ port: 0, dbPath: join(dir, "db.sqlite") });
    assert.equal(
      (await api("getTrip", { token: a.token, tripId: trip.id })).data.budget,
      200000,
    );
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
