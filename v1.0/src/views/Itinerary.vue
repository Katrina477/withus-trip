<template>
  <view class="page itinerary-page">
    <view class="page-heading">
      <text class="page-title">行程</text>
      <button
        v-if="!readonly"
        role="button"
        class="icon-btn outlined"
        aria-label="新增行程"
        @click="edit()"
      >
        <UiIcon name="plus" />
      </button>
    </view>
    <view class="days">
      <button
        role="button"
        v-for="i in state.itinerary.length"
        :key="i"
        :class="['day', { selected: day === i - 1 }]"
        @click="day = i - 1"
      >
        <text>第 {{ i }} 天</text><text>{{ tripDates[i - 1]?.slice(5) }}</text>
      </button>
    </view>
    <view class="schedule-heading">
      <view>
        <text class="section-title">{{ tripDates[day] }}</text>
        <text class="muted">{{ items.length }} 个安排 · {{ Math.round((report.duration / 60) * 10) / 10 }} 小时活动</text>
      </view>
      <text class="pill">{{ report.issues.length ? "值得留意" : "从容出发" }}</text>
    </view>
    <view class="timeline">
      <view v-for="(a, index) in items" :key="a.id">
        <view v-if="index && gap(index) > 0" class="gap">{{ gap(index) }} 分钟间隔</view>
        <view class="timeline-row">
          <view class="time-col">
            <text>{{ a.start }}</text><text class="muted">{{ a.end }}</text>
          </view>
          <view
            :class="['timeline-content', { free: a.type === '自由活动' }]"
            @click="readonly ? null : edit(a)"
          >
            <view class="activity-top">
              <text class="activity-title">{{ a.title }}</text>
              <UiIcon :name="a.kind === '休息' ? 'leaf' : 'pin'" :size="17" />
            </view>
            <text class="activity-location">{{ a.location }}</text>
            <view class="activity-tags">
              <text v-if="a.type !== '共同活动'">{{ a.type }}</text>
              <text v-if="a.kind !== '活动'">{{ a.kind }}</text>
              <text v-if="a.travel !== '' && a.travel != null">交通 {{ a.travel }} 分钟</text>
              <text v-if="a.participants?.length && a.participants.length < activeMembers.length">
                {{ a.participants.length }} 人参与
              </text>
              <text v-if="conflicted(a)" class="conflict">时间重叠</text>
            </view>
          </view>
        </view>
      </view>
    </view>
    <button
      v-if="!readonly"
      role="button"
      class="add-row"
      @click="edit()"
    >
      <UiIcon name="plus" :size="18" /> 添加行程
    </button>
    <view v-if="!items.length" class="empty">当天没有安排，可添加行程。</view>
    <view v-if="!readonly" class="itinerary-actions">
      <button role="button" class="primary" @click="openAgent('health')">
        行程体检
      </button>
      <button role="button" class="secondary" @click="openAgent('feedback')">
        提出建议
      </button>
      <button v-if="state.undo" role="button" class="text-btn" @click="openAgent('health')">
        撤销最近调整
      </button>
    </view>
    <view v-if="dayProposals.length" class="proposal-list">
      <text class="section-title">待商量的建议</text>
      <button
        role="button"
        class="proposal-row"
        v-for="p in dayProposals"
        :key="p.id"
        @click="openProposal(p)"
      >
        {{ p.text }}
        <text class="muted">{{
          p.draft?.status === "applied"
            ? "已应用"
            : p.draft?.status === "undone"
              ? "已撤销"
              : "查看方案"
        }}</text>
      </button>
    </view>
  </view>

  <AgentSheet
    v-if="agentOpen"
    :day="day"
    :proposal="selectedProposal"
    :initial-tab="selectedProposal ? 'health' : agentTab"
    @close="agentOpen = false; selectedProposal = null"
    @applied="day = $event"
  />

  <ModalSheet
    v-if="editing"
    :title="form.id ? '编辑行程' : '添加行程'"
    @close="editing = false"
  >
    <view class="form">
      <label>活动名称<input v-model="form.title" maxlength="50" placeholder="想做些什么？" /></label>
      <view class="form-columns">
        <label>开始时间<input v-model="form.start" placeholder="09:00" /></label>
        <label>结束时间<input v-model="form.end" placeholder="10:00" /></label>
      </view>
      <label>地点<input v-model="form.location" placeholder="在哪里相见" /></label>
      <text class="field-label">参与方式</text>
      <view class="chips">
        <button
          role="button"
          v-for="t in types"
          :key="t"
          :class="{ chosen: form.type === t }"
          @click="form.type = t"
        >
          {{ t }}
        </button>
      </view>
      <text class="field-label">活动类型</text>
      <view class="chips">
        <button
          role="button"
          v-for="k in ['活动', '用餐', '休息']"
          :key="k"
          :class="{ chosen: form.kind === k }"
          @click="form.kind = k"
        >
          {{ k }}
        </button>
      </view>
      <text class="field-label">参与成员</text>
      <view class="chips">
        <button
          role="button"
          v-for="m in state.members"
          :key="m.id"
          :disabled="!!m.leftAt"
          :class="{ chosen: form.participants.includes(m.id) }"
          @click="toggleMember(m.id)"
        >
          {{ m.name }}{{ m.leftAt ? " · 已退出" : "" }}
        </button>
      </view>
      <label>到达此处的交通时间（分钟，可选）<input v-model="form.travel" type="number" placeholder="未知请留空" /></label>
      <label>备注<textarea v-model="form.notes" maxlength="200" placeholder="给同行的人一点提示" /></label>
      <text v-if="error" class="error">{{ error }}</text>
      <button role="button" class="primary" @click="save">保存行程</button>
      <button v-if="form.id" role="button" class="danger-btn" @click="remove">
        删除这项安排
      </button>
    </view>
  </ModalSheet>
