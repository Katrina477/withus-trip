<template>
  <ModalSheet :title="trip ? '编辑旅行' : '创建旅行'" @close="$emit('close')">
    <view class="form">
      <label v-if="!online && !trip && !workspace.profile">昵称<input v-model="nickname" maxlength="20" /></label>
      <label>目的地<input v-model="form.destination" maxlength="30" /></label>

        <view class="form-columns">
          <!-- #ifdef MP-WEIXIN -->
          <view class="pick-field">
            <text class="field-label">开始日期</text>
            <picker mode="date" :value="form.startDate" @change="form.startDate = $event.detail.value">
              <view class="pick-value">{{ form.startDate }}<text>⌄</text></view>
            </picker>
          </view>
          <!-- #endif -->
          <!-- #ifndef MP-WEIXIN -->
          <label>开始日期<input v-model="form.startDate" placeholder="YYYY-MM-DD" /></label>
          <!-- #endif -->
          <!-- #ifdef MP-WEIXIN -->
          <view class="pick-field">
            <text class="field-label">结束日期</text>
            <picker mode="date" :value="form.endDate" @change="form.endDate = $event.detail.value">
              <view class="pick-value">{{ form.endDate }}<text>⌄</text></view>
            </picker>
          </view>
          <!-- #endif -->
          <!-- #ifndef MP-WEIXIN -->
          <label>结束日期<input v-model="form.endDate" placeholder="YYYY-MM-DD" /></label>
          <!-- #endif -->
        </view>
        <label>团队预算（元）<input v-model="form.budget" type="digit" /></label>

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
import { localDay } from "../utils/calendar.js";
import { dates } from "../data/trips.js";
import { connection, api, flushPending, fetchLatestTrip } from "../services/connection.js";
import { workspace, saveProfile, addTrip, updateLocalTrip, enterOnline } from "../services/storage.js";
const props = defineProps({
  trip: { type: Object, default: null },
  online: { type: Boolean, default: false },
});
const emit = defineEmits(["close", "saved"]);
const nickname = ref("");
const now = new Date();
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
        startDate: localDay(now),
        endDate: localDay(now, 1),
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
      if (!workspace.profile) saveProfile(nickname.value);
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
