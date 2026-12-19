import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { Repository } = require("../server/repository.cjs");
const { createCore } = require("../uniCloud-aliyun/cloudfunctions/withus/core.cjs");

const form = {
  name: "正式旅行",
  destination: "杭州",
  startDate: "2026-12-12",
  endDate: "2026-12-14",
  budget: 200000,
  cover: "/static/park.jpg",
};
async function setup(count = 2) {
  const repo = new Repository(":memory:"),
    api = createCore({ transaction: (fn) => repo.transaction((tx) => fn({ ...tx, list: undefined })) }),
    users = [];
  for (let i = 0; i < count; i++) {
    const r = await api({
      action: "register",
      email: `user${i}@withus.test`,
      password: "product-password",
      name: `成员${i}`,
      avatar: ["sage", "sand", "sky", "clay", "olive", "ochre", "mist", "rose"][i % 8],
    });
    assert.equal(r.ok, true);
    users.push(r.data);
  }
  let trip = (await api({ action: "createTrip", token: users[0].token, form })).data;
  for (let i = 1; i < count; i++) {
    const r = await api({
      action: "joinTrip",
      token: users[i].token,
      code: trip.inviteCode,
    });
    assert.equal(r.ok, true);
    trip = r.data;
  }
  return { repo, api, users, trip };
}
const edit = (api, user, trip, tripPatch) =>
  api({
    action: "saveTrip",
    token: user.token,
    tripId: trip.id,
    version: trip.version,
    trip: tripPatch,
    confirmed: true,
  });

