import { test, expect } from "@playwright/test";
const field = (p, label) =>
  p
    .locator(".sheet uni-label")
    .filter({ hasText: label })
    .locator("input,textarea");
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const confirm = (p) => p.locator(".uni-modal__btn_primary").click();
async function panel(p) {
  await p.locator(".network-entry").click();
}
async function close(p) {
  await click(p, "关闭");
}
async function submit(p) {
  await panel(p);
  await click(p, "确认提交修改");
  await confirm(p);
  await expect(p.getByText("已保存到服务器", { exact: true })).toBeVisible();
  await close(p);
}
async function refresh(p) {
  await panel(p);
  await click(p, "刷新旅行");
  await expect(p.getByText("已获取最新版本", { exact: true })).toBeVisible();
  await close(p);
}
test("two independent clients share real server data and isolate private feedback", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const ca = await browser.newContext({
      viewport: { width: 390, height: 844 },
    }),
    cb = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const a = await ca.newPage(),
    b = await cb.newPage();
  const stamp = Date.now();
  const accounts = [];
  for (const [p, n] of [
    [a, "甲"],
    [b, "乙"],
  ]) {
    await p.goto("http://127.0.0.1:5174");
    await panel(p);
    await field(p, "邮箱").fill(
      `${n === "甲" ? "a" : "b"}${stamp}@withus.test`,
    );
    await field(p, "密码").fill("Withus-test-2026!");
    await field(p, "昵称").fill(n);
    const response = p.waitForResponse(
      (r) =>
        r.url().includes(":8787/api") &&
        r.request().postDataJSON()?.action === "register",
    );
    await click(p, "注册测试账号");
    const body = await (await response).json();
    expect(body.ok).toBe(true);
    accounts.push(body.data);
    await expect(
      p.getByText(`当前账号：${n}（不能模拟切换他人）`),
    ).toBeVisible();
  }
  await field(a, "旅行名称").fill("双账号联机验收");
  await field(a, "目的地").fill("泉州");
  const created = a.waitForResponse(
    (r) =>
      r.url().includes(":8787/api") &&
      r.request().postDataJSON()?.action === "createTrip",
  );
  await click(a, "创建联网旅行");
  const trip = (await (await created).json()).data;
  await field(b, "邀请码").fill(trip.inviteCode);
  await click(b, "通过邀请码加入");
  await expect(
    b.getByText("双账号联机验收", { exact: true }).first(),
  ).toBeVisible();
  await close(b);
  await close(a);
  await refresh(a);
  await a.getByRole("button", { name: "新增收藏" }).click();
  await field(a, "地点名称").fill("真实共享景点");
  await click(a, "保存收藏");
  await submit(a);
  await refresh(b);
  await expect(b.getByText("真实共享景点", { exact: true })).toBeVisible();
  await b.getByRole('button',{name:'想去真实共享景点',exact:true}).click();await submit(b);await refresh(a);
  await a.getByRole('button',{name:'想去真实共享景点',exact:true}).click();await submit(a);await refresh(b);
  await expect(b.getByRole('button',{name:'想去真实共享景点',exact:true})).toContainText('2');
  await click(b, "行程");
  await b.getByRole("button", { name: "新增行程" }).click();
  await field(b, "活动名称").fill("共享公园行程");
  await field(b, "开始时间").fill("09:00");
  await field(b, "结束时间").fill("10:00");
  await field(b, "地点").fill("公园");
  await click(b, "保存行程");
  await submit(b);
  await refresh(a);
  await click(a, "行程");
  await expect(a.getByText("共享公园行程", { exact: true })).toBeVisible();
  await click(b, "账本");
  await b.getByRole("button", { name: "新增账单" }).click();
  await field(b, "消费名称").fill("共享午餐");
  await field(b, "金额").fill("88.01");
  await click(b, "保存账单");
  await submit(b);
  await refresh(a);
  await click(a, "账本");
  await expect(a.getByText("共享午餐", { exact: true })).toBeVisible();
  await expect(a.locator(".budget-amount")).toContainText("88.01");
  await expect(a.locator(".transfer-money")).toContainText("44.01");
  await panel(a);
  await field(a, "私密意见").fill("只有甲可见的原始内容，明天希望晚出发");
  const submitted = a.waitForResponse(
    (r) =>
      r.url().includes(":8787/api") &&
      r.request().postDataJSON()?.action === "submitFeedback",
  );
  await click(a, "确认提交私密意见并生成预览");
  const feedback = (await (await submitted).json()).data;
  const forbidden = await cb.request.post("http://127.0.0.1:8787/api", {
    data: {
      action: "getFeedback",
      token: accounts[1].token,
      feedbackId: feedback.id,
    },
  });
  expect((await forbidden.json()).code).toBe("FORBIDDEN");
  await click(a, "确认发布匿名提案");
  await confirm(a);
  await expect(
    a.getByRole("button", { name: "确认发布匿名提案", exact: true }),
  ).toHaveCount(0);
  await close(a);
  await refresh(b);
  await panel(b);
  await expect(b.getByText(feedback.proposal, { exact: true })).toBeVisible();
  await expect(
    b.getByText("只有甲可见的原始内容，明天希望晚出发", { exact: true }),
  ).toHaveCount(0);
  await b.screenshot({
    path: "screenshots/network/client-b-shared-proposal.png",
  });
  await close(b);
  await panel(a);
  await click(a, "确认分析当前行程");
  await expect(
    a.getByText("来源：确定性规则（未使用模型或已回退） · 仅为待确认建议"),
  ).toBeVisible();
  await click(a, "确认分享分析提案");
  await confirm(a);
  await expect(
    a.getByRole("button", { name: "确认分享分析提案", exact: true }),
  ).toHaveCount(0);
  await click(a, "以本人身份确认方案");
  await confirm(a);
  await close(a);
  await refresh(b);
  await panel(b);
  await click(b, "以本人身份确认方案");
  await confirm(b);
  await expect(
    b.getByRole("button", { name: "确认应用已获同意的方案", exact: true }),
  ).toBeEnabled();
  await click(b, "确认应用已获同意的方案");
  await confirm(b);
  await expect(
    b.getByRole("button", { name: "撤销最近一次云端调整" }),
  ).toBeVisible();
  await close(b);
  await refresh(a);
  await panel(a);
  await expect(
    a.getByRole("button", { name: "撤销最近一次云端调整" }),
  ).toBeVisible();
  await a.screenshot({ path: "screenshots/network/client-a-applied.png" });
  await field(a, "添加共享任务").fill("甲创建任务");
  await click(a, "添加到待提交修改");
  await click(a, "确认提交修改");
  await confirm(a);
  await expect(a.getByText("已保存到服务器", { exact: true })).toBeVisible();
  await panel(b);
  await field(b, "添加共享任务").fill("乙并发任务");
  await click(b, "添加到待提交修改");
  await click(b, "确认提交修改");
  await confirm(b);
  await expect(
    b.getByText(
      "其他成员已更新旅行。你的修改尚未提交，请先查看最新版本，避免覆盖。",
      { exact: true },
    ),
  ).toBeVisible();
  await b.screenshot({ path: "screenshots/network/conflict.png" });
  await click(b, "刷新旅行");
  await confirm(b);
  await expect(b.getByText("已获取最新版本", { exact: true })).toBeVisible();
  await b.route("**/api", (route) => route.abort());
  await click(b, "确认分析当前行程");
  await expect(b.getByText(/服务暂不可用，已在本机按规则检查/)).toBeVisible();
  await expect(
    b.getByRole("button", { name: "确认分享分析提案", exact: true }),
  ).toBeDisabled();
  await ca.close();
  await cb.close();
});
