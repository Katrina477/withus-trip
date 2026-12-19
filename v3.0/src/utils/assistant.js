import { toCents } from "./money.js";

function amountOf(raw) {
  if (/^\d/.test(raw)) return raw;
  const digits = "零一二三四五六七八九";
  let total = 0,
    digit = null,
    last = 10000;
  for (const c of raw.replace(/两/g, "二").replace(/〇/g, "零")) {
    const unit = { 千: 1000, 百: 100, 十: 10 }[c];
    if (unit) {
      if (unit >= last || (digit === null && unit !== 10)) return "";
      total += (digit ?? 1) * unit;
      digit = null;
      last = unit;
    } else {
      if (digit && digit !== 0) return "";
      digit = digits.indexOf(c);
      if (!digit) last = 1;
    }
  }
  return String(
    total + (digit || 0) * (last === 10000 ? 1 : Math.max(1, last / 10)),
  );
}

export function draftBill(sentence, members, self) {
  const s = sentence.replace(/\s/g, "");
  if (!/(记账|记一笔|垫付|付了|支付|花了|买单|付的|花费|实付|打车费)/.test(s))
    return null;
  const hits = [
    ...s.matchAll(
      /(?:花了|垫付了?|付了|实付|花费|支付了?|¥|￥)?(\d+(?:\.\d+)?|[两零〇一二三四五六七八九十百千]+)(?:元|块钱|块)?/g,
    ),
  ].filter(([full, n]) => full !== n || (/^\d/.test(n) && s.includes("记账")));
  if (!hits.length) return null;
  let value = hits.length === 1 ? amountOf(hits[0][1]) : "";
  try {
    toCents(value);
  } catch {
    value = "";
  }
  const payers = members.filter((m) =>
    [m.name, ...(m.id === self ? ["我"] : [])].some(
      (n) =>
        n &&
        ["付", "垫", "买单", "支付", "先付", "来付"].some((v) =>
          s.includes(n + v),
        ),
    ),
  );
  const category =
    [
      ["餐饮", /吃|饭|餐|咖啡|饮料|奶茶/],
      ["住宿", /住|酒店|民宿/],
      ["交通", /车|地铁|交通|机票|高铁/],
      ["门票", /票/],
    ].find(([, re]) => re.test(s))?.[0] || "其他";
  const title =
    s.match(
      /早餐|午餐|晚餐|早饭|午饭|晚饭|打车|咖啡|奶茶|酒店|民宿|高铁|机票/,
    )?.[0] || category;
  const all =
    /大家|所有人|全员|全部/.test(s) ||
    (members.length === 2 && /平摊|均分|AA|两人|两个/.test(s));
  return {
    value,
    title,
    category,
    payer: payers.length === 1 ? payers[0].id : "",
    participants: all ? members.map((m) => m.id) : [],
  };
}
export function mergeIdeas(previous, text) {
  const seen = new Set();
  return (previous + "\n" + text)
    .split(/\n+/)
    .map((x) => x.trim())
    .filter((x) => {
      const k = x.replace(/\s|[。！]$/g, "");
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .join("\n");
}
export function contextKey(t) {
  return JSON.stringify([
    t.budget,
    (t.bills || []).reduce((sum, b) => sum + b.amount, 0),
    t.members.filter((m) => !m.leftAt).length,
    t.favorites.map((f) => [f.title, f.likes.length]),
    t.itinerary.map((d) => d.map((a) => [a.start, a.end, a.title, a.travel])),
  ]);
}
export function calendarEvent(title, date, time, lead, now = Date.now()) {
  if (
    !title.trim() ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    throw Error("请确认事项、日期和时间");
  const [y, m, d, h, i] = (date + "-" + time).split(/[-:]/).map(Number);
  const start = new Date(y, m - 1, d, h, i);
  if (
    start.getMonth() !== m - 1 ||
    start.getDate() !== d ||
    start.getHours() !== h ||
    start.getTime() - lead * 60000 <= now
  )
    throw Error("请设置未来的提醒时间");
  return {
    title: title.trim(),
    startTime: start.getTime() / 1000,
    endTime: start.getTime() / 1000 + 900,
    alarm: true,
    alarmOffset: lead * 60,
  };
}

export function mergeGuide(days, offset, itinerary, selected, favorites) {
  const minute = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const norm = (s) => s.trim().toLowerCase().replace(/\s/g, "");
  const arranged = new Set(itinerary.flat().map((a) => norm(a.title)));
  return days.map((places, i) => {
    const day = offset + i;
    const fixed = (itinerary[day] || []).map((a) => ({
      key: "fixed-" + a.id,
      title: a.title,
      start: a.start,
      end: a.end,
      fixed: true,
    }));
    const options = places
      .filter((p) => !arranged.has(norm(p.title)))
      .map((p) => {
        const key = day + "-" + p.start;
        const overlap = fixed.find((a) => a.start < p.end && a.end > p.start);
        const tight = (itinerary[day] || []).find((a) =>
          a.end <= p.start
            ? minute(p.start) - minute(a.end) < 15
            : a.start >= p.end &&
              minute(a.start) - minute(p.end) <
                Math.max(15, Number(a.travel) || 0),
        );
        const block = overlap
          ? "与「" + overlap.title + "」重叠"
          : tight
            ? "与「" + tight.title + "」衔接不足"
            : "";
        return {
          ...p,
          key,
          day,
          block,
          selected: !block && selected.includes(key),
          saved: favorites.some((f) => norm(f.title) === norm(p.title)),
        };
      });
    return {
      day,
      places: options,
      rows: [...fixed, ...options].sort((a, b) =>
        a.start.localeCompare(b.start),
      ),
    };
  });
}

export function assistantIntent(text) {
  if (text.length > 90 || /攻略|路线|怎么安排/.test(text)) return "plan";
  if (/体检|太赶|会不会赶|紧凑|冲突|来得及|排得满|安排合理/.test(text))
    return "health";
  if (/提醒|闹钟/.test(text)) return "reminder";
  if (/船票|余票|火车票|高铁票|轮渡|航班|订票|抢票/.test(text))
    return "tickets";
  return "plan";
}
export function focusIndex(text, start, count, today, selected) {
  const explicit = text.match(/第\s*([一二三四五六七八九\d]+)\s*天/);
  const offset =
    (Date.parse(today + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) /
    86400000;
  const desired = explicit
    ? (Number(explicit[1]) || "一二三四五六七八九".indexOf(explicit[1]) + 1) - 1
    : /后天/.test(text)
      ? offset + 2
      : /明天/.test(text)
        ? offset + 1
        : /今天/.test(text)
          ? offset
          : selected >= 0
            ? selected
            : offset;
  return desired >= 0 && desired < count
    ? desired
    : selected >= 0
      ? selected
      : 0;
}
export function insertSuggestions(items, options) {
  const rows = items.map((item, index) => ({ ...item, officialIndex: index }));
  return rows
    .concat(
      options.map((p) => ({ ...p, id: "idea-" + p.key, candidate: true })),
    )
    .sort((a, b) => a.start.localeCompare(b.start));
}
export function swapSuggestion(result, old, fresh, itinerary) {
  const index = old.day - result.day;
  const candidates = fresh.days[old.day - fresh.day] || [];
  const norm = (s) => s.replace(/\s+/g, "").toLowerCase();
  const names = new Set(
    [...itinerary.flat(), ...result.days.flat()].map((p) => norm(p.title)),
  );
  const rest = result.days[index].filter((p) => p.start !== old.start);
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const next = candidates.find(
    (p) =>
      !names.has(norm(p.title)) &&
      rest.every(
        (a) =>
          mins(p.end) + 15 <= mins(a.start) ||
          mins(a.end) + 15 <= mins(p.start),
      ),
  );
  if (!next) return null;
  const days = result.days.slice();
  days[index] = [...rest, next].sort((a, b) => a.start.localeCompare(b.start));
  return {
    ...result,
    days,
    tips: [next.reason],
    notes: [],
    research: fresh.research,
  };
}
