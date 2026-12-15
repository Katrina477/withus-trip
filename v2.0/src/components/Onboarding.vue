<template>
  <view class="onboarding">
    <view class="onboarding-head">
      <text class="onboarding-brand">With<text class="brand-us">Us</text></text>
    </view>
    <view class="onboarding-card">
      <view class="segmented">
        <button :class="{chosen: mode === 'login'}" @click="mode = 'login'">登录</button>
        <button :class="{chosen: mode === 'register'}" @click="mode = 'register'">注册</button>
      </view>
      <label>账号<input id="account-email" v-model="email" @input="email = inputValue($event)" @blur="email = inputValue($event)" /></label>
      <label>密码<view class="password-line"><input id="account-password" v-model="password" :password="!visible" @input="password = inputValue($event)" @blur="password = inputValue($event)" :placeholder="mode === 'register' ? '至少 10 位' : ''" /><button class="reveal" @click="visible = !visible">{{ visible ? "隐藏" : "显示" }}</button></view></label>
      <label v-if="mode === 'register' || localName">昵称<input id="account-name" v-model="name" maxlength="20" @input="name = inputValue($event)" @blur="name = inputValue($event)" /></label>
      <button class="primary" :disabled="busy" @click="authenticate">{{ busy ? '正在连接…' : mode === 'login' ? '登录账号' : '注册账号' }}</button>
    </view>
    <text v-if="error" class="error">{{ error }}</text>
    <view class="onboarding-links">
      <button class="text-btn" :disabled="busy" @click="local">仅在本机使用</button>
      <button class="text-btn" :disabled="busy" @click="$emit('sample')">体验双人旅行</button>
      <button v-if="canClose" class="text-btn" :disabled="busy" @click="$emit('close')">返回当前旅行</button>
    </view>
  </view>
</template>
<script setup>
import { ref } from "vue";
import { api, connection, setSessionToken, changeSession } from "../services/connection.js";
import { enterOnline } from "../services/storage.js";
defineProps({ canClose: Boolean });
const emit = defineEmits(["local", "sample", "authenticated", "close"]);
const visible = ref(false), localName = ref(false);
const mode = ref("login"), email = ref(""), password = ref(""), name = ref(""), error = ref(""), busy = ref(false);
const inputValue = (event) => event.detail?.value ?? event.target?.value ?? "";
function latest(id, fallback) {
  // #ifdef H5
  if (typeof document !== "undefined") {
    const element = document.getElementById(id);
    const input = element?.querySelector("input") || element;
    if (typeof input?.value === "string") return input.value;
  }
  // #endif
  return fallback;
}
async function authenticate() {
  if (busy.value) return;
  email.value = latest("account-email", email.value).trim();
  password.value = latest("account-password", password.value);
  name.value = latest("account-name", name.value).trim();
  error.value = "";
  if (!email.value || !password.value || (mode.value === "register" && !name.value)) {
    error.value = "请填写账号、密码；注册时还需填写昵称";
    return;
  }
  busy.value = true;
  try {
    const result = await api(mode.value, {username: email.value, password: password.value, name: name.value, avatar: "sage"});
    setSessionToken(result.token);
    changeSession();
    connection.user = result.user;
    password.value = "";
    const trips = await api("listTrips");
    if (trips.length) enterOnline(await api("getTrip", {tripId: trips[0].id}));
    emit("authenticated");
  } catch (e) { error.value = e.message; }
  finally { busy.value = false; }
}
function local() {
  localName.value = true;
  name.value = latest("account-name", name.value).trim();
  if (!name.value) { error.value = "本机使用请填写昵称"; return; }
  emit("local", name.value, "sage");
}
</script>

