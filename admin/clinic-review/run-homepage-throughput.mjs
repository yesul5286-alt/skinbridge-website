/*
 * Bulk homepage candidate discovery + conservative identity verification.
 * A single Overpass query screens the pending 1000-clinic cohort.
 * This writes one research artifact, NEVER updates the completion ledger.
 * Usage: node admin/clinic-review/run-homepage-throughput.mjs
 *   --output /tmp/skinbridge-homepage-verify.json --verify-limit 100
 *
 * For local test: --osm-file some-osm-fixture.json
 */
import {readFile,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {gitBlobSha} from "./research-continuation.mjs";
import {matchOsmCandidates,OSM_QUERY,OSM_ATTRIBUTION} from "./homepage-candidate-source.mjs";
import {verifyDiscoveredClinics} from "./homepage-evidence.mjs";
import {fetchHiraSeoul,matchHiraWebsites,HIRA_ATTRIBUTION} from "./homepage-hira-source.mjs";

const repoRoot=resolve(fileURLToPath(new URL("../..",import.meta.url)));
const load=async p=>JSON.parse(await readFile(join(repoRoot,p),"utf8"));
export function pendingCohort(directory,ledger,batches,cohort){
 const col=Object.fromEntries(directory.cols.map((x,i)=>[x,i]));
 const byId=new Map(directory.rows.map((row,i)=>[row[col.id],{row,i}]));
 const done=new Set();
 for(const b of batches){
  if(b.source_db_sha!==ledger.source.blob_sha)throw Error("SOURCE_SHA_MISMATCH_BATCH");
  for(const r of b.records){
   if(done.has(r.clinic_id))throw Error("COMPLETED_ID_DUPLICATE");
   done.add(r.clinic_id);
  }
 }
 if(done.size!==ledger.progress.nonpartner_processed||
    ledger.source.nonpartner_rows-done.size!==ledger.progress.nonpartner_remaining)
  throw Error("LEDGER_COUNTER_MISMATCH");
 if(cohort.source_db_sha!==ledger.source.blob_sha||
    cohort.targets.length!==1000||new Set(cohort.targets.map(x=>x.clinic_id)).size!==1000)
  throw Error("COHORT_INTEGRITY_FAILURE");
 const pending=[];
 for(const t of cohort.targets){
  const orig=byId.get(t.clinic_id);
  if(!orig||orig.i!==t.row_index||orig.row[col.partner])throw Error("COHORT_ID_PARTNER_MISMATCH");
  if(!done.has(t.clinic_id))pending.push(t);
 }
 return {done_count:1000-pending.length,pending,done};
}
export async function queryOsm({request=fetch,timeoutMs=90000}={}){
 // One well-scoped query, no repeated per-clinic extraction.
 const endpoint="https://overpass-api.de/api/interpreter";
 const res=await request(endpoint,{method:"POST",headers:{
  "User-Agent":"SkinbridgeClinicResearch/1.0 (research metadata only)",
  "Content-Type":"application/x-www-form-urlencoded",
  Accept:"application/json"
 },body:new URLSearchParams({data:OSM_QUERY}),signal:AbortSignal.timeout(timeoutMs)});
 if(!res.ok)throw Error("OVERPASS_UNAVAILABLE_HTTP_"+res.status);
 const raw=await res.text();
 if(raw.length>18000000)throw Error("OVERPASS_DATA_TOO_LARGE");
 const json=JSON.parse(raw);
 if(!Array.isArray(json.elements))throw Error("OVERPASS_NOT_JSON_ELEMENTS");
 return json;
}
export async function buildThroughputReport({directory,sourceSha,ledger,batches,cohort,osm=null,hira=null,
  verifyLimit=100,concurrency=4,request=fetch,dns}={}){
 if(sourceSha!==ledger.source.blob_sha)throw Error("SOURCE_SHA_CHANGED");
 const {done_count,pending}=pendingCohort(directory,ledger,batches,cohort);
 const scopeIds=pending.map(t=>t.clinic_id);
 const previously=new Set(batches.flatMap(b=>b.records.map(r=>r.clinic_id)));
 if(!osm&&!hira)throw Error("NO_DISCOVERY_SOURCE");
 const candidates=hira?
   matchHiraWebsites(directory,hira,previously,{scopeIds,maxPerClinic:2}):
   matchOsmCandidates(directory,osm,previously,{scopeIds,maxPerClinic:2});
 const verified=await verifyDiscoveredClinics(candidates.matches,{concurrency,limit:verifyLimit,request,dns,delayMs:750});
 return {
  schema_version:"skinbridge.homepage-throughput-review.v1",
  generated_at:new Date().toISOString(),source_directory_sha:sourceSha,
  cohort:{total:1000,previously_committed:done_count,pending:pending.length},
  summary:{source_provider:hira?"HIRA":"OSM",source_rows:candidates.source_element_count,candidate_matched_clinics:candidates.matched_clinics,
   directly_checked_clinics:verified.length,directly_confirmed:verified.filter(x=>x.status==="verified_direct").length,
   unverified_or_blocked:verified.filter(x=>x.status!=="verified_direct").length,
   candidates_without_direct_check:Math.max(0,candidates.matched_clinics-verified.length),
   first_pass_ledger_progress_added:0},
  policy:{dataset_attribution:candidates.attribution,not_from_search_snippets:true,
   no_image_download:true,no_automatic_publication:true,no_unverified_completion_count:true,
   manual_review_required_before_ledger_commit:true,robots_and_dns_check:true},
  verified_site_attempts:verified,
  discovered_candidates:candidates.matches.map(x=>({
   clinic_id:x.clinic_id,clinic_name:x.clinic_name,row_index:x.row_index,
   candidate_urls:x.candidates.map(c=>({url:c.candidate_url,source_url:c.source_url,distance_m:c.distance_m??null,
     name_match:c.name_match,phone_match:c.phone_match,road_match:c.road_match??null,status:"unverified_candidate"}))
  }))
 };
}
function getOptions(argv){
 const o={};
 for(let i=0;i<argv.length;i++){
  if(!argv[i].startsWith("--")||!argv[i+1]||argv[i+1].startsWith("--"))throw Error("Bad CLI arguments");
  o[argv[i].slice(2)]=argv[++i];
 }
 const n=(name,fallback,max)=>{const v=o[name]==null?fallback:Number(o[name]);if(!Number.isInteger(v)||v<1||v>max)throw Error("Invalid "+name);return v;};
 return {osmFile:o["osm-file"],hiraFile:o["hira-file"],source:o.source||"hira",output:o.output||"/tmp/skinbridge-homepage-throughput.json",
  verifyLimit:n("verify-limit",120,1000),concurrency:n("concurrency",4,6)};
}
async function main(){
 const opts=getOptions(process.argv.slice(2));
 const output=resolve(opts.output);
 if(output.startsWith(join(repoRoot,"tw"))||output.endsWith("/research-ledger-v1.json")||
   output.endsWith("/dir.json"))throw Error("No production/source overwrite");
 const dirBytes=await readFile(join(repoRoot,"tw/data/dir.json"));
 const directory=JSON.parse(dirBytes.toString("utf8")),sourceSha=gitBlobSha(dirBytes);
 const ledger=await load("admin/clinic-review/research-ledger-v1.json");
 const batches=await Promise.all(ledger.batches.map(b=>load(b.path)));
 const cohort=await load("admin/clinic-review/research-cohort-1000-20261202.json");
 const {pending}=pendingCohort(directory,ledger,batches,cohort);
 if(!pending.length){
  const report={status:"COHORT_ALREADY_COMPLETE",summary:{pending:0}};
  await writeFile(output,JSON.stringify(report,null,2)+"\n");
  process.stdout.write(JSON.stringify(report.summary)+"\n");return;
 }
 let osm=null,hira=null;
 try{
  if(opts.hiraFile)hira=JSON.parse(await readFile(resolve(opts.hiraFile),"utf8"));
  else if(process.env.HIRA_SERVICE_KEY)hira=await fetchHiraSeoul({serviceKey:process.env.HIRA_SERVICE_KEY});
  else if(opts.osmFile)osm=JSON.parse(await readFile(resolve(opts.osmFile),"utf8"));
  else if(opts.source==="osm")osm=await queryOsm();
  else throw Error("HIRA_SERVICE_KEY_NOT_CONFIGURED; explicitly select --source osm only for one-off fallback");
 }
 catch(e){
  const report={schema_version:"skinbridge.homepage-throughput-review.v1",
   status:"BLOCKED_OPEN_DATA_SOURCE",error:String(e.message||e),
   cohort_pending:pending.length,ledger_unchanged:true,generated_at:new Date().toISOString()};
  await writeFile(output,JSON.stringify(report,null,2)+"\n");
  process.stderr.write(report.error+"\n");process.exitCode=2;return;
 }
 const report=await buildThroughputReport({directory,sourceSha,ledger,batches,cohort,osm,hira,
  verifyLimit:opts.verifyLimit,concurrency:opts.concurrency});
 report.status="STAGING_REVIEW_ONLY";
 await writeFile(output,JSON.stringify(report,null,2)+"\n","utf8");
 process.stdout.write(JSON.stringify({output,status:report.status,summary:report.summary})+"\n");
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 main().catch(e=>{process.stderr.write("HOMEPAGE_THROUGHPUT_STOP: "+(e.message||e)+"\n");process.exitCode=1;});
}
