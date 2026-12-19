import { localDay } from "../utils/calendar.js";
import { makeDemo } from "./demo.js";
import { classroomContent } from "./classroom.js";
export const copy = (x) => JSON.parse(JSON.stringify(x));

export const AVATARS = [
  { id: "sage", color: "#b7c4aa", label: "鼠尾草" },
  { id: "sand", color: "#c8b9a5", label: "沙色" },
  { id: "sky", color: "#bdc8ca", label: "雾蓝" },
  { id: "clay", color: "#d4b9ae", label: "陶土" },
  { id: "olive", color: "#8e9b76", label: "橄榄" },
  { id: "ochre", color: "#c2a16f", label: "赭石" },
  { id: "mist", color: "#c9c7bd", label: "薄雾" },
  { id: "rose", color: "#d8b8b2", label: "灰粉" },
];
export const avatarColor = (id) =>
  AVATARS.find((a) => a.id === id)?.color || AVATARS[0].color;
export const COLOR_PALETTE = AVATARS.map((a) => a.color);

export function withMeta(trip, id = "london") {
  return {
    ...copy(trip),
    id,
    name: "London, together.",
    destination: "伦敦",
    startDate: "2026-12-12",
    endDate: "2026-12-16",
    cover: "/static/london.jpg",
    revision: 0,
    statuses: { a: trip.status || "刚刚好" },
    ...("id" in trip ? trip : {}),
  };
}

export function makeXiamen(now = new Date()) {
  const saturday = now.getDay() === 0 ? -1 : 6 - now.getDay();
  const startDate = localDay(now, saturday);
  const t = withMeta(makeDemo(), "xiamen");
  const members = [
    {
      id: "a",
      name: "小夏",
      initial: "夏",
      color: "#b7c4aa",
      avatar: "sage",
      role: "创建者",
    },
    {
      id: "b",
      name: "小林",
      initial: "林",
      color: "#c8b9a5",
      avatar: "sand",
      role: "旅行成员",
    },
  ];
  return {
    ...t,
    name: "厦门周末两天一夜",
    destination: "厦门",
    startDate,
    endDate: localDay(now, saturday + 1),
    cover: "/static/park.jpg",
    budget: 120000,
    members,
    creatorId: "a",
    status: "active",
    statuses: { a: "刚刚好", b: "刚刚好" },
    ...classroomContent(members, startDate, { includeBills: true }),
  };
}

export function makeSample(now = new Date()) {
  const t = makeXiamen(now);
  return {
    ...t,
    id: "sample-xiamen",
    isSample: true,
    revision: 0,
    members: t.members.map((m) => ({
      ...m,
      role: m.id === "a" ? "示例创建者" : "示例成员",
    })),
  };
}

export function makeQuanzhou() {
  const t = withMeta(makeDemo(), "quanzhou");
  Object.assign(t, {
    name: "泉州周末两日游",
    destination: "泉州",
    startDate: "2026-12-12",
    endDate: "2026-12-13",
    cover: "/static/park.jpg",
    budget: 240000,
  });
  const a = (
    id,
    title,
    start,
    end,
    location,
    kind = "活动",
    type = "共同活动",
    travel = 15,
  ) => ({ id, title, start, end, location, kind, type, travel, notes: "" });
  t.itinerary = [
    [
      a("q11", "抵达泉州，入住", "10:00", "11:00", "住处"),
      a("q12", "午餐", "12:00", "13:00", "西街附近", "用餐"),
      a("q13", "开元寺与西街", "14:00", "16:00", "西街"),
      a("q14", "自由逛街", "16:30", "18:00", "古城", "休息", "自由活动"),
    ],
    [
      a(
        "q21",
        "集合与早餐",
        "07:00",
        "07:30",
        "住处附近",
        "用餐",
        "共同活动",
        "",
      ),
      a("q22", "清净寺", "07:45", "08:30", "涂门街"),
      a("q23", "关岳庙", "08:45", "09:30", "涂门街"),
      a("q24", "承天寺", "09:45", "10:30", "南俊路"),
      a("q25", "午餐", "12:00", "13:00", "古城附近", "用餐"),
      a(
        "q26",
        "返程前自由活动",
        "14:00",
        "15:30",
        "住处附近",
        "休息",
        "自由活动",
      ),
    ],
  ];
  t.favorites = [
    {
      id: "qf1",
      title: "开元寺",
      note: "第一天下午一起去",
      photo: "park",
      url: "",
      likes: ["a", "b"],
    },
    {
      id: "qf2",
      title: "西街",
      note: "找一家小店吃午饭",
      photo: "market",
      url: "",
      likes: ["b", "c", "d"],
    },
  ];
  t.bills = [
    {
      id: "qb1",
      title: "一晚住宿",
      amount: 68000,
      payer: "a",
      participants: ["a", "b", "c", "d"],
      category: "住宿",
      date: t.startDate,
    },
    {
      id: "qb2",
      title: "午餐",
      amount: 16850,
      payer: "c",
      participants: ["a", "b", "c", "d"],
      category: "餐饮",
      date: t.startDate,
    },
    {
      id: "qb3",
      title: "两杯咖啡",
      amount: 3900,
      payer: "d",
      participants: ["a", "d"],
      category: "餐饮",
      date: t.startDate,
    },
  ];
  t.tasks = [
    { id: 1, title: "确认入住信息", owner: "a", done: true },
    { id: 2, title: "确认返程车次", owner: "b", done: false },
    { id: 3, title: "找一家午餐店", owner: "", done: false },
  ];
  return t;
}

