const crypto = require("crypto");
const schedule = require("./generated/schedule.cjs"),
  negotiation = require("./generated/Negotiation.cjs");
const { classroomContent } = require("./generated/classroom.cjs");
const id = () => crypto.randomBytes(18).toString("hex"),
  hash = (x) => crypto.createHash("sha256").update(x).digest("hex");
const fail = (message, code = "VALIDATION") => {
  throw Object.assign(Error(message), { code });
};
const str = (v, max = 200) => {
  if (typeof v !== "string" || !v.trim() || v.length > max)
    fail("文字为空或过长");
  return v.trim();
};
const money = (v) => {
  if (!Number.isSafeInteger(v) || v < 0 || v > 100000000)
    fail("金额必须是有效整数分");
  return v;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PALETTE = [
  "#b7c4aa",
  "#c8b9a5",
  "#bdc8ca",
  "#d4b9ae",
  "#c9c3a5",
  "#aebfc0",
  "#d0c1b5",
  "#b9c4b7",
];
const AVATARS = [
  "sage",
  "sand",
  "sky",
  "clay",
  "olive",
  "ochre",
  "mist",
  "rose",
];
const AVATAR_COLORS = {
  sage: "#b7c4aa",
  sand: "#c8b9a5",
  sky: "#bdc8ca",
  clay: "#d4b9ae",
  olive: "#8e9b76",
  ochre: "#c2a16f",
  mist: "#c9c7bd",
  rose: "#d8b8b2",
};
const colorFor = (value = "") => {
  let n = 0;
  for (const ch of String(value)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[n % PALETTE.length];
};
function date(v) {
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    !Number.isFinite(Date.parse(v)) ||
    new Date(v).toISOString().slice(0, 10) !== v
  )
    fail("日期无效");
  return Date.parse(v);
}
function member(user, role = "旅行成员") {
  return {
    id: user.id,
    name: user.name,
    initial: user.name.slice(0, 1),
    color:
      AVATAR_COLORS[user.avatar] || colorFor(user.id),
    avatar: AVATARS.includes(user.avatar) ? user.avatar : "sage",
    role,
  };
}
function activeMembers(t) {
  return t.members.filter((m) => !m.leftAt);
}
function membership(t, u) {
  return t.members.find((m) => m.id === u.id);
}
function requireActive(t, u) {
  const m = membership(t, u);
  if (!m || m.leftAt) fail("无权访问此旅行", "FORBIDDEN");
  return m;
}
function requireCreator(t, u) {
  requireActive(t, u);
  if (t.creatorId !== u.id)
    fail("只有旅行创建者可以执行此操作", "FORBIDDEN");
}
function fields(obj, keys) {
  if (
    !obj ||
    typeof obj !== "object" ||
    Array.isArray(obj) ||
    Object.keys(obj).some((k) => !keys.includes(k))
  )
    fail("包含不允许修改的字段");
}
function rows(value, max = 200) {
  if (!Array.isArray(value) || value.length > max) fail("列表长度无效");
  if (new Set(value.map((x) => String(x.id))).size !== value.length)
    fail("编号重复");
  value.forEach((x) => {
    if (
      !["string", "number"].includes(typeof x.id) ||
      String(x.id).length > 100
    )
      fail("编号无效");
  });
  return value;
}
function validateCover(value) {
  if (value === undefined) return;
  if (
    typeof value !== "string" ||
    !(
      /^\/static\/[a-z0-9-]+\.jpg$/.test(value) ||
      /^https:\/\/[^\s]{4,300}$/.test(value)
    )
  )
    fail("封面地址无效");
}
function budgetReport(t) {
  const spent = t.bills.reduce((sum, b) => sum + b.amount, 0);
  return {
    spent,
    budget: t.budget,
    remaining: t.budget - spent,
    over: spent > t.budget,
    people: activeMembers(t).length,
  };
}
function resizedItinerary(t, n) {
  if (n < t.itinerary.length)
    for (let i = n; i < t.itinerary.length; i++)
      if (t.itinerary[i].length)
        fail(`缩短日期会移除第 ${i + 1} 天的行程，请先清空该日安排`);
  return Array.from({ length: n }, (_, i) => t.itinerary[i] || []);
}
function ruleAdvice(t, day, report) {
  const budget = budgetReport(t);
  if (!report.count)
    return `第 ${day + 1} 天还没有安排，暂时无法体检。请先添加活动，再运行规则分析。`;
  const parts = report.findings
    .slice(0, 3)
    .map((f) => f.message)
    .join("；");
  const first = [...(t.itinerary[day] || [])].sort(
    (a, b) => schedule.minutes(a.start) - schedule.minutes(b.start),
  )[0];
  const overview = `第 ${day + 1} 天共 ${report.count} 项安排${first?.title ? `，从「${first.title}」开始` : ""}。`;
  const budgetText = budget.over
    ? `当前已支出 ${(budget.spent / 100).toFixed(2)} 元，超出预算 ${((budget.spent - budget.budget) / 100).toFixed(2)} 元。`
    : "";
  const findings = parts ? `${parts}。` : "规则未发现时间冲突或节奏问题。";
  return `${overview}${findings}${budgetText}以上结论只依据已填写的活动、交通时间和账本，不推测实际路程、开放时间或实时价格。`;
}
function validatePatch(t, p, u) {
  fields(p, ["favorites", "itinerary", "bills", "tasks", "budget", "statuses"]);
  const ids = t.members.map((m) => m.id);
  if ("budget" in p) money(p.budget);
  if ("statuses" in p) {
    fields(p.statuses, ids);
    for (const k of ids)
      if (k !== u.id && !same(p.statuses[k], t.statuses[k]))
        fail("不能代替其他成员设置状态", "FORBIDDEN");
    for (const v of Object.values(p.statuses)) str(v, 40);
  }
  if ("favorites" in p)
    for (const f of rows(p.favorites)) {
      fields(f, ["id", "title", "note", "photo", "url", "likes"]);
      str(f.title);
      if (f.note != null && String(f.note).length > 1000) fail("备注过长");
      if (f.url && (!/^https?:\/\//i.test(f.url) || f.url.length > 2000))
        fail("收藏网址无效");
      if (
        !Array.isArray(f.likes) ||
        new Set(f.likes).size !== f.likes.length ||
        f.likes.some((x) => !ids.includes(x))
      )
        fail("点赞成员无效");
      const old = t.favorites.find((x) => x.id === f.id);
      if (
        !same(
          [...f.likes.filter((x) => x !== u.id)].sort(),
          [...(old?.likes || []).filter((x) => x !== u.id)].sort(),
        )
      )
        fail("不能代替其他成员点赞", "FORBIDDEN");
    }
  if ("itinerary" in p) {
    if (
      !Array.isArray(p.itinerary) ||
      p.itinerary.length !== t.itinerary.length
    )
      fail("行程天数无效");
    for (const day of p.itinerary)
      for (const a of rows(day, 50)) {
        fields(a, [
          "id",
          "title",
          "start",
          "end",
          "location",
          "kind",
          "type",
          "travel",
          "notes",
          "locked",
          "participants",
        ]);
        str(a.title);
        str(a.location);
        if (String(a.notes || "").length > 2000) fail("备注过长");
        if (
          a.participants !== undefined &&
          (!Array.isArray(a.participants) ||
            new Set(a.participants).size !== a.participants.length ||
            a.participants.some((x) => !ids.includes(x)))
        )
          fail("活动参与成员无效");
        schedule.validateActivity(a);
      }
  }
  if ("bills" in p)
    for (const b of rows(p.bills)) {
      fields(b, [
        "id",
        "title",
        "amount",
        "payer",
        "participants",
        "category",
        "date",
      ]);
      str(b.title);
      money(b.amount);
      if (
        b.amount === 0 ||
        !ids.includes(b.payer) ||
        !Array.isArray(b.participants) ||
        !b.participants.length ||
        new Set(b.participants).size !== b.participants.length ||
        b.participants.some((x) => !ids.includes(x))
      )
        fail("账单成员或金额无效");
      if (!["住宿", "餐饮", "交通", "门票", "其他"].includes(b.category))
        fail("账单分类无效");
      date(b.date);
      if (b.date < t.startDate || b.date > t.endDate)
        fail("账单日期不在旅行期间");
    }
  if ("tasks" in p) {
    for (const task of rows(p.tasks)) {
      fields(task, ["id", "title", "owner", "done"]);
      str(task.title);
      if (
        typeof task.done !== "boolean" ||
        (task.owner && !ids.includes(task.owner))
      )
        fail("任务无效");
      const old = t.tasks.find((x) => x.id === task.id);
      if (old?.owner && old.owner !== u.id && !same(old, task))
        fail("不能修改他人的任务", "FORBIDDEN");
      if (!old && task.owner && task.owner !== u.id)
        fail("不能给其他成员分配任务", "FORBIDDEN");
      if (old && task.owner !== old.owner && task.owner && task.owner !== u.id)
        fail("不能转交给其他成员", "FORBIDDEN");
    }
    for (const old of t.tasks)
      if (
        old.owner &&
        old.owner !== u.id &&
        !p.tasks.some((x) => x.id === old.id)
      )
        fail("不能删除他人的任务", "FORBIDDEN");
  }
}
function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatar: AVATARS.includes(u.avatar) ? u.avatar : "sage",
  };
}
function createCore(repo, { model } = {}) {
  const provider = () => model || require("./model.cjs");
  return async (input) => {
    try {
      if (!input || typeof input !== "object") fail("请求无效");
      const result = await repo.transaction(async (tx) => {
        const action = input.action,
          now = Date.now();
        if (action === "guest") {
          const key = "guest:" + id();
          const user = {
            id: id(),
            email: "",
            name: str(input.name || "旅伴", 40),
            avatar: AVATARS.includes(input.avatar) ? input.avatar : "sage",
            salt: "",
            password: "",
            guest: true,
          };
          await tx.put("users", key, user);
          const token = id() + id();
          await tx.put("sessions", hash(token), {
            userId: user.id,
            userKey: key,
            expires: now + 7 * 86400000,
          });
          return { ok: true, data: { token, user: publicUser(user) } };
        }
        if (action === "register" || action === "login") {
          const email = str(input.email || input.username, 254).toLowerCase(),
            password = str(input.password, 128);
          if (password.length < 10) fail("密码至少 10 位");
          const key = hash(email),
            throttle = (await tx.get("attempts", key)) || {
              count: 0,
              until: now + 900000,
            };
          if (throttle.until < now) {
            throttle.count = 0;
            throttle.until = now + 900000;
          }
          if (throttle.count >= 10)
            fail("登录尝试过多，请稍后重试", "RATE_LIMIT");
          let user = await tx.get("users", key);
          if (action === "register") {
            if (user) fail("账号已存在");
            const salt = id();
            user = {
              id: id(),
              email,
              name: str(input.name, 40),
              avatar: AVATARS.includes(input.avatar) ? input.avatar : "sage",
              salt,
              password: crypto.scryptSync(password, salt, 64).toString("hex"),
            };
            await tx.put("users", key, user);
          } else if (
            !user ||
            !crypto.timingSafeEqual(
              Buffer.from(user.password, "hex"),
              crypto.scryptSync(password, user.salt, 64),
            )
          ) {
            throttle.count++;
            await tx.put("attempts", key, throttle);
            return { ok: false, error: "账号或密码错误", code: "AUTH" };
          }
          await tx.delete("attempts", key);
          const token = id() + id();
          await tx.put("sessions", hash(token), {
            userId: user.id,
            userKey: key,
            expires: now + 7 * 86400000,
          });
          return {
            ok: true,
            data: { token, user: publicUser(user) },
          };
        }
        const session =
          typeof input.token === "string"
            ? await tx.get("sessions", hash(input.token))
            : null;
        if (!session || session.expires < now) fail("请重新登录", "AUTH");
        const u = await tx.get("users", session.userKey);
        if (!u) fail("请重新登录", "AUTH");
        if (action === "getSession")
          return {
            ok: true,
            data: {
              user: publicUser(u),
              lastTripId: session.lastTripId || null,
            },
          };
        if (action === "updateProfile") {
          const name = input.name === undefined ? u.name : str(input.name, 40);
          const avatar =
            input.avatar === undefined
              ? u.avatar || "sage"
              : String(input.avatar);
          if (!AVATARS.includes(avatar)) fail("头像无效");
          u.name = name;
          u.avatar = avatar;
          await tx.put("users", session.userKey, u);
          const trips = await tx.list("trips");
          for (const t of trips) {
            const m = membership(t, u);
            if (!m) continue;
            m.name = name;
            m.initial = name.slice(0, 1);
            m.avatar = avatar;
            m.color = AVATAR_COLORS[avatar] || colorFor(u.id);
            t.version++;
            t.updatedAt = now;
            await tx.put("trips", t.id, t);
          }
          return { ok: true, data: { user: publicUser(u) } };
        }
        const selectTrip = async (tripId) => {
          if (session.lastTripId !== tripId)
            await tx.put("sessions", hash(input.token), {
              ...session,
              lastTripId: tripId,
            });
        };
        if (action === "logout") {
          await tx.delete("sessions", hash(input.token));
          return { ok: true, data: true };
        }
        if (action === "listTrips") {
          const index = (await tx.get("user_trips", u.id)) || { ids: [] };
          const trips = [];
          for (const tripId of index.ids) {
            const t = await tx.get("trips", tripId);
            if (t?.members.some((m) => m.id === u.id)) trips.push(t);
          }
          trips.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          return { ok: true, data: trips };
        }
        if (action === "createTrip" || action === "createDemoTrip") {
          const classroom = action === "createDemoTrip";
          const f = classroom
            ? {
                name: "厦门周末漫游",
                destination: "厦门",
                startDate: "2026-12-12",
                endDate: "2026-12-13",
                budget: 120000,
              }
            : input.form || {};
          fields(f, [
            "name",
            "destination",
            "startDate",
            "endDate",
            "budget",
            "cover",
          ]);
          const destination = str(f.destination, 40);
          const startDate = f.startDate || new Date().toISOString().slice(0, 10);
          const endDate =
            f.endDate ||
            new Date(Date.parse(startDate) + 86400000)
              .toISOString()
              .slice(0, 10);
          const budget = f.budget === undefined ? 200000 : f.budget;
          money(budget);
          validateCover(f.cover);
          const n = (date(endDate) - date(startDate)) / 86400000 + 1;
          if (n < 1 || n > 14) fail("旅行必须为 1–14 天");
          const t = {
            id: id(),
            name: f.name ? str(f.name, 60) : destination,
            destination,
            startDate,
            endDate,
            budget,
            cover: f.cover || "/static/park.jpg",
            version: 1,
            revision: 0,
            inviteCode: id().toUpperCase(),
            creatorId: u.id,
            status: "active",
            members: [member(u, "创建者")],
            statuses: { [u.id]: "刚刚好" },
            favorites: [],
            itinerary: Array.from({ length: n }, () => []),
            bills: [],
            tasks: [],
            proposals: [],
            undo: null,
            updatedAt: now,
            ...(classroom ? { classroom: true } : {}),
          };
          if (classroom)
            Object.assign(t, classroomContent(t.members, t.startDate));
          await tx.put("trips", t.id, t);
          await tx.put("invites", t.inviteCode, { tripId: t.id });
          const index = (await tx.get("user_trips", u.id)) || { ids: [] };
          index.ids.push(t.id);
          await tx.put("user_trips", u.id, index);
          await selectTrip(t.id);
          return { ok: true, data: t };
        }
        if (action === "joinTrip") {
          const code = str(input.code, 40).toUpperCase();
          const invite = await tx.get("invites", code);
          const t = invite ? await tx.get("trips", invite.tripId) : null;
          if (!t) fail("邀请码无效", "NOT_FOUND");
          if (t.status === "ended") fail("这趟旅行已经结束");
          const existing = membership(t, u);
          if (!existing) {
            if (activeMembers(t).length >= 20) fail("成员已达上限");
            t.members.push(member(u));
            t.statuses[u.id] = "刚刚好";
            t.version++;
            t.updatedAt = now;
          } else if (existing.leftAt) {
            delete existing.leftAt;
            existing.role = "旅行成员";
            existing.name = u.name;
            existing.initial = u.name.slice(0, 1);
            existing.avatar = AVATARS.includes(u.avatar) ? u.avatar : "sage";
            existing.color =
              AVATAR_COLORS[existing.avatar] || colorFor(u.id);
            t.version++;
            t.updatedAt = now;
          }
          const index = (await tx.get("user_trips", u.id)) || { ids: [] };
          if (!index.ids.includes(t.id)) index.ids.push(t.id);
          await tx.put("user_trips", u.id, index);
          await tx.put("trips", t.id, t);
          await selectTrip(t.id);
          return { ok: true, data: t };
        }
        if (action === "listFeedback") {
          const all = await tx.list("private_feedback");
          const list = [];
          for (const f of all) {
            if (f.owner !== u.id) continue;
            const trip = await tx.get("trips", f.tripId);
            const published = !!trip?.proposals?.some((p) => p.id === f.id);
            list.push({
              id: f.id,
              tripId: f.tripId,
              text: f.text,
              proposal: f.proposal,
              source: f.source,
              createdAt: f.createdAt,
              published,
            });
          }
          list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          return { ok: true, data: list };
        }
        let feedback, preview;
        if (
          [
            "getFeedback",
            "publishFeedback",
            "updateFeedback",
            "deleteFeedback",
          ].includes(action)
        ) {
          feedback = await tx.get("private_feedback", str(input.feedbackId));
          if (!feedback || feedback.owner !== u.id)
            fail("无权读取此反馈", "FORBIDDEN");
        }
        if (action === "publishProposal") {
          preview = await tx.get("private_proposals", str(input.proposalId));
          if (!preview || preview.owner !== u.id)
            fail("无权发布此方案", "FORBIDDEN");
        }
        const t = await tx.get(
          "trips",
          feedback?.tripId || preview?.tripId || str(input.tripId),
        );
        if (!t || !membership(t, u)) fail("无权访问此旅行", "FORBIDDEN");
        const save = async () => {
          t.version++;
          t.updatedAt = Date.now();
          await tx.put("trips", t.id, t);
          return { ok: true, data: t };
        };
        if (action === "getTrip") {
          await selectTrip(t.id);
          return { ok: true, data: t };
        }
        if (action === "updateTrip") {
          requireActive(t, u);
          const f = input.form;
          if (input.confirmed !== true) fail("请确认修改旅行信息");
          if (input.version !== undefined && input.version !== t.version)
            fail("旅行已更新，请刷新后重试", "CONFLICT");
          fields(f, [
            "name",
            "destination",
            "startDate",
            "endDate",
            "budget",
            "cover",
            "status",
          ]);
          if (t.status === "ended" && f.status !== "active")
            fail("旅行已结束，请先重新开启再修改");
          if ("name" in f) t.name = str(f.name, 60);
          if ("destination" in f) t.destination = str(f.destination, 40);
          if ("budget" in f) t.budget = money(f.budget);
          if ("cover" in f) {
            validateCover(f.cover);
            t.cover = f.cover;
          }
          if ("startDate" in f || "endDate" in f) {
            const start = f.startDate || t.startDate,
              end = f.endDate || t.endDate;
            const n = (date(end) - date(start)) / 86400000 + 1;
            if (n < 1 || n > 14) fail("旅行必须为 1–14 天");
            if (t.bills.some((b) => b.date < start || b.date > end))
              fail("有账单日期不在新的旅行日期内，请先调整账单");
            t.itinerary = resizedItinerary(t, n);
            t.startDate = start;
            t.endDate = end;
          }
          if ("status" in f) {
            if (!["active", "ended"].includes(f.status))
              fail("旅行状态无效");
            if (f.status === "ended") {
              requireCreator(t, u);
              t.status = "ended";
              t.endedAt = now;
            } else {
              requireCreator(t, u);
              t.status = "active";
              delete t.endedAt;
            }
          }
          t.revision++;
          t.undo = null;
          return save();
        }
        if (action === "deleteTrip") {
          requireCreator(t, u);
          if (input.confirmed !== true) fail("请确认删除旅行");
          if (input.version !== undefined && input.version !== t.version)
            fail("旅行已更新，请刷新后重试", "CONFLICT");
          await tx.delete("trips", t.id);
          await tx.delete("invites", t.inviteCode);
          return { ok: true, data: { deleted: true, tripId: t.id } };
        }
        if (action === "leaveTrip") {
          const m = requireActive(t, u);
          if (input.confirmed !== true) fail("请确认退出旅行");
          if (activeMembers(t).filter((x) => x.id !== u.id).length === 0)
            fail("你是最后一位成员，请删除旅行或保留它");
          m.leftAt = now;
          m.role = "已退出";
          for (const task of t.tasks)
            if (task.owner === u.id) task.owner = "";
          if (t.creatorId === u.id) {
            const next = activeMembers(t).find((x) => x.id !== u.id);
            t.creatorId = next ? next.id : null;
            if (next) next.role = "创建者";
          }
          t.version++;
          t.updatedAt = now;
          await tx.put("trips", t.id, t);
          return { ok: true, data: { left: true, tripId: t.id } };
        }
        if (action === "removeMember") {
          requireCreator(t, u);
          if (input.confirmed !== true) fail("请确认移除成员");
          if (t.status === "ended") fail("旅行已结束，成员记录仅可查看");
          const target = activeMembers(t).find((m) => m.id === input.memberId);
          if (!target) fail("成员不存在");
          if (target.id === u.id) fail("请使用退出旅行");
          target.leftAt = now;
          target.role = "已移除";
          for (const task of t.tasks)
            if (task.owner === target.id) task.owner = "";
          t.version++;
          t.updatedAt = now;
          await tx.put("trips", t.id, t);
          return { ok: true, data: t };
        }
        if (
          [
            "saveTrip",
            "resetClassroom",
            "submitFeedback",
            "analyze",
            "publishFeedback",
            "publishSuggestion",
            "publishProposal",
            "confirmProposal",
            "applyProposal",
            "undoProposal",
          ].includes(action)
        )
          requireActive(t, u);
        if (
          t.status === "ended" &&
          action !== "getTrip" &&
          action !== "leaveTrip"
        )
          fail("旅行已结束，数据仅可查看");
        if (action === "resetClassroom") {
          if (!t.classroom || t.creatorId !== u.id)
            fail("只有课堂旅行创建者可以恢复示例", "FORBIDDEN");
          if (input.confirmed !== true) fail("请确认恢复课堂示例");
          if (input.version !== t.version)
            fail("旅行已更新，请刷新后重试", "CONFLICT");
          Object.assign(t, classroomContent(t.members, t.startDate), {
            budget: 120000,
            proposals: [],
            undo: null,
          });
          t.revision++;
          return save();
        }
        if (action === "saveTrip") {
          if (input.confirmed !== true) fail("请确认提交共享修改");
          if (input.version !== t.version)
            fail("旅行已更新，请刷新后重试", "CONFLICT");
          validatePatch(t, input.trip, u);
          if (input.trip.itinerary && !same(t.itinerary, input.trip.itinerary)) {
            t.revision++;
            t.undo = null;
          }
          Object.assign(t, input.trip);
          return save();
        }
        if (action === "publishSuggestion") {
          if (input.confirmed !== true) fail("请确认发布建议");
          const text = str(input.text, 500);
          t.proposals.push({
            id: id(),
            text,
            source: "user",
            draft: null,
          });
          return save();
        }
        if (action === "getFeedback")
          return {
            ok: true,
            data: {
              id: feedback.id,
              tripId: feedback.tripId,
              text: feedback.text,
              proposal: feedback.proposal,
              source: feedback.source,
            },
          };
        if (action === "updateFeedback") {
          if (t.proposals.some((p) => p.id === feedback.id))
            fail("提案已发布，不能再修改草稿");
          if (input.text !== undefined) feedback.text = str(input.text, 500);
          if (input.proposal !== undefined)
            feedback.proposal = str(input.proposal, 500);
          feedback.updatedAt = now;
          await tx.put("private_feedback", feedback.id, feedback);
          return {
            ok: true,
            data: {
              id: feedback.id,
              tripId: feedback.tripId,
              text: feedback.text,
              proposal: feedback.proposal,
              source: feedback.source,
              published: false,
            },
          };
        }
        if (action === "deleteFeedback") {
          if (t.proposals.some((p) => p.id === feedback.id))
            fail("提案已发布，不能删除草稿");
          await tx.delete("private_feedback", feedback.id);
          return { ok: true, data: { deleted: true } };
        }
        if (action === "submitFeedback" || action === "analyze") {
          const key = u.id + ":" + Math.floor(now / 3600000),
            usage = (await tx.get("usage", key)) || { count: 0 };
          if (usage.count >= 20) fail("每小时最多请求 20 次建议", "RATE_LIMIT");
          usage.count++;
          await tx.put("usage", key, usage);
          const text =
            action === "submitFeedback" ? str(input.text, 500) : null;
          if (
            action === "analyze" &&
            (!Number.isInteger(input.day) || !t.itinerary[input.day])
          )
            fail("日期序号无效");
          return {
            work: {
              action,
              text,
              day: input.day,
              trip: t,
              userId: u.id,
              sessionKey: hash(input.token),
            },
          };
        }
        if (action === "publishFeedback" || action === "publishProposal") {
          if (input.confirmed !== true) fail("请主动确认公开建议");
          const source = feedback || preview;
          if (!t.proposals.some((p) => p.id === source.id)) {
            const p = feedback
              ? {
                  id: feedback.id,
                  text:
                    input.text === undefined
                      ? feedback.proposal
                      : str(input.text, 500),
                  source: feedback.source,
                  draft: null,
                }
              : {
                  id: preview.id,
                  text: preview.text,
                  source: preview.source,
                  day: preview.day,
                  draft: preview.draft,
                };
            if (p.draft) negotiation.validateDraft(t, p.draft);
            t.proposals.push(p);
          }
          return save();
        }
        if (action === "confirmProposal" || action === "applyProposal") {
          if (input.confirmed !== true) fail("请主动确认方案");
          const p = t.proposals.find((x) => x.id === input.proposalId);
          if (!p?.draft) fail("没有可执行草稿");
          if (action === "confirmProposal")
            negotiation.confirmDraft(t, p.draft, u.id);
          else {
            if (input.confirmed !== true) fail("请确认应用");
            negotiation.applyDraft(t, p.draft);
          }
          return save();
        }
        if (action === "undoProposal") {
          if (input.confirmed !== true) fail("请确认撤销");
          negotiation.undoAdjustment(t);
          return save();
        }
        fail("未知操作", "NOT_FOUND");
      });
      if (!result?.work) return result;
      // Never hold a database transaction while waiting for an external model.
      const w = result.work;
      const budget = budgetReport(w.trip);
      const rules =
        w.action === "analyze"
          ? {
              ...schedule.analyzeSchedule(w.trip.itinerary[w.day]),
              budget,
            }
          : null;
      let advice =
        w.action === "submitFeedback"
          ? await provider().proposal({ text: w.text })
          : await provider().analyze({
              trip: w.trip,
              day: w.day,
              rules,
            });
      if (w.action === "analyze" && advice.source !== "model")
        advice = {
          ...advice,
          text: ruleAdvice(w.trip, w.day, rules),
          source: "rules",
        };
      if (
        w.action === "submitFeedback" &&
        advice.source !== "model" &&
        /休息|太多|少.*景点|自由/.test(w.text)
      ) {
        const activities =
          w.trip.itinerary[Number.isInteger(w.day) ? w.day : 0] || [];
        const candidate = [...activities]
          .reverse()
          .find(
            (a) =>
              a.kind === "活动" &&
              !a.locked &&
              schedule.minutes(a.start) >= 720,
          );
        advice = {
          ...advice,
          text: candidate
            ? `建议将「${candidate.title}」设为可选活动，下午预留一小时自由时间；后续安排可一起商量后再调整。`
            : "建议下午预留一小时自由时间，再共同确定需要减少的安排。",
        };
      }
      return await repo.transaction(async (tx) => {
        const session = await tx.get("sessions", w.sessionKey);
        if (!session || session.expires < Date.now())
          fail("请重新登录", "AUTH");
        const t = await tx.get("trips", w.trip.id);
        const m = t && membership(t, { id: w.userId });
        if (!m || m.leftAt) fail("无权访问此旅行", "FORBIDDEN");
        await tx.put("agent_logs", id(), {
          userId: w.userId,
          tripId: t.id,
          action: w.action,
          source: advice.source,
          reason: advice.reason || "",
          createdAt: Date.now(),
        });
        if (w.action === "submitFeedback") {
          const f = {
            id: id(),
            owner: w.userId,
            tripId: t.id,
            text: w.text,
            proposal: advice.text,
            source: advice.source,
            createdAt: Date.now(),
          };
          await tx.put("private_feedback", f.id, f);
          return {
            ok: true,
            data: {
              id: f.id,
              tripId: f.tripId,
              text: f.text,
              proposal: f.proposal,
              source: f.source,
              published: false,
            },
          };
        }
        if (t.version !== w.trip.version)
          fail("分析期间旅行已更新，请重新分析", "CONFLICT");
        let draft = null;
        try {
          draft = negotiation.healthDraft(t, w.day);
        } catch {}
        const p = {
          id: id(),
          text: advice.text,
          source: advice.source,
          reason: advice.reason || "",
          day: w.day,
          report: {
            ...schedule.analyzeSchedule(t.itinerary[w.day]),
            budget: budgetReport(t),
          },
          draft,
        };
        await tx.put("private_proposals", p.id, {
          ...p,
          owner: w.userId,
          tripId: t.id,
        });
        return { ok: true, data: p };
      });
    } catch (e) {
      return {
        ok: false,
        error: e.code ? e.message : e.message || "操作失败",
        code: e.code || "VALIDATION",
      };
    }
  };
}
module.exports = { createCore, validatePatch };
