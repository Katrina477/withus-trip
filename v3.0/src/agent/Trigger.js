import { analyzeSchedule, optimizeSchedule } from "../utils/schedule.js";
export function trigger(state, event, day = 1) {
  day = Math.max(0, Math.min(day, state.itinerary.length - 1));
  if (state.settings.mode === "quiet" && event !== "requested") return null;
  const report = analyzeSchedule(state.itinerary[day]);
  const message =
    event === "budget"
      ? "账本有明显变化，可以查看预算与分摊。"
      : event === "status"
        ? "已收到你的状态。可以给下一段旅程留一点自由时间。"
        : report.issues.length
          ? `Day ${day + 1} 有 ${report.issues.length} 项值得留意的安排。`
          : "目前安排较从容，记得留一点随心的空间。";
  let draft = null,
    draftError = "";
  if (state.settings.mode === "butler") {
    try {
      draft = optimizeSchedule(state.itinerary[day]);
    } catch (e) {
      draftError = e.message;
    }
  }
  const result = {
    id: Date.now(),
    event,
    message,
    day,
    draft,
    draftError,
  };
  state.events.unshift(result);
  state.events = state.events.slice(0, 8);
  state.dismissed = false;
  return result;
}
