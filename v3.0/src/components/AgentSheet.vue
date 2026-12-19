<template>
  <ModalSheet title="一起商量" @close="$emit('close')">
    <view class="form">
      <view class="segmented">
        <button
          role="button"
          :class="{ chosen: tab === 'health' }"
          @click="tab = 'health'"
        >
          行程体检
        </button>
        <button
          v-if="!isSample"
          role="button"
          :class="{ chosen: tab === 'feedback' }"
          @click="tab = 'feedback'"
        >
          旅行建议
        </button>
      </view>

      <template v-if="tab === 'health'">
        <view class="chips">
          <button
            role="button"
            v-for="(_, i) in state.itinerary"
            :key="i"
            :class="{ chosen: currentDay === i }"
            :disabled="busy" @click="currentDay = i"
          >
            第 {{ i + 1 }} 天
          </button>
        </view>

        <text v-if="!items.length" class="empty">
          请先添加行程
        </text>
        <template v-else-if="!isSample">
          <view v-if="report.findings.length" class="issue-list">
            <view v-for="(f, i) in report.findings" :key="i" class="issue">
              <text>{{ label(f.type) }}：{{ f.message }}</text>
            </view>
          </view>
          <text v-else class="muted">规则未发现时间冲突或节奏问题。</text>
          <text v-if="budget.over" class="issue">
            支出已超出预算 ¥ {{ yuan(budget.spent - budget.limit) }}。
          </text>
          <text class="muted"
            >无法评估：{{ report.unknown.join("、") }}</text
          >
        </template>

        <view v-if="analysis && !onlineProposal" class="form analysis-result">
          <text class="pill">{{ sourceLabel(analysis.source) }}</text>
          <text>{{ analysis.text }}</text>
          <view
            v-for="change in draftChanges"
            :key="change.id"
            class="change-row"
          >
            <text>{{ change.title }}</text>
            <text class="before">原：{{ change.before }}</text>
            <text class="after">改：{{ change.after }}</text>
          </view>
          <text v-if="analysis.offline" class="error">
            服务不可用，这只是本机预览，不能发布或应用。
          </text>
        </view>

        <button
          v-if="items.length && (!analysis || analysis.offline)"
          role="button"
          class="primary"
          :disabled="busy"
          @click="runCheck(false)"
        >
          {{ busy ? "分析中…" : "运行体检" }}
        </button>

        <button v-if="online && items.length && !analysis" class="secondary" :disabled="busy" @click="runCheck(true)">AI 辅助体检</button>
        <template v-if="!online && analysis && !analysis.offline">
          <button
            v-if="localDraft"
            role="button"
            class="primary"
            :disabled="busy || !localDraft.changes.length"
            @click="applyLocal"
          >
            应用调整（仅代表你）
          </button>
          <text v-else class="muted">当前安排不需要自动调整。</text>
        </template>

        <button
          v-if="online && analysis && !analysis.offline && privateProposal && !onlineProposal"
          role="button"
          class="primary"
          :disabled="busy"
          @click="publishAnalysis"
        >
          分享为待确认方案
        </button>

        <view v-if="online && onlineProposal" class="form analysis-result">
          <text class="section-title">{{ onlineProposal.text }}</text>
          <view
            v-for="change in onlineProposal.draft?.changes || []"
            :key="change.id"
            class="change-row"
          >
            <text>{{ change.title }}</text>
            <text>原：{{ change.before }}</text>
            <text>改：{{ change.after }}</text>
          </view>
          <text class="muted">
            来源：{{ sourceLabel(onlineProposal.source) }} · 已确认
            {{ onlineProposal.draft?.confirmations.length || 0 }} /
            {{ onlineProposal.draft?.required.length || 0 }} 人
          </text>
          <button
            v-if="onlineProposal.draft?.status === 'pending'"
            role="button"
            class="secondary"
            :disabled="busy || confirmedByMe"
            @click="confirmOnline"
          >
            {{ confirmedByMe ? "你已确认" : "以我身份确认" }}
          </button>
          <button
            v-if="onlineProposal.draft?.status === 'pending'"
            role="button"
            class="primary"
            :disabled="busy || !onlineReady"
            @click="applyOnline"
          >
            应用已确认方案
          </button>
          <text v-if="onlineProposal.draft?.status === 'applied'" class="muted">
            方案已应用，可在行程中继续编辑。
          </text>
        </view>

        <button
          v-if="canUndo"
          role="button"
          class="text-btn"
          :disabled="busy"
          @click="undo"
        >
          撤销最近一次调整
        </button>
        <button
          role="button"
          class="text-btn centered"
          @click="$emit('close')"
        >
          {{
            onlineProposal?.draft?.status === "applied"
              ? "返回行程"
              : "保留原计划"
          }}
        </button>
        <text v-if="error" class="error">{{ error }}</text>
        <text v-if="message" class="notice">{{ message }}</text>
      </template>

      <template v-else>
        <text class="muted">
          {{ online ? "发布后全员可见" : "仅保存在本机" }}
        </text>
        <label>
          你的建议
          <textarea
            v-model="feedbackText"
            maxlength="500"
           
          />
        </label>
        <button
          role="button"
          class="primary"
          :disabled="busy || !feedbackText.trim()"
          @click="publishSuggestion"
        >
          {{ busy ? "发布中…" : "发布建议" }}
        </button>

        <text v-if="error" class="error">{{ error }}</text>
        <text v-if="message" class="notice">{{ message }}</text>
      </template>
    </view>
  </ModalSheet>
