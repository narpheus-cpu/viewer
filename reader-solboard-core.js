/* SOLBoard V0.20 validation, chapter rules and graph layout, isolated from the reader. */
(function(root){'use strict';
function sentenceBoundaries(t){let cuts=[0];for(let m of t.matchAll(/(?:[.!?。！？]+["'”’」』）)\]]*(?=\s|$)|[。！？]+["'”’」』）)\]]*|[\r\n]+)/g)){let end=m.index+m[0].length;if(end>cuts.at(-1))cuts.push(end)}if(cuts.at(-1)!==t.length)cuts.push(t.length);return cuts}

function upperNumber(a,p){let l=0,h=a.length;while(l<h){let m=(l+h)>>>1;if(a[m]<=p)l=m+1;else h=m}return l}
function boardKey(b){return b.kind==='chapterSummary'?'chapterSummary:'+b.chapterIndex:b.kind==='subchapterSummary'?'subchapterSummary:'+b.start:String(b.start)}

function locateAnchors(t,anchors){let unique=[...new Set(anchors)],result=new Map(),width=12,base=31,long=unique.filter(a=>a.length>=width),fast=long.length>=64&&long.length*t.length>=8000000;if(!fast){for(let a of unique){let at=t.indexOf(a);result.set(a,at<0?-1:t.indexOf(a,at+1)>=0?-2:at)}return result}
 let hash=s=>{let h=0;for(let j=0;j<width;j++)h=(Math.imul(h,base)+s.charCodeAt(j))>>>0;return h},buckets=new Map(),power=1;
 for(let j=1;j<width;j++)power=Math.imul(power,base)>>>0;
 for(let a of long){let h=hash(a);if(!buckets.has(h))buckets.set(h,[]);buckets.get(h).push(a);result.set(a,-1)}
 // Very crowded prefix buckets use native search rather than repeated full comparisons.
 let native=unique.filter(a=>a.length<width);for(let [h,a] of buckets)if(a.length>64){native.push(...a);buckets.delete(h)}
 if(t.length>=width&&buckets.size){let h=hash(t);for(let i=0,n=t.length-width;i<=n;i++){let group=buckets.get(h);if(group)for(let a of group){let previous=result.get(a);if(previous!==-2&&t.startsWith(a,i))result.set(a,previous===-1?i:-2)}if(i<n)h=(Math.imul((h-Math.imul(t.charCodeAt(i),power))>>>0,base)+t.charCodeAt(i+width))>>>0}}
 for(let a of native){let at=t.indexOf(a);result.set(a,at<0?-1:t.indexOf(a,at+1)>=0?-2:at)}return result
}
function chapterSummaryLocations(t){
 let chapters=Array.from(t.matchAll(/^[ \t]*\[([^\]\r\n]+)\][ \t]*\r?$/gm),m=>({start:m.index,body:m.index+m[0].length,title:m[1]})),cuts=sentenceBoundaries(t);
 return chapters.map((c,i)=>{let end=chapters[i+1]?.start??t.length;while(end>c.body&&/\s/.test(t[end-1]))end--;let contentStart=c.body;while(contentStart<end&&/\s/.test(t[contentStart]))contentStart++;if(end<=c.body)return {...c,end,contentStart,anchor:'',anchorStart:end};let start=Math.max(c.body,cuts[Math.max(0,upperNumber(cuts,end-1)-1)]);while(start<end&&/\s/.test(t[start]))start++;return {...c,end,contentStart,anchor:t.slice(start,end),anchorStart:start}})
}
// V3 separates subsection-opening boards from chapter-ending boards.
function subsectionRegions(t,chapters){
 let end=chapters[0]?.start??t.length,start=0;while(start<end&&/\s/.test(t[start]))start++;
 while(end>start&&/\s/.test(t[end-1]))end--;
 return [{title:'',contentStart:start,end},...chapters]
}
function resolveSubchapterAnchor(t,b,c){
 if(typeof b.anchor!=='string'||!b.anchor.trim())throw Error('소챕터 시작 앵커 누락: '+b.title);
 let hasOccurrence=b.anchorOccurrence!=null;
 if(hasOccurrence&&(!Number.isSafeInteger(b.anchorOccurrence)||b.anchorOccurrence<1))throw Error('소챕터 앵커 등장 번호 오류: '+b.title);
 let at=c.contentStart,count=0,chosen=-1;
 while((at=t.indexOf(b.anchor,at))>=0&&at+b.anchor.length<=c.end){
  count++;if(!hasOccurrence&&count>1)throw Error('소챕터 시작 앵커가 챕터 안에서 중복됨: '+b.title);
  if(count===(b.anchorOccurrence??1))chosen=at;at++;
 }
 if(chosen<0)throw Error('소챕터 시작 앵커를 해당 챕터에서 찾을 수 없음: '+b.title);
 if(b.start!=null&&b.start!==chosen)throw Error('소챕터 시작 위치 불일치: '+b.title);
 b.start=chosen;
}
function validateSubchapterCoverage(boards,chapters,regions){
 let groups=new Map(),summaries=new Set();
 for(let b of boards){
  if(b.kind==='chapterSummary')summaries.add(b.chapterIndex);
  else{if(!groups.has(b.chapterIndex))groups.set(b.chapterIndex,[]);groups.get(b.chapterIndex).push(b)}
 }
 for(let i=0;i<regions.length;i++){
  let c=regions[i],units=(groups.get(i)||[]).sort((a,b)=>a.start-b.start);
  let hasBody=c.contentStart<c.end;
  if(i>0&&hasBody&&!summaries.has(i))throw Error('챕터 종합 판서 누락: '+c.title);
  // Front matter is optional when the TXT contains named chapters.
  if(hasBody&&(i>0||chapters.length===0)&&!units.length)throw Error('소챕터 판서 누락: '+(c.title||'제목 없는 원문'));
  if(units.length&&units[0].start!==c.contentStart&&!(i===0&&chapters.length))throw Error('첫 소챕터가 챕터 시작에 연결되지 않음: '+(c.title||'제목 없는 원문'));
  for(let j=0;j<units.length;j++){
   let b=units[j],limit=units[j+1]?.start??c.end;
   if(b.subchapterIndex!==j+1)throw Error('소챕터 번호는 원문 순서대로 1부터 연속되어야 함: '+b.title);
   if(b.start+b.anchor.length>limit)throw Error('소챕터 앵커가 다음 내용 구획을 침범함: '+b.title);
  }
 }
}
// Only repair quotation-mark differences at the declared chapter index.
 // Never infer another index from a similar title, or accept ambiguous titles.
function titleWithoutQuotes(title){return title.normalize('NFC').replace(/['"‘’“”]/gu,'').replace(/\s+/gu,' ').trim()}
function matchesChapterTitle(title,c,chapters){
 if(typeof title!=='string'||!c)return false;
 if(title===c.title)return true;
 const a=titleWithoutQuotes(title),b=titleWithoutQuotes(c.title);
 return !!a&&a===b&&chapters.filter(ch=>titleWithoutQuotes(ch.title)===a).length===1;
}
function validate(d,t,legacy=false){
 if(![1,2,3].includes(d?.version)||!Array.isArray(d.boards))throw Error('JSON 규격 오류');
 let v3=d.version===3||(legacy&&d.boards.some(b=>b?.kind==='subchapterSummary')),seen=new Set(),missing=[],chapterLocations=null,regions=null;
 if(v3){chapterLocations=chapterSummaryLocations(t);regions=subsectionRegions(t,chapterLocations)}
 for(let b of d.boards){
  if(!record(b))throw Error('판서 위치 또는 제목/구조 오류');
  if(v3&&!['subchapterSummary','chapterSummary'].includes(b.kind))throw Error('version 3은 소챕터 판서와 챕터 종합 판서만 지원합니다.');
  if(b.kind==='chapterSummary'){
   if(d.version===1&&!legacy)throw Error('챕터 종합 판서는 JSON version 2 이상 필요');
   chapterLocations??=chapterSummaryLocations(t);let c=chapterLocations[b.chapterIndex-1];
   if(!Number.isInteger(b.chapterIndex)||!c||!matchesChapterTitle(b.chapter,c,chapterLocations)||!c.anchor)throw Error('챕터 종합 판서 위치 오류: '+(b.chapter??b.chapterIndex));
   if((b.anchor!=null&&b.anchor!==c.anchor)||(b.start!=null&&b.start!==c.anchorStart))throw Error('챕터 마지막 문장 불일치: '+b.chapter);
   b.chapter=c.title;b.anchor=c.anchor;b.start=c.anchorStart
  }else if(b.kind==='subchapterSummary'){
   if(!v3)throw Error('소챕터 판서는 JSON version 3 필요');
   let c=regions[b.chapterIndex];
   if(!Number.isInteger(b.chapterIndex)||!c||c.contentStart>=c.end||!matchesChapterTitle(b.chapter,c,regions)||!Number.isInteger(b.subchapterIndex)||b.subchapterIndex<1||!['explicit','inferred'].includes(b.subchapterType))throw Error('소챕터 정보 오류: '+b.title);
   b.chapter=c.title;resolveSubchapterAnchor(t,b,c)
  }else{
   if(typeof b.anchor!=='string'||!b.anchor||(!legacy&&!b.anchor.trim()))throw Error('판서 위치 또는 제목/구조 오류');
   if(b.start==null)missing.push(b.anchor)
  }
 }
 let found=locateAnchors(t,missing);
 for(let b of d.boards){
  if(b.start==null){let at=found.get(b.anchor);if(at<0)throw Error('원문 앵커가 없거나 중복됨: '+b.anchor);b.start=at}
  if(!Number.isInteger(b.start)||b.start<0||b.start>=t.length||seen.has(boardKey(b))||!t.startsWith(b.anchor,b.start)||typeof b.title!=='string'||!b.title.trim()||!Array.isArray(b.nodes)||!b.nodes.length||b.nodes.length>100||!Array.isArray(b.edges))throw Error('판서 위치 또는 제목/구조 오류');
  seen.add(boardKey(b));let ids=new Set();
  for(let n of b.nodes){if(!n||typeof n.id!=='string'||ids.has(n.id)||typeof n.label!=='string'||!n.label.trim())throw Error('개념 오류');ids.add(n.id)}
  for(let e of b.edges)if(!e||!ids.has(e.from)||!ids.has(e.to)||typeof e.label!=='string')throw Error('관계 오류')
 }
 if(v3)validateSubchapterCoverage(d.boards,chapterLocations,regions);
 return d.boards.sort((a,b)=>a.start-b.start||Number(a.kind==='chapterSummary')-Number(b.kind==='chapterSummary'))
}
function record(v){return !!v&&Object.prototype.toString.call(v)==='[object Object]'}

function viewPlan(b,u={}){
 const out=new Map(b.nodes.map(n=>[n.id,[]])),incoming=new Map(b.nodes.map(n=>[n.id,0]));
 for(const e of b.edges)if(e.from!==e.to){out.get(e.from).push(e.to);incoming.set(e.to,incoming.get(e.to)+1)}
 const order=[],seen=new Set();
 function walk(seeds,stop=new Set()){let q=[...seeds],result=new Set();for(let i=0;i<q.length;i++){let id=q[i];if(result.has(id))continue;result.add(id);if(!stop.has(id))q.push(...out.get(id))}return result}
 // Condense strongly connected components. One representative per source component,
 // so a downstream component is never inadvertently treated as an independent root.
 const assigned=new Map(),components=[],reach=new Map(b.nodes.map(n=>[n.id,walk([n.id])]));
 for(const n of b.nodes){if(assigned.has(n.id))continue;let group=b.nodes.filter(x=>!assigned.has(x.id)&&reach.get(n.id).has(x.id)&&reach.get(x.id).has(n.id)).map(x=>x.id),i=components.length;components.push(group);for(let id of group)assigned.set(id,i)}
 const componentIncoming=components.map(()=>0);for(let e of b.edges)if(assigned.get(e.from)!==assigned.get(e.to))componentIncoming[assigned.get(e.to)]++;
 const roots=components.filter((c,i)=>!componentIncoming[i]).map(c=>c[0]);for(let id of walk(roots)){seen.add(id);order.push(id)}
 const folded=new Set(),available=order,count=available.length;
 return {out,components,assigned,roots:new Set(roots),folded,available,count,visible:new Set(available.slice(0,count))}
}

function segmentHits(a,b,r,pad=8){let lo=0,hi=1;for(let k of ['x','y']){let radius=(k==='x'?r.hx:r.hy)+pad,d=b[k]-a[k],min=r[k]-radius,max=r[k]+radius;if(Math.abs(d)<1e-8){if(a[k]<min||a[k]>max)return false;continue}let x=(min-a[k])/d,y=(max-a[k])/d;lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y));if(lo>hi)return false}return true}
function routeEdge(a,z,ar,zr,obstacles,offset){
 const border=(p,q,r)=>{let x=q.x-p.x,y=q.y-p.y,k=1/Math.max(Math.abs(x)/r.hx,Math.abs(y)/r.hy,.001);return {x:p.x+x*k,y:p.y+y*k}};
 let vx=z.x-a.x,vy=z.y-a.y,len=Math.hypot(vx,vy)||1,mx=(a.x+z.x)/2,my=(a.y+z.y)/2;
 let candidates=[offset,offset+70,offset-70,offset+150,offset-150,offset+300,offset-300].map(t=>[{x:mx-vy/len*t,y:my+vx/len*t}]);
 let minX=Math.min(a.x,z.x,...obstacles.map(r=>r.x-r.hx))-60,maxX=Math.max(a.x,z.x,...obstacles.map(r=>r.x+r.hx))+60,minY=Math.min(a.y,z.y,...obstacles.map(r=>r.y-r.hy))-60,maxY=Math.max(a.y,z.y,...obstacles.map(r=>r.y+r.hy))+60;
 candidates.push([{x:minX,y:a.y},{x:minX,y:z.y}],[{x:maxX,y:a.y},{x:maxX,y:z.y}],[{x:a.x,y:minY},{x:z.x,y:minY}],[{x:a.x,y:maxY},{x:z.x,y:maxY}]);
 let best=null;for(let mid of candidates){let points=[border(a,mid[0],ar),...mid,border(z,mid.at(-1),zr)],hits=0,dist=0;for(let j=1;j<points.length;j++){let p=points[j-1],q=points[j];dist+=Math.hypot(q.x-p.x,q.y-p.y);for(let o of obstacles)if(segmentHits(p,q,o))hits++}let score=hits*1000000+dist+Math.abs(mid[0].x-mx)*.01;if(!best||score<best.score)best={points,score};if(hits===0&&mid===candidates[0])break}
 let points=best.points,segments=[],total=0;for(let j=1;j<points.length;j++){let d=Math.hypot(points[j].x-points[j-1].x,points[j].y-points[j-1].y);segments.push(d);total+=d}let remain=total/2,label=points[0];for(let j=0;j<segments.length;j++){if(remain<=segments[j]){let t=segments[j]?remain/segments[j]:0;label={x:points[j].x+(points[j+1].x-points[j].x)*t,y:points[j].y+(points[j+1].y-points[j].y)*t};break}remain-=segments[j]}
 return {path:points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' '),label}
}

function layeredLayout(b,plan,cw,maxH){
 const groups=plan.components,assigned=plan.assigned,count=groups.length,outs=groups.map(()=>new Set()),ins=groups.map(()=>new Set()),rank=groups.map(()=>0);
 for(let e of b.edges){let a=assigned.get(e.from),z=assigned.get(e.to);if(a!==z){outs[a].add(z);ins[z].add(a)}}
 let indeg=ins.map(x=>x.size),queue=indeg.map((v,i)=>v===0?i:-1).filter(i=>i>=0);
 for(let i=0;i<queue.length;i++){let a=queue[i];for(let z of outs[a]){rank[z]=Math.max(rank[z],rank[a]+1);if(!--indeg[z])queue.push(z)}}
 let levels=[];for(let i=0;i<count;i++)(levels[rank[i]]??=[]).push(i);
 let order=new Map();function refresh(){for(let row of levels)row.forEach((id,i)=>order.set(id,(i+.5)/row.length))}refresh();
 // Crossing-reduction sweeps use stable order for groups with equal barycenters.
 function sweep(down){let rows=down?levels:[...levels].reverse();for(let row of rows){let links=down?ins:outs,score=id=>{let n=[...links[id]];return n.length?n.reduce((a,x)=>a+order.get(x),0)/n.length:order.get(id)};let scores=new Map(row.map(id=>[id,score(id)]));row.sort((a,z)=>scores.get(a)-scores.get(z)||order.get(a)-order.get(z));refresh()}}
 for(let i=0;i<3;i++){sweep(true);sweep(false)}
 let dims=groups.map(ids=>{let r=ids.length>1?Math.max(80,(Math.hypot(cw,maxH)+48)/(2*Math.sin(Math.PI/ids.length))):0;return {r,w:cw+2*r+76,h:maxH+2*r+96}}),w=Math.max(800,...levels.map(row=>row.reduce((a,id)=>a+dims[id].w,0))),rowHeights=levels.map(row=>Math.max(...row.map(id=>dims[id].h))),h=Math.max(600,rowHeights.reduce((a,x)=>a+x,0)),map=new Map(),top=(h-rowHeights.reduce((a,x)=>a+x,0))/2;
 levels.forEach((row,j)=>{let left=(w-row.reduce((a,id)=>a+dims[id].w,0))/2,y=top+rowHeights[j]/2;for(let id of row){let d=dims[id],x=left+d.w/2;groups[id].forEach((node,k)=>{let t=2*Math.PI*k/groups[id].length-Math.PI/2;map.set(node,{x:x+d.r*Math.cos(t),y:y+d.r*Math.sin(t)})});left+=d.w}top+=rowHeights[j]});return {map,w,h,rank,groups}
}

const PROMPT=`첨부 TXT 원문을 SOLBoard 판서용 JSON(version 3)으로 변환하라. 원문을 수정하지 말고, 아래의 두 종류 판서를 모두 생성하라.

[1. 정규 챕터 식별 및 분석]
- 단독행 각괄호 [제목]은 SOLBoard의 정규 챕터 제목이다. chapterIndex는 원문에 등장한 모든 정규 챕터 제목을 1부터 순서대로 세며, 본문이 없는 챕터도 번호에 포함한다. chapter에는 각괄호 내부의 실제 제목을 그대로 복사한다. 원문 제목의 오탈자, 따옴표 누락 및 공백을 임의로 교정하지 않는다.
- 먼저 정규 챕터 전체를 읽고 저자의 주제, 논증 전개, 개념 및 관계를 파악한 뒤 소챕터 구획을 확정한다. 판서할 만한 문장만 임의로 선별하는 방식은 금지한다.

[2. 소챕터별 판서(kind: "subchapterSummary") — 각 소챕터의 첫부분]
- 저자가 명시한 소챕터 제목(소제목, 번호가 붙은 절 제목 등)이 있으면 그 구획을 그대로 따르고 각각 정확히 하나의 종합 판서를 만든다. 실제 소제목은 title로 사용하고 subchapterType은 "explicit"로 한다. 단독행 [제목]은 정규 챕터로 예약되어 있으므로 소챕터로 재해석하지 않는다. 하위 소제목은 상위 소챕터의 내용에 포함한다.
- 명시적 소챕터가 없다면 챕터 전체의 논점 전환, 인과관계, 논증의 완결성에 따라 자연스러운 연속 의미 구획으로 나눈다. 각 구획에 내용을 포괄하는 간결한 제목을 지어 title로 사용하고 subchapterType은 "inferred"로 한다.
- 소챕터 사이에 내용 누락, 중복, 순서 뒤바뀜이 없도록 챕터를 처음부터 끝까지 구획한다. 첫 소제목 앞에 도입 본문이 있다면 별도 도입 구획으로 포함한다. 글자 수, 문단 수, 페이지 수, 고정 개수에 따라 기계적으로 나누지 않는다. 매우 짧고 논점이 하나인 챕터는 소챕터 하나로 둘 수 있다.
- 각 소챕터는 해당 구획 전체(시작부터 다음 소챕터 직전 또는 챕터 끝까지)의 핵심 주장·근거·개념 관계·인과·대립을 종합한다. 첫 문장만 요약하거나 개별 핵심 문장에 임의로 판서를 붙이지 않는다. 일화·사례는 논증에 긴요한 경우 관계도에 반영한다.
- chapterIndex, chapter, subchapterIndex(해당 챕터 내 1부터 연속 번호), subchapterType, anchor를 지정한다. anchor는 반드시 소챕터가 시작하는 위치의 정확한 원문 문장 또는 소제목 한 줄부터 복사한 연속 문자열이다. 기존 소제목이 있으면 소제목에서, 가상 구획은 첫 문장에서 시작한다. 중간 문장·마지막 문장을 앵커로 삼지 않는다. 같은 정규 챕터 안에서 중복될 경우 소챕터 내부의 뒤따르는 실제 문장을 필요한 만큼 포함한다. 그래도 동일하면 anchorOccurrence(해당 챕터 안에서 정확히 동일한 앵커가 등장하는 순서, 1부터)를 지정한다. 원문의 공백과 줄바꿈을 보존하고, 다음 소챕터를 침범하지 않는다. 문자 위치 start는 계산하지 말고 생략한다.
- 앱은 anchor의 첫 문장 또는 소제목 끝에 판서 번호를 표시하고, 판서에서 원문으로 이동하면 그 시작 위치로 이동한다. 중복 방지를 위해 길어진 anchor의 마지막에 달지 않는다.

[3. 정규 챕터 종합 판서(kind: "chapterSummary") — 각 정규 챕터의 마지막]
- 본문이 있는 정규 챕터마다 소챕터별 판서와 별도로 정확히 하나씩 반드시 생성한다. 해당 챕터 전체 핵심 주장과 논증, 소챕터 사이의 연결 및 전체 개념 구조를 한눈에 파악할 수 있도록 종합한다. 소챕터 제목을 단순 나열하거나 마지막 문장만 요약하지 않는다.
- chapterIndex와 chapter를 반드시 지정하고 anchor 및 start는 생략한다. 앱이 해당 챕터 마지막 본문 문장의 끝에 자동 연결한다. 다음 챕터 제목은 포함하지 않는다. 본문 없는 챕터에는 두 판서 모두 생성하지 않는다.
- 정규 챕터 이전의 실질적인 서문이나 정규 챕터 제목이 전혀 없는 원문도 자연스러운 소챕터 구획으로 판서한다. 이 경우 chapterIndex는 0, chapter는 빈 문자열로 하고 정규 챕터 종합 판서는 생성하지 않는다. 정규 챕터 앞 단순 책 제목·목차·저작권 정보는 생략할 수 있다.

[4. 공통 JSON 규격과 최종 점검]
- 각 판서에는 title, nodes, edges를 포함한다. node의 id는 판서 내 고유 문자열, label은 구체적인 개념, note는 선택적 설명이다. edge의 from/to는 해당 판서에 존재하는 노드 id이고 label은 관계의 의미다. 단순 요약 목록보다 개념 간 관계와 논증 구조를 우선하고 원문에 없는 사실을 추가하지 않는다.
- 각 챕터의 소챕터 판서를 원문 순서대로 배열하고 마지막에 정확히 하나의 챕터 종합 판서를 둔다. 짧은 챕터라도 두 종류의 판서는 각각 유지한다. 전체 원문을 검토하여 빈 챕터 외에 소챕터 누락, 챕터 종합 누락, 중복, 잘못된 앵커, 번호 오류가 없는지 검사한다.
- 아래 규격을 따르되 예시의 제목·앵커·개념을 실제 원문으로 대체한다. JSON 외 설명이나 마크다운은 출력하지 않는다. 완성된 JSON을 다운로드 가능한 파일로 제출하라.

{"version":3,"boards":[{"kind":"subchapterSummary","chapterIndex":1,"chapter":"첫 정규 챕터의 실제 제목","subchapterIndex":1,"subchapterType":"explicit","anchor":"실제 소챕터 제목 또는 첫 문장","title":"실제 소챕터 제목","nodes":[{"id":"a","label":"핵심 개념 A"},{"id":"b","label":"핵심 개념 B"}],"edges":[{"from":"a","to":"b","label":"원인"}]},{"kind":"chapterSummary","chapterIndex":1,"chapter":"첫 정규 챕터의 실제 제목","title":"챕터 전체 논지의 핵심 구조","nodes":[{"id":"a","label":"핵심 주제"},{"id":"b","label":"주요 개념"}],"edges":[{"from":"a","to":"b","label":"핵심 논거"}]}]}`;
function compact(value){let text='',indices=[];for(let i=0;i<value.length;i++){if(/\s/u.test(value[i]))continue;text+=value[i];indices.push(i);}return {text,indices};}
function hits(text,needle,lo=0,hi=text.length){const result=[];if(!needle)return result;let at=lo;while((at=text.indexOf(needle,at))>=0&&at+needle.length<=hi){result.push(at);at++;}return result;}
function mapBoards(boards,raw,canonical,plain){
 const {text,indices}=compact(canonical);
 const chapters=chapterSummaryLocations(raw);
 const regions=subsectionRegions(raw,chapters);
 // Prefer exact rendered headings on their own line, in source order.
 const headingLocations=[];let cursor=0;
 for(const ch of chapters){
  const title=plain('['+ch.title+']').trim();
  let hit=-1,at=cursor;
  while((at=canonical.indexOf(title,at))>=0){const lo=canonical.lastIndexOf('\n',at-1)+1, next=canonical.indexOf('\n',at),hi=next<0?canonical.length:next;if(canonical.slice(lo,hi).trim()===title){hit=at;break;}at++;}
  if(hit<0)throw Error('본문에서 챕터 제목을 찾지 못했습니다: '+ch.title);
  headingLocations.push(hit);cursor=hit+title.length;
 }
 const lower=p=>{let l=0,h=indices.length;while(l<h){const m=(l+h)>>1;if(indices[m]<p)l=m+1;else h=m;}return l;};
 return boards.map(b=>{
  let chapter=b.chapterIndex;
  if(!Number.isInteger(chapter)){chapter=chapters.filter(c=>c.start<=b.start).length;}
  let region=regions[chapter];if(!region)throw Error('챕터 정보 오류: '+b.title);
  const lo=lower(chapter===0?0:headingLocations[chapter-1]),hi=lower(headingLocations[chapter]??canonical.length);
  if(b.kind==='chapterSummary'){
   // Raw validation proves this is the last sentence of the exact chapter.
   // Its rendered form can lose Markdown punctuation crossing sentence boundaries.
   // The chapter boundary is a stronger anchor than rendering the fragment alone.
   const end=indices[hi-1]+1,regionStart=indices[lo]??0;
   const chapterText=canonical.slice(regionStart,end),cuts=sentenceBoundaries(chapterText);
   let start=regionStart+(cuts.at(-2)??0);
   while(start<end&&/\s/u.test(canonical[start]))start++;
   if(!Number.isInteger(end)||start>=end)throw Error('챕터 마지막 원문 연결 오류: '+b.title);
   return {...b,position:start,mark:end,end,trigger:end-1};
  }
  const rendered=plain(b.anchor),needle=compact(rendered).text;
  const matches=hits(text,needle,lo,hi);
  const rawMatches=hits(raw,b.anchor,chapter===0?0:chapters[chapter-1].start,region.end);
  const occurrence=rawMatches.indexOf(b.start);
  if(!needle||occurrence<0)throw Error('판서 원문 연결을 확정할 수 없습니다: '+b.title);
  let pos=matches.length===rawMatches.length?matches[occurrence]:-1;
  if(pos<0){
   const prefix=compact(plain(raw.slice(chapter===0?0:chapters[chapter-1].start,b.start))).text;
   const expected=lo+prefix.length;
   if(matches.includes(expected)&&text.slice(lo,expected)===prefix)pos=expected;
  }
  if(pos<0)throw Error('판서 원문 연결을 확정할 수 없습니다: '+b.title);
  const start=indices[pos],end=indices[pos+needle.length-1]+1;
  const first=sentenceBoundaries(rendered).find(n=>n>0)||rendered.length,firstLen=compact(rendered.slice(0,first)).text.length;
  const mark=b.kind==='chapterSummary'?end:indices[pos+Math.max(0,firstLen-1)]+1;
  return {...b,position:start,mark,end,trigger:b.kind==='chapterSummary'?end-1:start};
 }).sort((a,b)=>a.trigger-b.trigger||Number(a.kind==='chapterSummary')-Number(b.kind==='chapterSummary'));
}

function validateImported(data,source){
 // Old Windows TXT files may have CRLF offsets. Try the exact file first.
 try{return validate(structuredClone(data),source);}catch(original){
  if(!Array.isArray(data?.boards))throw original;
  const candidate=structuredClone(data);let hasCRLF=false;
  for(const b of candidate.boards){if(typeof b?.anchor==='string'&&b.anchor.includes('\r')){hasCRLF=true;b.anchor=b.anchor.replace(/\r\n?/g,'\n');}}
  if(!hasCRLF)throw original;
  // Re-resolve exact anchors, never guess a repeated anchor.
  for(const b of candidate.boards)if(b&&typeof b==='object')delete b.start;
  return validate(candidate,source);
 }
}
root.ReaderSOLBoardCore={validateImported,mapBoards,validate,chapterSummaryLocations,subsectionRegions,viewPlan,layeredLayout,routeEdge,PROMPT,sentenceBoundaries,boardKey};
if(typeof module!=='undefined'&&module.exports)module.exports=root.ReaderSOLBoardCore;
})(globalThis);
