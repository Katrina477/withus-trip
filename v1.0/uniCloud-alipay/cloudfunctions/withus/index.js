"use strict";
const { createCore } = require("./core.cjs");
const { CloudRepository } = require("./cloud-repository.cjs");
exports.main = async (event) => {
  try {
    const input = event.httpMethod ? JSON.parse(event.body || "{}") : event;
    if (Buffer.byteLength(JSON.stringify(input)) > 262144)
      return { ok: false, error: "请求过大", code: "VALIDATION" };
    return await createCore(new CloudRepository(uniCloud.database()))(input);
  } catch (e) {
    console.error("[withus] cloud function error", e);
    return { ok: false, error: "请求无效", code: "BAD_REQUEST" };
  }
};
