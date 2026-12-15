<template>
  <image
    class="ui-icon"
    :style="{ width: size + 'px', height: size + 'px' }"
    :src="source"
  />
</template>
<script setup>
import { computed } from "vue";
const props = defineProps({
  name: String,
  size: { default: 22 },
  color: { default: "#365644" },
});
const paths = {
  journey: "M3 5h6l3 3 3-3h6v15h-6l-3 2-3-2H3z M12 8v14",
  itinerary:
    "M7 3v4M17 3v4M3 10h18M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2 M7 14h3M14 14h3M7 17h3",
  wallet: "M3 6h17v15H3zM3 6V3h14v3M15 11h6v5h-6z",
  together:
    "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M1 22v-3a7 7 0 0 1 14 0v3M17 4a4 4 0 0 1 0 8M18 15a6 6 0 0 1 5 6",
  heart: "M12 21S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 13-10 13z",
  plus: "M12 4v16M4 12h16",
  spark: "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z",
  pin: "M12 22S4 13 4 9a8 8 0 0 1 16 0c0 4-8 13-8 13zM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  close: "M5 5l14 14M19 5L5 19",
  check: "M4 12l5 5L20 6",
  arrow: "M5 12h14M13 6l6 6-6 6",
  leaf: "M20 3C7 2 2 8 5 15s15 7 15-12zM5 21L16 8",
  clock: "M12 8v5l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
};
const source = computed(
  () =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${props.color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[props.name] || paths.spark}"/></svg>`)}`,
);
</script>
