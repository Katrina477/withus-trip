import { test, expect } from "@playwright/test";
import {
  btn, sheet, startOnlineTrip, joinOnlineTrip, openPanel, closePanel,
  confirmModal,
} from "./helpers.js";

test("guest session and selected trip restore after reload; exit clears it", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await startOnlineTrip(page, { name: "会话测试", destination: "泉州" });
  await expect(page.locator(".trip-cover")).toContainText("泉州");

  await page.reload();
  await expect(page.locator(".trip-cover")).toContainText("泉州", {
    timeout: 12000,
  });
  await expect(page.locator(".identity-button")).toContainText("会话测试");

  const cookies = await context.cookies();
  const cookie = cookies.find((c) => c.name === "withus_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");
  expect(await page.evaluate(() => document.cookie)).not.toContain("withus_session");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    cookie.value,
  );

  await page.locator(".identity-button").click();
  await btn(sheet(page), "退出当前身份").click();
  await confirmModal(page);
  await expect(page.locator(".onboarding")).toBeVisible();
  await page.reload();
  await expect(page.locator(".onboarding")).toBeVisible();
  expect(await page.evaluate(() => document.cookie)).not.toContain("withus_session");
});

test("two guest identities can join the same trip from independent browser profiles", async ({
  browser,
}) => {
  const baseURL = process.env.WITHUS_TEST_URL || "http://127.0.0.1:5174";
  const c1 = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const p1 = await c1.newPage();
  await p1.goto("/");
  await p1.evaluate(() => localStorage.clear());
  await p1.reload();
  await startOnlineTrip(p1, { name: "跨设备甲", destination: "青岛" });
  const panel = await openPanel(p1);
  const code = (await panel.locator(".invite-code").innerText()).trim();
  await closePanel(p1);

  const c2 = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const p2 = await c2.newPage();
  await p2.goto("/");
  await p2.evaluate(() => localStorage.clear());
  await p2.reload();
  await joinOnlineTrip(p2, { name: "跨设备乙", code, destination: "青岛" });
  await expect(p2.locator(".member-strip")).toContainText("跨设备甲");

  await p1.reload();
  await expect(p1.locator(".trip-cover")).toContainText("青岛", { timeout: 12000 });
  await expect(p1.locator(".identity-button")).toContainText("跨设备甲");
  await p2.reload();
  await expect(p2.locator(".trip-cover")).toContainText("青岛", { timeout: 12000 });
  await expect(p2.locator(".identity-button")).toContainText("跨设备乙");

  await c1.close();
  await c2.close();
});
