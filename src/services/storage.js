import { connection, installTrip } from "./connection.js";
import { reactive, watch, computed } from "vue";
import {
  migrateWorkspace,
  makeXiamen,
  newTrip,
  copy,
} from "../data/trips.js";
const KEY = "withus.workspace.v2";
let loaded;
try {
  loaded = migrateWorkspace(
    uni.getStorageSync(KEY),
    uni.getStorageSync("withus.demo.v1"),
  );
} catch {
  loaded = migrateWorkspace();
}
export const workspace = reactive(loaded);
// Preserve existing state.field consumers, selecting one isolated trip.
export const state = new Proxy(
  {},
  {
    get: (_, key) =>
      (connection.active
        ? connection.trip
        : workspace.trips.find((t) => t.id === workspace.activeTripId))[key],
    set: (_, key, value) => {
      (connection.active
        ? connection.trip
        : workspace.trips.find((t) => t.id === workspace.activeTripId))[key] =
        value;
      return true;
    },
  },
);
export const currentMember = computed(
  () =>
    state.members.find((m) => m.id === workspace.memberId) || state.members[0],
);
export const storageStatus = reactive({ error: "" });
watch(
  workspace,
  () => {
    if (connection.active) return;
    try {
      uni.setStorageSync(KEY, copy(workspace));
      storageStatus.error = "";
    } catch {
      storageStatus.error = "本地保存失败，请检查存储空间。";
    }
  },
  { deep: true, flush: "sync" },
);
export const clone = copy;
export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export function switchTrip(id) {
  if (connection.active) throw Error("请先从联网协作面板返回演示模式");
  if (!workspace.trips.some((t) => t.id === id)) throw Error("旅行不存在");
  workspace.activeTripId = id;
  if (!state.members.some((m) => m.id === workspace.memberId))
    workspace.memberId = state.members[0].id;
}
export function addTrip(form) {
  const t = newTrip(form, uid());
  workspace.trips.push(t);
  switchTrip(t.id);
}
export function resetDemo() {
  const q = makeXiamen();
  const i = workspace.trips.findIndex((t) => t.id === q.id);
  if (i < 0) workspace.trips.push(q);
  else workspace.trips.splice(i, 1, q);
  workspace.activeTripId = q.id;
  workspace.memberId = "a";
}

export function enterOnline(trip) {
  if (!connection.active) connection.demoMember = workspace.memberId;
  installTrip(trip);
  workspace.memberId = connection.user.id;
}
export function leaveOnline() {
  workspace.memberId = connection.demoMember || "a";
  connection.active = false;
  connection.trip = null;
  connection.baseline = "";
}
