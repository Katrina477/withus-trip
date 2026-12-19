const { DatabaseSync } = require("node:sqlite");
class Repository {
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (bucket TEXT,id TEXT,data TEXT,PRIMARY KEY(bucket,id));",
    );
    this.queue = Promise.resolve();
  }
  transaction(fn) {
    const run = this.queue.then(async () => {
      this.db.exec("BEGIN IMMEDIATE");
      const tx = {
        get: async (b, id) => {
          const row = this.db
            .prepare("SELECT data FROM records WHERE bucket=? AND id=?")
            .get(b, id);
          return row ? JSON.parse(row.data) : null;
        },
        list: async (b) =>
          this.db
            .prepare("SELECT data FROM records WHERE bucket=?")
            .all(b)
            .map((x) => JSON.parse(x.data)),
        put: async (b, id, v) =>
          this.db
            .prepare("INSERT OR REPLACE INTO records VALUES(?,?,?)")
            .run(b, id, JSON.stringify(v)),
        delete: async (b, id) =>
          this.db
            .prepare("DELETE FROM records WHERE bucket=? AND id=?")
            .run(b, id),
      };
      try {
        const result = await fn(tx);
        this.db.exec("COMMIT");
        return result;
      } catch (e) {
        this.db.exec("ROLLBACK");
        throw e;
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }
  close() {
    this.db.close();
  }
}
module.exports = { Repository };
