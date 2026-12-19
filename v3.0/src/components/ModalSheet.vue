<template>
  <view class="overlay" @click.self="$emit('close')"
    ><view class="sheet" @click.stop
      ><view class="section-head"
        ><view><text class="sheet-title">{{ title }}</text></view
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
import { onMounted, onUnmounted } from "vue";
import { connection } from "../services/connection.js";
onMounted(()=>connection.sheets++);
onUnmounted(()=>connection.sheets--);
import UiIcon from "./UiIcon.vue";
defineProps({ title: String });
defineEmits(["close"]);
</script>
