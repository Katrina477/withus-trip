import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
for(const c of ['alipay','aliyun']){
 const {parseRoute,posts,ferries}=require('../uniCloud-'+c+'/cloudfunctions/withus/research.cjs');
 test(c+' ferry directions, no guessing when source changes',async()=>{
 const text='东渡客运码头发船时间）鼓浪屿三丘田码头 航程时间：约20分钟 票价：35元/人。<tr><td>07:30</td><td>07:40</td></tr><tr><td>08:00</td><td>08:10</td></tr>';
 const r=parseRoute(text,'三丘田','url');
 assert.deepEqual(r.out,['07:30','08:00']);assert.deepEqual(r.back,['07:40','08:10']);
 assert.equal(parseRoute(text,'内厝澳','url'),null);
 const offline=await ferries(async()=>{throw Error()});
 assert.equal(offline.sale,null);assert.deepEqual(offline.routes,[]);
 });
 test(c+' discussions filter by score and relevance, strip HTML, fail closed',async()=>{
 const q={title:'Gardens in Tokyo',score:8,is_answered:true,accepted_answer_id:7,question_id:3};
 const data=await posts('东京',async url=>JSON.stringify({items:url.includes('/answers/')?[{question_id:3,answer_id:7,score:4,body:'<p>walk</p>',creation_date:1700000000}]:[q,{...q,score:1},{...q,title:'Visa to visit Tokyo'}]}));
 assert.equal(data.items.length,1);assert.equal(data.items[0].excerpt,'walk');
 assert.equal((await posts('厦门',async()=>{throw Error()})).status,'offline')
 });
}
