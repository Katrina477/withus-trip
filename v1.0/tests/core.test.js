import test from "node:test";
import assert from "node:assert/strict";
import { checkTimeConflicts, analyzeSchedule } from "../src/utils/schedule.js";
import { calculateSettlement, toCents } from "../src/utils/money.js";
import { permit } from "../src/agent/Permission.js";
import { trigger } from "../src/agent/Trigger.js";
import { makeDemo } from "../src/data/demo.js";
import { MockProvider } from "../src/agent/ModelProvider.js";
import { optimizeSchedule, validateActivity } from "../src/utils/schedule.js";
test("overlap detection includes nested intervals but excludes touching endpoints", () => {
  const a = [
    { id: 1, start: "09:00", end: "12:00" },
    { id: 2, start: "10:00", end: "11:00" },
    { id: 3, start: "11:00", end: "12:30" },
  ];
  assert.equal(checkTimeConflicts(a).length, 2);
});
test("analysis uses supplied duration and marks unavailable distance", () => {
  const r = analyzeSchedule([
    {
      id: 1,
      title: "Museum",
      start: "06:00",
      end: "13:00",
      type: "共同活动",
      kind: "活动",
    },
  ]);
  assert.equal(r.duration, 420);
  assert.ok(r.issues.some((x) => x.includes("过早")));
  assert.ok(r.unknown.includes("步行距离"));
});
test("integer split conserves every cent and transfers clear balances", () => {
  const r = calculateSettlement(
    [{ amount: 100, payer: "a", participants: ["a", "b", "c"] }],
    ["a", "b", "c"],
  );
  assert.equal(r.balances.a, 66);
  assert.equal(
    r.transfers.reduce((s, x) => s + x.amount, 0),
    66,
  );
  const remaining = { ...r.balances };
  r.transfers.forEach((t) => {
    remaining[t.from] += t.amount;
    remaining[t.to] -= t.amount;
  });
  assert.deepEqual(Object.values(remaining), [0, 0, 0]);
  assert.equal(toCents("10.09"), 1009);
  assert.throws(() => toCents("1.999"));
  assert.throws(() => toCents("-1"));
});
test("permission denies irreversible or private actions and requires explicit confirmation", () => {
  assert.equal(permit("analyze"), true);
  assert.equal(permit("applyItinerary"), false);
  assert.equal(permit("applyItinerary", true), true);
  assert.equal(permit("shareRawFeedback", true), false);
  assert.equal(permit("pay", true), false);
  assert.equal(permit("shareProposal"), false);
});
test("quiet mode does not react to events; butler produces a draft without mutating official itinerary", () => {
  const state = makeDemo();
  state.settings.mode = "quiet";
  assert.equal(trigger(state, "itinerary"), null);
  assert.equal(state.events.length, 0);
  assert.ok(trigger(state, "requested"));
  state.settings.mode = "butler";
  const original = JSON.stringify(state.itinerary);
  assert.ok(trigger(state, "itinerary").draft);
  assert.equal(JSON.stringify(state.itinerary), original);
});
test("Day 2 draft resolves overlap, adds lunch, and leaves original data unchanged", () => {
  const day = makeDemo().itinerary[1];
  const before = JSON.stringify(day);
  const draft = optimizeSchedule(day);
  draft.forEach(validateActivity);
  assert.equal(checkTimeConflicts(draft).length, 0);
  assert.ok(
    draft.some(
      (a) => a.kind === "用餐" && a.start < "14:00" && a.end > "11:00",
    ),
  );
  assert.equal(JSON.stringify(day), before);
});
test("invalid money and malformed bills are rejected", () => {
  for (const input of ["", "0", "NaN", "Infinity", "1e3", "-0.01", "1000001"])
    assert.throws(() => toCents(input));
  assert.throws(() =>
    calculateSettlement([{ amount: 100, payer: "a", participants: [] }], ["a"]),
  );
  assert.throws(() =>
    calculateSettlement(
      [{ amount: 100, payer: "b", participants: ["a"] }],
      ["a"],
    ),
  );
});
test("randomized integer ledgers conserve money and settlement clears all member balances", () => {
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed;
  };
  const ids = ["a", "b", "c", "d"];
  for (let i = 0; i < 100; i++) {
    const bills = Array.from({ length: 20 }, () => ({
      amount: (rand() % 100000) + 1,
      payer: ids[rand() % 4],
      participants: ids.slice(0, (rand() % 4) + 1),
    }));
    const r = calculateSettlement(bills, ids);
    assert.equal(
      Object.values(r.balances).reduce((a, b) => a + b, 0),
      0,
    );
    r.transfers.forEach((t) => {
      assert.ok(Number.isInteger(t.amount) && t.amount > 0);
      r.balances[t.from] += t.amount;
      r.balances[t.to] -= t.amount;
    });
    assert.ok(Object.values(r.balances).every((n) => n === 0));
  }
});
test("private provider never reflects raw feedback in public proposal", async () => {
  const original = "每天都这么早起，我真的很累。";
  const p = await new MockProvider().createProposal(original);
  assert.ok(p.includes("推迟集合时间"));
  assert.ok(!p.includes(original));
});
test("draft respects incoming transport and rejects plans that exceed one day", () => {
  const items = [
    {
      id: "1",
      title: "A",
      start: "09:00",
      end: "10:00",
      location: "A",
      travel: "",
      kind: "活动",
    },
    {
      id: "2",
      title: "B",
      start: "10:00",
      end: "11:00",
      location: "B",
      travel: 180,
      kind: "活动",
    },
  ];
  assert.ok(
    !analyzeSchedule(optimizeSchedule(items)).issues.some((x) =>
      x.includes("少于填写"),
    ),
  );
  assert.throws(
    () =>
      optimizeSchedule(
        Array.from({ length: 20 }, (_, i) => ({ ...items[0], id: String(i) })),
      ),
    /一天/,
  );
});
