const pair = n => String(n).padStart(2, "0");

export function localDay(date = new Date(), offset = 0) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  return [d.getFullYear(), pair(d.getMonth() + 1), pair(d.getDate())].join("-");
}

export function tripPhase(trip, today = localDay()) {
  if (trip.status === "ended") return "旅行已结束";
  if (today > trip.endDate) return "行程回顾";
  return today < trip.startDate ? "尚未出发" : "旅行进行中";
}

export function firstDayToShow(trip, today = localDay()) {
  if (!trip || trip.status === "ended" || today < trip.startDate || today > trip.endDate) return 0;
  const offset = (Date.parse(today + "T00:00:00Z") - Date.parse(trip.startDate + "T00:00:00Z")) / 86400000;
  return Number.isInteger(offset) && offset >= 0 && offset < trip.itinerary.length ? offset : 0;
}
export function localTime(date) {
  return pair(date.getHours()) + ":" + pair(date.getMinutes());
}
