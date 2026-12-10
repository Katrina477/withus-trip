<template>
  <view class="onboarding">
    <view class="onboarding-head">
      <text class="onboarding-brand">With<text class="brand-us">Us</text></text>
      <text class="onboarding-lead">输入目的地，或加入旅伴的旅行。</text>
    </view>

    <view class="onboarding-card">
      <label>你的昵称<input v-model="name" maxlength="20" placeholder="例如：小夏" /></label>
      <label>目的地<input v-model="destination" maxlength="30" placeholder="例如：苏州" /></label>
      <button role="button" class="primary" :disabled="busy" @click="createTrip">
        {{ busy && action === "create" ? "创建中…" : "创建旅行" }}
      </button>
      <text class="muted">只需要目的地；日期和预算可在旅行中修改。</text>
    </view>

    <view class="onboarding-card">
      <label>邀请码<input v-model="inviteCode" maxlength="40" placeholder="粘贴旅伴发来的邀请码" /></label>
      <button role="button" class="secondary" :disabled="busy" @click="joinTrip">
        {{ busy && action === "join" ? "加入中…" : "加入旅行" }}
      </button>
    </view>

    <text v-if="error" class="error">{{ error }}</text>
    <view class="onboarding-links">
      <button role="button" class="text-btn" @click="local">仅在本机使用</button>
      <button role="button" class="text-btn" @click="$emit('sample')">
        先看看双人示例旅行
      </button>
    </view>
  </view>
</template>
<script setup>
import { ref } from "vue";
import { api, ensureGuest, adoptGuest } from "../services/connection.js";
import { enterOnline } from "../services/storage.js";
const name = ref(""),
  destination = ref(""),
  inviteCode = ref(""),
  error = ref(""),
  busy = ref(false),
  action = ref("");
const emit = defineEmits(["local", "sample"]);
function nickname() {
  const value = name.value.trim();
  if (!value) {
    error.value = "请先填写昵称";
    return "";
  }
  return value;
}
async function createTrip() {
  if (busy.value) return;
  const who = nickname();
  if (!who) return;
  const where = destination.value.trim();
  if (!where) {
    error.value = "请填写目的地";
    return;
  }
  busy.value = true;
  action.value = "create";
  error.value = "";
  try {
    const user = await ensureGuest(who, "sage", { adopt: false });
    const trip = await api("createTrip", { form: { destination: where } });
    adoptGuest(user);
    enterOnline(trip);
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
    action.value = "";
  }
}
async function joinTrip() {
  if (busy.value) return;
  const who = nickname();
  if (!who) return;
  const code = inviteCode.value.trim().toUpperCase();
  if (!code) {
    error.value = "请填写邀请码";
    return;
  }
  busy.value = true;
  action.value = "join";
  error.value = "";
  try {
    const user = await ensureGuest(who, "sage", { adopt: false });
    const trip = await api("joinTrip", { code });
    adoptGuest(user);
    enterOnline(trip);
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
    action.value = "";
  }
}
function local() {
  const who = nickname();
  if (!who) return;
  emit("local", who, "sage");
}
</script>
