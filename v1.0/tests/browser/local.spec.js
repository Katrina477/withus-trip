import { test, expect } from "@playwright/test";
import {
  btn, sheet, input, fresh, startLocal, createLocalTrip, addFavorite, addActivity,
  addBill, addTask, confirmModal,
} from "./helpers.js";

test("local product supports profile, companion, favorites, itinerary, budget, bills and tasks", async ({ page }) => {
  test.setTimeout(120000);
  await fresh(page);
  await startLocal(page, "原昵称");
  await createLocalTrip(page, { destination: "杭州" });

  await addFavorite(page, "西湖", "傍晚散步");
  await page.getByText("西湖", { exact: true }).click();
  await btn(page, "编辑收藏").click();
  await input(sheet(page), "备注").fill("傍晚一起看日落");
  await btn(sheet(page), "保存收藏").click();
  await expect(page.locator(".favorite-list")).toContainText("傍晚一起看日落");
  await page.getByRole("button", { name: "想去西湖", exact: true }).click();
  await expect(page.getByRole("button", { name: "想去西湖", exact: true })).toContainText("1");

  await page.getByText("西湖", { exact: true }).click();
  await btn(page, "加入行程").click();
  await btn(sheet(page), "加入行程").click();
  await btn(page, "行程", true).click();
  await expect(page.locator(".timeline")).toContainText("西湖");

  await addActivity(page, { title: "博物馆", start: "11:00", end: "12:00", location: "市中心" });
  await page.locator(".timeline-content").first().click();
  await input(sheet(page), "活动名称").fill("西湖日落");
  await btn(sheet(page), "保存行程").click();
  await expect(page.locator(".timeline")).toContainText("西湖日落");

  await btn(page, "行程体检").click();
  await btn(sheet(page), "运行体检").click();
  await expect(sheet(page)).toContainText("规则分析（未使用模型）");
  await btn(sheet(page), "第 2 天").click();
  await expect(btn(sheet(page), "应用调整（仅代表你）")).toHaveCount(0);
  await btn(sheet(page), "第 1 天").click();
  await btn(sheet(page), "运行体检").click();
  await expect(sheet(page)).toContainText("规则分析（未使用模型）");
  await btn(sheet(page), "应用调整（仅代表你）").click();
  await expect(sheet(page)).toContainText("已应用调整");
  await btn(sheet(page), "关闭").click();

  await btn(page, "账本", true).click();
  await addBill(page, { title: "晚餐", amount: "88.01" });
  await expect(page.locator(".total, .analysis-heading")).toContainText("88.01");
  await page.getByText("晚餐", { exact: true }).click();
  await input(sheet(page), "金额").fill("99.99");
  await btn(sheet(page), "保存账单").click();
  await expect(page.locator(".bill-amount")).toContainText("99.99");

  await btn(page, "我们", true).click();
  await addTask(page, "订返程票");
  await btn(page, "我来认领").click();
  await confirmModal(page);
  await btn(page, "标记完成").click();
  await expect(page.locator(".task-row")).toContainText("已完成");

  await page.locator(".identity-button").click();
  await input(sheet(page), "昵称").fill("新昵称");
  await btn(sheet(page), "保存资料").click();
  await expect(sheet(page)).toContainText("资料已更新");
  await btn(sheet(page), "关闭").click();
  await expect(page.locator(".identity-button")).toContainText("新昵称");

  await btn(page, "旅行", true).click();
  await btn(page, "+ 成员").click();
  await input(sheet(page), "昵称").fill("本机旅伴");
  await btn(sheet(page), "添加旅伴").click();
  await expect(sheet(page)).toContainText("本机旅伴");
  await page.locator(".member-manage-row").filter({ hasText: "本机旅伴" }).getByRole("button", { name: "编辑" }).click();
  await input(sheet(page), "修改昵称").fill("旅伴改名");
  await btn(sheet(page), "保存昵称").click();
  await expect(sheet(page)).toContainText("旅伴改名");
  await btn(sheet(page), "关闭").click();

  await page.reload();
  await expect(page.locator(".trip-cover")).toContainText("杭州");
  await expect(page.locator(".identity-button")).toContainText("新昵称");
  await btn(page, "账本", true).click();
  await expect(page.locator(".bill-main")).toContainText("晚餐");
  await btn(page, "我们", true).click();
  await expect(page.locator(".team-grid")).toContainText("旅伴改名");
});

test("local trip can be edited, ended, reopened and deleted with confirmation", async ({ page }) => {
  test.setTimeout(90000);
  await fresh(page);
  await startLocal(page);
  await createLocalTrip(page, { destination: "南京" });

  await page.locator(".network-entry").click();
  await btn(sheet(page), "编辑旅行信息").click();
  await input(sheet(page), "目的地").fill("无锡");
  await btn(sheet(page), "保存旅行信息").click();
  await btn(sheet(page), "关闭").click();
  await expect(page.locator(".trip-cover")).toContainText("无锡");

  await page.locator(".network-entry").click();
  await btn(sheet(page), "结束旅行").click();
  await confirmModal(page);
  await expect(page.locator(".journey-page .notice")).toContainText("旅行已结束");
  await btn(sheet(page), "关闭").click();
  await expect(page.locator(".journey-page")).not.toContainText("新增收藏");

  await page.locator(".network-entry").click();
  await btn(sheet(page), "重新开启").click();
  await btn(sheet(page), "关闭").click();
  await expect(page.locator(".journey-page")).toContainText("旅行进行中");

  await page.locator(".network-entry").click();
  await btn(sheet(page), "删除旅行").click();
  await confirmModal(page);
  await expect(page.locator(".empty-trip")).toBeVisible();
  await page.reload();
  await expect(page.locator(".empty-trip")).toBeVisible();
});

test("local suggestion is published directly and survives reload", async ({ page }) => {
  await fresh(page);
  await startLocal(page, "反馈测试");
  await createLocalTrip(page, { destination: "扬州" });
  await btn(page, "我们", true).click();
  await btn(page, "提出建议").click();
  const s = sheet(page);
  await expect(s).toContainText("旅行建议");
  const text = "建议下午留一小时自由休息，再一起确认是否减少景点。";
  await s.locator("textarea").first().fill(text);
  await btn(s, "发布建议").click();
  await confirmModal(page);
  await expect(s).toContainText("建议已发布");
  await btn(s, "关闭").click();
  await expect(page.locator(".proposal-row").last()).toContainText(text);
  await page.reload();
  await btn(page, "我们", true).click();
  await expect(page.locator(".proposal-row").last()).toContainText(text);
});
