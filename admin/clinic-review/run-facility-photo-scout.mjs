/*
 * Run photo candidate discovery on an existing clinic-research.v1 JSON survey:
 * node admin/clinic-review/run-facility-photo-scout.mjs
 *  --input survey.json --output survey-with-photos.json
 *  [--limit 20] [--max-pages 3] [--delay-ms 1500] [--csv-input survey.csv --csv-output survey-with-photos.csv]
 *
 * IMPORTANT: Metadata only. No images downloaded, saved or republished.
 * No production DB writes. Officially verified websites only.
 */
import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {lookup} from "node:dns/promises";
import {isIP} from "node:net";
import {discoverFacilityPhoto,validateSiteUrl} from "./facility-photo-scout.mjs";
import {parseCsv} from "./core.mjs";

export function isPublicIp(addr) {
  if(isIP(addr)===4){
    const a=addr.split(".").map(Number);
    if(a.length!==4||a.some(n=>!Number.isInteger(n)||n<0||n>255))return false;
    const [x,y]=a;
    return !(x===0||x===10||x===127||x>=224||
      (x===169&&y===254)||(x===172&&y>=16&&y<=31)||
      (x===192&&y===168)||(x===100&&y>=64&&y<=127)||
      (x===198&&(y===18||y===19))||(x===192&&y===0));
  }
  if(isIP(addr)===6){
    const a=addr.toLowerCase();
    if(a==="::"||a==="::1"||a.startsWith("::ffff:"))return false;
    const prefix=parseInt(a.slice(0,4).replace(/:/g,"").padEnd(4,"0"),16);
    // Reject ULA, link local, multicast, unspecified, loopback and documentation.
    if(a.startsWith("fc")||a.startsWith("fd")||a.startsWith("fe8")||
      a.startsWith("fe9")||a.startsWith("fea")||a.startsWith("feb")||
      a.startsWith("ff")||a.startsWith("2001:db8"))return false;
    return prefix!==0;
  }
  return false;
}
async function publicDns(website,{resolver=lookup}={}){
  const url=validateSiteUrl(website);
  if(!url)return false;
  const host=new URL(url).hostname;
  try{
    const addresses=await resolver(host,{all:true});
    return Array.isArray(addresses)&&addresses.length>0&&addresses.every(x=>isPublicIp(x.address));
  }catch{return false;}
}
export async function scoutSurvey(input,{
  limit=100,maxPages=3,delayMs=1500,
  discover=discoverFacilityPhoto,
  verifyDNS=publicDns,
  onProgress=()=>{}
}={}){
  if(!input||input.schema_version!=="skinbridge.clinic-research.v1"||!Array.isArray(input.records))
    throw new Error("skinbridge.clinic-research.v1 JSON만 처리합니다.");
  const out=structuredClone(input);
  const stat={total:out.records.length,eligible:0,scanned:0,candidates:0,
    skipped_existing:0,unverified_website:0,blocked_dns:0,robots_blocked:0,
    unavailable:0,not_found:0,scan_limit:limit};
  for(const clinic of out.records){
    const photo=clinic.representative_photo||{};
    if(photo.candidate_url||photo.rights_status==="permission_documented"){
      stat.skipped_existing++;continue;
    }
    if(clinic.website_status!=="official_site_checked"){
      stat.unverified_website++;continue;
    }
    const website=clinic.fields?.find(x=>x.key==="website")?.value;
    if(!validateSiteUrl(website)){
      clinic.representative_photo={candidate_url:"",source_page_url:"",
        photo_type:"",rights_status:"unverified",permission_evidence_url:"",
        selection_status:"invalid_official_url",note:"공식 홈페이지 URL이 유효하지 않음"};
      stat.unavailable++;continue;
    }
    stat.eligible++;
    if(stat.scanned>=limit)continue;
    let result;
    if(!(await verifyDNS(website))){
      result={candidate_url:"",source_page_url:"",photo_type:"",rights_status:"unverified",
        permission_evidence_url:"",selection_status:"dns_not_public_or_unavailable",
        note:"DNS 확인 실패 또는 비공개 네트워크 주소: 자동 요청 중단"};
      stat.blocked_dns++;
    }else{
      result=await discover(website,{maxPages,minDelayMs:delayMs});
      if(result.candidate_url)stat.candidates++;
      else if(/robots/.test(result.selection_status))stat.robots_blocked++;
      else if(result.selection_status==="not_found")stat.not_found++;
      else stat.unavailable++;
    }
    clinic.representative_photo={...result,checked_at:new Date().toISOString()};
    stat.scanned++;
    onProgress({clinic_id:clinic.clinic_id,clinic_name:clinic.clinic_name,
      website,photo_status:result.selection_status,scanned:stat.scanned,limit});
  }
  out.photo_collection_policy={
    scope:"one official clinic interior/exterior photo candidate per clinic",
    rights:"Image source URLs are discovery metadata only; explicit commercial use permission required before copying, hotlinking or publishing.",
    selection:"auto_candidate_needs_visual_review means not visually verified, not publishable",
    allowed_pages:"official site only, robots.txt respected",
    source_priority:["facility/interior/reception","exterior/signage","other official clinic facilities"],
    prohibited:["staff/doctors/models","patients/before-after","marketing/event/banner graphics"]
  };
  out.photo_last_scout_at=new Date().toISOString();
  out.photo_last_scout_stats=stat;
  out.photo_candidate_count=out.records.filter(r=>Boolean(r.representative_photo?.candidate_url)).length;
  return {survey:out,stats:stat};
}
const PHOTO_COLS=["대표사진 후보 URL","대표사진 출처 페이지","대표사진 종류","대표사진 사용권 상태",
  "사용허가 증빙 URL","대표사진 조사 상태","대표사진 메모"];
