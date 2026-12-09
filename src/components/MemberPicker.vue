<template>
  <view class="member-picker"
    ><text class="muted">模拟身份</text
    ><view class="chips"
      ><button
        role="button"
        v-for="m in state.members"
        :key="m.id"
        :class="{ chosen: workspace.memberId === m.id }"
        :aria-label="'切换为' + m.name"
        :disabled="connection.active"
        @click="workspace.memberId = m.id"
      >
        {{ m.name }}
      </button></view
    ></view
  >
</template>
<script setup>
import { connection } from "../services/connection.js";
import { state, workspace } from "../services/storage.js";
</script>
