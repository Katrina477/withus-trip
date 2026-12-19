// Generated from src/agent/Negotiation.js by server/build-core.cjs. Do not edit.
const {
  minutes,
  validateActivity,
  checkTimeConflicts,
  optimizeSchedule,
} = require('./schedule.cjs');
const { permit } = require('./Permission.cjs');
const copy = (x) => JSON.parse(JSON.stringify(x)),
  snapshot = (x) => JSON.stringify(x),
  uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const time = (n) => {
  if (n < 0 || n >= 1440) throw Error("调整后超出当天时间，请减少安排后重试");
  return (
    String(Math.floor(n / 60)).padStart(2, "0") +
    ":" +
    String(n % 60).padStart(2, "0")
  );
};
const intents = [
  { id: "later", label: "想晚一点出发" },
  { id: "free", label: "想留出自由活动时间" },
  { id: "less", label: "想减少景点安排" },
  { id: "cost", label: "想减少一些开销" },
  { id: "other", label: "有其他想去的地方" },
];
function diff(before, after) {
  return after.map((a) => {
    const b = before.find((x) => x.id === a.id);
    return {
      id: a.id,
      title: a.title,
      before: b ? `${b.start}–${b.end} · ${b.title} · ${b.type}` : "无此安排",
      after: `${a.start}–${a.end} · ${a.title} · ${a.type}`,
      changed: !b || snapshot(b) !== snapshot(a),
    };
  });
}
function createDraft(trip, day, items, label) {
  const d = {
    id: uid(),
    tripId: trip.id,
    day,
    label,
    base: snapshot(trip.itinerary[day]),
    revision: trip.revision || 0,
    items: copy(items),
    confirmations: [],
    required: trip.members.map((m) => m.id),
    status: "pending",
  };
  d.changes = diff(trip.itinerary[day], items);
  validateDraft(trip, d);
  return d;
}
function normalize(items, start) {
  let end = null;
  return [...copy(items)]
    .sort((a, b) => minutes(a.start) - minutes(b.start))
    .map((a, i) => {
      const duration = minutes(a.end) - minutes(a.start);
      const begin =
        i === 0
          ? start
          : Math.max(
              minutes(a.start),
              end + Math.max(15, Number(a.travel) || 0),
            );
      a.start = time(begin);
      a.end = time(begin + duration);
      end = begin + duration;
      return a;
    });
}
function createSuggestion(trip, input) {
  const {
    intent,
    day,
    memberId,
    shareIdentity = false,
    shareNote = false,
  } = input;
  if (!trip.members.some((m) => m.id === memberId))
    throw Error("请选择有效的模拟成员");
  if (
    !intents.some((i) => i.id === intent) ||
    !Number.isInteger(day) ||
    !trip.itinerary[day]
  )
    throw Error("请选择调整需求与日期");
  const source = trip.itinerary[day],
    note = String(input.note || "").trim();
  if (note.length > 500) throw Error("补充说明不超过 500 字");
  const p = {
    id: uid(),
    day,
    author: shareIdentity ? memberId : null,
    note: shareNote ? note : "",
    intent,
    draft: null,
    text: "",
  };
  if (intent === "cost") {
    p.text =
      "建议将需要额外消费的活动设为可选，再共同确认。当前缺少可靠价格，不自动替换项目或估算节省金额。";
    return p;
  }
  if (intent === "other") {
    p.text = "建议商量新增目的地，确认地点、时间和交通后再手动修改行程。";
    return p;
  }
  if (!source.length) throw Error("当天还没有行程，请先添加安排");
  let items, label;
  if (intent === "later") {
    const start = minutes(input.start || "09:00"),
      first = Math.min(...source.map((a) => minutes(a.start)));
    if (start <= first) throw Error("新的出发时间须晚于原计划");
    items = normalize(source, start);
    label = "推迟出发，保留活动时长";
    p.text = `建议将第 ${day + 1} 天出发时间调整为 ${time(start)}，后续安排按时长与已填交通时间顺延。`;
  } else {
    items = normalize(source, Math.min(...source.map((a) => minutes(a.start))));
    const index = items.findIndex(
      (a) => a.kind === "活动" && a.type === "共同活动" && !a.locked,
    );
    if (index < 0) throw Error("没有可调整的普通活动");
    const a = items[index];
    a.notes = [a.notes, `原安排：${a.title}，可自行选择参与`]
      .filter(Boolean)
      .join("；");
    a.title = `自由活动（原：${a.title}）`;
    a.type = "自由活动";
    a.kind = "休息";
    label = "将一项共同活动改为自由选择";
    p.text = `建议将第 ${day + 1} 天的一项共同活动改为自由活动，保留个人选择。`;
  }
  p.draft = createDraft(trip, day, items, label);
  return p;
}
function validateDraft(trip, d) {
  if (!d || d.tripId !== trip.id || !trip.itinerary[d.day])
    throw Error("草稿不属于当前旅行");
  if (d.status !== "pending") throw Error("此方案已处理，不可重复应用");
  if (
    d.base !== snapshot(trip.itinerary[d.day]) ||
    d.revision !== (trip.revision || 0)
  )
    throw Error("原行程已变化，草稿失效，请重新生成");
  if (snapshot(d.required) !== snapshot(trip.members.map((m) => m.id)))
    throw Error("成员已变化，请重新生成草稿");
  if (
    !d.items.length ||
    new Set(d.items.map((a) => a.id)).size !== d.items.length
  )
    throw Error("草稿为空或含重复活动");
  d.items.forEach(validateActivity);
  if (checkTimeConflicts(d.items).length)
    throw Error("草稿仍存在时间冲突，不能应用");
  const sorted = [...d.items].sort(
    (a, b) => minutes(a.start) - minutes(b.start),
  );
  sorted.forEach((a, i) => {
    if (
      i &&
      a.travel !== "" &&
      a.travel != null &&
      minutes(a.start) - minutes(sorted[i - 1].end) < Number(a.travel)
    )
      throw Error("草稿未满足填写的交通时间");
  });
  return true;
}
function confirmDraft(trip, d, memberId) {
  validateDraft(trip, d);
  if (!d.required.includes(memberId)) throw Error("无效成员");
  const content = snapshot(d.items);
  if (d.confirmedContent && d.confirmedContent !== content)
    throw Error("草稿内容已变化，请重新生成");
  d.confirmedContent = content;
  if (!d.confirmations.includes(memberId)) d.confirmations.push(memberId);
}
function applyDraft(trip, d) {
  validateDraft(trip, d);
  if (
    !permit(
      "applyItinerary",
      d.required.every((id) => d.confirmations.includes(id)),
    ) ||
    d.confirmedContent !== snapshot(d.items)
  )
    throw Error("方案尚未获得全部成员对当前草稿的确认");
  const before = copy(trip.itinerary[d.day]);
  trip.itinerary[d.day] = copy(d.items);
  trip.revision = (trip.revision || 0) + 1;
  trip.undo = {
    day: d.day,
    items: before,
    after: snapshot(d.items),
    revision: trip.revision,
    draftId: d.id,
  };
  d.status = "applied";
  return checkTimeConflicts(trip.itinerary[d.day]);
}
function undoAdjustment(trip) {
  const u = trip.undo;
  if (!u) throw Error("没有可撤销的调整");
  if (
    u.after !== snapshot(trip.itinerary[u.day]) ||
    u.revision !== trip.revision
  )
    throw Error("行程已有后续修改，不能覆盖，请手动调整");
  trip.itinerary[u.day] = copy(u.items);
  trip.revision++;
  trip.proposals?.forEach((p) => {
    if (p.draft?.id === u.draftId) p.draft.status = "undone";
  });
  trip.undo = null;
  return u.day;
}
function healthDraft(trip, day) {
  return createDraft(
    trip,
    day,
    optimizeSchedule(trip.itinerary[day]),
    "体检优化方案",
  );
}

module.exports={intents,createDraft,createSuggestion,validateDraft,confirmDraft,applyDraft,undoAdjustment,healthDraft};
