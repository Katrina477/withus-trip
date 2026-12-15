import { test, expect } from "@playwright/test";
const field = (page, label) =>
  page
    .locator(".sheet uni-label")
    .filter({ hasText: label })
    .locator("input,textarea");
const confirm = (page) => page.locator(".uni-modal__btn_primary").click();
async function fresh(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}
test("edit and delete, tasks complete, model settings, reset, trip creation and switching", async ({
  page,
}) => {
  await fresh(page);
  await page.getByText("开元寺", { exact: true }).click();
  await page.getByRole("button", { name: "取消收藏", exact: true }).click();
  await confirm(page);
  await expect(page.getByText("开元寺", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "行程", exact: true }).click();
  for (let i = 0; i < 2; i++) {
    await page.locator(".day").nth(i).click();
    await expect(page.locator(".day.selected")).toContainText(
      "第 " + (i + 1) + " 天",
    );
  }
  await page.locator(".timeline-content").first().click();
  await field(page, "活动名称").fill("改成慢早餐");
  await page.getByRole("button", { name: "保存行程", exact: true }).click();
  await page.getByText("改成慢早餐", { exact: true }).click();
  await page.getByRole("button", { name: "删除这项安排" }).click();
  await confirm(page);
  await expect(page.getByText("改成慢早餐", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "账本", exact: true }).click();
  await page.getByText("两杯咖啡", { exact: true }).click();
  await field(page, "金额").fill("99.99");
  await page.getByRole("button", { name: "保存账单", exact: true }).click();
  await expect(page.getByText("¥ 99.99", { exact: true })).toBeVisible();
  await page.getByText("两杯咖啡", { exact: true }).click();
  await page.getByRole("button", { name: "删除账单" }).click();
  await confirm(page);
  await page.getByRole("button", { name: "我们", exact: true }).click();
  await page.getByRole("button", { name: "我来认领" }).click();
  await confirm(page);
  await page.getByRole("button", { name: "标记完成" }).click();
  await confirm(page);
  await expect(page.getByRole("button", { name: "恢复待办" })).toHaveCount(2);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("button", { name: /模型设置/ }).click();
  await page
    .getByRole("button", { name: "自有模型 BYOK", exact: true })
    .click();
  await page.getByRole("button", { name: "完成设置" }).click();
  await page.getByRole("button", { name: "重置演示数据" }).click();
  await confirm(page);
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await page.getByRole("button", { name: "旅行", exact: true }).click();
  await expect(page.getByText("开元寺", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "切换 / 创建" }).click();
  await page.getByRole("button", { name: "创建旅行", exact: true }).click();
  await page.getByRole("button", { name: "创建并进入" }).click();
  await expect(page.getByText("请填写旅行名称和目的地")).toBeVisible();
  await field(page, "旅行名称").fill("杭州新旅行");
  await field(page, "目的地").fill("杭州");
  await page.getByRole("button", { name: "创建并进入" }).click();
  await expect(page.getByText("杭州新旅行").first()).toBeVisible();
  await page.getByRole("button", { name: "行程", exact: true }).click();
  await expect(page.getByText("当天没有安排，可添加行程。")).toBeVisible();
  await page.reload();
  await expect(page.getByText("杭州新旅行").first()).toBeVisible();
  await page.getByRole("button", { name: "切换 / 创建" }).click();
  await page.getByRole("button", { name: /泉州周末两日游/ }).click();
  await expect(page.getByText("开元寺", { exact: true })).toBeVisible();
});
test("four pages responsive, aligned navigation, screenshots and no errors", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await fresh(page);
  const tabs = ["旅行", "行程", "账本", "我们"];
  for (const width of [320, 390, 768, 1100, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const a = await page.locator(".app-main").boundingBox(),
      n = await page.locator(".bottom-nav").boundingBox();
    expect(Math.abs(a.x - n.x)).toBeLessThan(2);
    expect(Math.abs(a.width - n.width)).toBeLessThan(2);
    for (const name of tabs) {
      await page.getByRole("button", { name, exact: true }).click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [i, name] of tabs.entries()) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(300);
    await page.screenshot({
      path:
        "screenshots/proportion-pass/0" +
        (i + 1) +
        "-" +
        ["journey", "itinerary", "wallet", "together"][i] +
        ".png",
      fullPage: false,
    });
  }
  expect(errors).toEqual([]);
});

test("ledger filters preserve totals and group dates", async ({ page }) => {
  await fresh(page);
  await page.getByRole("button", { name: "账本", exact: true }).click();
  await expect(page.locator(".bill-row")).toHaveCount(3);
  const total = await page.locator(".budget-amount").innerText();
  await page
    .locator(".ledger-filters")
    .getByRole("button", { name: "餐饮", exact: true })
    .click();
  await expect(page.locator(".bill-row")).toHaveCount(2);
  await expect(page.locator(".budget-amount")).toHaveText(total);
  await expect(page.locator(".ledger-date").first()).toContainText("2026-12-");
  await page
    .locator(".ledger-filters")
    .getByRole("button", { name: "交通", exact: true })
    .click();
  await expect(
    page.getByText("这个分类还没有支出。", { exact: true }),
  ).toBeVisible();
  await page
    .locator(".ledger-filters")
    .getByRole("button", { name: "全部", exact: true })
    .click();
  await expect(page.locator(".bill-row")).toHaveCount(3);
});
