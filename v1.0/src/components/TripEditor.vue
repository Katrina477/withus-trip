<template>
  <ModalSheet :title="trip ? '编辑旅行' : '创建旅行'" @close="$emit('close')">
    <view class="form">
      <label>目的地<input v-model="form.destination" maxlength="30" placeholder="例如：苏州" /></label>
      <template v-if="trip">
        <view class="form-columns">
          <label>开始日期<input v-model="form.startDate" placeholder="YYYY-MM-DD" /></label>
          <label>结束日期<input v-model="form.endDate" placeholder="YYYY-MM-DD" /></label>
        </view>
        <label>团队预算（元）<input v-model="form.budget" type="digit" placeholder="例如：2000" /></label>
      </template>
      <text v-else class="muted">只需要目的地；日期和预算可在创建后修改。</text>
      <text v-if="error" class="error">{{ error }}</text>
      <button role="button" class="primary" :disabled="busy" @click="save">
        {{ busy ? "保存中…" : trip ? "保存旅行信息" : "创建并进入" }}
      </button>
    </view>
  </ModalSheet>
</template>
<script setup>
import { ref } from "vue";
import ModalSheet from "./ModalSheet.vue";
import { toCents } from "../utils/money.js";
import { dates } from "../data/trips.js";
import { connection, api, flushPending, fetchLatestTrip } from "../services/connection.js";
import { addTrip, updateLocalTrip, enterOnline } from "../services/storage.js";
const props = defineProps({
  trip: { type: Object, default: null },
  online: { type: Boolean, default: false },
});
const emit = defineEmits(["close", "saved"]);
const today = new Date().toLocaleDateString("sv-SE");
const plus = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE");
};
const form = ref(
  props.trip
    ? {
        destination: props.trip.destination,
        startDate: props.trip.startDate,
        endDate: props.trip.endDate,
        budget: String(props.trip.budget / 100),
      }
    : {
        destination: "",
        startDate: today,
        endDate: plus(1),
        budget: "2000",
      },
);
const error = ref(""),
  busy = ref(false);
async function save() {
  if (busy.value) return;
  error.value = "";
  busy.value = true;
  try {
    const destination = form.value.destination.trim();
    if (!destination) throw Error("请填写目的地");
    dates(form.value.startDate, form.value.endDate);
    const budget = toCents(form.value.budget);
    if (props.online) {
      if (props.trip) {
        await flushPending();
        await fetchLatestTrip();
        const data = await api("updateTrip", {
          tripId: connection.trip.id,
          version: connection.trip.version,
          form: {
            destination,
            startDate: form.value.startDate,
            endDate: form.value.endDate,
            budget,
          },
          confirmed: true,
        });
        enterOnline(data);
      } else {
        const data = await api("createTrip", {
          form: {
            name: destination,
            destination,
            startDate: form.value.startDate,
            endDate: form.value.endDate,
            budget,
          },
        });
        enterOnline(data);
      }
    } else if (props.trip) {
      updateLocalTrip({
        name: destination,
        destination,
        startDate: form.value.startDate,
        endDate: form.value.endDate,
        budget,
      });
    } else {
      addTrip({
        name: destination,
        destination,
        startDate: form.value.startDate,
        endDate: form.value.endDate,
        budget,
      });
    }
    emit("saved");
    emit("close");
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
</script>
