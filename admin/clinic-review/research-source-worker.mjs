/* Research-branch-only, resumable HIRA candidate checks. No production writes.
 * No match in a URL-only registry subset is NOT a completed research attempt.
 * Each batch has two ordered local commits; both are pushed together by Git CAS.
 */
import {readFileSync,writeFileSync,existsSync,readdirSync} from "node:fs";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {lookup} from "node:dns/promises";
import {request as http} from "node:http";
import {request as https} from "node:https";
import {evaluateContinuation,loadContinuation} from "./research-continuation.mjs";
import {buildResearchIndex} from "./research-ops.mjs";
import {matchHiraWebsites,HIRA_ATTRIBUTION} from "./homepage-hira-source.mjs";
import {verifyDiscoveredClinics,publicAddress} from "./homepage-evidence.mjs";

const ROOT=resolve(fileURLToPath(new URL("../..",import.meta.url)));
const BASE="admin/clinic-review/";
const BRANCH="feature/nonpartner-clinic-review-pilot";
const LEDGER=BASE+"research-ledger-v1.json";
const SNAPSHOT=BASE+"hira-seoul-hospurl-20261113.json";
const COHORT=BASE+"research-cohort-1000-20261202.json";
const json=(root,p)=>JSON.parse(readFileSync(join(root,p),"utf8"));
const stamp=()=>new Date().toISOString();
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const write=(root,p,obj)=>writeFileSync(join(root,p),JSON.stringify(obj,null,2)+"\n",{flag:"wx"});
const git=(root,args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();

export function selectSources(snapshot,cohort,hira){
 const {directory,ledger,batches,queue,sourceSha}=snapshot;
 evaluateContinuation({...snapshot,hasVerifier:true});
 const index=buildResearchIndex(ledger,batches).stats,p=ledger.progress;
 assert(index.official_sites===p.official_homepage_verified&&index.instagram_profiles===p.official_instagram_verified&&index.photo_candidates===p.photo_candidate_found,"LEDGER_FIELD_COUNTER_MISMATCH");
 assert(ledger.source.nonpartner_rows===3513&&directory.rows.length===3523,"UNEXPECTED_SOURCE_SCOPE");
 const col=Object.fromEntries(directory.cols.map((x,i)=>[x,i]));
 const done=new Set(batches.flatMap(b=>b.records.map(r=>r.clinic_id)));
 assert(cohort.source_db_sha===sourceSha&&cohort.targets.length===1000&&new Set(cohort.targets.map(t=>t.clinic_id)).size===1000,"COHORT_INTEGRITY");
 for(const t of cohort.targets){
  const r=directory.rows[t.row_index];
  assert(r&&r[col.id]===t.clinic_id&&!r[col.partner],"COHORT_ROW_MISMATCH");
 }
 assert(hira.schema_version==="skinbridge.hira-seoul-candidates.v1"||Array.isArray(hira.items),"HIRA_FORMAT");
 assert(Array.isArray(hira.items)&&hira.items.length===hira.received&&hira.received===hira.total&&hira.source===HIRA_ATTRIBUTION,"HIRA_SNAPSHOT_INTEGRITY");
 const remaining=queue.targets.filter(t=>!done.has(t.clinic_id));
 const cohortPending=cohort.targets.filter(t=>!done.has(t.clinic_id));
 const scope=[...new Set([...cohortPending,...remaining].map(t=>t.clinic_id))];
 assert(scope.length===p.nonpartner_remaining,"PENDING_SCOPE_MISMATCH");
 const discovery=matchHiraWebsites(directory,hira,done,{scopeIds:scope,maxPerClinic:2});
 const byId=new Map(discovery.matches.map(m=>[m.clinic_id,m]));
 const candidates=scope.map(id=>byId.get(id)).filter(Boolean);
 return {candidates,cohortPending:cohortPending.length,remaining:scope.length,withoutSource:scope.length-candidates.length};
}

/* Serial per hostname; DNS pinned to the checked public address. No automatic
 * redirects. Reject oversized bodies and unsupported robots rules conservatively.
 * Registry URLs are not trusted as official website evidence. */
export function boundedRequest({dns=lookup,minDelayMs=1500}={}){
 const queues=new Map(),last=new Map(),delays=new Map(),blocked=new Set();
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 return async (raw,opts={})=>{
  const u=new URL(raw),host=u.hostname;
  assert(["http:","https:"].includes(u.protocol)&&!u.port&&!u.username&&!u.password,"INVALID_PUBLIC_URL");
  const prev=queues.get(host)||Promise.resolve();
  const work=prev.catch(()=>{}).then(async()=>{
   if(blocked.has(host))return new Response("",{status:403});
   await pause(Math.max(0,(last.get(host)||0)+(delays.get(host)||minDelayMs)-Date.now()));
   const ips=await dns(host,{all:true});
   assert(ips.length&&ips.every(x=>publicAddress(x.address)&&(x.family===4||/^[23]/i.test(x.address))),"NONPUBLIC_DNS");
   const ip=ips.find(x=>x.family===4)||ips[0];
   const response=await new Promise((ok,fail)=>{
    const req=(u.protocol==="https:"?https:http)(u,{method:"GET",headers:opts.headers,
      family:ip.family,lookup:(_h,o,cb)=>o?.all?cb(null,[ip]):cb(null,ip.address,ip.family),
      signal:AbortSignal.timeout(9000)},res=>{
      let len=0;const chunks=[];
      res.on("data",c=>{len+=c.length;if(len>500000){req.destroy(Error("BODY_LIMIT"));return;}chunks.push(c)});
      res.on("error",fail);
      res.on("end",()=>{try{ok(new Response([204,205,304].includes(res.statusCode)?null:Buffer.concat(chunks),
        {status:res.statusCode,headers:res.headers}));}catch(e){fail(e)}});
    });
    req.on("error",fail);req.end();
   }).finally(()=>last.set(host,Date.now()));
   if([301,302,303,307,308].includes(response.status)){
    // Never follow a redirect without checking the destination's robots rules.
    return new Response("",{status:403,headers:{"X-Research-Reason":"redirect_not_followed"}});
   }
   if(u.pathname==="/robots.txt"&&response.status===200){
    const body=await response.text();
    const crawl=[...body.matchAll(/^\s*crawl-delay:\s*(\d+(?:\.\d+)?)/gmi)].map(m=>Number(m[1])*1000);
    if(crawl.length)delays.set(host,Math.max(minDelayMs,...crawl));
    // Existing parser supports literal rules; refuse wildcard/end-anchor rules
    // rather than misinterpret them as permission.
    if(/^\s*(?:disallow|allow)\s*:[^#\r\n]*[*$%]/mi.test(body)||Math.max(0,...crawl)>60000){
     blocked.add(host);return new Response("",{status:403});
    }
    return new Response(body,{status:200,headers:response.headers});
   }
   if(response.status===429||response.status===503)blocked.add(host);
   return response;
  });
  queues.set(host,work);
  return work;
 };
}

export function makeRecord(directory,match,result,checkedAt,registryDate){
 const col=Object.fromEntries(directory.cols.map((x,i)=>[x,i]));
 const row=directory.rows[match.row_index];
 assert(row&&row[col.id]===match.clinic_id&&!row[col.partner],"RECORD_SCOPE_MISMATCH");
 assert(result.clinic_id===match.clinic_id&&result.candidate_url===match.candidates[0].candidate_url,"RESULT_ID_MISMATCH");
 const verified=result.status==="verified_direct"&&result.name_match===true&&
  (result.phone_match===true||result.street_match===true)&&Boolean(result.evidence_url);
 assert(result.status!=="verified_direct"||verified,"INSUFFICIENT_DIRECT_EVIDENCE");
 return {row_index:match.row_index,clinic_id:match.clinic_id,clinic_name:match.clinic_name,
  db_reference:{district_zh:directory.gu[row[col.gu]],dong:row[col.dong],phone:row[col.tel],address:row[col.addr],partner:row[col.partner],hours_source:row[col.hoursSrc]||null},
  official_homepage:{status:verified?"verified_direct":"not_verified",url:verified?result.evidence_url:null,
   candidate_url:match.candidates[0].candidate_url,evidence_url:verified?result.evidence_url:null,
   discovery_source:match.candidates[0].source_url,review_required:!verified},
  source_checks:[{type:"HIRA_registry_url_candidate",source_url:match.candidates[0].source_url,source_date:registryDate,
   license:HIRA_ATTRIBUTION,name_match:match.candidates[0].name_match,phone_match:match.candidates[0].phone_match,road_match:match.candidates[0].road_match},
   {type:"direct_site_attempt",url:result.candidate_url,evidence_url:result.evidence_url||null,status:result.status,
    reason:result.reason,name_match:result.name_match??null,phone_match:result.phone_match??null,street_match:result.street_match??null,checked_at:checkedAt}],
  instagram:{status:"not_verified",account_url:null,handle:null,evidence_url:null},
  services:{status:"not_verified",categories:[],evidence_url:null},
  hours:{status:"not_verified",days:Array(7).fill(null),lunch:null,notes:null,evidence_url:null},
  representative_photo:{status:"not_checked",candidate_url:null,source_page_url:null,rights_status:"unverified",permission_evidence_url:null},
  warnings:verified?[]:["공식 홈페이지 직접 확인 미완료: "+result.reason+"; 홈페이지 부재로 단정하지 않음"],
  first_pass_status:verified?"official_website_checked":"official_website_attempted_unverified",
  collected_at:checkedAt.slice(0,10),last_checked_at:checkedAt,publication_status:"not_published"};
}

export function buildBatch(snapshot,records,date){
 assert(records.length>0&&records.length<=30,"BATCH_SIZE");
 const done=new Set(snapshot.batches.flatMap(b=>b.records.map(r=>r.clinic_id)));
 const ids=new Set(records.map(r=>r.clinic_id));
 assert(ids.size===records.length&&records.every(r=>!done.has(r.clinic_id)),"DUPLICATE_BATCH_ID");
 const seq=1+Math.max(0,...snapshot.ledger.batches.map(b=>Number(/_priority(\d{4})/.exec(b.batch_id)?.[1]||0)));
 assert(seq<=9999,"BATCH_SEQUENCE_LIMIT");
 const batch_id=date.replaceAll("-","")+"_priority"+String(seq).padStart(4,"0");
 const path=BASE+"research-batches/"+batch_id+".json";
 const count=records.filter(r=>r.official_homepage.status==="verified_direct").length;
 const stats={nonpartner_processed:records.length,website_verified:count,website_candidates:records.length-count,
  hours_verified:0,services_verified:0,instagram_verified:0,photo_candidate_found:0};
 const batch={schema_version:"skinbridge.clinic-research-batch.v1",batch_id,source_db_sha:snapshot.sourceSha,
  collected_at:date,status:"research_saved_needs_review",records,stats};
 const ledger=structuredClone(snapshot.ledger);
 ledger.batches.push({batch_id,path,...stats,at:date,source:"HIRA URL snapshot and independent site attempts"});
 ledger.progress.nonpartner_processed+=records.length;
 ledger.progress.nonpartner_remaining=ledger.source.nonpartner_rows-ledger.progress.nonpartner_processed;
 ledger.progress.official_homepage_verified+=count;
 ledger.progress.last_batch=batch_id;
 ledger.progress.completed=ledger.progress.nonpartner_remaining===0;
 evaluateContinuation({...snapshot,ledger,batches:[...snapshot.batches,batch],hasVerifier:true});
 return {path,batch,ledger};
}

function assertClean(root){
 const head=git(root,["rev-parse","HEAD"]);
 git(root,["fetch","origin",BRANCH]);
 assert(head===git(root,["rev-parse","FETCH_HEAD"]),"CONCURRENT_BRANCH_CHANGE");
 assert(!git(root,["status","--porcelain"]),"DIRTY_WORKTREE");
 assert(git(root,["branch","--show-current"])===BRANCH,"WRONG_BRANCH");
 return head;
}
function checkFiles(root,snapshot){
 const names=readdirSync(join(root,BASE+"research-batches")).filter(x=>x.endsWith(".json")).sort();
 const listed=snapshot.ledger.batches.map(b=>b.batch_id+".json").sort();
 assert(JSON.stringify(names)===JSON.stringify(listed),"UNLISTED_OR_MISSING_BATCH_FILE");
}
function persist(root,snapshot,output){
 assertClean(root);
 const {path,batch,ledger}=output;
 assert(!existsSync(join(root,path)),"BATCH_ALREADY_EXISTS");
 write(root,path,batch);
 git(root,["add","--",path]);
 git(root,["commit","-m","research: save independent source attempts "+batch.batch_id]);
 assert(JSON.stringify(JSON.parse(git(root,["show","HEAD:"+path])))===JSON.stringify(batch),"COMMITTED_BATCH_MISMATCH");
 writeFileSync(join(root,LEDGER),JSON.stringify(ledger,null,2)+"\n");
 const actual=loadContinuation(root);
 evaluateContinuation({...actual,hasVerifier:true});
 checkFiles(root,actual);
 git(root,["add","--",LEDGER]);
 git(root,["commit","-m","research: advance verified research checkpoint "+batch.batch_id]);
 // No rebase, no force. A non-fast-forward push fails without publishing either commit.
 git(root,["push","origin","HEAD:refs/heads/"+BRANCH]);
}

async function main(){
 const args=process.argv.slice(2),allowed=new Set(["--apply","--batch-size","--max-minutes"]);
 let apply=false,batchSize=30,maxMinutes=240;
 for(let i=0;i<args.length;i++){
  assert(allowed.has(args[i]),"UNKNOWN_ARGUMENT");
  if(args[i]==="--apply")apply=true;
  else if(args[i]==="--batch-size")batchSize=Number(args[++i]);
  else maxMinutes=Number(args[++i]);
 }
 assert(Number.isInteger(batchSize)&&batchSize>=1&&batchSize<=30&&Number.isInteger(maxMinutes)&&maxMinutes>=1&&maxMinutes<=300,"BAD_LIMIT");
 const start=Date.now();
 let snapshot=loadContinuation(ROOT);
 checkFiles(ROOT,snapshot);
 const cohort=json(ROOT,COHORT),hira=json(ROOT,SNAPSHOT);
 const plan=selectSources(snapshot,cohort,hira);
 console.log(JSON.stringify({remaining:plan.remaining,cohort_pending:plan.cohortPending,source_candidates:plan.candidates.length,without_source:plan.withoutSource,mode:apply?"apply":"audit"}));
 if(!apply)return;
 assertClean(ROOT);
 const request=boundedRequest();
 let processed=0,verified=0;
 for(let i=0;i<plan.candidates.length;i+=batchSize){
  if(Date.now()-start>=maxMinutes*60000){console.log("TIME_BUDGET_REACHED");break;}
  assertClean(ROOT);
  snapshot=loadContinuation(ROOT);
  checkFiles(ROOT,snapshot);
  const slice=plan.candidates.slice(i,i+batchSize);
  const done=new Set(snapshot.batches.flatMap(b=>b.records.map(r=>r.clinic_id)));
  assert(slice.every(m=>!done.has(m.clinic_id)),"CONCURRENT_COMPLETED_ID");
  const results=await verifyDiscoveredClinics(slice,{concurrency:4,limit:slice.length,request,delayMs:750});
  assert(results.length===slice.length,"INCOMPLETE_RESULTS");
  // Do not turn a worker-wide transport failure into apparent clinic research.
  if(results.length>=3&&results.every(r=>["network_unavailable","dns_lookup_failed","verification_error"].includes(r.reason)))throw Error("NETWORK_WIDE_FAILURE_NO_PROGRESS");
  const records=slice.flatMap((m,j)=>{
   const r=results[j];
   if(["verification_error","network_unavailable","dns_lookup_failed"].includes(r.reason))return [];
   return [makeRecord(snapshot.directory,m,r,stamp(),hira.retrieved_at)];
  });
  if(!records.length){console.log("NO_PERSISTABLE_SOURCE_ATTEMPTS");continue;}
  const output=buildBatch(snapshot,records,stamp().slice(0,10));
  persist(ROOT,snapshot,output);
  processed+=records.length;verified+=output.batch.stats.website_verified;
  console.log(JSON.stringify({batch:output.batch.batch_id,processed,verified,remaining:output.ledger.progress.nonpartner_remaining}));
 }
 console.log(JSON.stringify({processed,verified,unmatched_snapshot:plan.withoutSource,status:"SOURCE_CANDIDATES_EXHAUSTED_OR_TIME_LIMIT; further discovery needed for unmatched clinics"}));
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))main().catch(e=>{console.error("SOURCE_WORKER_STOP:",e.message);process.exitCode=1;});
