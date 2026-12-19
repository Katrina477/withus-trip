import { test, expect } from "@playwright/test";
const field = (p, label) =>
  p
    .locator(".sheet uni-label")
    .filter({ hasText: label })
    .locator("input,textarea");
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
async function account(p) {
  await p.goto("/");
  await p.locator(".network-entry").click();
  await field(p, "邮箱").fill(
    `recovery-${Date.now()}-${Math.random()}@withus.test`,
  );
  await field(p, "密码").fill("Withus-session-2026!");
  await field(p, "昵称").fill("恢复测试");
  await click(p, "注册测试账号");
  await expect(
    p.getByText("当前账号：恢复测试（不能模拟切换他人）"),
  ).toBeVisible();
}
test("reload restores server-verified identity and trip with no JS-readable credential", async ({
  page,
  context,
}) => {
  await account(page);
  await field(page, "旅行名称").fill("会话恢复旅行");
  await field(page, "目的地").fill("泉州");
  await click(page, "创建联网旅行");
  await expect(
    page.getByText("会话恢复旅行", { exact: true }).first(),
  ).toBeVisible();
  await click(page, "关闭");
  await page.reload();
  await expect(page.locator(".identity-button")).toContainText(
    "恢复测试 · 已登录",
  );
  await page.locator(".network-entry").click();
  await expect(
    page.getByText("会话恢复旅行", { exact: true }).first(),
  ).toBeVisible();
  const cookies = await context.cookies();
  const cookie = cookies.find((c) => c.name === "withus_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");
  expect(await page.evaluate(() => document.cookie)).not.toContain(
    "withus_session",
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    cookie.value,
  );
  await click(page, "退出账号");
  await page.reload();
  await expect(page.locator(".identity-button")).toContainText("模拟身份");
});
test("immediate invite replacement submits current input without sleeps or duplicate requests", async ({
  page,
}) => {
  await account(page);
  const input = field(page, "邀请码");
  await input.fill("OLD-INVALID-CODE");
  // Replace and submit in the same browser task, while uni-input model events may still be throttled.
  const request = page.waitForRequest(
    (r) => r.url().endsWith("/api") && r.postDataJSON()?.action === "joinTrip",
  );
  await input.evaluate((el) => {
    el.value = "A".repeat(36);
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }),
    );
    const buttons = [...document.querySelectorAll("uni-button")];
    const join = buttons.find((b) => b.textContent.trim() === "通过邀请码加入");
    join.click();
    join.click();
  });
  expect((await request).postDataJSON().code).toBe("A".repeat(36));
  await expect(page.getByText("邀请码无效", { exact: true })).toBeVisible();
});
