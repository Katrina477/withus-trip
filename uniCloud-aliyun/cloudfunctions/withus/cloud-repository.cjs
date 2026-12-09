// uniCloud Aliyun: single-document transactional reads/writes only.
// Schema collections deny all client access; cloud function uses privileged DB SDK.
class CloudRepository {
  constructor(db) {
    this.db = db;
  }
  async transaction(fn) {
    const t = await this.db.startTransaction();
    const get = async (bucket, id) => {
      const r = await t
        .collection("withus_" + bucket)
        .doc(id)
        .get();
      const d = Array.isArray(r.data) ? r.data[0] : r.data;
      return d?.value || null;
    };
    const tx = {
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
    try {
      const result = await fn(tx);
      await t.commit();
      return result;
    } catch (e) {
      await t.rollback();
      if (/conflict|transaction/i.test(e.message || ""))
        throw Object.assign(Error("并发更新，请刷新重试"), {
          code: "CONFLICT",
        });
      throw e;
    }
  }
}
module.exports = { CloudRepository };
