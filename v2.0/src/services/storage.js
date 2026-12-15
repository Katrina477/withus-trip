import { connection, installTrip, registerOnlineInstaller } from "./connection.js";
import { reactive, watch, computed } from "vue";
import {
  migrateWorkspace,
  makeSample,
  newTrip,
  resizeItinerary,
  copy,
  avatarColor,
  AVATARS,
  localMember,
} from "../data/trips.js";
const KEY = "withus.workspace.v3";
let loaded;
try {
  loaded = migrateWorkspace(
    uni.getStorageSync(KEY),
    uni.getStorageSync("withus.workspace.v2") ||
      uni.getStorageSync("withus.demo.v1"),
  );
} catch {
  loaded = migrateWorkspace();
}
export const workspace = reactive(loaded);

export const currentTrip = computed(() => {
  if (connection.active) return connection.trip;
  if (workspace.mode === "sample") return workspace.sample;
  return workspace.trips.find((t) => t.id === workspace.activeTripId) || null;
});

// Preserve existing state.field consumers, selecting one isolated trip.
export const state = new Proxy(
  {},
  {
    get: (_, key) => currentTrip.value?.[key],
    set: (_, key, value) => {
      const trip = currentTrip.value;
      if (!trip) return false;
      trip[key] = value;
      return true;
    },
  },
);
export const currentMember = computed(() => {
  const trip = currentTrip.value;
  if (!trip?.members?.length) return null;
  return (
    trip.members.find((m) => m.id === workspace.memberId) ||
    trip.members.find((m) => !m.leftAt) ||
    trip.members[0]
  );
});
export const currentMembership = computed(() =>
  currentTrip.value?.members?.find((m) => m.id === workspace.memberId),
);
export const isLeftMember = computed(() => !!currentMembership.value?.leftAt);
export const activeMemberList = computed(() =>
  (currentTrip.value?.members || []).filter((m) => !m.leftAt),
);
export const leftMemberList = computed(() =>
  (currentTrip.value?.members || []).filter((m) => m.leftAt),
);
export const isSample = computed(
  () => !connection.active && workspace.mode === "sample",
);
export const isOnline = computed(() => connection.active);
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

