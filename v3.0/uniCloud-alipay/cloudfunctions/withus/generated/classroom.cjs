// Generated from src/data/classroom.js by server/build-core.cjs. Do not edit.
// Shared, pure classroom seed. Online rooms supply their actual member IDs.
function classroomContent(
  members,
  startDate,
  { includeBills = false } = {},
) {
  const ids = members.map((m) => m.id);
  const activity = (
    id,
    title,
    start,
    end,
    travel,
    kind = "活动",
    type = "共同活动",
  ) => ({
    id,
    title,
    start,
    end,
    location: title,
    travel,
    kind,
    type,
    notes: "课堂演示安排；交通时间为演示估计，请按实际情况调整。",
  });
  return {
    favorites: ["沙坡尾", "厦门植物园", "环岛路", "曾厝垵"].map((title, i) => ({
      id: `xf${i + 1}`,
      title,
      note: "课堂演示收藏，可一起点赞或补充想法。",
      photo: i === 0 || i === 3 ? "market" : "park",
      url: "",
      likes: [],
    })),
    itinerary: [
      [
        activity("x11", "厦门植物园", "09:00", "11:00", 0),
        activity("x12", "沙坡尾", "11:15", "12:00", 30),
        activity("x13", "午餐", "12:00", "12:30", 0, "用餐"),
        activity("x14", "环岛路", "12:45", "15:00", 15),
        activity("x15", "曾厝垵", "15:15", "17:00", 15),
      ],
      [
        activity("x21", "睡个懒觉，慢慢吃早餐", "09:30", "10:30", 0, "用餐"),
        activity(
          "x22",
          "海边自由散步",
          "11:00",
          "12:00",
          15,
          "休息",
          "自由活动",
        ),
        activity("x23", "午餐与整理行李", "12:30", "14:00", 15, "用餐"),
        activity("x24", "从容返程", "15:00", "16:00", 30, "休息"),
      ],
    ],
    bills:
      includeBills && ids.length >= 2
        ? [
            ["xb1", "演示：一晚住宿", 36000, ids[0], "住宿"],
            ["xb2", "演示：午餐", 12000, ids[1], "餐饮"],
            ["xb3", "演示：交通", 4000, ids[0], "交通"],
          ].map(([id, title, amount, payer, category]) => ({
            id,
            title,
            amount,
            payer,
            category,
            participants: ids.slice(0, 2),
            date: startDate,
          }))
        : [],
    tasks: ["确认入住信息", "找一家午餐店", "确认返程安排"].map((title, i) => ({
      id: i + 1,
      title,
      owner: "",
      done: false,
    })),
  };
}

module.exports={classroomContent};
