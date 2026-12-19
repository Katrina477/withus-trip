import { test, expect } from "@playwright/test";
const field = (page, label) =>
  page
    .locator(".sheet uni-label")
    .filter({ hasText: label })
    .locator("input,textarea");
const saved = async (page) =>
  page.evaluate(() => {
    const v = JSON.parse(localStorage.getItem("withus.workspace.v2"));
    return v.data || v;
  });
test("four pages CRUD, negotiation authorizes actual writes, privacy, reload and undo", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText("泉州周末两日游").first()).toBeVisible();
  await page.getByRole("button", { name: "新增收藏" }).click();
  await field(page, "地点名称").fill("测试书店");
  await page.getByRole("button", { name: "保存收藏", exact: true }).click();
  await page.getByRole("button", { name: "想去测试书店" }).click();
  await page.reload();
  await expect(page.getByText("测试书店", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "行程", exact: true }).click();
  await page.getByRole("button", { name: "新增行程" }).click();
  await field(page, "活动名称").fill("测试休息");
  await field(page, "地点").fill("酒店");
  await field(page, "开始时间").fill("20:00");
  await field(page, "结束时间").fill("19:00");
  await page.getByRole("button", { name: "保存行程", exact: true }).click();
  await expect(page.getByText("结束时间须晚于开始时间")).toBeVisible();
  await field(page, "结束时间").fill("20:15");
  await page.getByRole("button", { name: "保存行程", exact: true }).click();
  await page.getByText("测试休息", { exact: true }).click();
  await page.getByRole("button", { name: "删除这项安排" }).click();
  await page.locator(".uni-modal__btn_primary").click();
  await page.getByRole("button", { name: "小夏 · 模拟身份" }).click();
  await page.getByRole("button", { name: "切换为阿泽" }).click();
  await page.getByRole("button", { name: "完成切换" }).click();
  const before = (await saved(page)).trips[0].itinerary;
  await page.getByRole("button", { name: "调整建议", exact: true }).click();
  await page.getByRole("button", { name: "生成调整草稿" }).click();
  await expect(page.getByText("请选择调整需求与日期")).toBeVisible();
  await page.getByRole("button", { name: "想晚一点出发", exact: true }).click();
  await field(page, "补充说明").fill("我不好意思反对每天早起");
  await page.screenshot({
    path: "screenshots/proportion-pass/05-suggestion.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "生成调整草稿" }).click();
  await expect(page.getByText(/改：09:00–09:30/)).toBeVisible();
  expect((await saved(page)).trips[0].itinerary).toEqual(before);
  await page.screenshot({
    path: "screenshots/proportion-pass/06-diff.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "确认分享并发起协商" }).click();
  await expect(
    page.getByRole("button", { name: "应用已确认方案" }),
  ).toBeDisabled();
  for (const name of ["阿泽", "小夏", "林林", "一诺"]) {
    await page.getByRole("button", { name: "切换为" + name }).click();
    await page.getByRole("button", { name: "以" + name + "身份确认" }).click();
  }
  await page.screenshot({
    path: "screenshots/proportion-pass/07-confirmations.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "应用已确认方案" }).click();
  const after = await saved(page);
  expect(after.trips[0].itinerary[1][0].start).toBe("09:00");
  expect(JSON.stringify(after)).not.toContain("我不好意思反对");
  await page.getByRole("button", { name: "返回行程", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "行程", exact: true }).click();
  await expect(page.locator(".time-col").first()).toContainText("09:00");
  await page.screenshot({
    path: "screenshots/proportion-pass/08-applied.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "撤销最近调整" }).click();
  expect((await saved(page)).trips[0].itinerary).toEqual(before);
  await page.screenshot({
    path: "screenshots/proportion-pass/09-undone.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "账本", exact: true }).click();
  await page.getByRole("button", { name: "新增账单" }).click();
  await field(page, "消费名称").fill("测试午餐");
  await field(page, "金额").fill("100.01");
  await page.getByRole("button", { name: "保存账单", exact: true }).click();
  await expect(page.getByText("测试午餐", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "我们", exact: true }).click();
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByText("安静模式", { exact: true }).click();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await page.reload();
  expect((await saved(page)).trips[0].settings.mode).toBe("quiet");
  expect(errors).toEqual([]);
});
