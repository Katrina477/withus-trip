export const getPreferences = (state) =>
  state.settings.remember ? state.preferences : "";
