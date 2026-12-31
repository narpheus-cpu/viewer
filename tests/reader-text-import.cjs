const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright'),JSZip=require('jszip');
const source='제목 : 테스트 문서\r\n저자 : 한글 똠 뷁\n제 1장 첫 이야기.';
const cp949=Buffer.from('c1a6b8f1203a20c5d7bdbac6ae20b9aebcad0d0ac0fac0da203a20c7d1b1db208c632094ee0ac1a62031c0e520c3b920c0ccbedfb1e22e','hex');
const normalized=source.replace(/\r\n?/g,'\n');
async function epub(){
 const z=new JSZip();z.file('META-INF/container.xml',Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from('<?xml version="1.0" encoding="UTF-16"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>','utf16le')]));
 const packageText='<?xml version="1.0" encoding="UTF-16"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>한글 제목</dc:title><dc:creator>테스트 저자</dc:creator></metadata><manifest><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>';
 z.file('OPS/book.opf',Buffer.concat([Buffer.from([0xfe,0xff]),Buffer.from(packageText,'utf16le').swap16()]));
 z.file('OPS/c.xhtml',Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from('<?xml version="1.0" encoding="UTF-16"?><html xmlns="http://www.w3.org/1999/xhtml"><body><h1>제목</h1><p>한글 EPUB 내용입니다.</p></body></html>','utf16le')]));
 return z.generateAsync({type:'nodebuffer'});
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
 for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);await page.evaluate(()=>readerReady);
  const load=async(name,buffer,text)=>{
   await page.locator('#txtFileInput').setInputFiles({name,mimeType:name.endsWith('.epub')?'application/epub+zip':'text/plain',buffer});
   await page.waitForFunction(expected=>!openViewerBtn.disabled&&inputText.value.includes(expected),text);
  };
  await load('CP949.txt',cp949,normalized);
  assert.equal(await page.locator('#inputText').inputValue(),normalized);
  assert.match(await page.locator('#readerTextEncodingDetected').textContent(),/CP949/);
  assert.ok(await page.locator('#readerTextEncodingTools').isVisible());
  await page.locator('#readerTextEncoding').selectOption('utf-8');await page.waitForFunction(()=>!openViewerBtn.disabled&&inputText.value.includes('�'));
  assert.equal(await page.locator('#status').evaluate(e=>e.classList.contains('error')),true);
  await page.locator('#readerTextEncoding').selectOption('auto');await page.waitForFunction(expected=>!openViewerBtn.disabled&&inputText.value===expected,normalized);
  await page.locator('#openViewerBtn').click();await page.waitForFunction(()=>!restoreInProgress&&viewerOverlay.classList.contains('active'));
  assert.match(await page.evaluate(()=>readerCanonical()),/한글 똠 뷁/);
  const id=await page.evaluate(()=>activeRecentId);
  await page.evaluate(()=>closeViewer());assert.ok(!(await page.locator('#readerTextEncodingTools').isVisible()));
  const saved=await page.evaluate(async id=>(await getRecentBook(id)).text,id);assert.equal(saved,normalized);
  await load('UTF16BE.txt',Buffer.concat([Buffer.from([0xfe,0xff]),Buffer.from('UTF16 책 제목\n한글 문장','utf16le').swap16()]),'UTF16 책 제목');
  assert.equal(await page.locator('#inputText').inputValue(),'UTF16 책 제목\n한글 문장');
  assert.match(await page.locator('#readerTextEncodingDetected').textContent(),/UTF-16 BE/);
  await load('UTF8.txt',Buffer.from('UTF8 책 제목\n새로운 한글 문장'),'UTF8 책 제목');
  assert.equal(await page.locator('#inputText').inputValue(),'UTF8 책 제목\n새로운 한글 문장');
  assert.match(await page.locator('#readerTextEncodingDetected').textContent(),/UTF-8/);
  await load('UTF16.epub',await epub(),'한글 EPUB 내용입니다.');
  assert.ok(!(await page.locator('#readerTextEncodingTools').isVisible()));
  await page.locator('#openViewerBtn').click();await page.waitForFunction(()=>!restoreInProgress&&viewerOverlay.classList.contains('active'));
  assert.match(await page.evaluate(()=>readerCanonical()),/한글 EPUB 내용입니다/);
  assert.equal(await page.evaluate(()=>activeRecentMeta.bookTitle),'한글 제목');
  await page.evaluate(()=>closeViewer());await page.waitForFunction(()=>document.querySelectorAll('#libraryShelf .library-book').length===2);
  await page.reload();await page.evaluate(()=>readerReady);await page.waitForFunction(()=>document.querySelectorAll('#libraryShelf .library-book').length===2);
  assert.ok(await page.locator('#libraryShelf .library-book[data-id="'+id+'"]').count());
  await page.locator('#libraryShelf .library-book[data-id="'+id+'"] .library-book-open').click();
  await page.waitForFunction(()=>!restoreInProgress&&viewerOverlay.classList.contains('active'));
  assert.match(await page.evaluate(()=>readerCanonical()),/똠 뷁/);
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PC/mobile: legacy CP949 text import, manual re-decode, persisted text, UTF-16/UTF-8 TXT and UTF-16 EPUB import passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
