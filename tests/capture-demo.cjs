'use strict';
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const root=path.resolve(__dirname,'..'),allowed=new Set(['index.html','core.js','app.js','styles.css','icon.svg'].map(n=>pathToFileURL(path.join(root,n)).href));
 const b=await chromium.launch({headless:true,...(process.env.STOCKTAKE_CHROMIUM?{executablePath:process.env.STOCKTAKE_CHROMIUM}:{}),args:['--disable-dev-shm-usage']});
 try{
  const ctx=await b.newContext({viewport:{width:1440,height:1050},deviceScaleFactor:1,reducedMotion:'reduce'}),external=[];
  await ctx.route('**/*',r=>{const u=r.request().url();if(allowed.has(u)||u.startsWith('blob:')||u.startsWith('data:'))return r.continue();external.push(u);return r.abort()});
  const page=await ctx.newPage();await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  await page.locator('#result-body').waitFor();
  await page.screenshot({path:path.join(root,'docs','demo.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Inspect 001 at North'}).click();
  await page.locator('#details').waitFor();await page.locator('#details').scrollIntoViewIfNeeded();
  await page.locator('#details').screenshot({path:path.join(root,'docs','conflict.png'),animations:'disabled'});
  await page.locator('#theme').click();await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(root,'docs','mobile-dark.png'),fullPage:true,animations:'disabled'});
  console.log(JSON.stringify({browser:b.version(),external,source:'built-in synthetic example'}));
  await ctx.close();
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
