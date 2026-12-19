import { createRequire } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
const require = createRequire(import.meta.url);
const { Repository } = require("../server/repository.cjs");
const spot = {
  title: "沙坡尾",
  start: "10:00",
  end: "11:00",
  reason: "沿街散步",
};
const sample = { days: [[spot], [spot]], tips: ["出发前核实开放时间"] };
const response = (data) =>
  JSON.stringify({
    choices: [
      { finish_reason: "stop", message: { content: JSON.stringify(data) } },
    ],
  });
for (const cloud of ["alipay", "aliyun"]) {
  const base = "../uniCloud-" + cloud + "/cloudfunctions/withus/";
  const { createProvider } = require(base + "model.cjs");
  const { createCore } = require(base + "core.cjs");
  const env = {
    WITHUS_MODEL_KEY: "fake-test-only",
    WITHUS_MODEL_URL: "https://tokenhub.tencentmaas.com/v1/chat/completions",
    WITHUS_MODEL_NAME: "deepseek-v4.1-flash-1214",
  };
  test(cloud + " never forwards a key to an implicit provider", async () => {
    for (const missing of ["WITHUS_MODEL_URL", "WITHUS_MODEL_NAME"]) {
      let calls = 0;
      const provider = createProvider({env: {...env, [missing]: undefined}, request: async () => {calls++}});
      assert.equal((await provider.analyze({trip:{itinerary:[[]]},day:0})).reason, "not_configured");
      assert.equal(calls, 0);
    }
  });
  test(
    cloud +
      " guide: access, consent, restricted context, read-only, version and rules",
    async () => {
      const repo = new Repository(":memory:");
      let calls = 0,
        body;
      const model = createProvider({
        env,
        request: async (req) => {
          calls++;
          body = req.body;
          return response(sample);
        },
      });
      const api = createCore(repo, { model });
      try {
        const register = async (email) =>
          (
            await api({
              action: "register",
              email,
              password: "password123",
              name: "私有昵称",
            })
          ).data.token;
        const token = await register("alpha"),
          other = await register("beta");
        const t = (
          await api({
            action: "createTrip",
            token,
            form: {
              name: "Weekend",
              destination: "厦门",
              startDate: "2027-03-01",
              endDate: "2027-03-02",
              budget: 120000,
            },
          })
        ).data;
        const args = {
          action: "guide",
          token,
          tripId: t.id,
          confirmed: true,
          version: t.version,
          day: 0,
          preference: "慢行",
        };
        assert.equal((await api({ ...args, token: other })).code, "FORBIDDEN");
        assert.equal((await api({ ...args, confirmed: false })).ok, false);
        assert.equal((await api({ ...args, day: 2 })).ok, false);
        assert.equal((await api({ ...args, version: 0 })).code, "CONFLICT");
        assert.equal(
          (await api({ ...args, action: "analyze", useAI: false })).data
            .source,
          "rules",
        );
        assert.equal(calls, 0);
        const r = await api(args);
        assert.deepEqual(r.data.days, sample.days);
        assert.equal(calls, 1);
      assert.deepEqual(JSON.parse(body).thinking, { type: "disabled" });
        for (const privateField of [token, t.inviteCode, "私有昵称", t.id])
          assert.ok(!body.includes(privateField));
        assert.equal(
          JSON.parse(JSON.parse(body).messages[1].content).budgetYuan,
          1200,
        );
        const live = (await api({ action: "getTrip", tripId: t.id, token }))
          .data;
        assert.equal(live.version, t.version);
        assert.deepEqual(live.itinerary, [[], []]);
      } finally {
        repo.close();
      }
    },
  );
  test(
    cloud +
      " rejects invented actions, invalid times, overlap and missing keys",
    async () => {
      const input = { trip: { members: [], favorites: [] }, day: 0, days: 2 };
      assert.equal(
        (await createProvider({ env: {} }).guide(input)).reason,
        "not_configured",
      );
      for (const data of [
        { ...sample, approved: true },
        { ...sample, days: [[spot, spot], [spot]] },
        { ...sample, days: [[{ ...spot, end: "25:00" }], [spot]] },
        { ...sample, days: [] },
      ]) {
        const provider = createProvider({
          env,
          request: async () => response(data),
        });
        assert.equal((await provider.guide(input)).reason, "invalid_response");
      }
    },
  );
}