export function saveProfile(name, avatar = "sage") {
  const trimmed = String(name || "").trim();
  if (!trimmed) throw Error("请填写昵称");
  if (trimmed.length > 20) throw Error("昵称最多 20 个字");
  if (!AVATARS.some((a) => a.id === avatar)) throw Error("头像无效");
  if (!workspace.profile) {
    workspace.profile = { id: "local-" + uid(), name: trimmed, avatar };
    workspace.memberId = workspace.profile.id;
  } else {
    workspace.profile.name = trimmed;
    workspace.profile.avatar = avatar;
  }
  for (const trip of workspace.trips) {
    const m = trip.members?.find((x) => x.id === workspace.profile.id);
    if (m) {
      m.name = trimmed;
      m.initial = trimmed.slice(0, 1);
      m.avatar = avatar;
      m.color = avatarColor(avatar);
    }
  }
  return workspace.profile;
}
export function updateLocalProfile(name, avatar) {
  return saveProfile(name, avatar);
}
export function switchTrip(id) {
  if (connection.active) throw Error("请先退出联网模式");
  if (!workspace.trips.some((t) => t.id === id)) throw Error("旅行不存在");
  workspace.mode = "trip";
  workspace.activeTripId = id;
  const t = workspace.trips.find((x) => x.id === id);
  if (!t.members.some((m) => m.id === workspace.memberId && !m.leftAt))
    workspace.memberId =
      t.members.find((m) => !m.leftAt)?.id || t.members[0]?.id;
}
export function addTrip(form) {
  if (!workspace.profile) throw Error("请先设置昵称");
  const t = newTrip({ ...form }, uid(), workspace.profile);
  workspace.trips.push(t);
  switchTrip(t.id);
  return t;
}
export function updateLocalTrip(form) {
  const t = currentTrip.value;
  if (!t || isSample.value || connection.active)
    throw Error("当前旅行不能修改");
  if (t.status === "ended") throw Error("旅行已结束，请先重新开启再修改");
  if (!form.name?.trim() || !form.destination?.trim())
    throw Error("请填写旅行名称和目的地");
  if (!Number.isSafeInteger(form.budget) || form.budget <= 0)
    throw Error("预算需为有效的正整数金额");
  t.itinerary = resizeItinerary(t, form.startDate, form.endDate);
  t.name = form.name.trim();
  t.destination = form.destination.trim();
  t.startDate = form.startDate;
  t.endDate = form.endDate;
  t.budget = form.budget;
  if (form.cover) t.cover = form.cover;
  t.revision = (t.revision || 0) + 1;
  t.undo = null;
  return t;
}
export function endLocalTrip() {
  const t = currentTrip.value;
  if (!t || isSample.value || connection.active) throw Error("不能结束此旅行");
  t.status = "ended";
  t.endedAt = Date.now();
  t.revision = (t.revision || 0) + 1;
}
export function reopenLocalTrip() {
  const t = currentTrip.value;
  if (!t || isSample.value || connection.active) throw Error("不能修改此旅行");
  t.status = "active";
  delete t.endedAt;
}
export function deleteLocalTrip(id) {
  if (connection.active) throw Error("请使用联网协作面板删除");
  const index = workspace.trips.findIndex((t) => t.id === id);
  if (index < 0) throw Error("旅行不存在");
  workspace.trips.splice(index, 1);
  if (workspace.activeTripId === id) {
    workspace.activeTripId = workspace.trips[0]?.id || null;
    workspace.mode = workspace.trips.length ? "trip" : "none";
  }
}
export function addCompanion(name, avatar = "sage") {
  const t = currentTrip.value;
  if (!t || isSample.value || connection.active)
    throw Error("只能在当前本机旅行中添加旅伴");
  if (t.status === "ended") throw Error("旅行已结束，成员记录仅可查看");
  const trimmed = String(name || "").trim();
  if (!trimmed) throw Error("请填写旅伴昵称");
  if (t.members.filter((m) => !m.leftAt).length >= 20)
    throw Error("成员已达上限");
  const id = "local-" + uid();
  t.members.push({
    id,
    name: trimmed.slice(0, 20),
    initial: trimmed.slice(0, 1),
    color: avatarColor(avatar),
    avatar,
    role: "本机成员",
  });
  return id;
}
export function updateCompanion(id, name, avatar) {
  const t = currentTrip.value;
  if (!t || isSample.value || connection.active) throw Error("不能修改成员");
  if (t.status === "ended") throw Error("旅行已结束，成员记录仅可查看");
  const m = t.members.find((x) => x.id === id);
  if (!m || m.id === workspace.profile?.id) throw Error("成员不存在");
  if (m.leftAt) throw Error("该成员已退出");
  const trimmed = String(name || "").trim();
  if (!trimmed) throw Error("请填写昵称");
  m.name = trimmed.slice(0, 20);
  m.initial = m.name.slice(0, 1);
  if (avatar) {
    m.avatar = avatar;
    m.color = avatarColor(avatar);
  }
}
export function removeCompanion(id) {
  const t = currentTrip.value;
  if (!t || isSample.value || connection.active) throw Error("不能移除成员");
  if (t.status === "ended") throw Error("旅行已结束，成员记录仅可查看");
  const m = t.members.find((x) => x.id === id);
  if (!m || m.id === workspace.profile?.id) throw Error("成员不存在");
  if (m.leftAt) throw Error("该成员已退出");
  m.leftAt = Date.now();
  m.role = "已移除";
  for (const task of t.tasks || [])
    if (task.owner === m.id) task.owner = "";
}
export function loadSample() {
  if (connection.active) throw Error("请先退出联网模式");
  workspace.sample = makeSample();
  workspace.mode = "sample";
  workspace.memberId = "a";
}
export function resetSample() {
  if (connection.active) throw Error("请先退出联网模式");
  workspace.sample = makeSample();
  workspace.mode = "sample";
  workspace.memberId = "a";
}
export function exitSample() {
  workspace.mode = workspace.trips.length ? "trip" : "none";
  workspace.activeTripId = workspace.trips[0]?.id || null;
  workspace.memberId =
    workspace.profile?.id ||
    workspace.trips[0]?.members?.find((m) => !m.leftAt)?.id ||
    null;
}
export function startLocal(name, avatar) {
  saveProfile(name, avatar);
  workspace.mode = workspace.trips.length ? "trip" : "none";
  if (workspace.trips.length && !workspace.activeTripId)
    workspace.activeTripId = workspace.trips[0].id;
  const t = workspace.trips.find((x) => x.id === workspace.activeTripId);
  if (t) workspace.memberId = t.members[0]?.id || workspace.profile.id;
}
export function enterOnline(trip) {
  installTrip(trip);
  workspace.memberId = connection.user.id;
}
registerOnlineInstaller(enterOnline);
export function leaveOnline() {
  connection.active = false;
  connection.trip = null;
  connection.baseline = "";
  if (workspace.mode === "sample" && workspace.sample) {
    workspace.memberId = "a";
    return;
  }
  if (!workspace.activeTripId && workspace.trips.length)
    workspace.activeTripId = workspace.trips[0].id;
  workspace.mode = workspace.trips.length ? "trip" : "none";
  workspace.memberId =
    workspace.profile?.id ||
    workspace.trips
      .find((t) => t.id === workspace.activeTripId)
      ?.members.find((m) => !m.leftAt)?.id ||
    null;
}
export { localMember };
