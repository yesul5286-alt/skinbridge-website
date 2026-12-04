import {buildReview,parseCsv,setDecision,makeApprovalExport,reviewStats,safeHttpUrl} from "./core.mjs";
const $=s=>document.querySelector(s);
let dir=null,study=null,review=null,selected=-1;
const setMessage=(t,bad=false)=>{const m=$("#message");m.textContent=t;m.style.color=bad?"#aa1d35":"";};
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n;}
function makeAnchor(url,label){const href=safeHttpUrl(url);if(!href)return el("span","출처 URL 미확인","muted");const a=el("a",label||href);a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a;}
function pill(t,type){return el("span",t,"pill"+(type?" "+type:""));}
async function readJSON(file){const data=JSON.parse(await file.text());return data;}
function download(name,obj){const blob=new Blob([JSON.stringify(obj,null,2)],{type:"application/json;charset=utf-8"});const href=URL.createObjectURL(blob);const a=document.createElement("a");a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000);}
function init(){if(!dir||!study)return;try{review=buildReview(dir,study);selected=0;setMessage("원본 DB "+review.directory_count.toLocaleString()+"곳과 조사 정보 "+review.review_count+"곳 연결 완료. 승인하지 않은 값은 내보내기에 포함되지 않습니다.");render();}catch(e){setMessage(e.message,true);}}
function refreshStats(){const s=reviewStats(review);for(const [id,num] of [["sTotal",s.records],["sMatched",s.matched],["sBlocked",s.blocked],["sPending",s.pending],["sApproved",s.approved]])$("#"+id).textContent=String(num);$("#saveSession").disabled=false;$("#exportApprovals").disabled=s.approved===0;}
function render(){if(!review)return;refreshStats();renderList();renderDetail();}
function renderList(){const filter=$("#filter").value.trim().toLowerCase();const wrap=$("#recordList");wrap.replaceChildren();let visible=0;
review.records.forEach((r,i)=>{if(filter&&!(r.clinic_name+" "+r.clinic_id+" "+(r.clinic?.name||"")).toLowerCase().includes(filter))return;visible++;
 const btn=el("button",null,"record"+(i===selected?" selected":""));btn.type="button";btn.dataset.index=String(i);
 const name=el("strong",r.clinic_name||"(병원명 없음)");const meta=el("small",(r.clinic_id||"ID 없음")+" · "+(r.region||"지역 미상"));
 btn.append(name,meta,r.match_status==="matched"?pill("ID 연결됨"):pill("차단","block"));wrap.append(btn);
});if(!visible)wrap.append(el("p","검색 결과 없음","empty"));}
function info(label,value){const c=el("div",null,"info");c.append(el("small",label),el("span",value||"—"));return c;}
function renderDetail(){const wrap=$("#details");wrap.replaceChildren();
 if(selected<0||!review.records[selected]){wrap.append(el("p","병원을 선택하세요.","empty"));return;}
 const r=review.records[selected],body=el("div",null,"detail"),head=el("div",null,"clinic-head"),left=el("div");
 left.append(el("h2",r.clinic_name||"병원명 없음"),el("p","DB ID "+r.clinic_id+" · "+(r.region||"")));
 head.append(left,r.match_status==="matched"?pill("일치 · 검수 가능"):pill("연결 차단","block"));body.append(head);
 if(r.match_status!=="matched")body.append(el("p","승인 차단: "+r.reason,"notice"));
 if(r.notes)body.append(el("p","조사 메모: "+r.notes,"notice"));
 const photo=r.photo||{},pbox=el("section",null,"info");
 pbox.append(el("strong","대표 사진 · 병원당 1장"),el("div",
   photo.candidate_url?"공식 사이트에서 사진 후보 발견 · 상업적 이용 허가 전까지 게시 금지":"후보 미수집 · 병원 내부/외관 사진 1장 추가 조사 필요","field-old"));
 if(photo.candidate_url){
   const pr=el("div",null,"field-source");
   pr.append(el("span","사진 후보: "),makeAnchor(photo.candidate_url,"원본 사진 보기 (외부 사이트)"));
   pbox.append(pr);
   if(photo.source_page_url){const source=el("div",null,"field-source");source.append(el("span","출처 페이지: "),makeAnchor(photo.source_page_url,"병원 공식 홈페이지에서 확인"));pbox.append(source);}
   pbox.append(el("div","종류: "+(photo.photo_type||"미분류")+" · 사용권: "+(photo.rights_status||"미확인"),"field-old"));
 }
 if(photo.note)pbox.append(el("div",photo.note,"field-old"));
 body.append(el("h3","대표 사진 수집·권리 검수","section-h"),pbox);
 const grid=el("div",null,"grid");grid.append(
   info("기존 DB의 병원명",r.clinic?.name||"매칭 불가"),
   info("기존 DB 주소",r.clinic?.address||"—"),
   info("기존 DB 전화",r.clinic?.tel||"—"),
   info("제휴 표시",r.clinic?.partner||"없음 (실제 계약 여부 별도 검증)")
 );body.append(grid,el("h3","항목별 검수","section-h"));
 if(!r.fields.length)body.append(el("p","수집된 필드가 없습니다.","muted"));
 r.fields.forEach(f=>{
   const card=el("section",null,"field"),title=el("div",null,"field-title");
   title.append(el("strong",f.label||f.key),!f.reviewable||r.match_status!=="matched"?pill("검증 필요","warn"):pill(f.decision==="approved"?"승인":f.decision==="rejected"?"제외":"대기",f.decision==="approved"?"":"warn"));
   card.append(title,el("div",f.value,"field-value"));
   if(f.existing)card.append(el("div","기존 DB 값: "+f.existing,"field-old"));
   if(f.evidence_grade)card.append(el("div","자료 등급: "+f.evidence_grade,"field-old"));
   const src=el("div",null,"field-source");src.append(el("span","출처: "),makeAnchor(f.source_url,f.source_url));
   card.append(src);
   if(!f.reviewable||r.match_status!=="matched")card.append(el("div","승인 제한: "+(r.reason||f.reason||"수동 검토 필요"),"field-old"));
   const actions=el("div",null,"actions");
   for(const [d,label] of [["approved","승인"],["rejected","제외"],["pending","보류"]]){
     const b=el("button",label);b.type="button";b.dataset.d=d;b.dataset.key=f.key;b.dataset.clinic=r.clinic_id;
     b.setAttribute("aria-pressed",String(f.decision===d));
     b.disabled=d==="approved"&&(!f.reviewable||r.match_status!=="matched");
     actions.append(b);
   }
   card.append(actions);body.append(card);
 });body.append(el("p","검수 결과는 자동 게시되지 않으며 승인된 필드만 별도 JSON으로 내보냅니다.","meta"));wrap.append(body);
}
$("#recordList").addEventListener("click",e=>{const b=e.target.closest("button[data-index]");if(!b)return;selected=Number(b.dataset.index);render();});
$("#details").addEventListener("click",e=>{
 const b=e.target.closest("button[data-d][data-key][data-clinic]");if(!b||!review)return;
 try{setDecision(review,b.dataset.clinic,b.dataset.key,b.dataset.d);render();}catch(err){setMessage("승인 변경 실패: "+err.message,true);}
});
$("#filter").addEventListener("input",()=>renderList());
$("#dirInput").addEventListener("change",async e=>{try{const file=e.target.files[0];if(!file)return;dir=await readJSON(file);setMessage("원본 병원 DB 불러옴: "+file.name);init();}catch(err){setMessage("DB 불러오기 오류: "+err.message,true);}});
$("#recordsInput").addEventListener("change",async e=>{
 try{const file=e.target.files[0];if(!file)return;
  if(file.name.toLowerCase().endsWith(".xlsx"))throw new Error("원본 엑셀의 '34곳 진료정보' 시트를 CSV UTF-8로 저장해 주세요.");
  study=file.name.toLowerCase().endsWith(".csv")?parseCsv(await file.text()):await readJSON(file);
  setMessage("수집 정보 불러옴: "+file.name);init();
 }catch(err){setMessage("조사 자료 오류: "+err.message,true);}
});
$("#saveSession").addEventListener("click",()=>{
 if(!review)return; const rec=review.records.map(r=>({
 clinic_id:r.clinic_id,fields:r.fields.filter(f=>f.decision!=="pending").map(f=>({key:f.key,value:f.value,evidence_url:f.source_url,decision:f.decision}))
 })).filter(r=>r.fields.length);
 download("skinbridge-review-session.json",{schema_version:"skinbridge.clinic-review-session.v1",saved_at:new Date().toISOString(),records:rec});
});
$("#sessionInput").addEventListener("change",async e=>{
 try{if(!review)throw new Error("원본 DB와 조사 파일을 먼저 불러오세요.");
   const file=e.target.files[0];if(!file)return;const src=await readJSON(file);
   if(src.schema_version!=="skinbridge.clinic-review-session.v1"||!Array.isArray(src.records))throw new Error("검수 세션 파일 형식이 다릅니다.");
   let restored=0,skipped=0;
   for(const saved of src.records){const current=review.records.find(r=>r.clinic_id===saved.clinic_id);
     if(!current){skipped++;continue;}
     for(const old of saved.fields||[]){const f=current.fields.find(f=>f.key===old.key);
       if(!f||f.value!==old.value||f.source_url!==old.evidence_url){skipped++;continue;}
       try{setDecision(review,saved.clinic_id,old.key,old.decision);restored++;}catch{skipped++;}
     }}
   render();setMessage("검수 세션 복원: "+restored+"개 적용, "+skipped+"개 불일치/차단.");
 }catch(err){setMessage("세션 복원 오류: "+err.message,true);}
});
$("#exportApprovals").addEventListener("click",()=>{
 if(!review)return;const patch=makeApprovalExport(review);if(!patch.approved.length)return;
 download("skinbridge-approved-research-not-for-publishing.json",patch);
 setMessage("승인된 "+patch.approved.reduce((n,r)=>n+r.proposals.length,0)+"개 항목을 내보냈습니다. 운영 DB는 변경되지 않았습니다.");
});
(async()=>{try{const resp=await fetch("../../tw/data/dir.json",{cache:"no-store"});if(resp.ok){dir=await resp.json();setMessage("사이트 원본 DB를 불러왔습니다. 조사 CSV 또는 JSON 파일을 선택하세요.");}}catch{/* file:// 모드에서는 직접 선택 */}})();
