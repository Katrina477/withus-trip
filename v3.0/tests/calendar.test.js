import test from "node:test";
import assert from "node:assert/strict";
import { localDay, tripPhase, firstDayToShow } from "../src/utils/calendar.js";
test("local dates never depend on phone language", () => {
  const d = new Date(2026, 11, 31, 23, 59);
  d.toLocaleDateString = () => "12/31/2026";
  assert.equal(localDay(d), "2026-12-31");
  assert.equal(localDay(d, 1), "2027-01-01");
  assert.equal(localDay(new Date(2028,1,28),1), "2028-02-29");
});
test("trip dates include both endpoints and respect manual closure", () => {
  const trip = { startDate:"2026-12-14", endDate:"2026-12-16" };
  assert.equal(tripPhase(trip,"2026-12-13"),"尚未出发");
  for (const day of [14,15,16]) assert.equal(tripPhase(trip,"2026-12-"+day),"旅行进行中");
  assert.equal(tripPhase(trip,"2026-12-17"),"行程回顾");
  assert.equal(tripPhase({...trip,status:"ended"},"2026-12-15"),"旅行已结束");
});

test("打开进行中的旅行默认定位今天，回顾和手动结束从首日开始", () => {
  const trip = { startDate:"2026-12-14", endDate:"2026-12-16", itinerary:[[],[],[]] };
  assert.equal(firstDayToShow(trip,"2026-12-15"),1);
  assert.equal(firstDayToShow(trip,"2026-12-16"),2);
  assert.equal(firstDayToShow(trip,"2026-12-17"),0);
  assert.equal(firstDayToShow({...trip,status:"ended"},"2026-12-15"),0);
  assert.equal(tripPhase({...trip,status:"ended"},"2026-12-17"),"旅行已结束");
});
