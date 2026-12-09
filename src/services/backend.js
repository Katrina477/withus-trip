// Server transport boundary; no credentials or model requests originate here.
export const backend = {
  async syncTrip() {
    const { syncChanges } = await import("./connection.js");
    return syncChanges();
  },
  async requestModel({ tripId, day }) {
    const { api } = await import("./connection.js");
    return api("analyze", { tripId, day });
  },
};
