import { test, expect } from "@playwright/test";
test("network entry keeps demo and offers account login without identity impersonation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "联网协作", exact: true }).click();
  await expect(page.getByText("账号登录", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "登录", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "旅行", exact: true }),
  ).toBeVisible();
});
