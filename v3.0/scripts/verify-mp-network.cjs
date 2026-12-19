const automator=require('miniprogram-automator');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const m=await automator.connect({wsEndpoint:'ws://127.0.0.1:9421'});
 const records=[];
 try {
 const call=async(action,args={})=>{
 const r=await m.evaluate((data)=>new Promise((resolve,reject)=>wx.request({url:'http://100.87.168.158:5174/api',method:'POST',data,success:r=>resolve(r.data),fail:e=>reject(Error(e.errMsg))})),{action,...args});
 assert.equal(r.ok,true,r.error);return r.data;
 };
 const stamp=Date.now();
 const a=await call('register',{email:`mpa${stamp}@withus.test`,password:'Withus-testing-2026!',name:'小程序甲'});
 const b=await call('register',{email:`mpb${stamp}@withus.test`,password:'Withus-testing-2026!',name:'小程序乙'});
 assert.notEqual(a.user.id,b.user.id);assert.notEqual(a.token,b.token);records.push('两个独立服务端账号和不同会话凭证');
 let t=await call('createTrip',{token:a.token,form:{destination:'小程序联机验收',startDate:'2026-12-12',endDate:'2026-12-13',budget:120000}});
 t=await call('joinTrip',{token:b.token,code:t.inviteCode});records.push('甲创建、乙邀请码加入');
 const save=async(token,patch)=>{t=await call('saveTrip',{token,tripId:t.id,version:t.version,trip:patch,confirmed:true})};
 await save(a.token,{favorites:[{id:'mp-favorite',title:'沙坡尾',note:'验收',url:'',likes:[]}]});
 t=await call('getTrip',{token:b.token,tripId:t.id});assert.equal(t.favorites[0].title,'沙坡尾');records.push('甲收藏，乙获取');
 t.favorites[0].likes=[b.user.id];await save(b.token,{favorites:t.favorites});
 t=await call('getTrip',{token:a.token,tripId:t.id});assert.deepEqual(t.favorites[0].likes,[b.user.id]);records.push('乙独立点赞，甲获取');
 await save(b.token,{itinerary:[[{id:'mp-activity',title:'沙坡尾漫游',start:'10:00',end:'11:00',location:'沙坡尾',notes:'验收',kind:'visit',type:'shared',travel:0}],[]]});
 t=await call('getTrip',{token:a.token,tripId:t.id});assert.equal(t.itinerary[0][0].title,'沙坡尾漫游');records.push('乙新增行程，甲获取');
 await call('logout',{token:b.token});
 const recovered=await call('login',{email:`mpb${stamp}@withus.test`,password:'Withus-testing-2026!'});assert.equal(recovered.user.id,b.user.id);records.push('退出重新登录恢复身份');
 fs.writeFileSync('screenshots/mp-network-verification.json',JSON.stringify({transport:'实际微信模拟器 wx.request；两个账号顺序调用，并非两台设备 UI 操作',passed:records,tripId:t.id},null,2));
 console.log(JSON.stringify({passed:records}));
 }finally{await m.disconnect()}
})().catch(e=>{console.error(e.message);process.exit(1)});

