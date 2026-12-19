import { analyzeSchedule, checkTimeConflicts } from "../utils/schedule.js";
import { calculateSettlement } from "../utils/money.js";
import { getPreferences } from "./Memory.js";
import { getModelProvider } from "./ModelProvider.js";
export const createTools = (state) => ({
  getItinerary: () => state.itinerary,
  getBudget: () => ({
    budget: state.budget,
    spent: state.bills.reduce((s, b) => s + b.amount, 0),
  }),
  getPreferences: () => getPreferences(state),
  checkTimeConflicts,
  analyzeSchedule,
  calculateSettlement: () =>
    calculateSettlement(
      state.bills,
      state.members.map((m) => m.id),
    ),
  createProposal: (text) => getModelProvider().createProposal(text),
});
