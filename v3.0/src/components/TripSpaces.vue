<template>
  <ModalSheet :title="title" @close="$emit('close')">
    <view v-if="mode === 'list'" class="form">
      <view v-if="current" class="current-trip-summary" :class="{ 'sample-trip': beingSample }">
        <view class="section-head">
          <text class="section-title">{{ current.name || current.destination }}</text>
          <text class="muted">{{ tripPhase(current, today) }}</text>
        </view>
        <text class="muted">
          {{ current.name && !current.name.includes(current.destination) ? current.destination + " · " : "" }}{{ current.startDate }} — {{ current.endDate }} ·
          {{ activeCount(current) }} 人 · 预算 ¥ {{ money(current.budget) }}
        </text>
        <view class="member-strip">
          <button
            role="button"
            v-for="m in activeMembersOf(current)"
            :key="m.id"
            class="member-chip"
            @click="$emit('members')"
          >
            <view class="avatar small" :style="{ background: m.color }">{{ m.initial }}</view>
            <text>{{ m.name }}</text>
          </button>
        </view>
        <view class="form-columns">
          <button
            v-if="!isLeftMember && current.status !== 'ended' && !beingSample"
            role="button"
            class="secondary"
            @click="mode = 'edit'"
          >
            编辑旅行信息
          </button>
          <button role="button" class="secondary" @click="$emit('members')">
            管理成员
          </button>
        </view>
        <view v-if="online && !isLeftMember" class="sync-management">
          <text class="muted">{{ syncLabel }}</text>
          <view class="form-columns" :class="{ 'refresh-only': !pendingChanges }">
            <button
              role="button"
              class="secondary"
              v-if="pendingChanges"
              :disabled="busy"
              @click="syncNow"
            >
              立即同步
            </button>
            <button role="button" class="secondary" :disabled="busy" @click="refreshCurrent">
              {{ refreshing ? "刷新中…" : "刷新旅行" }}
            </button>
          </view>
        </view>
        <view
          v-if="online && !isLeftMember && current.status !== 'ended'"
          class="invite-row"
        >
          <text class="field-label">邀请码</text>
          <text class="invite-code" selectable>{{ current.inviteCode }}</text>
          <button role="button" class="secondary" @click="copyInvite">
            复制邀请码
          </button>
        </view>
      </view>

      <template v-if="online">
        <text v-if="otherTrips.length" class="field-label">其他旅行</text>
        <view v-for="t in otherTrips" :key="t.id" class="trip-option-row">
          <button role="button" class="trip-option" @click="openOnline(t)">
            <view>
              <text class="section-title">{{ t.name || t.destination }}</text>
              <text class="muted">{{ t.name && !t.name.includes(t.destination) ? t.destination + " · " : "" }}{{ t.startDate }} — {{ t.endDate }} · {{ activeCount(t) }} 人 · {{ tripPhase(t, today) }}</text>
            </view>
            <text>{{ t.id === connection.trip?.id ? "当前" : "进入" }}</text>
          </button>
        </view>
        <text v-if="!trips.length" class="muted">暂无旅行</text>
        <button role="button" class="primary" @click="mode = 'create'">创建旅行</button>
        <button role="button" class="secondary" @click="mode = 'join'">用邀请码加入</button>
        <button
          v-if="current && current.status !== 'ended' && isCreator"
          role="button"
          class="secondary"
          @click="end"
        >
          结束旅行
        </button>
        <button
          v-if="current && current.status === 'ended' && isCreator"
          role="button"
          class="secondary"
          @click="reopenOnline"
        >
          重新开启旅行
        </button>
        <button v-if="current && !isCreator" role="button" class="danger-btn" @click="leave">
          退出当前旅行
        </button>
        <button v-if="current && isCreator" role="button" class="danger-btn" @click="remove">
          删除当前旅行
        </button>
      </template>
      <template v-else>
        <view v-if="beingSample" class="sample-scope sample-controls">
          <view class="form-columns">
            <button role="button" class="secondary" @click="reset">重置示例</button>
            <button role="button" class="secondary" @click="exit">退出示例</button>
          </view>
        </view>
        <text v-if="otherLocalTrips.length" class="field-label">其他旅行</text>
        <view v-for="t in otherLocalTrips" :key="t.id" class="trip-option-row">
          <button role="button" class="trip-option" @click="enterLocal(t.id)">
            <view>
              <text class="section-title">{{ t.name || t.destination }}</text>
              <text class="muted">{{ t.name && !t.name.includes(t.destination) ? t.destination + " · " : "" }}{{ t.startDate }} — {{ t.endDate }} · {{ activeCount(t) }} 人 · {{ tripPhase(t, today) }}</text>
            </view>
            <text>{{ t.id === workspace.activeTripId && workspace.mode === "trip" ? "当前" : "进入" }}</text>
          </button>
        </view>
        <text v-if="!beingSample && !workspace.trips.length" class="muted">还没有本机旅行。</text>
        <button role="button" class="primary" @click="mode = 'create'">创建旅行</button>
        <view v-if="current && !beingSample" class="form-columns">
          <button
            v-if="current.status !== 'ended' && (isCreator || !online)"
            role="button"
            class="secondary"
            @click="end"
          >
            结束旅行
          </button>
          <button v-else role="button" class="secondary" @click="reopen">重新开启</button>
          <button role="button" class="danger-btn" @click="remove">删除旅行</button>
        </view>
        <button v-if="!beingSample" role="button" class="secondary" @click="startSample">
          载入双人示例
        </button>
        <button
          role="button"
          class="text-btn"
          :disabled="busy"
          @click="enterNetwork"
        >
          进入联网协作
        </button>
      </template>
      <text v-if="error" class="error">{{ error }}</text>
      <text v-if="message" class="notice">{{ message }}</text>
    </view>

    <view v-else-if="mode === 'join'" class="form">
      <label>邀请码<input id="trip-invite-code" v-model="invite" @input="invite = inputValue($event)" @blur="invite = inputValue($event)" maxlength="40" placeholder="粘贴旅伴发来的邀请码" /></label>
      <text v-if="error" class="error">{{ error }}</text>
      <button role="button" class="primary" :disabled="busy" @click="join">加入旅行</button>
      <button role="button" class="text-btn" @click="mode = 'list'">返回</button>
    </view>

    <view v-else class="form">
      <TripEditor
        :trip="mode === 'edit' ? current : null"
        :online="online"
        @close="mode = 'list'"
        @saved="saved"
      />
    </view>
  </ModalSheet>
