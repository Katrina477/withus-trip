<template>
  <view v-if="timelineDay < 0" class="desk">
    <button class="write" @click="compose">
      旅行助手 <text>↗</text>
    </button>
  </view>
  <view v-else class="plan-help">
    <view class="section-head">
      <button class="text-btn" @click="compose">
        {{ result ? "补充想法" : "帮我安排" }} ↗
      </button>
      <button class="text-btn" v-if="result" @click="show('reason')">
        建议依据
      </button>
    </view>
    <text
      v-if="
        result &&
        !stale &&
        inRange &&
        !candidates.length &&
        !result.days[timelineDay - result.day].length
      "
      class="muted"
      >{{ result.tips[0] }}</text
    >
    <text v-if="stale && result && inRange" class="muted"
      >安排有变，建议可重新生成</text
    >
  </view>
  <text v-if="storageError" class="error">{{ storageError }}</text>
  <text v-if="!panel && error" class="error">{{ error }}</text>
  <ModalSheet
    v-if="panel === 'input'"
    :title="state.destination + ' · 旅行助手'"
    @close="closeInput"
  >
    <view class="form">
      <textarea
        v-model="sentence"
        maxlength="1800"
        :disabled="busy"
        placeholder="说说想法、贴攻略，或记一笔开销"
      />
      <template v-if="bill">
        <text
          >{{ bill.title }} ·
          {{ bill.value ? "¥" + bill.value : "待填写金额" }}</text
        >
        <button class="primary" @click="toWallet">核对账单 →</button>
      </template>
      <template v-else-if="intent === 'health'">
        <button class="primary" @click="health">
          检查第 {{ focusDay + 1 }} 天行程
        </button>
      </template>
      <template v-else-if="intent === 'tickets'">
        <button class="primary" @click="openTickets(false, true)">
          查看票务信息
        </button>
      </template>
      <!-- #ifdef MP-WEIXIN -->
      <button
        v-else-if="intent === 'reminder'"
        class="primary"
        @click="setTicket"
      >
        核对订票提醒
      </button>
      <!-- #endif -->
      <template v-if="planning">
        <view v-if="ranges.length > 1" class="chips"
          ><button
            v-for="range in ranges"
            :key="range.day"
            :class="{ chosen: day === range.day }"
            :disabled="busy"
            @click="day = range.day"
          >
            {{ range.label }}
          </button></view
        >
        <template v-if="options">
          <label
            >我的要求<input
              v-model="priority"
              maxlength="240"
              :disabled="busy"
              placeholder="优先于攻略，例如不早起"
          /></label>
          <button
            class="text-btn"
            :disabled="busy"
            @click="discover = !discover"
          >
            {{ discover ? "✓" : "＋" }} 检索 Travel Stack Exchange 高票讨论
          </button>
        </template>

        <text class="muted"
          >确认后将输入、本机想法、行程和预算摘要发给模型{{
            discover ? "，按目的地搜公开问答" : ""
          }}。</text
        >
        <button class="primary" :disabled="busy" @click="submitPlan">
          {{ busy ? "正在安排…" : result ? "更新行程建议" : "帮我安排" }}
        </button>
      </template>
      <button
        v-if="sentence.trim() && !bill"
        class="text-btn"
        :disabled="busy"
        @click="remember(false)"
      >
        {{ editing >= 0 ? "保存修改" : "只记下想法" }}
      </button>
      <view class="tools">
        <button v-if="planning" class="text-btn" :disabled="busy" @click="options = !options">{{ options ? '收起偏好' : '偏好与检索' }}</button>
        <button class="text-btn" :disabled="busy" @click="show('notes')">
          我的想法{{ lines.length ? " · " + lines.length : "" }}
        </button>
        <button
          v-if="result && timelineDay < 0"
          class="text-btn"
          :disabled="busy"
          @click="viewDay(result.day)"
        >
          查看行程
        </button>
        <button
          class="text-btn"
          :disabled="busy"
          @click="openTickets(false, true)"
        >
          票务与提醒
        </button>
      </view>
      <text class="muted" v-if="!connection.active"
        >本机可记录想法和账单，联网旅行可生成 AI 建议。</text
      >
      <text v-if="error" class="error">{{ error }}</text>
    </view>
  </ModalSheet>
  <AgentSheet
    v-if="panel === 'health'"
    :day="focusDay"
    initial-tab="health"
    @applied="viewDay"
    @close="panel = ''"
  />
  <ModalSheet v-if="panel === 'notes'" title="我的想法" @close="panel = ''">
    <view class="form">
      <text class="muted">仅存本机 · {{ state.destination }}</text>
      <input
        v-if="lines.length > 1"
        placeholder="查找想法或出处"
        v-model="query"
      />
      <view v-for="line in filtered" :key="line.i" class="guide-place">
        <text class="muted">{{ line.type }}</text><text selectable>{{
          line.text
        }}</text>
        <view class="chips"
          ><button @click="revise(line.i)">编辑</button
          ><button @click="drop(line.i)">移除</button></view
        >
      </view>
      <text v-if="!filtered.length">{{
        lines.length
          ? "没有找到相关内容"
          : "把想吃的、想去的和纠结的事记在这里。"
      }}</text>
      <button class="secondary" @click="show('input')">＋ 记下想法</button>
      <button v-if="connection.active" class="primary" @click="plan">
        用这些想法安排
      </button>
      <text v-else class="muted">联网旅行中可用 AI 规划</text>
    </view>
  </ModalSheet>
  <ModalSheet
    v-if="panel === 'tickets'"
    title="票务与提醒"
    @close="panel = returnPanel"
  >
    <view class="form">
      <view class="chips">
        <button :class="{ chosen: kind === 'ferry' }" @click="kind = 'ferry'">
          鼓浪屿船票
        </button>
        <button :class="{ chosen: kind === 'rail' }" @click="kind = 'rail'">
          国内火车票
        </button>
        <button :class="{ chosen: kind === 'other' }" @click="kind = 'other'">
          其他预约
        </button>
      </view>
      <template v-if="kind === 'ferry'">
        <text class="section-title">东渡客运码头 → 鼓浪屿</text>
        <picker
          mode="date"
          :value="sailDate"
          @change="sailDate = $event.detail.value"
          ><view class="pick-value">乘船日期　{{ sailDate }} ⌄</view></picker
        >
        <text
          >微信搜「屿见厦门」→ 鼓浪屿船票 →
          游客购票。余票、停航和实际班次请在购票页核实。</text
        >
        <button
          class="primary"
          v-if="connection.active"
          :disabled="busy"
          @click="fetchBoats"
        >
          {{ busy ? "读取官网中…" : "查询官网参考班次与票价" }}
        </button>
        <text v-else>登录并进入联网旅行，可查看官网参考班次。</text>
        <text v-if="error" class="error">{{ error }}</text>
        <template v-if="boats">
          <text class="muted"
            >厦门轮渡官网 · {{ checkedAt }} 读取 · 非指定日余票</text
          >
          <text v-if="saleDate"
            >按网络购票问答估算，{{ saleDate }}
            {{ saleTime }}（北京时间）开售，节假日请核对公告。</text
          >
          <view class="guide-place" v-for="r in boats.routes" :key="r.port">
            <text class="section-title"
              >东渡 ⇄ {{ r.port }} · 约 {{ r.minutes }} 分钟</text
            >
            <text>参考票价　{{ r.fare }}</text>
            <text>去程　{{ r.out[0] }} — {{ r.out[r.out.length - 1] }}</text>
            <text>返程　{{ r.back[0] }} — {{ r.back[r.back.length - 1] }}</text>
            <text v-if="arrival">{{ connectionHint(r) }}</text>
            <button
              class="text-btn"
              @click="expandedPort = expandedPort === r.port ? '' : r.port"
            >
              {{ expandedPort === r.port ? "收起" : "全部参考班次" }}
            </button>
            <template v-if="expandedPort === r.port"
              ><text>去程　{{ r.out.join("　") }}</text
              ><text>返程　{{ r.back.join("　") }}</text></template
            >
            <button class="text-btn" @click="copyLink(r.url)">
              复制航线原文链接
            </button>
          </view>
          <text v-if="boats.routes.length !== 2"
            >部分班次未能核实，请查看官方渠道。</text
          >
        </template>
        <button
          class="text-btn"
          @click="
            copyLink('https://www.xmferry.com/wybm/wshlk/wlgpp/index.htm')
          "
        >
          复制厦门轮渡购票问答链接
        </button>
      </template>
      <template v-else-if="kind === 'rail'">
        <text
          >在铁路 12306
          选择出发站、到达站与乘车日查余票。起售时间需按出发站核对。</text
        >
        <button
          class="secondary"
          @click="copyLink('https://kyfw.12306.cn/index/')"
        >
          复制铁路 12306 官网链接
        </button>
      </template>
      <text v-else
        >请在景区或承运方官方渠道确认预约日期、放票时间和证件要求。</text
      >
      <!-- #ifdef MP-WEIXIN -->
      <button class="secondary" @click="prepareReminder">
        设置手机日历提醒
      </button>
      <!-- #endif -->
    </view>
  </ModalSheet>
  <!-- #ifdef MP-WEIXIN -->
  <ModalSheet v-if="panel === 'calendar'" title="订票提醒" @close="panel = ''">
    <view class="form">
      <label
        >事项<input v-model="subject" maxlength="60" placeholder="要抢哪张票？"
      /></label>
      <button class="text-btn" @click="openTickets()">查船票与购票渠道</button>
      <text>开售时间 · 手机当地时间</text>
      <view class="chips">
        <picker mode="date" :value="date" @change="date = $event.detail.value"
          ><view class="pick-value">{{ date || "选择日期" }} ⌄</view></picker
        >
        <picker mode="time" :value="time" @change="time = $event.detail.value"
          ><view class="pick-value">{{ time || "选择时间" }} ⌄</view></picker
        >
      </view>
      <view class="chips"
        ><button
          v-for="n in [0, 10, 30, 60]"
          :key="n"
          :class="{ chosen: lead === n }"
          @click="lead = n"
        >
          {{ n ? "提前" + n + "分钟" : "准时" }}
        </button></view
      >
      <button :disabled="busy" class="primary" @click="addEvent">
        添加到手机日历
      </button>
      <text v-if="error" class="error">{{ error }}</text>
    </view>
  </ModalSheet>
  <!-- #endif -->
  <ModalSheet
    v-if="panel === 'reason' && result"
    title="为什么这样安排"
    @close="panel = ''"
  >
    <view class="form">
      <text v-if="result.priority">我的要求 · {{ result.priority }}</text>
      <text v-for="(t, i) in result.tips" :key="i">{{ t }}</text>
      <text v-for="(n, i) in result.notes" :key="'n' + i">{{ n }}</text>
      <text class="muted"
        >建议预留至少 15 分钟衔接，实际路程与开放时间请核实。</text
      >
      <button v-if="hasIsland" class="secondary" @click="openTickets(true)">
        查鼓浪屿船票与衔接
      </button>
      <template v-if="result.research">
        <text class="muted" v-if="result.research.status !== 'ok'"
          >{{
            result.research.status === "empty"
              ? "未找到匹配的高票讨论"
              : "公开讨论检索暂不可用"
          }}，本次使用旅行资料与模型知识。</text
        >
        <template v-else>
          <text class="section-title">检索到的旅行讨论</text>
          <text class="muted"
            >Travel Stack Exchange · 相关问答按社区净票数排序，仅供参考。</text
          >
          <view
            v-for="(p, i) in result.research.items"
            :key="p.url"
            class="guide-place"
          >
            <text>[{{ i + 1 }}] {{ p.title }}</text>
            <text class="muted">提问 {{ p.asker }} · {{ p.score }} 票</text>
            <text class="muted"
              >{{ p.year }} · {{ p.author }} 回答 · {{ p.answerScore }} 票 ·
              {{ p.license }}</text
            >
            <button class="text-btn" @click="copyLink(p.url)">
              复制原帖链接
            </button>
          </view>
        </template>
      </template>
      <text v-if="error" class="error">{{ error }}</text>
    </view>
  </ModalSheet>
