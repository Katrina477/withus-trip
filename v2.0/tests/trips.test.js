import test from "node:test";
import assert from "node:assert/strict";
import { makeDemo } from "../src/data/demo.js";
import {
  makeQuanzhou,
  newTrip,
  migrateWorkspace,
  dates,
} from "../src/data/trips.js";
import { trigger } from "../src/agent/Trigger.js";
test("migration preserves old London modifications without inserting sample trips", () => {
  const old = makeDemo();
  old.bills[0].title = "keep me";
  const w = migrateWorkspace(null, old);
  assert.equal(w.trips.length, 1);
  assert.equal(w.trips[0].bills[0].title, "keep me");
  w.trips[0].members[0].name = "changed";
  assert.equal(old.members[0].name, "小夏");
});
test("travel creation validates dates and creates independent empty data", () => {
  const form = {
    name: "杭州周末",
    destination: "杭州",
    startDate: "2026-12-12",
    endDate: "2026-12-13",
    budget: 100000,
  };
  const a = newTrip(form, "a"),
    b = newTrip(form, "b");
  a.itinerary[0].push({ title: "test" });
  assert.equal(b.itinerary[0].length, 0);
  assert.equal(b.bills.length, 0);
  for (const patch of [
    { name: " " },
    { destination: "" },
    { endDate: "2026-12-11" },
    { endDate: "2026-12-40" },
    { endDate: "2027-01-12" },
  ])
    assert.throws(() => newTrip({ ...form, ...patch }, "x"));
  assert.throws(() => dates("2026-02-30", "2026-03-01"));
});
test("one-day trips allow budget and state events without referencing missing Day 2", () => {
  const t = makeQuanzhou();
  t.itinerary = [[]];
  assert.doesNotThrow(() => trigger(t, "budget"));
  assert.equal(t.events[0].day, 0);
});
