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
        <text>{{ tripDates[i-1] === today ? "今天" : months[Number(tripDates[i-1]?.slice(5,7))-1] }}</text><text>{{ tripDates[i - 1]?.slice(8) }}</text>
      </button>
    </view>
    <TravelGuide v-if="!readonly" ref="assistant" :key="state.id" :timeline-day="day" @suggestions="preview=$event" @bill="$emit('bill',$event)" @navigate="day=$event" />
    <view v-if="items.length || !preview.items.length" class="schedule-heading">
      <text class="section-title">{{ items.length ? items.length + " 项安排" : "当天暂无安排" }}</text>
      <button v-if="!readonly && items.length > 1" class="text-btn" @click="beginOrder">调整顺序</button>
    </view>
    <view class="timeline">
      <view v-for="(a, index) in timeline" :key="a.id">
        <view v-if="a.candidate" class="timeline-row idea">
          <view class="time-col"><text>{{a.start}}</text><text class="muted">{{a.end}}</text></view>
          <view class="idea-copy">
            <button class="idea-summary" :aria-expanded="expanded === a.key" @click="expanded = expanded === a.key ? null : a.key">
              <text class="activity-title">{{expanded === a.key ? a.title : shortTitle(a.title)}}</text>
              <text class="idea-label">AI 建议 {{ expanded === a.key ? '收起' : '›' }}</text>
            </button>
            <text v-if="a.block" class="error">{{a.block}}</text>
            <template v-if="expanded === a.key">
            <text>{{a.reason}}</text>
            <button v-if="isIsland(a.title)" class="text-btn" @click="choose('tickets',a.key)">查船票与衔接 →</button>
            <view class="idea-actions">
              <button v-if="!a.block" :disabled="preview.busy" @click="choose('add',a.key)">加入行程</button>
              <button :disabled="preview.busy" @click="choose('replace',a.key)">换一个</button>
              <button :disabled="preview.busy||a.saved" @click="choose('save',a.key)">{{a.saved?'已收藏':'收藏'}}</button>
              <button :disabled="preview.busy" @click="choose('hide',a.key)">略过</button>
            </view>
            </template>
          </view>
        </view>
        <template v-else>
        <view v-if="a.officialIndex && !timeline[index-1].candidate && gap(a.officialIndex) > 0" class="gap">{{ gap(a.officialIndex) }} 分钟间隔</view>
        <view class="timeline-row" :class="{ ongoing: state.status !== 'ended' && tripDates[day] === today && a.start <= currentTime && currentTime < a.end }">
          <view class="time-col">
            <text>{{ a.start }}</text><text class="muted">{{ a.end }}</text>
          </view>
          <view
            :class="['timeline-content', { free: a.type === '自由活动' }]"
            @click="readonly ? null : edit(items[a.officialIndex])"
          >
            <view class="activity-top">
              <text class="activity-title">{{ a.title }}</text>
              <UiIcon :name="a.kind === '休息' ? 'leaf' : 'pin'" :size="17" />
            </view>
            <text v-if="a.location !== a.title" class="activity-location">{{ a.location }}</text>
            <view class="activity-tags">
              <text v-if="a.type !== '共同活动'">{{ a.type }}</text>
              <text v-if="a.kind !== '活动'">{{ a.kind }}</text>
              <text v-if="a.travel > 0">交通 {{ a.travel }} 分钟</text>
              <text v-if="a.participants?.length && a.participants.length < activeMembers.length">
                {{ activeMembers.filter(m => a.participants.includes(m.id)).map(m => m.name).join("、") }}参与
              </text>
              <text v-if="a.officialIndex && a.travel && gap(a.officialIndex) >= 0 && gap(a.officialIndex) < a.travel" class="conflict">交通差 {{ a.travel - gap(a.officialIndex) }} 分钟</text>
              <text v-if="conflicted(a)" class="conflict">时间重叠</text>
            </view>
          </view>
        </view>
        </template>
      </view>
    </view>
    <button
      v-if="!readonly && !preview.items.length"
      role="button"
      class="add-row"
      @click="edit()"
    >
      <UiIcon name="plus" :size="18" /> 添加行程
    </button>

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

  <ModalSheet v-if="ordering" title="调整顺序" @close="ordering=false">
    <view class="form">
      <view v-for="(a,i) in sortedDraft" :key="i" :class="['sort-row',{target:target===i}]">
        <view class="grip" @touchstart="startDrag($event,i)" @touchmove.stop.prevent="drag" @touchend="drop" @touchcancel="target=-1">≡</view>
        <view class="sort-name"><text>{{a.title}}</text><text>{{a.start}} – {{a.end}}</text></view>
        <button :disabled="i === 0" aria-label="上移" @click="move(i,i-1)">↑</button>
        <button :disabled="i===sortedDraft.length-1" aria-label="下移" @click="move(i,i+1)">↓</button>
      </view>
      <text v-if="orderError" class="error">{{orderError}}</text>
      <text v-if="changed">路线变化的交通时间将清空，需重新填写。</text>
      <button class="primary" :disabled="!changed" @click="applyOrder">确认调整</button>
    </view>
  </ModalSheet>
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
    :title="form.id ? 'Edit Plan' : 'Add New Plan'"
    @close="editing = false"
  >
    <view class="form">
      <view v-if="!form.id" class="days plan-days"><button v-for="(date,i) in tripDates" :key="date" :class="['day',{selected:planDay===i}]" @click="planDay=i"><text>{{months[Number(date.slice(5,7))-1]}}</text><text>{{date.slice(8)}}</text></button></view>
      <label>活动名称<input v-model="form.title" maxlength="50" placeholder="想做些什么？" /></label>
      <view class="form-columns">
        <!-- #ifdef MP-WEIXIN -->
        <view class="pick-field">
          <text class="field-label">开始时间</text>
          <picker mode="time" :value="form.start" @change="form.start = $event.detail.value">
            <view class="pick-value">{{ form.start }}<text>⌄</text></view>
          </picker>
        </view>
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <label>开始时间<input v-model="form.start" placeholder="09:00" /></label>
        <!-- #endif -->
        <!-- #ifdef MP-WEIXIN -->
        <view class="pick-field">
          <text class="field-label">结束时间</text>
          <picker mode="time" :value="form.end" @change="form.end = $event.detail.value">
            <view class="pick-value">{{ form.end }}<text>⌄</text></view>
          </picker>
        </view>
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <label>结束时间<input v-model="form.end" placeholder="10:00" /></label>
        <!-- #endif -->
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
      <label>备注<textarea v-model="form.notes" maxlength="200" placeholder="选填" /></label>
      <text v-if="error" class="error">{{ error }}</text>
      <button role="button" class="primary" @click="save">保存行程</button>
      <button v-if="form.id" role="button" class="danger-btn" @click="remove">
        删除这项安排
      </button>
    </view>
  </ModalSheet>
