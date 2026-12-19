<template>
  <view class="page journey-page">

    <button
      role="button"
      class="trip-cover" :class="{ 'long-cover': longPlace }"
      aria-label="打开旅行空间"
      @click="$emit('spaces')"
    >
      <image class="engraving" aria-hidden="true" src="/static/engraving.png" mode="scaleToFill" />
      <image class="trip-stamp" aria-hidden="true" mode="aspectFit" src="/static/withus-postmark.png" />
      <view class="cover-bottom">
        <text>{{ state.startDate.slice(5).replace("-", ".") }} — {{ state.endDate.slice(5).replace("-", ".") }}</text>
      </view>
      <text class="cover-destination" :class="{ 'long-place': longPlace }">{{ state.destination }}</text>
    </button>
    <view class="next-stop">
      <button class="next-link" @click="$emit('navigate', nextStop?.day ?? firstDayToShow(state))">{{ nextStop || recap || readonly ? "查看行程" : "安排行程" }} →</button>
      <text class="section-title">{{nextStop?.item.title || (recap ? state.name || state.destination : "暂无安排")}}</text>
      <text v-if="nextStop" class="stop-date">{{ nextStop.ongoing ? "正在进行" : nextStop.date === today ? "今天" : nextStop.date.slice(5) }} · {{nextStop.item.start}} — {{nextStop.item.end}}</text>
      <view v-else-if="recap" class="ticket-route"><text>{{ recap.first }}</text><text v-if="recap.last" class="route-line" /><text v-if="recap.last">{{ recap.last }}</text></view>
      <view class="member-strip">
      <button
        role="button"
        v-for="m in activeMembers"
        :key="m.id"
        class="member-chip"
        @click="$emit('members')"
      >
        <view class="avatar small" :style="{ background: m.color }">{{ m.initial }}</view>
        <text>{{ m.name }}</text>
      </button>
      <button role="button" class="member-chip add-member" @click="$emit('members')">
        + 成员
      </button>
    </view>
    </view>
    <view v-if="state.status === 'ended'" class="notice">
      旅行已结束 · 只读
    </view>
    <TravelGuide @navigate="$emit('navigate',$event)" v-if="!readonly" :key="state.id + '-' + connection.sessionEpoch" @bill="$emit('bill', $event)" />
    <view class="section-head wish-head">
      <text class="section-title">想去的地方</text>
      <button
        v-if="!readonly"
        role="button"
        class="text-btn"
        aria-label="新增收藏"
        @click="openAdd"
      >
        ＋ 添加
      </button>
    </view>
    <view v-if="!state.favorites.length" class="empty">
      暂无收藏
    </view>
    <view class="favorite-list">
      <view v-for="(f, index) in rankedFavorites" :key="f.id" class="favorite-row">
        <view class="favorite-copy" @click="detail = f">
          <text class="wish-index">{{ index < 9 ? "0" : "" }}{{ index + 1 }}</text><text class="wish-title">{{ f.title }}</text>
        </view>
        <button
          role="button"
          :class="['heart-btn', { liked: f.likes.includes(workspace.memberId) }]"
          :aria-label="'想去' + f.title"
          :disabled="readonly"
          @click="like(f)"
        >
          <UiIcon name="heart" :size="20" /><text>{{ f.likes.length }}</text>
        </button>
      </view>
    </view>
  </view>

  <ModalSheet v-if="adding" :title="editingFav ? '编辑收藏' : '新增收藏'" @close="adding = false">
    <view class="form">
      <label>地点名称<input v-model="form.title" maxlength="40" /></label>
      <label>备注<input v-model="form.note" maxlength="100" placeholder="想去的理由（可选）" /></label>
      <label>攻略链接（可选）<input v-model="form.url" placeholder="https://…" /></label>
      <text v-if="error" class="error">{{ error }}</text>
      <button role="button" class="primary" @click="saveFavorite">保存收藏</button>
    </view>
  </ModalSheet>

  <ModalSheet v-if="detail" :title="detail.title" @close="detail = null">
    <view class="form">
      <text>{{ detail.note || "还没有备注。" }}</text>
      <text class="muted">{{ detail.likes.length }} 位成员想去</text>
      <text v-if="detail.url" selectable class="link-text">{{ detail.url }}</text>
      <button v-if="detail.url" role="button" class="secondary" @click="copyLink">
        复制攻略链接
      </button>
      <button v-if="!readonly" role="button" class="primary" @click="like(detail)">
        {{ detail.likes.includes(workspace.memberId) ? "取消我的想去" : "我也想去" }}
      </button>
      <button
        v-if="!readonly"
        role="button"
        class="secondary"
        @click="startAddToItinerary(detail)"
      >
        加入行程
      </button>
      <button v-if="!readonly" role="button" class="secondary" @click="startEdit(detail)">
        编辑收藏
      </button>
      <button v-if="!readonly" role="button" class="danger-btn" @click="removeFavorite">
        删除收藏
      </button>
    </view>
  </ModalSheet>

  <ModalSheet v-if="addingTo" title="加入行程" @close="addingTo = false">
    <view class="form">
      <text class="section-title">{{ addingTo.title }}</text>
      <text class="field-label">放入哪一天</text>
      <view class="chips">
        <button
          role="button"
          v-for="(_, i) in state.itinerary"
          :key="i"
          :class="{ chosen: plan.day === i }"
          @click="plan.day = i"
        >
          第 {{ i + 1 }} 天
        </button>
      </view>
      <view class="form-columns">
        <!-- #ifdef MP-WEIXIN -->
        <view class="pick-field">
          <text class="field-label">开始</text>
          <picker mode="time" :value="plan.start" @change="plan.start = $event.detail.value">
            <view class="pick-value">{{ plan.start }}<text>⌄</text></view>
          </picker>
        </view>
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <label>开始<input v-model="plan.start" placeholder="09:00" /></label>
        <!-- #endif -->
        <!-- #ifdef MP-WEIXIN -->
        <view class="pick-field">
          <text class="field-label">结束</text>
          <picker mode="time" :value="plan.end" @change="plan.end = $event.detail.value">
            <view class="pick-value">{{ plan.end }}<text>⌄</text></view>
          </picker>
        </view>
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <label>结束<input v-model="plan.end" placeholder="10:00" /></label>
        <!-- #endif -->
      </view>
      <label>地点<input v-model="plan.location" maxlength="50" /></label>
      <text class="field-label">参与方式</text>
      <view class="chips">
        <button
          role="button"
          v-for="t in types"
          :key="t"
          :class="{ chosen: plan.type === t }"
          @click="plan.type = t"
        >
          {{ t }}
        </button>
      </view>
      <text v-if="planError" class="error">{{ planError }}</text>
      <button role="button" class="primary" @click="addToItinerary">加入行程</button>
    </view>
  </ModalSheet>
