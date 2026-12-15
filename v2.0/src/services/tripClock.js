import { ref, computed } from "vue";
import { localDay, localTime } from "../utils/calendar.js";

const now = ref(new Date());
export const today = computed(() => localDay(now.value));
export const currentTime = computed(() => localTime(now.value));
export function updateClock() {
  now.value = new Date();
}
