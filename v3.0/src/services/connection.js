import { reactive, computed, watch } from "vue";
const platform = uni;
let enterOnline;
export function registerOnlineInstaller(install) { enterOnline = install; }
let defaultEndpoint = "http://127.0.0.1:8787/api";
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
  opened: false,
  demoMember: null,
  restoring: false,
  lastSyncedAt: null,
  sessionEpoch: 0,
  saveState: "idle",
  saveError: "",
  autosave: true,
  sheets: 0,
  refreshError: false,
});
const TOKEN_KEY = "withus.session.v2";
// Only native clients persist a bearer session, bound to its server address.
// H5 continues to use the server's HttpOnly cookie.
// #ifndef H5
try {
  const saved = platform.getStorageSync(TOKEN_KEY);
  if (saved?.endpoint === connection.endpoint) connection.token = saved.token || "";
} catch {}
// #endif
export function setSessionToken(token) {
  connection.token = token || "";
  // #ifndef H5
  if (token) platform.setStorageSync(TOKEN_KEY, { endpoint: connection.endpoint, token });
  else platform.removeStorageSync(TOKEN_KEY);
  // #endif
}
export const clearSessionToken = () => setSessionToken("");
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
function requestNative(options) {
  // #ifdef MP-WEIXIN
  return platform.request(options);
  // #endif
  // #ifndef MP-WEIXIN
  return uni.request(options);
  // #endif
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
    const response = await uniCloud.callFunction({
      name: "withus",
      data: { ...args, action, token: connection.token },
    });
    checkSession();
    const body = response.result;
    if (!body?.ok) {
      const e = Error(body?.error || "云函数请求失败");
      e.code = body?.code;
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
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(connection.endpoint) &&
    !(import.meta.env.VITE_WITHUS_ALLOW_LAN === "true" && /^http:\/\/(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+)(:\d+)?\/api$/.test(connection.endpoint))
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
      throw Error("网络不可用，修改仍保留在当前页面；可重试或返回本地演示。");
    } finally {
      clearTimeout(timer);
    }
  }
  // #endif
  if (!web)
    res = await new Promise((resolve, reject) =>
      requestNative({
        url: connection.endpoint,
        method: "POST",
        timeout: 25000,
        header: { "Content-Type": "application/json" },
        data: { ...args, action, token: connection.token },
        success: resolve,
        fail: () =>
          reject(
            Error("网络不可用，修改仍保留在当前页面；可重试或返回本地演示。"),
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
  connection.refreshError = false;
  connection.lastSyncedAt = Date.now();
  connection.saveState = "saved";
  connection.saveError = "";
}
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
        if (!enterOnline) throw Error("旅行存储尚未初始化");
        enterOnline(trip);
      }
    } catch (e) {
      if (e.code === "AUTH") clearSessionToken();
      else
        connection.error = "恢复会话失败，请检查网络后重试。";
    } finally {
      connection.restoring = false;
      recovery = null;
    }
  })();
  return recovery;
}
export async function syncChanges() {
  const id = connection.trip.id;
  const sent = editableTrip(connection.trip);
  const data = await api("saveTrip", {
    tripId: id,
    version: connection.trip.version,
    trip: sent,
    confirmed: true,
  });
  if (connection.trip?.id !== id) return data;
  const unsent = editableTrip(connection.trip);
  installTrip(data);
  // Server has committed `sent`, not changes made while awaiting the response.
  for (const key of fields)
    if (JSON.stringify(unsent[key]) !== JSON.stringify(sent[key]))
      connection.trip[key] = unsent[key];
  if (pendingChanges.value) connection.saveState = "pending";
  return data;
}
export async function refreshOnline() {
  const id = connection.trip.id;
  const before = JSON.stringify(editableTrip(connection.trip));
  const data = await api("getTrip", { tripId: id });
  if (connection.trip?.id !== id || before !== JSON.stringify(editableTrip(connection.trip)))
    throw Error("刷新期间发生了新修改，已保留修改；请先保存后重试。");
  installTrip(data);
  return data;
}
export const fetchLatestTrip = refreshOnline;
let saveTimer;
let saveChain = Promise.resolve();
export function flushPending() {
  clearTimeout(saveTimer);
  const run = saveChain.then(async () => {
    if (!connection.active || !pendingChanges.value) return false;
    connection.saveState = "saving";
    connection.saveError = "";
    try {
      await syncChanges();
      return true;
    } catch (e) {
      connection.saveState = e.code === "CONFLICT" ? "conflict" : "error";
      connection.saveError = e.message;
      throw e;
    }
  });
  saveChain = run.catch(() => {});
  return run;
}
watch(() => connection.trip && JSON.stringify(editableTrip(connection.trip)), () => {
  if (!connection.active || !connection.autosave || !pendingChanges.value) return;
  if (["conflict", "error"].includes(connection.saveState)) return;
  if (connection.saveState !== "saving") connection.saveState = "pending";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flushPending().catch(() => {}), 900);
});
export const ask = (title, content) =>
  new Promise((resolve) =>
    uni.showModal({
      confirmText: "确定",
      cancelText: "取消",
      title,
      content,
      success: (r) => resolve(r.confirm),
      fail: () => resolve(false),
    }),
  );


let checking = false;
export async function checkUpdates() {
  const current = connection.trip;
  const ready = () => current && connection.active && current === connection.trip &&
    !connection.sheets && !connection.busy && !pendingChanges.value && connection.saveState === "saved";
  if (checking || !ready()) return;
  checking = true;
  try {
    const next = await api("getTrip", {tripId: current.id});
    if (!ready()) return;
    connection.refreshError = false;
    if (next.version > current.version) installTrip(next);
  } catch {
    if (ready()) connection.refreshError = true;
  } finally { checking = false; }
}