</template>
<script setup>
import TravelGuide from "../components/TravelGuide.vue";
import { connection } from "../services/connection.js";
import { firstDayToShow, localDay } from "../utils/calendar.js";
import { today, currentTime } from "../services/tripClock.js";
import { computed, ref } from "vue";
import { state, workspace, uid, activeMemberList, isLeftMember } from "../services/storage.js";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
import { validateActivity } from "../utils/schedule.js";
defineEmits(["bill","navigate", "spaces", "members"]);
const activeMembers = activeMemberList;
const rankedFavorites = computed(() => [...state.favorites].sort((a,b)=>b.likes.length-a.likes.length));
const readonly = computed(() => state.status === "ended" || isLeftMember.value);
const adding = ref(false),
  addingTo = ref(false),
  detail = ref(null),
  editingFav = ref(null),
  error = ref(""),
  planError = ref("");
const form = ref({ title: "", note: "", url: "" });
const types = ["共同活动", "可选活动", "自由活动"];
const plan = ref({
  day: 0,
  start: "09:00",
  end: "10:00",
  location: "",
  type: "共同活动",
});
const longPlace = computed(() => state.destination.replace(/[^\x00-\x7f]/g, "xx").length > 8);
const nextStop = computed(() => {
  if (state.status === "ended") return null;
  const time = today.value + "T" + currentTime.value;
  const [year, month, dayOfMonth] = state.startDate.split("-").map(Number);
  for (let day = 0; day < state.itinerary.length; day++) {
    const dateText = localDay(new Date(year, month - 1, dayOfMonth), day);
    for (const item of [...state.itinerary[day]].sort((a, b) =>
      a.start.localeCompare(b.start),
    )) {
      if (dateText + "T" + item.end > time)
        return { day, date: dateText, item, ongoing: dateText === today.value && item.start <= currentTime.value };
    }
  }
  return null;
});
const recap = computed(() => {
  if (nextStop.value) return null;
  const entries = state.itinerary.flatMap(day =>
    [...day].sort((a, b) => a.start.localeCompare(b.start))
  );
  const stops = entries.filter(item => item.kind === "活动");
  const route = stops.length ? stops : entries;
  if (!route.length) return null;
  return { first: route[0].title, last: route.length > 1 ? route[route.length - 1].title : "" };
});
function like(f) {
  if (readonly.value) return;
  const index = f.likes.indexOf(workspace.memberId);
  if (index < 0) f.likes.push(workspace.memberId);
  else f.likes.splice(index, 1);
}
function openAdd() {
  editingFav.value = null;
  form.value = { title: "", note: "", url: "" };
  error.value = "";
  adding.value = true;
}
function startEdit(f) {
  editingFav.value = f;
  form.value = { title: f.title, note: f.note || "", url: f.url || "" };
  detail.value = null;
  error.value = "";
  adding.value = true;
}
function saveFavorite() {
  error.value = "";
  if (!form.value.title.trim()) {
    error.value = "请填写地点名称";
    return;
  }
  if (form.value.url && !/^https?:\/\/\S+$/.test(form.value.url)) {
    error.value = "链接需以 http:// 或 https:// 开头";
    return;
  }
  if (editingFav.value) {
    const live = state.favorites.find((f) => f.id === editingFav.value.id);
    if (!live) {
      error.value = "这个收藏已被其他成员删除，请刷新后重试";
      return;
    }
    Object.assign(live, {
      title: form.value.title.trim(),
      note: form.value.note.trim(),
      url: form.value.url.trim(),
    });
  } else {
    state.favorites.push({
      id: uid(),
      title: form.value.title.trim(),
      note: form.value.note.trim(),
      url: form.value.url.trim(),
      photo: "park",
      likes: [],
    });
  }
  adding.value = false;
}
function removeFavorite() {
  uni.showModal({
    title: "删除收藏",
    content: "将从共同心愿中移除这个地点。",
    success: (r) => {
      if (r.confirm) {
        state.favorites = state.favorites.filter((f) => f.id !== detail.value.id);
        detail.value = null;
      }
    },
  });
}
function copyLink() {
  uni.setClipboardData({ data: detail.value.url });
}
function startAddToItinerary(f) {
  plan.value = {
    day: 0,
    start: "09:00",
    end: "10:00",
    location: f.title,
    type: "共同活动",
  };
  detail.value = null;
  planError.value = "";
  addingTo.value = f;
}
function addToItinerary() {
  planError.value = "";
  try {
    const activity = {
      id: uid(),
      title: addingTo.value.title,
      location: plan.value.location || addingTo.value.title,
      start: plan.value.start,
      end: plan.value.end,
      kind: "活动",
      type: plan.value.type,
      travel: "",
      notes: "",
      participants: activeMembers.value.map((m) => m.id),
    };
    validateActivity(activity);
    state.itinerary[plan.value.day].push(activity);
    addingTo.value = false;
  } catch (e) {
    planError.value = e.message;
  }
}
</script>
