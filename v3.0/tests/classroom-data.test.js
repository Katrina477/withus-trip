import test from "node:test";
import assert from "node:assert/strict";
import * as trips from "../src/data/trips.js";
import { calculateSettlement } from "../src/utils/money.js";

test("new workspace is empty and offers a separate two-person sample", () => {
  const w = trips.migrateWorkspace(null, null);
  assert.equal(w.activeTripId, null);
  assert.deepEqual(w.trips, []);
  const t = trips.makeSample();
  assert.deepEqual(
    t.members.map((m) => [m.id, m.name]),
    [
      ["a", "小夏"],
      ["b", "小林"],
    ],
  );
  assert.equal(t.budget, 120000);
  assert.equal(t.itinerary.length, 2);
  assert.equal(
    t.bills.reduce((sum, b) => sum + b.amount, 0),
    52000,
  );
  assert.deepEqual(
    calculateSettlement(
      t.bills,
      t.members.map((m) => m.id),
    ).transfers,
    [{ from: "b", to: "a", amount: 14000 }],
  );
  assert.ok(t.tasks.every((task) => task.owner === "" && !task.done));
});

test("migration retains modified trips and active selection without inserting samples", () => {
  const old = {
    version: 2,
    activeTripId: "custom",
    memberId: "b",
    trips: [{ id: "custom", notes: "keep" }, trips.makeQuanzhou()],
  };
  old.trips[1].bills[0].title = "modified";
  const w = trips.migrateWorkspace(old);
  assert.equal(w.trips.length, 2);
  assert.equal(w.activeTripId, "custom");
  assert.equal(w.memberId, "b");
  assert.deepEqual(
    w.trips.filter((t) => t.id !== "xiamen"),
    old.trips,
  );
  assert.equal(trips.migrateWorkspace(w).trips.length, 2);
  assert.equal(old.trips.length, 2);
});

test("shared classroom content maps real member IDs without creating bills by default", async () => {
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
    assert.ok(c.itinerary.flat().every((a) => a.notes.includes("演示")));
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
    }
  }
});


test("storage v2 fallback preserves all trips and selected identity", () => {
  const old = { version: 2, activeTripId: "saved", memberId: "b", trips: [{ ...trips.makeQuanzhou(), id: "saved" }] };
  old.trips[0].bills[0].title = "历史账单";
  const migrated = trips.migrateWorkspace("", old);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.activeTripId, "saved");
  assert.equal(migrated.memberId, "b");
  assert.deepEqual(migrated.trips, old.trips);
});

test("sample dates follow the upcoming or current weekend, including bills", () => {
  for (const [now, start, end] of [
    [new Date(2026,11,18), "2026-12-19", "2026-12-20"],
    [new Date(2026,11,20), "2026-12-19", "2026-12-20"],
    [new Date(2026,11,31), "2027-01-02", "2027-01-03"],
  ]) {
    const trip = trips.makeSample(now);
    assert.equal(trip.startDate, start);
    assert.equal(trip.endDate, end);
    assert.ok(trip.bills.every(b => b.date === start));
  }
});
