import test from "node:test";
import assert from "node:assert/strict";
import { makeDemo } from "../src/data/demo.js";
import {
  makeQuanzhou,
  newTrip,
  migrateWorkspace,
  resizeItinerary,
  dates,
} from "../src/data/trips.js";
import { trigger } from "../src/agent/Trigger.js";

test("legacy data is preserved as an isolated local trip without overwriting the source", () => {
  const old = makeDemo();
  old.bills[0].title = "keep me";
  const w = migrateWorkspace(null, old);
  assert.equal(w.trips.length, 1);
  assert.equal(w.trips[0].bills[0].title, "keep me");
  w.trips[0].members[0].name = "changed";
  assert.equal(old.members[0].name, "小夏");
  assert.equal(w.profile.name, "小夏");
});

test("travel creation validates dates and creates independent empty data", () => {
  const form = {
    name: "杭州周末",
    destination: "杭州",
    startDate: "2026-12-12",
    endDate: "2026-12-13",
    budget: 100000,
  };
  const owner = { id: "local-1", name: "甲", avatar: "sage" };
  const a = newTrip(form, "a", owner),
    b = newTrip(form, "b", owner);
  a.itinerary[0].push({ title: "test" });
  assert.equal(b.itinerary[0].length, 0);
  assert.equal(b.bills.length, 0);
  assert.equal(b.members.length, 1);
  assert.equal(b.members[0].role, "创建者");
  assert.equal(b.creatorId, owner.id);
  for (const patch of [
    { name: " " },
    { destination: "" },
    { endDate: "2026-12-11" },
    { endDate: "2026-12-40" },
    { endDate: "2027-01-12" },
  ])
    assert.throws(() => newTrip({ ...form, ...patch }, "x", owner));
  assert.throws(() => dates("2026-02-30", "2026-03-01"));
});

test("date edits resize empty days but refuse to drop scheduled days or out-of-range bills", () => {
  const owner = { id: "local-1", name: "甲", avatar: "sage" };
  const t = newTrip(
    {
      name: "三日",
      destination: "苏州",
      startDate: "2026-12-12",
      endDate: "2026-12-14",
      budget: 100000,
    },
    "t",
    owner,
  );
  assert.equal(resizeItinerary(t, "2026-12-12", "2026-12-15").length, 4);
  t.itinerary[2].push({ id: "a" });
  assert.throws(
    () => resizeItinerary(t, "2026-12-12", "2026-12-13"),
    /第 3 天/,
  );
  t.itinerary[2] = [];
  t.bills.push({
    id: "b",
    title: "late",
    amount: 100,
    payer: owner.id,
    participants: [owner.id],
    category: "餐饮",
    date: "2026-12-14",
  });
  assert.throws(
    () => resizeItinerary(t, "2026-12-12", "2026-12-13"),
    /账单日期/,
  );
});

test("one-day trips allow budget and state events without referencing missing Day 2", () => {
  const t = makeQuanzhou();
  t.itinerary = [[]];
  assert.doesNotThrow(() => trigger(t, "budget"));
  assert.equal(t.events[0].day, 0);
});