const asCsvCell=x=>'"'+String(x??"").replaceAll('"','""')+'"';
export function appendPhotoCsv(csv,survey){
  const original=parseCsv(csv);
  const header=Object.keys(original[0]);
  const finalHead=[...header,...PHOTO_COLS.filter(x=>!header.includes(x))];
  const byId=new Map(survey.records.map(r=>[r.clinic_id,r.representative_photo||{}]));
  const data=original.map(row=>{
    const p=byId.get(row["DB ID"]||row["clinic_id"])||{};
    const dict={...row,
      "대표사진 후보 URL":p.candidate_url||"",
      "대표사진 출처 페이지":p.source_page_url||"",
      "대표사진 종류":p.photo_type||"",
      "대표사진 사용권 상태":p.rights_status||"unverified",
      "사용허가 증빙 URL":p.permission_evidence_url||"",
      "대표사진 조사 상태":p.selection_status||"not_checked",
      "대표사진 메모":p.note||""};
    return finalHead.map(k=>dict[k]??"");
  });
  return "\uFEFF"+[finalHead,...data].map(row=>row.map(asCsvCell).join(",")).join("\r\n")+"\r\n";
}
function argMap(argv){
  const map={};for(let i=0;i<argv.length;i++){
    if(!argv[i].startsWith("--"))throw new Error("알 수 없는 인자: "+argv[i]);
    if(i+1>=argv.length||argv[i+1].startsWith("--"))throw new Error("인자 값 누락: "+argv[i]);
    map[argv[i].slice(2)]=argv[++i];
  }return map;
}
async function cli(){
  const args=argMap(process.argv.slice(2));
  if(!args.input||!args.output)throw new Error("--input 과 --output 은 필수입니다.");
  if(resolve(args.input)===resolve(args.output))throw new Error("입력 파일을 덮어쓸 수 없습니다.");
  if(resolve(args.output).endsWith("/tw/data/dir.json"))throw new Error("운영 병원 DB에는 직접 저장할 수 없습니다.");
  const raw=JSON.parse(await readFile(args.input,"utf8"));
  const limit=args.limit==null?100:Number(args.limit);
  const delayMs=args["delay-ms"]==null?1500:Number(args["delay-ms"]);
  const maxPages=args["max-pages"]==null?3:Number(args["max-pages"]);
  if(!Number.isInteger(limit)||limit<1||limit>10000||!Number.isInteger(maxPages)||maxPages<1||maxPages>4||
     !Number.isInteger(delayMs)||delayMs<1000||delayMs>30000)throw new Error("limit=1..10000, max-pages=1..4, delay-ms=1000..30000");
  const {survey,stats}=await scoutSurvey(raw,{limit,maxPages,delayMs,
    onProgress:x=>process.stderr.write(x.scanned+" / "+limit+" "+x.clinic_name+": "+x.photo_status+"\n")});
  await writeFile(args.output,JSON.stringify(survey,null,2)+"\n","utf8");
  if(Boolean(args["csv-input"])!==Boolean(args["csv-output"]))throw new Error("--csv-input 과 --csv-output 을 함께 지정하세요.");
  if(args["csv-input"]){
    if(resolve(args["csv-input"])===resolve(args["csv-output"]))throw new Error("CSV 원본 덮어쓰기 금지");
    if(resolve(args["csv-output"]).endsWith("/tw/data/dir.json"))throw new Error("운영 DB 덮어쓰기 금지");
    const csv=await readFile(args["csv-input"],"utf8");
    await writeFile(args["csv-output"],appendPhotoCsv(csv,survey),"utf8");
  }
  process.stdout.write(JSON.stringify(stats,null,2)+"\n");
}
if(process.argv[1]&&import.meta.url===new URL("file://"+resolve(process.argv[1])).href){
  cli().catch(e=>{process.stderr.write("Photo scout stopped: "+(e.message||e)+"\n");process.exitCode=1;});
}
