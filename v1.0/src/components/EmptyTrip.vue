<template>
  <view class="page empty-trip">
    <text class="page-title">{{ connection.user ? "还没有旅行" : "开始一趟旅行" }}</text>
    <text class="muted">{{
      connection.user
        ? "创建一趟新的旅行，或用邀请码加入旅伴的旅行。"
        : "创建一趟本机旅行，或先看看示例。"
    }}</text>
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
    <button
      v-if="connection.user"
      role="button"
      class="text-btn"
      @click="$emit('spaces')"
    >
      旅行管理
    </button>
  </view>
</template>
<script setup>
import { connection } from "../services/connection.js";
defineEmits(["create", "spaces", "sample"]);
</script>
