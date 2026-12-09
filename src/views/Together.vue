<template>
  <view class="page together-page">
    <view class="profile-hero">
      <view class="profile-avatar">{{ currentMember.initial }}</view>
      <view class="profile-copy"
        ><text class="profile-name">{{ currentMember.name }}</text
        ><text
          >{{ connection.active ? "已登录成员" : "演示成员" }} ·
          {{ state.members.length }} 人同行</text
        ></view
      >
      <button
        role="button"
        class="profile-settings text-btn"
        @click="settingsOpen = true"
      >
        设置
      </button>
    </view>
    <view class="profile-overview">
      <text class="profile-label">当前旅行</text>
      <button
        role="button"
        class="current-trip-link"
        @click="$emit('navigate', 0)"
      >
        <view
          ><text class="profile-trip-name">{{ state.name }}</text
          ><text class="muted"
            >{{ state.startDate }} — {{ state.endDate }}</text
          ></view
        ><UiIcon name="arrow" />
      </button>

      <view class="profile-stats"
        ><view
          ><text>待办事项</text
          ><text
            >{{ state.tasks.filter((task) => !task.done).length }} 项</text
          ></view
        ><view
          ><text>待商量</text
          ><text
            >{{
              state.proposals.filter(
                (proposal) =>
                  !["applied", "undone"].includes(proposal.draft?.status),
              ).length
            }}
            条建议</text
          ></view
        ></view
      >
    </view>
    <view class="team-workspace"
      ><view class="team-grid"
        ><view v-for="m in state.members" :key="m.id" class="member-card"
          ><view class="avatar large" :style="{ background: m.color }">{{
            m.initial
          }}</view
          ><text>{{ m.name }}</text></view
        ></view
      >
      <view class="section-head"
        ><text class="section-title">待办事项</text
        ><text class="muted"
          >{{ state.tasks.filter((t) => t.done).length }} /
          {{ state.tasks.length }} 完成</text
        ></view
      ><view v-if="!state.tasks.length" class="empty"
        >暂无任务，先安排好行程。</view
      ><view v-for="task in state.tasks" :key="task.id" class="task-row"
        ><view class="task-copy"
          ><text :class="{ completed: task.done }">{{ task.title }}</text
          ><text v-if="task.owner" class="muted"
            >{{ name(task.owner) }} ·
            {{ task.done ? "已完成" : "进行中" }}</text
          ></view
        ><button
          role="button"
          class="task-owner"
          v-if="task.owner === workspace.memberId"
          @click="complete(task)"
        >
          {{ task.done ? "恢复待办" : "标记完成" }}</button
        ><button
          role="button"
          class="text-btn"
          v-if="
            !task.owner || (task.owner === workspace.memberId && !task.done)
          "
          @click="claim(task)"
        >
          {{ task.owner ? "取消认领" : "我来认领" }}
        </button></view
      >
      <view class="section-head proposal-heading"
        ><text class="section-title">调整建议</text
        ><button
          role="button"
          class="text-btn"
          @click="
            selectedProposal = null;
            negotiationOpen = true;
          "
        >
          提出建议
        </button></view
      ><view class="chips"
        ><button
          role="button"
          v-for="(_, i) in state.itinerary"
          :key="i"
          :class="{ chosen: proposalDay === i }"
          @click="proposalDay = i"
        >
          第 {{ i + 1 }} 天
        </button></view
      ><text v-if="!state.proposals.length" class="empty"
        >有不同想法时，再一起商量。</text
      ><button
        role="button"
        v-for="p in state.proposals"
        :key="p.id"
        class="proposal-row"
        @click="
          selectedProposal = p;
          negotiationOpen = true;
        "
      >
        <text>{{ p.text }}</text><text class="muted"
          >{{
            p.author
              ? name(p.author)
              : state.members.length === 2
                ? "共同建议"
                : "匿名"
          }}
          · {{ p.day !== undefined ? "第 " + (p.day + 1) + " 天 · " : ""
          }}{{
            p.draft?.status === "applied"
              ? "已应用"
              : p.draft?.status === "undone"
                ? "已撤销"
                : "查看建议"
          }}</text
        >
      </button>
      <view class="status-section"
        ><text class="section-title">我的状态</text
        ><view class="status-options"
          ><button
            role="button"
            v-for="s in statuses"
            :key="s"
            :class="{ chosen: state.statuses?.[workspace.memberId] === s }"
            @click="setStatus(s)"
          >
            {{ s }}
          </button></view
        ></view
      ></view
    ></view
  >
  <NegotiationSheet
    v-if="negotiationOpen"
    :day="selectedProposal?.day ?? proposalDay"
    :proposal="selectedProposal"
    @close="
      negotiationOpen = false;
      selectedProposal = null;
    "
  />
  <ModalSheet v-if="settingsOpen" title="设置" @close="settingsOpen = false"
    ><view class="form"
      ><MemberPicker v-if="!connection.active" /><text class="notice">{{
        connection.active
          ? "修改后请从顶部入口确认提交；刷新获取成员更新。"
          : "本地模拟协作，不跨设备同步。"
      }}</text
      ><text class="section-title">建议模式</text
      ><view class="mode-list"
        ><button
          role="button"
          v-for="m in modes"
          :key="m.id"
          :class="['mode-option', { chosen: state.settings.mode === m.id }]"
          @click="state.settings.mode = m.id"
        >
          <view
            ><text>{{ m.name }}</text
            ><text class="muted">{{ m.description }}</text></view
          >
        </button></view
      ><text class="notice"
        >规则驱动 Agent 原型，不使用大模型。正式行程仅在确认后修改。</text
      ><button
        role="button"
        class="setting-row"
        @click="
          connection.active ? (connection.opened = true) : (modelOpen = true)
        "
      >
        <text>{{
          connection.active ? "连接设置" : "模型设置（旧版演示）"
        }}</text><text class="muted">{{
          providers.find((p) => p.id === state.settings.provider)?.name
        }}</text></button
      ><view class="setting-row"
        ><text>保存我的偏好</text
        ><switch
          :checked="state.settings.remember"
          color="#365644"
          @change="remember" /></view
      ><input
        v-if="state.settings.remember"
        v-model="state.preferences"
        maxlength="100"
        placeholder="仅本地保存，暂不参与规则"
      /><button role="button" class="danger-btn" @click="reset">
        重置演示数据
      </button></view
    ></ModalSheet
  >
  <ModalSheet
    v-if="modelOpen"
    title="模型设置（仅模拟）"
    @close="modelOpen = false"
    ><view class="form"
      ><button
        role="button"
        v-for="p in providers"
        :key="p.id"
        :class="['mode-option', { chosen: state.settings.provider === p.id }]"
        @click="state.settings.provider = p.id"
      >
        {{ p.name }}</button
      ><text class="notice"
        >保留旧版选项，均不调用真实模型，不收集 API
        Key。第二阶段仅使用确定性规则。</text
      ><button role="button" class="primary" @click="modelOpen = false">
        完成设置
      </button></view
    ></ModalSheet
  >
