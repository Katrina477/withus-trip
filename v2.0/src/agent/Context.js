export const getContext = (state) => ({
  itinerary: state.itinerary,
  budget: state.budget,
  bills: state.bills,
  mode: state.settings.mode,
});
