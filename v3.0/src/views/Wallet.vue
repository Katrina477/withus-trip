<template>
  <view class="page wallet-page">
    <view v-if="expanded" class="budget-panel">
      <view class="section-head">
        <text>总支出</text>
        <button
          v-if="!readonly"
          role="button"
          class="light-btn"
          @click="
            budgetInput = String(state.budget / 100);
            budgetOpen = true;
            error = '';
          "
        >
          调整预算
        </button>
      </view>
      <text class="budget-amount"><text class="currency">¥</text> {{ money(total) }}</text>
      <view class="budget-track">
        <view :style="{ width: Math.min(100, (total / Math.max(state.budget, 1)) * 100) + '%' }" />
      </view>
      <view class="budget-stats">
        <view><text>预算</text><text>¥ {{ money(state.budget) }}</text></view>
        <view>
          <text>{{ remaining < 0 ? "超出预算" : "剩余预算" }}</text>
          <text>¥ {{ money(Math.abs(remaining)) }}</text>
        </view>
        <view>
          <text>人均消费</text>
          <text>¥ {{ money(activeMembers.length ? Math.round(total / activeMembers.length) : 0) }}</text>
        </view>
      </view>
    </view>
    <view v-if="state.budget && total >= state.budget * 0.8" class="budget-alert">{{ remaining < 0 ? "支出已超预算" : "预算已使用 " + Math.floor(total/state.budget*100) + "%" }}</view>
    <view class="spending-analysis">
      <button class="analysis-toggle" @click="expanded=!expanded" :aria-expanded="expanded" aria-label="预算详情">
        <view class="ledger-total"><text>总支出</text><text v-if="!expanded" class="ledger-figure">¥{{ compact(total) }}</text></view>
        <text>{{ expanded ? '收起 −' : '余额 ¥' + compact(remaining) + ' ＋' }}</text>
      </button>
      <view class="spending-bar" aria-label="各分类支出占比">
        <view
          v-for="(c, i) in categories"
          :key="c"
          :style="{
            width: (categoryTotal(c) / Math.max(total, 1)) * 100 + '%',
            background: categoryColors[i],
          }"
        />
      </view>
      <view class="spending-legend">
        <view v-for="(c, i) in categories" :key="c" v-show="!total || categoryTotal(c)" class="legend-item">
          <view class="legend-dot" :style="{ background: categoryColors[i] }" />
          <text>{{ c }} ({{ total ? Math.round((categoryTotal(c) / total) * 100) : 0 }}%)</text>
          <text class="legend-value">¥ {{ money(categoryTotal(c)) }}</text>
        </view>
      </view>
    </view>
    <view class="section-head ledger-head">
      <text class="section-title">账单</text>
    </view>
    <view class="ledger-tools"><view class="ledger-filters">
      <button
        role="button"
        v-for="c in filters"
        :key="c"
        :class="{ chosen: activeCategory === c }"
        @click="activeCategory = c"
      >
        {{ c === '全部' ? '全部明细' : c }}
      </button>
    </view>
    <button v-if="!readonly" role="button" class="wallet-add" aria-label="记一笔" @click="edit()">
      <UiIcon name="plus" :size="20" />
    </button>
    </view>
    <view v-for="group in billGroups" :key="group.date" class="bill-group">
      <view class="ledger-date">{{ group.date }} · {{ group.bills.length }} 笔</view>
      <view
        v-for="b in group.bills"
        :key="b.id"
        class="bill-row"
        @click="readonly ? null : edit(b)"
      >
        <view class="bill-symbol">
          <UiIcon :name="b.category === '交通' ? 'journey' : b.category === '住宿' ? 'wallet' : 'leaf'" />
        </view>
        <view class="bill-main">
          <text class="bill-title">{{ b.title }}</text>
          <text class="muted">{{ name(b.payer) }} 付款 · {{ b.participants.length }} 人分摊</text>
        </view>
        <text class="bill-amount">¥{{ compact(b.amount) }}</text>
      </view>
    </view>
    <view v-if="!billGroups.length" class="empty">
      {{ state.bills.length ? "这个分类还没有支出。" : "暂无账单" }}
    </view>

    <view v-if="readonly" class="notice">旅行已结束，账本仅可查看。</view>
    <view class="settlement">
      <view class="section-head">
        <view><text class="section-title">费用结算</text></view>
        <UiIcon name="wallet" />
      </view>
      <view v-for="t in settlement.transfers" :key="t.from + t.to" class="transfer">
        <text>{{ name(t.from) }}</text>
        <UiIcon name="arrow" :size="18" />
        <text>{{ name(t.to) }}</text>
        <text class="transfer-money">¥ {{ money(t.amount) }}</text>
      </view>
      <text v-if="!settlement.transfers.length" class="empty">无需转账</text>
      <button role="button" class="text-btn" @click="settlementInfoOpen = true">
        分摊明细
      </button>
    </view>

  </view>

  <ModalSheet v-if="settlementInfoOpen" title="分摊明细" @close="settlementInfoOpen = false">
    <view class="form">
      <view class="member-totals"><text>成员</text><text>已垫付</text><text>应承担</text></view><view class="member-totals" v-for="row in breakdown" :key="row.id"><text>{{row.name}}</text><text>¥{{money(row.paid)}}</text><text>¥{{money(row.share)}}</text></view><text>新账单默认选择当前同行成员，可选择参与分摊的人；历史账单保留原分摊成员。</text>
      <text>转账建议会简化结算，不保证最少次数；不会发起支付。</text>
      <text>已退出成员的历史账单和债务仍保留。</text>
    </view>
  </ModalSheet>
  <ModalSheet v-if="editing" :title="form.id ? '编辑账单' : '记一笔'" @close="editing = false">
    <view class="form">
      <label>消费名称<input v-model="form.title" maxlength="50" /></label>
      <label>金额（人民币）<input v-model="form.value" type="digit" placeholder="0.00" /></label>
      <text class="field-label">谁先付了钱？</text>
      <view class="chips">
        <button
          role="button"
          v-for="m in state.members"
          :key="m.id"
          :disabled="!!m.leftAt"
          :class="{ chosen: form.payer === m.id }"
          @click="form.payer = m.id"
        >
          {{ m.name }}{{ m.leftAt ? " · 已退出" : "" }}
        </button>
      </view>
      <view class="split-members">
        <text class="field-label">分摊成员</text>
        <view class="chips">
          <button v-for="m in state.members" :key="m.id" role="button"
            :class="{ chosen: form.participants.includes(m.id) }"
            :disabled="!!m.leftAt" @click="toggleParticipant(m.id)">
            {{ m.name }}{{ m.leftAt ? " · 已退出（保留历史）" : "" }}
          </button>
        </view>
      </view>
      <text class="field-label">消费分类</text>
      <view class="chips">
        <button
          role="button"
          v-for="c in categories"
          :key="c"
          :class="{ chosen: form.category === c }"
          @click="form.category = c"
        >
          {{ c }}
        </button>
      </view>
      <!-- #ifdef MP-WEIXIN -->
      <view class="pick-field">
        <text class="field-label">日期</text>
        <picker mode="date" :value="form.date" :start="state.startDate" :end="state.endDate" @change="form.date = $event.detail.value">
          <view class="pick-value">{{ form.date }}<text>⌄</text></view>
        </picker>
      </view>
      <!-- #endif -->
      <!-- #ifndef MP-WEIXIN -->
      <label>日期<input v-model="form.date" placeholder="YYYY-MM-DD" /></label>
      <!-- #endif -->
      <text v-if="error" class="error">{{ error }}</text>
      <button role="button" class="primary" @click="save">保存账单</button>
      <button v-if="form.id" role="button" class="danger-btn" @click="remove">删除账单</button>
    </view>
  </ModalSheet>
  <ModalSheet v-if="budgetOpen" title="调整预算" @close="budgetOpen = false">
    <view class="form">
      <label>团队总预算（人民币）<input v-model="budgetInput" type="digit" /></label>
      <text v-if="error" class="error">{{ error }}</text>
      <button role="button" class="primary" @click="saveBudget">保存预算</button>
    </view>
  </ModalSheet>
