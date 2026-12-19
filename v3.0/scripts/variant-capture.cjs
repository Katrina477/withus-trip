const {chromium}=require('playwright');
const fs=require('fs');
(async()=>{const browser=await chromium.launch({args:['--no-proxy-server']});const page=await browser.newPage({viewport:{width:370,height:828}});await page.goto('http://127.0.0.1:5174');
await page.getByRole('button',{name:'账本',exact:true}).click();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(250);await page.screenshot({path:'screenshots/variant/wallet-370.png'});
const metrics=await page.locator('.topbar,.analysis-heading,.spending-analysis,.ledger-filters,.ledger-date,.bill-row,.bottom-nav').evaluateAll(es=>es.map(e=>({selector:e.className,y:e.getBoundingClientRect().y,height:e.getBoundingClientRect().height})));fs.writeFileSync('screenshots/variant/measurements.json',JSON.stringify(metrics,null,2));
await page.setViewportSize({width:390,height:844});for(const [label,file] of [['旅行','journey'],['行程','itinerary'],['账本','wallet'],['我们','together']]){await page.getByRole('button',{name:label,exact:true}).click();await page.waitForTimeout(250);await page.screenshot({path:`screenshots/variant/${file}-390.png`});}
await page.setViewportSize({width:390,height:886});await page.screenshot({path:'screenshots/variant/together-comparison.png'});
await page.setViewportSize({width:390,height:891});await page.getByRole('button',{name:'行程',exact:true}).click();await page.getByRole('button',{name:'新增行程',exact:true}).click();await page.waitForTimeout(250);await page.screenshot({path:'screenshots/variant/form-comparison.png'});await browser.close();})();
