import { reactive, computed, watch } from "vue";
// #ifndef H5
const cloudModules = import.meta.glob("./cloud-config.js", { eager: true });
const cloudConfig = cloudModules["./cloud-config.js"]?.cloudConfig;
// #endif
// Mini program / App use the bound uniCloud space by default.
let defaultEndpoint = "unicloud";
// #ifdef H5
defaultEndpoint = "/api";
// #endif
// Endpoint is deployment configuration, never a credential. Tokens stay in memory.
export const connection = reactive({
  endpoint: import.meta.env.VITE_WITHUS_API_URL || defaultEndpoint,
  token: "",
  user: null,
  trip: null,
  baseline: "",
  active: false,
  busy: false,
  error: "",
  restoring: false,
  lastSyncedAt: null,
  sessionEpoch: 0,
  saveState: "idle",
  saveError: "",
  autosave: true,
});
// #ifndef H5
const TOKEN_KEY = "withus.session.v1";
try {
  const saved = uni.getStorageSync(TOKEN_KEY);
  if (saved) connection.token = saved;
} catch {}
// #endif
export function setSessionToken(token) {
  connection.token = token || "";
  // #ifndef H5
  try {
    if (token) uni.setStorageSync(TOKEN_KEY, token);
    else uni.removeStorageSync(TOKEN_KEY);
  } catch {}
  // #endif
}
export function clearSessionToken() {
  setSessionToken("");
}
export const changeSession = () => {
  connection.sessionEpoch++;
};
const fields = [
  "favorites",
  "itinerary",
  "bills",
  "tasks",
  "budget",
  "statuses",
];
export const editableTrip = (trip) =>
  Object.fromEntries(
    fields.map((k) => [
      k,
      JSON.parse(JSON.stringify(trip[k] ?? (k === "statuses" ? {} : []))),
    ]),
  );
export const pendingChanges = computed(
  () =>
    connection.active &&
    JSON.stringify(editableTrip(connection.trip)) !== connection.baseline,
);

let saveTimer = null;
let saveChain = Promise.resolve();
let installedAt = 0;
let pollTimer = null;
let polling = false;
function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    if (polling) return;
    if (!connection.active || !connection.trip || connection.busy) return;
    if (connection.saveState === "saving" || pendingChanges.value) return;
    polling = true;
    try {
      const latest = await api("getTrip", { tripId: connection.trip.id });
      if (
        latest.version !== connection.trip.version ||
        JSON.stringify(editableTrip(latest)) !==
          JSON.stringify(editableTrip(connection.trip))
      )
        installTrip(latest);
    } catch {
    } finally {
      polling = false;
    }
  }, 5000);
}

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const list = (v) => (Array.isArray(v) ? v : []);
function mergeList(remote, local, base, mergeItem) {
  const rm = new Map(list(remote).map((x) => [x.id, x]));
  const lm = new Map(list(local).map((x) => [x.id, x]));
  const bm = new Map(list(base).map((x) => [x.id, x]));
  const result = [];
  for (const r of rm.values()) {
    const l = lm.get(r.id),
      b = bm.get(r.id);
    if (!l) {
      if (!b) result.push(r);
      else if (eq(r, b)) continue;
      else throw Error("双方修改了同一项数据");
      continue;
    }
    const localChanged = !eq(l, b),
      remoteChanged = !eq(r, b);
    if (localChanged && !remoteChanged) result.push(l);
    else if (!localChanged) result.push(r);
    else if (eq(l, r)) result.push(l);
    else if (mergeItem) result.push(mergeItem(r, l, b));
    else throw Error("双方修改了同一项数据");
  }
  for (const l of lm.values()) {
    if (rm.has(l.id)) continue;
    if (!bm.has(l.id)) {
      result.push(l);
      continue;
    }
    if (!eq(l, bm.get(l.id))) result.push(l);
  }
  return result;
}
function mergeFavorites(remote, local, base) {
  return mergeList(remote, local, base, (r, l) => ({
    ...r,
    ...l,
    likes: [...new Set([...list(r.likes), ...list(l.likes)])],
  }));
}
function mergeItinerary(remote, local, base) {
  const r = list(remote),
    l = list(local),
    b = list(base);
  const days = Math.max(r.length, l.length, b.length);
  const out = [];
  for (let i = 0; i < days; i++) {
    const rd = list(r[i]),
      ld = list(l[i]),
      bd = list(b[i]);
    if (eq(ld, bd)) out.push(rd);
    else if (eq(rd, bd)) out.push(ld);
    else out.push(mergeList(rd, ld, bd));
  }
  return out;
}
function mergeStatuses(remote, local, base) {
  const out = { ...(remote || {}) };
  for (const id of Object.keys(local || {}))
    if (!eq(local[id], base?.[id])) out[id] = local[id];
  return out;
}
export function mergeEditable(remote, local, base) {
  const merged = { ...local };
  merged.budget = eq(local.budget, base.budget) ? remote.budget : local.budget;
  merged.statuses = mergeStatuses(remote.statuses, local.statuses, base.statuses);
  merged.favorites = mergeFavorites(
    remote.favorites,
    local.favorites,
    base.favorites,
  );
  merged.bills = mergeList(remote.bills, local.bills, base.bills);
  merged.tasks = mergeList(remote.tasks, local.tasks, base.tasks);
  merged.itinerary = mergeItinerary(
    remote.itinerary,
    local.itinerary,
    base.itinerary,
  );
  return merged;
}
async function tryConflictMerge() {
  for (let attempt = 0; attempt < 2; attempt++) {
    let remote;
    try {
      remote = await api("getTrip", { tripId: connection.trip.id });
    } catch {
      return false;
    }
    let merged;
    try {
      merged = mergeEditable(
        editableTrip(remote),
        editableTrip(connection.trip),
        JSON.parse(connection.baseline),
      );
    } catch {
      return false;
    }
    try {
      const data = await api("saveTrip", {
        tripId: connection.trip.id,
        version: remote.version,
        trip: merged,
        confirmed: true,
      });
      installTrip(data);
      return true;
    } catch (e) {
      if (e.code !== "CONFLICT") return false;
    }
  }
  return false;
}