</template>
<script setup>
import { computed, onMounted, ref, watch } from "vue";
import ModalSheet from "./ModalSheet.vue";
import {
  connection,
  api,
  flushPending,
  refreshOnline,
  ask,
} from "../services/connection.js";
import {
  state,
  workspace,
  currentTrip,
  uid,
  isSample,
} from "../services/storage.js";
import { analyzeSchedule } from "../utils/schedule.js";
import {
  healthDraft,
  confirmDraft,
  applyDraft,
  undoAdjustment,
} from "../agent/Negotiation.js";
import { money } from "../utils/money.js";
const props = defineProps({
  day: { type: Number, default: 0 },
  proposal: { type: Object, default: null },
  initialTab: { type: String, default: "health" },
});
const emit = defineEmits(["close", "applied"]);
const tab = ref(props.initialTab === "feedback" ? "feedback" : "health"),
  currentDay = ref(props.day),
  analysis = ref(null),
  privateProposal = ref(null),
  onlineProposal = ref(connection.active ? props.proposal : null),
  localDraft = ref(null),
  busy = ref(false),
  error = ref(""),
  message = ref("");
const feedbackText = ref("");
const online = computed(() => connection.active);
const members = computed(() => state.members || []);
const activeMembers = computed(() => members.value.filter((m) => !m.leftAt));
const items = computed(() => [...(state.itinerary?.[currentDay.value] || [])]);
watch(currentDay, (value) => {
  analysis.value = null;
  privateProposal.value = null;
  localDraft.value = null;
  error.value = "";
  message.value = "";
  if (onlineProposal.value && onlineProposal.value.day !== value)
    onlineProposal.value = null;
});
const report = computed(() => analyzeSchedule(items.value));
const budget = computed(() => {
  const spent = (state.bills || []).reduce((s, b) => s + b.amount, 0);
  return { spent, limit: state.budget || 0, over: spent > (state.budget || 0) };
});
const draftChanges = computed(() => {
  if (!analysis.value) return [];
  return analysis.value.draft?.changes || [];
});
const sourceLabel = (s) =>
  s === "model"
    ? "AI 建议 · 规则生成草稿"
    : s === "user"
      ? "成员建议"
      : "规则分析（未使用模型）";
const label = (type) =>
  type === "conflict"
    ? "时间冲突"
    : type === "transport"
      ? "交通缺口"
      : "节奏建议";
const yuan = (cents) => "¥ " + money(Math.max(0, cents));
const canUndo = computed(() =>
  online.value ? !!connection.trip?.undo : !!state.undo,
);
const onlineReady = computed(() => {
  const d = onlineProposal.value?.draft;
  return d && d.required.every((id) => d.confirmations.includes(id));
});
const confirmedByMe = computed(() =>
  onlineProposal.value?.draft?.confirmations.includes(workspace.memberId),
);


