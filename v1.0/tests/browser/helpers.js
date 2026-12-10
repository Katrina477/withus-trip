import { expect } from "@playwright/test";

export const btn = (scope, name, exact = true) =>
  scope.getByRole("button", { name, exact });
export const sheet = (page) => page.locator(".sheet").last();
export const input = (scope, label) =>
  scope
    .locator("uni-label")
    .filter({ hasText: label })
    .locator("input,textarea")
    .first();

export async function fresh(page) {
  await page.context().clearCookies();
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(btn(page, "创建旅行")).toBeVisible();
  await expect(btn(page, "加入旅行")).toBeVisible();
}

export async function startLocal(page, name = "本机甲") {
  await page.locator(".onboarding input").first().fill(name);
  await btn(page, "仅在本机使用").click();
  await expect(page.locator(".empty-trip")).toBeVisible();
}

export async function createLocalTrip(page, { destination = "杭州" } = {}) {
  await btn(page, "创建旅行").first().click();
  const s = sheet(page);
  await input(s, "目的地").fill(destination);
  await btn(s, "创建并进入").click();
  await expect(page.locator(".trip-cover")).toContainText(destination);
}

export async function startOnlineTrip(
  page,
  { name = "测试甲", destination = "苏州" } = {},
) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  await page.reload();
  await expect(page.locator(".onboarding")).toBeVisible();
  await page.locator(".onboarding input").nth(0).fill(name);
  await page.locator(".onboarding input").nth(1).fill(destination);
  await btn(page, "创建旅行").click();
  await expect(page.locator(".trip-cover")).toContainText(destination, {
    timeout: 15000,
  });
}

export async function joinOnlineTrip(
  page,
  { name = "测试乙", code, destination = "苏州" } = {},
) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  await page.reload();
  await expect(page.locator(".onboarding")).toBeVisible();
  await page.locator(".onboarding input").nth(0).fill(name);
  await page.locator(".onboarding input").nth(2).fill(code);
  await btn(page, "加入旅行").click();
  await expect(page.locator(".trip-cover")).toContainText(destination, {
    timeout: 15000,
  });
}

export async function loadSample(page) {
  await btn(page, "先看看双人示例旅行").click();
  await expect(page.locator(".sample-bar")).toContainText("示例旅行");
}

export async function openPanel(page) {
  if (!(await page.locator(".sheet").count())) {
    await page.locator(".network-entry").click();
    await expect(page.locator(".sheet")).toBeVisible();
  }
  return sheet(page);
}

export async function closePanel(page) {
  const s = sheet(page);
  if (await s.count()) await btn(s, "关闭").click();
  await expect(page.locator(".sheet")).toHaveCount(0);
}

export async function createOnlineTrip(page, { destination = "苏州" } = {}) {
  const s = sheet(page);
  await btn(s, "创建旅行").click();
  const editor = sheet(page);
  await input(editor, "目的地").fill(destination);
  await btn(editor, "创建并进入").click();
  await expect(page.locator(".trip-cover")).toContainText(destination, {
    timeout: 10000,
  });
  return destination;
}

export async function refresh(page) {
  const s = await openPanel(page);
  await btn(s, "刷新旅行").click();
  await expect(page.getByText("已获取最新版本", { exact: true })).toBeVisible();
  await closePanel(page);
}

export async function saveNow(page) {
  const s = await openPanel(page);
  if (await btn(s, "立即保存").isEnabled()) {
    await btn(s, "立即保存").click();
    await expect(page.getByText("已同步", { exact: true }).first()).toBeVisible();
  }
  await closePanel(page);
}

export async function waitSaved(page) {
  const s = await openPanel(page);
  await expect(s.locator(".sync-management")).toContainText("已同步", {
    timeout: 12000,
  });
  await closePanel(page);
}

export async function envelope(page) {
  return page.locator(".invite-code").innerText();
}

export async function addFavorite(page, title, note = "") {
  await btn(page, "新增收藏").click();
  const s = sheet(page);
  await input(s, "地点名称").fill(title);
  if (note) await input(s, "备注").fill(note);
  await btn(s, "保存收藏").click();
  await expect(page.locator(".favorite-list")).toContainText(title);
}

export async function addActivity(
  page,
  { title = "博物馆", start = "09:00", end = "10:00", location = "市中心" } = {},
) {
  await btn(page, "新增行程").click();
  const s = sheet(page);
  await input(s, "活动名称").fill(title);
  await input(s, "开始时间").fill(start);
  await input(s, "结束时间").fill(end);
  await input(s, "地点").fill(location);
  await btn(s, "保存行程").click();
  await expect(page.locator(".timeline")).toContainText(title);
}

export async function addBill(page, { title = "晚餐", amount = "100" } = {}) {
  await btn(page, "记一笔").click();
  const s = sheet(page);
  await input(s, "消费名称").fill(title);
  await input(s, "金额").fill(amount);
  await btn(s, "保存账单").click();
  await expect(page.locator(".bill-main").filter({ hasText: title })).toContainText(
    title,
  );
}

export async function addTask(page, title) {
  const s = sheet(page);
  const add = page.getByRole("button", { name: "添加", exact: true });
  await add.click();
  const editor = sheet(page);
  await editor.locator("textarea").fill(title);
  await btn(editor, "保存任务").click();
  await expect(page.locator(".task-row")).toContainText(title);
}

export async function confirmModal(page) {
  await page.locator(".uni-modal__btn_primary").click();
  await expect(page.locator(".uni-modal__btn_primary")).toBeHidden({
    timeout: 5000,
  });
}
