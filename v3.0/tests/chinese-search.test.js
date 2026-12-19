import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
for (const cloud of ["alipay", "aliyun"]) {
  const base = "../uniCloud-" + cloud + "/cloudfunctions/withus/";
  const { collect, selectPages } = require(base + "chinese.cjs");
  const { createProvider } = require(base + "model.cjs");
  const note = {
    name: "厦门攻略",
    snippet: "厦门游玩建议，下午到沙坡尾散步，预留时间给附近的咖啡馆和小吃店。",
    url: "https://www.xiaohongshu.com/explore/01234567890123456789abcd?tracking=test",
  };
  const pack = (...value) => JSON.stringify({ data: { webPages: { value } } });
  test(cloud + " 仅保留公开笔记路径，拒绝仿冒、重复、无关页面", () => {
    for (const url of [
      "https://xiaohongshu.com.fake.org/explore/01234567890123456789abcd",
      "https://xiaohongshu.com/user/profile/abc",
      "http://xiaohongshu.com/explore/01234567890123456789abcd",
    ]) {
      assert.equal(selectPages(pack({ ...note, url }), "厦门").length, 0);
    }
    assert.equal(selectPages(pack(note), "东京").length, 0);
    const results = selectPages(pack(note, note), "厦门");
    assert.equal(results.length, 1);
    assert.equal(results[0].site, "小红书");
    assert.ok(!results[0].url.includes("?"));
  });
  test(cloud + " 未配置不调用博查，外部服务异常不阻断规划", async () => {
    let count = 0;
    const fail = async () => {
      throw Error("offline");
    };
    assert.deepEqual(await collect("厦门", fail, "", async () => count++), []);
    assert.equal(count, 0);
    assert.deepEqual(await collect("厦门", fail, "test", fail), []);
  });
  test(
    cloud + " 网页与行程一起进入模型，排除冲突，来源取自检索响应",
    async () => {
      const pages = await collect(
        "厦门",
        async () => {
          throw Error("offline");
        },
        "test",
        async (dest) => {
          assert.equal(dest, "厦门");
          return pack(note);
        },
      );
      const provider = createProvider({
        env: {
          WITHUS_MODEL_URL: "https://example.org/chat",
          WITHUS_MODEL_KEY: "test",
          WITHUS_MODEL_NAME: "test",
        },
        request: async (req) => {
          const ctx = JSON.parse(JSON.parse(req.body).messages[1].content);
          assert.equal(ctx.web[0].site, "小红书");
          assert.ok(ctx.web[0].excerpt.includes("沙坡尾"));
          assert.equal(ctx.dates[0].fixed[0][0], "午饭");
          const content = JSON.stringify({
            days: [
              [
                {
                  title: "沙坡尾",
                  start: "12:00",
                  end: "13:00",
                  reason: "散步",
                },
              ],
            ],
            tips: ["先吃午饭"],
          });
          return JSON.stringify({
            choices: [{ finish_reason: "stop", message: { content } }],
          });
        },
      });
      const result = await provider.guide({
        day: 0,
        days: 1,
        withSchedule: true,
        research: { pages, items: [] },
        trip: {
          destination: "厦门",
          startDate: "2026-12-19",
          members: [],
          budget: 120000,
          bills: [],
          favorites: [],
          itinerary: [[{ title: "午饭", start: "11:00", end: "14:00" }]],
        },
      });
      assert.equal(result.source, "model");
      assert.deepEqual(result.days, [[]]);
      assert.ok(result.notes.some((n) => n.includes(note.url.split("?")[0])));
    },
  );
}
