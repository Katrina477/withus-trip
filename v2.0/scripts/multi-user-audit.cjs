// Read-only audit of product code. Creates isolated test accounts/data on the real local API.
// Does not save account passwords or session tokens. Restarts only the verified local WithUs API.
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'screenshots/multi-user-audit');
fs.mkdirSync(out, { recursive: true });
const report = { startedAt: new Date().toISOString(), origin: 'http://127.0.0.1:5174', api: 'http://127.0.0.1:8787/api', steps: [] };
const stamp = Date.now();
const tripName = `四人真实协作审计-${stamp}`;
let browsers = [], clients = [], trip, feedback;
const field = (p, label) => p.locator('.sheet uni-label').filter({ hasText: label }).locator('input,textarea');
const click = (p, name) => p.getByRole('button', { name, exact: true }).click();
const panel = p => p.locator('.network-entry').click();
const close = p => click(p, '关闭');
const confirm = p => p.locator('.uni-modal__btn_primary').click();
const flush = () => fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(report, null, 2));
async function step(name, fn) {
  try { const evidence = await fn(); report.steps.push({ name, status: 'pass', evidence }); console.log('PASS', name); }
  catch (e) { report.steps.push({ name, status: 'fail', error: e.message }); throw e; }
  finally { flush(); }
}
async function api(client, action, args = {}) {
  const r = await client.context.request.post(report.api, { data: { action, token: client.token, ...args } });
  return r.json();
}
async function read(c) { const r = await api(c, 'getTrip', { tripId: trip.id }); assert.equal(r.ok, true); return r.data; }
async function captured(p, action, fn) {
  const response = p.waitForResponse(r => r.url() === report.api && r.request().postDataJSON()?.action === action);
  await fn(); const res = await response; const body = await res.json();
  if (!body.ok && action === 'joinTrip') console.log('JOIN_DIAGNOSTIC', { sentLength:res.request().postDataJSON().code?.length, matchesExpected:res.request().postDataJSON().code===trip.inviteCode });
  assert.equal(body.ok, true, JSON.stringify(body)); return body.data;
}
async function submit(p) {
  await panel(p); await click(p, '确认提交修改'); await confirm(p);
  await expect(p.getByText('已保存到服务器', { exact: true })).toBeVisible(); await close(p);
}
async function refresh(p) {
  await panel(p); await click(p, '刷新旅行');
  await expect(p.getByText('已获取最新版本', { exact: true })).toBeVisible(); await close(p);
}
async function login(c) {
  await field(c.page, '邮箱').fill(c.email); await field(c.page, '密码').fill(c.password);
  const data = await captured(c.page, 'login', () => click(c.page, '登录'));
  assert.equal(data.user.id, c.user.id); c.token = data.token;
  await click(c.page, `${tripName} · 进入`); await expect(c.page.getByText(tripName, { exact: true }).first()).toBeVisible();
  await close(c.page);
}
async function verifyShared(c) {
  const t = await read(c);
  assert.equal(t.members.length, 4);
  assert.equal(t.favorites[0].title, '审计共享景点');
  assert.equal(t.bills[0].amount, 8801);
  assert.equal(t.tasks[0].owner, clients[1].user.id);
  assert.equal(t.proposals.length, 1);
  assert.equal(t.itinerary.flat().length, 0);
  return t;
}
(async () => {
  try {
    await step('四个独立 Chromium 进程通过 UI 注册，用户 ID 与令牌均不同', async () => {
      for (const letter of ['A', 'B', 'C', 'D']) {
        const browser = await chromium.launch({ args: ['--no-proxy-server'] }); browsers.push(browser);
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const page = await context.newPage(); page.setDefaultTimeout(15000);
        const c = { context, page, email: `audit-${stamp}-${letter}@withus.test`, password: crypto.randomBytes(20).toString('hex'), name: `审计${letter}` };
        c.errors = []; page.on('pageerror', e => c.errors.push(e.message));
        await page.goto(report.origin); await panel(page);
        await field(page, '邮箱').fill(c.email); await field(page, '密码').fill(c.password); await field(page, '昵称').fill(c.name);
        const data = await captured(page, 'register', () => click(page, '注册测试账号'));
        Object.assign(c, data); clients.push(c);
        await expect(page.getByText(`当前账号：${c.name}（不能模拟切换他人）`)).toBeVisible();
      }
      assert.equal(new Set(clients.map(c => c.user.id)).size, 4);
      assert.equal(new Set(clients.map(c => c.token)).size, 4);
      report.accounts = clients.map(c => ({ name: c.name, userId: c.user.id, email: c.email }));
      return { browserProcesses: 4, isolatedContexts: 4, distinctUserIds: 4, distinctTokens: 4 };
    });
    const [a,b,c,d] = clients;
    await step('A 通过 UI 创建空白旅行，服务端生成随机邀请码', async () => {
      await field(a.page, '旅行名称').fill(tripName); await field(a.page, '目的地').fill('泉州');
      await field(a.page, '开始日期').fill('2026-12-12'); await field(a.page, '结束日期').fill('2026-12-13');
      trip = await captured(a.page, 'createTrip', () => click(a.page, '创建联网旅行'));
      assert.match(trip.inviteCode, /^[A-F0-9]{36}$/); assert.equal(trip.members.length, 1);
      for (const k of ['favorites','bills','tasks','proposals']) assert.deepEqual(trip[k], []);
      assert.ok(trip.itinerary.every(day => day.length === 0));
      report.trip = { id: trip.id, name: trip.name, inviteLength: trip.inviteCode.length };
      return { empty: true, inviteBits: 144 };
    });
    await step('未加入成员拒绝读取/写入；无令牌拒绝；错误密码与无效邀请码拒绝', async () => {
      assert.equal((await api(b,'getTrip',{tripId:trip.id})).code,'FORBIDDEN');
      assert.equal((await api(b,'saveTrip',{tripId:trip.id,version:trip.version,trip:{budget:1},confirmed:true})).code,'FORBIDDEN');
      assert.equal((await api(b,'getTrip',{tripId:trip.id,token:''})).code,'AUTH');
      assert.equal((await api(b,'login',{email:a.email,password:'incorrect-password-2026'})).code,'AUTH');
      await field(b.page,'邀请码').fill('INVALID-AUDIT-CODE'); await click(b.page,'通过邀请码加入');
      await expect(b.page.getByText('邀请码无效',{exact:true})).toBeVisible();
      return { outsiderRead:'FORBIDDEN', outsiderWrite:'FORBIDDEN', noToken:'AUTH', invalidInvite:'NOT_FOUND' };
    });
    await step('B、C、D 各自在 UI 输入邀请码加入，重复加入不产生重复成员', async () => {
      for (const person of [b,c,d]) {
        await field(person.page,'邀请码').fill(trip.inviteCode);
        // uni-h5 useValueSync throttles input/model propagation by 100 ms.
        // Keep the observed rapid-retry failure in attempt-1/3; use normal input cadence here.
        await person.page.waitForTimeout(150);
        await captured(person.page,'joinTrip',()=>click(person.page,'通过邀请码加入'));
        await close(person.page);
      }
      const before = await read(a);
      const duplicate = await api(b,'joinTrip',{code:trip.inviteCode.toLowerCase()});
      assert.equal(duplicate.data.members.length,4); assert.equal(duplicate.data.version,before.version);
      await close(a.page);
      for (const person of clients) { await refresh(person.page); assert.equal((await read(person)).members.length,4); }
      return { members:4, duplicateJoin:'idempotent', caseInsensitive:true };
    });
    await step('A UI 新增收藏，提交前 B 不可见，确认提交后 B 刷新可见', async () => {
      await click(a.page,'新增收藏'); await field(a.page,'地点名称').fill('审计共享景点'); await click(a.page,'保存收藏');
      assert.equal((await read(b)).favorites.length,0);
      await submit(a.page); await refresh(b.page);
      await expect(b.page.getByText('审计共享景点',{exact:true})).toBeVisible();
      return { beforeSubmit:0, afterSubmit:(await read(b)).favorites.length };
    });
    await step('四个账号各自点赞，不能伪造其他成员点赞', async () => {
      for (const person of clients) {
        await refresh(person.page); await click(person.page,'想去审计共享景点'); await submit(person.page);
      }
      const t = await read(a); assert.deepEqual(new Set(t.favorites[0].likes),new Set(clients.map(p=>p.user.id)));
      const fake = structuredClone(t.favorites); fake[0].likes = fake[0].likes.filter(id=>id!==a.user.id);
      assert.equal((await api(b,'saveTrip',{tripId:t.id,version:t.version,trip:{favorites:fake},confirmed:true})).code,'FORBIDDEN');
      return { likes:4, forgedVote:'FORBIDDEN' };
    });
    await step('B UI 新增行程并编辑，A 刷新看到新增与修改', async () => {
      await refresh(b.page); await click(b.page,'行程'); await click(b.page,'新增行程');
      await field(b.page,'活动名称').fill('审计行程初稿'); await field(b.page,'开始时间').fill('09:00');
      await field(b.page,'结束时间').fill('10:00'); await field(b.page,'地点').fill('审计公园'); await click(b.page,'保存行程');
      await submit(b.page); await refresh(a.page); await click(a.page,'行程');
      await expect(a.page.getByText('审计行程初稿',{exact:true})).toBeVisible();
      await b.page.getByText('审计行程初稿',{exact:true}).click(); await field(b.page,'活动名称').fill('审计行程已修改');
      await field(b.page,'开始时间').fill('10:00'); await field(b.page,'结束时间').fill('11:00'); await click(b.page,'保存行程');
      await submit(b.page); await refresh(a.page);
      await expect(a.page.getByText('审计行程已修改',{exact:true})).toBeVisible();
      assert.equal((await read(a)).itinerary.flat()[0].start,'10:00');
      await a.page.screenshot({path:path.join(out,'a-shared-itinerary.png')});
      return { created:true, edited:true, start:'10:00' };
    });
    await step('B UI 删除行程并提交，A 刷新确认服务端删除', async () => {
      await b.page.getByText('审计行程已修改',{exact:true}).click(); await click(b.page,'删除这项安排'); await confirm(b.page);
      await submit(b.page); await refresh(a.page); assert.equal((await read(a)).itinerary.flat().length,0);
      await expect(a.page.getByText('审计行程已修改',{exact:true})).toHaveCount(0);
      return { remainingActivities:0 };
    });
    await step('B UI 记账 88.01 元由四人分摊，A 看到正确三笔结算', async () => {
      await click(b.page,'账本'); await click(b.page,'新增账单'); await field(b.page,'消费名称').fill('审计四人午餐');
      await field(b.page,'金额').fill('88.01'); await click(b.page,'保存账单'); await submit(b.page);
      await refresh(a.page); await click(a.page,'账本'); await expect(a.page.getByText('审计四人午餐',{exact:true})).toBeVisible();
      await expect(a.page.locator('.budget-amount')).toContainText('88.01');
      const texts = await a.page.locator('.transfer').allTextContents(); assert.equal(texts.length,3);
      const amounts = await a.page.locator('.transfer-money').allTextContents();
      assert.deepEqual(amounts.map(t=>t.replace(/[^\d.]/g,'')).sort(),['22.00','22.00','22.01']);
      assert.ok(texts.every(t=>t.includes('审计B')));
      assert.equal((await read(a)).bills[0].payer,b.user.id);
      await a.page.screenshot({path:path.join(out,'a-shared-wallet.png'),fullPage:true});
      return { cents:8801, payer:'B', participants:4, transfers:texts };
    });
    await step('A UI 创建任务，B UI 认领并完成，A 刷新获取真实状态', async () => {
      await panel(a.page); await field(a.page,'添加共享任务').fill('审计确认车次'); await click(a.page,'添加到待提交修改'); await close(a.page); await submit(a.page);
      await refresh(b.page); await click(b.page,'我们'); await click(b.page,'我来认领'); await confirm(b.page); await submit(b.page);
      await refresh(a.page); await click(a.page,'我们');
      await expect(a.page.locator('.task-row')).toContainText('审计B');
      await click(b.page,'标记完成'); await confirm(b.page); await submit(b.page); await refresh(a.page);
      await expect(a.page.locator('.task-row')).toContainText('已完成');
      const t = await read(a); assert.equal(t.tasks[0].owner,b.user.id); assert.equal(t.tasks[0].done,true);
      const forged = structuredClone(t.tasks); forged[0].owner=a.user.id;
      assert.equal((await api(a,'saveTrip',{tripId:t.id,version:t.version,trip:{tasks:forged},confirmed:true})).code,'FORBIDDEN');
      await a.page.screenshot({path:path.join(out,'a-four-members-task.png'),fullPage:true});
      return { owner:'B', done:true, stolenTask:'FORBIDDEN' };
    });
    const privateText = `审计私密原文-${stamp}，每天太早起很累，希望晚一点出发。`;
    await step('A UI 提交私密意见；B/C/D 原文读取及 B 代发被服务端拒绝', async () => {
      await panel(a.page); await field(a.page,'私密意见').fill(privateText);
      feedback = await captured(a.page,'submitFeedback',()=>click(a.page,'确认提交私密意见并生成预览'));
      assert.equal((await api(a,'getFeedback',{feedbackId:feedback.id})).data.text,privateText);
      for(const person of [b,c,d]) {
        assert.equal((await api(person,'getFeedback',{feedbackId:feedback.id})).code,'FORBIDDEN');
        const visible = await api(person,'listTrips'); assert.ok(!JSON.stringify(visible).includes(privateText));
      }
      assert.equal((await api(b,'publishFeedback',{feedbackId:feedback.id,confirmed:true})).code,'FORBIDDEN');
      assert.equal((await api(a,'publishFeedback',{feedbackId:feedback.id,confirmed:false})).ok,false);
      assert.equal((await read(b)).proposals.length,0);
      return { source:feedback.source, othersRead:'FORBIDDEN', otherPublishes:'FORBIDDEN', unconfirmedPublish:'rejected', publicBeforeConsent:0 };
    });
    await step('A UI 主动授权发布，B 刷新只看到匿名提案，未收到原文/作者字段', async () => {
      await click(a.page,'确认发布匿名提案'); await confirm(a.page);
      await expect(a.page.getByRole('button',{name:'确认发布匿名提案',exact:true})).toHaveCount(0); await close(a.page);
      await refresh(b.page); await panel(b.page); await expect(b.page.locator('.sheet').getByText(feedback.proposal,{exact:true})).toBeVisible();
      await expect(b.page.getByText(privateText,{exact:true})).toHaveCount(0);
      const t=await read(b); assert.equal(t.proposals.length,1); assert.ok(!JSON.stringify(t).includes(privateText));
      assert.equal(t.proposals[0].owner,undefined); assert.equal(t.proposals[0].author,undefined);
      await b.page.screenshot({path:path.join(out,'b-authorized-proposal.png'),fullPage:true}); await close(b.page);
      return { publicProposals:1, includesRawText:false, includesAuthor:false };
    });
    await step('旧版本提交被拒绝；不能改其他成员状态或私密集合', async () => {
      const t=await read(a);
      assert.equal((await api(a,'saveTrip',{tripId:t.id,version:t.version-1,trip:{budget:1},confirmed:true})).code,'CONFLICT');
      assert.equal((await api(b,'saveTrip',{tripId:t.id,version:t.version,trip:{statuses:{...t.statuses,[a.user.id]:'有点累'}},confirmed:true})).code,'FORBIDDEN');
      assert.equal((await api(b,'saveTrip',{tripId:t.id,version:t.version,trip:{private_feedback:[]},confirmed:true})).ok,false);
      assert.equal((await api(b,'saveTrip',{tripId:t.id,version:t.version,trip:{proposals:[]},confirmed:true})).ok,false);
      return { stale:'CONFLICT', forgedStatus:'FORBIDDEN', privateField:'rejected', forgedProposals:'rejected' };
    });
    await step('联网数据不写 localStorage；四个客户端读到相同服务端快照', async () => {
      for(const person of clients) {
        await verifyShared(person);
        const local = await person.page.evaluate(()=>JSON.stringify(localStorage));
        assert.ok(!local.includes(trip.id)); assert.ok(!local.includes(person.token)); assert.ok(!local.includes(privateText));
      }
      return { clients:4, onlineTripInLocalStorage:false, tokenInLocalStorage:false, privateTextInLocalStorage:false };
    });
    await step('刷新页面丢失登录态；重新登录后同一用户与已提交数据恢复', async () => {
      await a.page.reload(); await panel(a.page); await expect(a.page.getByRole('button',{name:'登录',exact:true})).toBeVisible();
      await login(a); await verifyShared(a);
      return { autoLogin:false, sameUserId:true, persistedData:true };
    });
    await step('退出账号撤销旧令牌；重新登录恢复旅行', async () => {
      const old=a.token; await panel(a.page); await click(a.page,'退出账号');
      await expect(a.page.getByRole('button',{name:'登录',exact:true})).toBeVisible();
      assert.equal((await api(a,'getTrip',{token:old,tripId:trip.id})).code,'AUTH');
      await login(a); assert.notEqual(a.token,old); await verifyShared(a);
      return { oldToken:'AUTH', newSession:true, sameUserId:true, persistedData:true };
    });
    await step('关闭 B 浏览器进程，开启全新浏览器后登录恢复旅行', async () => {
      await browsers[1].close(); const browser=await chromium.launch({args:['--no-proxy-server']}); browsers[1]=browser;
      b.context=await browser.newContext({viewport:{width:390,height:844}}); b.page=await b.context.newPage();
      await b.page.goto(report.origin); await panel(b.page); await login(b); await verifyShared(b);
      return { newBrowserProcess:true, persistedData:true };
    });
    await step('物理 SQLite 核验：成员关系、已提交内容、私密隔离与凭证哈希', async () => {
      const dbPath=path.join(root,'server/data/withus.sqlite'); const db=new DatabaseSync(dbPath,{readOnly:true});
      try {
        const get=(bucket,id)=>JSON.parse(db.prepare('SELECT data FROM records WHERE bucket=? AND id=?').get(bucket,id).data);
        const t=get('trips',trip.id); assert.equal(t.members.length,4); assert.equal(t.bills[0].amount,8801);
        assert.equal(get('invites',trip.inviteCode).tripId,trip.id);
        for(const person of clients) {
          assert.ok(get('user_trips',person.user.id).ids.includes(trip.id));
          const u=get('users',crypto.createHash('sha256').update(person.email.toLowerCase()).digest('hex'));
          assert.notEqual(u.password,person.password); assert.equal(u.password.length,128);
          const sk=crypto.createHash('sha256').update(person.token).digest('hex'); assert.equal(get('sessions',sk).userId,person.user.id);
          assert.equal(db.prepare('SELECT id FROM records WHERE bucket=? AND id=?').get('sessions',person.token),undefined);
        }
        const f=get('private_feedback',feedback.id); assert.equal(f.owner,a.user.id); assert.equal(f.text,privateText);
        assert.ok(!JSON.stringify(t).includes(privateText));
        return { database:dbPath, bytes:fs.statSync(dbPath).size, members:4, userTripIndexes:4, passwordAlgorithm:'scrypt salted', tokenStorage:'SHA256 key', privateFeedbackSeparate:true };
      } finally { db.close(); }
    });
    await step('实际终止并重新启动 8787 后端进程，原会话及数据仍可恢复', async () => {
      const info=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-Command',"$auditOwner=(Get-NetTCPConnection -State Listen -LocalPort 8787).OwningProcess; Get-CimInstance Win32_Process -Filter \"ProcessId=$auditOwner\" | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress"],{encoding:'utf8'}).trim());
      assert.match(info.Name,/^node\.exe$/i); assert.match(info.CommandLine,/server[\\/]index\.cjs/);
      const before=await verifyShared(a); process.kill(info.ProcessId);
      for(let n=0;n<30;n++){try{process.kill(info.ProcessId,0);await new Promise(r=>setTimeout(r,100));}catch{break;}}
      const stdout=fs.openSync(path.join(root,'api-dev.log'),'a'),stderr=fs.openSync(path.join(root,'api-dev-error.log'),'a');
      const child=spawn(process.execPath,['server/index.cjs'],{cwd:root,env:{...process.env,PORT:'8787'},detached:true,windowsHide:true,stdio:['ignore',stdout,stderr]});
      child.unref(); fs.closeSync(stdout);fs.closeSync(stderr);
      let after; for(let n=0;n<50;n++){try{after=await read(a);break;}catch{await new Promise(r=>setTimeout(r,200));}}
      assert.deepEqual(after,before);
      for(const person of clients) await verifyShared(person);
      assert.equal((await api(a,'getFeedback',{feedbackId:feedback.id})).data.text,privateText);
      await refresh(b.page); await click(b.page,'账本'); await expect(b.page.getByText('审计四人午餐',{exact:true})).toBeVisible();
      return { previousPid:info.ProcessId,newPid:child.pid,sameTrip:true,samePrivateFeedback:true,existingSessionsValid:true };
    });
    await step('未提交编辑刷新后丢失（明确边界），服务端已提交内容不受影响', async () => {
      await click(a.page,'旅行'); await click(a.page,'新增收藏'); await field(a.page,'地点名称').fill('审计未提交不会持久化'); await click(a.page,'保存收藏');
      assert.equal((await read(a)).favorites.length,1); await a.page.reload(); await panel(a.page); await login(a);
      await expect(a.page.getByText('审计未提交不会持久化',{exact:true})).toHaveCount(0);
      await expect(a.page.getByText('审计共享景点',{exact:true})).toBeVisible();
      return { unsubmittedDraftSurvivesReload:false, committedDataSurvives:true };
    });
    await step('四账号页面运行异常检查',async()=>{assert.ok(clients.every(c=>c.errors.length===0));return {pageErrors:clients.flatMap(c=>c.errors)};});
    report.completedAt=new Date().toISOString(); report.status='pass'; flush();
  } catch(e) { report.status='fail';report.error=e.message;flush();console.error(e);process.exitCode=1; }
  finally { for(const browser of browsers) await browser.close().catch(()=>{}); }
})();