</template>
<script setup>
import { computed, ref, onMounted } from "vue";
import { state, clone, uid, workspace, activeMemberList, isLeftMember } from "../services/storage.js";
import { money, toCents, calculateSettlement } from "../utils/money.js";
import { trigger } from "../agent/Trigger.js";
import UiIcon from "../components/UiIcon.vue";
import ModalSheet from "../components/ModalSheet.vue";
const categoryColors = [
  "var(--sage-solid)",
  "var(--sage-dark)",
  "var(--ochre)",
  "var(--sand)",
  "var(--khaki)",
];
const categories = ["住宿", "餐饮", "交通", "门票", "其他"];
const activeMembers = activeMemberList;
const readonly = computed(() => state.status === "ended" || isLeftMember.value);
const expanded=ref(false);
const compact=n=>money(n).replace(/\.00$/, "");
const filters=computed(()=>["全部",...categories.filter(c=>categoryTotal(c)>0||activeCategory.value===c)]);
const activeCategory = ref("全部");
const settlementInfoOpen = ref(false);
const billGroups = computed(() => {
  const groups = new Map();
  for (const bill of state.bills) {
    if (activeCategory.value !== "全部" && bill.category !== activeCategory.value)
      continue;
    if (!groups.has(bill.date)) groups.set(bill.date, []);
    groups.get(bill.date).push(bill);
  }
  return [...groups]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, bills]) => ({ date, bills }));
});
const total = computed(() => state.bills.reduce((s, b) => s + b.amount, 0)),
  remaining = computed(() => state.budget - total.value),
  settlement = computed(() =>
    calculateSettlement(
      state.bills,
      state.members.map((m) => m.id),
    ),
  );
