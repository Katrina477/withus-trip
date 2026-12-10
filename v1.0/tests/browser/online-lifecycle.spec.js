import { test, expect } from "@playwright/test";
import {
  btn, sheet, startOnlineTrip, joinOnlineTrip, openPanel, closePanel,
  refresh, confirmModal,
} from "./helpers.js";

test("online trip can be ended, reopened and deleted; non-creator sees no destructive controls", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const baseURL = process.env.WITHUS_TEST_URL || "http://127.0.0.1:5174";
  const ca = await browser.newContext({ baseURL, viewport: { width: 390, height: 900 } });
  const cb = await browser.newContext({ baseURL, viewport: { width: 390, height: 900 } });
  const a = await ca.newPage();
  const b = await cb.newPage();
  await startOnlineTrip(a, { name: "生命周期甲", destination: "南京" });
  let panel = await openPanel(a);
  const code = (await panel.locator(".invite-code").innerText()).trim();
  await closePanel(a);

  await joinOnlineTrip(b, { name: "生命周期乙", code, destination: "南京" });

  // Non-creator: no end/delete controls, but can leave.
  await b.locator(".network-entry").click();
  await expect(btn(sheet(b), "结束旅行")).toHaveCount(0);
  await expect(btn(sheet(b), "删除当前旅行")).toHaveCount(0);
  await expect(btn(sheet(b), "退出当前旅行")).toBeVisible();
  await btn(sheet(b), "关闭").click();

  // Creator: end then reopen.
  await a.locator(".network-entry").click();
  await btn(sheet(a), "结束旅行").click();
  await confirmModal(a);
  await expect(sheet(a)).toContainText("旅行已结束");
  await btn(sheet(a), "关闭").click();
  await expect(a.locator(".journey-page .notice")).toContainText("旅行已结束");
  await expect(btn(a, "新增收藏")).toHaveCount(0);

  await a.locator(".network-entry").click();
  await btn(sheet(a), "重新开启旅行").click();
  await btn(sheet(a), "关闭").click();
  await expect(a.locator(".journey-page")).toContainText("旅行进行中");

  // Creator: delete with confirmation; session remains, trip is gone.
  await a.locator(".network-entry").click();
  await btn(sheet(a), "删除当前旅行").click();
  await confirmModal(a);
  await expect(a.locator(".empty-trip")).toBeVisible();
  await a.reload();
  await expect(a.locator(".empty-trip")).toBeVisible({ timeout: 12000 });

  await ca.close();
  await cb.close();
});
