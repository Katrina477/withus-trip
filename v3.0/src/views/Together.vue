<template>
  <view class="page together-page">
    <view class="profile-hero">
      <image class="engraving" aria-hidden="true" src="/static/engraving.png" mode="scaleToFill" />
      <button role="button" class="profile-avatar" @click="profileOpen = true">
        <text class="monogram">{{ currentMember?.initial || "我" }}</text>
      </button>
      <button role="button" class="profile-copy" @click="profileOpen = true">
        <text class="profile-name">{{ currentMember?.name || "我" }}</text><text>{{activeMembers.length}} 人同行</text><view class="post-lines" aria-hidden="true"><view/><view/><view/></view>
        
      </button>
      <button role="button" class="profile-settings text-btn" @click="settingsOpen = true">
        设置
      </button>
    </view>
    <view class="profile-overview">
      <text class="profile-label">当前旅行</text>
      <button role="button" class="current-trip-link" @click="$emit('navigate', 0)">
        <view>
          <text class="profile-trip-name">{{ state.destination }}</text>
          <text class="muted">{{ state.startDate }} — {{ state.endDate }}</text>
        </view>
        <UiIcon name="arrow" />
      </button>
      <text class="profile-label">我的进度</text>
      <view class="profile-stats">
        <view>
          <text>待办事项</text>
          <text>{{ state.tasks.filter((task) => !task.done).length }} 项</text>
        </view>
        <view>
          <text>待商量</text>
          <text>{{ pendingProposals }} 条</text>
        </view>
      </view>
    </view>
    <view class="team-workspace">
      <view class="section-head">
        <text class="section-title">同行成员</text>
        <button role="button" class="text-btn" @click="membersOpen = true">管理</button>
      </view>
      <view class="team-grid">
        <button
          role="button"
          v-for="m in activeMembers"
          :key="m.id"
          class="member-card"
          @click="membersOpen = true"
        >
          <view class="avatar large" :style="{ background: m.color }">{{ m.initial }}</view>
          <text>{{ m.name }}</text>
        </button>
        <button role="button" class="member-card add-member-card" @click="membersOpen = true">
          <view class="avatar large">+</view>
          <text>邀请 / 添加</text>
        </button>
      </view>

      <view class="section-head">
        <text class="section-title">待办事项</text>
        <view>
          <text class="muted">{{ doneCount }} / {{ state.tasks.length }} 完成</text>
          <button v-if="!readonly" role="button" class="text-btn" @click="openTask()">添加</button>
        </view>
      </view>
      <view v-if="!state.tasks.length" class="empty">暂无任务</view>
      <view v-for="task in state.tasks" :key="task.id" class="task-row">
        <view class="task-copy">
          <text :class="{ completed: task.done }">{{ task.title }}</text>
          <text v-if="task.owner" class="muted">{{ name(task.owner) }}</text>
        </view>
        <template v-if="!readonly">
          <button
            v-if="task.owner === workspace.memberId"
            role="button"
            class="task-owner"
            @click="complete(task)"
          >
            {{ task.done ? "恢复待办" : "标记完成" }}
          </button>
          <button
            v-if="!task.owner || task.owner === workspace.memberId"
            role="button"
            class="text-btn"
            @click="claim(task)"
          >
            {{ task.owner ? "取消认领" : "我来认领" }}
          </button>
          <button
            v-if="!task.owner || task.owner === workspace.memberId"
            role="button"
            class="text-btn"
            @click="openTask(task)"
          >
            编辑
          </button>
          <button
            v-if="!task.owner || task.owner === workspace.memberId"
            role="button"
            class="text-btn danger-text"
            @click="removeTask(task)"
          >
            删除
          </button>
        </template>
      </view>

      <view class="section-head proposal-heading">
        <text class="section-title">调整建议</text>
        <button v-if="!readonly" role="button" class="text-btn" @click="openAgent">
          提出建议
        </button>
      </view>
      <text v-if="!state.proposals.length" class="empty">暂无建议</text>
      <view v-for="p in state.proposals" :key="p.id">
      <button role="button"
        class="proposal-row"
        @click="openProposal(p)"
      >
        <text>{{ p.text }}</text>
        <text class="muted">
          {{
            p.source === "model"
              ? "模型分析"
              : p.source === "user"
                ? "成员建议"
                : "规则分析"
          }}
          · {{ p.day !== undefined ? "第 " + (p.day + 1) + " 天 · " : "" }}
          {{ p.draft?.status === "applied" ? "已应用" : p.draft?.status === "undone" ? "已撤销" : "查看" }}
        </text>
      </button>

        <button v-if="online && p.source === 'user' && !readonly" class="support-action" :disabled="voting" @click="support(p)">{{p.supporters?.includes(workspace.memberId) ? '撤回支持' : '支持建议'}} · {{p.supporters?.length || 0}} 人支持</button>
      </view>
      <view class="status-section">
        <text class="section-title">大家的状态</text>
        <text class="muted">同行成员可见</text>
        <view class="status-list">
          <view v-for="m in activeMembers" :key="m.id" class="status-row">
            <view class="avatar small" :style="{ background: m.color }">{{ m.initial }}</view>
            <text class="status-name">
              {{ m.name }}<text v-if="m.id === workspace.memberId"> · 我</text>
            </text>
            <text :class="['status-value', { empty: !state.statuses?.[m.id] }]">
              {{ state.statuses?.[m.id] || "未设置" }}
            </text>
          </view>
        </view>
        <text class="section-title status-edit-title">更新我的状态</text>
        <view class="status-options">
          <button
            role="button"
            v-for="s in statuses"
            :key="s"
            :class="{ chosen: state.statuses?.[workspace.memberId] === s }"
            :disabled="readonly"
            @click="setStatus(s)"
          >
            {{ s }}
          </button>
        </view>
      </view>
    </view>
  </view>

  <ProfileSheet v-if="profileOpen" @close="profileOpen = false" />
  <MemberSheet
    v-if="membersOpen"
    @close="membersOpen = false"
    @profile="membersOpen = false; profileOpen = true"
  />
  <AgentSheet
    v-if="agentOpen"
    :day="0"
    :proposal="selectedProposal"
    :initial-tab="selectedProposal ? 'health' : 'feedback'"
    @close="agentOpen = false; selectedProposal = null"
  />
  <ModalSheet v-if="taskOpen" :title="taskForm.id ? '编辑任务' : '新增任务'" @close="taskOpen = false">
    <view class="form">
      <label>任务<textarea v-model="taskForm.title" maxlength="60" /></label>
      <text v-if="taskError" class="error">{{ taskError }}</text>
      <button role="button" class="primary" @click="saveTask">保存任务</button>
    </view>
  </ModalSheet>
  <ModalSheet v-if="settingsOpen" title="设置" @close="settingsOpen = false">
    <view class="form settings-menu">
      <button role="button" class="setting-row" @click="settingsOpen = false; profileOpen = true">
        <text>个人资料</text><UiIcon name="arrow" :size="17" />
      </button>
      <button role="button" class="setting-row" @click="settingsOpen = false; membersOpen = true">
        <text>旅行成员</text><UiIcon name="arrow" :size="17" />
      </button>
      <button role="button" class="setting-row" @click="settingsOpen = false; $emit('spaces')">
        <text>旅行管理</text><UiIcon name="arrow" :size="17" />
      </button>
      <button
        v-if="!online && !beingSample"
        role="button"
        class="setting-row"
        @click="settingsOpen = false; $emit('spaces')"
      >
        <text>联网协作</text><UiIcon name="arrow" :size="17" />
      </button>
      <view v-if="beingSample" class="form-columns">
        <button role="button" class="secondary" @click="reset">重置示例</button>
        <button role="button" class="secondary" @click="exitSampleMode">退出示例</button>
      </view>
    </view>
  </ModalSheet>
