/*
 * Skinbridge research continuation controller — research branch only.
 * Read-only: selects unresearched clinic IDs and refuses unsafe progress.
 * IMPORTANT: this is an orchestrator, NOT a hospital website search engine.
 */
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {plannedBatch} from "./priority-planner.mjs";
import {buildResearchIndex} from "./research-ops.mjs";

const safeBatchId = x => /^\d{8}_(?:rows\d{4}-\d{4}|priority\d{4}(?:_partial\d{2})?|autorun\d{4}(?:_partial\d{2})?)$/.test(String(x||""));
const fail = msg => {throw new Error("RESEARCH_INTEGRITY_STOP: "+msg);};

export function evaluateContinuation({directory,ledger,batches,queue,sourceSha,batchSize=30,hasVerifier=false}){
  if(sourceSha!==ledger?.source?.blob_sha)fail("원본 디렉터리 Git blob SHA 변경");
  if(!Array.isArray(directory?.rows)||!Array.isArray(directory?.cols))fail("디렉터리 형식");
  if(!Array.isArray(ledger?.batches)||!Array.isArray(batches))fail("조사 배치 목록 누락");
  if(batches.length!==ledger.batches.length)fail("원장과 파일 개수 불일치");
  const columns=Object.fromEntries(directory.cols.map((v,i)=>[v,i]));
  for(const k of ["id","name","gu","partner"])if(!(k in columns))fail("필수 필드 없음: "+k);
  const original=new Map();
  for(const [i,r] of directory.rows.entries()){
    const id=r[columns.id];if(original.has(id))fail("원본 중복 병원 ID: "+id);
    original.set(id,{row:r,index:i});
  }
  const nonpartner=new Map([...original].filter(([,x])=>!x.row[columns.partner]));
  if(nonpartner.size!==ledger.source.nonpartner_rows||directory.rows.length!==ledger.source.rows)fail("원본 병원 수 변경");
  const batchMeta=new Map();
  for(const b of ledger.batches){
    if(!safeBatchId(b.batch_id))fail("안전하지 않은 배치 ID: "+b.batch_id);
    if(batchMeta.has(b.batch_id))fail("중복 배치 메타데이터");
    if(b.path!=="admin/clinic-review/research-batches/"+b.batch_id+".json")fail("배치 경로 불일치: "+b.batch_id);
    batchMeta.set(b.batch_id,b);
  }
  const checked=new Set();
  for(const b of batches){
    if(!batchMeta.has(b.batch_id)||b.source_db_sha!==sourceSha||!Array.isArray(b.records))fail("배치 내용 불일치: "+b.batch_id);
    for(const r of b.records){
      const orig=nonpartner.get(r.clinic_id);
      if(!orig||orig.index!==r.row_index||orig.row[columns.name]!==r.clinic_name)fail("병원 ID/행/이름 충돌: "+r.clinic_id);
      if(checked.has(r.clinic_id))fail("중복 조사 기록: "+r.clinic_id);
      checked.add(r.clinic_id);
    }
  }
  const index=buildResearchIndex(ledger,batches);
  if(!index.stats.consistency_ok||index.issues.length||checked.size!==ledger.progress.nonpartner_processed||
    nonpartner.size-checked.size!==ledger.progress.nonpartner_remaining)fail("조사 원장 카운터 불일치");
  if(!queue||queue.source_db_sha!==sourceSha||!Array.isArray(queue.targets)||
     queue.previously_researched+queue.targets.length!==nonpartner.size)fail("기존 대기열 스냅샷 불일치");
  const historical=new Set();
  for(const item of queue.targets){
    if(historical.has(item.clinic_id))fail("대기열 병원 ID 중복: "+item.clinic_id);
    historical.add(item.clinic_id);
    const orig=nonpartner.get(item.clinic_id);
    if(!orig||orig.index!==item.row_index)fail("대기열 원본 행 불일치: "+item.clinic_id);
  }
  const pending=[...historical].filter(id=>!checked.has(id));
  if(pending.length!==ledger.progress.nonpartner_remaining)fail("조사 완료 ID와 대기열의 집합 불일치");
  const plan=plannedBatch(directory,batches,{size:batchSize});
  if(plan.remaining!==pending.length||!plan.all_targets_preserved)fail("우선순위 계획 또는 전체 포함성 불일치");
  if(plan.selected.some(x=>!historical.has(x.clinic_id)||checked.has(x.clinic_id)))fail("다음 조사 대상 중복");
  return {
    schema_version:"skinbridge.research-continuation.v1",
    status:pending.length===0?"COMPLETE":hasVerifier?"READY":"BLOCKED_NO_VERIFIER",
    checkpoint:{processed:checked.size,remaining:pending.length,total:nonpartner.size,source_sha:sourceSha,batch_count:batches.length},
    next_batch:plan.selected,
    batch_size:batchSize,
    verified_source_worker_connected:Boolean(hasVerifier),
    auto_continue_allowed:pending.length>0&&Boolean(hasVerifier),
    needs_manual_approval_for_publication:true,
    instructions:pending.length===0?"전수 1차 조사 기록 완료. 후속 실검증과 출시 승인은 별도.":hasVerifier?
      "공식 출처 검증 가능한 워커만 신규 조사 배치를 커밋하고 원장을 원자적으로 갱신할 것":
      "실제 병원 웹 검색 및 공식 사이트 검증 워커 미연결. 현재 체크포인트 보존, 가짜 조사 완료 금지."
  };
}
export function gitBlobSha(bytes){
 return createHash("sha1").update(Buffer.from("blob "+bytes.length)).update(Buffer.from([0])).update(bytes).digest("hex");
}
export function loadContinuation(repoRoot){
 const j=relative=>JSON.parse(readFileSync(join(repoRoot,relative),"utf8"));
 const directoryPath="tw/data/dir.json";
 const dirBytes=readFileSync(join(repoRoot,directoryPath));
 const directory=JSON.parse(dirBytes.toString("utf8"));
 const ledger=j("admin/clinic-review/research-ledger-v1.json");
 const batches=ledger.batches.map(b=>{
   if(!safeBatchId(b.batch_id)||b.path!=="admin/clinic-review/research-batches/"+b.batch_id+".json")fail("unsafe batch path");
   return j(b.path);
 });
 const queue=j("admin/clinic-review/full-census-queue-20261202.json");
 return {directory,ledger,batches,queue,sourceSha:gitBlobSha(dirBytes)};
}
async function main(){
 const root=resolve(fileURLToPath(new URL("../..",import.meta.url)));
 const snapshot=loadContinuation(root);
 const result=evaluateContinuation({...snapshot,hasVerifier:false});
 process.stdout.write(JSON.stringify(result,null,2)+"\n");
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 main().catch(e=>{process.stderr.write(String(e.message||e)+"\n");process.exitCode=1;});
}
