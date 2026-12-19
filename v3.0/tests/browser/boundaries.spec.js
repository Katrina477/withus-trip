import { test, expect } from "@playwright/test";
const field = (page, label) =>
  page
    .locator(".sheet uni-label")
    .filter({ hasText: label })
    .locator("input,textarea");
test("stale drafts require regeneration, long text and short viewport keep controls reachable", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: "行程", exact: true }).click();
  await page.getByRole("button", { name: "调整建议", exact: true }).click();
  await page.getByRole("button", { name: "想晚一点出发", exact: true }).click();
  await page.getByRole("button", { name: "生成调整草稿" }).click();
  await page.getByRole("button", { name: "确认分享并发起协商" }).click();
  await page.getByRole("button", { name: "保留原计划，暂不调整" }).click();
  await page.locator(".timeline-content").first().click();
  const title =
    "这是一个用于检查移动端长行程名称自动换行和列表布局稳定性的测试名称";
  await field(page, "活动名称").fill(title);
  await field(page, "备注").fill("补充说明".repeat(45));
  await page.setViewportSize({ width: 390, height: 480 });
  await page.getByRole("button", { name: "保存行程", exact: true }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator(".proposal-row").first().click();
  await expect(
    page.getByText("原行程已变化，草稿失效，请重新生成"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "应用已确认方案" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "重新生成草稿" }).click();
  await page.getByRole("button", { name: "生成调整草稿" }).click();
  await expect(page.getByText("分享前预览")).toBeVisible();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "账本", exact: true }).click();
  await page.getByRole("button", { name: "新增账单" }).click();
  await field(page, "消费名称").fill("分摊校验");
  await field(page, "金额").fill("0");
  await page.getByRole("button", { name: "保存账单", exact: true }).click();
  await expect(page.getByText("金额需大于 0 且不超过 100 万元")).toBeVisible();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
});
