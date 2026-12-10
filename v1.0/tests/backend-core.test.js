import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url),
  { Repository } = require("../server/repository.cjs"),
  { createCore } = require("../uniCloud-alipay/cloudfunctions/withus/core.cjs");
const form = {
  name: "Trip",
  destination: "泉州",
  startDate: "2026-12-12",
  endDate: "2026-12-13",
  budget: 100000,
};
async function setup() {
  const repo = new Repository(":memory:"),
    call = createCore(repo);
  const a = (
      await call({
        action: "register",
        email: "a",
        password: "password123",
        name: "甲",
      })
    ).data,
    b = (
      await call({
        action: "register",
        email: "b",
        password: "password123",
        name: "乙",
      })
    ).data;
  let t = (await call({ action: "createTrip", token: a.token, form })).data;
  t = (await call({ action: "joinTrip", token: b.token, code: t.inviteCode }))
    .data;
  return { repo, call, a, b, t };
}
test("private preview, explicit publication, all-members consent, stale drafts and undo", async () => {
  const { repo, call, a, b, t } = await setup();
  try {
    const request = (action, args = {}, who = a) =>
      call({
        action,
        token: who.token,
        tripId: t.id,
        confirmed: ["saveTrip", "confirmProposal"].includes(action),
        ...args,
      });
    const itinerary = [
      [
        {
          id: "x",
          title: "早起游览",
          location: "公园",
          start: "07:00",
          end: "08:00",
          kind: "活动",
          type: "共同活动",
          travel: 15,
          notes: "",
        },
      ],
      [],
    ];
    assert.equal(
      (await request("saveTrip", { version: t.version, trip: { itinerary } }))
        .ok,
      true,
    );
    const preview = (await request("analyze", { day: 0 })).data;
    assert.equal(preview.source, "rules");
    assert.ok(preview.draft);
    assert.equal((await request("getTrip", {}, b)).data.proposals.length, 0);
    assert.equal(
      (
        await request(
          "publishProposal",
          { proposalId: preview.id, confirmed: true },
          b,
        )
      ).code,
      "FORBIDDEN",
    );
    assert.equal(
      (await request("publishProposal", { proposalId: preview.id })).ok,
      false,
    );
    assert.equal(
      (
        await request("publishProposal", {
          proposalId: preview.id,
          confirmed: true,
        })
      ).ok,
      true,
    );
    assert.equal(
      (
        await request("applyProposal", {
          proposalId: preview.id,
          confirmed: true,
        })
      ).ok,
      false,
    );
    assert.equal(
      (await request("confirmProposal", { proposalId: preview.id })).ok,
      true,
    );
    assert.equal(
      (
        await request("applyProposal", {
          proposalId: preview.id,
          confirmed: true,
        })
      ).ok,
      false,
    );
    assert.equal(
      (await request("confirmProposal", { proposalId: preview.id }, b)).ok,
      true,
    );
    let applied = await request("applyProposal", {
      proposalId: preview.id,
      confirmed: true,
    });
    assert.equal(applied.ok, true);
    assert.notDeepEqual(applied.data.itinerary, itinerary);
    assert.equal((await request("undoProposal")).ok, false);
    const undone = await request("undoProposal", { confirmed: true });
    assert.deepEqual(undone.data.itinerary, itinerary);
    const p = (await request("analyze", { day: 0 })).data;
    const current = (await request("getTrip")).data;
    await request("saveTrip", {
      version: current.version,
      trip: { itinerary: [[{ ...itinerary[0][0], title: "改名" }], []] },
    });
    assert.equal(
      (await request("publishProposal", { proposalId: p.id, confirmed: true }))
        .ok,
      false,
    );
  } finally {
    repo.close();
  }
});
test("auth throttle, expiry, logout, validation and model quota", async () => {
  const { repo, call, a, b, t } = await setup();
  try {
    const request = (action, args = {}, who = a) =>
      call({
        action,
        token: who.token,
        tripId: t.id,
        confirmed: ["saveTrip", "confirmProposal"].includes(action),
        ...args,
      });
    assert.equal(
      (
        await call({
          action: "register",
          email: "c",
          password: "short",
          name: "丙",
        })
      ).ok,
      false,
    );
    for (let i = 0; i < 10; i++)
      assert.equal(
        (await call({ action: "login", email: "a", password: "wrongpassword" }))
          .code,
        "AUTH",
      );
    assert.equal(
      (await call({ action: "login", email: "a", password: "password123" }))
        .code,
      "RATE_LIMIT",
    );
    for (const trip of [
      { budget: 1.5 },
      {
        bills: [
          {
            id: "b",
            title: "餐费",
            amount: 100,
            payer: a.user.id,
            participants: ["outsider"],
            date: form.startDate,
          },
        ],
      },
      {
        tasks: [
          { id: "t", title: "他人的任务", owner: b.user.id, done: false },
        ],
      },
      { statuses: { [a.user.id]: "好", [b.user.id]: "不好" } },
    ])
      assert.equal(
        (await request("saveTrip", { version: t.version, trip })).ok,
        false,
      );
    for (let i = 0; i < 20; i++)
      assert.equal(
        (await request("submitFeedback", { text: "想休息" })).ok,
        true,
      );
    assert.equal(
      (await request("submitFeedback", { text: "想休息" })).code,
      "RATE_LIMIT",
    );
    await request("logout");
    assert.equal((await request("getTrip")).code, "AUTH");
    await repo.transaction(async (tx) => {
      for (const session of await tx.list("sessions")) {
        session.expires = 0;
        const crypto = require("crypto");
        await tx.put(
          "sessions",
          crypto.createHash("sha256").update(b.token).digest("hex"),
          session,
        );
      }
    });
    assert.equal((await request("getTrip", {}, b)).code, "AUTH");
  } finally {
    repo.close();
  }
});
