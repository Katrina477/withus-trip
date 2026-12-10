<template>
  <view class="page journey-page">
    <view class="page-heading">
      <text class="page-title">旅行</text>
    </view>
    <button
      role="button"
      class="trip-cover"
      aria-label="打开旅行空间"
      @click="$emit('spaces')"
    >
      <text class="cover-destination">{{ state.destination }}</text>
      <view class="cover-bottom">
        <text>{{ state.startDate.slice(5).replace("-", ".") }} — {{ state.endDate.slice(5).replace("-", ".") }}</text>
      </view>
    </button>
    <view class="section-head trip-summary">
      <text>{{ countdown }}</text>
    </view>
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
    <view class="next-stop">
      <text class="muted">{{ nextStop ? "下一项安排" : "暂无待开始的安排" }}</text>
      <template v-if="nextStop">
        <text class="section-title">{{ nextStop.item.title }}</text>
        <text class="muted">{{ nextStop.date.slice(5) }} {{ nextStop.item.start }} · {{ nextStop.item.location }}</text>
      </template>
      <button role="button" class="primary" @click="$emit('navigate', nextStop?.day || 0)">
        {{ nextStop ? "查看行程" : "添加行程" }}
      </button>
    </view>
    <view v-if="state.status === 'ended'" class="notice">
      旅行已结束，数据仅可查看。可在旅行空间重新开启。
    </view>
    <view class="section-head wish-head">
      <text class="section-title">想去的地方 · {{ state.favorites.length }}</text>
      <button
        v-if="!readonly"
        role="button"
        class="text-btn"
        aria-label="新增收藏"
        @click="openAdd"
      >
        添加
      </button>
    </view>
    <view v-if="!state.favorites.length" class="empty">
      还没有收藏，添加第一个想去的地方。
    </view>
    <view class="favorite-list">
      <view v-for="f in state.favorites" :key="f.id" class="favorite-row">
        <view class="favorite-copy" @click="detail = f">
          <text class="wish-title">{{ f.title }}</text>
          <text v-if="f.note" class="muted">{{ f.note }}</text>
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
      <label>地点名称<input v-model="form.title" maxlength="40" placeholder="例如：街角的独立书店" /></label>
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
        <label>开始<input v-model="plan.start" placeholder="09:00" /></label>
        <label>结束<input v-model="plan.end" placeholder="10:00" /></label>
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
import { computed, ref } from "vue";
import { state, workspace, uid, activeMemberList, isLeftMember } from "../services/storage.js";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
import { validateActivity } from "../utils/schedule.js";
defineEmits(["navigate", "spaces", "members"]);
const activeMembers = activeMemberList;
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
const countdown = computed(() => {
  if (state.status === "ended") return "旅行已结束";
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
    const dateText = date.toLocaleDateString("sv-SE");
    for (const item of [...state.itinerary[day]].sort((a, b) =>
      a.start.localeCompare(b.start),
    )) {
      if (new Date(dateText + "T" + item.start + ":00") >= now)
        return { day, date: dateText, item };
    }
  }
  return null;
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
