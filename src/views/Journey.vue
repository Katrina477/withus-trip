<template>
  <view class="page journey-page"
    ><view class="page-heading"
      ><text class="page-title">旅行</text
      ><button role="button" class="text-btn" @click="$emit('spaces')">
        切换 / 创建
      </button></view
    >
    <button
      role="button"
      class="trip-cover"
      aria-label="查看当前旅行详情"
      @click="details = true"
    >
      <view class="cover-meta"
        ><text>{{ state.members.map((m) => m.name).join("、") }}</text
        ><text
          >{{ state.itinerary.length }} 天 ·
          {{ state.members.length }} 人同行</text
        ></view
      >
      <text class="cover-destination">{{ state.destination }}</text>
      <view class="cover-bottom"
        ><text class="cover-name">{{ state.name }}</text
        ><text
          >{{ state.startDate.slice(5).replace("-", ".") }} —
          {{ state.endDate.slice(5).replace("-", ".") }}</text
        ></view
      >
    </button>
    <view class="section-head trip-summary"
      ><text>{{ countdown }}</text
      ><button role="button" class="text-btn" @click="details = true">
        旅行详情
      </button></view
    >
    <view class="next-stop"
      ><text class="muted">{{
        nextStop ? "下一项安排" : "暂无待开始的安排"
      }}</text
      ><template v-if="nextStop"
        ><text class="section-title">{{ nextStop.item.title }}</text
        ><text class="muted"
          >{{ nextStop.date.slice(5) }} {{ nextStop.item.start }} ·
          {{ nextStop.item.location }}</text
        ></template
      ><button
        role="button"
        class="primary"
        @click="$emit('navigate', nextStop?.day || 0)"
      >
        {{ nextStop ? "查看行程" : "添加行程" }}
      </button></view
    >
    <view
      v-if="
        !state.dismissed &&
        state.settings.mode !== 'quiet' &&
        state.events.length
      "
      class="inline-suggestion"
      ><text>{{ state.events[0].message }}</text
      ><button
        role="button"
        class="text-btn"
        @click="$emit('navigate', state.events[0].day)"
      >
        查看</button
      ><button role="button" class="text-btn" @click="state.dismissed = true">
        忽略
      </button></view
    >
    <view class="section-head wish-head"
      ><text class="section-title"
        >想去的地方 · {{ state.favorites.length }}</text
      ><button
        role="button"
        class="text-btn"
        aria-label="新增收藏"
        @click="openAdd"
      >
        添加
      </button></view
    >
    <view v-if="!state.favorites.length" class="empty"
      >还没有收藏，添加第一个想去的地方。</view
    ><view class="favorite-list"
      ><view v-for="f in state.favorites" :key="f.id" class="favorite-row"
        ><view class="favorite-copy" @click="detail = f"
          ><text class="wish-title">{{ f.title }}</text
          ><text v-if="f.note" class="muted">{{ f.note }}</text></view
        ><button
          role="button"
          :class="[
            'heart-btn',
            { liked: f.likes.includes(workspace.memberId) },
          ]"
          :aria-label="'想去' + f.title"
          @click="like(f)"
        >
          <UiIcon name="heart" :size="20" /><text>{{ f.likes.length }}</text>
        </button></view
      ></view
    > </view
  ><ModalSheet v-if="details" title="旅行详情" @close="details = false"
    ><view class="form"
      ><text class="section-title">{{ state.name }}</text
      ><text>{{ state.destination }} · {{ state.itinerary.length }} 天</text
      ><text>{{ state.startDate }} — {{ state.endDate }}</text
      ><text>{{ state.members.map((m) => m.name).join("、") }}</text
      ><text class="notice">{{
        connection.active
          ? "联网旅行。行程与费用由成员填写，请自行核实。"
          : "本地模拟旅行。示例时间、费用及景点安排未经现实核验。"
      }}</text
      ><button
        role="button"
        class="secondary"
        @click="
          details = false;
          $emit('spaces');
        "
      >
        切换旅行
      </button></view
    ></ModalSheet
  >
  <ModalSheet v-if="adding" title="新增收藏" @close="adding = false"
    ><view class="form"
      ><label
        >地点名称<input
          v-model="form.title"
          @blur="form.title = $event.detail.value"
          placeholder="例如：街角的独立书店"
          maxlength="40" /></label
      ><label
        >想去的理由<input
          v-model="form.note"
          @blur="form.note = $event.detail.value"
          placeholder="备注（可选）"
          maxlength="100" /></label
      ><label
        >攻略链接（可选）<input
          v-model="form.url"
          @blur="form.url = $event.detail.value"
          placeholder="https://…" /></label
      ><text class="error">{{ error }}</text
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="primary"
        @click="save"
      >
        保存收藏
      </button></view
    ></ModalSheet
  >
  <ModalSheet v-if="detail" :title="detail.title" @close="detail = null"
    ><view class="form"
      ><text>{{ detail.note }}</text
      ><text class="muted"
        >{{ detail.likes.length }} 位成员想去 · 不含实时开放信息</text
      ><text v-if="detail.url" selectable class="link-text">{{
        detail.url
      }}</text
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        v-if="detail.url"
        class="secondary"
        @click="copyLink"
      >
        复制攻略链接</button
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="primary"
        @click="like(detail)"
      >
        {{
          detail.likes.includes(workspace.memberId)
            ? "取消我的想去"
            : "我也想去"
        }}</button
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="danger-btn"
        @click="remove"
      >
        取消收藏
      </button></view
    ></ModalSheet
  >
