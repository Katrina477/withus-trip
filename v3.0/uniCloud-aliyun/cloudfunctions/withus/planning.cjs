"use strict";
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
const key = (s) => s.toLowerCase().replace(/[\s，。·、,.()（）]/g, "");
function windows(items) {
  // Leave 15 minutes for transitions as a planning margin, never as a travel estimate.
  let cursor = 0;
  const free = [];
  for (const a of [...items].sort((x, y) => x.start.localeCompare(y.start))) {
    const before = minutes(a.start) - Math.max(15, Number(a.travel) || 0);
    if (before > cursor) free.push([clock(cursor), clock(before)]);
    cursor = Math.max(cursor, minutes(a.end) + 15);
  }
  if (cursor < 1439) free.push([clock(cursor), "23:59"]);
  return free;
}
function summarize(input) {
  const { trip, day, days } = input;
  const dates = trip.itinerary.slice(day, day + days).map((items, i) => {
    const date = new Date(
      Date.parse(trip.startDate + "T00:00:00Z") + (i + day) * 86400000,
    );
    return {
      date: date.toISOString().slice(0, 10),
      weekday: "日一二三四五六"[date.getUTCDay()],
      available: windows(items),
      fixed: items
        .slice(0, 20)
        .map((a) => [a.title.slice(0, 40), a.start, a.end]),
    };
  });
  return {
    dates,
    priority: input.priority || "",
    draft: input.draft || "",
    remainingYuan:
      (trip.budget - (trip.bills || []).reduce((sum, b) => sum + b.amount, 0)) /
      100,
    votes: trip.favorites
      .slice()
      .sort((a, b) => b.likes.length - a.likes.length)
      .slice(0, 15)
      .map((f) => [f.title.slice(0, 40), f.likes.length]),
  };
}
function screen(parsed, input) {
  const seen = new Set(input.trip.itinerary.flat().map((a) => key(a.title)));
  const notes = [];
  parsed.days = parsed.days.map((places, i) => {
    const items = input.trip.itinerary[input.day + i];
    const free = windows(items);
    const kept = [];
    for (const p of places) {
      const title = key(p.title);
      let reason = "";
      if (!title || seen.has(title)) reason = "已经安排或与其他推荐重复";
      else if (items.length + kept.length >= 50) reason = "当天已排满";
      else if (!free.some(([a, b]) => p.start >= a && p.end <= b))
        reason = "与原安排、已填交通或衔接预留冲突";
      else if (
        kept.length &&
        minutes(p.start) - minutes(kept[kept.length - 1].end) < 15
      )
        reason = "与上一站相隔不足 15 分钟";
      if (reason)
        notes.push(
          "第" +
            (input.day + i + 1) +
            "天未加入「" +
            p.title +
            "」：" +
            reason +
            "。",
        );
      else {
        seen.add(title);
        kept.push(p);
      }
    }
    return kept;
  });
  return { ...parsed, notes };
}
module.exports = { windows, summarize, screen };
