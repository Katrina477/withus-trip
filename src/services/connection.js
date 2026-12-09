import { reactive, computed } from "vue";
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
});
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
      throw Error("网络不可用，修改仍保留在当前页面；可重试或返回本地演示。");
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
  connection.lastSyncedAt = Date.now();
}
let recovery;
export function restoreSession() {
  if (recovery) return recovery;
  if (connection.endpoint !== "/api") return Promise.resolve();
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
      if (e.code !== "AUTH")
        connection.error = "恢复会话失败，请检查网络后重试。";
    } finally {
      connection.restoring = false;
      recovery = null;
    }
  })();
  return recovery;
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
export const ask = (title, content) =>
  new Promise((resolve) =>
    uni.showModal({
      title,
      content,
      success: (r) => resolve(r.confirm),
      fail: () => resolve(false),
    }),
  );