</template>
<script setup>
import { connection } from "../services/connection.js";
import { ref, computed } from "vue";
import { state, uid, workspace } from "../services/storage.js";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
defineEmits(["navigate", "spaces"]);
const details = ref(false);
const adding = ref(false),
  detail = ref(null),
  error = ref(""),
  form = ref({});
const countdown = computed(() => {
  const today = new Date().toLocaleDateString("sv-SE");
  return today < state.startDate
    ? "尚未出发"
    : today > state.endDate
      ? "旅行已结束"
      : "旅行进行中";
});
const nextStop = computed(() => {
  const now = new Date();
  for (let day = 0; day < state.itinerary.length; day++) {
    const date = new Date(state.startDate + "T00:00:00");
    date.setDate(date.getDate() + day);
    const dateText =
      date.getFullYear() +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0");
    for (const item of [...state.itinerary[day]].sort((a, b) =>
      a.start.localeCompare(b.start),
    )) {
      if (new Date(dateText + "T" + item.start + ":00") >= now)
        return { day, date: dateText, item };
    }
  }
  return null;
});
const photo = (id) =>
  "/static/" +
  (["museum", "market", "park", "gallery", "tower"].includes(id)
    ? id
    : "park") +
  ".jpg";
function like(f) {
  const index = f.likes.indexOf(workspace.memberId);
  index < 0 ? f.likes.push(workspace.memberId) : f.likes.splice(index, 1);
}
function openAdd() {
  form.value = { title: "", note: "", url: "" };
  error.value = "";
  adding.value = true;
}
function save() {
  if (!form.value.title.trim()) {
    error.value = "请填写地点名称";
    return;
  }
  if (form.value.url && !/^https?:\/\/\S+$/.test(form.value.url)) {
    error.value = "链接需以 http:// 或 https:// 开头";
    return;
  }
  state.favorites.push({
    ...form.value,
    title: form.value.title.trim(),
    id: uid(),
    photo: "park",
    likes: [],
  });
  adding.value = false;
}
function remove() {
  uni.showModal({
    title: "取消收藏",
    content: "将从共同心愿中移除这个地点。",
    success: (r) => {
      if (r.confirm) {
        state.favorites = state.favorites.filter(
          (f) => f.id !== detail.value.id,
        );
        detail.value = null;
      }
    },
  });
}
function copyLink() {
  uni.setClipboardData({ data: detail.value.url });
}
</script>
