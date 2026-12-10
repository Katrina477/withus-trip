// uniCloud Alipay / multi-provider adapter: runTransaction when available,
// otherwise fall back to startTransaction. Schema collections deny client access;
// the cloud function uses the privileged server-side database SDK.
class CloudRepository {
  constructor(db) {
    this.db = db;
  }
  mapError(e) {
    if (/conflict|transaction/i.test(e.message || ""))
      throw Object.assign(Error("并发更新，请刷新重试"), {
        code: "CONFLICT",
      });
    throw e;
  }
  operations(t) {
    const get = async (bucket, id) => {
      const r = await t
        .collection("withus_" + bucket)
        .doc(id)
        .get();
      const d = Array.isArray(r.data) ? r.data[0] : r.data;
      return d?.value || null;
    };
    return {
      get,
      put: async (bucket, id, value) => {
        const old = await get(bucket, id);
        if (old)
          await t
            .collection("withus_" + bucket)
            .doc(id)
            .update({ value });
        else await t.collection("withus_" + bucket).add({ _id: id, value });
      },
      delete: async (bucket, id) => {
        if (await get(bucket, id))
          await t
            .collection("withus_" + bucket)
            .doc(id)
            .remove();
      },
    };
  }
  async transaction(fn) {
    let output;
    const wrapped = async (t) => {
      output = await fn(this.operations(t));
      return output;
    };
    // Alipay's explicit transaction is the most reliable path in the
    // uniCloud runtime. runTransaction is only a fallback.
    if (typeof this.db.startTransaction === "function") {
      const t = await this.db.startTransaction();
      try {
        const result = await wrapped(t);
        await t.commit();
        return result;
      } catch (e) {
        await t.rollback();
        this.mapError(e);
      }
    }
    if (typeof this.db.runTransaction === "function") {
      try {
        await this.db.runTransaction(wrapped);
        return output;
      } catch (e) {
        this.mapError(e);
      }
    }
    throw Object.assign(Error("当前云数据库不支持事务"), {
      code: "DATABASE",
    });
  }
}
module.exports = { CloudRepository };