test("profile changes propagate to every trip while IDs and bills stay intact", async () => {
  const { repo, api, users, trip } = await setup(2);
  try {
    const [a, b] = users;
    const bill = {
      id: "bill-1",
      title: "晚餐",
      amount: 10000,
      payer: a.user.id,
      participants: [a.user.id, b.user.id],
      category: "餐饮",
      date: trip.startDate,
    };
    let saved = await edit(api, a, trip, { bills: [bill] });
    assert.equal(saved.ok, true);
    const updated = await api({
      action: "updateProfile",
      token: a.token,
      name: "新昵称",
      avatar: "ochre",
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.data.user.id, a.user.id);
    assert.equal(updated.data.user.name, "新昵称");
    assert.equal(updated.data.user.avatar, "ochre");
    const fromB = await api({ action: "getTrip", token: b.token, tripId: trip.id });
    const member = fromB.data.members.find((m) => m.id === a.user.id);
    assert.equal(member.name, "新昵称");
    assert.equal(member.initial, "新");
    assert.equal(member.avatar, "ochre");
    assert.equal(member.color, "#c2a16f");
    assert.deepEqual(fromB.data.bills, [bill]);
    const session = await api({ action: "getSession", token: a.token });
    assert.equal(session.data.user.email, a.user.email);
    const bad = await api({
      action: "updateProfile",
      token: a.token,
      name: "x",
      avatar: "../../etc/passwd",
    });
    assert.equal(bad.ok, false);
  } finally {
    repo.close();
  }
});

test("any active member edits trip info, only creator ends, deletes and reopens", async () => {
  const { repo, api, users, trip } = await setup(2);
  try {
    const [a, b] = users;
    const byB = await api({
      action: "updateTrip",
      token: b.token,
      tripId: trip.id,
      version: trip.version,
      form: { name: "乙改的名字", destination: "苏州", startDate: "2026-12-12", endDate: "2026-12-15" },
      confirmed: true,
    });
    assert.equal(byB.ok, true);
    assert.equal(byB.data.name, "乙改的名字");
    assert.equal(byB.data.destination, "苏州");
    assert.equal(byB.data.itinerary.length, 4);
    assert.equal(
      (
        await api({
          action: "updateTrip",
          token: b.token,
          tripId: trip.id,
          version: byB.data.version,
          form: { status: "ended" },
          confirmed: true,
        })
      ).code,
      "FORBIDDEN",
    );
    const ending = await api({
      action: "updateTrip",
      token: a.token,
      tripId: trip.id,
      version: byB.data.version,
      form: { status: "ended" },
      confirmed: true,
    });
    assert.equal(ending.ok, true);
    assert.equal(ending.data.status, "ended");
    assert.equal(
      (
        await edit(api, a, ending.data, {
          budget: 1,
        })
      ).code,
      "VALIDATION",
    );
    assert.equal(
      (
        await api({
          action: "updateTrip",
          token: a.token,
          tripId: trip.id,
          version: ending.data.version,
          form: { name: "结束后改名" },
          confirmed: true,
        })
      ).ok,
      false,
    );
    assert.equal(
      (
        await api({
          action: "removeMember",
          token: a.token,
          tripId: trip.id,
          memberId: b.user.id,
          confirmed: true,
        })
      ).ok,
      false,
    );
    const reopened = await api({
      action: "updateTrip",
      token: a.token,
      tripId: trip.id,
      version: ending.data.version,
      form: { status: "active" },
      confirmed: true,
    });
    assert.equal(reopened.data.status, "active");
    assert.equal(
      (
        await api({
          action: "deleteTrip",
          token: b.token,
          tripId: trip.id,
          version: reopened.data.version,
          confirmed: true,
        })
      ).code,
      "FORBIDDEN",
    );
    const removed = await api({
      action: "deleteTrip",
      token: a.token,
      tripId: trip.id,
      version: reopened.data.version,
      confirmed: true,
    });
    assert.equal(removed.ok, true);
    const list = await api({ action: "listTrips", token: b.token });
    assert.equal(list.data.length, 0);
    assert.equal(
      (await api({ action: "getTrip", token: b.token, tripId: trip.id })).code,
      "FORBIDDEN",
    );
  } finally {
    repo.close();
  }
});

test("trip date changes refuse to silently drop scheduled days or out-of-range bills", async () => {
  const { repo, api, users, trip } = await setup(1);
  try {
    const a = users[0];
    const activity = {
      id: "act-1",
      title: "博物馆",
      start: "09:00",
      end: "10:00",
      location: "市中心",
      kind: "活动",
      type: "共同活动",
      travel: "",
      notes: "",
      participants: [a.user.id],
    };
    let saved = await edit(api, a, trip, {
      itinerary: [[], [activity], []],
    });
    assert.equal(saved.ok, true);
    const shrink = await api({
      action: "updateTrip",
      token: a.token,
      tripId: trip.id,
      version: saved.data.version,
      form: { startDate: "2026-12-12", endDate: "2026-12-12" },
      confirmed: true,
    });
    assert.equal(shrink.ok, false);
    saved = await edit(api, a, saved.data, {
      itinerary: [[], [], []],
      bills: [
        {
          id: "bill-1",
          title: "门票",
          amount: 100,
          payer: a.user.id,
          participants: [a.user.id],
          category: "门票",
          date: "2026-12-14",
        },
      ],
    });
    assert.equal(saved.ok, true);
    assert.equal(
      (
        await api({
          action: "updateTrip",
          token: a.token,
          tripId: trip.id,
          version: saved.data.version,
          form: { startDate: "2026-12-12", endDate: "2026-12-13" },
          confirmed: true,
        })
      ).ok,
      false,
    );
  } finally {
    repo.close();
  }
});

test("leaving and removal preserve historical bills and new members do not inherit them", async () => {
  const { repo, api, users, trip } = await setup(3);
  try {
    const [a, b, c] = users;
    const bill = {
      id: "bill-1",
      title: "三人房",
      amount: 30000,
      payer: a.user.id,
      participants: [a.user.id, b.user.id],
      category: "住宿",
      date: trip.startDate,
    };
    let saved = await edit(api, a, trip, { bills: [bill] });
    assert.equal(saved.ok, true);
    const fromC = await api({ action: "getTrip", token: c.token, tripId: trip.id });
    assert.deepEqual(fromC.data.bills, [bill]);
    assert.ok(!fromC.data.bills[0].participants.includes(c.user.id));
    const privateDraft = await api({
      action: "submitFeedback",
      token: b.token,
      tripId: trip.id,
      text: "退出前的私密反馈",
      day: 0,
    });
    assert.equal(privateDraft.ok, true);
    const analysis = await api({
      action: "analyze",
      token: b.token,
      tripId: trip.id,
      day: 0,
    });
    assert.equal(analysis.ok, true);
    assert.equal(
      (
        await api({
          action: "leaveTrip",
          token: b.token,
          tripId: trip.id,
          confirmed: true,
        })
      ).ok,
      true,
    );
    const afterLeave = await api({
      action: "getTrip",
      token: a.token,
      tripId: trip.id,
    });
    assert.ok(afterLeave.data.members.find((m) => m.id === b.user.id).leftAt);
    assert.deepEqual(afterLeave.data.bills, [bill]);
    assert.equal(
      (
        await edit(api, b, afterLeave.data, { budget: 1 })
      ).code,
      "FORBIDDEN",
    );
    assert.equal(
      (
        await api({
          action: "publishFeedback",
          token: b.token,
          feedbackId: privateDraft.data.id,
          confirmed: true,
        })
      ).code,
      "FORBIDDEN",
    );
    assert.equal(
      (
        await api({
          action: "publishProposal",
          token: b.token,
          proposalId: analysis.data.id,
          confirmed: true,
        })
      ).code,
      "FORBIDDEN",
    );
    assert.equal(
      (
        await api({
          action: "publishSuggestion",
          token: b.token,
          tripId: trip.id,
          text: "退出后的建议",
          confirmed: true,
        })
      ).code,
      "FORBIDDEN",
    );
    assert.equal(
      (
        await api({
          action: "removeMember",
          token: c.token,
          tripId: trip.id,
          memberId: a.user.id,
          confirmed: true,
        })
      ).code,
      "FORBIDDEN",
    );
    const removed = await api({
      action: "removeMember",
      token: a.token,
      tripId: trip.id,
      memberId: c.user.id,
      confirmed: true,
    });
    assert.equal(removed.ok, true);
    assert.ok(removed.data.members.find((m) => m.id === c.user.id).leftAt);
    assert.deepEqual(removed.data.bills, [bill]);
  } finally {
    repo.close();
  }
});

test("dynamic member count reaches eight and every active member can write", async () => {
  const { repo, api, users, trip } = await setup(8);
  try {
    assert.equal(trip.members.length, 8);
    assert.equal(new Set(trip.members.map((m) => m.id)).size, 8);
    const favorite = {
      id: "fav-1",
      title: "八人共同景点",
      note: "",
      photo: "park",
      url: "",
      likes: [],
    };
    const r = await edit(api, users[7], trip, { favorites: [favorite] });
    assert.equal(r.ok, true);
    assert.equal(r.data.favorites[0].title, "八人共同景点");
  } finally {
    repo.close();
  }
});

test("activity participants must be real trip members", async () => {
  const { repo, api, users, trip } = await setup(2);
  try {
    const activity = {
      id: "act-1",
      title: "共同活动",
      start: "09:00",
      end: "10:00",
      location: "公园",
      kind: "活动",
      type: "共同活动",
      travel: "",
      notes: "",
      participants: [users[0].user.id, "outsider"],
    };
    const r = await edit(api, users[0], trip, {
      itinerary: [[activity], [], []],
    });
    assert.equal(r.ok, false);
    activity.participants = [users[0].user.id];
    const valid = await edit(api, users[0], trip, {
      itinerary: [[activity], [], []],
    });
    assert.equal(valid.ok, true);
  } finally {
    repo.close();
  }
});

test("creator transfer and member removal unassign tasks while bills survive", async () => {
  const { repo, api, users, trip } = await setup(3);
  try {
    const [a, b, c] = users;
    const bill = {
      id: "bill-1",
      title: "历史账单",
      amount: 9000,
      payer: a.user.id,
      participants: [a.user.id, b.user.id, c.user.id],
      category: "餐饮",
      date: trip.startDate,
    };
    let saved = await edit(api, c, trip, {
      bills: [bill],
      tasks: [{ id: "task-c", title: "丙的任务", owner: c.user.id, done: false }],
    });
    assert.equal(saved.ok, true);
    const leave = await api({
      action: "leaveTrip",
      token: a.token,
      tripId: trip.id,
      confirmed: true,
    });
    assert.equal(leave.ok, true);
    const afterLeave = await api({
      action: "getTrip",
      token: b.token,
      tripId: trip.id,
    });
    assert.equal(afterLeave.data.creatorId, b.user.id);
    assert.equal(
      afterLeave.data.members.find((m) => m.id === a.user.id).leftAt != null,
      true,
    );
    assert.equal(afterLeave.data.tasks.find((t) => t.id === "task-c").owner, c.user.id);
    const removed = await api({
      action: "removeMember",
      token: b.token,
      tripId: trip.id,
      memberId: c.user.id,
      confirmed: true,
    });
    assert.equal(removed.ok, true);
    assert.equal(removed.data.tasks.find((t) => t.id === "task-c").owner, "");
    assert.deepEqual(removed.data.bills, [bill]);
    assert.equal(
      (
        await api({
          action: "leaveTrip",
          token: b.token,
          tripId: trip.id,
          confirmed: true,
        })
      ).ok,
      false,
    );
  } finally {
    repo.close();
  }
});

test("extending dates preserves existing days and appends empty ones", async () => {
  const { repo, api, users, trip } = await setup(1);
  try {
    const a = users[0];
    const activity = {
      id: "act-keep",
      title: "保留的活动",
      start: "09:00",
      end: "10:00",
      location: "原地点",
      kind: "活动",
      type: "共同活动",
      travel: "",
      notes: "",
      participants: [a.user.id],
    };
    const saved = await edit(api, a, trip, {
      itinerary: [[], [activity], []],
    });
    assert.equal(saved.ok, true);
    const extended = await api({
      action: "updateTrip",
      token: a.token,
      tripId: trip.id,
      version: saved.data.version,
      form: { startDate: "2026-12-12", endDate: "2026-12-16" },
      confirmed: true,
    });
    assert.equal(extended.ok, true);
    assert.equal(extended.data.itinerary.length, 5);
    assert.equal(extended.data.itinerary[1][0].id, "act-keep");
    assert.deepEqual(extended.data.itinerary[3], []);
    assert.deepEqual(extended.data.itinerary[4], []);
  } finally {
    repo.close();
  }
});

test("a suggestion is published directly with the member's exact wording", async () => {
  const { repo, api, users, trip } = await setup(2);
  try {
    const [a, b] = users;
    const text = "建议下午留一小时自由休息，再一起确认是否减少景点。";
    const published = await api({
      action: "publishSuggestion",
      token: a.token,
      tripId: trip.id,
      text,
      confirmed: true,
    });
    assert.equal(published.ok, true);
    assert.equal(published.data.proposals.length, 1);
    assert.equal(published.data.proposals[0].text, text);
    assert.equal(published.data.proposals[0].source, "user");
    assert.equal(published.data.proposals[0].draft, null);
    const fromB = await api({ action: "getTrip", token: b.token, tripId: trip.id });
    assert.equal(fromB.data.proposals[0].text, text);
    assert.equal(
      (
        await api({
          action: "publishSuggestion",
          token: a.token,
          tripId: trip.id,
          text: "未确认不建议发布",
        })
      ).ok,
      false,
    );
    const ended = await api({
      action: "updateTrip",
      token: a.token,
      tripId: trip.id,
      version: published.data.version,
      form: { status: "ended" },
      confirmed: true,
    });
    assert.equal(ended.ok, true);
    assert.equal(
      (
        await api({
          action: "publishSuggestion",
          token: a.token,
          tripId: trip.id,
          text: "结束后不能发布",
          confirmed: true,
        })
      ).ok,
      false,
    );
  } finally {
    repo.close();
  }
});

test("ordinary usernames authenticate and legacy email accounts retain identity", async () => {
  const repo = new Repository(":memory:");
  const api = createCore(repo);
  try {
    for (const username of ["xiaoxia", "legacy@withus.test"]) {
      const registered = await api({action:"register",username,password:"classroom-password",name:"小夏"});
      assert.equal(registered.ok,true);
      const logged = await api({action:"login",username,password:"classroom-password"});
      assert.equal(logged.ok,true);
      assert.equal(logged.data.user.id,registered.data.user.id);
      assert.equal((await api({action:"register",username,password:"classroom-password",name:"重复"})).ok,false);
    }
  } finally { repo.close(); }
});

test("short invitation and authenticated support, withdrawal and stale vote protection",async()=>{
 const {repo,api,users:[a,b],trip}=await setup();
 try{
 assert.match(trip.inviteCode,/^[A-F0-9]{12}$/);
 const t=(await api({action:"publishSuggestion",token:a.token,tripId:trip.id,confirmed:true,text:"午餐晚一点"})).data;
 const vote={action:"voteSuggestion",proposalId:t.proposals[0].id,tripId:t.id,token:b.token,version:t.version,confirmed:true,support:true};
 const voted=await api(vote);
 assert.deepEqual(voted.data.proposals[0].supporters,[b.user.id]);
 assert.equal((await api(vote)).code,"CONFLICT");
 assert.deepEqual((await api({...vote,support:false,version:voted.data.version})).data.proposals[0].supporters,[]);
 }finally{repo.close()}
});