</template>
<script setup>
defineEmits(["navigate"]);
import { connection } from "../services/connection.js";
import { ref } from "vue";
import {
  state,
  resetDemo,
  workspace,
  currentMember,
} from "../services/storage.js";
import { permit } from "../agent/Permission.js";
import { trigger } from "../agent/Trigger.js";
import MemberPicker from "../components/MemberPicker.vue";
import NegotiationSheet from "../components/NegotiationSheet.vue";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
const settingsOpen = ref(false),
  negotiationOpen = ref(false),
  selectedProposal = ref(null),
  proposalDay = ref(Math.min(1, state.itinerary.length - 1));
const statuses = ["很开心", "刚刚好", "有点累", "想独处"];
const modes = [
  { id: "quiet", name: "安静模式", description: "你需要的时候，我再出现。" },
  {
    id: "companion",
    name: "陪伴模式",
    description: "重要变化发生时，给一点小建议。",
  },
  {
    id: "butler",
    name: "管家模式",
    description: "主动检查变化，准备待确认的草稿。",
  },
];
const providers = [
  { id: "public", name: "公共模型", description: "开发者提供限额体验 · 预留" },
  {
    id: "byok",
    name: "自有模型 BYOK",
    description: "未来通过安全后端连接你的模型",
  },
  { id: "off", name: "关闭模型", description: "仅使用确定性算法" },
];
const modelOpen = ref(false);
const name = (id) => state.members.find((m) => m.id === id)?.name;
function claim(task) {
  if (task.owner && task.owner !== workspace.memberId) {
    uni.showToast({ title: "这件事已有伙伴认领", icon: "none" });
    return;
  }
  uni.showModal({
    title: task.owner ? "取消认领" : "认领任务",
    content: task.title,
    success: (r) => {
      if (permit("adjustTask", r.confirm))
        task.owner = task.owner ? "" : workspace.memberId;
    },
  });
}
function complete(task) {
  uni.showModal({
    title: task.done ? "恢复待办" : "标记完成",
    content: task.title,
    success: (r) => {
      if (permit("adjustTask", r.confirm) && task.owner === workspace.memberId)
        task.done = !task.done;
    },
  });
}
function setStatus(s) {
  state.statuses ||= {};
  state.statuses[workspace.memberId] = s;
  state.status = s;
  trigger(state, "status");
  uni.showToast({ title: "已记下你的状态", icon: "none" });
}
function remember(e) {
  state.settings.remember = e.detail.value;
  if (!e.detail.value) state.preferences = "";
}
function reset() {
  if (connection.active) {
    uni.showToast({ title: "请先返回本地演示再重置", icon: "none" });
    return;
  }
  uni.showModal({
    title: "重置 WithUs 演示",
    content: "恢复厦门双人演示旅行；该演示的修改将清除，其他旅行保留。",
    success: (r) => {
      if (r.confirm) resetDemo();
    },
  });
}
</script>
