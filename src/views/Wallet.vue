<template>
  <view class="page wallet-page"
    ><view class="page-heading"
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="icon-btn outlined wallet-add"
        aria-label="新增账单"
        @click="edit()"
      >
        <UiIcon name="plus" /></button></view
    ><view class="section-head analysis-heading"
      ><view
        ><text class="section-title">总支出 ¥ {{ money(total) }}</text></view
      ><text class="muted">预算 ¥ {{ money(state.budget) }}</text></view
    ><view class="spending-analysis">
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
        <view v-for="(c, i) in categories" :key="c" class="legend-item">
          <view class="legend-dot" :style="{ background: categoryColors[i] }" />
          <text
            >{{ c }} ·
            {{
              total ? Math.round((categoryTotal(c) / total) * 100) : 0
            }}%</text
          >
          <text class="legend-value">¥ {{ money(categoryTotal(c)) }}</text>
        </view>
      </view> </view
    ><view class="section-head ledger-head"
      ><text class="section-title">账单</text
      ><text class="muted">{{ state.bills.length }} 笔支出</text></view
    ><view class="ledger-filters">
      <button
        role="button"
        v-for="c in ['全部', ...categories]"
        :key="c"
        :class="{ chosen: activeCategory === c }"
        @click="activeCategory = c"
      >
        {{ c }}
      </button>
    </view>
    <view v-for="group in billGroups" :key="group.date" class="bill-group">
      <view class="ledger-date"
        >{{ group.date }} · {{ group.bills.length }} 笔</view
      >
      <view
        v-for="b in group.bills"
        :key="b.id"
        class="bill-row"
        @click="edit(b)"
        ><view class="bill-symbol"
          ><UiIcon
            :name="
              b.category === '交通'
                ? 'journey'
                : b.category === '住宿'
                  ? 'wallet'
                  : 'leaf'
            " /></view
        ><view class="bill-main"
          ><text class="bill-title">{{ b.title }}</text
          ><text class="muted"
            >{{ name(b.payer) }} 付款 · {{ b.participants.length }} 人分摊</text
          ></view
        ><text class="bill-amount">¥ {{ money(b.amount) }}</text></view
      ></view
    ><view v-if="!billGroups.length" class="empty">{{
      state.bills.length
        ? "这个分类还没有支出。"
        : "还没有账单，记下旅途的第一笔吧。"
    }}</view
    ><button
      role="button"
      tabindex="0"
      @keydown.enter="$event.target.click()"
      class="add-row"
      @click="edit()"
    >
      <UiIcon name="plus" :size="18" /> 记一笔</button
    ><view class="settlement"
      ><view class="section-head"
        ><view><text class="section-title">结算建议</text></view
        ><UiIcon name="wallet" /></view
      ><text class="muted"
        >按实际参与成员分摊 · {{ settlement.transfers.length }} 次建议转账</text
      ><view
        v-for="t in settlement.transfers"
        :key="t.from + t.to"
        class="transfer"
        ><text>{{ name(t.from) }}</text
        ><UiIcon name="arrow" :size="18" /><text>{{ name(t.to) }}</text
        ><text class="transfer-money">¥ {{ money(t.amount) }}</text></view
      ><text v-if="!settlement.transfers.length" class="empty"
        >目前已平衡，不需要转账。</text
      ><button
        role="button"
        class="text-btn"
        @click="settlementInfoOpen = true"
      >
        结算说明
      </button></view
    ><view class="budget-panel"
      ><view class="section-head"
        ><text>总支出</text
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          class="light-btn"
          @click="
            budgetInput = String(state.budget / 100);
            budgetOpen = true;
            error = '';
          "
        >
          调整预算
        </button></view
      ><text class="budget-amount"
        ><text class="currency">¥</text> {{ money(total) }}</text
      ><view class="budget-track"
        ><view
          :style="{
            width: Math.min(100, (total / state.budget) * 100) + '%',
          }" /></view
      ><view class="budget-stats"
        ><view
          ><text>预算</text><text>¥ {{ money(state.budget) }}</text></view
        ><view
          ><text>{{ remaining < 0 ? "超出预算" : "剩余预算" }}</text
          ><text>¥ {{ money(Math.abs(remaining)) }}</text></view
        ><view
          ><text>人均消费</text
          ><text
            >¥ {{ money(Math.round(total / state.members.length)) }}</text
          ></view
        ></view
      ></view
    ></view
  >
  <ModalSheet
    v-if="settlementInfoOpen"
    title="结算说明"
    @close="settlementInfoOpen = false"
  >
    <view class="form"
      ><text>按账单中的参与成员分摊，余分按所选成员顺序分配。</text
      ><text>转账建议会简化结算，不保证最少次数；不会发起支付。</text></view
    >
  </ModalSheet>
  <ModalSheet
    v-if="editing"
    :title="form.id ? '编辑账单' : '记一笔'"
    @close="editing = false"
    ><view class="form"
      ><label
        >消费名称<input
          v-model="form.title"
          @blur="form.title = $event.detail.value"
          placeholder="例如：午餐"
          maxlength="50" /></label
      ><label
        >金额（人民币）<input
          v-model="form.value"
          @blur="form.value = $event.detail.value"
          type="digit"
          placeholder="0.00" /></label
      ><text class="field-label">谁先付了钱？</text
      ><view class="chips"
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          v-for="m in state.members"
          :key="m.id"
          :class="{ chosen: form.payer === m.id }"
          @click="form.payer = m.id"
        >
          {{ m.name }}
        </button></view
      ><view class="section-head"
        ><text class="field-label">哪些人一起分摊？</text
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          class="text-btn"
          @click="form.participants = state.members.map((m) => m.id)"
        >
          全员均摊
        </button></view
      ><view class="chips"
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          v-for="m in state.members"
          :key="m.id"
          :class="{ chosen: form.participants.includes(m.id) }"
          @click="toggle(m.id)"
        >
          {{ m.name }}
        </button></view
      ><text class="muted">在所选成员之间平均分摊，至少选择一人。</text
      ><text class="field-label">消费分类</text
      ><view class="chips"
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          v-for="c in categories"
          :key="c"
          :class="{ chosen: form.category === c }"
          @click="form.category = c"
        >
          {{ c }}
        </button></view
      ><label
        >日期<input
          v-model="form.date"
          @blur="form.date = $event.detail.value"
          placeholder="YYYY-MM-DD" /></label
      ><text class="error">{{ error }}</text
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="primary"
        @click="save"
      >
        保存账单</button
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        v-if="form.id"
        class="danger-btn"
        @click="remove"
      >
        删除账单
      </button></view
    ></ModalSheet
  >
  <ModalSheet v-if="budgetOpen" title="调整预算" @close="budgetOpen = false"
    ><view class="form"
      ><label
        >团队总预算（人民币）<input
          v-model="budgetInput"
          @blur="budgetInput = $event.detail.value"
          type="digit" /></label
      ><text class="error">{{ error }}</text
      ><button
        role="button"
        tabindex="0"
        @keydown.enter="$event.target.click()"
        class="primary"
        @click="saveBudget"
      >
        保存预算
      </button></view
    ></ModalSheet
  >
