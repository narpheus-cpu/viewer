/* A view over the existing recent-book store. No separate copy of the user's books. */
(function(){
'use strict';
const $=id=>document.getElementById(id),root=$('readerLibraryHome');
if(!root)return;
const defaults={bg:'#f2f1ed',paper:'#fffefa',ink:'#252629',accent:'#25364b',texture:'none',strength:0,view:'grid',sort:'recent',compose:null};
const key='ebookReaderLibraryHomeV1',textures=['none','grain','plaster','concrete','patina'];
let prefs={...defaults},metas=[],boardIds=new Set(),request=0,first=true,composeTouched=false,fileComposePrevious=null;
try{prefs={...defaults,...JSON.parse(localStorage.getItem(key)||'{}')};}catch{}
for(const k of ['bg','paper','ink','accent'])if(!/^#[0-9a-f]{6}$/i.test(prefs[k]))prefs[k]=defaults[k];
if(!textures.includes(prefs.texture))prefs.texture='none';
prefs.strength=Math.max(0,Math.min(100,Number(prefs.strength)||0));
if(!['grid','list'].includes(prefs.view))prefs.view='grid';
if(!['recent','title','added','progress'].includes(prefs.sort))prefs.sort='recent';
function save(){try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}}
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;return node;};
function apply(){
  for(const k of ['bg','paper','ink','accent'])root.style.setProperty('--lib-'+k,prefs[k]);
  root.style.setProperty('--lib-line','color-mix(in srgb, '+prefs.ink+' 16%, '+prefs.bg+')');
  root.style.setProperty('--lib-texture',prefs.texture==='none'?'none':`url("./reader-textures/${prefs.texture}.webp")`);
  root.style.setProperty('--lib-strength',String(prefs.strength/100));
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
  return {title:title||m.title||'제목 없는 텍스트',author,file};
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
    const data=info(m),button=el('button','library-book');button.type='button';button.dataset.id=m.id;button.title=[data.title,data.author].filter(Boolean).join(' · ');
    button.setAttribute('aria-label',data.title+' 읽기');button.onclick=()=>open(m);
    const details=el('div','library-book-info');details.append(el('div','library-book-name',data.title));if(data.author)details.append(el('div','library-book-author',data.author));
    const section=el('div','library-book-progress'),meta=el('div','library-book-meta');meta.append(el('span',null,progress(m)===null?position(m):progress(m)+'%'));if(boardIds.has(m.id))meta.append(boardBadge());
    section.append(meta,bar(m));button.append(cover(m),details,section);host.append(button);
  }
}
// Use a cursor so large EPUB chapter arrays are not retained by the library UI.
async function shelfRows(){
  const db=await openRecentDatabase();
  try{return await new Promise((resolve,reject)=>{
    const rows=[],r=db.transaction(RECENT_META_STORE,'readonly').objectStore(RECENT_META_STORE).openCursor();
    r.onerror=()=>reject(r.error);
    r.onsuccess=()=>{const c=r.result;if(!c){resolve(rows.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,RECENT_LIMIT));return;}
      const {id,title,fileName,bookTitle,bookAuthor,cover,progress,createdAt,updatedAt,pageIndex}=c.value;
      rows.push({id,title,fileName,bookTitle,bookAuthor,cover,progress,createdAt,updatedAt,pageIndex});c.continue();};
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
const dlg=$('librarySettings'),colorIds={bg:'libraryBg',paper:'libraryPaper',ink:'libraryInk',accent:'libraryAccent'};
function syncSettings(){
  for(const [k,id] of Object.entries(colorIds))$(id).value=prefs[k];
  $('libraryTexture').value=prefs.texture;$('libraryTextureStrength').value=prefs.strength;$('libraryTextureValue').textContent=prefs.strength+'%';
}
$('librarySettingsBtn').onclick=()=>{syncSettings();dlg.showModal();};
$('libraryCloseSettings').onclick=()=>dlg.close();
for(const [k,id] of Object.entries(colorIds))$(id).oninput=e=>{prefs[k]=e.target.value;apply();save();};
$('libraryTexture').onchange=e=>{prefs.texture=e.target.value;apply();save();};
$('libraryTextureStrength').oninput=e=>{prefs.strength=Number(e.target.value);$('libraryTextureValue').textContent=prefs.strength+'%';apply();save();};
$('libraryReset').onclick=()=>{for(const k of ['bg','paper','ink','accent','texture','strength'])prefs[k]=defaults[k];syncSettings();apply();save();};
apply();window.readerLibrary={refresh,refreshIfHome,showCompose,onReaderOpen};
void readerReady.then(refreshIfHome);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshIfHome();});
})();
