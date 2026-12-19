<template>
  <view v-if="showOnboarding" class="app-shell">
    <Onboarding :can-close="authOpen" @close="authOpen = false" @authenticated="authOpen = false; spacesOpen = true" @local="startLocalMode" @sample="startSample" />
  </view>
  <view v-else :class="['app-shell']">
    <view :class="['app-main', 'view-' + tab]">
      <view class="topbar" :style="tab === 'wallet' ? {} : headerStyle">
        <button
          v-if="tab === 'wallet'"
          role="button"
          class="header-back"
          aria-label="返回旅行"
          @click="tab = 'journey'"
        >
          <UiIcon name="arrow" color="#F8F7F2" />
        </button>
        <button v-if="tab === 'wallet'" role="button" aria-label="旅行管理" class="ledger-title network-entry" @click="openSpaces">Expenses Ledger</button>
        <view v-else class="brand" aria-label="WithUs">
          <text>With</text><text class="brand-us">Us</text>
        </view>
        <button
          v-if="tab !== 'wallet'"
          role="button"
          class="identity-button"
          @click="openAccount"
        >
          {{ accountLabel }}
        </button>
      </view>
      <view v-if="tab !== 'wallet'" class="space-bar" :style="barStyle"><button v-if="sampleMode" class="sample-link" @click="sampleInfo = true">本机示例</button><text v-if="connection.active && (pendingChanges || connection.refreshError)" class="sync-caption">{{pendingChanges ? "待同步" : connection.refreshError ? "刷新失败" : "已同步"}}</text>
        <button role="button" class="network-entry" @click="openSpaces">
          旅行管理
        </button>
      </view>

      <view v-if="leftSelf" class="sync-bar">
        <text>你已退出这趟旅行，只能查看历史数据。</text>
        <button role="button" class="text-btn" @click="openSpaces">我的旅行</button>
      </view>
      <view v-if="syncConflict" class="sync-bar">
        <text>其他成员更新了旅行，当前修改尚未保存。</text>
        <button role="button" class="text-btn" @click="openSpaces">
          处理
        </button>
      </view>
      <view v-if="syncError" class="sync-bar">
        <text>{{ connection.saveError || "保存失败，请检查网络。" }}</text>
        <button role="button" class="text-btn" @click="retrySave">重试</button>
      </view>
      <view v-if="storageStatus.error" class="notice">{{ storageStatus.error }}</view>

      <template v-if="currentTrip">
        <Journey @bill="openBill"
          v-if="tab === 'journey'"
          :key="currentTrip.id"
          @navigate="navigate"
          @spaces="openSpaces"
          @members="openMembers"
        />
        <Itinerary @bill="openBill"
          v-if="tab === 'itinerary'"
          :key="currentTrip.id"
          :initial-day="selectedDay"
        />
        <Wallet :draft="billDraft" @consumed="billDraft = null" v-if="tab === 'wallet'" :key="currentTrip.id" />
        <Together
          v-if="tab === 'together'"
          :key="currentTrip.id"
          @navigate="navigate"
          @spaces="openSpaces"
        />
      </template>
      <EmptyTrip
        v-else
        @create="openCreate"
        @spaces="openSpaces"
        @sample="startSample"
      />

      <view class="bottom-nav">
        <button
          role="button"
          v-for="item in tabs"
          :key="item.id"
          :aria-label="item.label" :class="['nav-item', { active: tab === item.id }]"
          @click="switchTab(item.id)"
        >
          <UiIcon :name="item.id" :size="19" :color="tab === item.id ? '#f2d390' : '#d7ded4'" />
          <text>{{ item.label }}</text>
        </button>
      </view>
    </view>

    <TripSpaces
      v-if="spacesOpen"
      @close="spacesOpen = false"
      @members="spacesOpen = false; membersOpen = true"
      @login="spacesOpen = false; authOpen = true"
    />
    <ProfileSheet v-if="profileOpen" @close="profileOpen = false" />
    <MemberSheet v-if="membersOpen" @close="membersOpen = false" @profile="openProfile" />
    <TripEditor
      v-if="createOpen"
      :online="!!connection.user"
      @close="createOpen = false"
      @saved="createOpen = false"
    />
    <ModalSheet v-if="sampleInfo" title="本机示例" @close="sampleInfo = false">
      <view class="form">
                <button role="button" class="secondary" @click="resetTheSample">
          重置示例
        </button>
        <button role="button" class="secondary" @click="exitTheSample">
          退出示例
        </button>
      </view>
    </ModalSheet>
  </view>
