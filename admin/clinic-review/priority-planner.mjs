/* Skinbridge priority research planner.
 * Scope: ALL nonpartner clinics; discovery order only, NEVER medical speciality certification.
 * Existing sequential ledger cursor is preserved for auditing; no DB writes here.
 */
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve,join} from "node:path";
const aestheticCandidate = /(메이퓨어|닥터에버스|유앤아이|톡스앤필|밴스|뮤즈|포에버|셀리팅|브이에스|VS라인|비엘에스|BLS|세라미크|리프팅|피부미용|미앤미|쁘띠|뷰티|레이저|스킨|안티에이징|더마)/i;
export const TIERS=[
  {key:"dermatology",label:"피부과 명칭",quota:18},
  {key:"aesthetic_candidate",label:"의료미용 가능성(병원명 기반 미검증)",quota:8},
  {key:"plastic_surgery",label:"성형외과 명칭",quota:4},
  {key:"other",label:"그 밖의 비제휴 의료기관",quota:0}
];
export function classifyName(name){
 const n=String(name||"");
 if(/피부과/.test(n))return "dermatology";
 if(aestheticCandidate.test(n))return "aesthetic_candidate";
 if(/성형외과/.test(n))return "plastic_surgery";
 return "other";
}
export function plannedBatch(directory,completedBatches,{size=30}={}){
 if(!Array.isArray(directory?.rows)||!Array.isArray(directory?.cols)||!Array.isArray(directory?.gu))
  throw new Error("Skinbridge 병원 DB 형식 아님");
 if(!Number.isInteger(size)||size<1||size>100)throw new Error("배치 크기는 1~100곳");
 const cols=Object.fromEntries(directory.cols.map((n,i)=>[n,i]));
 if(!("id" in cols)||!("name" in cols)||!("gu" in cols)||!("partner" in cols))
  throw new Error("필수 DB 열 없음");
 const seen=new Set();
 for(const b of completedBatches){
  if(!Array.isArray(b.records))throw new Error("조사 배치 데이터 누락");
  for(const r of b.records){
    if(!r.clinic_id)throw new Error("빈 조사 ID");
    if(seen.has(r.clinic_id))throw new Error("중복 조사 ID: "+r.clinic_id);
    seen.add(r.clinic_id);
  }
 }
 const buckets=new Map(TIERS.map(t=>[t.key,new Map()]));
 const totals=Object.fromEntries(TIERS.map(t=>[t.key,0]));
 let totalNonpartner=0;
 directory.rows.forEach((r,rowIndex)=>{
  const id=r[cols.id],partner=r[cols.partner];
  if(partner) return;
  totalNonpartner++;
  const tier=classifyName(r[cols.name]);totals[tier]++;
  if(seen.has(id))return;
  const district=String(directory.gu[r[cols.gu]]||"unknown");
  const map=buckets.get(tier);
  if(!map.has(district))map.set(district,[]);
  map.get(district).push({row_index:rowIndex,clinic_id:id,clinic_name:r[cols.name],district,tier_hint:tier,classification_verified:false});
 });
 const ordered=new Map();
 for(const t of TIERS){
   const groups=buckets.get(t.key);
   const districts=[...groups.keys()].sort();
   const items=[];
   while(districts.some(d=>(groups.get(d)||[]).length)){
     for(const d of districts){const x=groups.get(d).shift();if(x)items.push(x);}
   }
   ordered.set(t.key,items);
 }
 let selected=[];
 for(const t of TIERS){
   for(let i=0;i<t.quota && selected.length<size;i++){
     const item=ordered.get(t.key).shift();if(!item)break;
     selected.push(item);
   }
 }
 for(const t of TIERS){
   while(selected.length<size){
      const item=ordered.get(t.key).shift();if(!item)break;
      selected.push(item);
   }
 }
 const candidatesLeft=Object.fromEntries(TIERS.map(t=>[t.key,ordered.get(t.key).length]));
 return {
  schema_version:"skinbridge.clinic-priority-plan.v1",
  policy:"Prioritize dermatologist-labeled clinic, aesthetic name candidates, then plastic surgery, then all remaining. Never equate naming with actual specialization. Verify official site before publishing.",
  total_nonpartner:totalNonpartner,
  processed_unique:seen.size,
  remaining:totalNonpartner-seen.size,
  selected,
  totals_by_name_heuristic:totals,
  candidates_left_after_selection:candidatesLeft,
  all_targets_preserved:totalNonpartner>=seen.size && selected.length===Math.min(size,totalNonpartner-seen.size)
 };
}
export function planFromFiles(baseDir,sourceDbSha){
 const repoRoot=resolve(baseDir,"../..");
 const ledger=JSON.parse(readFileSync(join(baseDir,"research-ledger-v1.json"),"utf8"));
 if(ledger.source.blob_sha!==sourceDbSha)throw new Error("기록된 원본 DB SHA와 다릅니다. 중단");
 const directory=JSON.parse(readFileSync(join(repoRoot,"tw/data/dir.json"),"utf8"));
 const batches=ledger.batches.map(meta=>{
  if(!/^[a-z0-9_-]+$/.test(meta.batch_id))throw new Error("잘못된 배치 ID");
  const p=meta.path||"admin/clinic-review/research-batches/"+meta.batch_id+".json";
  // The checked-in batch file path must reside in research-batches only.
  if(!p.startsWith("admin/clinic-review/research-batches/"))throw new Error("허용되지 않은 배치 파일 경로");
  const b=JSON.parse(readFileSync(join(repoRoot,p),"utf8"));
  if(b.source_db_sha!==sourceDbSha)throw new Error("원본 DB SHA 충돌 배치");
  return b;
 });
 const plan=plannedBatch(directory,batches);
 if(plan.processed_unique!==ledger.progress.nonpartner_processed)throw new Error("처리 수와 배치 ID 실적 불일치");
 if(!plan.all_targets_preserved)throw new Error("비제휴 병원 누락 가능");
 return plan;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const cwd=resolve(fileURLToPath(new URL(".",import.meta.url)));
 const ledger=JSON.parse(readFileSync(join(cwd,"research-ledger-v1.json"),"utf8"));
 try{process.stdout.write(JSON.stringify(planFromFiles(cwd,ledger.source.blob_sha),null,2)+"\n");}
 catch(e){process.stderr.write(String(e.message||e)+"\n");process.exitCode=1;}
}