</template>
<script setup>
import { computed, ref, watch } from "vue";
import { state, clone, uid, activeMemberList, isLeftMember } from "../services/storage.js";
import { analyzeSchedule, validateActivity, minutes } from "../utils/schedule.js";
import { dates } from "../data/trips.js";
import AgentSheet from "../components/AgentSheet.vue";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
const props = defineProps({ initialDay: { default: 0 } });
const day = ref(Math.min(props.initialDay, Math.max(0, state.itinerary.length - 1))),
  editing = ref(false),
  form = ref({}),
  error = ref(""),
  agentOpen = ref(false),
  selectedProposal = ref(null);
const readonly = computed(() => state.status === "ended" || isLeftMember.value);
const activeMembers = activeMemberList;
const tripDates = computed(() => dates(state.startDate, state.endDate));
const dayProposals = computed(() =>
  (state.proposals || []).filter((p) => p.day === day.value),
);
const types = ["共同活动", "可选活动", "自由活动"];
const items = computed(() =>
  [...(state.itinerary[day.value] || [])].sort(
    (a, b) => minutes(a.start) - minutes(b.start),
  ),
);
const report = computed(() => analyzeSchedule(items.value));
const gap = (i) =>
  minutes(items.value[i].start) - minutes(items.value[i - 1].end);
const conflicted = (a) =>
  report.value.conflicts.some((pair) => pair.some((b) => b.id === a.id));
watch(
  () => state.itinerary.length,
  (length) => {
    if (!length) return;
    if (day.value > length - 1) day.value = length - 1;
  },
);
function edit(a) {
  form.value = a
    ? clone(a)
    : {
        title: "",
        start: "09:00",
        end: "10:00",
        location: "",
        kind: "活动",
        type: "共同活动",
        travel: "",
        notes: "",
        participants: activeMembers.value.map((m) => m.id),
      };
  if (!form.value.participants)
    form.value.participants = activeMembers.value.map((m) => m.id);
  error.value = "";
  editing.value = true;
}
function toggleMember(id) {
  form.value.participants = form.value.participants.includes(id)
    ? form.value.participants.filter((x) => x !== id)
    : [...form.value.participants, id];
}
function save() {
  try {
    if (!form.value.participants.length) throw Error("请至少选择一位参与成员");
    validateActivity(form.value);
    const list = state.itinerary[day.value];
    if (form.value.id) {
      const index = list.findIndex((a) => a.id === form.value.id);
      if (index < 0)
        throw Error("这项安排已被其他成员删除，请刷新后重新编辑");
      list.splice(index, 1, clone(form.value));
    } else list.push({ ...form.value, id: uid() });
    state.undo = null;
    state.revision = (state.revision || 0) + 1;
    editing.value = false;
  } catch (e) {
    error.value = e.message;
  }
}
function remove() {
  uni.showModal({
    title: "删除行程",
    content: "确认移除这项安排？",
    success: (r) => {
      if (r.confirm) {
        state.itinerary[day.value] = state.itinerary[day.value].filter(
          (a) => a.id !== form.value.id,
        );
        state.undo = null;
        state.revision = (state.revision || 0) + 1;
        editing.value = false;
      }
    },
  });
}
function openAgent(tab) {
  selectedProposal.value = null;
  agentTab.value = tab;
  agentOpen.value = true;
}
function openProposal(p) {
  selectedProposal.value = p;
  agentOpen.value = true;
}
const agentTab = ref("health");
</script>
