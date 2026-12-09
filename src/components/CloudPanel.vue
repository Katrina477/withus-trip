<template>
  <ModalSheet title="联网协作" @close="$emit('close')">
    <view class="form">
      <text class="notice">{{
        connection.active
          ? "联网模式 · 独立账号与服务端数据"
          : "本地演示仍保留；登录并进入旅行后切换联网模式。"
      }}</text>
      <text v-if="error" class="error">{{ error }}</text>
      <text v-if="message" class="notice">{{ message }}</text>
      <text v-if="connection.restoring" class="notice">正在恢复登录…</text>
      <view v-if="connection.error" class="error"
        >{{ connection.error
        }}<button role="button" class="text-btn" @click="restoreSession">
          重试恢复
        </button></view
      >
      <template v-if="!connection.user && !connection.restoring">
        <text class="section-title">账号登录</text>
        <label
          >服务地址<input
            v-model="endpoint"
            placeholder="https://…/api 或 unicloud"
        /></label>
        <label>邮箱<input v-model="email" placeholder="你的测试邮箱" /></label>
        <label
          >密码<input
            v-model="password"
            password
            maxlength="128"
            placeholder="至少 10 位，不使用真实常用密码"
        /></label>
        <label>昵称（注册时填写）<input v-model="name" maxlength="30" /></label>
        <button
          role="button"
          class="primary"
          :disabled="busy"
          :aria-disabled="busy"
          @click="authenticate('login')"
        >
          登录
        </button>
        <button
          role="button"
          class="secondary"
          :disabled="busy"
          :aria-disabled="busy"
          @click="authenticate('register')"
        >
          注册测试账号
        </button>
      </template>
      <template v-else-if="connection.user">
        <text>当前账号：{{ connection.user.name }}（不能模拟切换他人）</text>
        <template v-if="connection.active">
          <text class="section-title">{{ connection.trip.name }}</text>
          <text class="muted" aria-live="polite"
            >版本 {{ connection.trip.version }} ·
            {{ pendingChanges ? "有未提交修改" : "已同步"
            }}<text v-if="connection.lastSyncedAt">
              · 最近同步 {{ syncTime }}</text
            ></text
          >
          <button role="button" class="secondary" @click="copyInvite">
            复制邀请码 {{ connection.trip.inviteCode }}
          </button>
          <view class="form-columns">
            <button
              role="button"
              class="primary"
              :disabled="busy || !pendingChanges"
              :aria-disabled="busy || !pendingChanges"
              @click="save"
            >
              {{ busy && operation === "保存" ? "保存中…" : "确认提交修改" }}
            </button>
            <button
              role="button"
              class="secondary"
              :disabled="busy"
              :aria-disabled="busy"
              @click="refresh"
            >
              刷新旅行
            </button>
          </view>
          <button
            v-if="saveFailed && !busy"
            role="button"
            class="secondary"
            @click="save"
          >
            重试保存
          </button>
          <text class="notice"
            >编辑后确认提交，其他成员刷新获取更新。未提交内容刷新后会丢失。</text
          >
          <label
            >添加共享任务<input
              v-model="taskTitle"
              maxlength="60"
              placeholder="例如：确认返程车次"
          /></label>
          <button role="button" class="secondary" @click="addTask">
            添加到待提交修改
          </button>
          <text class="section-title">私密需求与建议</text>
          <text class="muted"
            >{{
              connection.trip.members.length === 2
                ? "原文仅本人可查询；双人同行可推测来源，请确认内容后再分享。"
                : "原文仅本人可查询；小团体中的匿名提案仍可能被推测身份。"
            }}
            未配置模型时使用规则分析。</text
          >
          <label
            >私密意见<textarea
              v-model="feedback"
              maxlength="500"
              placeholder="写下希望如何调整；不会自动公开"
            />
          </label>
          <button
            role="button"
            class="secondary"
            :disabled="busy"
            :aria-disabled="busy"
            @click="submitFeedback"
          >
            确认提交私密意见并生成预览
          </button>
          <view v-if="privatePreview" class="notice">
            <label
              >分享提案（可编辑）<textarea
                v-model="proposalText"
                @blur="proposalText = $event.detail.value"
                maxlength="500"
              />
            </label>
            <text class="muted"
              >来源：{{ source(privatePreview.source) }} · 尚未公开</text
            >
            <button
              role="button"
              class="primary"
              :disabled="busy || privatePreview.offline"
              :aria-disabled="busy || privatePreview.offline"
              @click="publishFeedback"
            >
              {{
                connection.trip.members.length === 2
                  ? "确认分享提案"
                  : "确认发布匿名提案"
              }}
            </button>
            <button
              role="button"
              class="text-btn"
              :disabled="busy"
              @click="
                privatePreview = null;
                proposalText = '';
              "
            >
              取消分享
            </button>
          </view>
          <view class="chips"
            ><button
              role="button"
              v-for="(_, i) in connection.trip.itinerary"
              :key="i"
              :class="{ chosen: day === i }"
              @click="day = i"
            >
              第 {{ i + 1 }} 天
            </button></view
          >
          <button
            role="button"
            class="secondary"
            :disabled="busy"
            :aria-disabled="busy"
            @click="analyze"
          >
            确认分析当前行程
          </button>
          <view v-if="analysis" class="form">
            <view
              v-for="(finding, i) in analysis.report?.findings || []"
              :key="i"
              class="issue"
            >
              <text
                >{{
                  finding.type === "transport"
                    ? "交通缺口"
                    : finding.type === "conflict"
                      ? "时间冲突"
                      : "节奏建议"
                }}：{{ finding.message }}</text
              >
            </view>
            <text class="muted"
              >可执行草稿由规则引擎生成并校验；模型仅提供文字分析。</text
            >
            <text>{{ analysis.text }}</text><text class="muted"
              >来源：{{ source(analysis.source) }} · 仅为待确认建议</text
            >
            <view
              v-for="change in analysis.draft?.changes || []"
              :key="change.id"
              class="change-row"
              ><text>{{ change.title }}</text
              ><text>原：{{ change.before }}</text
              ><text>改：{{ change.after }}</text></view
            >
            <button
              role="button"
              class="primary"
              :disabled="busy || analysis.offline"
              :aria-disabled="busy || analysis.offline"
              @click="publishAnalysis"
            >
              确认分享分析提案
            </button>
          </view>
          <view
            v-for="p in connection.trip.proposals"
            :key="p.id"
            class="proposal-row"
          >
            <text>{{ p.text }}</text><text class="muted"
              >{{ source(p.source) }} · {{ p.draft?.status || "已公开" }}</text
            >
            <template v-if="p.draft">
              <view
                v-for="change in p.draft.changes || []"
                :key="change.id"
                class="change-row"
                ><text>{{ change.title }}</text
                ><text>原：{{ change.before }}</text
                ><text>改：{{ change.after }}</text></view
              >
              <text class="muted"
                >已确认 {{ p.draft.confirmations.length }} /
                {{ p.draft.required.length }} 人</text
              >
              <button
                v-if="p.draft.status === 'pending'"
                role="button"
                class="secondary"
                :disabled="busy"
                :aria-disabled="busy"
                @click="proposalAction('confirmProposal', p)"
              >
                以本人身份确认方案
              </button>
              <button
                v-if="p.draft.status === 'pending'"
                role="button"
                class="primary"
                :disabled="
                  busy ||
                  !p.draft.required.every((id) =>
                    p.draft.confirmations.includes(id),
                  )
                "
                :aria-disabled="
                  busy ||
                  !p.draft.required.every((id) =>
                    p.draft.confirmations.includes(id),
                  )
                "
                @click="proposalAction('applyProposal', p)"
              >
                确认应用已获同意的方案
              </button>
            </template>
          </view>
          <button
            v-if="connection.trip.undo"
            role="button"
            class="secondary"
            :disabled="busy"
            :aria-disabled="busy"
            @click="undo"
          >
            撤销最近一次云端调整
          </button>
          <button
            v-if="
              connection.trip.classroom &&
              connection.trip.creatorId === connection.user.id
            "
            role="button"
            class="text-btn"
            :disabled="busy"
            @click="resetClassroom"
          >
            恢复课堂示例
          </button>
        </template>
        <text class="section-title">我的旅行</text>
        <button
          role="button"
          class="secondary"
          :disabled="busy"
          :aria-disabled="busy"
          @click="loadTrips"
        >
          查询我的旅行
        </button>
        <button
          role="button"
          v-for="t in trips"
          :key="t.id"
          class="trip-option"
          @click="openTrip(t.id)"
        >
          {{ t.name }} · 进入
        </button>
        <label
          >邀请码<input
            ref="inviteInput"
            v-model="invite"
            @input="invite = $event.detail.value"
            @blur="invite = $event.detail.value"
            maxlength="64"
        /></label>
        <button
          role="button"
          class="secondary"
          :disabled="busy"
          :aria-disabled="busy"
          @click="join"
        >
          通过邀请码加入
        </button>
        <text class="section-title">创建空白旅行</text>
        <button
          role="button"
          class="secondary"
          :disabled="busy"
          @click="createClassroom"
        >
          创建厦门课堂旅行
        </button>
        <label>旅行名称<input v-model="form.name" maxlength="40" /></label>
        <label>目的地<input v-model="form.destination" maxlength="30" /></label>
        <label
          >开始日期<input v-model="form.startDate" placeholder="YYYY-MM-DD"
        /></label>
        <label
          >结束日期<input v-model="form.endDate" placeholder="YYYY-MM-DD"
        /></label>
        <label>预算（元）<input v-model="form.budget" type="digit" /></label>
        <button
          role="button"
          class="primary"
          :disabled="busy"
          :aria-disabled="busy"
          @click="create"
        >
          创建联网旅行
        </button>
        <button role="button" class="secondary" @click="demo">
          返回本地演示
        </button>
        <button role="button" class="text-btn" @click="logout">退出账号</button>
      </template>
    </view>
  </ModalSheet>
