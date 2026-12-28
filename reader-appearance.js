/* Reading appearance. Formatting spans never change the source text or anchors. */
(() => {
  const key = 'ebookReaderAppearanceV1';
  const roles = {single:'따옴표',double:'쌍따옴표',paren:'괄호'};
  const fonts = {serif:'serif',sans:'sans-serif',mono:'monospace',uploaded:'UploadedViewerFont'};
  const root = document.documentElement;
  let state = {};
  try { state = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  let db, panel, status;
  const files = new Map();
  const activeFonts = new Map();
  const patterns = {
    dots:'radial-gradient(var(--ra-pattern-ink) 1px, transparent 1px)',
    lines:'repeating-linear-gradient(0deg,transparent 0 calc(var(--ra-tile) - 1px),var(--ra-pattern-ink) calc(var(--ra-tile) - 1px) var(--ra-tile))',
    grid:'linear-gradient(var(--ra-pattern-ink) 1px,transparent 1px),linear-gradient(90deg,var(--ra-pattern-ink) 1px,transparent 1px)',
    diagonal:'repeating-linear-gradient(45deg,transparent 0 6px,var(--ra-pattern-ink) 6px 7px,transparent 7px var(--ra-tile))',
    paper:'radial-gradient(ellipse at top left,var(--ra-pattern-ink),transparent 72%),radial-gradient(ellipse at bottom right,var(--ra-pattern-ink),transparent 72%)'
  };
  const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
  const put = (name, value) => value ? root.style.setProperty('--ra-'+name,value) : root.style.removeProperty('--ra-'+name);
  function openFiles() {
    return db ||= new Promise((resolve,reject) => {
      const request = indexedDB.open('ebookReaderAppearanceAssets',1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function asset(id, operation, value) {
    const database = await openFiles();
    return new Promise((resolve,reject) => {
      const tx = database.transaction('files',operation==='get'?'readonly':'readwrite');
      const store = tx.objectStore('files');
      const request = operation==='put'?store.put(value,id):store[operation](id);
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error || Error('파일을 저장하지 못했습니다.'));
    });
  }
  async function loadAsset(id, file) {
    if (id === 'background') { files.set(id,URL.createObjectURL(file)); return; }
    const font = await new FontFace('ReaderAppearance-'+id,await file.arrayBuffer()).load();
    document.fonts.add(font);
    if(activeFonts.has(id))document.fonts.delete(activeFonts.get(id));
    activeFonts.set(id,font);
  }
  const ready = Promise.allSettled(['background',...Object.keys(roles)].map(async id => {
    const file = await asset(id,'get');
    if (file) await loadAsset(id,file);
  })).then(results => {
    apply();
    if(results.some(result=>result.status==='rejected'))report('저장한 꾸미기 파일을 불러오지 못했습니다.');
  });
  function report(message) { if(status)status.textContent=message; }
  function apply() {
    root.toggleAttribute('data-reader-appearance',!!state.enabled);
    root.toggleAttribute('data-reader-alternate',!!state.alternate);
    put('background',color(state.background,''));
    put('ink',color(state.ink,''));
    const tile=Math.min(160,Math.max(8,Number(state.tile)||24));
    const strength=Math.min(100,Math.max(0,Number(state.strength ?? 18)||0));
    put('tile',tile+'px');
    put('pattern-ink','color-mix(in srgb,'+color(state.patternColor,'#88775a')+' '+strength+'%,transparent)');
    let pattern=patterns[state.pattern]||'none',size=tile+'px '+tile+'px',repeat='repeat';
    if(state.pattern==='paper')size='100% 100%';
    if(state.pattern==='image'&&files.has('background')){
      pattern='url("'+files.get('background')+'")';
      if(state.imageMode==='cover'){size='cover';repeat='no-repeat';}
      else if(state.imageMode==='contain'){size='contain';repeat='no-repeat';}
    }
    put('pattern',pattern);put('size',size);put('repeat',repeat);
    for(const id of Object.keys(roles)){
      const font=state[id+'Font'];
      put(id+'-font',font==='custom'&&activeFonts.has(id)?'ReaderAppearance-'+id:fonts[font]);
      const px=Number(state[id+'Size']);
      put(id+'-size',px>=8&&px<=72?px+'px':'');
      put(id+'-ink',color(state[id+'Color'],''));
    }
    put('alternate-a',color(state.alternateA,'#1c6379'));
    put('alternate-b',color(state.alternateB,'#9a3860'));
    put('alternate-c',color(state.alternateC,'#43632a'));
    put('alternate-d',color(state.alternateD,'#8a4c23'));
    root.dataset.readerPalette=String(Math.min(4,Math.max(2,Number(state.palette)||2)));
  }
  function save(){
    apply();
    try{localStorage.setItem(key,JSON.stringify(state));report('');}
    catch{report('꾸미기 설정을 저장하지 못했습니다.');}
    scheduleRepaginate(0);
  }
  const pairs = {'“':'”','‘':'’','「':'」','『':'』','"':'"',"'":"'",'(':')','（':'）','[':']','〔':'〕','{':'}','【':'】'};
  const openers = /[“‘「『"'（(\[〔{【]/;
  const closers = /[”’」』"'）)\]〕}】]/;
  const type = ch => /[“"『]/.test(ch)?'double':/[‘'「]/.test(ch)?'single':'paren';
  function ranges(text) {
    const stack=[], found=[];
    let previousEnd=-1, dialogue=0;
    for(const token of text.matchAll(/[“”‘’「」『』"'（）()[\]〔〕{}【】]/g)){
      const ch=token[0], index=token.index;
      const before=text[index-1]||'', after=text[index+1]||'';
      if(/['’]/.test(ch) && /\p{Script=Latin}/u.test(before) && /\p{Script=Latin}/u.test(after))continue;
      const top=stack.at(-1);
      if(closers.test(ch)&&top?.close===ch){
        stack.pop();
        const end=index+1;
        let turn=-1;
        if(top.role==='double'){
          dialogue=previousEnd>=0&&/^\s*$/.test(text.slice(previousEnd,top.start))?dialogue+1:0;
          previousEnd=end;
          turn=dialogue;
        }
        found.push({...top,end,turn});
      } else if(openers.test(ch)) {
        // A standalone closing apostrophe in prose should not open a quote.
        if(ch==="'"&&/[\p{L}\p{N}]/u.test(before))continue;
        stack.push({start:index,close:pairs[ch],role:type(ch)});
      }
    }
    return found.sort((a,b)=>a.start-b.start);
  }
  function decorate(blocks,texts){
    const all=ranges(texts.join('\n'));
    let base=0, first=0;
    return blocks.map((html,index)=>{
      const limit=base+texts[index].length, start=base;
      base=limit+1;
      while(first<all.length&&all[first].end<=start)first++;
      if(first===all.length||all[first].start>=limit)return html;
      const local=[];
      for(let i=first;i<all.length&&all[i].start<limit;i++)if(all[i].end>start)local.push(all[i]);
      const host=document.createElement('div');
      host.innerHTML=html;
      const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
      const nodes=[];
      let offset=start,node;
      while((node=walker.nextNode())){
        if(node.nodeName==='BR'&&!node.hasAttribute('data-reader-break'))offset++;
        if(node.nodeType!==Node.TEXT_NODE)continue;
        nodes.push({node,from:offset,to:offset+node.length});
        offset+=node.length;
      }
      for(const {node,from,to} of nodes){
        if(node.parentElement.closest('pre,code'))continue;
        const overlaps=local.filter(r=>r.start<to&&r.end>from);
        if(!overlaps.length)continue;
        const boundaries=[...new Set([from,to,...overlaps.flatMap(r=>[Math.max(from,r.start),Math.min(to,r.end)])])].sort((a,b)=>a-b);
        const fragment=document.createDocumentFragment();
        for(let n=1;n<boundaries.length;n++){
          const a=boundaries[n-1],b=boundaries[n];
          const role=overlaps.findLast(r=>r.start<=a&&r.end>=b);
          const value=node.data.slice(a-from,b-from);
          if(!role){fragment.append(value);continue;}
          const span=document.createElement('span');
          span.dataset.readerStyle=role.role;
          if(role.turn>=0){
            span.dataset.readerTurn2=String(role.turn%2);
            span.dataset.readerTurn3=String(role.turn%3);
            span.dataset.readerTurn4=String(role.turn%4);
          }
          span.textContent=value;
          fragment.append(span);
        }
        node.replaceWith(fragment);
      }
      return host.innerHTML;
    });
  }
  const field=(name,label,type,defaultValue='',attrs='')=>'<label>'+label+'<input data-ra="'+name+'" type="'+type+'" value="'+defaultValue+'" '+attrs+'></label>';
  const select=(name,label,options)=>'<label>'+label+'<select data-ra="'+name+'">'+Object.entries(options).map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('')+'</select></label>';
  const upload=(id,label,accept)=>'<label>'+label+'<input type="file" data-ra-file="'+id+'" accept="'+accept+'"></label><button type="button" data-ra-remove="'+id+'">파일 지우기</button>';
  const colors=(key,label,initial)=>field(key,label,'color',initial)+'<button type="button" data-ra-clear="'+key+'">기본 색으로</button>';
  function organizeViewerSettings(appearance) {
    const settings=document.getElementById('viewerSettings');
    const heading=document.createElement('div');
    heading.className='viewer-settings-heading';
    heading.innerHTML='<strong>설정</strong><button type="button">닫기</button>';
    heading.querySelector('button').onclick=()=>document.getElementById('toggleViewerSettings').click();
    const tabs=document.createElement('div');
    tabs.className='ra-tabs viewer-settings-tabs';
    tabs.setAttribute('role','tablist');
    tabs.setAttribute('aria-label','설정 분류');
    const scroller=document.createElement('div');
    scroller.className='viewer-settings-scroll';
    const definitions=[['type','글꼴·크기'],['layout','줄·여백'],['appearance','꾸미기'],['tools','기타']];
    const controls=new Map(), panes=new Map(), original=[...settings.children];
    for(const [id,label] of definitions){
      const button=document.createElement('button'),pane=document.createElement('section');
      button.type='button';button.id='viewer-settings-tab-'+id;button.textContent=label;
      button.setAttribute('role','tab');button.setAttribute('aria-controls','viewer-settings-pane-'+id);
      pane.id='viewer-settings-pane-'+id;
      pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);
      button.onclick=()=>activate(id);
      controls.set(id,button);panes.set(id,pane);
      tabs.append(button);scroller.append(pane);
    }
    function activate(id,focus=false){
      for(const [name,button] of controls){
        const selected=name===id;
        button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;
        panes.get(name).hidden=!selected;
        if(selected&&focus)button.focus();
      }
      scroller.scrollTop=0;
    }
    const buttons=[...controls.keys()];
    tabs.addEventListener('keydown',event=>{
      const index=[...controls.values()].indexOf(event.target);
      if(index<0)return;
      const next={ArrowLeft:(index+3)%4,ArrowRight:(index+1)%4,Home:0,End:3}[event.key];
      if(next===undefined)return;
      event.preventDefault();event.stopPropagation();activate(buttons[next],true);
    });
    const font=settings.querySelector('.setting-font'),uploadBox=settings.querySelector('.font-upload');
    const advanced=document.createElement('details');
    advanced.className='viewer-font-details';
    advanced.innerHTML='<summary>사용자 글꼴 관리</summary>';
    advanced.append(uploadBox);
    const grid=settings.querySelector('.settings-grid'),fontSize=document.getElementById('fontSizeRange').closest('.setting-row');
    const sizeGrid=document.createElement('div');sizeGrid.className='settings-grid';sizeGrid.append(fontSize);
    panes.get('type').append(font,sizeGrid,advanced);
    const spacing=document.getElementById('sentenceSpacing').closest('label');
    panes.get('layout').append(grid,spacing);
    panes.get('appearance').append(appearance);
    const reset=document.getElementById('resetViewerSettings');reset.textContent='보기 기본값 복원';
    for(const element of original)if(element.parentNode===settings)panes.get('tools').append(element);
    settings.classList.add('viewer-settings-organized');
    settings.append(heading,tabs,scroller);
    activate('type');
  }
  function setup(){
    panel=document.createElement('section');
    panel.id='readerAppearance';
    const tabs={base:'배경·본문',...roles};
    panel.innerHTML='<label class="ra-switch"><input type="checkbox" data-ra="enabled">내 꾸미기 적용</label><div class="ra-tabs" role="tablist" aria-label="읽기 화면 꾸미기">'+Object.entries(tabs).map(([id,label])=>'<button type="button" role="tab" id="ra-tab-'+id+'" aria-controls="ra-panel-'+id+'" data-ra-tab="'+id+'">'+label+'</button>').join('')+'</div>'+
      '<div id="ra-panel-base" role="tabpanel" aria-labelledby="ra-tab-base" data-ra-pane="base" class="ra-fields">'+
      colors('background','배경색','#fffdf5')+colors('ink','본문 글자색','#222222')+
      select('pattern','배경무늬',{none:'없음',paper:'종이빛',dots:'점',lines:'줄',grid:'격자',diagonal:'사선',image:'내 이미지'})+
      field('patternColor','무늬 색','color','#88775a')+field('strength','무늬 진하기','range','18','min="0" max="100"')+
      field('tile','무늬 간격 (px)','number','24','min="8" max="160"')+
      select('imageMode','이미지 배치',{tile:'반복',cover:'채우기',contain:'전체 표시'})+
      upload('background','배경 이미지','image/png,image/jpeg,image/webp,image/gif,image/avif')+'</div>'+
      Object.entries(roles).map(([id,label])=>'<div role="tabpanel" id="ra-panel-'+id+'" aria-labelledby="ra-tab-'+id+'" data-ra-pane="'+id+'" class="ra-fields" hidden>'+
      select(id+'Font','글꼴',{'':'본문과 동일',serif:'명조',sans:'고딕',mono:'고정폭',uploaded:'본문 업로드 글꼴',custom:'이 탭에 올린 글꼴'})+
      field(id+'Size','크기 (px)','number','','min="8" max="72" placeholder="본문과 동일"')+
      colors(id+'Color',label+' 색','#333333')+upload(id,'사용자 글꼴','.ttf,.otf,.woff,.woff2')+
      (id==='double'?'<label class="ra-switch ra-wide"><input type="checkbox" data-ra="alternate">연속 대사에 다른 색 사용</label>'+
      select('palette','번갈아 쓸 색 수',{2:'2색',3:'3색',4:'4색'})+
      ['A','B','C','D'].map((letter,i)=>field('alternate'+letter,'대사 색 '+(i+1),'color',['#1c6379','#9a3860','#43632a','#8a4c23'][i])).join(''):'')+'</div>').join('')+
      '<div class="ra-preview" aria-label="미리보기">본문 <span data-reader-style="single">‘작은따옴표’</span> <span data-reader-style="double" data-reader-turn2="0" data-reader-turn3="0" data-reader-turn4="0">“첫 대사.”</span> <span data-reader-style="double" data-reader-turn2="1" data-reader-turn3="1" data-reader-turn4="1">“다음 대사.”</span> <span data-reader-style="paren">(괄호)</span></div><p role="status" class="ra-status"></p>';
    organizeViewerSettings(panel);
    status=panel.querySelector('.ra-status');
    const controls=[...panel.querySelectorAll('[data-ra]')];
    const tabButtons=[...panel.querySelectorAll('[data-ra-tab]')];
    function tab(id,focus=false){
      for(const button of tabButtons){
        const selected=button.dataset.raTab===id;
        button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;
        if(selected&&focus)button.focus();
      }
      for(const pane of panel.querySelectorAll('[data-ra-pane]'))pane.hidden=pane.dataset.raPane!==id;
    }
    tab('base');
    for(const button of tabButtons){
      button.onclick=()=>tab(button.dataset.raTab);
      button.onkeydown=event=>{
        const index=tabButtons.indexOf(button),count=tabButtons.length;
        const next={ArrowLeft:(index+count-1)%count,ArrowRight:(index+1)%count,Home:0,End:count-1}[event.key];
        if(next===undefined)return;
        event.preventDefault();event.stopPropagation();tab(tabButtons[next].dataset.raTab,true);
      };
    }
    function showRelevantOptions(){
      const pattern=state.pattern||'none', isImage=pattern==='image';
      function show(selector,visible){
        const element=panel.querySelector(selector);
        if(element)(element.closest('label')||element).hidden=!visible;
      }
      for(const name of ['patternColor','strength','tile'])
        show('[data-ra="'+name+'"]',pattern!=='none'&&!isImage&&(name!=='tile'||pattern!=='paper')||name==='tile'&&isImage&&state.imageMode!=='cover'&&state.imageMode!=='contain');
      show('[data-ra="imageMode"]',isImage);
      show('[data-ra-file="background"]',isImage);
      show('[data-ra-remove="background"]',isImage&&files.has('background'));
      show('[data-ra="palette"]',!!state.alternate);
      [...'ABCD'].forEach((letter,index)=>show('[data-ra="alternate'+letter+'"]',!!state.alternate&&index<(Number(state.palette)||2)));
    }
    function sync(){
      for(const control of controls){
        const value=state[control.dataset.ra];
        if(control.type==='checkbox')control.checked=!!value;
        else if(value!==undefined)control.value=value;
        else if(control.type==='number'||control.type==='range'||control.type==='color')control.value=control.defaultValue;
        else control.selectedIndex=0;
      }
      showRelevantOptions();
    }
    sync();
    for(const control of controls){
      control.addEventListener('input',()=>{
        const name=control.dataset.ra;
        state[name]=control.type==='checkbox'?control.checked:control.value;
        if(name!=='enabled'){state.enabled=true;panel.querySelector('[data-ra="enabled"]').checked=true;}
        apply();
      });
      control.addEventListener('change',()=>{
        // Also handles assistive tools that dispatch change without input.
        const name=control.dataset.ra;
        state[name]=control.type==='checkbox'?control.checked:control.value;
        if(name!=='enabled'){state.enabled=true;panel.querySelector('[data-ra="enabled"]').checked=true;}
        showRelevantOptions();
        save();
      });
    }
    for(const button of panel.querySelectorAll('[data-ra-clear]'))button.onclick=()=>{delete state[button.dataset.raClear];sync();save();};
    for(const input of panel.querySelectorAll('[data-ra-file]'))input.onchange=async()=>{
      const file=input.files?.[0],id=input.dataset.raFile;
      if(!file)return;
      input.disabled=true;
      try{
        if(file.size>25*1024*1024)throw Error('25MB 이하 파일을 선택해 주세요.');
        if(id==='background'){
          if(!/^image\/(?:png|jpeg|webp|gif|avif)$/.test(file.type))throw Error('PNG, JPEG, WebP, GIF, AVIF 이미지를 선택해 주세요.');
          const decoder=await createImageBitmap(file);decoder.close();
        }
        const old=files.get(id);
        await loadAsset(id,file);
        await asset(id,'put',file);
        if(old)URL.revokeObjectURL(old);
        if(id==='background')state.pattern='image';else {state[id+'Font']='custom';state[id+'FontRevision']=Date.now();}
        state.enabled=true;sync();save();
        report(file.name+' 저장 완료');
      }catch(error){report(error.message);}
      finally{input.value='';input.disabled=false;}
    };
    for(const button of panel.querySelectorAll('[data-ra-remove]'))button.onclick=async()=>{
      const id=button.dataset.raRemove;
      try{
        await asset(id,'delete');
        if(id==='background'){
          if(files.has(id))URL.revokeObjectURL(files.get(id));
          files.delete(id);state.pattern='none';
        }else{
          if(activeFonts.has(id))document.fonts.delete(activeFonts.get(id));
          activeFonts.delete(id);delete state[id+'Font'];
        }
        sync();save();
      }catch(error){report(error.message);}
    };
  }
  apply();
  document.addEventListener('DOMContentLoaded',setup,{once:true});
  window.readerAppearance={
    decorate,ready,
    layout:()=>state.enabled?Object.keys(roles).map(id=>[state[id+'Size']||'',state[id+'Font']||'',activeFonts.has(id)?state[id+'FontRevision']||1:0,state[id+'Font']==='uploaded'?readerState.fontId:'']):null
  };
})();
