import test from "node:test";
import assert from "node:assert/strict";
import { makeDemo } from "../src/data/demo.js";
import { makeQuanzhou } from "../src/data/trips.js";
import {
  createSuggestion,
  confirmDraft,
  applyDraft,
  undoAdjustment,
  validateDraft,
  healthDraft,
} from "../src/agent/Negotiation.js";
test("less intent reduces a mandatory activity even when optional activities precede it", () => {
  const s = makeQuanzhou();
  s.itinerary[1][1].type = "可选活动";
  const before = s.itinerary[1].filter((a) => a.type === "共同活动").length;
  const d = createSuggestion(s, {
    intent: "less",
    day: 1,
    memberId: "a",
  }).draft;
  assert.equal(d.items.filter((a) => a.type === "共同活动").length, before - 1);
});
test("repeated health checks after application produce valid drafts without duplicate lunch IDs", () => {
  const s = makeQuanzhou();
  const d = healthDraft(s, 1);
  s.members.forEach((m) => confirmDraft(s, d, m.id));
  applyDraft(s, d);
  assert.doesNotThrow(() => healthDraft(s, 1));
});
const setup = () => Object.assign(makeDemo(), { id: "trip-test", revision: 0 });
const input = {
  intent: "later",
  day: 1,
  start: "09:00",
  memberId: "b",
  note: "我不好意思反对每天早起",
  shareIdentity: false,
  shareNote: false,
};
test("valid suggestion creates a concrete independent draft without exposing private input", () => {
  const s = setup(),
    before = JSON.stringify(s.itinerary);
  const p = createSuggestion(s, input);
  assert.ok(p.text);
  assert.equal(p.author, null);
  assert.equal(p.note, "");
  assert.ok(!JSON.stringify(p).includes(input.note));
  assert.equal(JSON.stringify(s.itinerary), before);
  assert.equal(p.draft.items[0].start, "09:00");
  assert.ok(p.draft.changes.length);
  validateDraft(s, p.draft);
});
test("empty unknown intent and invalid day/time are rejected", () => {
  for (const v of [
    { intent: "" },
    { intent: "bad" },
    { day: 9 },
    { start: "99:00" },
    { memberId: "missing" },
  ])
    assert.throws(() => createSuggestion(setup(), { ...input, ...v }));
});
test("only explicit sharing retains note and identity", () => {
  const p = createSuggestion(setup(), {
    ...input,
    shareIdentity: true,
    shareNote: true,
  });
  assert.equal(p.author, "b");
  assert.equal(p.note, input.note);
});
test("unconfirmed draft cannot apply; all distinct members must confirm", () => {
  const s = setup(),
    d = createSuggestion(s, input).draft;
  assert.throws(() => applyDraft(s, d));
  confirmDraft(s, d, "a");
  confirmDraft(s, d, "a");
  assert.equal(d.confirmations.length, 1);
  assert.throws(() => applyDraft(s, d));
  assert.throws(() => confirmDraft(s, d, "unknown"));
});
test("confirmed apply really changes data, validates conflicts, refuses replay and supports exact undo", () => {
  const s = setup(),
    before = JSON.stringify(s.itinerary);
  const d = createSuggestion(s, input).draft;
  s.members.forEach((m) => confirmDraft(s, d, m.id));
  applyDraft(s, d);
  assert.equal(s.itinerary[1][0].start, "09:00");
  assert.notEqual(JSON.stringify(s.itinerary), before);
  assert.throws(() => applyDraft(s, d));
  undoAdjustment(s);
  assert.equal(JSON.stringify(s.itinerary), before);
  assert.throws(() => undoAdjustment(s));
});
test("stale draft and tampered conflicting draft are blocked", () => {
  const s = setup(),
    d = createSuggestion(s, input).draft;
  s.itinerary[1][0].notes = "changed";
  assert.throws(() => confirmDraft(s, d, "a"), /失效/);
  const s2 = setup(),
    d2 = createSuggestion(s2, input).draft;
  d2.items[1].start = d2.items[0].start;
  assert.throws(() => validateDraft(s2, d2));
});
test("undo refuses to overwrite later edits", () => {
  const s = setup(),
    d = createSuggestion(s, input).draft;
  s.members.forEach((m) => confirmDraft(s, d, m.id));
  applyDraft(s, d);
  s.itinerary[1][0].notes = "keep this";
  assert.throws(() => undoAdjustment(s), /修改/);
  assert.equal(s.itinerary[1][0].notes, "keep this");
});
test("free-time plan reduces mandatory activities without silently deleting any activity", () => {
  const s = setup(),
    p = createSuggestion(s, { ...input, intent: "free" });
  assert.equal(p.draft.items.length, s.itinerary[1].length);
  assert.ok(p.draft.items.some((a) => a.type === "自由活动"));
  validateDraft(s, p.draft);
});
test("cost suggestions do not invent prices or silently create itinerary changes", () => {
  const p = createSuggestion(setup(), { ...input, intent: "cost" });
  assert.equal(p.draft, null);
  assert.ok(p.text.includes("价格"));
});