</template>
<script setup>
import { ref, computed } from "vue";
import ModalSheet from "./ModalSheet.vue";
import {
  connection,
  api,
  pendingChanges,
  syncChanges,
  refreshOnline,
  ask,
  restoreSession,
  changeSession,
} from "../services/connection.js";
import { enterOnline, leaveOnline, uid } from "../services/storage.js";
import { MockProvider } from "../agent/ModelProvider.js";
import { analyzeSchedule } from "../utils/schedule.js";
import { healthDraft } from "../agent/Negotiation.js";
import { toCents } from "../utils/money.js";
defineEmits(["close"]);
const endpoint = ref(connection.endpoint),
  email = ref(""),
  password = ref(""),
  name = ref(""),
  invite = ref(""),
  trips = ref([]),
  busy = ref(false),
  error = ref(""),
  message = ref(""),
  feedback = ref(""),
  privatePreview = ref(null),
  analysis = ref(null),
  day = ref(0),
  taskTitle = ref("");
const today = new Date().toISOString().slice(0, 10);
const form = ref({
  name: "",
  destination: "",
  startDate: today,
  endDate: today,
  budget: "2400",
});
const source = (s) =>
  s === "model" ? "真实模型 AI 辅助分析" : "确定性规则（未使用模型或已回退）";
