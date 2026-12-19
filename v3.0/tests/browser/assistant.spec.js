import { test, expect } from "@playwright/test";
test("想法刷新恢复，账单核对后才入账", async ({ page }) => {
  await page.goto("/");
  await page.getByText("体验双人旅行", { exact: true }).click();
  const close = () =>
    page.locator('.sheet [aria-label="关闭"]').first().click();
  async function say(s) {
    await page.locator(".write").click();
    await page.locator("textarea").first().fill(s);
  }
  await say("想去海边");
  await page.getByText("只记下想法", { exact: true }).click();
  await close();
  await page.reload();
  await page.locator(".write").click();
  await page
    .locator(".sheet")
    .getByText(/我的想法/)
    .click();
  await expect(page.getByText("想去海边", { exact: true })).toBeVisible();
  await close();
  for (const save of [false, true]) {
    await say("刚才吃饭花了三百二，小林付的，我们两个人平摊。");
    await page.getByText(/核对账单/).click();
    await expect(page.locator(".sheet input").nth(1)).toHaveValue("320");
    if (save) await page.getByText("保存账单", { exact: true }).click();
    else await close();
    await expect(
      page.getByText(save ? "¥840" : "¥520", { exact: true }).first(),
    ).toBeVisible();
    if (!save) await page.locator(".header-back").click();
  }
});
