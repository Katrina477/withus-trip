import { test, expect } from "@playwright/test";
import { btn, fresh, loadSample } from "./helpers.js";

test("four pages stay within viewport and nav alignment across widths", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await fresh(page);
  await loadSample(page);
  const tabs = ["旅行", "行程", "账本", "我们"];
  for (const width of [320, 390, 768, 1100, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const main = await page.locator(".app-main").boundingBox();
    const nav = await page.locator(".bottom-nav").boundingBox();
    expect(Math.abs(main.x - nav.x)).toBeLessThan(2);
    expect(Math.abs(main.width - nav.width)).toBeLessThan(2);
    for (const name of tabs) {
      await btn(page, name).click();
      await page.waitForTimeout(120);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
