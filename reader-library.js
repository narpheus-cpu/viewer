/* A view over the existing recent-book store. No separate copy of the user's books. */
(function(){
'use strict';
const $=id=>document.getElementById(id),root=$('readerLibraryHome');
if(!root)return;
const defaults={bg:'#f2f1ed',paper:'#fffefa',ink:'#252629',accent:'#25364b',texture:'none',strength:0,view:'grid',sort:'recent',compose:null,coverFont:'default'};
const key='ebookReaderLibraryHomeV1',textures=['none','grain','plaster','concrete','patina'];
const coverFonts={default:'',serif:'"Noto Serif KR", "Batang", serif',sans:'"Noto Sans KR", "Malgun Gothic", sans-serif',pretendard:'Pretendard, "Noto Sans KR", sans-serif',georgia:'Georgia, "Batang", serif',mono:'"D2Coding", Consolas, monospace',custom:'SOLBoardLibraryCover, "Noto Sans KR", sans-serif'};
let coverFace=null,coverFontName='',fontBusy=true,editingId=null,editBusy=false;
const deletingIds=new Set();
let prefs={...defaults},metas=[],boardIds=new Set(),request=0,first=true,composeTouched=false,fileComposePrevious=null;
try{prefs={...defaults,...JSON.parse(localStorage.getItem(key)||'{}')};}catch{}
for(const k of ['bg','paper','ink','accent'])if(!/^#[0-9a-f]{6}$/i.test(prefs[k]))prefs[k]=defaults[k];
if(!textures.includes(prefs.texture))prefs.texture='none';
prefs.strength=Math.max(0,Math.min(100,Number(prefs.strength)||0));
if(!['grid','list'].includes(prefs.view))prefs.view='grid';
if(!['recent','title','added','progress'].includes(prefs.sort))prefs.sort='recent';
if(!Object.hasOwn(coverFonts,prefs.coverFont))prefs.coverFont='default';
function save(){try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}}
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;return node;};
function apply(){
  for(const k of ['bg','paper','ink','accent'])root.style.setProperty('--lib-'+k,prefs[k]);
  root.style.setProperty('--lib-line','color-mix(in srgb, '+prefs.ink+' 16%, '+prefs.bg+')');
  root.style.setProperty('--lib-texture',prefs.texture==='none'?'none':`url("./reader-textures/${prefs.texture}.webp")`);
  root.style.setProperty('--lib-strength',String(prefs.strength/100));
  applyCoverFont();
}
function compose(show,title='텍스트 입력',remember=true){
  $('libraryCompose').hidden=!show;
  $('libraryTextBtn').setAttribute('aria-expanded',String(show));
  if(show)$('libraryComposeTitle').textContent=title;
  if(remember){composeTouched=true;prefs.compose=show;save();}
}
function showCompose(title='텍스트 입력'){if(title==='책 추가'){if(fileComposePrevious===null)fileComposePrevious=!$('libraryCompose').hidden;composeTouched=true;compose(true,title,false);}else compose(true,title);}
function onReaderOpen(){if(fileComposePrevious===false)compose(false,'텍스트 입력',false);fileComposePrevious=null;}
$('libraryTextBtn').onclick=()=>{fileComposePrevious=null;const show=$('libraryCompose').hidden;compose(show);if(show){$('libraryCompose').scrollIntoView({block:'nearest'});$('inputText').focus();}};
$('libraryCloseCompose').onclick=()=>{fileComposePrevious=null;compose(false);$('libraryTextBtn').focus();};
$('inputText').addEventListener('input',()=>{if(!$('libraryCompose').hidden){fileComposePrevious=null;composeTouched=true;prefs.compose=true;save();}});
function info(m){
  let title=String(m.bookTitle||'').trim(),author=String(m.bookAuthor||'').trim();
  const file=String(m.fileName||'').replace(/\.(txt|epub)$/i,'').trim();
  if(!title&&file){
    // The user's usual TXT naming convention is "author-title".
    const split=file.match(/^([^\-–—]{1,40})[-–—]\s*(.{2,})$/);
    if(split&&!/\d{4}$/.test(split[1].trim())&&(/[가-힣]/.test(split[1])||/\s[-–—]\s/.test(file))){author=author||split[1].trim();title=split[2].trim();}
    else title=file;
  }
  // Empty custom author is intentional; do not infer it again from the filename.
  const custom=m.libraryInfo;
  return {title:(typeof custom?.title==='string'&&custom.title.trim())||title||m.title||'제목 없는 텍스트',author:typeof custom?.author==='string'?custom.author:author,file};
}
function progress(m){return typeof m.progress==='number'&&Number.isFinite(m.progress)?Math.max(0,Math.min(100,Math.round(m.progress))):null;}
function position(m){return Math.max(1,(Number(m.pageIndex)||0)+1)+'쪽';}
const palettes=[['#26394e','#f0ede2'],['#746557','#fff8e8'],['#46594f','#f5f0dd'],['#a59886','#26292b'],['#48515c','#f4f1e7'],['#79565c','#fff1ec'],['#d1c6ab','#28332d']];
function cover(m){
  const data=info(m),box=el('div','library-cover');box.setAttribute('aria-hidden','true');
  if(typeof m.cover==='string'&&m.cover.length<=400000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(m.cover)){
    box.dataset.image='true';const img=el('img');img.src=m.cover;img.alt='';img.loading='lazy';
    img.onerror=()=>{box.replaceChildren();delete box.dataset.image;fallback();};box.append(img);
  }else fallback();
  function fallback(){
    let hash=0;for(const c of String(m.id||data.title))hash=(hash*31+c.charCodeAt(0))|0;
    const [bg,ink]=palettes[Math.abs(hash)%palettes.length];box.style.setProperty('--cover-bg',bg);box.style.setProperty('--cover-ink',ink);
    box.append(el('span','library-cover-title',data.title),el('span','library-cover-author',data.author));
  }
  return box;
}
function bar(m){
  const p=progress(m),track=el('span','library-progress-track');
  if(p!==null){track.setAttribute('role','progressbar');track.setAttribute('aria-label','독서 진도');track.setAttribute('aria-valuenow',String(p));track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
    const fill=el('span','library-progress-fill');fill.style.width=p+'%';track.append(fill);
  }else track.setAttribute('aria-hidden','true');
  return track;
}
function boardBadge(){return el('span','library-board','판서');}
function open(m){void openRecentBook(m.id);}
function renderResume(){
  const host=$('libraryResumeBody');host.replaceChildren();
  if(!metas.length){
    const empty=el('div','library-empty');empty.append(el('strong',null,'첫 책을 열어보세요'),el('div',null,'TXT 또는 EPUB 파일을 추가하면 읽던 위치에서 이어갈 수 있습니다.'));
    const b=el('button','library-add','책 추가');b.type='button';b.onclick=()=>$('chooseTxtBtn').click();empty.append(b);host.append(empty);return;
  }
  const m=metas[0],data=info(m),card=el('div','library-resume-card'),details=el('div','library-resume-details');
  details.append(el('div','library-resume-name',data.title));
  if(data.author)details.append(el('div','library-resume-author',data.author));
  const meta=el('div','library-resume-meta',position(m)+'에서 읽음');if(boardIds.has(m.id)){meta.append(' · ',boardBadge());}details.append(meta);
  const line=el('div','library-progress'),label=el('div','library-progress-head');label.append(el('span',null,'독서 진도'),el('span',null,progress(m)===null?'기록 없음':progress(m)+'%'));line.append(label,bar(m));details.append(line);
  const btn=el('button','library-read','이어서 읽기');btn.type='button';btn.onclick=()=>open(m);details.append(btn);card.append(cover(m),details);host.append(card);
}
function renderShelf(){
  const host=$('libraryShelf'),q=$('librarySearch').value.trim().toLocaleLowerCase();
  const rows=metas.filter(m=>{const d=info(m);return [d.title,d.author,d.file].join(' ').toLocaleLowerCase().includes(q);});
  if(prefs.sort==='title')rows.sort((a,b)=>info(a).title.localeCompare(info(b).title,'ko'));
  if(prefs.sort==='added')rows.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  if(prefs.sort==='progress')rows.sort((a,b)=>(progress(b)??-1)-(progress(a)??-1));
  host.classList.toggle('is-list',prefs.view==='list');
  $('libraryGridBtn').setAttribute('aria-pressed',String(prefs.view==='grid'));$('libraryListBtn').setAttribute('aria-pressed',String(prefs.view==='list'));
  $('libraryCount').textContent=q?`${rows.length} / ${metas.length}권`:`${metas.length}권`;
  host.replaceChildren();
  if(!rows.length){host.append(el('div','library-empty',q?'검색 결과가 없습니다.':'아직 서재에 책이 없습니다.'));return;}
  for(const m of rows){
    const data=info(m),card=el('article','library-book'),button=el('button','library-book-open');
    card.dataset.id=m.id;button.type='button';button.title=[data.title,data.author].filter(Boolean).join(' · ');
    button.setAttribute('aria-label',data.title+' 읽기');button.onclick=()=>open(m);
    const details=el('div','library-book-info'),author=el('div','library-book-author',data.author);
    if(!data.author)author.setAttribute('aria-hidden','true');
    details.append(el('div','library-book-name',data.title),author);
    const section=el('div','library-book-progress'),meta=el('div','library-book-meta');meta.append(el('span',null,progress(m)===null?position(m):progress(m)+'%'));if(boardIds.has(m.id))meta.append(boardBadge());
    section.append(meta,bar(m));button.append(cover(m),details,section);
    const actions=el('div','library-book-actions'),edit=el('button','library-book-edit','수정'),del=el('button','library-book-delete','삭제');
    edit.type=del.type='button';edit.setAttribute('aria-label',data.title+' 수정');del.setAttribute('aria-label',data.title+' 삭제');
    edit.onclick=()=>editBook(m);del.onclick=()=>void deleteBook(m);del.disabled=deletingIds.has(m.id);
    actions.append(edit,del);card.append(button,actions);host.append(card);
  }
}
// Use a cursor so large EPUB chapter arrays are not retained by the library UI.
async function shelfRows(){
  const db=await openRecentDatabase();
  try{return await new Promise((resolve,reject)=>{
    const rows=[],r=db.transaction(RECENT_META_STORE,'readonly').objectStore(RECENT_META_STORE).openCursor();
    r.onerror=()=>reject(r.error);
    r.onsuccess=()=>{const c=r.result;if(!c){resolve(rows.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,RECENT_LIMIT));return;}
      const {id,title,fileName,bookTitle,bookAuthor,libraryInfo,cover,progress,createdAt,updatedAt,pageIndex}=c.value;
      rows.push({id,title,fileName,bookTitle,bookAuthor,libraryInfo,cover,progress,createdAt,updatedAt,pageIndex});c.continue();};
  });}finally{db.close();}
}
async function refresh(){
  const ticket=++request;
  try{
    const [rows,ids]=await Promise.all([shelfRows(),readerBounded(window.readerBoard?.registeredIds()||Promise.resolve([]),1500,'판서 목록').catch(()=>[])]);
    if(ticket!==request)return;
    metas=rows;boardIds=new Set(ids);renderResume();renderShelf();
    if(first){first=false;if(!composeTouched)compose(prefs.compose===true||(prefs.compose===null&&!rows.length),'텍스트 입력',false);}
  }catch(error){if(ticket!==request)return;$('libraryResumeBody').replaceChildren(el('div','library-empty','서재를 불러오지 못했습니다.'));$('libraryShelf').replaceChildren(el('div','library-empty','저장소를 확인해 주세요.'));compose(true,'텍스트 입력',false);}
}
function refreshIfHome(){if(!$('viewerOverlay').classList.contains('active'))void refresh();}
$('librarySearch').addEventListener('input',renderShelf);
$('librarySort').value=prefs.sort;
$('librarySort').onchange=e=>{prefs.sort=e.target.value;save();renderShelf();};
for(const [id,view] of [['libraryGridBtn','grid'],['libraryListBtn','list']])$(id).onclick=()=>{prefs.view=view;save();renderShelf();};
const editDialog=$('libraryBookEdit'),editForm=$('libraryBookEditForm');
function editBook(m){
  if(editBusy||deletingIds.has(m.id))return;
  editingId=m.id;const data=info(m);
  $('libraryEditTitle').value=data.title;$('libraryEditAuthor').value=data.author;$('libraryBookEditStatus').textContent='';
  editDialog.showModal();$('libraryEditTitle').focus();$('libraryEditTitle').select();
}
function closeEdit(){if(!editBusy)editDialog.close();}
$('libraryBookEditClose').onclick=$('libraryBookEditCancel').onclick=closeEdit;
editDialog.addEventListener('cancel',e=>{if(editBusy)e.preventDefault();});
editDialog.addEventListener('close',()=>{editingId=null;});
editForm.onsubmit=async e=>{
  e.preventDefault();if(editBusy||!editingId)return;
  const id=editingId,title=$('libraryEditTitle').value.trim(),author=$('libraryEditAuthor').value.trim();
  if(!title){$('libraryBookEditStatus').textContent='책 제목을 입력해 주세요.';$('libraryEditTitle').focus();return;}
  editBusy=true;$('libraryBookEditSave').disabled=true;$('libraryBookEditCancel').disabled=true;$('libraryBookEditClose').disabled=true;
  try{await updateRecentLibraryInfo(id,title,author);await refresh();editDialog.close();const card=[...$('libraryShelf').querySelectorAll('.library-book')].find(el=>el.dataset.id===id);(card?.querySelector('.library-book-edit')||$('librarySearch')).focus();}
  catch(error){$('libraryBookEditStatus').textContent=error.message||'책 정보를 저장하지 못했습니다.';}
  finally{editBusy=false;$('libraryBookEditSave').disabled=false;$('libraryBookEditCancel').disabled=false;$('libraryBookEditClose').disabled=false;}
};
async function deleteBook(m){
  if(deletingIds.has(m.id)||!confirm('「'+info(m).title+'」을(를) 서재에서 삭제할까요?\n서재에 저장된 본문과 독서 위치가 삭제됩니다. 판서 JSON은 유지됩니다.'))return;
  deletingIds.add(m.id);renderShelf();
  try{await deleteRecentById(m.id);await refresh();}
  catch(error){setStatus(error.message||'책을 삭제하지 못했습니다.',true);}
  finally{deletingIds.delete(m.id);renderShelf();}
}
// Keep the cover font separate from reader/board font settings. Reuse the existing
// appearance asset store with a dedicated key, without changing its schema.
async function fontAsset(operation,value){
  const db=await new Promise((resolve,reject)=>{
    const r=indexedDB.open('ebookReaderAppearanceAssets',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('files');
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('files',operation==='get'?'readonly':'readwrite'),store=tx.objectStore('files');
    const r=operation==='put'?store.put(value,'library-cover-font'):store[operation]('library-cover-font');
    tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('글꼴 저장소 오류'));
  });}finally{db.close();}
}
function applyCoverFont(){
  const family=prefs.coverFont==='custom'&&!coverFace?'':coverFonts[prefs.coverFont]||'';
  for(const node of [root,$('libraryCoverFontPreview')]){
    if(!node)continue;
    if(family)node.style.setProperty('--lib-cover-font',family);else node.style.removeProperty('--lib-cover-font');
  }
}
function syncFontControls(message){
  const select=$('libraryCoverFont'),custom=select.querySelector('option[value="custom"]');
  custom.disabled=!coverFace;custom.textContent=coverFontName?'사용자 · '+coverFontName:'사용자 글꼴';
  select.value=prefs.coverFont;select.disabled=fontBusy;
  $('libraryUploadCoverFont').disabled=fontBusy;$('libraryRemoveCoverFont').disabled=fontBusy||!coverFace;
  $('libraryCoverFontStatus').textContent=message||(coverFace?'등록 글꼴: '+coverFontName:'자동 생성 표지의 제목과 저자에 적용');
}
async function makeCoverFace(file){
  if(!file||!file.size||file.size>25*1024*1024||!/\.(ttf|otf|woff2?)$/i.test(file.name||''))throw Error('25MB 이하의 TTF, OTF, WOFF, WOFF2 글꼴을 선택해 주세요.');
  return new FontFace('SOLBoardLibraryCover',await file.arrayBuffer()).load();
}
function installCoverFace(face,name){
  if(coverFace)document.fonts.delete(coverFace);
  coverFace=face;coverFontName=name;document.fonts.add(face);
}
async function restoreCoverFont(){
  let message='';
  try{
    const file=await fontAsset('get');
    if(file)installCoverFace(await makeCoverFace(file),file.name);
    if(prefs.coverFont==='custom'&&!coverFace){prefs.coverFont='default';save();}
  }catch{if(prefs.coverFont==='custom')prefs.coverFont='default';message='저장된 글꼴을 불러오지 못했습니다.';}
  finally{fontBusy=false;applyCoverFont();syncFontControls(message);}
}
$('libraryCoverFont').onchange=e=>{if(fontBusy)return;prefs.coverFont=e.target.value;applyCoverFont();save();};
$('libraryUploadCoverFont').onclick=()=>$('libraryCoverFontFile').click();
$('libraryCoverFontFile').onchange=async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file||fontBusy)return;
  fontBusy=true;syncFontControls('글꼴을 확인하는 중…');let message='';
  try{
    const face=await makeCoverFace(file);await fontAsset('put',file);installCoverFace(face,file.name);
    prefs.coverFont='custom';save();applyCoverFont();message='등록 글꼴: '+file.name;
  }catch(error){message='글꼴을 등록하지 못했습니다. '+(error.message||'');}
  finally{fontBusy=false;syncFontControls(message);}
};
$('libraryRemoveCoverFont').onclick=async()=>{
  if(fontBusy||!coverFace||!confirm('등록한 표지 글꼴을 삭제할까요?'))return;
  fontBusy=true;syncFontControls();let message='';
  try{await fontAsset('delete');document.fonts.delete(coverFace);coverFace=null;coverFontName='';if(prefs.coverFont==='custom')prefs.coverFont='default';save();applyCoverFont();message='등록 글꼴을 삭제했습니다.';}
  catch(error){message=error.message||'글꼴 삭제 실패';}
  finally{fontBusy=false;syncFontControls(message);}
};
const dlg=$('librarySettings'),colorIds={bg:'libraryBg',paper:'libraryPaper',ink:'libraryInk',accent:'libraryAccent'};
function syncSettings(){
  for(const [k,id] of Object.entries(colorIds))$(id).value=prefs[k];
  $('libraryTexture').value=prefs.texture;$('libraryTextureStrength').value=prefs.strength;$('libraryTextureValue').textContent=prefs.strength+'%';
  syncFontControls();
}
$('librarySettingsBtn').onclick=()=>{syncSettings();dlg.showModal();};
$('libraryCloseSettings').onclick=()=>dlg.close();
for(const [k,id] of Object.entries(colorIds))$(id).oninput=e=>{prefs[k]=e.target.value;apply();save();};
$('libraryTexture').onchange=e=>{prefs.texture=e.target.value;apply();save();};
$('libraryTextureStrength').oninput=e=>{prefs.strength=Number(e.target.value);$('libraryTextureValue').textContent=prefs.strength+'%';apply();save();};
$('libraryReset').onclick=()=>{for(const k of ['bg','paper','ink','accent','texture','strength','coverFont'])prefs[k]=defaults[k];syncSettings();apply();save();};
apply();syncFontControls();void restoreCoverFont();window.readerLibrary={refresh,refreshIfHome,showCompose,onReaderOpen};
void readerReady.then(refreshIfHome);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshIfHome();});
})();
