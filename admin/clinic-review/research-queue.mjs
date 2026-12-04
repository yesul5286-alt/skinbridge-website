/* Read-only followup plan for automated Skinbridge research iterations.
 * Run: node admin/clinic-review/research-queue.mjs [2026-12-02] [--json]
 * Does not search the web, write a file, alter the ledger, or publish records.
 */
import {readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {buildResearchIndex,prioritizeFollowups} from "./research-ops.mjs";
import {assessClinic} from "./research-scoring.mjs";
const here=resolve(fileURLToPath(new URL(".",import.meta.url)));
export async function generateQueue({today=new Date().toISOString().slice(0,10),baseDir=here,limit=150}={}){
 const ledger=JSON.parse(await readFile(join(baseDir,"research-ledger-v1.json"),"utf8"));
 const batches=[];
 for(const spec of ledger.batches){
   if(!/^\d{8}_(?:rows\d{4}-\d{4}|priority\d{4}(?:_partial\d{2})?)$/.test(spec.batch_id))throw new Error("안전하지 않은 배치 ID: "+spec.batch_id);
   const b=JSON.parse(await readFile(join(baseDir,"research-batches",spec.batch_id+".json"),"utf8"));
   batches.push(b);
 }
 const index=buildResearchIndex(ledger,batches);
 const assessments=batches.flatMap(b=>b.records.map(assessClinic));
 const ready=assessments.filter(a=>a.website_content_stage==="research_ready").length;
 const review=assessments.filter(a=>a.needs_manual_review).length;
 const followups=prioritizeFollowups(index,{today,limit});
 // Follow-ups happen alongside first-pass forward progress and never move the ledger cursor.
 return {
  schema_version:"skinbridge.research-queue.v1",
  generated_at:today,
  source_db_sha:ledger.source.blob_sha,
  directory_total:ledger.source.rows,
  nonpartner_total:ledger.source.nonpartner_rows,
  next_first_pass_row_index:ledger.progress.next_row_index,
  summary:{...index.stats,research_ready:ready,needs_manual_review:review},
  evidence_scores:assessments.sort((a,b)=>b.score-a.score).slice(0,50),
  priorities:{
   first_pass:"Use priority-planner.mjs (18 dermatologist-name / 8 aesthetic-name candidate / 4 plastic surgery per 30), remove all previously researched IDs; legacy next_row_index is audit-only",
   retry:"Retry unverified official homepages after >=7 days; verify official source and conflicts",
   enrich:"For verified sites, fill missing official Instagram, hours, services, or photo candidate",
   refresh:"Recheck official site after >=30 days, flag changed hours/treatments/status for approval",
   rights:"Photos are only URL candidates until commercial use permission documented",
   nonpublished:"Do not update main or production DB"
  },
  followups
 };
}
async function main(){
 const args=process.argv.slice(2);
 const date=args.find(x=>/^\d{4}-\d\d-\d\d$/.test(x))||new Date().toISOString().slice(0,10);
 const q=await generateQueue({today:date});
 if(args.includes("--json"))process.stdout.write(JSON.stringify(q,null,2)+"\n");
 else {
  const s=q.summary;
  process.stdout.write([
    "Skinbridge research overview "+date,
    "Processed "+s.recorded_unique+" / "+s.nonpartner_total,
    "Official sites "+s.official_sites+"; verified hours "+s.hours+"; services "+s.services+"; IG "+s.instagram_profiles+"; photo candidates "+s.photo_candidates,
    "Next first pass row index "+q.next_first_pass_row_index,
    "Due retry "+q.followups.retry.length+"; enrich "+q.followups.enrich.length+"; refresh "+q.followups.refresh.length+"; manual-review "+q.followups.manual_review.length,
    "Data consistency: "+(s.consistency_ok?"PASS":"CHECK")
  ].join("\n")+"\n");
 }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))main().catch(e=>{process.stderr.write(String(e.message||e)+"\n");process.exitCode=1});
