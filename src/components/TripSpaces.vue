<template>
  <ModalSheet
    :title="creating ? '创建旅行' : '旅行空间'"
    @close="$emit('close')"
    ><view class="form"
      ><template v-if="!creating"
        ><button
          role="button"
          v-for="trip in workspace.trips"
          :key="trip.id"
          class="trip-option"
          @click="enter(trip.id)"
        >
          <view
            ><text class="section-title">{{ trip.name }}</text
            ><text class="muted"
              >{{ trip.startDate }} — {{ trip.endDate }} ·
              {{ trip.members.length }} 人</text
            ></view
          ><text>{{
            trip.id === workspace.activeTripId ? "当前" : "进入"
          }}</text></button
        ><button role="button" class="primary" @click="creating = true">
          创建旅行
        </button></template
      ><template v-else
        ><label
          >旅行名称<input
            v-model="form.name"
            @blur="form.name = $event.detail.value"
            maxlength="40" /></label
        ><label
          >目的地<input
            v-model="form.destination"
            @blur="form.destination = $event.detail.value"
            maxlength="30" /></label
        ><label
          >开始日期<input
            v-model="form.startDate"
            @blur="form.startDate = $event.detail.value"
            placeholder="YYYY-MM-DD" /></label
        ><label
          >结束日期<input
            v-model="form.endDate"
            @blur="form.endDate = $event.detail.value"
            placeholder="YYYY-MM-DD" /></label
        ><label
          >团队预算（元）<input
            v-model="form.budget"
            @blur="form.budget = $event.detail.value"
            type="digit" /></label
        ><text class="muted">本地示例不跨设备同步；真实成员请从联网协作创建旅行。</text
        ><text class="error">{{ error }}</text
        ><button role="button" class="primary" @click="create">
          创建并进入</button
        ><button role="button" class="secondary" @click="creating = false">
          取消
        </button></template
      ></view
    ></ModalSheet
  >
</template>
<script setup>
import { ref } from "vue";
import { workspace, switchTrip, addTrip } from "../services/storage.js";
import { toCents } from "../utils/money.js";
import ModalSheet from "./ModalSheet.vue";
const emit = defineEmits(["close"]);
const creating = ref(false),
  error = ref(""),
  form = ref({
    name: "",
    destination: "",
    startDate: "2026-12-12",
    endDate: "2026-12-13",
    budget: "2400",
  });
function enter(id) {
  switchTrip(id);
  emit("close");
}
function create() {
  try {
    addTrip({ ...form.value, budget: toCents(form.value.budget) });
    emit("close");
  } catch (e) {
    error.value = e.message;
  }
}
</script>