function ruleAdvice(rep, b) {
  if (!rep.count) return "当天没有安排，无法给出体检结论。";
  return (
    `第 ${currentDay.value + 1} 天共 ${rep.count} 项安排。` +
    (rep.findings.map((f) => f.message).slice(0, 3).join("；")
      ? rep.findings.map((f) => f.message).slice(0, 3).join("；") + "。"
      : "规则未发现时间冲突或节奏问题。") +
    (b.over ? ` 当前支出已超出预算 ¥ ${money(b.spent - b.limit)}。` : "") +
    " 结论只依据已填写的活动、交通时间和账本。"
  );
}
async function runCheck(useAI) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  message.value = "";
  analysis.value = null;
  privateProposal.value = null;
  onlineProposal.value = null;
  try {
    if (!items.value.length) throw Error("当天还没有安排");
    if (online.value) {
      const id = state.id;
      if (useAI && !await ask("AI 辅助体检","将目的地、当天活动名称、时间、类型和规则结果发送给模型服务。调整草稿仍由规则生成。")) return;
      try {
        await flushPending();
        if (id !== state.id) return;
        privateProposal.value = await api("analyze", {
          useAI, version: state.version,
          tripId: connection.trip.id,
          day: currentDay.value,
        });
        analysis.value = {
          ...privateProposal.value,
          text: privateProposal.value.source === "model" ? privateProposal.value.text : (useAI ? "AI 暂不可用。" : "") + ruleAdvice(report.value, budget.value),
          source: privateProposal.value.source,
        };
      } catch (e) {
        if (e.code) throw e;
        analysis.value = {
          text:
            "服务暂不可用，已在本机按规则检查：" +
            (report.value.findings.map((f) => f.message).join("；") ||
              "未发现时间问题") +
            "。恢复连接后请重新分析，本机预览不能发布。",
          source: "rules",
          offline: true,
          draft: safeDraft(),
        };
      }
    } else {
      localDraft.value = prepareLocalDraft();
      analysis.value = {
        text: ruleAdvice(report.value, budget.value),
        source: "rules",
        draft: localDraft.value,
      };
    }
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
function safeDraft() {
  try {
    return healthDraft(state, currentDay.value);
  } catch {
    return null;
  }
}
function prepareLocalDraft() {
  const d = safeDraft();
  if (!d) return null;
  d.required = [workspace.memberId];
  d.confirmations = [];
  return d;
}
function applyLocal() {
  if (!localDraft.value) return;
  try {
    confirmDraft(state, localDraft.value, workspace.memberId);
    applyDraft(state, localDraft.value);
    message.value = "已应用调整。";
    emit("applied", currentDay.value);
    analysis.value = null;
    localDraft.value = null;
  } catch (e) {
    error.value = e.message;
  }
}
async function publishAnalysis() {
  if (busy.value) return;
  if (!privateProposal.value) return;
  if (!(await ask("分享候选方案？", "分享后仍需每位成员本人确认才能应用。"))) return;
  busy.value = true;
  try {
    await api("publishProposal", {
      tripId: connection.trip.id,
      proposalId: privateProposal.value.id,
      confirmed: true,
    });
    await refreshOnline();
    onlineProposal.value = connection.trip.proposals.find(
      (p) => p.id === privateProposal.value.id,
    );
    message.value = "方案已分享，等待成员确认。";
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function confirmOnline() {
  if (!onlineProposal.value) return;
  if (!(await ask("确认方案？", "确认表示你同意以上候选变更。"))) return;
  busy.value = true;
  try {
    await api("confirmProposal", {
      tripId: connection.trip.id,
      proposalId: onlineProposal.value.id,
      confirmed: true,
    });
    await refreshOnline();
    onlineProposal.value = connection.trip.proposals.find(
      (p) => p.id === onlineProposal.value.id,
    );
    message.value = "已记录你的确认。";
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function applyOnline() {
  if (!onlineProposal.value) return;
  if (!(await ask("应用方案？", "将修改正式行程，可在之后撤销。"))) return;
  busy.value = true;
  try {
    await api("applyProposal", {
      tripId: connection.trip.id,
      proposalId: onlineProposal.value.id,
      confirmed: true,
    });
    await refreshOnline();
    emit("applied", onlineProposal.value.day ?? currentDay.value);
    onlineProposal.value = connection.trip.proposals.find(
      (p) => p.id === onlineProposal.value.id,
    );
    message.value = "方案已应用。";
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function undo() {
  if (!(await ask("撤销调整？", "将恢复最近一次方案应用前的行程。"))) return;
  busy.value = true;
  try {
    if (online.value) {
      await api("undoProposal", { tripId: connection.trip.id, confirmed: true });
      await refreshOnline();
    } else {
      currentDay.value = undoAdjustment(state);
    }
    message.value = "已撤销。";
    analysis.value = null;
    onlineProposal.value = null;
    emit("applied", currentDay.value);
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function publishSuggestion() {
  const text = feedbackText.value.trim();
  if (!text) return;
  if (!(await ask("发布建议？", "所有同行成员都会看到这段文字。"))) return;
  busy.value = true;
  error.value = "";
  message.value = "";
  try {
    if (online.value) {
      await api("publishSuggestion", {
        tripId: connection.trip.id,
        text,
        confirmed: true,
      });
      await refreshOnline();
    } else {
      state.proposals ||= [];
      state.proposals.push({
        id: uid(),
        text,
        source: "user",
        draft: null,
      });
    }
    feedbackText.value = "";
    message.value = "建议已发布，可在「我们」的建议列表中查看。";
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
onMounted(() => {
  if (online.value) {
    const existing = props.proposal;
    if (existing) {
      onlineProposal.value = existing;
      currentDay.value = existing.day ?? currentDay.value;
    }
  }
});
</script>