</template>
<script setup>
import { onShow, onHide, onUnload } from "@dcloudio/uni-app";
import { checkUpdates } from "../../services/connection.js";
import { updateClock } from "../../services/tripClock.js";
import { firstDayToShow } from "../../utils/calendar.js";
let timer;
function stopSync(){ clearInterval(timer); }
function tick() {
  updateClock();
  checkUpdates();
}
onShow(() => { stopSync(); tick(); timer = setInterval(tick, 12000); });
onHide(stopSync);
onUnload(stopSync);
import { computed, ref, watch, nextTick } from "vue";
import Onboarding from "../../components/Onboarding.vue";
import EmptyTrip from "../../components/EmptyTrip.vue";
import TripEditor from "../../components/TripEditor.vue";
import ProfileSheet from "../../components/ProfileSheet.vue";
import MemberSheet from "../../components/MemberSheet.vue";
import TripSpaces from "../../components/TripSpaces.vue";
import ModalSheet from "../../components/ModalSheet.vue";
import {
  connection,
  pendingChanges,
  flushPending,
} from "../../services/connection.js";
import {
  workspace,
  currentTrip,
  currentMember,
  isSample,
  storageStatus,
  startLocal,
  loadSample,
  resetSample,
  exitSample,
  isLeftMember,
} from "../../services/storage.js";
import Journey from "../../views/Journey.vue";
import Itinerary from "../../views/Itinerary.vue";
import Wallet from "../../views/Wallet.vue";
import Together from "../../views/Together.vue";
import UiIcon from "../../components/UiIcon.vue";
const authOpen = ref(false);
const billDraft = ref(null);
function openBill(draft) {
  billDraft.value = draft;
  tab.value = "wallet";
}
const tab = ref("journey"),
  selectedDay = ref(0),
  spacesOpen = ref(false),
  profileOpen = ref(false),
  membersOpen = ref(false),
  createOpen = ref(false),
  sampleInfo = ref(false);
const tabs = [
  { id: "journey", label: "旅行", caption:"HOME" },
  { id: "itinerary", label: "行程", caption:"PLAN" },
  { id: "wallet", label: "账本", caption:"BUDGET" },
  { id: "together", label: "我们", caption:"ME" },
];
const showOnboarding = computed(
  () =>
    authOpen.value || (!connection.user &&
    !connection.restoring &&
    !workspace.profile &&
    !workspace.trips.length &&
    workspace.mode !== "sample"),
);
const headerStyle = {}, barStyle = {};
// #ifdef MP-WEIXIN
const capsule = uni.getMenuButtonBoundingClientRect();
if (capsule?.bottom > 0) {
  const rowTop = Math.max(80, capsule.bottom + 4);
  headerStyle.height = (rowTop + 36) + "px";
  headerStyle.paddingTop = Math.max(32, capsule.top - 5) + "px";
  barStyle.top = rowTop + "px";
}
// #endif
const sampleMode = computed(() => isSample.value);
const leftSelf = computed(() => isLeftMember.value);
const syncConflict = computed(
  () => connection.active && connection.saveState === "conflict",
);
const syncError = computed(
  () => connection.active && connection.saveState === "error",
);
const accountLabel = computed(() => {
  if (sampleMode.value) return currentMember.value?.name || "示例成员";
  if (connection.user) return connection.user.name;
  return "登录 / 注册";
});

watch(tab, async () => {
  await nextTick();
  uni.pageScrollTo({ scrollTop: 0, duration: 0 });
});
function switchTab(id) {
  if (id === tab.value) return;
  if (id === "itinerary") return navigate(firstDayToShow(currentTrip.value));
  tab.value = id;
}
function navigate(day) {
  selectedDay.value = Math.min(
    Math.max(0, day),
    Math.max(0, (currentTrip.value?.itinerary?.length || 1) - 1),
  );
  tab.value = "itinerary";
}
function startLocalMode(name, avatar) {
  authOpen.value = false;
  startLocal(name, avatar);
}
function startSample() {
  authOpen.value = false;
  loadSample();
}
function openCreate() {
  createOpen.value = true;
}
function openSpaces() {
  spacesOpen.value = true;
}
function openProfile() {
  profileOpen.value = true;
}
function openMembers() {
  membersOpen.value = true;
}
function openAccount() {
  if (!connection.user) authOpen.value = true;
  else if (sampleMode.value) sampleInfo.value = true;
  else profileOpen.value = true;
}
async function retrySave() {
  try {
    await flushPending();
  } catch {}
}
function resetTheSample() {
  resetSample();
  sampleInfo.value = false;
}
function exitTheSample() {
  exitSample();
  sampleInfo.value = false;
}
</script>
