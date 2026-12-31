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
  const textures = {concrete:'콘크리트',plaster:'회벽',patina:'오래된 표면'};
  const patternOptions = {none:'없음',...textures,image:'내 이미지'};
  if(['dots','lines','grid','diagonal','paper'].includes(state.pattern))state.pattern='concrete';
  const barColors = {
    barBackground:['배경색','bg'],barInk:['상단 글자색','ink'],
    barButton:['버튼 배경','button'],barButtonInk:['버튼 글자색','button-ink'],
    barBorder:['테두리 색','border'],barAccent:['선택 버튼 배경','accent'],barAccentInk:['선택 버튼 글자색','accent-ink']
  };
  const barThemes = {
    paper:['#eee4d0','#302d28','#fff6e4','#302d28','#91846c','#77554a','#ffffff','concrete'],
    retro:['#343631','#f2e8cb','#46564d','#f2e8cb','#a29574','#d8b65f','#292c26','patina'],
    green:['#253a32','#eef5ee','#395447','#eef5ee','#8da799','#b6d4ab','#22382d','plaster'],
    wine:['#402d35','#fff2ed','#5a3d48','#fff2ed','#a98996','#e8b6c3','#402d35','patina']
  };
  // Board colours are independent of the reader and toolbar palettes.
  const boardColors={
    boardBackground:['판서 배경','#172635','bg'],boardInk:['판서 글자','#e6edf4','ink'],
    boardHeader:['판서 상단 배경','#172635','header'],boardButton:['버튼 배경','#263a4c','button'],
    boardButtonInk:['버튼 글자','#edf3f9','button-ink'],boardButtonActive:['선택 버튼 배경','#c6d5e3','button-active'],boardButtonActiveInk:['선택 버튼 글자','#182838','button-active-ink'],boardBorder:['버튼·구분선','#526779','border'],
    boardCard:['개념 카드 배경','#263c50','card'],boardRoot:['핵심 개념 카드','#34516a','root'],
    boardCardInk:['카드 글자','#eef4fa','card-ink'],boardCardBorder:['카드 테두리','#849fb7','card-border'],
    boardEdge:['관계선·화살표','#a7bdd1','edge'],boardEdgeInk:['관계 설명 글자','#d2dfe9','edge-ink'],
    boardFocus:['선택 강조','#f3ce74','focus'],boardDivider:['본문·판서 구분선','#7f92a2','divider'],
    boardMarker:['본문 판서 번호 배경','#365e81','marker'],boardMarkerActive:['현재 판서 번호 배경','#9c5a28','marker-active'],
    boardMarkerInk:['판서 번호 글자','#f1f6fc','marker-ink'],boardHighlight:['원문 강조 배경','#b8d9ed','highlight'],
    boardHighlightInk:['원문 강조 글자','#132b40','highlight-ink']
  };
  const boardThemes={
    navy:{},
    paper:{boardBackground:'#f1e9da',boardInk:'#352e27',boardHeader:'#e4d8c3',boardButton:'#fff9ef',boardButtonInk:'#382e26',boardButtonActive:'#78674e',boardButtonActiveInk:'#fff9ef',boardBorder:'#a5967d',boardCard:'#fff9ef',boardRoot:'#ded0b4',boardCardInk:'#382e26',boardCardBorder:'#9d8b6e',boardEdge:'#78674e',boardEdgeInk:'#554631',boardFocus:'#a54b38',boardDivider:'#a5967d'},
    chalk:{boardBackground:'#203d35',boardInk:'#e9e8d5',boardHeader:'#1b332d',boardButton:'#315348',boardButtonInk:'#f0eddc',boardButtonActive:'#d0d3ad',boardButtonActiveInk:'#203d35',boardBorder:'#759386',boardCard:'#2d4b41',boardRoot:'#48685a',boardCardInk:'#fff7dc',boardCardBorder:'#8aab97',boardEdge:'#d0d3ad',boardEdgeInk:'#e2e7cc',boardFocus:'#e4c36a',boardDivider:'#759386'},
    retro:{boardBackground:'#35463e',boardInk:'#f1e4c9',boardHeader:'#273b34',boardButton:'#506258',boardButtonInk:'#f6e7c7',boardButtonActive:'#e2c97e',boardButtonActiveInk:'#35463e',boardBorder:'#a19277',boardCard:'#53665b',boardRoot:'#78633e',boardCardInk:'#ffeed0',boardCardBorder:'#b5a585',boardEdge:'#e2c97e',boardEdgeInk:'#f0deaa',boardFocus:'#d9a768',boardDivider:'#a19277'}
  };
  const boardNumbers={
    boardFontSize:['개념 글자 크기',18,10,36],boardEdgeSize:['관계 글자 크기',14,8,26],
    boardTitleSize:['판서 제목 크기',17,12,30],boardCardWidth:['카드 너비',210,120,380],
    boardCardPadding:['카드 안쪽 여백',14,4,36],boardRadius:['카드 모서리',7,0,35],
    boardCardStroke:['카드 테두리 두께',1.5,0,8,.5],boardEdgeWidth:['관계선 두께',2,.5,8,.5],
    boardHeaderSize:['상단 버튼 글자 크기',12,10,18],boardMarkerSize:['본문 번호 크기',10,8,18]
  };
  const imageAssets = new Set(['background','barImage','boardImage']);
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
    if (imageAssets.has(id)) { files.set(id,URL.createObjectURL(file)); return; }
    const font = await new FontFace('ReaderAppearance-'+id,await file.arrayBuffer()).load();
    document.fonts.add(font);
    if(activeFonts.has(id))document.fonts.delete(activeFonts.get(id));
    activeFonts.set(id,font);
  }
  const ready = Promise.allSettled([...imageAssets,...Object.keys(roles),'board'].map(async id => {
    const file = await asset(id,'get');
    if (file) await loadAsset(id,file);
  })).then(results => {
    apply();
    if(results.some(result=>result.status==='rejected'))report('저장한 꾸미기 파일을 불러오지 못했습니다.');
  });
  function report(message) { if(status)status.textContent=message; }
  function applyTexture(surface,pattern,strength,grain){
    root.setAttribute('data-reader-'+surface+'-texture',Object.hasOwn(textures,pattern)?pattern:'none');
    const opacity=value=>String(Math.min(100,Math.max(0,Number(value)||0))/100);
    put(surface+'-texture-opacity',opacity(strength));
    put(surface+'-grain-opacity',opacity(grain));
  }
  function applyToolbar(){
    root.toggleAttribute('data-reader-toolbar-theme',!!state.barEnabled);
    Object.entries(barColors).forEach(([name,[,variable]],i)=>put('bar-'+variable,color(state[name],barThemes.paper[i])));
    const opacity=Math.min(100,Math.max(0,Number(state.barStrength ?? 24)||0));
    const tile=Math.min(160,Math.max(8,Number(state.barTile)||24));
    applyTexture('bar',state.barPattern,opacity,state.barGrain??12);
    let pattern='none';
    let size='100% 100%';
    let repeat='repeat';
    if(state.barPattern==='image'&&files.has('barImage')){
      const tint='color-mix(in srgb,var(--ra-bar-bg) '+(100-opacity)+'%,transparent)';
      pattern='linear-gradient('+tint+','+tint+'),url("'+files.get('barImage')+'")';
      size='100% 100%,'+(state.barImageMode==='cover'?'cover':tile+'px auto');
      repeat=state.barImageMode==='cover'?'no-repeat':'repeat';
    }
    put('bar-pattern',pattern);put('bar-tile',size);put('bar-repeat',repeat);
    put('bar-radius',Math.min(20,Math.max(0,Number(state.barRadius ?? 5)||0))+'px');
    put('bar-font',fonts[state.barFont]);
  }
  const clamp=(value,fallback,min,max)=>{const n=value===''||value==null?fallback:Number(value);return Math.max(min,Math.min(max,Number.isFinite(n)?n:fallback));};
  function boardStyle(){
    const nums=Object.fromEntries(Object.entries(boardNumbers).map(([key,[,fallback,min,max]])=>[key,clamp(state[key],fallback,min,max)]));
    const selected=state.boardFont;
    const fontFamily=selected==='custom'&&activeFonts.has('board')?'ReaderAppearance-board':fonts[selected]||'Arial, "Malgun Gothic", sans-serif';
    let fontRevision=selected==='custom'&&activeFonts.has('board')?state.boardFontRevision||1:0;
    if(selected==='uploaded')try{fontRevision=readerState.fontId||0;}catch{}
    return {...nums,fontFamily,fontRevision};
  }
  let boardGeometry='';
  function applyBoard(){
    const style=boardStyle();
    for(const [key,[,fallback,variable]] of Object.entries(boardColors))put('board-'+variable,color(state[key],fallback));
    for(const [key,value] of Object.entries(style))if(key!=='fontFamily'&&key!=='fontRevision')put('board-'+key.slice(5).replace(/[A-Z]/g,(c,i)=>(i?'-':'')+c.toLowerCase()),value+'px');
    put('board-font',style.fontFamily);
    // The header is always transparent; the independent paint layer alone fades.
    const transparency=clamp(state.boardHeaderTransparency,0,0,100);
    put('board-header-opacity',String((100-transparency)/100));
    root.toggleAttribute('data-reader-board-header-clear',transparency===100);
    const pattern=state.boardPattern||'none',strength=clamp(state.boardStrength,24,0,100);
    applyTexture('board',pattern,strength,state.boardGrain??0);
    let image='none',size='auto',repeat='no-repeat';
    if(pattern==='image'&&files.has('boardImage')){
      const tint='color-mix(in srgb,var(--ra-board-bg) '+(100-strength)+'%,transparent)';
      image='linear-gradient('+tint+','+tint+'),url("'+files.get('boardImage')+'")';
      size='100% 100%,'+(state.boardImageMode==='tile'?clamp(state.boardTile,120,40,600)+'px auto':'cover');
      repeat=state.boardImageMode==='tile'?'repeat':'no-repeat';
    }
    put('board-image',image);put('board-image-size',size);put('board-image-repeat',repeat);
    const geometry=JSON.stringify([style.boardFontSize,style.boardEdgeSize,style.boardCardWidth,style.boardCardPadding,style.fontFamily,style.fontRevision]);
    if(geometry!==boardGeometry){boardGeometry=geometry;window.readerBoard?.refreshAppearance?.();}
    updateBoardPreview(style);
  }
  function updateBoardPreview(style=boardStyle()){
    const value=panel?.querySelector('[data-ra-board-header-transparency-value]');
    if(value){
      const percent=clamp(state.boardHeaderTransparency,0,0,100);
      value.textContent=percent+'%';
      panel.querySelector('[data-ra="boardHeaderTransparency"]').setAttribute('aria-valuetext',percent+'% 투명');
      const sameColor=color(state.boardHeader,boardColors.boardHeader[1]).toLowerCase()===color(state.boardBackground,boardColors.boardBackground[1]).toLowerCase();
      const hasTexture=!!(Object.hasOwn(textures,state.boardPattern)&&clamp(state.boardStrength,24,0,100)>0||state.boardPattern==='image'&&files.has('boardImage')&&clamp(state.boardStrength,24,0,100)>0||clamp(state.boardGrain,0,0,100)>0);
      panel.querySelector('[data-ra-board-transparency-note]').hidden=!(percent>0&&sameColor&&!hasTexture);
    }
    const svg=panel?.querySelector('.ra-board-preview svg');if(!svg)return;
    const w=style.boardCardWidth,fs=style.boardFontSize,edge=style.boardEdgeSize,lh=fs*25/18;
    const ctx=document.createElement('canvas').getContext('2d');if(ctx)ctx.font=fs+'px '+style.fontFamily;
    function wrap(label){const lines=[];let line='';for(const ch of Array.from(label)){const value=line+ch;if(line&&(ctx?ctx.measureText(value).width:value.length*fs)>Math.max(fs,w-2*style.boardCardPadding)){lines.push(line);line=ch;}else line=value;}lines.push(line);return lines;}
    const lineSets=['핵심 개념','관련 개념'].map(wrap);
    const heights=lineSets.map(lines=>Math.max(60,lines.length*lh+2*style.boardCardPadding));
    const gap=Math.max(80,edge*3+30),x=40,top=18,second=top+heights[0]+gap;
    svg.setAttribute('viewBox','0 0 '+(w+80)+' '+(second+heights[1]+20));
    const cards=svg.querySelectorAll('.rb-card'),labels=svg.querySelectorAll('.rb-node-text');
    [top,second].forEach((y,i)=>{const card=cards[i],label=labels[i],h=heights[i],lines=lineSets[i];card.setAttribute('x',x);card.setAttribute('y',y);card.setAttribute('width',w);card.setAttribute('height',h);label.replaceChildren();lines.forEach((line,j)=>{const t=document.createElementNS('http://www.w3.org/2000/svg','tspan');t.setAttribute('x',x+w/2);t.setAttribute('y',y+h/2+(j-(lines.length-1)/2)*lh+fs*.34);t.textContent=line;label.append(t);});});
    const line=svg.querySelector('.rb-edge'),rel=svg.querySelector('.rb-relation');
    line.setAttribute('d','M'+(x+w/2)+' '+(top+heights[0])+' L'+(x+w/2)+' '+second);
    rel.setAttribute('x',x+w/2);rel.setAttribute('y',top+heights[0]+gap/2-5);
  }
  function apply() {
    applyToolbar();
    applyBoard();
    const headingMode=['line','fill','text','original'].includes(state.headingMode)?state.headingMode:'line';
    root.dataset.readerHeading=headingMode;
    put('heading-ink',color(state.headingInk,''));
    put('heading-bg',color(state.headingBackground,''));
    put('heading-line',color(state.headingLine,''));
    put('heading-font',fonts[state.headingFont]);
    const headingSize=Number(state.headingSize);
    put('heading-size',headingSize>=8&&headingSize<=72?headingSize+'px':'');
    const emphasis=['italic','bold','underline','plain'].includes(state.mdStyle)?state.mdStyle:'italic';
    put('md-style',emphasis==='italic'?'italic':'normal');
    put('md-weight',emphasis==='bold'?'700':'inherit');
    put('md-decoration',emphasis==='underline'?'underline':'none');
    put('md-ink',color(state.mdInk,''));
    put('md-bg',color(state.mdBackground,''));
    put('md-font',fonts[state.mdFont]);
    const mdSize=Number(state.mdSize);
    put('md-size',mdSize>=8&&mdSize<=72?mdSize+'px':'');
    root.toggleAttribute('data-reader-appearance',!!state.enabled);
    root.toggleAttribute('data-reader-alternate',!!state.alternate);
    put('background',color(state.background,''));
    put('ink',color(state.ink,''));
    const tile=Math.min(160,Math.max(8,Number(state.tile)||24));
    const strength=Math.min(100,Math.max(0,Number(state.strength ?? 18)||0));
    applyTexture('page',state.pattern,strength,state.grain??12);
    let pattern='none',size=tile+'px '+tile+'px',repeat='repeat';
    if(state.pattern==='image'&&files.has('background')){
      const imageStrength=Math.min(100,Math.max(0,Number(state.imageStrength??100)||0));
      const tint='color-mix(in srgb,var(--ra-background,var(--paper)) '+(100-imageStrength)+'%,transparent)';
      pattern='linear-gradient('+tint+','+tint+'),url("'+files.get('background')+'")';
      size='100% 100%,'+(state.imageMode==='cover'?'cover':state.imageMode==='contain'?'contain':size);
      if(state.imageMode==='cover'||state.imageMode==='contain')repeat='no-repeat';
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
  function save(boardOnly=false){
    apply();
    try{localStorage.setItem(key,JSON.stringify(state));report('');}
    catch{report('꾸미기 설정을 저장하지 못했습니다.');}
    if(!boardOnly)scheduleRepaginate(0);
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
  function toolbarOptions(){
    const preview='<div class="ra-toolbar-preview" aria-label="상단바 미리보기"><strong>전자책 뷰어</strong><span>1 / 24</span><span class="ra-toolbar-preview-button">찾기</span><span class="ra-toolbar-preview-button is-selected">설정</span></div>';
    const palette=Object.entries(barColors).map(([id,[label]],i)=>field(id,label,'color',barThemes.paper[i])).join('');
    return '<div id="ra-panel-bar" role="tabpanel" aria-labelledby="ra-tab-bar" data-ra-pane="bar" hidden>'+
      '<label class="ra-switch"><input type="checkbox" data-ra="barEnabled">상단바 꾸미기 적용</label>'+preview+
      '<div class="ra-fields ra-toolbar-fields"><label>색 조합 <select data-ra-theme><option value="">직접 설정</option><option value="paper">종이</option><option value="retro">레트로</option><option value="green">녹색</option><option value="wine">와인</option></select></label>'+
      select('barPattern','배경 질감',patternOptions)+
      field('barStrength','무늬 진하기','range','24','min="0" max="100"')+
      field('barGrain','표면 입자','range','12','min="0" max="100"')+
      field('barTile','반복 크기 (px)','number','24','min="8" max="160"')+
      select('barImageMode','이미지 배치',{tile:'반복',cover:'채우기'})+
      upload('barImage','배경 이미지','image/png,image/jpeg,image/webp,image/gif,image/avif')+'</div>'+
      '<details class="ra-toolbar-more"><summary>색상·버튼 세부 설정</summary><div class="ra-fields ra-toolbar-fields">'+palette+
      select('barFont','상단바 글꼴',{'':'기본',serif:'명조',sans:'고딕',mono:'고정폭',uploaded:'본문 업로드 글꼴'})+
      field('barRadius','버튼 모서리 (px)','range','5','min="0" max="20"')+'</div></details>'+
      '<button type="button" data-ra-reset-bar>상단바 기본값 복원</button></div>';
  }
  function headingOptions(){
    return '<div id="ra-panel-heading" role="tabpanel" aria-labelledby="ra-tab-heading" data-ra-pane="heading" hidden>'+
      '<div class="ra-heading-preview" aria-label="소제목 미리보기"><div data-reader-title="plain">소제목 미리보기</div></div>'+
      '<div class="ra-fields">'+select('headingMode','소제목 표시',{line:'왼쪽 구분선',fill:'채운 배경',text:'글자만',original:'기존 흑백 반전'})+
      colors('headingInk','글자색','#222222')+colors('headingBackground','배경색','#e4dac7')+colors('headingLine','구분선 색','#88775a')+
      select('headingFont','글꼴',{'':'본문과 동일',serif:'명조',sans:'고딕',mono:'고정폭',uploaded:'본문 업로드 글꼴'})+
      field('headingSize','크기 (px)','number','','min="8" max="72" placeholder="본문과 동일"')+'</div>'+
      '<details class="ra-toolbar-more"><summary>마크다운 강조 (**…**)</summary>'+
      '<div class="ra-heading-preview">본문 속 <em data-reader-markdown-emphasis>강조 미리보기</em></div><div class="ra-fields">'+
      select('mdStyle','표시 방식',{italic:'기울임',bold:'굵게',underline:'밑줄',plain:'일반 글자'})+
      select('mdFont','글꼴',{'':'본문과 동일',serif:'명조',sans:'고딕',mono:'고정폭',uploaded:'본문 업로드 글꼴'})+
      field('mdSize','크기 (px)','number','','min="8" max="72" placeholder="본문과 동일"')+
      colors('mdInk','글자색','#333333')+colors('mdBackground','배경색','#fff0b3')+'</div></details></div>';
  }
  function boardOptions(){
    const palette=Object.entries(boardColors).map(([key,[label,value]])=>'<label class="ra-board-color">'+label+'<span>'+field(key,'','color',value).replace(/^<label>|<\/label>$/g,'')+'<input type="text" data-ra-board-hex="'+key+'" value="'+value+'" aria-label="'+label+' HEX" maxlength="7" spellcheck="false" autocomplete="off"></span></label>').join('');
    const numberFields=Object.entries(boardNumbers).map(([key,[label,initial,min,max,step=1]])=>field(key,label+' (px)','number',String(initial),'min="'+min+'" max="'+max+'" step="'+step+'"')).join('');
    return '<div id="ra-panel-board" role="tabpanel" aria-labelledby="ra-tab-board" data-ra-pane="board" hidden>'+
      '<div class="ra-board-preview" aria-label="판서 디자인 미리보기"><div class="rb-preview-header"><strong>개념의 연결</strong><span class="rb-preview-button rb-preview-active">고정</span></div>'+
      '<svg role="img" aria-label="핵심 개념에서 관련 개념으로 연결되는 판서 미리보기" viewBox="0 0 290 235"><defs><marker id="rb-preview-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path class="rb-arrow" d="M0 0 L8 4 L0 8"/></marker></defs>'+
      '<path class="rb-edge" fill="none" marker-end="url(#rb-preview-arrow)"/><text class="rb-relation" text-anchor="middle">관계</text>'+
      '<rect class="rb-card rb-root"/><rect class="rb-card"/><text class="rb-node-text" text-anchor="middle">핵심 개념</text><text class="rb-node-text" text-anchor="middle">관련 개념</text></svg>'+
      '<div class="rb-preview-source"><span>본문 연결</span> <span class="rb-preview-marker">1</span><span class="rb-preview-highlight">원문 강조</span></div></div>'+
      '<div class="ra-fields ra-toolbar-fields"><label>색 조합<select data-ra-board-theme><option value="">직접 설정</option><option value="navy">딥 네이비 · 실버 (기본)</option><option value="paper">오래된 종이</option><option value="chalk">딥그린 칠판</option><option value="retro">뮤트 레트로</option></select></label>'+
      '<label>판서 상단 배경 투명도<input id="ra-board-header-transparency" data-ra="boardHeaderTransparency" type="range" min="0" max="100" step="1" value="0" aria-label="판서 상단 배경 투명도" title="0% 불투명 · 100% 투명"><output for="ra-board-header-transparency" data-ra-board-header-transparency-value>0%</output><small>0% 불투명 · 100% 투명</small><small data-ra-board-transparency-note hidden>상단과 판서 바탕색이 같아 투명도 차이가 보이지 않습니다.</small></label>'+
      select('boardPattern','배경 질감',patternOptions)+field('boardStrength','무늬·이미지 진하기','range','24','min="0" max="100"')+
      field('boardGrain','필름그레인','range','0','min="0" max="100"')+
      select('boardImageMode','이미지 배치',{cover:'채우기',tile:'반복'})+field('boardTile','반복 크기 (px)','number','120','min="40" max="600"')+
      upload('boardImage','판서 배경 이미지','image/png,image/jpeg,image/webp,image/gif,image/avif')+'</div>'+
      '<details class="ra-toolbar-more" open><summary>요소별 색상</summary><div class="ra-fields ra-board-colors">'+palette+'</div></details>'+
      '<details class="ra-toolbar-more"><summary>글꼴·카드·관계선</summary><div class="ra-fields ra-toolbar-fields">'+
      select('boardFont','판서 글꼴',{'':'기본 고딕',serif:'명조',sans:'고딕',mono:'고정폭',uploaded:'본문 업로드 글꼴',custom:'판서 전용 업로드 글꼴'})+
      upload('board','판서 전용 글꼴','.ttf,.otf,.woff,.woff2')+numberFields+'</div></details>'+
      '<button type="button" data-ra-reset-board>판서 디자인 기본값 복원</button></div>';
  }
  function setup(){
    panel=document.createElement('section');
    panel.id='readerAppearance';
    const tabs={base:'배경·본문',bar:'상단바',heading:'소제목·강조',board:'판서 디자인',...roles};
    panel.innerHTML='<div class="ra-tabs ra-appearance-tabs" role="tablist" aria-label="읽기 화면 꾸미기">'+Object.entries(tabs).map(([id,label])=>'<button type="button" role="tab" id="ra-tab-'+id+'" aria-controls="ra-panel-'+id+'" data-ra-tab="'+id+'">'+label+'</button>').join('')+'</div><label class="ra-switch" data-ra-reading-toggle><input type="checkbox" data-ra="enabled">본문 꾸미기 적용</label>'+
      '<div id="ra-panel-base" role="tabpanel" aria-labelledby="ra-tab-base" data-ra-pane="base" class="ra-fields">'+
      colors('background','배경색','#fffdf5')+colors('ink','본문 글자색','#222222')+
      select('pattern','배경 질감',patternOptions)+
      field('strength','무늬 진하기','range','18','min="0" max="100"')+
      field('imageStrength','이미지 진하기','range','100','min="0" max="100"')+
      field('grain','표면 입자','range','12','min="0" max="100"')+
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
      toolbarOptions()+headingOptions()+boardOptions()+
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
      panel.querySelector('[data-ra-reading-toggle]').hidden=['bar','heading','board'].includes(id);
      panel.querySelector('.ra-preview').hidden=['bar','heading','board'].includes(id);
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
       show('[data-ra="strength"]',Object.hasOwn(textures,pattern));
       show('[data-ra="imageStrength"]',isImage);
       show('[data-ra="grain"]',Object.hasOwn(textures,pattern));
       show('[data-ra="tile"]',isImage&&state.imageMode!=='cover'&&state.imageMode!=='contain');
      show('[data-ra="imageMode"]',isImage);
      show('[data-ra-file="background"]',isImage);
      show('[data-ra-remove="background"]',isImage&&files.has('background'));
      const barPattern=state.barPattern||'none', barImage=barPattern==='image';
      show('[data-ra="barStrength"]',barPattern!=='none');
       show('[data-ra="barGrain"]',Object.hasOwn(textures,barPattern));
       show('[data-ra="barTile"]',barImage&&state.barImageMode!=='cover');
      show('[data-ra="barImageMode"]',barImage);
      show('[data-ra-file="barImage"]',barImage);
      show('[data-ra-remove="barImage"]',barImage&&files.has('barImage'));
      const boardPattern=state.boardPattern||'none',boardImage=boardPattern==='image';
      show('[data-ra="boardStrength"]',boardPattern!=='none');
      show('[data-ra="boardTile"]',boardImage&&state.boardImageMode==='tile');
      show('[data-ra="boardImageMode"]',boardImage);
      show('[data-ra-file="boardImage"]',boardImage);
      show('[data-ra-remove="boardImage"]',boardImage&&files.has('boardImage'));
      show('[data-ra-remove="board"]',activeFonts.has('board'));
      const headingMode=state.headingMode||'line';
      for(const [property,visible] of Object.entries({headingBackground:headingMode==='fill',headingLine:headingMode==='line',headingInk:headingMode!=='original'})){
        show('[data-ra="'+property+'"]',visible);
        show('[data-ra-clear="'+property+'"]',visible);
      }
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
      for(const input of panel.querySelectorAll('[data-ra-board-hex]')){
        const key=input.dataset.raBoardHex;input.value=color(state[key],boardColors[key][1]);input.removeAttribute('aria-invalid');
      }
      showRelevantOptions();updateBoardPreview();
    }
    sync();
    void ready.then(showRelevantOptions);
    const theme=panel.querySelector('[data-ra-theme]');
    theme.onchange=()=>{
      if(!Object.hasOwn(barThemes,theme.value))return;
      const values=barThemes[theme.value];
      Object.keys(barColors).forEach((name,i)=>state[name]=values[i]);
      Object.assign(state,{barPattern:values.at(-1),barEnabled:true,barStrength:24});
      sync();save();
    };
    panel.querySelector('[data-ra-reset-bar]').onclick=async()=>{
      try{
        await asset('barImage','delete');
        if(files.has('barImage'))URL.revokeObjectURL(files.get('barImage'));
        files.delete('barImage');
        for(const name of Object.keys(state))if(name.startsWith('bar'))delete state[name];
        theme.value='';sync();save();
      }catch(error){report(error.message);}
    };
    const boardTheme=panel.querySelector('[data-ra-board-theme]');
    boardTheme.onchange=()=>{
      if(!Object.hasOwn(boardThemes,boardTheme.value))return;
      const theme=boardThemes[boardTheme.value];
      for(const [key,[,fallback]] of Object.entries(boardColors))state[key]=theme[key]||fallback;
      sync();save(true);
    };
    panel.querySelector('[data-ra-reset-board]').onclick=async()=>{
      try{
        await asset('boardImage','delete');await asset('board','delete');
        if(files.has('boardImage'))URL.revokeObjectURL(files.get('boardImage'));files.delete('boardImage');
        if(activeFonts.has('board'))document.fonts.delete(activeFonts.get('board'));activeFonts.delete('board');
        for(const key of Object.keys(state))if(key.startsWith('board'))delete state[key];
        boardTheme.value='';sync();save(true);
      }catch(error){report(error.message);}
    };
    for(const input of panel.querySelectorAll('[data-ra-board-hex]')){
      const commit=()=>{
        const key=input.dataset.raBoardHex,value=input.value.trim().replace(/^#/,'');
        if(!/^[0-9a-f]{6}$/i.test(value)){input.setAttribute('aria-invalid','true');report('6자리 HEX 색상 번호를 입력해 주세요.');return;}
        state[key]='#'+value.toLowerCase();boardTheme.value='';sync();save(true);
      };
      input.addEventListener('change',commit);input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();commit();}});
    }
    function enableFor(name){
      if(name.startsWith('board')){boardTheme.value='';return;}
      if(name.startsWith('heading')||name.startsWith('md'))return;
      const isBar=name.startsWith('bar'),flag=isBar?'barEnabled':'enabled';
      if(name!==flag){state[flag]=true;panel.querySelector('[data-ra="'+flag+'"]').checked=true;}
      if(isBar&&name!==flag)theme.value='';
    }
    for(const control of controls){
      control.addEventListener('input',()=>{
        const name=control.dataset.ra;
        state[name]=control.type==='checkbox'?control.checked:control.value;
        enableFor(name);
        if(Object.hasOwn(boardColors,name))panel.querySelector('[data-ra-board-hex="'+name+'"]').value=state[name];
        apply();
      });
      control.addEventListener('change',()=>{
        // Also handles assistive tools that dispatch change without input.
        const name=control.dataset.ra;
        state[name]=control.type==='checkbox'?control.checked:control.value;
        enableFor(name);
        if(Object.hasOwn(boardNumbers,name)){const [,fallback,min,max]=boardNumbers[name];state[name]=clamp(state[name],fallback,min,max);control.value=state[name];}
        showRelevantOptions();
        if(Object.hasOwn(boardColors,name))panel.querySelector('[data-ra-board-hex="'+name+'"]').value=state[name];
        save(name.startsWith('board'));
      });
    }
    for(const button of panel.querySelectorAll('[data-ra-clear]'))button.onclick=()=>{delete state[button.dataset.raClear];sync();save();};
    for(const input of panel.querySelectorAll('[data-ra-file]'))input.onchange=async()=>{
      const file=input.files?.[0],id=input.dataset.raFile;
      if(!file)return;
      input.disabled=true;
      try{
        if(file.size>25*1024*1024)throw Error('25MB 이하 파일을 선택해 주세요.');
        if(imageAssets.has(id)){
          if(!/^image\/(?:png|jpeg|webp|gif|avif)$/.test(file.type))throw Error('PNG, JPEG, WebP, GIF, AVIF 이미지를 선택해 주세요.');
          const decoder=await createImageBitmap(file);decoder.close();
        }
        const old=files.get(id);
        await loadAsset(id,file);
        await asset(id,'put',file);
        if(old)URL.revokeObjectURL(old);
        if(id==='barImage'){state.barPattern='image';enableFor('barPattern');}
        else if(id==='boardImage'){state.boardPattern='image';enableFor('boardPattern');}
        else if(id==='board'){state.boardFont='custom';state.boardFontRevision=Date.now();}
        else{
          if(id==='background')state.pattern='image';
          else {state[id+'Font']='custom';state[id+'FontRevision']=Date.now();}
          state.enabled=true;
        }
        sync();save(id.startsWith('board'));
        report(file.name+' 저장 완료');
      }catch(error){report(error.message);}
      finally{input.value='';input.disabled=false;}
    };
    for(const button of panel.querySelectorAll('[data-ra-remove]'))button.onclick=async()=>{
      const id=button.dataset.raRemove;
      try{
        await asset(id,'delete');
        if(imageAssets.has(id)){
          if(files.has(id))URL.revokeObjectURL(files.get(id));
          files.delete(id);
          if(id==='barImage')state.barPattern='none';else if(id==='boardImage')state.boardPattern='none';else state.pattern='none';
        }else{
          if(activeFonts.has(id))document.fonts.delete(activeFonts.get(id));
          activeFonts.delete(id);delete state[id+'Font'];
        }
        sync();save(id.startsWith('board'));
      }catch(error){report(error.message);}
    };
  }
  apply();
  document.addEventListener('DOMContentLoaded',setup,{once:true});
  window.readerAppearance={
    decorate,ready,boardStyle,
    layout:()=>[
      state.headingMode||'line',state.headingSize||'',state.headingFont||'',
      state.headingFont==='uploaded'?readerState.fontId:'',
      state.mdStyle||'italic',state.mdSize||'',state.mdFont||'',
      state.mdFont==='uploaded'?readerState.fontId:'',
      state.enabled?Object.keys(roles).map(id=>[state[id+'Size']||'',state[id+'Font']||'',activeFonts.has(id)?state[id+'FontRevision']||1:0,state[id+'Font']==='uploaded'?readerState.fontId:'']):null
    ]
  };
})();
