import {test} from "node:test";
import assert from "node:assert/strict";
import {reorderDay} from "../src/utils/reorder.js";
const day=[{id:"a",start:"09:00",end:"11:00",travel:0},{id:"b",start:"11:15",end:"12:00",travel:30}];
test("reorder preserves duration, breaks and original; changed routes become unknown",()=>{
 const result=reorderDay(day,["b","a"]);
 assert.deepEqual(result.map(x=>[x.start,x.end,x.travel]),[["09:00","09:45",""],["10:00","12:00",""]]);
 assert.equal(day[1].travel,30);
 assert.deepEqual(reorderDay(day,["a","b"]),day);
});
test("reorder rejects stale, overlapping and locked plans",()=>{
 assert.throws(()=>reorderDay(day,["b","b"]));
 assert.throws(()=>reorderDay([{...day[0],locked:true},day[1]],["b","a"]));
 assert.throws(()=>reorderDay([day[0],{...day[1],start:"10:30"}],["b","a"]));
});