</template>
<script setup>
import AgentSheet from "./AgentSheet.vue";
import { today } from "../services/tripClock.js";
import {
  assistantIntent,
  focusIndex,
  swapSuggestion,
} from "../utils/assistant.js";
import { computed, ref, watch } from "vue";
import {
  mergeGuide,
  draftBill,
  mergeIdeas,
  contextKey,
  calendarEvent,
} from "../utils/assistant.js";
import {
  workspace,
  state,
  uid,
  activeMemberList,
} from "../services/storage.js";
import {
  api,
  ask,
  connection,
  flushPending,
  installTrip,
  pendingChanges,
} from "../services/connection.js";
import { validateActivity } from "../utils/schedule.js";
import ModalSheet from "./ModalSheet.vue";
const busy = ref(false),
  error = ref(""),
  result = ref(null),
  selected = ref([]),
  priority = ref(""),
  preference = ref(""),
  day = ref(0);
const tripId = state.id,
  epoch = connection.sessionEpoch;
const props = defineProps({ timelineDay: { type: Number, default: -1 } });
const emit = defineEmits(["bill", "navigate", "suggestions"]);
const options = ref(false);
const intent = computed(() => assistantIntent(sentence.value));
const planning = computed(() => {
  if (
    !connection.active ||
    bill.value ||
    ["health", "tickets"].includes(intent.value)
  )
    return false;
  // #ifdef MP-WEIXIN
  if (intent.value === "reminder") return false;
  // #endif
  return true;
});
const focusDay = computed(() =>
  focusIndex(
    sentence.value,
    state.startDate,
    state.itinerary?.length || 0,
    today.value,
    props.timelineDay,
  ),
);
function compose() {
  if (busy.value) return;
  editing.value = -1;
  sentence.value = "";
  options.value = !!priority.value;
  day.value = Math.floor(focusDay.value / 3) * 3;
  show("input");
}
function closeInput() {
  if (busy.value) return;
  sentence.value = "";
  editing.value = -1;
  restore();
  panel.value = "";
}
function health() {
  panel.value = "health";
}
function submitPlan() {
  const next = mergeIdeas(preference.value, sentence.value);
  if (next.length > 1800) {
    error.value = "想法共限 1800 字，请先精简我的想法";
    return;
  }
  if (next !== preference.value) context.value = "";
  preference.value = next;
  generate();
}
function viewDay(d) {
  panel.value = "";
  emit("navigate", d);
}
const panel = ref(""),
  sentence = ref(""),
  query = ref(""),
  storageError = ref(""),
  context = ref(""),
  previous = ref(null);
