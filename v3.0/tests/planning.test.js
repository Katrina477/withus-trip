import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
for (const cloud of ["alipay", "aliyun"]) {
  const base = "../uniCloud-" + cloud + "/cloudfunctions/withus/";
  const { screen, summarize, windows } = require(base + "planning.cjs");
  const { createProvider } = require(base + "model.cjs");
  const fixed = { start: "11:00", end: "14:00", travel: 45, title: "午饭" };
  const input = {
    day: 0,
    days: 2,
    priority: "不要早起",
    draft: "海边",
    withSchedule: true,
    trip: {
      startDate: "2026-12-19",
      members: [],
      favorites: [{ title: "沙坡尾", likes: ["private-id"] }],
      budget: 120000,
      bills: [{ title: "private-bill", amount: 52000 }],
      itinerary: [[fixed], [{ title: "展览", start: "00:00", end: "23:59" }]],
    },
  };
  test(cloud + " protects transfer, day boundaries, budget and privacy", () => {
    assert.deepEqual(windows([fixed]), [
      ["00:00", "10:15"],
      ["14:15", "23:59"],
    ]);
    const ctx = summarize(input);
    assert.deepEqual(ctx.dates[1].available, []);
    assert.equal(ctx.remainingYuan, 680);
    assert.deepEqual(ctx.votes, [["沙坡尾", 1]]);
    assert.ok(!JSON.stringify(ctx).includes("private-"));
  });
  test(
    cloud + " filters transfer conflicts, repeats and overpacked suggestions",
    () => {
      const at = (title, start, end) => ({ title, start, end });
      const data = screen(
        {
          days: [
            [
              at("公园", "09:00", "10:30"),
              at("展览", "14:15", "15:00"),
              at("海边", "15:00", "16:00"),
              at("咖啡", "16:10", "17:00"),
            ],
            [],
          ],
        },
        input,
      );
      assert.deepEqual(
        data.days[0].map((p) => p.title),
        ["海边"],
      );
      assert.equal(data.notes.length, 3);
    },
  );
  test(
    cloud +
      " accepts rest days and passes the user's own priorities separately",
    async () => {
      const provider = createProvider({
        env: {
          WITHUS_MODEL_URL: "https://example.org/v1/chat/completions",
          WITHUS_MODEL_NAME: "demo",
          WITHUS_MODEL_KEY: "fake",
        },
        request: async (req) => {
          const ctx = JSON.parse(JSON.parse(req.body).messages[1].content);
          assert.equal(ctx.priority, input.priority);
          assert.equal(ctx.draft, input.draft);
          return JSON.stringify({
            choices: [
              {
                finish_reason: "stop",
                message: {
                  content: JSON.stringify({
                    days: [[], []],
                    tips: ["保留原计划"],
                  }),
                },
              },
            ],
          });
        },
      });
      assert.equal((await provider.guide(input)).source, "model");
    },
  );
}

import {mergeGuide} from "../src/utils/assistant.js";
test("guide keeps fixed items, collapses duplicates, protects transport and requires selection",()=>{
 const day=[{id:"f",title:"午饭",start:"12:00",end:"13:00",travel:30}];
 const ideas=[[{title:"早市",start:"09:00",end:"11:45"},{title:"午饭",start:"11:00",end:"12:00"},{title:"街区",start:"14:00",end:"16:00"}]];
 const preview=mergeGuide(ideas,0,[day],[],[])[0];
 assert.deepEqual(preview.rows.map(p=>p.title),["早市","午饭","街区"]);
 assert.ok(preview.rows[0].block);
 assert.equal(preview.rows[1].fixed,true);
 assert.equal(preview.places.some(p=>p.selected),false);
 const chosen=mergeGuide(ideas,0,[day],["0-09:00","0-14:00"],[])[0];
 assert.deepEqual(chosen.places.filter(p=>p.selected).map(p=>p.title),["街区"]);
 assert.equal(day.length,1);
});

import { assistantIntent, focusIndex, insertSuggestions, swapSuggestion } from "../src/utils/assistant.js";
test("助手区分攻略、体检、票务和提醒", () => {
  assert.equal(assistantIntent("明天会不会太赶"), "health");
  assert.equal(assistantIntent("攻略提到船票，怎么安排"), "plan");
  assert.equal(assistantIntent("查船票"), "tickets");
  assert.equal(assistantIntent("提醒我买船票"), "reminder");
  assert.equal(focusIndex("明天", "2026-12-19", 3, "2026-12-19", 0), 1);
});
test("候选插入不改变正式行程的编辑索引", () => {
  const items = [{start:"09:00"}, {start:"13:00"}];
  const rows = insertSuggestions(items, [{key:"a",start:"12:00"}]);
  assert.equal(rows[1].candidate,true);
  assert.equal(rows[2].officialIndex,1);
  assert.equal(items.length,2);
});
test("更换只影响选中日期的一条建议，重复建议不替换", () => {
  const old = {title:"旧",start:"10:00",end:"11:00",day:3};
  const result = {day:3,days:[[old],[]]};
  const alt = {...old,title:"新",reason:"顺路"};
  const fresh = {day:3,days:[[alt]]};
  assert.equal(swapSuggestion(result,old,fresh,[[alt]]),null);
  const changed = swapSuggestion(result,old,fresh,[]);
  assert.equal(changed.days[0][0].title,"新");
  assert.equal(changed.days[1],result.days[1]);
  assert.equal(result.days[0][0].title,"旧");
});
