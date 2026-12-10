import test from "node:test";
import assert from "node:assert/strict";
import * as trips from "../src/data/trips.js";
import { calculateSettlement } from "../src/utils/money.js";

test("a new workspace is empty and the sample is a separate two-person trip", () => {
  const w = trips.migrateWorkspace(null, null);
  assert.equal(w.version, 3);
  assert.equal(w.profile, null);
  assert.deepEqual(w.trips, []);
  assert.equal(w.activeTripId, null);
  assert.equal(w.sample, null);

  const s = trips.makeSample();
  assert.equal(s.id, "sample-xiamen");
  assert.equal(s.isSample, true);
  assert.deepEqual(
    s.members.map((m) => [m.id, m.name]),
    [
      ["a", "小夏"],
      ["b", "小林"],
    ],
  );
  assert.equal(s.budget, 120000);
  assert.equal(s.itinerary.length, 2);
  assert.equal(
    s.bills.reduce((sum, b) => sum + b.amount, 0),
    52000,
  );
  assert.deepEqual(
    calculateSettlement(
      s.bills,
      s.members.map((m) => m.id),
    ).transfers,
    [{ from: "b", to: "a", amount: 14000 }],
  );
  assert.ok(s.tasks.every((task) => task.owner === "" && !task.done));
});

test("v2 migration keeps real trips and does not inject a demo trip", () => {
  const old = {
    version: 2,
    activeTripId: "custom",
    memberId: "b",
    trips: [{ id: "custom", members: [{ id: "b", name: "乙" }] }, trips.makeQuanzhou()],
  };
  old.trips[1].bills[0].title = "modified";
  const w = trips.migrateWorkspace(old);
  assert.equal(w.version, 3);
  assert.equal(w.trips.length, 2);
  assert.equal(w.activeTripId, "custom");
  assert.equal(w.profile.id, "b");
  assert.equal(w.profile.name, "乙");
  assert.equal(w.sample, null);
  assert.equal(w.trips[1].bills[0].title, "modified");
  assert.equal(trips.migrateWorkspace(w).trips.length, 2);
  assert.equal(old.trips.length, 2);
});

test("shared classroom content maps real member IDs, has neutral copy and no default bills", async () => {
  const { classroomContent } = await import("../src/data/classroom.js");
  for (const count of [1, 2, 20]) {
    const members = Array.from({ length: count }, (_, i) => ({
      id: `real-${i}`,
    }));
    const c = classroomContent(members, "2027-01-02");
    assert.deepEqual(c.bills, []);
    assert.ok(
      c.favorites.every((f) => f.likes.length === 0),
      "online seed must not vote for real members",
    );
    assert.deepEqual(
      c.favorites.map((f) => f.title),
      ["沙坡尾", "厦门植物园", "环岛路", "曾厝垵"],
    );
    assert.deepEqual(
      c.itinerary[0].map((a) => [a.start, a.end, a.travel]),
      [
        ["09:00", "11:00", 0],
        ["11:15", "12:00", 30],
        ["12:00", "12:30", 0],
        ["12:45", "15:00", 15],
        ["15:15", "17:00", 15],
      ],
    );
    assert.ok(c.itinerary.flat().every((a) => !a.notes.includes("演示")));
    const withBills = classroomContent(members, "2027-01-02", {
      includeBills: true,
    });
    if (count === 1) assert.deepEqual(withBills.bills, []);
    else {
      assert.equal(withBills.bills.length, 3);
      assert.ok(
        withBills.bills.every(
          (b) =>
            b.date === "2027-01-02" &&
            b.participants.every((id) => members.some((m) => m.id === id)),
        ),
      );
      assert.ok(withBills.bills.every((b) => !b.title.includes("演示")));
    }
  }
});
