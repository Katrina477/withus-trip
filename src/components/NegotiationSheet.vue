<template>
  <CloudPanel v-if="connection.active" @close="$emit('close')" />
  <ModalSheet
    v-if="!connection.active"
    :key="shared ? 'shared' : preview ? 'preview' : 'compose'"
    :title="shared ? '调整方案' : preview ? '分享前预览' : '调整建议'"
    @close="$emit('close')"
    ><view class="form">
      <template v-if="!preview && !shared"
        ><text class="muted">第 {{ day + 1 }} 天 · {{ state.destination }}</text
        ><view class="intent-list"
          ><button
            role="button"
            v-for="i in intents"
            :key="i.id"
            :class="['mode-option', { chosen: form.intent === i.id }]"
            @click="form.intent = i.id"
          >
            {{ i.label }}
          </button></view
        ><label v-if="form.intent === 'later'"
          >希望出发时间<input
            v-model="form.start"
            @blur="form.start = $event.detail.value"
            placeholder="09:00" /></label
        ><label
          >补充说明（可选）<textarea
            v-model="form.note"
            @blur="form.note = $event.detail.value"
            maxlength="500"
            placeholder="可以不填，也可以只写你的具体需求"
          /></label
        ><view class="setting-row"
          ><text>公开我的身份</text
          ><switch
            :checked="form.shareIdentity"
            @change="form.shareIdentity = $event.detail.value"
            color="#365644" /></view
        ><view class="setting-row"
          ><text>公开补充说明</text
          ><switch
            :checked="form.shareNote"
            @change="form.shareNote = $event.detail.value"
            color="#365644" /></view
        ><text class="notice"
          >默认只分享中立建议，原始说明不保存。本地模拟不提供后端隐私隔离，小团体仍可能推测身份。</text
        ><button role="button" class="primary" @click="generate">
          生成调整草稿
        </button></template
      >
      <template v-else
        ><text class="muted"
          >{{
            (shared || preview).author
              ? name((shared || preview).author)
              : "匿名"
          }}
          ·
          {{
            (shared || preview).day == null
              ? "未指定日期"
              : "第 " + ((shared || preview).day + 1) + " 天"
          }}
          · 规则生成</text
        ><text>{{ (shared || preview).text }}</text
        ><view v-if="(shared || preview).note" class="notice"
          >授权共享的说明：{{ (shared || preview).note }}</view
        >
        <template v-if="draft"
          ><text class="section-title">{{ draft.label }}</text
          ><text class="muted">{{
            draft.status === "pending"
              ? "原计划仍在使用，以下为候选变更。"
              : "以下为已处理方案的变更记录。"
          }}</text
          ><view
            v-for="c in draft.changes"
            :key="c.id"
            :class="['change-row', { unchanged: !c.changed }]"
            ><text class="change-title">{{ c.title }}</text
            ><template v-if="c.changed"
              ><text class="before">原：{{ c.before }}</text
              ><text class="after">改：{{ c.after }}</text></template
            ><text v-else class="muted">{{ c.before }} · 保持</text></view
          ><text class="notice"
            >已检查时间重叠及已填交通时间。实际开放时间、未知交通与步行距离未验证。{{
              lateNote
            }}</text
          ></template
        >
        <template v-if="!shared"
          ><button role="button" class="primary" @click="publish">
            确认分享并发起协商</button
          ><button role="button" class="secondary" @click="preview = null">
            返回修改
          </button></template
        >
        <template
          v-else-if="draft && draft.status === 'pending' && !draftProblem"
          ><MemberPicker /><text class="field-label"
            >确认范围：本旅行 {{ draft.required.length }} 位成员</text
          ><view class="confirmation-list"
            ><text v-for="id in draft.required" :key="id"
              >{{ name(id) }} ·
              {{ draft.confirmations.includes(id) ? "已确认" : "待确认" }}</text
            ></view
          ><button
            role="button"
            class="secondary"
            :disabled="draft.confirmations.includes(workspace.memberId)"
            @click="confirm"
          >
            以{{ currentMember.name }}身份确认</button
          ><button
            role="button"
            class="primary"
            :aria-disabled="!ready"
            :disabled="!ready"
            @click="apply"
          >
            应用已确认方案
          </button></template
        >
        <view v-else-if="draftProblem" class="form"
          ><text class="error">{{ draftProblem }}</text
          ><button role="button" class="secondary" @click="regenerate">
            重新生成草稿
          </button></view
        >
        <text v-else-if="draft" class="notice">{{
          draft.status === "applied"
            ? "已应用到行程，可撤销最近一次调整。"
            : "此方案已撤销，原计划已恢复。"
        }}</text>
        <button role="button" class="text-btn centered" @click="$emit('close')">
          {{
            draft?.status === "applied" ? "返回行程" : "保留原计划，暂不调整"
          }}
        </button></template
      >
      <text v-if="error" class="error">{{ error }}</text><text class="footnote"
        >本地模拟多人协作，确认不代表真实跨设备授权。</text
      >
    </view></ModalSheet
  >
