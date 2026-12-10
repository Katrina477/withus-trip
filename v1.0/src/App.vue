<script setup>
import { onLaunch } from "@dcloudio/uni-app";
import { restoreSession } from "./services/connection.js";
onLaunch(() => {
  uni.setLocale("zh-Hans");
  restoreSession();
});
</script>
<style>
@import "./styles/global.css";
@import "./styles/variant.css";
/* #ifdef H5 */
@import "./styles/h5.css";
/* #endif */
</style>
