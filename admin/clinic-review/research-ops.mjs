/* Skinbridge read-only research progress and follow-up scheduler. No web or DB writes. */
export const SITE_VERIFIED=s=>String(s||"").startsWith("verified");
export const NORMAL_DATE=d=>/^\d{4}-\d\d-\d\d$/.test(String(d||""))?d:null;
const MS_DAY=86400000;
const isoDay=d=>new Date(d).toISOString().slice(0,10);
const daysSince=(from,today)=>{
 const fromDate=NORMAL_DATE(from);const toDate=NORMAL_DATE(today);
 if(!fromDate||!toDate)return null;
 return Math.floor((Date.parse(toDate+"T00:00:00Z")-Date.parse(fromDate+"T00:00:00Z"))/MS_DAY);
};
function lastCheck(r,batch){return NORMAL_DATE(r.last_checked_at?.slice?.(0,10))||NORMAL_DATE(r.collected_at?.slice?.(0,10))||NORMAL_DATE(batch.collected_at?.slice?.(0,10));}
function clinicView(r,b){
 const website=r.official_homepage||{},ig=r.instagram||{},h=r.hours||{},s=r.services||{},p=r.representative_photo||{};
 const isVerified=SITE_VERIFIED(website.status)&&Boolean(website.url);
 return {
   clinic_id:r.clinic_id,clinic_name:r.clinic_name,row_index:r.row_index,
   district:r.db_reference?.district_zh||"",batch_id:b.batch_id,checked_at:lastCheck(r,b),
   website_verified:isVerified,website_url:isVerified?website.url:null,
   website_status:website.status||"not_verified",website_candidate:website.candidate_url||null,
   instagram_verified:Boolean(ig.account_url)&&String(ig.status||"").startsWith("verified"),
   hours_verified:h.status==="official_site_listed",
   services_verified:s.status==="official_site_listed",
   photo_candidate:Boolean(p.candidate_url),photo_approved:p.rights_status==="permission_documented"&&Boolean(p.permission_evidence_url),
   warnings:r.warnings||[]
 };
}
export function buildResearchIndex(ledger,batches){
 if(ledger?.schema_version!=="skinbridge.clinic-research-ledger.v1")
   throw new Error("잘못된 조사 원장 형식");
 if(!Array.isArray(batches))throw new Error("배치 파일이 없습니다");
 const expected=new Set((ledger.batches||[]).map(x=>x.batch_id));
 if(batches.length!==expected.size||new Set(batches.map(x=>x.batch_id)).size!==expected.size)
   throw new Error("배치 일부가 누락·중복되었습니다. 원장 진행률을 검증할 수 없습니다.");
 const map=new Map(),issues=[];
 for(const b of batches){
   if(!expected.has(b.batch_id))throw new Error("원장에 없는 배치: "+b.batch_id);
   if(b.source_db_sha!==ledger.source.blob_sha)throw new Error("원본 DB 변경: "+b.batch_id);
   if(!Array.isArray(b.records))throw new Error("배치 레코드 없음: "+b.batch_id);
   for(const r of b.records){
     if(!r.clinic_id)throw new Error("빈 병원 ID: "+b.batch_id);
     if(map.has(r.clinic_id)){issues.push({clinic_id:r.clinic_id,issue:"중복 기록",batch_id:b.batch_id});continue;}
     map.set(r.clinic_id,clinicView(r,b));
   }
 }
 const list=[...map.values()].sort((a,b)=>a.row_index-b.row_index);
 const total=ledger.source.nonpartner_rows??0;
 const stats={
  nonpartner_total:total,recorded_unique:list.length,
  processed_reported:ledger.progress.nonpartner_processed,
  remaining_reported:ledger.progress.nonpartner_remaining,
  official_sites:list.filter(x=>x.website_verified).length,
  instagram_profiles:list.filter(x=>x.instagram_verified).length,
  hours:list.filter(x=>x.hours_verified).length,
  services:list.filter(x=>x.services_verified).length,
  photo_candidates:list.filter(x=>x.photo_candidate).length,
  photo_approved:list.filter(x=>x.photo_approved).length,
  conflicts:list.filter(x=>x.warnings.length).length,
  unverified_homepages:list.filter(x=>!x.website_verified).length,
  next_row_index:ledger.progress.next_row_index,completed:Boolean(ledger.progress.completed),
  source_db_sha:ledger.source.blob_sha,
  batch_count:batches.length,
  progress_pct:total?Math.round(list.length/total*10000)/100:0,
  consistency_ok:list.length===ledger.progress.nonpartner_processed
    &&total-list.length===ledger.progress.nonpartner_remaining
    &&issues.length===0
 };
 return {list,stats,issues};
}
export function prioritizeFollowups(index,{today=new Date().toISOString().slice(0,10),
    retryAfterDays=7,refreshAfterDays=30,limit=200}={}){
 if(!NORMAL_DATE(today))throw new Error("오늘 날짜(YYYY-MM-DD)가 올바르지 않음");
 const ret={retry:[],refresh:[],manual_review:[],enrich:[]};
 for(const r of index.list){
   const age=daysSince(r.checked_at,today);
   const reason=[];
   if(r.warnings.length)ret.manual_review.push({...r,reason:r.warnings.join(" / ")});
   if(!r.website_verified){
     if(age===null||age>=retryAfterDays){
       ret.retry.push({...r,reason:r.website_candidate?"공식 URL 후보 검증 필요":"공식 홈페이지 재검색",age_days:age});
     }
     continue;
   }
   if(!r.instagram_verified||!r.photo_candidate||!r.hours_verified||!r.services_verified){
     ret.enrich.push({...r,reason:[
       !r.instagram_verified?"공식 IG 링크 미확인":"",
       !r.photo_candidate?"사진 후보 없음":"",
       !r.hours_verified?"공식 운영시간 없음":"",
       !r.services_verified?"진료 항목 미확인":""
     ].filter(Boolean).join(" · ")});
   }
   if(age===null||age>=refreshAfterDays)
     ret.refresh.push({...r,reason:"공식 홈페이지 정보 재확인",age_days:age});
 }
 // No phantom work: a queue is a task recommendation, not a completed website fetch.
 for(const k of Object.keys(ret))ret[k]=ret[k].slice(0,Math.max(1,limit));
 return ret;
}
