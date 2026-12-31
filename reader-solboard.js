/* Optional SOLBoard pane for the existing reader. No book or progress storage changes. */
(function(){
'use strict';
const C=window.ReaderSOLBoardCore, $=id=>document.getElementById(id);
const state={id:null,source:null,data:null,boards:[],mapped:null,enabled:false,ratio:56,index:-1,pin:false,focus:null,loading:false,stamp:0,positions:{},drawn:null};
let dbPromise,writing=Promise.resolve(),openTicket=0,drag=null,zoom=1,ox=0,oy=0,base=null,viewport=null,viewManual=false,g=null,layout=null,resizeTimer;
function db(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('ebookViewerSOLBoardV1',1);r.onupgradeneeded=()=>r.result.createObjectStore('boards',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 return dbPromise;
}
async function read(id){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('boards').objectStore('boards').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function write(record,id=record?.id){
 const job=writing.catch(()=>{}).then(async()=>{const d=await db();const tx=d.transaction('boards','readwrite'),store=tx.objectStore('boards');if(record)store.put(record);else store.delete(id);await transactionDone(tx);});
 writing=job;return job;
}
function snapshot(){return {id:state.id,data:state.data,enabled:state.enabled,ratio:state.ratio,positions:state.positions};}
function remember(){if(state.id&&state.data)void write(snapshot()).catch(e=>message('판서 설정 저장 실패: '+e.message,true));}
function message(text,error=false){const e=$('readerBoardMessage');e.textContent=text;e.classList.toggle('rb-error',error);}
function node(tag,attrs={},value){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,v] of Object.entries(attrs))e.setAttribute(key,String(v));if(value!=null)e.textContent=value;return e;}
function setupMode(){const open=state.enabled; $('pageSpread').classList.toggle('rb-open',open);$('pageSpread').style.setProperty('--rb-width',state.ratio+'%');$('readerBoardPanel').hidden=!open;$('readerBoardDivider').hidden=!open;$('readerBoardToggle').setAttribute('aria-pressed',String(open));$('readerBoardMobileBack').hidden=matchMedia('(min-width:1024px)').matches;$('readerBoardDivider').setAttribute('aria-valuenow',state.ratio);}
function toggle(open,save=true){
 if(restoreInProgress)return;
 state.enabled=!!open;setupMode();if(save)remember();render(true);scheduleRepaginate(0);
}
function reset(id,source){Object.assign(state,{id,source,data:null,boards:[],mapped:null,enabled:false,ratio:56,index:-1,pin:false,focus:null,positions:{},drawn:null,loading:false});setupMode();refreshList();}
async function prepare(id,source,generation){
 if(state.id===id&&state.source===source)return;
 const ticket=++openTicket;reset(id,source);
 if(!id)return;
 try{const record=await readerBounded(read(id),1500,'판서 저장소');if(ticket!==openTicket||generation!==readerState.generation)return;
 if(record?.data){const data=structuredClone(record.data);state.boards=C.validateImported(data,source);state.data=record.data;state.enabled=!!record.enabled;state.ratio=Math.max(40,Math.min(72,Number(record.ratio)||56));state.positions=record.positions||{};setupMode();refreshList();}
 }catch(e){if(ticket===openTicket)message('판서를 불러오지 못했습니다: '+e.message,true);}
}
function mapBoards(boards,raw,canonical){return C.mapBoards(boards,raw,canonical,value=>readerMarkdownNoteBlocks(value).map(htmlToStableText).join('\n'));}
function mapped(){
 const canonical=readerCanonical();
 if(state.mapped?.canonical===canonical)return state.mapped.items;
 const items=mapBoards(state.boards,state.source,canonical);state.mapped={canonical,items};return items;
}
function refreshList(){
 const select=$('readerBoardSelect');select.replaceChildren();
 state.boards.forEach((b,i)=>{const opt=document.createElement('option');opt.value=i;opt.textContent=(i+1)+'. '+b.title;select.append(opt);});
 $('readerBoardExport').disabled=$('readerBoardDelete').disabled=!state.data;
 $('readerBoardSummary').textContent=state.boards.length?state.boards.length+'개 판서가 등록되어 있습니다.':'등록된 판서가 없습니다.';
}
function refreshButtons(items){const i=state.index,b=items[i];$('readerBoardSelect').value=String(i);$('readerBoardPrev').disabled=i<=0;$('readerBoardNext').disabled=i>=items.length-1;$('readerBoardSource').disabled=!b;$('readerBoardPin').disabled=!b;$('readerBoardPin').setAttribute('aria-pressed',String(state.pin));$('readerBoardPin').textContent=state.pin?'고정 해제':'고정';$('readerBoardKind').textContent=b?.kind==='chapterSummary'?'정규 챕터 종합':b?.kind==='subchapterSummary'?'소챕터 판서':'판서';$('readerBoardTitle').textContent=b?.title||'판서 없음';}
function removeMarkers(){for(const p of [pageInnerLeft,pageInnerRight]){const markers=p.querySelectorAll('.rb-ref');if(markers.length){markers.forEach(n=>n.remove());p.normalize();}}}
function insertMarkers(items){
 removeMarkers();
 if(!state.enabled&&!matchMedia('(max-width:1023px)').matches)return;
 // On a phone, registered boards remain reachable from the text even when the panel is closed.
 if(!state.data||!state.enabled&&matchMedia('(min-width:1024px)').matches)return;
 if(window.readerSpeech?.sentenceMode())return;
 const visible=visiblePageCount();
 for(let k=0;k<visible;k++){
  const host=k?pageInnerRight:pageInnerLeft,pi=pageIndex+k;if(!pages[pi])continue;
  const start=pageAnchors[pi],end=pageAnchors[pi+1]??readerCanonical().length+1;
  const refs=items.map((b,i)=>({b,i})).filter(({b})=>b.mark>start&&b.mark<=end).sort((a,b)=>b.b.mark-a.b.mark);
  if(!refs.length)continue;
  const units=[];let pos=start;
  for(const block of host.children){
   const w=document.createTreeWalker(block,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n,current=pos;
   while((n=w.nextNode())){if(n.nodeType===3){units.push({node:n,from:current,to:current+n.length});current+=n.length;}else if(n.tagName==='BR'&&!n.hasAttribute('data-reader-break'))current++;}
   pos+=htmlToStableText(block.outerHTML).length+1;
  }
  for(const {b,i} of refs){
   const unit=units.find(u=>u.from<b.mark&&u.to>=b.mark);if(!unit)continue;
   const ref=document.createElement('button');ref.type='button';ref.className='rb-ref'+(state.index===i?' rb-current':'');ref.dataset.number=String(i+1);ref.title=b.title;ref.setAttribute('aria-label','판서 '+(i+1)+': '+b.title);
   ref.onclick=e=>{e.stopPropagation();select(i,true);if(!state.enabled)toggle(true);};const range=document.createRange();range.setStart(unit.node,Math.min(unit.node.length,b.mark-unit.from));range.collapse(true);range.insertNode(ref);
  }
 }
}
function focusSource(b){
 // Use the browser's non-layout-changing highlight layer, keeping speech and search intact.
 if(!globalThis.CSS?.highlights||!globalThis.Highlight)return;
 CSS.highlights.delete('solboard-source');
 if(!b)return;
 const ranges=[];
 for(let k=0;k<visiblePageCount();k++){
  const host=k?pageInnerRight:pageInnerLeft;let offset=pageAnchors[pageIndex+k]??0;
  for(const block of host.children){const w=document.createTreeWalker(block,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n,pos=offset;
   while((n=w.nextNode())){if(n.nodeType===3){const a=Math.max(0,b.position-pos),z=Math.min(n.length,b.mark-pos);if(a<z){const r=document.createRange();r.setStart(n,a);r.setEnd(n,z);ranges.push(r);}pos+=n.length;}else if(n.tagName==='BR'&&!n.hasAttribute('data-reader-break'))pos++;}
   offset+=htmlToStableText(block.outerHTML).length+1;
  }
 }
 CSS.highlights.set('solboard-source',new Highlight(...ranges));
}
function render(force=false){
 if(!state.data||state.source!==fullText||!pages.length){removeMarkers();refreshButtons([]);draw(null);return;}
 let items;try{items=mapped();}catch(e){message(e.message,true);$('readerBoardEmpty').textContent=e.message;$('readerBoardEmpty').hidden=false;$('readerBoardGraph').setAttribute('hidden','');return;}
 const z=pageAnchors[pageIndex+visiblePageCount()]??readerCanonical().length+1;
 if(!state.pin){let next=-1;for(let i=0;i<items.length;i++){if(items[i].trigger<z)next=i;else break;}state.index=next;}
 refreshButtons(items);insertMarkers(items);focusSource(state.focus===state.index&&(state.enabled||matchMedia('(max-width:1023px)').matches)?items[state.index]:null);
 if(state.enabled&&(force||state.drawn!==items[state.index]))draw(items[state.index],state.drawn===items[state.index]&&viewManual);
}
function select(i,pin=false){if(!Number.isInteger(i)||!state.boards[i])return;state.index=i;state.pin=pin;state.focus=null;render(true);}
async function jump(){
 if(restoreInProgress||state.index<0)return;const b=mapped()[state.index];if(!b)return;
 state.pin=true;state.focus=state.index;
 if(matchMedia('(max-width:1023px)').matches)toggle(false,false);
 const anchor=b.kind==='chapterSummary'?b.trigger:b.position;
 if(readerLazyActive())await readerLazyNavigate(anchor);else{readerChooseAnchor(anchor);pageIndex=findPageIndexForAnchor(anchor);renderReader();}
}
function renderReader(){window.readerBoardRenderOriginal();}
function svgTransform(){if(g)g.setAttribute('transform',`translate(${ox} ${oy}) scale(${zoom})`);}
function setViewport(box){viewport={...box};$('readerBoardGraph').setAttribute('viewBox',`${box.x} ${box.y} ${box.w} ${box.h}`);}
function fit(){
 if(!g||!base)return;
 const svg=$('readerBoardGraph'),rect=svg.getBoundingClientRect(),header=$('readerBoardPanel').querySelector('.rb-head').getBoundingClientRect();
 // Fit to the unobstructed area on first open / explicit fit, but use the FULL
 // canvas as the viewport so panning and dragging can enter the header area.
 const w=rect.width,h=rect.height,top=Math.min(Math.max(0,header.bottom-rect.top),Math.max(0,h-48));
 if(w>0&&h>0){
  const available=Math.max(1,h-top),s=Math.min(w/base.w,available/base.h);
  setViewport({x:base.x+(base.w-w/s)/2,y:base.y-top/s+(base.h-available/s)/2,w:w/s,h:h/s});
 }else setViewport(base);
 zoom=1;ox=oy=0;viewManual=false;svgTransform();
}
function draw(b,preserveView=false){
 const previous={zoom,ox,oy,viewport,viewManual};state.drawn=b;const svg=$('readerBoardGraph');svg.replaceChildren();$('readerBoardDetail').textContent='';$('readerBoardEmpty').hidden=!!b;svg.toggleAttribute('hidden',!b);if(!b){g=null;base=null;viewport=null;viewManual=false;$('readerBoardEmpty').textContent=state.data?'현재 구간에 연결된 판서가 없습니다.':'판서 JSON을 등록해 주세요.';return;}
 const style=window.readerAppearance?.boardStyle?.()||{},plan=C.viewPlan(b),cw=style.boardCardWidth||210,fs=style.boardFontSize||18,lh=fs*25/18,pad=style.boardCardPadding??14,metrics=new Map();
 const ctx=document.createElement('canvas').getContext('2d');if(ctx)ctx.font=fs+'px '+(style.fontFamily||'Arial, sans-serif');
 const available=Math.max(fs,cw-pad*2);
 for(const n of b.nodes){
  const lines=[];let line='';
  for(const ch of Array.from(n.label)){
   if(ch==='\n'){lines.push(line);line='';continue;}
   const value=line+ch,wide=ctx?ctx.measureText(value).width>available:Array.from(value).length>Math.max(1,Math.floor(available/fs));
   if(line&&wide){lines.push(line);line=ch;}else line=value;
  }
  if(line||!lines.length)lines.push(line);
  metrics.set(n.id,{lines,hh:Math.max(30,(lines.length*lh+pad*2)/2)});
 }
 const maxH=Math.max(...Array.from(metrics.values(),v=>v.hh*2));layout=C.layeredLayout(b,plan,cw,maxH);const map=layout.map;
 const saved=state.positions[C.boardKey(b)]||{};for(const [id,p] of Object.entries(saved))if(map.has(id)&&Number.isFinite(p.x)&&Number.isFinite(p.y))map.set(id,{x:p.x,y:p.y});
 const rects=b.nodes.map(n=>({id:n.id,...map.get(n.id),hx:cw/2,hy:metrics.get(n.id).hh}));
 const minX=Math.min(...rects.map(r=>r.x-r.hx))-60,minY=Math.min(...rects.map(r=>r.y-r.hy))-95,maxX=Math.max(...rects.map(r=>r.x+r.hx))+60,maxY=Math.max(...rects.map(r=>r.y+r.hy))+60;
 base={x:minX,y:minY,w:maxX-minX,h:maxY-minY};
 const defs=node('defs'),arrow=node('marker',{id:'rb-arrow',markerWidth:8,markerHeight:8,refX:7,refY:4,orient:'auto'});arrow.append(node('path',{d:'M0 0 L8 4 L0 8',class:'rb-arrow',fill:'#a7bdd1'}));defs.append(arrow);svg.append(defs);g=node('g');svg.append(g);
 const used=new Map();
 for(const e of b.edges){const a=rects.find(r=>r.id===e.from),z=rects.find(r=>r.id===e.to),key=JSON.stringify([e.from,e.to]),n=used.get(key)||0;used.set(key,n+1);
  let d,label;if(e.from===e.to){d=`M${a.x+30} ${a.y-a.hy} C${a.x+100} ${a.y-a.hy-75} ${a.x-100} ${a.y-a.hy-75} ${a.x-30} ${a.y-a.hy}`;label={x:a.x,y:a.y-a.hy-57};}else{const r=C.routeEdge(a,z,a,z,rects.filter(r=>r!==a&&r!==z),n*35+(b.edges.some(q=>q.from===e.to&&q.to===e.from)?42:0));d=r.path;label=r.label;}
  const group=node('g',{'data-from':e.from,'data-to':e.to});group.append(node('path',{d,class:'rb-edge',fill:'none',stroke:'#a7bdd1','stroke-width':2,'marker-end':'url(#rb-arrow)'}));group.append(node('text',{class:'rb-relation',x:label.x,y:label.y-6,fill:'#d2dfe9',stroke:'#172635','stroke-width':5,'paint-order':'stroke','font-size':14,'text-anchor':'middle'},e.label));g.append(group);
 }
 for(const n of b.nodes){const a=map.get(n.id),m=metrics.get(n.id),group=node('g',{'data-node':n.id,role:'button',tabindex:0,'aria-label':n.label});group.append(node('rect',{class:'rb-card'+(plan.roots.has(n.id)?' rb-root':''),x:a.x-cw/2,y:a.y-m.hh,width:cw,height:m.hh*2,rx:7,fill:plan.roots.has(n.id)?'#34516a':'#263c50',stroke:'#849fb7','stroke-width':1.5}));m.lines.forEach((line,i)=>group.append(node('text',{class:'rb-node-text',x:a.x,y:a.y+(i-(m.lines.length-1)/2)*lh+fs*.34,'text-anchor':'middle','font-size':fs,fill:'#eef4fa'},line)));
  group.onclick=()=>{if(drag?.moved)return;let was=group.classList.contains('rb-focused');const near=new Set([n.id]);for(const e of b.edges)if(e.from===n.id)near.add(e.to);else if(e.to===n.id)near.add(e.from);for(const x of g.children){x.classList.toggle('rb-focused',!was&&x===group);x.classList.toggle('rb-dim',!was&&(x.dataset.node!==undefined?!near.has(x.dataset.node):x.dataset.from!==n.id&&x.dataset.to!==n.id));}$('readerBoardDetail').textContent=was?'':n.label+(n.note==null?'':'\n'+(typeof n.note==='string'?n.note:JSON.stringify(n.note)));};
  group.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();group.onclick();}};g.append(group);
 }
 if(preserveView&&previous.viewport){setViewport(previous.viewport);zoom=previous.zoom;ox=previous.ox;oy=previous.oy;viewManual=previous.viewManual;svgTransform();}else fit();
}
function point(e){const m=$('readerBoardGraph').getScreenCTM();return m?new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()):null;}
function scale(by,p){if(!base)return;viewManual=true;const old=zoom;zoom=Math.max(.2,Math.min(8,zoom*by));p??={x:(viewport||base).x+(viewport||base).w/2,y:(viewport||base).y+(viewport||base).h/2};ox=p.x-(p.x-ox)*zoom/old;oy=p.y-(p.y-oy)*zoom/old;svgTransform();}
async function importFile(file){
 const owner=state.id,raw=state.source; if(!owner||!raw)throw Error('먼저 도서를 열어 주세요.');
 if(file.size>20*1024*1024)throw Error('20MB 이하의 판서 JSON을 선택해 주세요.');
 const parsed=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
 const data=structuredClone(parsed),bs=C.validateImported(data,raw);
 if(!bs.length)throw Error('판서가 없는 JSON입니다.');
 if(state.id!==owner||state.source!==raw||restoreInProgress)throw Error('도서가 변경되었습니다. 다시 시도해 주세요.');
 const canonical=readerCanonical(),items=mapBoards(bs,raw,canonical);
 const stored={id:owner,data:parsed,enabled:true,ratio:state.ratio,positions:{}};
 await write(stored);
 if(state.id!==owner||state.source!==raw||!viewerOverlay.classList.contains('active'))return;
 state.data=parsed;state.boards=bs;state.mapped={canonical,items};state.positions={};state.pin=false;state.index=-1;state.focus=null;refreshList();message('판서 '+bs.length+'개 등록 완료');
 $('readerBoardDialog').close();if(settingsPanelIsOpen())$('toggleViewerSettings').click();toggle(true,false);
}
function download(){if(!state.data)return;const url=URL.createObjectURL(new Blob([JSON.stringify(state.data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=(activeRecentMeta?.fileName||'SOLBoard').replace(/\.[^.]+$/,'')+'_SOLBoard.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function manage(){if(restoreInProgress)return;refreshList();message('');$('readerBoardDialog').showModal();}
function init(){
 $('readerBoardToggle').onclick=()=>state.data?toggle(!state.enabled):manage();
 $('readerBoardManage').onclick=manage;$('readerBoardSettings').onclick=manage;
 $('readerBoardCloseDialog').onclick=()=>$('readerBoardDialog').close();
 $('readerBoardDialog').addEventListener('keydown',e=>e.stopPropagation());
 $('readerBoardFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||state.loading)return;state.loading=true;message('판서 원문과 구조를 확인하는 중…');try{await importFile(f);}catch(err){message(err.message||String(err),true);}finally{state.loading=false;}};
 $('readerBoardDelete').onclick=async()=>{if(!state.data||state.loading||!confirm('이 도서의 판서 JSON만 삭제할까요? 본문과 독서 기록은 유지됩니다.'))return;const id=state.id;try{await write(null,id);if(state.id!==id)return;toggle(false,false);state.data=null;state.boards=[];state.mapped=null;state.index=-1;state.focus=null;state.pin=false;state.positions={};refreshList();render(true);message('판서를 삭제했습니다.');}catch(e){message(e.message,true);}};
 $('readerBoardExport').onclick=download;$('readerBoardPrompt').value=C.PROMPT;
 $('readerBoardCopy').onclick=async()=>{try{await navigator.clipboard.writeText(C.PROMPT);message('프롬프트를 복사했습니다.');}catch{$('readerBoardPrompt').select();message('Ctrl+C로 프롬프트를 복사하세요.');}};
 $('readerBoardSelect').onchange=e=>select(Number(e.target.value),true);$('readerBoardPrev').onclick=()=>select(state.index-1,true);$('readerBoardNext').onclick=()=>select(state.index+1,true);$('readerBoardPin').onclick=()=>{state.pin=!state.pin;render(true);};$('readerBoardSource').onclick=jump;$('readerBoardMobileBack').onclick=()=>toggle(false,false);$('readerBoardFit').onclick=fit;$('readerBoardZoomIn').onclick=()=>scale(1.2);$('readerBoardZoomOut').onclick=()=>scale(1/1.2);
 const svg=$('readerBoardGraph');svg.addEventListener('wheel',e=>{e.preventDefault();scale(e.deltaY<0?1.13:1/1.13,point(e));},{passive:false});
 svg.addEventListener('pointerdown',e=>{if(e.button!==0||!g)return;const p=point(e);if(!p)return;const id=e.target.closest('[data-node]')?.dataset.node;drag={p,ox,oy,clientX:e.clientX,clientY:e.clientY,id,original:id?layout.map.get(id):null,moved:false};});
 svg.addEventListener('pointermove',e=>{if(!drag||!g)return;const p=point(e);if(!p)return;if(!drag.moved&&Math.hypot(e.clientX-drag.clientX,e.clientY-drag.clientY)<5)return;drag.moved=true;viewManual=true;svg.setPointerCapture?.(e.pointerId);if(drag.id){const x=g.querySelectorAll('[data-node]');for(const el of x)if(el.dataset.node===drag.id)el.setAttribute('transform',`translate(${(p.x-drag.p.x)/zoom} ${(p.y-drag.p.y)/zoom})`);}else{ox=drag.ox+p.x-drag.p.x;oy=drag.oy+p.y-drag.p.y;svgTransform();}});
 const endDrag=e=>{if(!drag)return;const d=drag,p=point(e);if(d.moved&&d.id&&d.original&&p&&state.drawn){const key=C.boardKey(state.drawn);state.positions[key]??=Object.create(null);Object.defineProperty(state.positions[key],d.id,{value:{x:d.original.x+(p.x-d.p.x)/zoom,y:d.original.y+(p.y-d.p.y)/zoom},enumerable:true,configurable:true,writable:true});remember();draw(state.drawn,true);}setTimeout(()=>{if(drag===d)drag=null;},0);};
 svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',()=>{drag=null;draw(state.drawn,true);});
 const divider=$('readerBoardDivider');let resizing=false,pendingRatio=56;
 const setRatio=n=>{state.ratio=Math.max(40,Math.min(72,Math.round(n)));setupMode();};
 divider.onpointerdown=e=>{if(restoreInProgress)return;resizing=true;pendingRatio=state.ratio;divider.setPointerCapture(e.pointerId);e.preventDefault();};
 divider.onpointermove=e=>{if(!resizing)return;const r=$('pageSpread').getBoundingClientRect();pendingRatio=Math.max(40,Math.min(72,Math.round((e.clientX-r.left)/r.width*100)));divider.style.transform='translateX('+((pendingRatio-state.ratio)*r.width/100)+'px)';};
 const done=()=>{if(!resizing)return;resizing=false;divider.style.transform='';setRatio(pendingRatio);remember();scheduleRepaginate(0);};divider.onpointerup=done;divider.onpointercancel=done;
 divider.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();setRatio(state.ratio+(e.key==='ArrowLeft'?-2:2));remember();scheduleRepaginate(0);}};
 // Do not route graph taps or swipes to the reader's page-turn recognizer.
 for(const el of [$('readerBoardPanel'),divider])for(const event of ['pointerdown','pointerup','pointermove','click','mousedown','mouseup','touchstart','touchend','touchmove','keydown'])el.addEventListener(event,e=>e.stopPropagation());
 if(globalThis.ResizeObserver){
  const observer=new ResizeObserver(()=>{if(state.enabled&&state.drawn&&!viewManual&&!drag)fit();});
  observer.observe(svg);observer.observe($('readerBoardPanel').querySelector('.rb-head'));
 }
 addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{setupMode();if(state.enabled&&state.drawn&&!viewManual)fit();},100);});
 setupMode();refreshList();
}
window.readerBoard={init,prepare,render,async registeredIds(){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction("boards").objectStore("boards").getAllKeys();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});},refreshAppearance(){if(state.enabled&&state.drawn)draw(state.drawn,true);},close(){++openTicket;state.enabled=false;state.id=null;state.source=null;state.data=null;state.boards=[];state.mapped=null;setupMode();if($('readerBoardDialog').open)$('readerBoardDialog').close();globalThis.CSS?.highlights?.delete('solboard-source');},state,mapBoards};
})();
