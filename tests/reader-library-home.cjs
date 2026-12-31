const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright'),JSZip=require('jszip');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
async function epub(coverBytes){
 const z=new JSZip();
 z.file('META-INF/container.xml','<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>');
 z.file('OPS/book.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>읽기의 기술</dc:title><dc:creator>테스트 작가</dc:creator></metadata><manifest><item id="text" href="text.xhtml" media-type="application/xhtml+xml"/><item id="cover" href="cover.png" media-type="image/png" properties="cover-image"/></manifest><spine><itemref idref="text"/></spine></package>');
 z.file('OPS/text.xhtml','<html><body><h1>독서의 즐거움</h1><p>'+('독서의 즐거움과 생각을 연결합니다. '.repeat(200))+'</p></body></html>');
 z.file('OPS/cover.png',coverBytes);
 return z.generateAsync({type:'nodebuffer'});
}
(async()=>{
 fs.mkdirSync('test-results',{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
 for(const width of [1366,390]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.evaluate(()=>readerReady);
  await page.waitForFunction(()=>document.getElementById('libraryCount').textContent==='0권');
  assert.equal(await page.locator('#libraryCompose').isVisible(),true);
  assert.equal(await page.locator('#libraryShelf .library-book').count(),0);
  const source='[첫 장]\n\n'+('천천히 읽으며 생각을 정리합니다. '.repeat(700));
  await page.locator('#txtFileInput').setInputFiles({name:'김독서-생각의 발견.txt',mimeType:'text/plain',buffer:Buffer.from(source)});
  await page.waitForFunction(()=>!openViewerBtn.disabled&&inputText.value.length>1000);
  await page.locator('#openViewerBtn').click();await page.waitForFunction(()=>!restoreInProgress&&pages.length>3);
  const id=await page.evaluate(()=>activeRecentId);
  await page.evaluate(()=>goNextPage());await page.waitForTimeout(350);
  const anchor=await page.evaluate(()=>readerAnchor());assert.ok(anchor>0);
  await page.evaluate(()=>closeViewer());
  await page.waitForFunction(()=>document.querySelectorAll('#libraryShelf .library-book').length===1);
  await page.waitForFunction(()=>document.querySelector('#libraryResumeBody .library-progress [aria-valuenow]'));
  // A real, non-empty board record is enough to test the library's link to the board store.
  await page.evaluate(async id=>{await new Promise((resolve,reject)=>{const r=indexedDB.open('ebookViewerSOLBoardV1',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('boards','readwrite');tx.objectStore('boards').put({id,data:{boards:[]},enabled:false});tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);});await readerLibrary.refresh();},id);
  assert.equal(await page.locator('#libraryShelf .library-board').count(),1);
  // Remove the synthetic marker before reopening; actual board integration is tested separately.
  await page.evaluate(async id=>{await new Promise((resolve,reject)=>{const r=indexedDB.open('ebookViewerSOLBoardV1',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('boards','readwrite');tx.objectStore('boards').delete(id);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};});},id);
  await page.locator('#libraryResumeBody .library-read').click();await page.waitForFunction(()=>!restoreInProgress&&viewerOverlay.classList.contains('active'));
  assert.equal(await page.evaluate(()=>readerAnchor()),anchor);
  await page.evaluate(()=>closeViewer());
  const coverBytes=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=240;c.height=348;const g=c.getContext('2d');g.fillStyle='#9b694a';g.fillRect(0,0,240,348);g.fillStyle='#f1dfb8';g.fillRect(15,16,210,316);g.fillStyle='#463d32';g.font='bold 28px serif';g.textAlign='center';g.fillText('읽기의',120,105);g.fillText('기술',120,143);g.fillRect(40,179,160,2);g.font='16px sans-serif';g.fillText('테스트 작가',120,265);return c.toDataURL('image/png').split(',')[1];}),'base64');
  await page.locator('#txtFileInput').setInputFiles({name:'metadata.epub',mimeType:'application/epub+zip',buffer:await epub(coverBytes)});
  await page.waitForFunction(()=>!openViewerBtn.disabled&&inputText.value.includes('독서의 즐거움'));
  await page.locator('#openViewerBtn').click();await page.waitForFunction(()=>!restoreInProgress&&viewerOverlay.classList.contains('active'));
  await page.evaluate(()=>closeViewer());await page.waitForFunction(()=>document.querySelectorAll('#libraryShelf .library-book').length===2);
  assert.equal(await page.locator('#libraryShelf .library-book-name').first().textContent(),'읽기의 기술');
  assert.equal(await page.locator('#libraryShelf .library-book-author').first().textContent(),'테스트 작가');
  assert.ok(await page.locator('#libraryShelf .library-cover img').first().evaluate(i=>i.complete&&i.naturalWidth>0));
  await page.locator('#libraryCloseCompose').click();
  await page.locator('#librarySearch').fill('김독서');assert.equal(await page.locator('#libraryShelf .library-book').count(),1);
  await page.locator('#librarySearch').fill('없는 검색어');assert.equal(await page.locator('#libraryShelf .library-book').count(),0);
  await page.locator('#librarySearch').fill('');await page.locator('#libraryListBtn').click();assert.ok(await page.locator('#libraryShelf').evaluate(e=>e.classList.contains('is-list')));
  await page.locator('#librarySort').selectOption('title');
  await page.locator('#librarySettingsBtn').click();await page.locator('#libraryBg').evaluate(e=>{e.value='#e1dfd3';e.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('#libraryTexture').selectOption('grain');await page.locator('#libraryTextureStrength').evaluate(e=>{e.value='40';e.dispatchEvent(new Event('input',{bubbles:true}));});await page.locator('#libraryCloseSettings').click();
  await page.reload();await page.evaluate(()=>readerReady);await page.waitForFunction(()=>document.querySelectorAll('#libraryShelf .library-book').length===2);
  assert.ok(await page.locator('#libraryShelf').evaluate(e=>e.classList.contains('is-list')));
  assert.equal(await page.locator('#libraryCompose').isVisible(),false);assert.equal(await page.locator('#librarySort').inputValue(),'title');
  assert.equal(await page.locator('#readerLibraryHome').evaluate(e=>e.style.getPropertyValue('--lib-bg')),'#e1dfd3');
  await page.locator('#librarySettingsBtn').click();await page.locator('#libraryReset').click();await page.locator('#libraryCloseSettings').click();
  await page.locator('#libraryGridBtn').click();
  assert.equal(await page.locator('#libraryGridBtn').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(37, 54, 75)');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('#readerLibraryHome').evaluate(e=>getComputedStyle(e).display),'block');
  assert.ok(await page.evaluate(()=>document.querySelector('.library-content').getBoundingClientRect().top>=document.querySelector('.library-header').getBoundingClientRect().bottom));
  assert.ok(await page.locator('.library-header').evaluate(e=>e.getBoundingClientRect().width>=innerWidth-2));
  await page.screenshot({path:`test-results/library-${width}.png`,fullPage:true});
  await page.locator('#libraryTextBtn').click();assert.ok(await page.locator('#inputText').isVisible());
  await page.locator('#libraryCloseCompose').click();await page.locator('#recentHistoryBtn').click();
  await page.waitForFunction(()=>document.querySelectorAll('#recentList .recent-item').length===2);
  assert.equal(await page.locator('#recentList .recent-item').count(),2);
  await page.locator('#closeRecentHistory').click();
  assert.deepEqual(errors,[]);
  await context.close();
 }
 console.log('Library home PC/mobile, existing reading position, cover, board indicator, search, settings and management OK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
