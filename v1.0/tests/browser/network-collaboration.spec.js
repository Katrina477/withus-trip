import { test, expect } from "@playwright/test";
import {
  btn, sheet, input, startOnlineTrip, joinOnlineTrip, openPanel, closePanel, refresh,
  waitSaved, addFavorite, addBill, addActivity, confirmModal,
} from "./helpers.js";

const baseURL = process.env.WITHUS_TEST_URL || "http://127.0.0.1:5174";

test("two guest identities complete the classroom journey with shared edits and permissions", async ({ browser }) => {
  test.setTimeout(240000);
  const ca = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const cb = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const a = await ca.newPage();
  const b = await cb.newPage();

  await startOnlineTrip(a, { name: "甲同学", destination: "苏州" });
  const panel = await openPanel(a);
  const code = (await panel.locator(".invite-code").innerText()).trim();
  expect(code).toMatch(/^[A-F0-9]{36}$/);
  await closePanel(a);

  await joinOnlineTrip(b, { name: "乙同学", code, destination: "苏州" });
  await expect(b.locator(".member-strip")).toContainText("甲同学");

  await refresh(a);
  await expect(a.locator(".member-strip")).toContainText("乙同学");

  // Both real accounts can change their own nickname and members see it.
  await a.locator(".identity-button").click();
  await input(sheet(a), "昵称").fill("甲新名");
  await btn(sheet(a), "保存资料").click();
  await expect(sheet(a)).toContainText("资料已更新");
  await btn(sheet(a), "关闭").click();
  await refresh(b);
  await expect(b.locator(".member-strip")).toContainText("甲新名");

  await b.locator(".identity-button").click();
  await input(sheet(b), "昵称").fill("乙新名");
  await btn(sheet(b), "保存资料").click();
  await expect(sheet(b)).toContainText("资料已更新");
  await btn(sheet(b), "关闭").click();
  await refresh(a);
  await expect(a.locator(".member-strip")).toContainText("乙新名");

  // Shared status: each member sets their own, everyone can see it.
  await btn(a, "我们", true).click();
  await btn(a, "有点累").click();
  await waitSaved(a);
  await refresh(b);
  await btn(b, "我们", true).click();
  await expect(b.locator(".status-list")).toContainText("甲新名");
  await expect(b.locator(".status-list")).toContainText("有点累");
  await btn(b, "很开心").click();
  await waitSaved(b);
  await refresh(a);
  await expect(a.locator(".status-list")).toContainText("乙新名");
  await expect(a.locator(".status-list")).toContainText("很开心");
  await btn(a, "旅行", true).click();

  // Shared favorites, likes and bill settlement.
  await addFavorite(a, "平江路", "晚上去");
  await waitSaved(a);
  await refresh(b);
  await btn(b, "旅行", true).click();
  await b.getByRole("button", { name: "想去平江路", exact: true }).click();
  await waitSaved(b);
  await refresh(a);
  await expect(a.getByRole("button", { name: "想去平江路", exact: true })).toContainText("1");

  await btn(b, "账本", true).click();
  await addBill(b, { title: "共同晚餐", amount: "88.01" });
  await waitSaved(b);
  await refresh(a);
  await btn(a, "账本", true).click();
  await expect(a.locator(".bill-main")).toContainText("共同晚餐");
  await expect(a.locator(".transfer-money")).toContainText("44.01");

  // Shared itinerary and a rule-based health check requiring both confirmations.
  await btn(a, "行程", true).click();
  await addActivity(a, { title: "博物馆", start: "09:00", end: "11:00", location: "市中心" });
  await addActivity(a, { title: "平江路", start: "11:10", end: "12:00", location: "老城" });
  await waitSaved(a);
  await refresh(b);
  await btn(a, "行程体检").click();
  await btn(sheet(a), "运行体检").click();
  await expect(sheet(a)).toContainText("规则分析（未使用模型）");
  await btn(sheet(a), "分享为待确认方案").click();
  await confirmModal(a);
  await expect(sheet(a)).toContainText("已确认 0 / 2 人");
  await btn(sheet(a), "以我身份确认").click();
  await confirmModal(a);
  await expect(sheet(a)).toContainText("已确认 1 / 2 人");
  await btn(sheet(a), "关闭").click();

  await refresh(b);
  await btn(b, "行程", true).click();
  await b.locator(".proposal-row").first().click();
  await expect(sheet(b)).toContainText("以我身份确认");
  await btn(sheet(b), "以我身份确认").click();
  await confirmModal(b);
  await expect(btn(sheet(b), "应用已确认方案")).toBeEnabled();
  await btn(sheet(b), "应用已确认方案").click();
  await confirmModal(b);
  await btn(sheet(b), "关闭").click();
  await refresh(a);
  await btn(a, "行程", true).click();
  await expect(a.locator(".time-col").first()).toContainText("09:30");

  // A suggestion is published directly and appears in the shared list.
  const suggestion = "建议下午留一小时自由休息，再一起确认是否减少景点。";
  await btn(a, "我们", true).click();
  await btn(a, "提出建议").click();
  await a.locator(".sheet textarea").first().fill(suggestion);
  await btn(sheet(a), "发布建议").click();
  await confirmModal(a);
  await expect(sheet(a)).toContainText("建议已发布");
  await btn(sheet(a), "关闭").click();
  await refresh(b);
  await btn(b, "我们", true).click();
  await expect(b.locator(".proposal-row").last()).toContainText(suggestion);
  await expect(b.locator(".proposal-row").last()).toContainText("成员建议");

  // Shared tasks: add, claim, complete and see the updated names.
  await btn(a, "我们", true).click();
  await btn(a, "添加").click();
  await sheet(a).locator("textarea").fill("确认返程车次");
  await btn(sheet(a), "保存任务").click();
  await waitSaved(a);
  await refresh(b);
  await btn(b, "我们", true).click();
  const task = b.locator(".task-row").filter({ hasText: "确认返程车次" });
  await task.getByRole("button", { name: "我来认领" }).click();
  await confirmModal(b);
  await waitSaved(b);
  await refresh(a);
  await expect(a.locator(".task-row").filter({ hasText: "确认返程车次" })).toContainText("乙新名");
  await task.getByRole("button", { name: "标记完成" }).click();
  await waitSaved(b);
  await refresh(a);
  await expect(a.locator(".task-row").filter({ hasText: "确认返程车次" })).toContainText("已完成");

  // Reload restores the server session and the selected trip.
  await b.reload();
  await expect(b.locator(".trip-cover")).toContainText("苏州", { timeout: 12000 });
  await expect(b.locator(".identity-button")).toContainText("乙新名");

  // A third real member joins, sees history without inheriting old bills, then leaves.
  const cc = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const c = await cc.newPage();
  await joinOnlineTrip(c, { name: "丙同学", code, destination: "苏州" });
  await refresh(a);
  await btn(a, "旅行", true).click();
  await expect(a.locator(".member-strip")).toContainText("丙同学");
  await btn(c, "账本", true).click();
  const billText = await c.locator(".bill-row").filter({ hasText: "共同晚餐" }).innerText();
  expect(billText).toContain("2 人分摊");
  await addBill(c, { title: "三人晚餐", amount: "99" });
  await waitSaved(c);
  await refresh(a);
  await btn(a, "账本", true).click();
  await expect(a.locator(".bill-row").filter({ hasText: "三人晚餐" })).toContainText("3 人分摊");
  await btn(c, "我们", true).click();
  await btn(c, "管理").click();
  await btn(sheet(c), "退出旅行").click();
  await confirmModal(c);
  await expect(c.locator(".empty-trip")).toBeVisible();
  await refresh(a);
  await btn(a, "旅行", true).click();
  await expect(a.locator(".member-strip")).not.toContainText("丙同学");

  await ca.close();
  await cb.close();
  await cc.close();
});