const subject = ref(""),
  date = ref(""),
  time = ref(""),
  lead = ref(10);
const owner = workspace.memberId;
const cacheKey = () =>
  "withus.assistant.1." +
  JSON.stringify([
    connection.active,
    owner,
    tripId,
    state.destination,
    state.startDate,
    state.endDate,
  ]);
const bill = computed(() =>
  draftBill(sentence.value, activeMemberList.value, owner),
);
const discover = ref(true),
  boats = ref(null),
  kind = ref("other"),
  sailDate = ref(""),
  returnPanel = ref(""),
  expandedPort = ref("");
const island = /鼓浪屿|三丘田|内厝澳|Gulangyu/i;
const hasIsland = computed(() =>
  island.test(
    [
      state.destination,
      preference.value,
      ...groups.value.flatMap((g) => g.places.map((p) => p.title)),
      ...state.itinerary.flat().map((p) => p.title),
    ].join(" "),
  ),
);
function openTickets(fromGuide = false, fromInput = false) {
  returnPanel.value = fromInput
    ? "input"
    : fromGuide
      ? panel.value === "reason"
        ? "reason"
        : ""
      : "calendar";
  kind.value = /高铁|火车/.test(sentence.value)
    ? false
    : fromGuide ||
        hasIsland.value ||
        /厦门|Xiamen/i.test(state.destination) ||
        /船票|轮渡/.test(sentence.value)
      ? "ferry"
      : "other";
  if (/高铁|火车/.test(sentence.value)) kind.value = "rail";
  let i = state.itinerary.findIndex((day) =>
    day.some((a) => island.test(a.title)),
  );
  if (i < 0)
    i =
      groups.value.find((g) => g.places.some((a) => island.test(a.title)))
        ?.day ?? 0;
  sailDate.value = new Date(
    Date.parse(state.startDate + "T00:00:00Z") + i * 86400000,
  )
    .toISOString()
    .slice(0, 10);
  expandedPort.value = "";
  show("tickets");
}
const arrival = computed(() => {
  const i =
    (Date.parse(sailDate.value + "T00:00:00Z") -
      Date.parse(state.startDate + "T00:00:00Z")) /
    86400000;
  return [
    ...(state.itinerary[i] || []),
    ...(groups.value.find((g) => g.day === i)?.places || []),
  ].find((a) => island.test(a.title))?.start;
});
function connectionHint(r) {
  const n = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const selected = r.out
    .filter((t) => n(t) + r.minutes + 30 <= n(arrival.value))
    .pop();
  return selected
    ? "按 " +
        arrival.value +
        " 上岛活动，建议查 " +
        selected +
        " 或更早的船，含下船后 30 分钟缓冲。另留到码头和检票时间。"
    : "按 " +
        arrival.value +
        " 开始，若预留 30 分钟下船缓冲，参考班次不够早，建议推迟。";
}
const checkedAt = computed(() =>
  boats.value
    ? new Date(boats.value.checked + 28800000)
        .toISOString()
        .slice(0, 16)
        .replace("T", " ") + " 北京时间"
    : "",
);
const saleDate = computed(() =>
  boats.value?.sale
    ? new Date(
        Date.parse(sailDate.value + "T00:00:00Z") -
          (boats.value.sale.days - 1) * 86400000,
      )
        .toISOString()
        .slice(0, 10)
    : "",
);
const saleTime = computed(() =>
  boats.value?.sale
    ? String(boats.value.sale.hour).padStart(2, "0") + ":00"
    : "",
);
function prepareReminder() {
  subject.value =
    kind.value === "ferry"
      ? "鼓浪屿船票 · " + sailDate.value
      : kind.value === "rail"
        ? "火车票开售"
        : "";
  const stamp =
    kind.value === "ferry" && saleDate.value
      ? Date.parse(saleDate.value + "T" + saleTime.value + ":00+08:00")
      : 0;
  const d = new Date(
    stamp - new Date(stamp).getTimezoneOffset() * 60000,
  ).toISOString();
  date.value = stamp > Date.now() ? d.slice(0, 10) : "";
  time.value = stamp > Date.now() ? d.slice(11, 16) : "";
  show("calendar");
}
function copyLink(data) {
  uni.setClipboardData({ data });
}
async function fetchBoats() {
  return run(async () => {
    const info = await api("ferries", { tripId });
    if (current()) boats.value = info;
  });
}
const stale = computed(() => context.value !== contextKey(state));
const lines = computed(() =>
  preference.value
    .split("\n")
    .filter(Boolean)
    .map((text, i) => ({
      text,
      i,
      type: /纠结|还是|[?？]/.test(text)
        ? "待决定"
        : /餐|吃|喝|美食/.test(text)
          ? "想吃"
          : /https?:/.test(text)
            ? "资料"
            : /想去|参观|逛/.test(text)
              ? "想去"
              : "偏好",
    })),
);
const filtered = computed(() =>
  lines.value.filter((x) => x.text.includes(query.value.trim())),
);
function show(name) {
  error.value = "";
  query.value = "";

  panel.value = name;
}
function plan() {
  compose();
}
function toWallet() {
  if (!bill.value || workspace.memberId !== owner || state.id !== tripId)
    return;
  const now = new Date(),
    today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
  emit("bill", {
    owner,
    tripId,
    fields: {
      ...bill.value,
      date:
        today >= state.startDate && today <= state.endDate
          ? today
          : state.startDate,
    },
  });
}
function persist() {
  try {
    uni.setStorageSync(
      cacheKey(),
      JSON.stringify({
        priority: priority.value,
        notes: preference.value,
        result: result.value || previous.value,
        context: context.value,
      }),
    );
    storageError.value = "";
    return true;
  } catch {
    storageError.value = "本机保存失败，请检查剩余空间";
    error.value = storageError.value;
    return false;
  }
}
function restore() {
  previous.value = null;
  priority.value = "";
  preference.value = "";
  context.value = "";
  try {
    const saved = JSON.parse(uni.getStorageSync(cacheKey()) || "{}");
    priority.value = saved.priority || "";
    preference.value = saved.notes || "";
    result.value = saved.result || null;
    context.value = saved.context || "";
    day.value = result.value?.day || 0;
  } catch {
    storageError.value = "本机攻略读取失败";
  }
}
restore();
const editing = ref(-1);
function revise(i) {
  editing.value = i;
  sentence.value = lines.value[i].text;
  show("input");
}
function remember() {
  const parts = lines.value.map((l) => l.text);
  if (editing.value >= 0) parts.splice(editing.value, 1);
  const next = mergeIdeas(parts.join("\n"), sentence.value);
  if (next.length > 1800) {
    error.value = "想法共限 1800 字，请精简摘录";
    return;
  }
  preference.value = next;
  context.value = "";
  if (!persist()) return;
  sentence.value = "";
  editing.value = -1;
  show("notes");
}
function drop(i) {
  preference.value = lines.value
    .filter((l) => l.i !== i)
    .map((l) => l.text)
    .join("\n");
  context.value = "";
  persist();
}
function setTicket() {
  subject.value = sentence.value.slice(0, 60);
  date.value = sentence.value.match(/\d{4}-\d\d-\d\d/)?.[0] || "";
  time.value =
    sentence.value
      .match(/\d{1,2}[:：]\d\d/)?.[0]
      .replace("：", ":")
      .padStart(5, "0") || "";
  show("calendar");
}
function addEvent() {
  // #ifdef MP-WEIXIN
  try {
    const event = calendarEvent(
      subject.value,
      date.value,
      time.value,
      lead.value,
    );
    if (!wx.addPhoneCalendar) throw Error("当前设备暂不支持写入日历");
    busy.value = true;
    wx.addPhoneCalendar({
      ...event,
      success() {
        panel.value = "";
        subject.value = date.value = time.value = "";
        uni.showToast({ title: "已添加到日历", icon: "none" });
      },
      fail() {
        error.value = "未添加，请检查日历权限或重试";
      },
      complete() {
        busy.value = false;
      },
    });
  } catch (e) {
    error.value = e.message;
  }
  // #endif
}

