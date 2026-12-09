<template>
  <view class="overlay" @click.self="$emit('close')"
    ><view class="sheet"
      ><view class="section-head"
        ><view
          ><text v-if="englishTitle" class="sheet-english">{{
            englishTitle
          }}</text
          ><text :class="englishTitle ? 'sheet-subtitle' : 'sheet-title'">{{
            title
          }}</text></view
        ><button
          role="button"
          tabindex="0"
          @keydown.enter="$event.target.click()"
          class="icon-btn"
          aria-label="关闭"
          @click="$emit('close')"
        >
          <UiIcon name="close" /></button></view
      ><scroll-view scroll-y class="sheet-body"><slot /></scroll-view></view
  ></view>
</template>
<script setup>
import { computed } from "vue";
import UiIcon from "./UiIcon.vue";
const props = defineProps({ title: String });
const englishTitle = computed(() =>
  ["新增行程", "添加行程"].includes(props.title) ? "Add New Plan" : "",
);
defineEmits(["close"]);
</script>