const inviteInput = ref(null),
  operation = ref(""),
  saveFailed = ref(false),
  proposalText = ref("");
const syncTime = computed(() =>
  connection.lastSyncedAt
    ? new Date(connection.lastSyncedAt).toLocaleTimeString("zh-CN", {
        hour12: false,
      })
    : "",
);
async function run(fn, label = "") {
  if (busy.value) return;
  busy.value = true;
  operation.value = label;
  error.value = "";
  message.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = e.message;
    if (label === "保存")
      saveFailed.value = e.code !== "CONFLICT" && e.code !== "AUTH";
  } finally {
    busy.value = false;
    operation.value = "";
  }
}
async function canReplace() {
  return (
    !pendingChanges.value ||
    (await ask(
      "放弃未提交修改？",
      "当前未提交内容会被丢弃，服务器数据不会受影响。",
    ))
  );
}
function cleanPreview() {
  privatePreview.value = null;
  analysis.value = null;
  feedback.value = "";
  day.value = 0;
  proposalText.value = "";
}
async function authenticate(action) {
  await run(async () => {
    connection.endpoint = endpoint.value.trim();
    const r = await api(action, {
      email: email.value.trim(),
      password: password.value,
      name: name.value.trim(),
    });
    changeSession();
    connection.token = r.token || "";
    connection.user = r.user;
    password.value = "";
    trips.value = await api("listTrips");
  });
}
async function loadTrips() {
  await run(async () => {
    trips.value = await api("listTrips");
  });
}
async function openTrip(id) {
  if (!(await canReplace())) return;
  await run(async () => {
    enterOnline(await api("getTrip", { tripId: id }));
    cleanPreview();
  });
}
async function create() {
  if (!(await canReplace())) return;
  await run(async () => {
    enterOnline(
      await api("createTrip", {
        form: { ...form.value, budget: toCents(form.value.budget) },
      }),
    );
    cleanPreview();
  });
}
async function createClassroom() {
  if (busy.value) return;
  await run(async () => {
    if (!(await canReplace())) return;
    enterOnline(await api("createDemoTrip"));
    cleanPreview();
    message.value = "课堂旅行已创建；账本为空，费用请现场录入。";
  });
}
async function resetClassroom() {
  if (busy.value) return;
  await run(async () => {
    if (
      !(await ask(
        "恢复课堂示例？",
        "保留成员和邀请码；还原课堂行程、收藏和任务，清空账单及公开提案。仅影响这次课堂旅行。",
      ))
    )
      return;
    enterOnline(
      await api("resetClassroom", {
        tripId: connection.trip.id,
        version: connection.trip.version,
        confirmed: true,
      }),
    );
    cleanPreview();
    message.value = "课堂示例已恢复，其他成员请刷新。";
  });
}
async function join() {
  if (busy.value) return;
  let code = invite.value;
  // #ifdef H5
  code = inviteInput.value?.$el?.querySelector("input")?.value ?? code;
  // #endif
  code = code.trim().toUpperCase();
  if (!/^[A-F0-9]{36}$/.test(code)) {
    error.value = "邀请码无效";
    return;
  }
  await run(async () => {
    if (!(await canReplace())) return;
    enterOnline(await api("joinTrip", { code }));
    cleanPreview();
  });
}
async function save() {
  if (busy.value) return;
  await run(async () => {
    if (
      !(await ask(
        "提交共享修改？",
        "将当前收藏、行程、账单和任务修改提交给旅行成员。",
      ))
    )
      return;
    saveFailed.value = false;
    await syncChanges();
    message.value = "已保存到服务器";
  }, "保存");
}
async function refresh() {
  if (!(await canReplace())) return;
  await run(async () => {
    await refreshOnline();
    saveFailed.value = false;
    cleanPreview();
    message.value = "已获取最新版本";
  });
}
function copyInvite() {
  uni.setClipboardData({ data: connection.trip.inviteCode });
}
function addTask() {
  if (!taskTitle.value.trim()) {
    error.value = "请填写任务名称";
    return;
  }
  connection.trip.tasks.push({
    id: uid(),
    title: taskTitle.value.trim(),
    owner: "",
    done: false,
  });
  taskTitle.value = "";
  message.value = "任务已加入待提交修改";
}
function requireClean() {
  if (pendingChanges.value)
    throw Error("请先提交或刷新当前修改，再生成或确认方案。");
}
async function submitFeedback() {
  await run(async () => {
    requireClean();
    if (!feedback.value.trim()) throw Error("请填写私密意见");
    try {
      privatePreview.value = await api("submitFeedback", {
        tripId: connection.trip.id,
        text: feedback.value,
        day: day.value,
      });
    } catch (e) {
      if (e.code) throw e;
      privatePreview.value = {
        id: null,
        proposal: await new MockProvider().createProposal(feedback.value),
        source: "rules",
        offline: true,
      };
      message.value =
        "未获得服务端确认，已生成本机规则预览；恢复连接后请重新提交。此预览不能公开。";
    }
    proposalText.value =
      privatePreview.value.proposal?.text || privatePreview.value.proposal;
    feedback.value = "";
  });
}
async function publishFeedback() {
  if (privatePreview.value?.offline) return;
  if (!(await ask("公开匿名提案？", "只分享预览中的提案，不分享私密原文。")))
    return;
  await run(async () => {
    requireClean();
    if (!proposalText.value.trim()) throw Error("请填写要分享的提案");
    await api("publishFeedback", {
      feedbackId: privatePreview.value.id,
      text: proposalText.value.trim(),
      confirmed: true,
    });
    await refreshOnline();
    privatePreview.value = null;
  });
}
async function analyze() {
  await run(async () => {
    requireClean();
    try {
      analysis.value = await api("analyze", {
        tripId: connection.trip.id,
        day: day.value,
      });
    } catch (e) {
      if (e.code) throw e;
      const report = analyzeSchedule(connection.trip.itinerary[day.value]);
      let draft = null;
      try {
        draft = healthDraft(connection.trip, day.value);
      } catch {}
      analysis.value = {
        text:
          "服务暂不可用，已在本机按规则检查：" +
          report.issues
            .map((i) => i.title || i.message || String(i))
            .join("；") +
          "。恢复连接后请重新分析，离线草稿不能公开或应用。",
        source: "rules",
        draft,
        offline: true,
      };
    }
  });
}
async function publishAnalysis() {
  if (analysis.value?.offline) return;
  if (
    !(await ask("分享候选方案？", "分享后仍需所有真实成员逐一确认，才可应用。"))
  )
    return;
  await run(async () => {
    requireClean();
    await api("publishProposal", {
      tripId: connection.trip.id,
      proposalId: analysis.value.id,
      confirmed: true,
    });
    await refreshOnline();
    analysis.value = null;
  });
}
async function proposalAction(action, p) {
  if (
    !(await ask(
      "确认此操作？",
      action === "applyProposal"
        ? "应用方案将修改正式行程。"
        : "确认你同意上方展示的候选变更。",
    ))
  )
    return;
  await run(async () => {
    requireClean();
    await api(action, {
      tripId: connection.trip.id,
      proposalId: p.id,
      confirmed: true,
    });
    await refreshOnline();
  });
}
async function undo() {
  if (
    !(await ask(
      "撤销云端调整？",
      "恢复最近一次方案应用前的行程；存在后续修改时服务器将拒绝撤销。",
    ))
  )
    return;
  await run(async () => {
    requireClean();
    await api("undoProposal", { tripId: connection.trip.id, confirmed: true });
    await refreshOnline();
  });
}
async function demo() {
  if (!(await canReplace())) return;
  leaveOnline();
  cleanPreview();
}
async function logout() {
  if (!(await canReplace())) return;
  await run(async () => {
    await api("logout");
    changeSession();
    leaveOnline();
    connection.token = "";
    connection.user = null;
    trips.value = [];
    cleanPreview();
  });
}
</script>
