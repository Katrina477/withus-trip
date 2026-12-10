import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { analyzeSchedule } from "../src/utils/schedule.js";
import { classroomContent } from "../src/data/classroom.js";
const require = createRequire(import.meta.url),
  { Repository } = require("../server/repository.cjs"),
  { createCore } = require("../uniCloud-alipay/cloudfunctions/withus/core.cjs");
test("classroom trip seeds only actual members, empty ledger, and reset requires creator, current version and consent", async () => {
  const repo = new Repository(":memory:"),
    api = createCore(repo);
  try {
    const register = async (name) =>
      (
        await api({
          action: "register",
          email: name,
          password: "classroom-password",
          name,
        })
      ).data;
    const a = await register("A"),
      b = await register("B");
    let r = await api({ action: "createDemoTrip", token: a.token });
    assert.equal(r.ok, true);
    let t = r.data;
    assert.equal(t.destination, "厦门");
    assert.equal(t.members.length, 1);
    assert.equal(t.bills.length, 0);
    assert.equal(t.budget, 120000);
    t = (await api({ action: "joinTrip", token: b.token, code: t.inviteCode }))
      .data;
    assert.equal(t.members.length, 2);
    const reset = (who, extra = {}) =>
      api({
        action: "resetClassroom",
        token: who.token,
        tripId: t.id,
        version: t.version,
        confirmed: true,
        ...extra,
      });
    assert.equal((await reset(b)).code, "FORBIDDEN");
    assert.equal((await reset(a, { confirmed: false })).ok, false);
    assert.equal((await reset(a, { version: t.version - 1 })).code, "CONFLICT");
    r = await reset(a);
    assert.equal(r.ok, true);
    assert.equal(r.data.members.length, 2);
    assert.equal(r.data.inviteCode, t.inviteCode);
  } finally {
    repo.close();
  }
});
test("transport shortfall is calculated and distinguished from heuristic advice", () => {
  const items = classroomContent([{ id: "a" }, { id: "b" }], "2026-12-12")
    .itinerary[0];
  const report = analyzeSchedule(items);
  const transport = report.findings.find((x) => x.type === "transport");
  assert.equal(transport.available, 15);
  assert.equal(transport.required, 30);
  assert.equal(transport.shortfall, 15);
  assert.ok(report.findings.some((x) => x.type === "advisory"));
  const changed = structuredClone(items);
  changed[1].travel = 40;
  assert.equal(
    analyzeSchedule(changed).findings.find((x) => x.type === "transport")
      .shortfall,
    25,
  );
});
test("private requirement becomes editable specific rule proposal, no public raw feedback or unconfirmed sharing", async () => {
  const repo = new Repository(":memory:"),
    api = createCore(repo);
  try {
    const a = (
      await api({
        action: "register",
        email: "feedback-a",
        password: "classroom-password",
        name: "A",
      })
    ).data;
    const b = (
      await api({
        action: "register",
        email: "feedback-b",
        password: "classroom-password",
        name: "B",
      })
    ).data;
    const t = (await api({ action: "createDemoTrip", token: a.token })).data;
    assert.ok(t);
    await api({ action: "joinTrip", token: b.token, code: t.inviteCode });
    const f = (
      await api({
        action: "submitFeedback",
        token: b.token,
        tripId: t.id,
        day: 0,
        text: "下午想休息一下，不想安排太多景点。",
      })
    ).data;
    assert.match(f.proposal, /曾厝垵/);
    assert.match(f.proposal, /可选/);
    assert.match(f.proposal, /一小时/);
    assert.equal(
      (await api({ action: "getFeedback", token: a.token, feedbackId: f.id }))
        .code,
      "FORBIDDEN",
    );
    assert.equal(
      (
        await api({
          action: "publishFeedback",
          token: b.token,
          feedbackId: f.id,
          text: "我的编辑提案",
          confirmed: false,
        })
      ).ok,
      false,
    );
    const published = await api({
      action: "publishFeedback",
      token: b.token,
      feedbackId: f.id,
      text: "建议下午预留一小时自由时间，再讨论是否去曾厝垵。",
      confirmed: true,
    });
    assert.equal(published.ok, true);
    assert.match(published.data.proposals[0].text, /再讨论/);
    assert.equal(published.data.proposals[0].draft, null);
  } finally {
    repo.close();
  }
});