function scheduleAutosave() {
  if (!connection.active || !connection.autosave) return;
  if (!pendingChanges.value) return;
  connection.saveState = "pending";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushPending().catch(() => {});
  }, 900);
}
watch(
  () => (connection.trip ? JSON.stringify(editableTrip(connection.trip)) : ""),
  () => {
    if (!connection.active) return;
    if (Date.now() - installedAt < 50) return;
    scheduleAutosave();
  },
);
export async function flushPending() {
  if (!connection.active || !connection.trip) return false;
  if (!pendingChanges.value) {
    connection.saveState = "saved";
    return false;
  }
  clearTimeout(saveTimer);
  saveTimer = null;
  const run = saveChain.then(async () => {
    if (!connection.active || !connection.trip) return false;
    if (!pendingChanges.value) {
      connection.saveState = "saved";
      return false;
    }
    connection.saveState = "saving";
    connection.saveError = "";
    try {
      await syncChanges();
      connection.saveState = "saved";
      connection.saveError = "";
      return true;
    } catch (e) {
      if (e.code === "CONFLICT") {
        connection.saveState = "saving";
        const merged = await tryConflictMerge();
        if (merged) {
          connection.saveState = "saved";
          connection.saveError = "";
          return true;
        }
        connection.saveState = "conflict";
      } else {
        connection.saveState = "error";
      }
      connection.saveError = e.message;
      throw e;
    }
  });
  saveChain = run.catch(() => {});
  return run;
}
export async function api(action, args = {}) {
  const requestToken = connection.token;
  const requestEpoch = connection.sessionEpoch;
  const requestEndpoint = connection.endpoint;
  const checkSession = () => {
    if (
      connection.token !== requestToken ||
      connection.sessionEpoch !== requestEpoch ||
      connection.endpoint !== requestEndpoint
    )
      throw Object.assign(Error("会话已切换，请重试"), { code: "AUTH" });
  };
  if (connection.endpoint === "unicloud") {
    if (typeof uniCloud === "undefined")
      throw Error("请在 HBuilderX 中绑定 uniCloud 服务空间并重新运行。");
    let client = uniCloud;
    // #ifndef H5
    if (
      cloudConfig?.accessKey &&
      cloudConfig?.secretKey &&
      typeof uniCloud.init === "function"
    ) {
      if (!cloudClient) cloudClient = uniCloud.init(cloudConfig);
      client = cloudClient;
    }
    // #endif
    if (!client?.callFunction)
      throw Error("云函数客户端初始化失败，请重新打开小程序。");
    const response = await client.callFunction({
      name: "withus",
      data: { ...args, action, token: connection.token },
    });
    checkSession();
    let body = response.result;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {}
    }
    if (!body?.ok) {
      const detail =
        response.errMsg ||
        (response.errCode ? `错误码 ${response.errCode}` : "") ||
        (body ? "" : JSON.stringify(response).slice(0, 180));
      const e = Error(
        (body?.error || "云函数请求失败") + (detail ? `：${detail}` : ""),
      );
      e.code = body?.code || response.errCode;
      e.requestId = response.requestId;
      throw e;
    }
    return body.data;
  }
  let web = false;
  // #ifdef H5
  web = connection.endpoint === "/api";
  // #endif
  if (
    !web &&
    !/^https:\/\//.test(connection.endpoint) &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(connection.endpoint)
  )
    throw Error("联网地址必须使用 HTTPS；仅本机开发允许 HTTP。");
  let res;
  // #ifdef H5
  if (web) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch("/api", {
        method: "POST",
        credentials: "same-origin",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "X-WithUs-Web": "1" },
        body: JSON.stringify({ ...args, action }),
      });
      res = { data: await response.json() };
    } catch {
      throw Error("网络不可用，修改仍保留在当前页面；可重试或返回本机模式。");
    } finally {
      clearTimeout(timer);
    }
  }
  // #endif
  if (!web)
    res = await new Promise((resolve, reject) =>
      uni.request({
        url: connection.endpoint,
        method: "POST",
        timeout: 25000,
        header: { "Content-Type": "application/json" },
        data: { ...args, action, token: connection.token },
        success: resolve,
        fail: () =>
          reject(
            Error("网络不可用，修改仍保留在当前页面；可重试或返回本机模式。"),
          ),
      }),
    );
  checkSession();
  const body = res.data;
  if (!body?.ok) {
    const e = Error(body?.error || "服务端请求失败");
    e.code = body?.code;
    if (e.code === "CONFLICT")
      e.message =
        "其他成员已更新旅行。你的修改尚未提交，请先查看最新版本，避免覆盖。";
    throw e;
  }
  return body.data;
}
export function installTrip(trip) {
  // UI-only settings are not shared or entrusted to model providers.
  connection.trip = {
    ...trip,
    settings: trip.settings || {
      mode: "quiet",
      provider: "off",
      remember: false,
    },
    events: [],
    preferences: "",
    statuses: trip.statuses || {},
    dismissed: false,
  };
  connection.baseline = JSON.stringify(editableTrip(connection.trip));
  connection.active = true;
  connection.lastSyncedAt = Date.now();
  connection.saveState = "saved";
  connection.saveError = "";
  installedAt = Date.now();
  startPolling();
}
let cloudClient = null;
let recovery;
export function restoreSession() {
  if (recovery) return recovery;
  // #ifdef H5
  if (connection.endpoint !== "/api") return Promise.resolve();
  // #endif
  // #ifndef H5
  if (!connection.token) return Promise.resolve();
  // #endif
  connection.restoring = true;
  connection.error = "";
  recovery = (async () => {
    try {
      const session = await api("getSession");
      connection.user = session.user;
      if (session.lastTripId) {
        const trip = await api("getTrip", { tripId: session.lastTripId });
        const { enterOnline } = await import("./storage.js");
        enterOnline(trip);
      }
    } catch (e) {
      if (e.code === "AUTH") clearSessionToken();
      else connection.error = "恢复会话失败，请检查网络后重试。";
    } finally {
      connection.restoring = false;
      recovery = null;
    }
  })();
  return recovery;
}
export async function ensureGuest(name, avatar = "sage", { adopt = true } = {}) {
  if (connection.user) return connection.user;
  const r = await api("guest", { name, avatar });
  setSessionToken(r.token || "");
  if (adopt) {
    connection.user = r.user;
    changeSession();
  }
  return r.user;
}
export function adoptGuest(user) {
  connection.user = user;
  changeSession();
}
export async function syncChanges() {
  const data = await api("saveTrip", {
    tripId: connection.trip.id,
    version: connection.trip.version,
    trip: editableTrip(connection.trip),
    confirmed: true,
  });
  installTrip(data);
  return data;
}
export async function refreshOnline() {
  installTrip(await api("getTrip", { tripId: connection.trip.id }));
}
export async function fetchLatestTrip() {
  const trip = await api("getTrip", { tripId: connection.trip.id });
  installTrip(trip);
  return trip;
}
export const ask = (title, content) =>
  new Promise((resolve) =>
    uni.showModal({
      title,
      content,
      success: (r) => resolve(r.confirm),
      fail: () => resolve(false),
    }),
  );
