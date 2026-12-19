import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { Repository } = require("../server/repository.cjs");
const {
  createCore,
} = require("../uniCloud-aliyun/cloudfunctions/withus/core.cjs");
test("model latency does not hold a DB transaction and audit has no private text", async () => {
  const repo = new Repository(":memory:");
  let active = false;
  const original = repo.transaction.bind(repo);
  repo.transaction = (fn) =>
    original(async (tx) => {
      active = true;
      try {
        return await fn(tx);
      } finally {
        active = false;
      }
    });
  const model = {
    proposal: async () => {
      assert.equal(active, false);
      return { text: "中立建议", source: "model" };
    },
    analyze: async () => ({ text: "建议", source: "model" }),
  };
  const api = createCore(repo, { model });
  const a = (
    await api({
      action: "register",
      email: "safe",
      name: "A",
      password: "long-password",
    })
  ).data;
  const t = (
    await api({
      action: "createTrip",
      token: a.token,
      form: {
        name: "t",
        destination: "x",
        startDate: "2026-12-12",
        endDate: "2026-12-12",
        budget: 10000,
      },
    })
  ).data;
  const f = await api({
    action: "submitFeedback",
    token: a.token,
    tripId: t.id,
    text: "仅本人原始私密内容",
  });
  assert.equal(f.ok, true);
  const logs = await original((tx) => tx.list("agent_logs"));
  assert.equal(logs.length, 1);
  assert.ok(!JSON.stringify(logs).includes("仅本人原始私密内容"));
  repo.close();
});
test("explicit consent required for writes", async () => {
  const repo = new Repository(":memory:"),
    api = createCore(repo);
  const a = (
    await api({
      action: "register",
      email: "consent",
      name: "A",
      password: "long-password",
    })
  ).data;
  const t = (
    await api({
      action: "createTrip",
      token: a.token,
      form: {
        name: "t",
        destination: "x",
        startDate: "2026-12-12",
        endDate: "2026-12-12",
        budget: 10000,
      },
    })
  ).data;
  assert.equal(
    (
      await api({
        action: "saveTrip",
        token: a.token,
        tripId: t.id,
        version: t.version,
        trip: { budget: 20000 },
      })
    ).ok,
    false,
  );
  repo.close();
});
test("null collection patches cannot corrupt shared trip structure", async () => {
  const repo = new Repository(":memory:"),
    api = createCore(repo);
  const a = (
    await api({
      action: "register",
      email: "nulls",
      name: "A",
      password: "long-password",
    })
  ).data;
  const t = (
    await api({
      action: "createTrip",
      token: a.token,
      form: {
        name: "t",
        destination: "x",
        startDate: "2026-12-12",
        endDate: "2026-12-12",
        budget: 10000,
      },
    })
  ).data;
  for (const key of ["itinerary", "favorites", "bills", "tasks", "statuses"]) {
    const r = await api({
      action: "saveTrip",
      token: a.token,
      tripId: t.id,
      version: t.version,
      trip: { [key]: null },
      confirmed: true,
    });
    assert.equal(r.ok, false, key);
  }
  repo.close();
});
test("outsiders cannot write and members cannot forge another users task or status", async () => {
  const repo = new Repository(":memory:"),
    api = createCore(repo);
  const reg = async (email) =>
    (
      await api({
        action: "register",
        email,
        name: email,
        password: "long-password",
      })
    ).data;
  const a = await reg("owner"),
    b = await reg("member"),
    c = await reg("outsider");
  let t = (
    await api({
      action: "createTrip",
      token: a.token,
      form: {
        name: "t",
        destination: "x",
        startDate: "2026-12-12",
        endDate: "2026-12-12",
        budget: 10000,
      },
    })
  ).data;
  t = (await api({ action: "joinTrip", token: b.token, code: t.inviteCode }))
    .data;
  const write = (who, trip) =>
    api({
      action: "saveTrip",
      token: who.token,
      tripId: t.id,
      version: t.version,
      trip,
      confirmed: true,
    });
  assert.equal((await write(c, { budget: 10 })).code, "FORBIDDEN");
  assert.equal(
    (await write(b, { statuses: { ...t.statuses, [a.user.id]: "有点累" } }))
      .code,
    "FORBIDDEN",
  );
  assert.equal(
    (
      await write(b, {
        tasks: [
          { id: "task", title: "代替他人认领", owner: a.user.id, done: false },
        ],
      })
    ).code,
    "FORBIDDEN",
  );
  const f = (
    await api({
      action: "submitFeedback",
      token: a.token,
      tripId: t.id,
      text: "私人原文",
    })
  ).data;
  assert.equal(
    (
      await api({
        action: "publishFeedback",
        token: b.token,
        feedbackId: f.id,
        confirmed: true,
      })
    ).code,
    "FORBIDDEN",
  );
  assert.equal(
    (
      await api({
        action: "publishFeedback",
        token: a.token,
        feedbackId: f.id,
        confirmed: false,
      })
    ).ok,
    false,
  );
  repo.close();
});
test("travel updated during model analysis invalidates the preview", async () => {
  const repo = new Repository(":memory:");
  let mutate;
  const api = createCore(repo, {
    model: {
      analyze: async () => {
        await mutate();
        return { text: "建议", source: "model" };
      },
    },
  });
  const a = (
    await api({
      action: "register",
      email: "stale",
      name: "A",
      password: "long-password",
    })
  ).data;
  const t = (
    await api({
      action: "createTrip",
      token: a.token,
      form: {
        name: "t",
        destination: "x",
        startDate: "2026-12-12",
        endDate: "2026-12-12",
        budget: 10000,
      },
    })
  ).data;
  mutate = () =>
    api({
      action: "saveTrip",
      token: a.token,
      tripId: t.id,
      version: t.version,
      trip: { budget: 20000 },
      confirmed: true,
    });
  const result = await api({
    action: "analyze",
    useAI: true,
    token: a.token,
    tripId: t.id,
    day: 0,
  });
  assert.equal(result.code, "CONFLICT");
  repo.close();
});
