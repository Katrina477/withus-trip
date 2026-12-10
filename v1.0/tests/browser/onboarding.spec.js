import { test, expect } from "@playwright/test";
import { btn, input, sheet, fresh, loadSample } from "./helpers.js";

test("new visitor creates or joins with invite code without registration or login", async ({ page }) => {
  await fresh(page);
  await expect(btn(page, "创建旅行")).toBeVisible();
  await expect(btn(page, "加入旅行")).toBeVisible();
  await expect(btn(page, "仅在本机使用")).toBeVisible();
  await expect(btn(page, "先看看双人示例旅行")).toBeVisible();
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("注册");
  expect(body).not.toContain("登录");
  expect(body).not.toContain("邮箱");
  expect(body).not.toContain("密码");

  await page.locator(".onboarding input").nth(0).fill("临时甲");
  await page.locator(".onboarding input").nth(1).fill("苏州");
  await btn(page, "创建旅行").click();
  await expect(page.locator(".trip-cover")).toContainText("苏州", { timeout: 15000 });
  await expect(page.locator(".identity-button")).toContainText("临时甲");

  await page.reload();
  await expect(page.locator(".trip-cover")).toContainText("苏州", { timeout: 15000 });
  await expect(page.locator(".identity-button")).toContainText("临时甲");
});

test("sample mode is isolated and can be entered, reset and exited", async ({ page }) => {
  await fresh(page);
  await loadSample(page);
  await expect(page.locator(".trip-cover")).toContainText("厦门");
  await expect(page.locator(".favorite-list")).toContainText("沙坡尾");
  await btn(page, "新增收藏").click();
  const s = sheet(page);
  await input(s, "地点名称").fill("示例里新增的地方");
  await btn(s, "保存收藏").click();
  await expect(page.locator(".favorite-list")).toContainText("示例里新增的地方");

  await page.locator(".network-entry").click();
  await btn(sheet(page), "重置示例").click();
  await expect(page.locator(".favorite-list")).not.toContainText("示例里新增的地方");

  await page.locator(".network-entry").click();
  await btn(sheet(page), "退出示例").click();
  await expect(btn(page, "创建旅行")).toBeVisible();
});