</template>
<script setup>
import { today, currentTime } from "../services/tripClock.js";
import { computed, ref, watch } from "vue";
import { state, clone, uid, activeMemberList, isLeftMember } from "../services/storage.js";
import { analyzeSchedule, validateActivity, minutes } from "../utils/schedule.js";
import { dates } from "../data/trips.js";
import TravelGuide from "../components/TravelGuide.vue";
import {insertSuggestions} from "../utils/assistant.js";
defineEmits(["bill"]);
const assistant=ref(null),preview=ref({items:[],busy:false});
const timeline=computed(()=>insertSuggestions(items.value,readonly.value?[]:preview.value.items.filter(p=>p.day===day.value)));
const shortTitle = title => title.replace(/（[^（）]+）$/, "").trim() || title;
const expanded = ref(null);

const choose=(action,key)=>assistant.value?.handle(action,key);
const isIsland=title=>/鼓浪屿|三丘田|内厝澳|Gulangyu/i.test(title);
import AgentSheet from "../components/AgentSheet.vue";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
import { reorderDay } from "../utils/reorder.js";
const ordering=ref(false), sortedDraft=ref([]), target=ref(-1), orderError=ref("");
let origin, y, from;
const changed=computed(()=>sortedDraft.value.some((a,i)=>a.id!==origin?.[i]?.id));
function beginOrder(){
  origin=clone(items.value);
  sortedDraft.value=clone(origin);
  orderError.value="";
  ordering.value=true;
}
function startDrag(e,i){ from=i; y=e.touches[0].clientY; target.value=i; }
function drag(e){ target.value=Math.max(0,Math.min(origin.length-1,from+Math.round((e.touches[0].clientY-y)/64))); }
function drop(){if(target.value>=0)move(from,target.value);target.value=-1;}
function move(i,j){
  if(i===j || i<0 || i>=origin.length || j<0 || j>=origin.length)return;
  const ids=sortedDraft.value.map(a=>a.id);
  ids.splice(j,0,ids.splice(i,1)[0]);
  try{ sortedDraft.value=reorderDay(origin,ids); orderError.value=""; }
  catch(e){ orderError.value=e.message; }
}
function applyOrder(){
  if(readonly.value || JSON.stringify(items.value)!==JSON.stringify(origin)){orderError.value="行程已变化，请重新打开";return;}
  state.itinerary[day.value]=clone(sortedDraft.value);
  state.undo=null;
  state.revision=(state.revision||0)+1;
  ordering.value=false;
}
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
watch(() => [day.value, state.id, preview.value.items.map(p => p.key + p.title).join('|')].join(':'), () => { expanded.value = null; });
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
const months="JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
const planDay=ref(0);
function edit(a) {
  planDay.value=day.value;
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
    const list = state.itinerary[planDay.value];
    if (form.value.id) {
      const index = list.findIndex((a) => a.id === form.value.id);
      if (index < 0)
        throw Error("这项安排已被其他成员删除，请刷新后重新编辑");
      list.splice(index, 1, clone(form.value));
    } else list.push({ ...form.value, id: uid() });
    day.value=planDay.value;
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

<style scoped>
.timeline-row.idea{padding:8px 0;align-items:flex-start}
.idea-copy{flex:1;min-width:0;display:flex;flex-direction:column;gap:7px;padding:6px 12px;border-left:2px solid #ac8c51;background:#f0ebda;font-size:13px;line-height:1.6;overflow-wrap:anywhere}
.idea-summary{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;text-align:left;padding:6px 0;margin:0;line-height:1.5;white-space:normal;color:inherit;background:transparent}
.idea-summary .activity-title{min-width:0;overflow-wrap:anywhere}
.idea-summary:after{border:0}
.idea-label{flex:none;color:#765b30;font-size:12px}
.idea-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.idea-actions button{padding:4px;margin:0;font-size:13px;color:#274c43;line-height:24px}
.idea-actions button:first-child{font-weight:700;border-bottom:1px solid #9f8453}
</style>
