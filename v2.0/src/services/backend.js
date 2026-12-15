// Server transport boundary; no credentials or model requests originate here.
import { api, syncChanges } from "./connection.js";
export const backend = {
  async syncTrip() {
    return syncChanges();
  },
  async requestModel({ tripId, day }) {
    return api("analyze", { tripId, day });
  },
};
