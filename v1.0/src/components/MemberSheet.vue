<template>
  <ModalSheet title="旅行成员" @close="$emit('close')">
    <view class="form">
      <view class="member-list">
        <view v-for="m in activeMembers" :key="m.id" class="member-manage-row">
          <view class="avatar" :style="{ background: m.color }">{{ m.initial }}</view>
          <view class="member-manage-copy">
            <text>{{ m.name }}</text>
            <text class="muted">{{ m.role || "旅行成员" }}{{ m.id === connection.user?.id ? " · 你" : "" }}</text>
          </view>
          <button
            v-if="canRemove(m)"
            role="button"
            class="text-btn danger-text"
            @click="removeOnline(m)"
          >
            移除
          </button>
          <button
            v-else-if="!online && !isSample && !readonly && m.id !== workspace.memberId"
            role="button"
            class="text-btn"
            @click="editLocal(m)"
          >
            编辑
          </button>
          <button
            v-if="!online && !isSample && !readonly && m.id !== workspace.memberId"
            role="button"
            class="text-btn danger-text"
            @click="removeLocal(m)"
          >
            移除
          </button>
          <button
            v-else-if="!online && !isSample && m.id === workspace.memberId"
            role="button"
            class="text-btn"
            @click="$emit('profile')"
          >
            资料
          </button>
        </view>
      </view>
      <text class="muted">{{ activeMembers.length }} 人同行</text>

      <template v-if="online">
        <view v-if="!isLeftMember && !readonly" class="invite-row">
          <text class="field-label">邀请码</text>
          <text class="invite-code" selectable>{{ connection.trip?.inviteCode }}</text>
          <button role="button" class="secondary" @click="copy">复制邀请码</button>
        </view>
        <text v-if="!isLeftMember && !readonly" class="muted">旅伴输入邀请码即可加入。</text>
        <button
          v-if="!isLeftMember && !isCreator"
          role="button"
          class="danger-btn"
          @click="leaveOnlineTrip"
        >
          退出旅行
        </button>
        <button
          v-if="!isLeftMember && isCreator"
          role="button"
          class="danger-btn"
          @click="leaveOnlineTrip"
        >
          退出旅行（创建者身份会转交）
        </button>
      </template>

      <template v-else-if="!isSample && !readonly">
        <text class="field-label">添加本机旅伴</text>
        <text class="muted">这些成员是本机记录，不是真实联网账号。</text>
        <label>昵称<input v-model="newName" maxlength="20" placeholder="旅伴昵称" /></label>
        <view class="avatar-choices">
          <button
            role="button"
            v-for="a in avatars"
            :key="a.id"
            :class="['avatar-choice', { chosen: newAvatar === a.id }]"
            :style="{ background: a.color }"
            :aria-label="a.label"
            @click="newAvatar = a.id"
          />
        </view>
        <button role="button" class="secondary" @click="add">添加旅伴</button>
      </template>
      <text v-else-if="isSample" class="muted">示例成员仅用于体验，不会产生真实账号。</text>
      <text v-else class="muted">旅行已结束，成员记录仅可查看。</text>

      <view v-if="editing" class="form">
        <label>修改昵称<input v-model="editName" maxlength="20" /></label>
        <button role="button" class="primary" @click="saveEdit">保存昵称</button>
        <button role="button" class="text-btn" @click="editing = null">取消</button>
      </view>

      <template v-if="leftMembers.length">
        <text class="field-label">已退出成员</text>
        <view v-for="m in leftMembers" :key="m.id" class="member-manage-row">
          <view class="avatar" :style="{ background: m.color }">{{ m.initial }}</view>
          <view class="member-manage-copy">
            <text>{{ m.name }}</text>
            <text class="muted">历史账单与债务仍保留</text>
          </view>
        </view>
      </template>
      <text v-if="error" class="error">{{ error }}</text>
      <text v-if="message" class="notice">{{ message }}</text>
    </view>
  </ModalSheet>
</template>
<script setup>
import { computed, ref } from "vue";
import ModalSheet from "./ModalSheet.vue";
import { connection, api, flushPending } from "../services/connection.js";
import {
  workspace,
  activeMemberList,
  leftMemberList,
  isSample,
  state,
  isLeftMember,
  addCompanion,
  updateCompanion,
  removeCompanion,
  enterOnline,
  leaveOnline,
} from "../services/storage.js";
import { AVATARS } from "../data/trips.js";
const emit = defineEmits(["close"]);
const avatars = AVATARS;
const online = computed(() => connection.active);
const activeMembers = activeMemberList;
const leftMembers = leftMemberList;
const isCreator = computed(
  () => connection.user && connection.trip?.creatorId === connection.user.id,
);
const readonly = computed(() => state.status === "ended");
const newName = ref(""),
  newAvatar = ref("sand"),
  editing = ref(null),
  editName = ref(""),
  error = ref(""),
  message = ref("");
function canRemove(m) {
  return (
    online.value &&
    !readonly.value &&
    isCreator.value &&
    m.id !== connection.user?.id
  );
}
function copy() {
  uni.setClipboardData({ data: connection.trip.inviteCode });
  message.value = "邀请码已复制";
}
function add() {
  try {
    addCompanion(newName.value, newAvatar.value);
    newName.value = "";
    message.value = "已添加本机旅伴";
  } catch (e) {
    error.value = e.message;
  }
}
function editLocal(m) {
  editing.value = m.id;
  editName.value = m.name;
  error.value = "";
}
function removeLocal(m) {
  uni.showModal({
    title: "移除本机旅伴",
    content: `移除 ${m.name} 后，历史账单和债务仍保留。`,
    success: (r) => {
      if (!r.confirm) return;
      try {
        removeCompanion(m.id);
        message.value = "已移除本机旅伴";
      } catch (e) {
        error.value = e.message;
      }
    },
  });
}
function saveEdit() {
  try {
    updateCompanion(editing.value, editName.value);
    editing.value = null;
    message.value = "昵称已更新";
  } catch (e) {
    error.value = e.message;
  }
}
function removeOnline(m) {
  uni.showModal({
    title: "移除成员",
    content: `移除 ${m.name} 后，历史账单和债务仍保留。`,
    success: async (r) => {
      if (!r.confirm) return;
      try {
        await flushPending().catch(() => {});
        enterOnline(
          await api("removeMember", {
            tripId: connection.trip.id,
            memberId: m.id,
            confirmed: true,
          }),
        );
        message.value = "成员已移除";
      } catch (e) {
        error.value = e.message;
      }
    },
  });
}
function leaveOnlineTrip() {
  uni.showModal({
    title: "退出旅行",
    content: isCreator.value
      ? "退出后创建者身份会转交给下一位成员，历史账单和债务仍保留。"
      : "退出后不能再编辑这趟旅行，历史账单和债务仍保留。",
    success: async (r) => {
      if (!r.confirm) return;
      try {
        await flushPending().catch(() => {});
        await api("leaveTrip", {
          tripId: connection.trip.id,
          confirmed: true,
        });
        leaveOnline();
        emit("close");
      } catch (e) {
        error.value = e.message;
      }
    },
  });
}
</script>