</template>
<script setup>
import { tripPhase, localTime } from "../utils/calendar.js";
import { today, updateClock } from "../services/tripClock.js";
import { computed, ref, onMounted } from "vue";
import ModalSheet from "./ModalSheet.vue";
import TripEditor from "./TripEditor.vue";
import {
  connection,
  api,
  ask,
  flushPending,
  fetchLatestTrip,
  pendingChanges,
  refreshOnline,
} from "../services/connection.js";
import { money } from "../utils/money.js";
import {
  workspace,
  currentTrip,
  switchTrip,
  deleteLocalTrip,
  endLocalTrip,
  reopenLocalTrip,
  loadSample as loadSampleTrip,
  resetSample as resetSampleTrip,
  exitSample as exitSampleTrip,
  enterOnline,
  isLeftMember,
  leaveOnline,
} from "../services/storage.js";
const emit = defineEmits(["close", "members", "login"]);
const mode = ref("list"),
  trips = ref([]),
  invite = ref(""),
  error = ref(""),
  message = ref(""),
  busy = ref(false), refreshing = ref(false);
const online = computed(() => connection.active || !!connection.user);
const current = computed(() => (online.value ? connection.trip : currentTrip.value));
const beingSample = computed(() => !online.value && workspace.mode === "sample");
const isCreator = computed(
  () => current.value && connection.user && current.value.creatorId === connection.user.id,
);
const title = computed(() =>
  mode.value === "list"
    ? beingSample.value
      ? "本机示例"
      : "旅行管理"
    : mode.value === "join"
      ? "加入旅行"
      : mode.value === "create"
        ? "创建旅行"
        : "编辑旅行",
);
const activeCount = (t) => (t.members || []).filter((m) => !m.leftAt).length;
const activeMembersOf = (t) => (t.members || []).filter((m) => !m.leftAt);
const otherTrips = computed(() =>
  trips.value.filter((t) => t.id !== current.value?.id),
);
const otherLocalTrips = computed(() =>
  workspace.trips.filter((t) => t.id !== workspace.activeTripId),
);
const syncLabel = computed(() => {
  if (connection.saveState === "saving") return "同步中";
  if (connection.saveState === "conflict") return "需刷新";
  if (connection.saveState === "error") return "同步失败";
  if (pendingChanges.value || connection.saveState === "pending") return "待同步";
  if (connection.refreshError) return "刷新失败";
  return connection.lastSyncedAt ? "已同步 · " + localTime(new Date(connection.lastSyncedAt)) : "已同步";
});
async function reload() {
  try {
    trips.value = await api("listTrips");
  } catch (e) {
    error.value = e.message;
  }
}
onMounted(() => {
  if (online.value) reload();
});
function enterLocal(id) {
  switchTrip(id);
  emit("close");
}
async function openOnline(t) {
  try {
    if (connection.active && connection.trip?.id !== t.id) {
      if (!(await ask("切换旅行？", "未保存的修改会先自动保存。"))) return;
      await flushPending();
    }
    enterOnline(await api("getTrip", { tripId: t.id }));
    emit("close");
  } catch (e) {
    error.value = e.message;
  }
}
function saved() {
  message.value = online.value ? "已同步" : "已保存到本机";
  if (online.value) reload();
}
function copyInvite() {
  if (!current.value?.inviteCode) return;
  uni.setClipboardData({ data: current.value.inviteCode });
  message.value = "邀请码已复制";
}
async function syncNow() {
  try {
    await flushPending();
    message.value = "已同步";
  } catch (e) {
    error.value = e.message;
  }
}
async function refreshCurrent() {
  if (busy.value) return;
  if (
    pendingChanges.value &&
    !(await ask("刷新旅行？", "未同步的修改会丢失。"))
  )
    return;
  busy.value = refreshing.value = true;
  error.value = message.value = "";
  const version = connection.trip?.version;
  try {
    const latest = await refreshOnline();
    updateClock();
    uni.showToast({ title: latest.version === version ? "已是最新版本" : "旅行已更新", icon: "none" });
  } catch (e) {
    error.value = e.message;
    uni.showToast({ title: "刷新失败，请重试", icon: "none" });
  } finally {
    busy.value = refreshing.value = false;
  }
}
function enterNetwork() { emit("login"); }
const inputValue = (event) => event.detail?.value ?? event.target?.value ?? "";
function latestInvite() {
  // #ifdef H5
  if (typeof document !== "undefined") {
    const element = document.getElementById("trip-invite-code");
    const input = element?.querySelector("input") || element;
    if (typeof input?.value === "string") invite.value = input.value;
  }
  // #endif
  const code = invite.value.trim().toUpperCase();
  if (!/^(?:[A-F0-9]{12}|[A-F0-9]{36})$/.test(code)) throw Error("请输入完整的 12 位或旧版 36 位邀请码");
  return code;
}
async function join() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const code = latestInvite();
    if (connection.active) await flushPending();
    enterOnline(await api("joinTrip", { code }));
    emit("close");
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
function remove() {
  uni.showModal({
    title: "删除旅行",
    content: "旅行及其中的收藏、行程、账单和任务将删除，无法恢复。",
    success: async (r) => {
      if (!r.confirm) return;
      try {
        if (online.value) {
          if (!current.value) return;
          await flushPending();
          const latest = await fetchLatestTrip();
          await api("deleteTrip", {
            tripId: latest.id,
            version: latest.version,
            confirmed: true,
          });
          leaveOnline();
          await reload();
          message.value = "旅行已删除";
          emit("close");
        } else {
          deleteLocalTrip(current.value.id);
          emit("close");
        }
      } catch (e) {
        error.value = e.message;
      }
    },
  });
}
function leave() {
  uni.showModal({
    title: "退出旅行",
    content: "退出后仍保留你的历史账单记录，但不能再编辑这趟旅行。",
    success: async (r) => {
      if (!r.confirm) return;
      try {
        await flushPending();
        await api("leaveTrip", {
          tripId: current.value.id,
          confirmed: true,
        });
        leaveOnline();
        await reload();
        message.value = "已退出旅行";
        emit("close");
      } catch (e) {
        error.value = e.message;
      }
    },
  });
}
function end() {
  if (!current.value) return;
  uni.showModal({
    title: "结束旅行",
    content: "结束后仍可查看历史数据，但不能继续修改。",
    success: async (r) => {
      if (!r.confirm) return;
      try {
        if (online.value) {
          await flushPending();
          await fetchLatestTrip();
          enterOnline(
            await api("updateTrip", {
              tripId: connection.trip.id,
              version: connection.trip.version,
              form: { status: "ended" },
              confirmed: true,
            }),
          );
          await reload();
        } else endLocalTrip();
        message.value = "旅行已结束";
      } catch (e) {
        error.value = e.message;
      }
    },
  });
}
function reopen() {
  if (!current.value) return;
  try {
    reopenLocalTrip();
    message.value = "旅行已重新开启";
  } catch (e) {
    error.value = e.message;
  }
}
async function reopenOnline() {
  if (!current.value) return;
  try {
    await flushPending();
    await fetchLatestTrip();
    enterOnline(
      await api("updateTrip", {
        tripId: connection.trip.id,
        version: connection.trip.version,
        form: { status: "active" },
        confirmed: true,
      }),
    );
    await reload();
    message.value = "旅行已重新开启";
  } catch (e) {
    error.value = e.message;
  }
}
function reset() {
  resetSampleTrip();
  message.value = "示例已重置";
  emit("close");
}
function exit() {
  exitSampleTrip();
  emit("close");
}
function startSample() {
  loadSampleTrip();
  emit("close");
}
</script>