const editing = ref(false),
  form = ref({}),
  error = ref(""),
  budgetOpen = ref(false),
  budgetInput = ref("");
const breakdown = computed(()=>state.members.map(m=>{const paid=state.bills.reduce((sum,b)=>sum+(b.payer===m.id?b.amount:0),0);return {...m,paid,share:paid-settlement.value.balances[m.id]}}));
const name = (id) => state.members.find((m) => m.id === id)?.name || "成员";
const categoryTotal = (c) =>
  state.bills.filter((b) => b.category === c).reduce((s, b) => s + b.amount, 0);
function edit(b) {
  if (readonly.value) return;
  form.value = b
    ? {
        ...clone(b),
        value: (b.amount / 100).toFixed(2),
        participants: [...b.participants],
      }
    : {
        title: "",
        value: "",
        payer: workspace.memberId,
        participants: activeMembers.value.map((m) => m.id),
        category: "餐饮",
        date: state.startDate,
      };
  error.value = "";
  editing.value = true;
}
const props = defineProps({draft:Object});
const emit = defineEmits(["consumed"]);
onMounted(()=>{
  if(!props.draft) return;
  if(!readonly.value && props.draft.tripId===state.id && props.draft.owner===workspace.memberId){
    edit();
    Object.assign(form.value,props.draft.fields);
  }
  emit("consumed");
});
function toggleParticipant(id) {
  const members = form.value.participants;
  form.value.participants = members.includes(id) ? members.filter((x) => x !== id) : [...members, id];
}
function save() {
  try {
    if (!form.value.title.trim()) throw Error("请填写消费名称");
    const amount = toCents(form.value.value);
    if (!form.value.payer) throw Error("请选择付款人");
    if (!form.value.participants.length) throw Error("请选择分摊成员");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(form.value.date) ||
      isNaN(new Date(form.value.date).valueOf()) ||
      new Date(form.value.date).toISOString().slice(0, 10) !== form.value.date
    )
      throw Error("请输入有效日期 YYYY-MM-DD");
    if (form.value.date < state.startDate || form.value.date > state.endDate)
      throw Error("账单日期需在旅行期间");
    const existing = form.value.id
      ? state.bills.find((b) => b.id === form.value.id)
      : null;
    if (form.value.id && !existing)
      throw Error("这笔账单已被其他成员删除，请刷新后重新记录");
    const old = existing?.amount || 0;
    const bill = { ...clone(form.value), amount, id: form.value.id || uid() };
    delete bill.value;
    if (form.value.id) {
      const index = state.bills.findIndex((b) => b.id === form.value.id);
      if (index < 0)
        throw Error("这笔账单已被其他成员删除，请刷新后重新记录");
      state.bills.splice(index, 1, bill);
    } else state.bills.push(bill);
    if (Math.abs(amount - old) >= state.budget * 0.1) trigger(state, "budget");
    editing.value = false;
  } catch (e) {
    error.value = e.message;
  }
}
function remove() {
  uni.showModal({
    title: "删除账单",
    content: "结算建议将自动重新计算。确认删除？",
    success: (r) => {
      if (r.confirm) {
        const bill = state.bills.find((b) => b.id === form.value.id);
        if (!bill) {
          editing.value = false;
          return;
        }
        state.bills = state.bills.filter((b) => b.id !== form.value.id);
        if (bill.amount >= state.budget * 0.1) trigger(state, "budget");
        editing.value = false;
      }
    },
  });
}
function saveBudget() {
  try {
    if (readonly.value) return;
    const old = state.budget;
    state.budget = toCents(budgetInput.value);
    if (Math.abs(old - state.budget) >= old * 0.1) trigger(state, "budget");
    budgetOpen.value = false;
  } catch (e) {
    error.value = e.message;
  }
}
</script>
