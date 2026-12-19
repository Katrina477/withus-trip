<template>
  <view class="page empty-trip">
    <text class="page-title">{{ connection.user ? "还没有旅行" : "开始一趟旅行" }}</text>

    <view class="empty-actions">
      <button role="button" class="primary" @click="$emit('create')">
        创建旅行
      </button>
      <button
        v-if="connection.user"
        role="button"
        class="secondary"
        @click="$emit('spaces')"
      >
        加入旅行 / 我的旅行
      </button>
      <button
        v-else
        role="button"
        class="secondary"
        @click="$emit('sample')"
      >
        载入双人示例
      </button>
    </view>

  </view>
</template>
<script setup>
import { connection } from "../services/connection.js";
defineEmits(["create", "spaces", "sample"]);
</script>
