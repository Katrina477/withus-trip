<template>
  <view class="page itinerary-page"
    ><view class="page-heading"
      ><view
        ><view class="editorial-heading"
          ><text class="page-title">行程</text></view
        ></view
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="icon-btn outlined"
        aria-label="新增行程"
        @click="edit()"
      >
        <UiIcon name="plus" /></button></view
    ><view class="days"
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        v-for="i in state.itinerary.length"
        :key="i"
        :class="['day', { selected: day === i - 1 }]"
        @click="day = i - 1"
      >
        <text>第 {{ i }} 天</text><text>{{ tripDates[i - 1]?.slice(5) }}</text>
      </button></view
    ><view class="schedule-heading"
      ><view
        ><text class="section-title">{{ tripDates[day] }}</text
        ><text class="muted"
          >{{ items.length }} 个安排 ·
          {{ Math.round((report.duration / 60) * 10) / 10 }} 小时活动</text
        ></view
      ><text class="pill">{{
        report.issues.length ? "值得留意" : "从容出发"
      }}</text></view
    ><view class="timeline"
      ><view v-for="(a, index) in items" :key="a.id"
        ><view v-if="index && gap(index) > 0" class="gap"
          >{{ gap(index) }} 分钟间隔</view
        ><view class="timeline-row"
          ><view class="time-col"
            ><text>{{ a.start }}</text
            ><text class="muted">{{ a.end }}</text></view
          ><view
            :class="['timeline-content', { free: a.type === '自由活动' }]"
            @click="edit(a)"
            ><view class="activity-top"
              ><text class="activity-title">{{ a.title }}</text
              ><UiIcon
                :name="a.kind === '休息' ? 'leaf' : 'pin'"
                :size="17" /></view
            ><text class="activity-location">{{ a.location }}</text
            ><view class="activity-tags"
              ><text v-if="a.type !== '共同活动'">{{ a.type }}</text
              ><text v-if="a.kind !== '活动'">{{ a.kind }}</text
              ><text v-if="a.travel !== '' && a.travel != null"
                >交通 {{ a.travel }} 分钟</text
              ><text v-if="conflicted(a)" class="conflict">时间重叠</text></view
            ></view
          ></view
        ></view
      ></view
    ><button
      role="button"
      tabindex="0"
      @keydown.enter="$event.target.click()"
      class="add-row"
      @click="edit()"
    >
      <UiIcon name="plus" :size="18" /> 添加行程</button
    ><view class="itinerary-actions"
      ><button role="button" class="primary" @click="negotiationOpen = true">
        调整建议</button
      ><button role="button" class="secondary" @click="check">行程体检</button
      ><button role="button" v-if="state.undo" class="text-btn" @click="undo">
        撤销最近调整
      </button></view
    ><view v-if="!items.length" class="empty">当天没有安排，可添加行程。</view
    ><view v-if="dayProposals.length" class="proposal-list"
      ><text class="section-title">待商量的建议</text
      ><button
        role="button"
        class="proposal-row"
        v-for="p in dayProposals"
        :key="p.id"
        @click="
          selectedProposal = p;
          negotiationOpen = true;
        "
      >
        {{ p.text
        }}<text class="muted">{{
          p.draft?.status === "applied"
            ? "已应用"
            : p.draft?.status === "undone"
              ? "已撤销"
              : "查看方案"
        }}</text>
      </button></view
    ></view
  ><NegotiationSheet
    v-if="negotiationOpen"
    :day="day"
    :proposal="selectedProposal"
    @close="
      negotiationOpen = false;
      selectedProposal = null;
    "
    @applied="day = $event"
  />
  <ModalSheet
    v-if="editing"
    :title="form.id ? '编辑行程' : '添加行程'"
    @close="editing = false"
    ><view class="form"
      ><label
        >活动名称<input
          v-model="form.title"
          @blur="form.title = $event.detail.value"
          maxlength="50"
          placeholder="想做些什么？" /></label
      ><view class="form-columns"
        ><label
          >开始时间<input
            v-model="form.start"
            @blur="form.start = $event.detail.value"
            placeholder="09:00" /></label
        ><label
          >结束时间<input
            v-model="form.end"
            @blur="form.end = $event.detail.value"
            placeholder="10:00" /></label></view
      ><label
        >地点<input
          v-model="form.location"
          @blur="form.location = $event.detail.value"
          placeholder="在哪里相见" /></label
      ><text class="field-label">参与方式</text
      ><view class="chips"
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          v-for="t in types"
          :key="t"
          :class="{ chosen: form.type === t }"
          @click="form.type = t"
        >
          {{ t }}
        </button></view
      ><text class="field-label">活动类型</text
      ><view class="chips"
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          v-for="k in ['活动', '用餐', '休息']"
          :key="k"
          :class="{ chosen: form.kind === k }"
          @click="form.kind = k"
        >
          {{ k }}
        </button></view
      ><label
        >到达此处的交通时间（分钟，可选）<input
          v-model="form.travel"
          @blur="form.travel = $event.detail.value"
          type="number"
          placeholder="未知请留空" /></label
      ><label
        >备注<textarea
          v-model="form.notes"
          @blur="form.notes = $event.detail.value"
          maxlength="200"
          placeholder="给同行的人一点提示"
        /></label
      ><text class="error">{{ error }}</text
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="primary"
        @click="save"
      >
        保存行程</button
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        v-if="form.id"
        class="danger-btn"
        @click="remove"
      >
        删除这项安排
      </button></view
    ></ModalSheet
  >
  <ModalSheet v-if="analysisOpen" title="行程体检" @close="analysisOpen = false"
    ><view class="form"
      ><text class="pill">Demo 模拟分析 · 确定性规则</text
      ><text
        >第 {{ day + 1 }} 天 · {{ report.count }} 项活动 · 累计
        {{ report.duration }} 分钟</text
      ><view v-for="(finding, i) in reportFindings" :key="i" class="issue"
        ><text
          >{{
            finding.type === "conflict"
              ? "时间冲突："
              : finding.type === "transport"
                ? "交通时间："
                : "建议："
          }}{{ finding.message }}</text
        ></view
      ><text v-if="!report.issues.length">暂未发现时间安排问题。</text
      ><view class="notice"
        >无法评估：{{
          report.unknown.join("、")
        }}。不推测实际路程、开放时间或实时交通。</view
      ><text class="muted"
        >规则：超过 5 项活动、累计超过 8 小时、间隔不足 30 分钟、早于 08:00
        或晚于 22:00 会提示。自由活动视为可休息时段。</text
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="primary"
        @click="makeDraft"
      >
        查看优化后的草稿</button
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="secondary"
        @click="analysisOpen = false"
      >
        保留原计划
      </button></view
    ></ModalSheet
  >