</template>
<script setup>
import { computed, ref } from "vue";
import { connection } from "../services/connection.js";
import {
  state,
  workspace,
  currentMember,
  activeMemberList,
  uid,
  resetSample,
  exitSample,
  isSample,
  isLeftMember,
} from "../services/storage.js";
import { api, ask, flushPending } from "../services/connection.js";
import { trigger } from "../agent/Trigger.js";
import ProfileSheet from "../components/ProfileSheet.vue";
import MemberSheet from "../components/MemberSheet.vue";
import AgentSheet from "../components/AgentSheet.vue";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
defineEmits(["navigate", "spaces"]);
const activeMembers = activeMemberList;
const online = computed(() => connection.active);
const beingSample = computed(() => isSample.value);
const readonly = computed(() => state.status === "ended" || isLeftMember.value);
const profileOpen = ref(false),
  membersOpen = ref(false),
  settingsOpen = ref(false),
  agentOpen = ref(false),
  selectedProposal = ref(null),
  taskOpen = ref(false),
  taskForm = ref({ id: "", title: "" }),
  taskError = ref("");
const statuses = ["很开心", "刚刚好", "有点累", "想独处"];
const doneCount = computed(() => state.tasks.filter((t) => t.done).length);
const pendingProposals = computed(
  () =>
    state.proposals.filter(
      (p) => !["applied", "undone"].includes(p.draft?.status),
    ).length,
);
const name = (id) => state.members.find((m) => m.id === id)?.name || "成员";
function openTask(task) {
  taskError.value = "";
  taskForm.value = task
    ? { id: task.id, title: task.title }
    : { id: "", title: "" };
  taskOpen.value = true;
}
function saveTask() {
  const title = taskForm.value.title.trim();
  if (!title) {
    taskError.value = "请填写任务名称";
    return;
  }
  if (taskForm.value.id) {
    const task = state.tasks.find((t) => t.id === taskForm.value.id);
    if (!task) {
      taskError.value = "这个任务已被其他成员删除，请刷新后重试";
      return;
    }
    task.title = title;
  } else {
    state.tasks.push({ id: uid(), title, owner: "", done: false });
  }
  taskOpen.value = false;
}
function removeTask(task) {
  uni.showModal({
    title: "删除任务",
    content: task.title,
    success: (r) => {
      if (r.confirm)
        state.tasks = state.tasks.filter((t) => t.id !== task.id);
    },
  });
}
function claim(task) {
  if (readonly.value) return;
  if (task.owner && task.owner !== workspace.memberId) {
    uni.showToast({ title: "这件事已有伙伴认领", icon: "none" });
    return;
  }
  uni.showModal({
    title: task.owner ? "取消认领" : "认领任务",
    content: task.title,
    success: (r) => {
      if (!r.confirm) return;
      task.owner = task.owner ? "" : workspace.memberId;
      if (!task.owner) task.done = false;
    },
  });
}
function complete(task) {
  if (task.owner !== workspace.memberId) return;
  task.done = !task.done;
}
function setStatus(s) {
  state.statuses ||= {};
  state.statuses[workspace.memberId] = s;
  state.status = s;
  trigger(state, "status");
  uni.showToast({ title: "已记下你的状态", icon: "none" });
}
function openAgent() {
  selectedProposal.value = null;
  agentOpen.value = true;
}
const voting = ref(false);
async function support(p) {
  if (voting.value) return;
  voting.value = true;
  try {
    await flushPending();
    const trip = connection.trip;
    const result = await api("voteSuggestion",{tripId:trip.id, proposalId:p.id, version:trip.version, support:!p.supporters?.includes(workspace.memberId),confirmed:true});
    if (trip === connection.trip) {
      trip.proposals = result.proposals;
      trip.version = result.version;
    }
  } catch(e) { uni.showToast({title:e.message,icon:"none"}); }
  finally { voting.value=false; }
}
function openProposal(p) {
  selectedProposal.value = p;
  agentOpen.value = true;
}
function reset() {
  resetSample();
  settingsOpen.value = false;
}
function exitSampleMode() {
  exitSample();
  settingsOpen.value = false;
}
async function syncNow() {
  try {
    await flushPending();
  } catch {}
}
</script>
