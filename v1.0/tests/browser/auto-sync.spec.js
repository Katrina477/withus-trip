import { test, expect } from "@playwright/test";
import {
  btn, sheet, input, startOnlineTrip, joinOnlineTrip, openPanel, closePanel,
  addFavorite, addBill, waitSaved, confirmModal,
} from "./helpers.js";

test("another device receives shared changes without pressing refresh", async ({ browser }) => {
  test.setTimeout(120000);
  const baseURL = process.env.WITHUS_TEST_URL || "http://127.0.0.1:5174";
  const ca = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const cb = await browser.newContext({ baseURL, viewport: { width: 1180, height: 820 } });
  const a = await ca.newPage();
  const b = await cb.newPage();

  await startOnlineTrip(a, { name: "同步甲", destination: "无锡" });
  const panel = await openPanel(a);
  const code = (await panel.locator(".invite-code").innerText()).trim();
  await closePanel(a);

  await joinOnlineTrip(b, { name: "同步乙", code, destination: "无锡" });

  await addFavorite(a, "自动同步景点", "无需刷新");
  await waitSaved(a);
  await expect(b.locator(".favorite-list")).toContainText("自动同步景点", {
    timeout: 15000,
  });

  await b.getByRole("button", { name: "想去自动同步景点", exact: true }).click();
  await expect(
    a.getByRole("button", { name: "想去自动同步景点", exact: true }),
  ).toContainText("1", { timeout: 15000 });

  await ca.close();
  await cb.close();
});


test("a remote deletion during editing is reported without corrupting the list", async ({ browser }) => {
  test.setTimeout(120000);
  const baseURL = process.env.WITHUS_TEST_URL || "http://127.0.0.1:5174";
  const ca = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const cb = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const a = await ca.newPage();
  const b = await cb.newPage();

  await startOnlineTrip(a, { name: "删除甲", destination: "常州" });
  const panel = await openPanel(a);
  const code = (await panel.locator(".invite-code").innerText()).trim();
  await closePanel(a);
  await joinOnlineTrip(b, { name: "删除乙", code, destination: "常州" });

  await btn(a, "账本", true).click();
  await addBill(a, { title: "远程删除账单", amount: "30" });
  await waitSaved(a);
  await a.getByText("远程删除账单", { exact: true }).click();
  await expect(a.locator(".sheet")).toContainText("编辑账单");

  await btn(b, "账本", true).click();
  await expect(b.locator(".bill-main")).toContainText("远程删除账单", { timeout: 15000 });
  await b.getByText("远程删除账单", { exact: true }).click();
  await btn(b, "删除账单").click();
  await confirmModal(b);
  await waitSaved(b);

  await a.waitForTimeout(6500);
  await input(a.locator(".sheet"), "金额").fill("99");
  await btn(a.locator(".sheet"), "保存账单").click();
  await expect(a.locator(".sheet")).toContainText("已被其他成员删除");
  await btn(a.locator(".sheet"), "关闭").click();
  await expect(a.getByText("远程删除账单", { exact: true })).toHaveCount(0);

  await ca.close();
  await cb.close();
});
