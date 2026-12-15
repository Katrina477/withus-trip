<template>
  <ModalSheet :title="online ? '个人资料' : '本机资料'" @close="$emit('close')">
    <view class="form">
      <view class="profile-edit-head">
        <view class="avatar large" :style="{ background: color }">{{ initial }}</view>
        <view>
          <text class="section-title">{{ online ? connection.user?.name : workspace.profile?.name }}</text>
          <text v-if="online && connection.user?.email" class="muted">{{ connection.user.email }}</text>
        </view>
      </view>
      <label>昵称<input v-model="name" maxlength="20" placeholder="你的昵称" /></label>
      <text class="field-label">头像</text>
      <view class="avatar-choices">
        <button
          role="button"
          v-for="a in avatars"
          :key="a.id"
          :class="['avatar-choice', { chosen: avatar === a.id }]"
          :style="{ background: a.color }"
          :aria-label="a.label"
          @click="avatar = a.id"
        />
      </view>
      <text v-if="error" class="error">{{ error }}</text>
      <text v-if="message" class="notice">{{ message }}</text>
      <button role="button" class="primary" :disabled="busy" @click="save">
        {{ busy ? "保存中…" : "保存资料" }}
      </button>
      <button v-if="online" role="button" class="secondary" @click="logout">
        退出当前身份
      </button>
    </view>
  </ModalSheet>
</template>
<script setup>
import { computed, ref } from "vue";
import ModalSheet from "./ModalSheet.vue";
import { connection, api, changeSession, refreshOnline, flushPending, clearSessionToken } from "../services/connection.js";
import { workspace, updateLocalProfile, leaveOnline } from "../services/storage.js";
import { AVATARS, avatarColor } from "../data/trips.js";
const emit = defineEmits(["close", "logout"]);
const online = computed(() => !!connection.user);
const avatars = AVATARS;
const name = ref(online.value ? connection.user?.name : workspace.profile?.name || "");
const avatar = ref(
  (online.value ? connection.user?.avatar : workspace.profile?.avatar) || "sage",
);
const color = computed(() => avatarColor(avatar.value));
const initial = computed(() => name.value.trim().slice(0, 1) || "我");
const busy = ref(false),
  error = ref(""),
  message = ref("");
async function save() {
  if (busy.value) return;
  error.value = "";
  message.value = "";
  if (!name.value.trim()) {
    error.value = "请填写昵称";
    return;
  }
  busy.value = true;
  try {
    if (online.value) {
      if (connection.active) await flushPending();
      const data = await api("updateProfile", {
        name: name.value.trim(),
        avatar: avatar.value,
      });
      connection.user = data.user;
      if (connection.active) await refreshOnline();
    } else {
      updateLocalProfile(name.value.trim(), avatar.value);
    }
    message.value = "资料已更新";
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function logout() {
  if (!(await new Promise((resolve) => uni.showModal({
    title: "退出当前身份",
    content:
      "退出后可使用同一账号和密码登录，恢复原有身份与旅行。",
    success: (r) => resolve(r.confirm),
    fail: () => resolve(false),
  })))) return;
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    if (connection.active) await flushPending();
    await api("logout");
    changeSession();
    clearSessionToken();
    connection.user = null;
    leaveOnline();
    emit("logout");
    emit("close");
  } catch (e) {
    error.value = e.message || "退出失败，请重试";
  } finally {
    busy.value = false;
  }
}
</script>

