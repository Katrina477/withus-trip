<template>
  <view class="app-shell"
    ><view :class="['app-main', 'view-' + tab]"
      ><view class="topbar"
        ><button
          v-if="tab === 'wallet'"
          role="button"
          class="header-back"
          aria-label="返回旅行"
          @click="tab = 'journey'"
        >
          <UiIcon name="arrow" color="#F8F7F2" /></button
        ><text v-if="tab === 'wallet'" class="ledger-title"
          >Expenses Ledger</text
        ><view v-else class="brand" aria-label="WithUs"
          ><text>With</text><text class="brand-us">Us</text></view
        ><button
          role="button"
          v-if="tab !== 'wallet'"
          class="identity-button"
          @click="
            connection.active
              ? (connection.opened = true)
              : (identityOpen = true)
          "
        >
          {{ currentMember.name }} ·
          {{ connection.active ? "已登录" : "模拟身份" }}
        </button></view
      ><view class="space-bar"
        ><button
          role="button"
          class="network-entry"
          @click="connection.opened = true"
        >
          {{
            connection.active
              ? "联网 · " + (pendingChanges ? "未提交" : "已同步")
              : "联网协作"
          }}
        </button></view
      ><view v-if="storageStatus.error" class="notice">{{
        storageStatus.error
      }}</view
      ><Journey
        v-if="tab === 'journey'"
        :key="state.id"
        @navigate="navigate"
        @spaces="
          connection.active ? (connection.opened = true) : (spacesOpen = true)
        "
      /><Itinerary
        v-if="tab === 'itinerary'"
        :key="state.id"
        :initial-day="selectedDay"
      /><Wallet v-if="tab === 'wallet'" :key="state.id" /><Together
        v-if="tab === 'together'"
        @navigate="navigate"
        :key="state.id"
      /><view class="bottom-nav"
        ><button
          role="button"
          v-for="item in tabs"
          :key="item.id"
          :class="['nav-item', { active: tab === item.id }]"
          @click="tab = item.id"
        >
          <UiIcon
            :name="item.id"
            :color="tab === item.id ? '#2e3122' : '#f8f7f1'"
          /><text>{{ item.label }}</text>
        </button></view
      ></view
    ><CloudPanel
      v-if="connection.opened"
      @close="connection.opened = false"
    /><TripSpaces v-if="spacesOpen" @close="spacesOpen = false" /><ModalSheet
      v-if="identityOpen"
      title="切换模拟成员"
      @close="identityOpen = false"
      ><view class="form"
        ><MemberPicker /><button
          role="button"
          class="secondary"
          @click="
            identityOpen = false;
            connection.opened = true;
          "
        >
          登录真实协作账号</button
        ><text class="notice"
          >同一设备模拟四位成员操作，不是真实登录或跨设备同步。</text
        ><button role="button" class="primary" @click="identityOpen = false">
          完成切换
        </button></view
      ></ModalSheet
    ></view
  >
</template>
<script setup>
import { ref, watch, nextTick } from "vue";
import CloudPanel from "../../components/CloudPanel.vue";
import { connection, pendingChanges } from "../../services/connection.js";
import Journey from "../../views/Journey.vue";
import Itinerary from "../../views/Itinerary.vue";
import Wallet from "../../views/Wallet.vue";
import Together from "../../views/Together.vue";
import UiIcon from "../../components/UiIcon.vue";
import { state, currentMember, storageStatus } from "../../services/storage.js";
import TripSpaces from "../../components/TripSpaces.vue";
import MemberPicker from "../../components/MemberPicker.vue";
import ModalSheet from "../../components/ModalSheet.vue";
const spacesOpen = ref(false),
  identityOpen = ref(false);
const tab = ref("journey"),
  selectedDay = ref(1);
watch(tab, async () => {
  await nextTick();
  uni.pageScrollTo({ scrollTop: 0, duration: 0 });
});
const tabs = [
  { id: "journey", label: "旅行", en: "Journey" },
  { id: "itinerary", label: "行程", en: "Itinerary" },
  { id: "wallet", label: "账本", en: "Wallet" },
  { id: "together", label: "我们", en: "Together" },
];
function navigate(day) {
  selectedDay.value = Math.min(day, state.itinerary.length - 1);
  tab.value = "itinerary";
}
</script>
