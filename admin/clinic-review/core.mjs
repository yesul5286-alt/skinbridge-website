/* Skinbridge clinic research review - pure logic. No site writes. */
export const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const IMPORT_VERSION = "skinbridge.clinic-research.v1";
export const EXPORT_VERSION = "skinbridge.clinic-review-approval.v1";
const BLANK = v => v == null ? "" : String(v).trim();

export function safeHttpUrl(value) {
  try { const u = new URL(BLANK(value)); return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password ? u.href : ""; }
  catch { return ""; }
}
export function canonicalName(v) {
  return BLANK(v).normalize("NFKC")
    .replace(/[\u00b7·].+$/u, "")
    .replace(/\s*\((?:[^()]*(?:점|본점|지점|도곡|잠원))\)\s*$/u, "")
    .replace(/\s+/g, "").toLowerCase();
}
const normNumber = s => BLANK(s).replace(/\D/g, "");
function normalizePhoto(p) {
  p=p && typeof p==="object" ? p : {};
  return {
    candidate_url:safeHttpUrl(p.candidate_url),
    source_page_url:safeHttpUrl(p.source_page_url),
    photo_type:BLANK(p.photo_type),
    rights_status:BLANK(p.rights_status)||"unverified",
    permission_evidence_url:safeHttpUrl(p.permission_evidence_url),
    selection_status:BLANK(p.selection_status)||"not_found",
    note:BLANK(p.note)
  };
}

