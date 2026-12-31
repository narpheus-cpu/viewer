const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const source='개념 연결을 설명하는 첫 문장이다. 다음 문장은 관계를 보여 준다.\n\n'+'이어지는 본문이다. '.repeat(160);
const board={version:1,boards:[{anchor:'개념 연결을 설명하는 첫 문장이다.',title:'개념의 관계',nodes:[{id:'a',label:'핵심 개념'},{id:'b',label:'다른 개념'}],edges:[{from:'a',to:'b',label:'관계'}]}]};
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
const colors={boardBackground:'#e0d1bb',boardCard:'#99bb88',boardRoot:'#558844',boardCardInk:'#223344',boardEdge:'#c12233',boardEdgeInk:'#554422',boardMarker:'#444455',boardHighlight:'#e1d6aa'};
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});try{
 for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:840},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('https://reader.test/**',async route=>{const p=new URL(route.request().url()).pathname,f=path.join(root,p==='/'?'index.html':p.slice(1));await route.fulfill(fs.existsSync(f)&&fs.statSync(f).isFile()?{contentType:types[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)}:{status:404,body:'missing'});});
  await page.goto('https://reader.test/');await page.evaluate(()=>readerReady);
  await page.locator('#txtFileInput').setInputFiles({name:'theme.txt',mimeType:'text/plain',buffer:Buffer.from(source)});await page.waitForFunction(()=>!openViewerBtn.disabled);
  await page.locator('#openViewerBtn').click();await page.waitForFunction(()=>!restoreInProgress&&pages.length);
  await page.locator('#readerBoardToggle').click();await page.locator('#readerBoardFile').setInputFiles({name:'board.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(board))});
  await page.waitForFunction(()=>readerBoard.state.boards.length===1&&!restoreInProgress&&readerState.layout===getLayoutSignature());
  const settings=async()=>{await page.locator('#toggleViewerSettings').click();await page.locator('#viewer-settings-tab-appearance').click();await page.locator('#ra-tab-board').click();};
  const close=()=>page.locator('.viewer-settings-heading button').click();
  const input=async(key,value)=>{const e=page.locator('[data-ra="'+key+'"]');await e.evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},String(value));};
  const hex=async(key,value)=>{const e=page.locator('[data-ra-board-hex="'+key+'"]');await e.fill(value);await e.dispatchEvent('change');};
  const readState=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ebookReaderAppearanceV1')||'{}'));
  const boardCss=()=>page.evaluate(()=>{const root=document.documentElement;return {bg:getComputedStyle(document.getElementById('readerBoardPanel')).backgroundColor,card:getComputedStyle(document.querySelector('#readerBoardGraph .rb-card:not(.rb-root)')).fill,root:getComputedStyle(document.querySelector('#readerBoardGraph .rb-root')).fill,stroke:getComputedStyle(document.querySelector('#readerBoardGraph .rb-edge')).stroke,width:getComputedStyle(document.querySelector('#readerBoardGraph .rb-edge')).strokeWidth,font:getComputedStyle(document.querySelector('#readerBoardGraph .rb-node-text')).fontFamily,size:getComputedStyle(document.querySelector('#readerBoardGraph .rb-node-text')).fontSize,cardWidth:document.querySelector('#readerBoardGraph .rb-card').getAttribute('width'),texture:root.dataset.readerBoardTexture,bodyEnabled:root.hasAttribute('data-reader-appearance')};});
  const before=await page.evaluate(()=>({anchor:readerAnchor(),layout:readerState.layout}));
  await settings();
  assert.equal(await page.locator('.ra-board-preview').isVisible(),true);
  assert.equal(await page.locator('[data-ra-reading-toggle]').isVisible(),false);
  await page.locator('[data-ra-board-theme]').selectOption('chalk');
  assert.equal((await boardCss()).bg,'rgb(32, 61, 53)');
  for(const [key,value] of Object.entries(colors))await hex(key,value);
  await hex('boardBackground','invalid');assert.equal(await page.locator('[data-ra-board-hex="boardBackground"]').getAttribute('aria-invalid'),'true');
  assert.equal((await readState()).boardBackground,colors.boardBackground);
  await hex('boardBackground',colors.boardBackground);
  await input('boardPattern','concrete');await input('boardStrength',80);await input('boardGrain',50);
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.readerBoardTexture),'concrete');
  await page.locator('#ra-panel-board details').last().locator('summary').click();
  await input('boardFont','mono');await input('boardFontSize',25);await input('boardCardWidth',260);await input('boardEdgeWidth',4);await input('boardRadius',18);
  const css=await boardCss();assert.equal(css.bg,'rgb(224, 209, 187)');assert.equal(css.card,'rgb(153, 187, 136)');assert.equal(css.root,'rgb(85, 136, 68)');assert.equal(css.stroke,'rgb(193, 34, 51)');assert.equal(css.width,'4px');assert.equal(css.size,'25px');assert.equal(css.cardWidth,'260');assert.match(css.font,/monospace/);assert.equal(css.bodyEnabled,false);
  assert.equal(await page.locator('.ra-board-preview .rb-card:not(.rb-root)').evaluate(el=>getComputedStyle(el).fill),'rgb(153, 187, 136)');
  // User-supplied board image and font have their own asset IDs.
  await input('boardPattern','image');
  await page.locator('[data-ra-file="boardImage"]').setInputFiles({name:'texture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGOsK8tnwAaYsIoOWgkAGbgBcwVUPAUAAAAASUVORK5CYII=','base64')});
  await page.waitForFunction(()=>getComputedStyle(document.getElementById('readerBoardPanel')).backgroundImage.includes('blob:'));
  const font=['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','/usr/share/fonts/truetype/freefont/FreeSans.ttf'].find(f=>fs.existsSync(f));
  if(font){await page.locator('[data-ra-file="board"]').setInputFiles(font);await page.waitForFunction(()=>getComputedStyle(document.querySelector('#readerBoardGraph .rb-node-text')).fontFamily.includes('ReaderAppearance-board'));}
  fs.mkdirSync(path.join(root,'test-results'),{recursive:true});await page.locator('.ra-board-preview').screenshot({path:path.join(root,'test-results','solboard-theme-preview-'+width+'.png')});
  await close();await page.waitForFunction(()=>!restoreInProgress&&readerState.layout===getLayoutSignature());
  assert.equal(await page.evaluate(()=>readerAnchor()),before.anchor);assert.equal(await page.evaluate(()=>readerState.layout),before.layout);
  await page.screenshot({path:path.join(root,'test-results','solboard-theme-'+width+'.png')});
  await page.evaluate(()=>{flushReadingSessionSave(true);flushActiveRecentPositionSave();});await page.waitForTimeout(400);await page.reload();await page.evaluate(()=>readerReady);
  await page.waitForFunction(()=>!restoreInProgress&&readerBoard.state.boards.length===1&&pages.length&&document.querySelector('#readerBoardGraph .rb-card'));
  await page.waitForFunction(()=>getComputedStyle(document.getElementById('readerBoardPanel')).backgroundImage.includes('blob:'));
  assert.equal((await boardCss()).card,'rgb(153, 187, 136)');if(font)await page.waitForFunction(()=>getComputedStyle(document.querySelector('#readerBoardGraph .rb-node-text')).fontFamily.includes('ReaderAppearance-board'));
  await settings();await page.locator('[data-ra-reset-board]').click();await page.waitForFunction(()=>!Object.keys(JSON.parse(localStorage.getItem('ebookReaderAppearanceV1')||'{}')).some(k=>k.startsWith('board')));
  const defaults=await boardCss();assert.equal(defaults.bg,'rgb(23, 38, 53)');assert.equal(defaults.cardWidth,'210');assert.equal(defaults.bodyEnabled,false);
  assert.equal(await page.evaluate(()=>readerBoard.state.boards.length),1);
  await close();assert.deepEqual(errors,[]);await context.close();
  console.log(width+'px: independent board theme, HEX validation, SVG styling, geometry, textures, uploaded assets, persistence, reset and anchor passed');
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
