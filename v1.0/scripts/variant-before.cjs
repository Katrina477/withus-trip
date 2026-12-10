const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--no-proxy-server']});const p=await b.newPage({viewport:{width:370,height:828}});await p.goto('http://127.0.0.1:5174');await p.getByRole('button',{name:'账本',exact:true}).click();await p.waitForTimeout(350);await p.screenshot({path:'screenshots/variant/before-wallet.png'});await b.close();})();