const current = () =>
  connection.active &&
  state.id === tripId &&
  owner === workspace.memberId &&
  epoch === connection.sessionEpoch &&
  state.status !== "ended";
const ranges = computed(() =>
  Array.from({ length: Math.ceil(state.itinerary.length / 3) }, (_, i) => ({
    day: i * 3,
    label:
      "第 " +
      (i * 3 + 1) +
      "–" +
      Math.min(i * 3 + 3, state.itinerary.length) +
      " 天",
  })),
);
function reset() {
  result.value = null;
  selected.value = [];
  error.value = "";
}
watch(
  () => [state.destination, state.startDate, state.endDate].join("|"),
  () => {
    reset();
    day.value = 0;
    panel.value = "";
    restore();
  },
);
const saved = (title) => state.favorites.some((f) => f.title.trim() === title);
watch(focusDay, (d) => {
  if (panel.value === "input") day.value = Math.floor(d / 3) * 3;
});
const groups = computed(() =>
  mergeGuide(
    result.value?.days || [],
    result.value?.day || 0,
    state.itinerary,
    selected.value,
    state.favorites,
  ),
);
const chosen = computed(() =>
  groups.value.flatMap((g) => g.places.filter((p) => p.selected)),
);
const inRange = computed(
  () =>
    !!result.value &&
    props.timelineDay >= result.value.day &&
    props.timelineDay < result.value.day + result.value.days.length,
);
const candidates = computed(
  () => groups.value.find((g) => g.day === props.timelineDay)?.places || [],
);
watch(
  [candidates, busy],
  () => {
    if (props.timelineDay >= 0)
      emit("suggestions", { items: candidates.value, busy: busy.value });
  },
  { immediate: true },
);
function handle(action, key) {
  if (busy.value) return;
  const place = candidates.value.find((p) => p.key === key);
  if (!place) return;
  if (action === "add" && !place.block) {
    selected.value = [key];
    return apply();
  }
  if (action === "save") return savePlace(place);
  if (action === "tickets") return openTickets(true);
  if (action === "hide") {
    const idx = place.day - result.value.day;
    result.value.days[idx] = result.value.days[idx].filter(
      (a) => a.start !== place.start,
    );
    persist();
    return;
  }
  if (action === "replace") return generate(place);
}
defineExpose({ handle });
async function run(fn) {
  if (busy.value || !current()) return;
  busy.value = true;
  error.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = e.message || "网络异常，请重试";
  } finally {
    busy.value = false;
  }
}
function generate(replace = null) {
  return run(async () => {
    if (
      replace &&
      !(await ask(
        "换一个建议",
        "将同一份旅行资料和要求再次发给模型，仅替换「" +
          replace.title +
          "」，其余安排保留。",
      ))
    )
      return;
    await flushPending();
    if (!current()) return;
    const focus = focusDay.value;
    if (replace) day.value = result.value.day;
    previous.value = result.value;
    const cache = cacheKey(),
      snapshot = contextKey(state);
    preference.value = mergeIdeas("", preference.value);
    if (!replace && previous.value) context.value = "";
    if (!persist()) return;
    const data = await api("guide", {
      tripId,
      version: state.version,
      day: day.value,
      preference: preference.value.trim(),
      priority: replace
        ? (
            "第" +
            (replace.day + 1) +
            "天换掉「" +
            replace.title +
            "」，推荐同一时间段的不同地点。" +
            priority.value
          ).slice(0, 240)
        : priority.value.trim(),
      draft:
        previous.value?.day === day.value
          ? previous.value.days
              .map(
                (places, i) =>
                  "第" +
                  (day.value + i + 1) +
                  "天 " +
                  places
                    .map((p) => p.start + "–" + p.end + " " + p.title)
                    .join("、"),
              )
              .join("；")
              .slice(0, 750)
          : "",
      discover: replace ? false : discover.value,
      withSchedule: true,
      confirmed: true,
    });
    if (!current()) return;
    if (data.source !== "model")
      throw Error(
        data.reason === "not_configured"
          ? "尚未配置模型，可继续使用行程体检。"
          : data.reason === "timeout"
            ? "生成超时，请稍后重试。"
            : data.reason === "invalid_response"
              ? "模型返回的安排不完整，请重试。"
              : "攻略暂不可用，请重试。",
      );
    if (state.version !== data.version) throw Error("旅行有更新，请重新生成");
    if (cache !== cacheKey() || snapshot !== contextKey(state))
      throw Error("计划已变化，请重试");
    if (replace) {
      const swapped = swapSuggestion(
        result.value,
        replace,
        data,
        state.itinerary,
      );
      if (!swapped) throw Error("没找到合适的替代地点，已保留原建议");
      result.value = swapped;
    } else result.value = { ...data, priority: priority.value.trim() };
    previous.value = null;
    context.value = snapshot;
    if (!persist()) return;
    selected.value = [];
    if (!replace) {
      sentence.value = "";
      viewDay(
        focus >= day.value && focus < day.value + data.days.length
          ? focus
          : day.value,
      );
    }
  });
}
function savePlace(p) {
  return run(async () => {
    if (saved(p.title)) return;
    state.favorites.push({
      id: uid(),
      title: p.title,
      note: p.reason,
      url: "",
      photo: "park",
      likes: [],
    });
    await flushPending();
    uni.showToast({ title: "已加入共同收藏", icon: "none" });
  });
}
function apply() {
  return run(async () => {
    const list = chosen.value;
    if (
      !list.length ||
      !(await ask(
        "添加到共享行程",
        list
          .map((p) => "第" + (p.day + 1) + "天 " + p.start + " " + p.title)
          .join("\n") + "\n保留已有安排，交通时间待填写。",
      ))
    )
      return;
    if (!current() || JSON.stringify(list) !== JSON.stringify(chosen.value))
      throw Error("安排有变，请重新选择");
    const next = state.itinerary.map((items) => [...items]);
    for (const p of list) {
      const item = {
        id: uid(),
        title: p.title,
        location: p.title,
        start: p.start,
        end: p.end,
        travel: "",
        type: "共同活动",
        kind: "活动",
        notes: "",
        participants: activeMemberList.value.map((m) => m.id),
      };
      validateActivity(item);
      if (next[p.day].length >= 50) throw Error("当天活动数量已达上限");
      next[p.day].push(item);
      next[p.day].sort((a, b) => a.start.localeCompare(b.start));
    }
    if (pendingChanges.value) throw Error("请先同步当前改动，再确认加入");
    const version = state.version;
    let updated;
    try {
      updated = await api("saveTrip", {
        tripId,
        version,
        confirmed: true,
        trip: { itinerary: next },
      });
    } catch (e) {
      if (e.code !== "CONFLICT") throw e;
      const latest = await api("getTrip", { tripId });
      if (current() && !pendingChanges.value && state.version === version)
        installTrip(latest);
      selected.value = [];
      throw Error("队友更新了行程，本次未写入。请重新核对时间。");
    }
    if (!current() || pendingChanges.value || state.version !== version) return;
    installTrip(updated);
    selected.value = [];
    context.value = contextKey(state);
    persist();
    if (props.timelineDay < 0) viewDay(list[0].day);
    uni.showToast({ title: "已加入共享行程", icon: "none" });
  });
}
</script>
<style scoped>
.plan-help .section-head {
  margin: 6px 0 0;
  min-height: 32px;
}
.plan-help .text-btn {
  color: #31584c;
}
.desk {
  width: 100%;
  margin: 16px auto 20px;
}
.write {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #34483a;
  color: #faf8ed;
  padding: 0 15px;
  min-height: 48px;
  font-size: 15px;
  border: 1px solid #293629;
  box-shadow: 2px 2px #baa372;
}
.write text {
  font-size: 20px;
  color: #e8d7a8;
}
.tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap:wrap;
  border-bottom: 1px solid #c4bba4;
  min-height: 44px;
}
.tools button {
  margin: 0;
}
textarea {
  box-sizing: border-box;
  min-height: 125px;
  width: 100%;
  padding: 12px;
  border: 1px solid #34483a;
  font-size: 15px;
  line-height: 1.6;
}
.guide-place {
  border-top: 1px solid #c4bba4;
  margin-top: 12px;
  padding: 12px 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  overflow-wrap: anywhere;
}
.guide-place .section-head {
  width: 100%;
  margin: 0;
  gap: 8px;
}
.guide-place .text-btn {
  flex-shrink: 0;
  margin: 0;
  white-space: normal;
}
</style>

<style scoped>
.guide-place .text-btn[disabled] {
  color: #526350;
  opacity: 1;
}
</style>