</template>
<script setup>
import { ref, computed } from "vue";
import { state, clone, uid } from "../services/storage.js";
import {
  analyzeSchedule,
  validateActivity,
  minutes,
} from "../utils/schedule.js";
import { connection } from "../services/connection.js";
import { healthDraft, undoAdjustment } from "../agent/Negotiation.js";
import { dates } from "../data/trips.js";
import NegotiationSheet from "../components/NegotiationSheet.vue";
import { trigger } from "../agent/Trigger.js";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
const reportFindings = computed(
  () =>
    report.value.findings ||
    report.value.issues.map((message) => ({ type: "advisory", message })),
);
const props = defineProps({ initialDay: { default: 1 } });
const day = ref(Math.min(props.initialDay, state.itinerary.length - 1)),
  editing = ref(false),
  form = ref({}),
  error = ref(""),
  analysisOpen = ref(false);
const negotiationOpen = ref(false),
  selectedProposal = ref(null);
const tripDates = computed(() => dates(state.startDate, state.endDate));
const dayProposals = computed(() =>
  state.proposals.filter((p) => p.day === day.value),
);
const types = ["共同活动", "可选活动", "自由活动"];
const items = computed(() =>
  [...state.itinerary[day.value]].sort(
    (a, b) => minutes(a.start) - minutes(b.start),
  ),
);
const report = computed(() => analyzeSchedule(items.value));
const gap = (i) =>
  minutes(items.value[i].start) - minutes(items.value[i - 1].end);
const conflicted = (a) =>
  report.value.conflicts.some((pair) => pair.some((b) => b.id === a.id));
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
      };
  error.value = "";
  editing.value = true;
}
function save() {
  try {
    validateActivity(form.value);
    const list = state.itinerary[day.value];
    if (form.value.id)
      list.splice(
        list.findIndex((a) => a.id === form.value.id),
        1,
        clone(form.value),
      );
    else list.push({ ...form.value, id: uid() });
    state.undo = null;
    state.revision = (state.revision || 0) + 1;
    trigger(state, "itinerary", day.value);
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
        trigger(state, "itinerary", day.value);
      }
    },
  });
}
function check() {
  trigger(state, "requested", day.value);
  analysisOpen.value = true;
}
function makeDraft() {
  if (connection.active) {
    analysisOpen.value = false;
    connection.opened = true;
    return;
  }
  try {
    const p = {
      id: uid(),
      day: day.value,
      author: null,
      note: "",
      text: "行程体检生成的候选方案",
      draft: healthDraft(state, day.value),
    };
    state.proposals.push(p);
    selectedProposal.value = state.proposals[state.proposals.length - 1];
    analysisOpen.value = false;
    negotiationOpen.value = true;
  } catch (e) {
    uni.showModal({
      title: "无法生成草稿",
      content: e.message,
      showCancel: false,
    });
  }
}
function undo() {
  if (connection.active) {
    connection.opened = true;
    return;
  }
  try {
    day.value = undoAdjustment(state);
    uni.showToast({ title: "已恢复原计划", icon: "none" });
  } catch (e) {
    uni.showModal({ title: "无法撤销", content: e.message, showCancel: false });
  }
}
</script>
