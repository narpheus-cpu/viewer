const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const C=require('../reader-solboard-core.js');
const chapter1='[첫째]\n\n**출발점**은 명확하다. 첫 문장은 개념을 설명한다.\n\n'+('추가 설명은 독서 페이지를 충분히 길게 만든다. '.repeat(180))+'\n\n두 번째 소챕터의 시작이다. 다른 논점을 설명한다.\n\n첫 챕터의 마지막 문장이다.';
const chapter2='[둘째 이야기’]\n\n동일한 문장은 반복된다.\n\n둘째 장의 마지막이다.';
const chapter3='[셋째]\n\n동일한 문장은 반복된다.\n\n셋째 장의 마지막이다.';
const source=[chapter1,chapter2,chapter3].join('\n\n');
const graph={nodes:[{id:'a',label:'핵심 개념',note:'개념 설명 테스트'},{id:'b',label:'관계'},{id:'c',label:'결론'}],edges:[{from:'a',to:'b',label:'원인'},{from:'b',to:'c',label:'결과'}]};
const sub=(chapterIndex,chapter,subchapterIndex,anchor,title)=>({kind:'subchapterSummary',chapterIndex,chapter,subchapterIndex,subchapterType:'inferred',anchor,title,...graph});
const sum=(chapterIndex,chapter)=>({kind:'chapterSummary',chapterIndex,chapter,title:chapter+' 종합',...graph});
const data={version:3,boards:[sub(1,'첫째',1,'**출발점**은 명확하다.','첫째 개요'),sub(1,'첫째',2,'두 번째 소챕터의 시작이다.','두 번째 구획'),sum(1,'첫째'),sub(2,'둘째 ‘이야기’',1,'동일한 문장은 반복된다.','둘째 개요'),sum(2,'둘째 ‘이야기’'),sub(3,'셋째',1,'동일한 문장은 반복된다.','셋째 개요'),sum(3,'셋째')]};
assert.equal(C.validate(structuredClone(data),source).length,7);
assert.throws(()=>C.validate({...data,boards:data.boards.slice(0,-1).map(b=>structuredClone(b))},source),/종합 판서 누락/);
assert.throws(()=>C.validate({version:1,boards:[{title:'실패',anchor:'동일한 문장은 반복된다.',...graph}]},source),/중복/);
assert.equal(C.validate({version:1,boards:[{title:'이전 규격',anchor:'첫 챕터의 마지막 문장이다.',...graph}]},source).length,1);
const root=path.resolve(__dirname,'..');
const types={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});try{
 for(const width of [1280,390,320]){
  const ctx=await browser.newContext({viewport:{width,height:840},serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('https://reader.test/**',async route=>{const p=new URL(route.request().url()).pathname,f=path.join(root,p==='/'?'index.html':p.slice(1));await route.fulfill(fs.existsSync(f)&&fs.statSync(f).isFile()?{contentType:types[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)}:{status:404,body:'missing'});});
  await page.goto('https://reader.test/');await page.evaluate(()=>readerReady);
  await page.locator('#txtFileInput').setInputFiles({name:'demo.txt',mimeType:'text/plain',buffer:Buffer.from(source)});await page.waitForFunction(()=>!openViewerBtn.disabled&&inputText.value.length>200);
  await page.locator('#openViewerBtn').click();await page.waitForFunction(()=>!restoreInProgress&&pages.length>0);
  const initial=await page.evaluate(()=>({count:visiblePageCount(),anchor:readerAnchor(),id:activeRecentId}));
  assert.equal(initial.count,width>=1024?2:1);assert.equal(await page.locator('#readerBoardPanel').isVisible(),false);
  await page.locator('#readerBoardToggle').click();await page.locator('#readerBoardFile').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.waitForFunction(()=>readerBoard.state.boards.length===7&&!restoreInProgress&&readerState.layout===getLayoutSignature(),{},{timeout:30000}).catch(async e=>{console.log('import diagnostics',await page.evaluate(()=>({state:readerBoard.state.boards.length,msg:document.getElementById('readerBoardMessage').textContent,canonical:readerCanonical().slice(0,150),errors:document.getElementById('readerBoardEmpty').textContent,layout:readerState.layout,expected:getLayoutSignature(),restoring:restoreInProgress})));throw e;});
  assert.equal(await page.locator('#readerBoardPanel').isVisible(),true);assert.equal(await page.evaluate(()=>visiblePageCount()),1);
  assert.equal(await page.evaluate(()=>readerBoard.state.mapped.items[0].position),await page.evaluate(()=>readerCanonical().indexOf('출발점')));
  assert.equal(await page.locator('#readerBoardGraph').isVisible(),true);
  if(width<521)assert.ok(await page.evaluate(()=>{const a=document.querySelector('.top-page-nav').getBoundingClientRect(),b=document.querySelector('.book-actions').getBoundingClientRect();return a.bottom<=b.top+1;}),'mobile navigation and actions overlap');
  fs.mkdirSync(path.join(root,'test-results'),{recursive:true});await page.screenshot({path:path.join(root,'test-results','solboard-'+width+'.png')});
  assert.ok(await page.locator('#readerBoardGraph [data-node]').count()===3);
  assert.ok(await page.locator('#readerBoardGraph [data-from]').count()===2);
  assert.equal(await page.evaluate(()=>readerBoard.state.mapped.items[2].mark),await page.evaluate(()=>readerCanonical().indexOf('첫 챕터의 마지막 문장이다.')+'첫 챕터의 마지막 문장이다.'.length));
  assert.ok(await page.evaluate(()=>readerBoard.state.mapped.items[3].position<readerBoard.state.mapped.items[5].position));
  // A desktop pane can be resized without losing the logical anchor.
  if(width>=1024){const before=await page.evaluate(()=>readerAnchor());await page.locator('#readerBoardDivider').focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>!restoreInProgress&&readerState.layout===getLayoutSignature());assert.equal(await page.evaluate(()=>readerAnchor()),before);}
  await page.locator('#readerBoardSelect').selectOption('2');
  await page.locator('#readerBoardSource').click();
  await page.waitForFunction(()=>!restoreInProgress&&readerAnchor()===readerBoard.state.mapped.items[2].trigger);
  assert.match(await page.locator('#pageInnerLeft').textContent(),/첫 챕터의 마지막 문장이다/);
  assert.ok(await page.locator('.rb-ref').count()>0);
  if(width<1024){
   const ref=page.locator('.rb-ref').last();const badge=await ref.evaluate(e=>{const r=e.getBoundingClientRect(),style=getComputedStyle(e,'::after');return {x:r.x+parseFloat(style.left)+6,y:r.y-parseFloat(style.bottom)-5};});await page.mouse.click(badge.x,badge.y);
   await page.waitForFunction(()=>readerBoard.state.enabled);
   assert.equal(await page.locator('#readerBoardPanel').isVisible(),true);
  }
  // JSON replacement failure does not erase prior board data.
  await page.locator('#readerBoardManage').click();
  await page.locator('#readerBoardFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"version":3,"boards":[]}')});
  await page.waitForFunction(()=>document.getElementById('readerBoardMessage').classList.contains('rb-error'));
  assert.equal(await page.evaluate(()=>readerBoard.state.boards.length),7);
  await page.locator('#readerBoardCloseDialog').click();
  // Reopening restores board registration and current reading anchor.
  const anchor=await page.evaluate(()=>readerAnchor());
  await page.evaluate(()=>{flushReadingSessionSave(true);flushActiveRecentPositionSave();});await page.waitForTimeout(400);await page.reload();await page.evaluate(()=>readerReady);
  await page.waitForFunction(()=>!restoreInProgress&&readerBoard.state.boards.length===7&&pages.length>0);
  assert.equal(await page.evaluate(()=>readerAnchor()),anchor);
  if(!await page.locator('#readerBoardPanel').isVisible())await page.locator('#readerBoardToggle').click();
  await page.locator('#readerBoardManage').click();page.once('dialog',d=>d.accept());await page.locator('#readerBoardDelete').click();
  await page.waitForFunction(()=>!readerBoard.state.data&&!restoreInProgress&&readerState.layout===getLayoutSignature());
  assert.equal(await page.locator('#readerBoardPanel').isVisible(),false);
  assert.equal(await page.evaluate(()=>visiblePageCount()),initial.count);assert.equal(await page.evaluate(()=>activeRecentId),initial.id);
  assert.deepEqual(errors,[]);await ctx.close();
  console.log(width+'px: import, anchors, graph, source navigation, resize, replacement safety, persistence and deletion passed');
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