</template>
<script setup>
import CloudPanel from "./CloudPanel.vue";
import { connection } from "../services/connection.js";
import { ref, computed, watch } from "vue";
import { state, workspace, currentMember, clone } from "../services/storage.js";
import {
  intents,
  createSuggestion,
  confirmDraft,
  applyDraft,
  validateDraft,
} from "../agent/Negotiation.js";
import ModalSheet from "./ModalSheet.vue";
import MemberPicker from "./MemberPicker.vue";
import { minutes } from "../utils/schedule.js";
const props = defineProps({ day: { default: 1 }, proposal: { default: null } });
const emit = defineEmits(["close", "applied"]);
const shared = ref(props.proposal),
  preview = ref(null),
  error = ref(""),
  form = ref({
    intent: "",
    start: "09:00",
    note: "",
    shareIdentity: false,
    shareNote: false,
  });
const draft = computed(() => (shared.value || preview.value)?.draft);
const draftProblem = computed(() => {
  if (!draft.value || draft.value.status !== "pending") return "";
  try {
    validateDraft(state, draft.value);
    return "";
  } catch (e) {
    return e.message;
  }
});
const ready = computed(() =>
  draft.value?.required.every((id) => draft.value.confirmations.includes(id)),
);
const lateNote = computed(() =>
  draft.value?.items.some((a) => minutes(a.end) > 1320)
    ? "调整后有活动晚于 22:00，请先核对。"
    : "",
);
const name = (id) => state.members.find((m) => m.id === id)?.name || "成员";
watch(
  () => workspace.memberId,
  () => {
    if (!shared.value) {
      form.value.note = "";
      preview.value = null;
      error.value = "";
    }
  },
);
function generate() {
  try {
    preview.value = createSuggestion(state, {
      ...form.value,
      day: props.day,
      memberId: workspace.memberId,
    });
    error.value = "";
  } catch (e) {
    error.value = e.message;
  }
}
function regenerate() {
  form.value.intent = shared.value?.intent || "later";
  form.value.start = draft.value?.items[0]?.start || "09:00";
  form.value.note = "";
  shared.value = null;
  preview.value = null;
  error.value = "";
}
function publish() {
  if (!preview.value) return;
  if (preview.value.draft) {
    try {
      validateDraft(state, preview.value.draft);
    } catch (e) {
      error.value = e.message;
      return;
    }
  }
  const p = clone(preview.value);
  state.proposals.push(p);
  shared.value = state.proposals[state.proposals.length - 1];
  form.value.note = "";
  preview.value = null;
}
function confirm() {
  try {
    confirmDraft(state, draft.value, workspace.memberId);
    error.value = "";
  } catch (e) {
    error.value = e.message;
  }
}
function apply() {
  try {
    applyDraft(state, draft.value);
    error.value = "";
    emit("applied", draft.value.day);
    uni.showToast({ title: "已更新行程，无时间冲突", icon: "none" });
  } catch (e) {
    error.value = e.message;
  }
}
</script>
