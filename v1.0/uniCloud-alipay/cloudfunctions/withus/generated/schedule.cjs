// Generated from src/utils/schedule.js by server/build-core.cjs. Do not edit.
function minutes(t) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw Error("时间格式应为 HH:mm");
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
}
function validateActivity(a) {
  if (!a.title?.trim() || !a.location?.trim())
    throw Error("请填写活动名称与地点");
  if (minutes(a.end) <= minutes(a.start)) throw Error("结束时间须晚于开始时间");
  if (
    a.travel !== "" &&
    a.travel != null &&
    (!Number.isInteger(Number(a.travel)) ||
      Number(a.travel) < 0 ||
      Number(a.travel) > 600)
  )
    throw Error("交通时间应为 0–600 的整数分钟");
}
function checkTimeConflicts(items) {
  const conflicts = [];
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (
        minutes(items[i].start) < minutes(items[j].end) &&
        minutes(items[j].start) < minutes(items[i].end)
      )
        conflicts.push([items[i], items[j]]);
  return conflicts;
}
function analyzeSchedule(items) {
  const sorted = [...items].sort((a, b) => minutes(a.start) - minutes(b.start));
  const issues = [];
  const findings = [];
  const add = (type, message, evidence = {}) => {
    issues.push(message);
    findings.push({ type, message, ...evidence });
  };
  const conflicts = checkTimeConflicts(sorted);
  const duration = sorted.reduce(
    (s, a) => s + minutes(a.end) - minutes(a.start),
    0,
  );
  conflicts.forEach(([a, b]) =>
    add(
      "conflict",
      `${a.title} 与 ${b.title} 时间重叠（${a.start}–${a.end} / ${b.start}–${b.end}）`,
    ),
  );
  if (items.length > 5)
    add("advisory", `当天共 ${items.length} 项安排，建议减少共同活动`);
  if (duration > 480) add("advisory", `活动累计 ${duration} 分钟，超过 8 小时`);
  sorted.forEach((a, i) => {
    if (!i) return;
    const gap = minutes(a.start) - minutes(sorted[i - 1].end);
    if (gap >= 0 && gap < 30)
      add("advisory", `${sorted[i - 1].title} 后仅有 ${gap} 分钟间隔`);
    if (a.travel !== "" && a.travel != null && gap < Number(a.travel))
      add(
        "transport",
        `前往 ${a.title} 预留 ${gap} 分钟，少于填写的交通时间 ${a.travel} 分钟，缺口 ${Number(a.travel) - gap} 分钟`,
        {
          available: gap,
          required: Number(a.travel),
          shortfall: Number(a.travel) - gap,
        },
      );
  });
  if (
    items.length &&
    !items.some(
      (a) =>
        a.kind === "用餐" && minutes(a.start) < 840 && minutes(a.end) > 660,
    )
  )
    add("advisory", "11:00–14:00 未安排午餐");
  if (
    items.length &&
    !items.some((a) => a.kind === "休息" || a.type === "自由活动")
  )
    add("advisory", "当天尚未安排休息或自由活动");
  if (sorted.length && minutes(sorted[0].start) < 480)
    add("advisory", `集合过早：${sorted[0].start}`);
  if (sorted.length && Math.max(...sorted.map((a) => minutes(a.end))) > 1320)
    add("advisory", "活动结束晚于 22:00");
  return {
    issues,
    findings,
    duration,
    count: items.length,
    conflicts,
    unknown: [
      "步行距离",
      ...(items.some((a) => a.travel === "" || a.travel == null)
        ? ["部分活动交通时间"]
        : []),
    ],
  };
}
function optimizeSchedule(items) {
  let cursor = 570;
  const time = (n) =>
    `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  const draft = [];
  let lunch = items.some(
    (a) => a.kind === "用餐" && minutes(a.start) < 840 && minutes(a.end) > 660,
  );
  let lunchId = "lunch-draft";
  while (items.some((a) => a.id === lunchId)) lunchId += "-next";
  for (const [i, a] of [...items]
    .sort((a, b) => minutes(a.start) - minutes(b.start))
    .entries()) {
    if (i) cursor += 30;
    if (!lunch && cursor >= 690) {
      draft.push({
        id: lunchId,
        title: "午餐与慢下来",
        location: "就近自由选择",
        start: time(cursor),
        end: time(cursor + 90),
        kind: "用餐",
        type: "自由活动",
        notes: "草稿建议，可继续编辑",
        travel: "",
      });
      cursor += 120;
      lunch = true;
    }
    // travel belongs to the destination activity, not the previous activity.
    if (draft.length)
      cursor = Math.max(
        cursor,
        minutes(draft[draft.length - 1].end) +
          Math.max(30, Number(a.travel) || 0),
      );
    const duration = Math.min(minutes(a.end) - minutes(a.start), 60);
    if (cursor + duration > 1439)
      throw Error(
        "这些活动无法在一天内合理排完，请先减少活动或拆分到其他日期。",
      );
    draft.push({
      ...a,
      start: time(cursor),
      end: time(cursor + duration),
      type: i >= 3 ? "可选活动" : a.type,
    });
    cursor += duration;
  }
  return draft;
}

module.exports={minutes,validateActivity,checkTimeConflicts,analyzeSchedule,optimizeSchedule};
