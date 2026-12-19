import test from "node:test";
import assert from "node:assert/strict";
import {
  draftBill,
  mergeIdeas,
  calendarEvent,
  contextKey,
} from "../src/utils/assistant.js";
const members = [
  { id: "a", name: "小夏" },
  { id: "b", name: "小林" },
];
test("口述金额、付款人、双人均分", () => {
  const b = draftBill(
    "刚才吃饭花了三百二，小林付的，我们两个人平摊。",
    members,
    "a",
  );
  assert.deepEqual(b, {
    title: "餐饮",
    category: "餐饮",
    value: "320",
    payer: "b",
    participants: ["a", "b"],
  });
  assert.equal(draftBill("打车我付了三百零二元", members, "a").value, "302");
  assert.equal(draftBill("小林付了320.05元", members, "a").value, "320.05");
});
test("多金额与多人分摊不明时留空，预算不触发记账", () => {
  const b = draftBill(
    "付了20元和50元，两个人平摊",
    [...members, { id: "c", name: "小白" }],
    "a",
  );
  assert.deepEqual(b.participants, []);
  assert.equal(b.payer, "");
  assert.equal(b.value, "");
  assert.equal(draftBill("想吃200元以内的海鲜", members, "a"), null);
});
test("保留来源并去重，行程修改使攻略过时", () => {
  assert.equal(
    mergeIdeas("想去海边", "想去海边。\nhttps://example.org/a"),
    "想去海边\nhttps://example.org/a",
  );
  const t = { members, favorites: [], itinerary: [[]] };
  const before = contextKey(t);
  t.itinerary[0].push({ title: "沙坡尾" });
  assert.notEqual(contextKey(t), before);
});
test("按手机本地时间验证提前提醒", () => {
  const e = calendarEvent("放票", "2030-12-01", "09:00", 10, 0);
  assert.equal(e.alarmOffset, 600);
  assert.equal(e.startTime, new Date(2030, 11, 1, 9).getTime() / 1000);
  assert.throws(() => calendarEvent("票", "2030-02-30", "09:00", 10, 0));
  assert.throws(() =>
    calendarEvent("票", "2030-12-01", "09:00", 10, e.startTime * 1000 - 300000),
  );
});
