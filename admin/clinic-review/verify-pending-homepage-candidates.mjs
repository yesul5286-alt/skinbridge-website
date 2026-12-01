/*
 * Follow-up ONLY: validate the 146 official-page candidates NOT checked in
 * the first HIRA 120-site pass. Skip clinics already verified by committed
 * research batches. No new web search; no research-ledger mutation.
 */
import {readFile,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {verifyDiscoveredClinics} from "./homepage-evidence.mjs";
import {gitBlobSha} from "./research-continuation.mjs";

const root=resolve(fileURLToPath(new URL("../..",import.meta.url)));
export const SOURCE_REPORT="admin/clinic-review/homepage-scout-results/hira-1000-20261202.json";
export const FOLLOWUP_REPORT="admin/clinic-review/homepage-scout-results/hira-1000-20261202-followup-146.json";
const stop=msg=>{throw Error("HIRA_FOLLOWUP_INTEGRITY_STOP: "+msg);};
export function planUnattemptedCandidates({snapshot,directory,sourceSha,ledger,batches}){
 if(snapshot?.schema_version!=="skinbridge.homepage-throughput-review.v1"||
    snapshot.summary?.source_provider!=="HIRA"||
    snapshot.source_directory_sha!==sourceSha||
    ledger?.source?.blob_sha!==sourceSha)stop("source snapshot or original database SHA mismatch");
 if(!Array.isArray(snapshot.discovered_candidates)||!Array.isArray(snapshot.verified_site_attempts)||
    snapshot.discovered_candidates.length!==snapshot.summary.candidate_matched_clinics||
    snapshot.verified_site_attempts.length!==snapshot.summary.directly_checked_clinics)
    stop("incomplete original HIRA source report");
 if(!Array.isArray(directory?.cols)||!Array.isArray(directory?.rows))stop("invalid directory");
 if(!Array.isArray(ledger.batches)||ledger.batches.length!==batches.length)stop("missing current research batches");
 const cols=Object.fromEntries(directory.cols.map((x,i)=>[x,i]));
 for(const key of ["id","name","partner","tel","addr"])if(!(key in cols))stop("required field "+key+" missing");
 const originals=new Map(directory.rows.map((r,i)=>[r[cols.id],{row:r,index:i}]));
 const chosen=new Set(),previouslyAttempted=new Set();
 for(const r of snapshot.discovered_candidates){
   if(!r.clinic_id||chosen.has(r.clinic_id))stop("duplicate or blank candidate ID");
   chosen.add(r.clinic_id);
   const o=originals.get(r.clinic_id);
   if(!o||o.index!==r.row_index||o.row[cols.name]!==r.clinic_name||o.row[cols.partner])
      stop("candidate clinic source identity mismatch: "+r.clinic_id);
   if(!Array.isArray(r.candidate_urls)||r.candidate_urls.length===0)stop("candidate with no URL");
   for(const c of r.candidate_urls){
     if(c.source_url!=="https://www.data.go.kr/data/15001698/openapi.do")
       stop("candidate provenance is not HIRA");
     if(!/^https?:\/\/[^ ]+/i.test(c.url||""))stop("unsafe candidate URL");
   }
 }
 for(const v of snapshot.verified_site_attempts){
   if(!chosen.has(v.clinic_id)||previouslyAttempted.has(v.clinic_id))
     stop("original verification ID not in candidates or duplicated");
   previouslyAttempted.add(v.clinic_id);
 }
 const unattempted=snapshot.discovered_candidates.filter(x=>!previouslyAttempted.has(x.clinic_id));
 if(unattempted.length!==snapshot.summary.candidates_without_direct_check)
   stop("HIRA 146-unattempted checkpoint does not balance");
 const earlier=new Set(),alreadyVerified=new Map();
 for(let i=0;i<batches.length;i++){
   const b=batches[i],m=ledger.batches[i];
   if(b.batch_id!==m.batch_id||b.source_db_sha!==sourceSha||!Array.isArray(b.records))stop("current ledger batch inconsistency");
   for(const r of b.records){
     if(earlier.has(r.clinic_id))stop("duplicate first-pass research ID");
     earlier.add(r.clinic_id);
     const site=r.official_homepage||{};
     if(String(site.status||"").startsWith("verified")&&site.url&&site.evidence_url)
       alreadyVerified.set(r.clinic_id,{research_batch_id:b.batch_id,verified_url:site.url,verification_status:site.status});
   }
 }
 if(earlier.size!==ledger.progress.nonpartner_processed||
    ledger.source.nonpartner_rows-earlier.size!==ledger.progress.nonpartner_remaining)
    stop("current ledger count does not reconcile");
 const skipped=unattempted.filter(x=>alreadyVerified.has(x.clinic_id)).map(x=>({
  clinic_id:x.clinic_id,clinic_name:x.clinic_name,row_index:x.row_index,
  reason:"already_official_site_verified_in_research_ledger",
  ...alreadyVerified.get(x.clinic_id)
 }));
 const pending=unattempted.filter(x=>!alreadyVerified.has(x.clinic_id)).map(x=>{
  const r=originals.get(x.clinic_id).row;
  return {clinic_id:x.clinic_id,clinic_name:x.clinic_name,row_index:x.row_index,
   db_phone:r[cols.tel],db_address:r[cols.addr],
   candidates:x.candidate_urls.map(c=>({
     candidate_url:c.url,source_url:c.source_url,source_system:"HIRA"
   }))};
 });
 return {
   original_candidates:chosen.size,original_attempted:previouslyAttempted.size,
   initially_unattempted:unattempted.length,
   skipped_already_verified:skipped,
   pending,source_directory_sha:sourceSha
 };
}
export async function followUpVerify({snapshot,directory,sourceSha,ledger,batches,
  verifyLimit=200,concurrency=4,request,dns,delayMs=750}={}){
 const plan=planUnattemptedCandidates({snapshot,directory,sourceSha,ledger,batches});
 if(!Number.isInteger(verifyLimit)||verifyLimit<1||verifyLimit>500)throw Error("invalid verifyLimit");
 const attemptCount=Math.min(verifyLimit,plan.pending.length);
 const fresh=plan.pending.length?
   await verifyDiscoveredClinics(plan.pending,{limit:verifyLimit,concurrency,request,dns,delayMs}):[];
 if(fresh.length!==attemptCount)stop("incomplete direct verification attempt count");
 const ok=fresh.filter(x=>x.status==="verified_direct").length;
 return {
  schema_version:"skinbridge.hira-homepage-followup.v1",generated_at:new Date().toISOString(),
  source_file:SOURCE_REPORT,source_directory_sha:sourceSha,
  status:"STAGING_REVIEW_ONLY",source_provider:"HIRA",
  summary:{
    original_candidate_clinics:plan.original_candidates,
    originally_directly_checked:plan.original_attempted,
    originally_unattempted:plan.initially_unattempted,
    skipped_already_verified_in_ledger:plan.skipped_already_verified.length,
    new_direct_checks:fresh.length,new_directly_confirmed:ok,
    new_unverified_or_blocked:fresh.length-ok,
    still_not_checked:plan.pending.length-fresh.length,
    first_pass_ledger_progress_added:0
  },
  already_verified_in_ledger:plan.skipped_already_verified,
  direct_check_results:fresh,
  policy:{
    candidate_source:"HIRA website URL snapshot 2026-11-13",
    this_result_is_not_first_pass_completion:true,
    no_clinic_db_or_ledger_write:true,
    no_medical_specialty_or_booking_authorization:true,
    no_photo_copying:true,
    no_unsupported_official_verification:true,
    site_identity_evidence_required:true
  }
 };
}
async function main(){
 let limit=200,concurrency=4,output=FOLLOWUP_REPORT;
 const a=process.argv.slice(2);
 for(let i=0;i<a.length;i+=2){
  const k=a[i],v=a[i+1];if(!v)throw Error("missing CLI argument");
  if(k==="--verify-limit")limit=Number(v);
  else if(k==="--concurrency")concurrency=Number(v);
  else if(k==="--output")output=v;
  else throw Error("unsupported CLI argument "+k);
 }
 if(output.startsWith("/"))throw Error("absolute output paths are not allowed");
 const resultPath=resolve(root,output);
 if(!resultPath.startsWith(resolve(root,"admin/clinic-review/homepage-scout-results")+"/"))
   throw Error("only research report output path is allowed");
 const dirData=await readFile(join(root,"tw/data/dir.json"));
 const sourceSha=gitBlobSha(dirData);
 const directory=JSON.parse(dirData.toString("utf8"));
 const snapshot=JSON.parse(await readFile(join(root,SOURCE_REPORT),"utf8"));
 const ledger=JSON.parse(await readFile(join(root,"admin/clinic-review/research-ledger-v1.json"),"utf8"));
 const batches=await Promise.all(ledger.batches.map(b=>
  readFile(join(root,b.path),"utf8").then(JSON.parse)));
 const report=await followUpVerify({snapshot,directory,sourceSha,ledger,batches,
  verifyLimit:limit,concurrency});
 await writeFile(resultPath,JSON.stringify(report,null,2)+"\n","utf8");
 process.stdout.write(JSON.stringify({output,status:report.status,summary:report.summary})+"\n");
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 main().catch(e=>{process.stderr.write(String(e.message||e)+"\n");process.exitCode=1;});
}
