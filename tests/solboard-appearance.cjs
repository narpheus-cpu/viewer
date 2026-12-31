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
  const headerCss=()=>page.evaluate(()=>{const style=(selector,pseudo)=>getComputedStyle(document.querySelector(selector),pseudo);const live='#readerBoardPanel .rb-head',preview='.rb-preview-header';return {background:style(live).backgroundColor,previewBackground:style(preview).backgroundColor,paint:style(live,'::before').backgroundColor,preview:style(preview,'::before').backgroundColor,alpha:style(live,'::before').opacity,previewAlpha:style(preview,'::before').opacity,paintDisplay:style(live,'::before').display,previewDisplay:style(preview,'::before').display,opacity:style(live).opacity,title:style('#readerBoardTitle').opacity,titleColor:style('#readerBoardTitle').color,button:style('#readerBoardManage').backgroundColor,buttonOpacity:style('#readerBoardManage').opacity};});
  const before=await page.evaluate(()=>({anchor:readerAnchor(),layout:readerState.layout}));
  await settings();
  assert.equal(await page.locator('.ra-board-preview').isVisible(),true);
  assert.equal(await page.locator('[data-ra-reading-toggle]').isVisible(),false);
  await page.locator('[data-ra-board-theme]').selectOption('chalk');
  assert.equal((await boardCss()).bg,'rgb(32, 61, 53)');
  const headerDefault=await headerCss();
  assert.equal(headerDefault.background,'rgba(0, 0, 0, 0)');assert.equal(headerDefault.previewBackground,headerDefault.background);assert.equal(headerDefault.paint,'rgb(27, 51, 45)');assert.equal(headerDefault.preview,headerDefault.paint);assert.equal(headerDefault.alpha,'1');
  assert.equal(await page.locator('[data-ra="boardHeaderTransparency"]').inputValue(),'0');
  await input('boardHeaderTransparency',100);
  assert.deepEqual(await headerCss(),{...headerDefault,alpha:'0',previewAlpha:'0',paintDisplay:'none',previewDisplay:'none'});
  await input('boardHeaderTransparency',40);
  assert.deepEqual(await headerCss(),{...headerDefault,alpha:'0.6',previewAlpha:'0.6'});
  assert.equal(await page.locator('[data-ra-board-header-transparency-value]').textContent(),'40%');
  assert.equal(Number((await readState()).boardHeaderTransparency),40);
  await hex('boardHeader','#123456');
  assert.equal((await headerCss()).paint,'rgb(18, 52, 86)');assert.equal((await headerCss()).alpha,'0.6');
  assert.equal((await headerCss()).preview,'rgb(18, 52, 86)');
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
  assert.equal((await headerCss()).paint,'rgb(18, 52, 86)');assert.equal((await headerCss()).alpha,'0.6');
  await settings();assert.equal(await page.locator('[data-ra="boardHeaderTransparency"]').inputValue(),'40');assert.equal(await page.locator('[data-ra-board-header-transparency-value]').textContent(),'40%');
  // Compare actual browser-painted pixels, not just declared CSS values.
  // Sample a small unobstructed area in the left header padding.
  const slider=page.locator('[data-ra="boardHeaderTransparency"]');
  const liveHeader=page.locator('#readerBoardPanel .rb-head'),previewHeader=page.locator('.rb-preview-header');
  const sample=async(locator,label)=>{
   const screenshot=await locator.screenshot({animations:'disabled',path:path.join(root,'test-results','solboard-header-'+width+'-'+label+'.png')});
   return page.evaluate(async encoded=>{
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/png'}));
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
    const {data}=ctx.getImageData(4,10,3,6);const channels=[0,0,0];
    for(let i=0;i<data.length;i+=4)for(let j=0;j<3;j++)channels[j]+=data[i+j];
    return channels.map(c=>Math.round(c/(data.length/4)));
   },screenshot.toString('base64'));
  };
  const expectRgb=(actual,expected,label)=>assert.ok(actual.every((v,i)=>Math.abs(v-expected[i])<=2),label+': '+actual+' != '+expected);
  const showLive=async(label,expected)=>{
   await close();await page.waitForFunction(()=>!restoreInProgress&&readerState.layout===getLayoutSignature());
   const actual=await sample(liveHeader,label);if(expected)expectRgb(actual,expected,label);
   await settings();return actual;
  };
  await input('boardPattern','none');await input('boardGrain',0);
  await hex('boardBackground','#204060');await hex('boardHeader','#c08040');
  await slider.press('Home');assert.equal(await slider.inputValue(),'0');
  expectRgb(await sample(previewHeader,'preview-opaque'),[192,128,64],'preview opaque');
  await showLive('live-opaque',[192,128,64]);
  await slider.press('End');assert.equal(await slider.inputValue(),'100');
  expectRgb(await sample(previewHeader,'preview-clear'),[32,64,96],'preview clear');
  await showLive('live-clear',[32,64,96]);
  await input('boardHeaderTransparency',50);
  expectRgb(await sample(previewHeader,'preview-half'),[112,96,80],'preview half');
  await showLive('live-half',[112,96,80]);
  // Same colors without texture cannot visually differ; explain this condition only.
  await hex('boardHeader','#204060');await slider.press('End');
  assert.equal(await page.locator('[data-ra-board-transparency-note]').isVisible(),true);
  await input('boardPattern','concrete');await input('boardStrength',100);
  assert.equal(await page.locator('[data-ra-board-transparency-note]').isVisible(),false);
  // The texture must be exposed at the top of the actual board, even when colors match.
  const exposed=await showLive('live-textured-clear');
  assert.ok(exposed.some((v,i)=>Math.abs(v-[32,64,96][i])>3),'transparent header is still painting a solid color: '+exposed);
  // Existing user background image must also show all the way through the header.
  await input('boardPattern','image');await input('boardImageMode','cover');await input('boardStrength',100);
  await page.waitForFunction(()=>getComputedStyle(document.getElementById('readerBoardPanel')).backgroundImage.includes('blob:'));
  expectRgb(await sample(previewHeader,'preview-image-clear'),[126,118,111],'preview image clear');
  await showLive('live-image-clear',[126,118,111]);
  assert.equal(await page.evaluate(()=>readerAnchor()),before.anchor);
  console.log(width+'px: rendered header pixels verified for 0/50/100%, matching colors, concrete texture and uploaded image');
  await page.locator('[data-ra-reset-board]').click();await page.waitForFunction(()=>!Object.keys(JSON.parse(localStorage.getItem('ebookReaderAppearanceV1')||'{}')).some(k=>k.startsWith('board')));
  const defaults=await boardCss();assert.equal(defaults.bg,'rgb(23, 38, 53)');assert.equal(defaults.cardWidth,'210');assert.equal(defaults.bodyEnabled,false);
  assert.equal((await headerCss()).paint,'rgb(23, 38, 53)');assert.equal((await headerCss()).alpha,'1');assert.equal(await page.locator('[data-ra="boardHeaderTransparency"]').inputValue(),'0');
  assert.equal(await page.evaluate(()=>readerBoard.state.boards.length),1);
  await close();assert.deepEqual(errors,[]);await context.close();
  console.log(width+'px: independent board theme, header transparency, HEX validation, SVG styling, geometry, textures, uploaded assets, persistence, reset and anchor passed');
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
