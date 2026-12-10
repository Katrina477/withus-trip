<template>
  <view v-if="showOnboarding" class="app-shell">
    <Onboarding @local="startLocalMode" @sample="startSample" />
  </view>
  <view v-else :class="['app-shell']">
    <view :class="['app-main', 'view-' + tab]">
      <view class="topbar">
        <button
          v-if="tab === 'wallet'"
          role="button"
          class="header-back"
          aria-label="返回旅行"
          @click="tab = 'journey'"
        >
          <UiIcon name="arrow" color="#F8F7F2" />
        </button>
        <text v-if="tab === 'wallet'" class="ledger-title">账本</text>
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
      <view class="space-bar">
        <button role="button" class="network-entry" @click="openSpaces">
          旅游管理
        </button>
      </view>
      <view v-if="sampleMode" class="sample-bar">
        <text>示例旅行 · 仅保存在本机</text>
        <button role="button" class="text-btn" @click="sampleInfo = true">
          说明 / 退出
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
        <Journey
          v-if="tab === 'journey'"
          :key="currentTrip.id"
          @navigate="navigate"
          @spaces="openSpaces"
          @members="openMembers"
        />
        <Itinerary
          v-if="tab === 'itinerary'"
          :key="currentTrip.id"
          :initial-day="selectedDay"
        />
        <Wallet v-if="tab === 'wallet'" :key="currentTrip.id" />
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
          :class="['nav-item', { active: tab === item.id }]"
          @click="tab = item.id"
        >
          <UiIcon :name="item.id" :color="tab === item.id ? '#2e3122' : '#f8f7f1'" />
          <text>{{ item.label }}</text>
        </button>
      </view>
    </view>

    <TripSpaces
      v-if="spacesOpen"
      @close="spacesOpen = false"
      @members="spacesOpen = false; membersOpen = true"
    />
    <ProfileSheet v-if="profileOpen" @close="profileOpen = false" />
    <MemberSheet v-if="membersOpen" @close="membersOpen = false" @profile="openProfile" />
    <TripEditor
      v-if="createOpen"
      :online="!!connection.user"
      @close="createOpen = false"
      @saved="createOpen = false"
    />
    <ModalSheet v-if="sampleInfo" title="示例旅行" @close="sampleInfo = false">
      <view class="form">
        <text>这是一趟双人示例旅行，数据只保存在本机，与你的旅行分开。</text>
        <text class="muted">示例中的成员和账单不是真实账号或真实消费。</text>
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
const tab = ref("journey"),
  selectedDay = ref(0),
  spacesOpen = ref(false),
  profileOpen = ref(false),
  membersOpen = ref(false),
  createOpen = ref(false),
  sampleInfo = ref(false);
const tabs = [
  { id: "journey", label: "旅行" },
  { id: "itinerary", label: "行程" },
  { id: "wallet", label: "账本" },
  { id: "together", label: "我们" },
];
const showOnboarding = computed(
  () =>
    !connection.user &&
    !connection.restoring &&
    !workspace.profile &&
    !workspace.trips.length &&
    workspace.mode !== "sample",
);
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
  return currentMember.value?.name || workspace.profile?.name || "我";
});

watch(tab, async () => {
  await nextTick();
  uni.pageScrollTo({ scrollTop: 0, duration: 0 });
});
function navigate(day) {
  selectedDay.value = Math.min(
    Math.max(0, day),
    Math.max(0, (currentTrip.value?.itinerary?.length || 1) - 1),
  );
  tab.value = "itinerary";
}
function startLocalMode(name, avatar) {
  startLocal(name, avatar);
}
function startSample() {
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
  if (sampleMode.value) sampleInfo.value = true;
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
