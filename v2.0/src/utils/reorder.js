import { minutes } from "./schedule.js";
const clock = n => [Math.floor(n / 60), n % 60].map(v=>String(v).padStart(2,"0")).join(":");
export function reorderDay(original, ids) {
  const byId = new Map(original.map(a=>[a.id,a]));
  if (!ids.length || ids.length !== original.length || new Set(ids).size !== ids.length || ids.some(id=>!byId.has(id)))
    throw Error("行程已变更，请重新排序");
  let end = minutes(original[0].start);
  return ids.map((id,i)=>{
    const item = byId.get(id);
    const gap = i ? minutes(original[i].start) - minutes(original[i-1].end) : 0;
    if (gap < 0) throw Error("请先处理时间重叠");
    const start = end + gap;
    end = start + minutes(item.end) - minutes(item.start);
    if (item.locked && start !== minutes(item.start)) throw Error("固定活动不能改时");
    return {...item,start:clock(start),end:clock(end),travel:i && ids[i-1] === original[original.indexOf(item)-1]?.id ? item.travel : i === 0 && original[0].id === id ? item.travel : ""};
  });
}