</template>
<script setup>
import { ref, computed } from "vue";
import { state, clone, uid, workspace } from "../services/storage.js";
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
const activeCategory = ref("全部");
const settlementInfoOpen = ref(false);
const billGroups = computed(() => {
  const groups = new Map();
  for (const bill of state.bills) {
    if (
      activeCategory.value !== "全部" &&
      bill.category !== activeCategory.value
    )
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
const name = (id) => state.members.find((m) => m.id === id)?.name;
const categoryTotal = (c) =>
  state.bills.filter((b) => b.category === c).reduce((s, b) => s + b.amount, 0);
function edit(b) {
  form.value = b
    ? { ...clone(b), value: (b.amount / 100).toFixed(2) }
    : {
        title: "",
        value: "",
        payer: workspace.memberId,
        participants: state.members.map((m) => m.id),
        category: "餐饮",
        date: state.startDate,
      };
  error.value = "";
  editing.value = true;
}
function toggle(id) {
  form.value.participants = form.value.participants.includes(id)
    ? form.value.participants.filter((x) => x !== id)
    : [...form.value.participants, id];
}
function save() {
  try {
    if (!form.value.title.trim()) throw Error("请填写消费名称");
    const amount = toCents(form.value.value);
    if (!form.value.participants.length) throw Error("请至少选择一位分摊成员");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(form.value.date) ||
      isNaN(new Date(form.value.date).valueOf()) ||
      new Date(form.value.date).toISOString().slice(0, 10) !== form.value.date
    )
      throw Error("请输入有效日期 YYYY-MM-DD");
    const old = form.value.id
      ? state.bills.find((b) => b.id === form.value.id).amount
      : 0;
    const bill = { ...clone(form.value), amount, id: form.value.id || uid() };
    delete bill.value;
    if (form.value.id)
      state.bills.splice(
        state.bills.findIndex((b) => b.id === form.value.id),
        1,
        bill,
      );
    else state.bills.push(bill);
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
        const amount = state.bills.find((b) => b.id === form.value.id).amount;
        state.bills = state.bills.filter((b) => b.id !== form.value.id);
        if (amount >= state.budget * 0.1) trigger(state, "budget");
        editing.value = false;
      }
    },
  });
}
function saveBudget() {
  try {
    const old = state.budget;
    state.budget = toCents(budgetInput.value);
    if (Math.abs(old - state.budget) >= old * 0.1) trigger(state, "budget");
    budgetOpen.value = false;
  } catch (e) {
    error.value = e.message;
  }
}
</script>
