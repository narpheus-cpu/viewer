const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const source='개념 연결을 설명하는 첫 문장이다.\n\n'+'본문 내용이다. '.repeat(220);
const data={version:1,boards:[{anchor:'개념 연결을 설명하는 첫 문장이다.',title:'개념 관계',nodes:[{id:'a',label:'핵심 개념'},{id:'b',label:'관련 개념'}],edges:[{from:'a',to:'b',label:'관계'}]}]};
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
const closeEnough=(a,b,tolerance=3)=>Math.abs(a-b)<=tolerance;
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});try{
 for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:840},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('https://reader.test/**',async route=>{const p=new URL(route.request().url()).pathname,f=path.join(root,p==='/'?'index.html':p.slice(1));await route.fulfill(fs.existsSync(f)&&fs.statSync(f).isFile()?{contentType:types[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)}:{status:404,body:'missing'});});
  await page.goto('https://reader.test/');await page.evaluate(()=>readerReady);
  await page.locator('#txtFileInput').setInputFiles({name:'overlay.txt',mimeType:'text/plain',buffer:Buffer.from(source)});await page.waitForFunction(()=>!openViewerBtn.disabled);
  await page.locator('#openViewerBtn').click();await page.waitForFunction(()=>!restoreInProgress&&pages.length);
  await page.locator('#readerBoardToggle').click();await page.locator('#readerBoardFile').setInputFiles({name:'overlay.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  const settled=()=>page.waitForFunction(()=>readerBoard.state.boards.length===1&&!restoreInProgress&&readerState.layout===getLayoutSignature());
  await settled();
  const settings=async()=>{await page.locator('#toggleViewerSettings').click();await page.locator('#viewer-settings-tab-appearance').click();await page.locator('#ra-tab-board').click();};
  const close=async()=>{await page.locator('.viewer-settings-heading button').click();await settled();};
  const input=async(key,value)=>{await page.locator('[data-ra="'+key+'"]').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},String(value));};
  const hex=async(key,value)=>{const e=page.locator('[data-ra-board-hex="'+key+'"]');await e.fill(value);await e.dispatchEvent('change');};
  const slider=page.locator('[data-ra="boardHeaderTransparency"]');
  const panel=page.locator('#readerBoardPanel'),header=panel.locator('.rb-head'),svg=page.locator('#readerBoardGraph');
  const card=id=>svg.locator('g[data-node="'+id+'"] rect');
  const savedAnchor=await page.evaluate(()=>readerAnchor());
  await settings();
  await input('boardPattern','none');await input('boardGrain',0);
  await hex('boardBackground','#204060');await hex('boardHeader','#c08040');
  await hex('boardRoot','#1133cc');await hex('boardCard','#16b85a');
  await slider.press('End');await close();
  await page.locator('#readerBoardFit').click();
  const rect=await svg.boundingBox(),head=await header.boundingBox(),rootCard=await card('a').boundingBox();
  assert.ok(rect.y<=head.y+1,'svg starts beneath header instead of overlapping it');
  assert.ok(rootCard.y>=head.y+head.height-1,'initial fit hides a card beneath the header');
  const target={x:Math.round(head.x+head.width-40),y:Math.round(head.y+head.height-20)};
  const drag=async(from,to)=>{await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:20});await page.mouse.up();await page.waitForTimeout(100);};
  const samplePoint=async(id)=>{const r=await card(id).boundingBox();return {x:r.x+r.width*.28,y:r.y+r.height*.28};};
  const assertUnderHeader=async(id,at)=>{
   const found=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-node]')?.dataset.node,at);
   assert.equal(found,id,'dragged card is not accessible under overlay');
   const box=await card(id).boundingBox(),h=await header.boundingBox();
   assert.ok(at.y>=h.y&&at.y<h.y+h.height&&at.x>=box.x&&at.x<box.x+box.width&&at.y>=box.y&&at.y<box.y+box.height,'released card moved out of header');
  };
  fs.mkdirSync(path.join(root,'test-results'),{recursive:true});
  const pixels=async(label,at,expected)=>{
   const box=await panel.boundingBox(),png=await panel.screenshot({animations:'disabled',path:path.join(root,'test-results','solboard-overlay-'+width+'-'+label+'.png')});
   const pixel=await page.evaluate(async({encoded,x,y})=>{
    const b=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/png'}));
    const canvas=document.createElement('canvas');canvas.width=b.width;canvas.height=b.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(b,0,0);b.close();
    return Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3);
   },{encoded:png.toString('base64'),x:Math.round(at.x-box.x),y:Math.round(at.y-box.y)});
   assert.ok(pixel.every((v,i)=>closeEnough(v,expected[i])),label+': painted pixel '+pixel+' != '+expected);
  };
  // Pan from empty canvas; the root card moves into the header and stays visible.
  const rootPoint=await samplePoint('a'),from={x:rect.x+12,y:rect.y+rect.height-15};
  const to={x:from.x+target.x-rootPoint.x,y:from.y+target.y-rootPoint.y};
  assert.ok(to.x>=rect.x&&to.x<rect.x+rect.width&&to.y>=rect.y&&to.y<rect.y+rect.height,'pan target outside the canvas');
  await drag(from,to);await assertUnderHeader('a',target);await pixels('panned-root-clear',target,[17,51,204]);
  // Fit returns cards below the toolbar without deleting any board.
  await page.locator('#readerBoardFit').click();
  assert.ok((await card('a').boundingBox()).y>head.y+head.height-1);
  // Individually drag a root into the header. The viewBox must NOT refit on release.
  const viewBefore=await svg.getAttribute('viewBox');
  await drag(await samplePoint('a'),target);
  assert.equal(await svg.getAttribute('viewBox'),viewBefore);
  await assertUnderHeader('a',target);await pixels('root-drag-clear',target,[17,51,204]);
  assert.ok(await page.evaluate(()=>Object.values(readerBoard.state.positions).some(x=>x.a)));
  // Change only header transparency while the moved card remains at the same position.
  await settings();await slider.press('Home');await close();
  await pixels('root-drag-opaque',target,[192,128,64]);
  await settings();await input('boardHeaderTransparency',50);await close();
  await pixels('root-drag-half',target,[105,90,134]);
  await settings();await slider.press('End');await close();
  await assertUnderHeader('a',target);await pixels('root-drag-clear-again',target,[17,51,204]);
  // Ordinary concept card must work too, including drag completion and reflow.
  await page.locator('#readerBoardFit').click();
  const otherTarget={x:target.x,y:target.y};
  const otherView=await svg.getAttribute('viewBox');
  await drag(await samplePoint('b'),otherTarget);
  assert.equal(await svg.getAttribute('viewBox'),otherView);
  await assertUnderHeader('b',otherTarget);await pixels('related-drag-clear',otherTarget,[22,184,90]);
  assert.ok(await page.evaluate(()=>Object.values(readerBoard.state.positions).some(x=>x.b)));
  // Real header controls remain clickable over canvas and logical reading anchor is unchanged.
  await page.locator('#readerBoardManage').click();assert.equal(await page.locator('#readerBoardDialog').isVisible(),true);await page.locator('#readerBoardCloseDialog').click();
  assert.equal(await page.evaluate(()=>readerAnchor()),savedAnchor);
  assert.deepEqual(errors,[]);await context.close();
  console.log(width+'px: full canvas under header, initial fit, panning, individual root/related drag, 0/50/100% painted pixels and clickable controls passed');
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
