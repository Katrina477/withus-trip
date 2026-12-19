const a=require('miniprogram-automator');
a.connect({wsEndpoint:'ws://127.0.0.1:9421'}).then(async m=>{const p=await m.currentPage();console.log(p.path); const es=await p.$$('button');for(const e of es)console.log(await e.text());await m.disconnect()}).catch(e=>{console.error(e.message);process.exit(1)});
