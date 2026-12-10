// Generated from src/agent/Permission.js by server/build-core.cjs. Do not edit.
function permit(action, confirmed = false) {
  if (["pay", "shareRawFeedback", "vote", "judgePersonality"].includes(action))
    return false;
  if (["applyItinerary", "shareProposal", "adjustTask"].includes(action))
    return confirmed === true;
  return ["analyze", "createDraft", "readContext"].includes(action);
}

module.exports={permit};