export function parseCsv(text) {
  const result=[]; let row=[],value="",quoted=false;
  text=String(text||"").replace(/^\uFEFF/,"");
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted) { if(c==='"'&&text[i+1]==='"'){value+='"';i++;} else if(c==='"')quoted=false;else value+=c; }
    else if(c==='"'&&value==="")quoted=true;
    else if(c===","){row.push(value);value="";}
    else if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;row.push(value);value="";if(row.some(x=>x!==""))result.push(row);row=[];}
    else value+=c;
  }
  if(quoted)throw new Error("CSV 따옴표가 닫히지 않았습니다.");
  row.push(value); if(row.some(x=>x!==""))result.push(row);
  if(result.length<2)throw new Error("헤더와 최소 한 줄의 병원 자료가 필요합니다.");
  const head=result.shift().map(BLANK);
  if(!head.includes("DB ID")||!head.includes("병원명·지점"))throw new Error("34곳 진료정보 시트의 CSV 파일을 선택하세요. 필수: DB ID, 병원명·지점.");
  return result.map(r=>Object.fromEntries(head.map((h,i)=>[h,BLANK(r[i])]))); 
}
export function normalizeRecords(input) {
  let rows;
  if(Array.isArray(input)) rows=input;
  else if(input && input.schema_version===IMPORT_VERSION && Array.isArray(input.records))rows=input.records;
  else throw new Error("지원되는 조사 JSON/CSV 형식이 아닙니다.");
  if(rows.length>10000)throw new Error("최대 10,000개 자료만 검토할 수 있습니다.");
  return rows.map((r,i)=>{
    if(r&&r.clinic_id&&r.fields) return {
      clinic_id:BLANK(r.clinic_id),clinic_name:BLANK(r.clinic_name),region:BLANK(r.region),
      source_date:BLANK(r.source_date), notes:BLANK(r.notes),
      website_status:BLANK(r.website_status),
      photo:normalizePhoto(r.representative_photo||r.photo),
      fields:r.fields.filter(f=>f&&typeof f.key==="string").map(f=>({
        key:BLANK(f.key),label:BLANK(f.label),value:BLANK(f.value),source_url:safeHttpUrl(f.source_url),origin:BLANK(f.origin),evidence_grade:BLANK(f.evidence_grade)
      }))
    };
    const get=k=>BLANK(r[k]); const id=get("DB ID")||get("clinic_id");
    const name=get("병원명·지점")||get("clinic_name");
    const ws=get("공식 홈페이지")||get("website");
    const servicesSource=get("시술 정보 출처 URL");
    const hoursSource=get("운영시간 출처 URL");
    const grade=get("시술 정보 등급");
    const hs=get("운영시간 검증 상태");
    const explicitStatus=get("홈페이지 판정")||get("홈페이지 검증 상태");
    // Legacy 34-clinic CSV was gathered from original clinic site pages; a
    // recognized official page verification grade is needed if no status column exists.
    const websiteStatus=explicitStatus||(
      ws&&((/지점 공식|공식 지점/.test(grade+" "+hs))&&!/과거 행사|네트워크 공통/.test(grade))?
        "official_site_checked":"unverified");
    const fields=[];
    const add=(key,label,value,source,origin,ev)=>{
      if(BLANK(value))fields.push({key,label,value:BLANK(value),source_url:safeHttpUrl(source),origin:BLANK(origin),evidence_grade:BLANK(ev)});
    };
    add("website","공식 홈페이지",ws,ws,"홈페이지","공식 사이트 확인");
    add("service_categories","공개 진료 분류",get("공개 진료 분류")||get("시술 분류"),servicesSource,"공식 시술 안내",grade);
    add("service_examples","공개 시술/장비",get("공개 시술/장비 예시")||get("시술·장비 예시"),servicesSource,"공식 시술 안내",grade);
    DAY_KEYS.forEach((d,j)=>add("hours."+d,DAYS[j]+" 진료시간",get(DAYS[j]),hoursSource,"공식 진료시간",hs));
    add("lunch","점심시간",get("점심시간"),hoursSource,"공식 진료시간",hs);
    add("hours_exception","공휴일·접수 예외",get("공휴일·예외·접수 관련")||get("예외·접수 안내"),hoursSource,"진료시간 안내",hs);
    const photo=normalizePhoto({
      candidate_url:get("대표사진 후보 URL"),
      source_page_url:get("대표사진 출처 페이지"),
      photo_type:get("대표사진 종류"),
      rights_status:get("대표사진 사용권 상태"),
      permission_evidence_url:get("사용허가 증빙 URL"),
      selection_status:get("대표사진 조사 상태"),
      note:get("대표사진 메모")
    });
    return {clinic_id:id,clinic_name:name,region:get("지역"),source_date:get("정보 수집일"),notes:get("오류·재확인 메모"),website_status:websiteStatus,fields,photo};
  });
}
export function indexDirectory(dir) {
  if(!dir||!Array.isArray(dir.cols)||!Array.isArray(dir.rows))throw new Error("Skinbridge tw/data/dir.json 형식이 아닙니다.");
  const idx=Object.fromEntries(dir.cols.map((k,i)=>[k,i]));
  if(!["id","name","partner","hours","lunch","tel","addr"].every(k=>k in idx))throw new Error("필수 DB 열이 누락됐습니다.");
  const map=new Map();
  for(const row of dir.rows) {
    const id=BLANK(row[idx.id]);
    if(!id||map.has(id)) throw new Error("원본 DB ID가 비었거나 중복입니다: "+id);
    map.set(id,{
      id,name:BLANK(row[idx.name]),partner:BLANK(row[idx.partner]),tel:BLANK(row[idx.tel]),
      address:BLANK(row[idx.addr]),hours:Array.isArray(row[idx.hours])?row[idx.hours]:null,
      lunch:BLANK(row[idx.lunch]),raw:row
    });
  }
  return {count:map.size,db:map,columns:idx};
}
export function buildReview(dir, input) {
  const directory=indexDirectory(dir); const rows=normalizeRecords(input);
  const frequency=new Map();
  for(const r of rows) frequency.set(r.clinic_id,(frequency.get(r.clinic_id)||0)+1);
  const records=rows.map((r,i)=>{
    const clinic=directory.db.get(r.clinic_id);
    let match_status="matched",reason="";
    if(!r.clinic_id){match_status="blocked";reason="병원 ID 없음";}
    else if((frequency.get(r.clinic_id)||0)>1){match_status="blocked";reason="입력 파일 내 중복 ID";}
    else if(!clinic){match_status="blocked";reason="DB에 존재하지 않는 ID";}
    else if(clinic.partner){match_status="blocked";reason="제휴 표시된 병원 — 비제휴 데이터 자동 검수 제외";}
    else if(!r.clinic_name||canonicalName(r.clinic_name)!==canonicalName(clinic.name)){
      match_status="blocked";reason="DB 병원명과 조사 병원명이 일치하지 않음";
    }
    const websiteField=r.fields.find(f=>f.key==="website");
    const officialSite=websiteField&&safeHttpUrl(websiteField.value);
    const officialHost=officialSite?new URL(officialSite).hostname.toLowerCase().replace(/^www\./,""):"";
    const officialVerified=r.website_status==="official_site_checked";
    const inputFields=[...r.fields];
    if(r.photo?.candidate_url)inputFields.push({
      key:"representative_photo",
      label:"대표사진 후보 1장",
      value:r.photo.candidate_url,
      source_url:r.photo.source_page_url,
      origin:"병원 공식 홈페이지",
      evidence_grade:"공식 사이트 이미지 후보 (상업 사용권 별도)",
      photo_type:r.photo.photo_type,
      rights_status:r.photo.rights_status,
      permission_evidence_url:r.photo.permission_evidence_url
    });
    const fields=inputFields.map(f=>{
      const unsafeGrade=/네트워크 공통|과거 행사|오래됨|미확인/.test(f.evidence_grade);
      // A web/hira/third-party directory timestamp is NOT an original official-site citation.
      const sourceHost=f.source_url?new URL(f.source_url).hostname.toLowerCase().replace(/^www\./,""):"";
      const officialSource=Boolean(officialHost&&sourceHost&&(sourceHost===officialHost||sourceHost.endsWith("."+officialHost)));
      const isHours=f.key.startsWith("hours.")||f.key==="lunch"||f.key==="hours_exception";
      const existing=isHours && f.key.startsWith("hours.") ? (
        clinic?.hours?.[DAY_KEYS.indexOf(f.key.slice(6))]??""
      ): f.key==="lunch" ? clinic?.lunch??"":"";
      const validField = ["website","service_categories","service_examples","lunch","hours_exception","representative_photo",...DAY_KEYS.map(d=>"hours."+d)].includes(f.key);
      const photoField=f.key==="representative_photo";
      const noPhotoRights=photoField && !(f.rights_status==="permission_documented"&&f.permission_evidence_url);
      const blocked=!validField||!f.value||!f.source_url||unsafeGrade||!officialVerified||!officialSource||noPhotoRights;
      const fieldReason=!validField?"지원하지 않는 필드":!f.source_url?"검증 URL 없음":
        !officialVerified?"공식 홈페이지 확인 전":!officialSource?"공식 홈페이지 도메인과 출처 불일치":
        noPhotoRights?"사진의 상업적 이용 허가·증빙이 없음":
        unsafeGrade?"지점 확인/최신성 부족":"";
      return {...f,existing:BLANK(existing),reviewable:!blocked,reason:fieldReason,decision:"pending"};
    });
    return {...r,index:i,clinic,match_status,reason,fields};
  });
  return {directory_count:directory.count,review_count:records.length,records};
}
export function setDecision(review, clinicId, fieldKey, decision) {
  if(!["approved","rejected","pending"].includes(decision))throw new Error("잘못된 검수 상태");
  const row=review.records.find(r=>r.clinic_id===clinicId);
  if(!row)throw new Error("병원 없음");
  const field=row.fields.find(f=>f.key===fieldKey);
  if(!field)throw new Error("필드 없음");
  if(decision==="approved"&&(row.match_status!=="matched"||!field.reviewable))throw new Error("미검증·차단 항목은 승인 불가");
  field.decision=decision;
  return field;
}
export function makeApprovalExport(review) {
  const approved=[];
  for(const row of review.records) {
    if(row.match_status!=="matched")continue;
    const fields=row.fields.filter(f=>f.decision==="approved"&&f.reviewable);
    if(!fields.length)continue;
    approved.push({
      clinic_id:row.clinic_id,clinic_name:row.clinic.name,
      proposals:fields.map(f=>({key:f.key,value:f.value,previous_value:f.existing||null,
        evidence_url:f.source_url,origin:f.origin,evidence_grade:f.evidence_grade,observed_at:row.source_date||null,
        ...(f.key==="representative_photo"?{photo_type:f.photo_type,rights_status:f.rights_status,permission_evidence_url:f.permission_evidence_url}:{})}))
    });
  }
  return {schema_version:EXPORT_VERSION,generated_at:new Date().toISOString(),
    source:"manual review; NOT production patch; never auto-publish",
    base_db_clinic_count:review.directory_count,approved};
}
export function reviewStats(review) {
  const s={records:review.records.length,matched:0,blocked:0,fields:0,approved:0,rejected:0,pending:0,unreviewable:0};
  for(const r of review.records){if(r.match_status==="matched")s.matched++;else s.blocked++;
    for(const f of r.fields){s.fields++; if(!f.reviewable||r.match_status!=="matched")s.unreviewable++;
      else if(f.decision==="approved")s.approved++;else if(f.decision==="rejected")s.rejected++;else s.pending++;}}
  return s;
}