export function dates(start, end) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end))
    throw Error("日期格式为 YYYY-MM-DD");
  const a = new Date(start + "T00:00:00Z"),
    b = new Date(end + "T00:00:00Z");
  if (
    !Number.isFinite(+a) ||
    !Number.isFinite(+b) ||
    a.toISOString().slice(0, 10) !== start ||
    b.toISOString().slice(0, 10) !== end
  )
    throw Error("请输入有效日期");
  const n = (b - a) / 86400000 + 1;
  if (n < 1 || n > 14) throw Error("旅行日期需为连续的 1–14 天");
  return Array.from({ length: n }, (_, i) =>
    new Date(+a + i * 86400000).toISOString().slice(0, 10),
  );
}

export function localMember(profile, role = "创建者") {
  return {
    id: profile.id,
    name: profile.name,
    initial: profile.name.slice(0, 1),
    color: avatarColor(profile.avatar),
    avatar: profile.avatar || "sage",
    role,
  };
}

export function newTrip(form, id, owner) {
  if (!form.name?.trim() || !form.destination?.trim())
    throw Error("请填写旅行名称和目的地");
  const ds = dates(form.startDate, form.endDate);
  const profile = owner || {
    id: "local-me",
    name: "我",
    avatar: "sage",
  };
  warnBudget(form.budget);
  return {
    id,
    name: form.name.trim(),
    destination: form.destination.trim(),
    startDate: form.startDate,
    endDate: form.endDate,
    cover: form.cover || "/static/park.jpg",
    budget: form.budget,
    revision: 0,
    status: "active",
    creatorId: profile.id,
    members: [localMember(profile)],
    statuses: { [profile.id]: "刚刚好" },
    favorites: [],
    itinerary: ds.map(() => []),
    bills: [],
    tasks: [],
    proposals: [],
    settings: { mode: "quiet", provider: "off", remember: false },
    preferences: "",
    events: [],
    dismissed: false,
    undo: null,
    isSample: false,
  };
}
function warnBudget(budget) {
  if (!Number.isSafeInteger(budget) || budget <= 0 || budget > 100000000)
    throw Error("预算需为有效的正整数金额");
}
export function resizeItinerary(trip, startDate, endDate) {
  const ds = dates(startDate, endDate);
  if (ds.length < trip.itinerary.length)
    for (let i = ds.length; i < trip.itinerary.length; i++)
      if (trip.itinerary[i]?.length)
        throw Error(`缩短日期会移除第 ${i + 1} 天的行程，请先清空该日安排`);
  if (trip.bills.some((b) => b.date < startDate || b.date > endDate))
    throw Error("有账单日期不在新的旅行日期内，请先调整账单");
  return Array.from({ length: ds.length }, (_, i) => trip.itinerary[i] || []);
}
export function emptyWorkspace() {
  return {
    version: 3,
    profile: null,
    memberId: null,
    activeTripId: null,
    mode: "none",
    trips: [],
    sample: null,
    localFeedback: [],
  };
}
export function migrateWorkspace(saved, legacy) {
  if (!saved && legacy?.version === 2) saved = legacy;
  if (saved?.version === 3)
    return {
      ...emptyWorkspace(),
      ...saved,
      trips: Array.isArray(saved.trips) ? saved.trips : [],
      sample: saved.sample || null,
      localFeedback: Array.isArray(saved.localFeedback)
        ? saved.localFeedback
        : [],
    };
  if (saved?.version === 2 && Array.isArray(saved.trips)) {
    const source =
      saved.trips.flatMap((t) => t.members || []).find(
        (m) => m.id === saved.memberId,
      ) || saved.trips[0]?.members?.[0] || { id: "local-me", name: "我" };
    const profile = {
      id: source.id || "local-me",
      name: source.name || "我",
      avatar: source.avatar || "sage",
    };
    return {
      ...emptyWorkspace(),
      profile,
      memberId: profile.id,
      activeTripId: saved.trips.some((t) => t.id === saved.activeTripId)
        ? saved.activeTripId
        : saved.trips[0]?.id || null,
      mode: saved.trips.length ? "trip" : "none",
      trips: saved.trips,
    };
  }
  if (legacy?.version === 1) {
    const trip = withMeta(legacy);
    trip.name = trip.name || "旧版旅行";
    return {
      ...emptyWorkspace(),
      profile: { id: "a", name: "小夏", avatar: "sage" },
      memberId: "a",
      activeTripId: trip.id,
      mode: "trip",
      trips: [trip],
    };
  }
  return emptyWorkspace();
}
