/*
 * Official Korean public HIRA hospital directory, data.go.kr dataset 15001698.
 * A free serviceKey requires separate authorization. Never log or store it.
 * Homepage URLs from this directory are candidates until clinic-owned HTML is checked.
 * Attribution: Source: Health Insurance Review & Assessment Service (HIRA),
 * Korea Open Government License Type 1 (attribution).
 */
import {asPublicWebsite} from "./homepage-candidate-source.mjs";
export const HIRA_ATTRIBUTION="건강보험심사평가원 병원정보서비스 (공공누리 제1유형) https://www.data.go.kr/data/15001698/openapi.do";
export const HIRA_ENDPOINT="https://apis.data.go.kr/B551182/hospInfoServicev2/getHospBasisList";
const norm=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^가-힣a-z0-9]/g,"").replace(/의원$/,"");
const digits=s=>String(s||"").replace(/\D/g,"");
const road=s=>{
 const m=/([가-힣0-9]+(?:대로|로|길))\s*(\d+(?:-\d+)?)/.exec(String(s||""));
 return m?norm(m[1]+m[2]):"";
};
function unxml(s){
 return String(s||"").replace(/^<!\[CDATA\[|\]\]>$/g,"").replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))
  .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
  .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"')
  .replace(/&apos;/g,"'").replace(/&amp;/g,"&").trim();
}
function field(chunk,name){
 const e=new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+name+">","i").exec(chunk);
 return e?unxml(e[1]):"";
}
export function parseHospBasisXml(xml){
 const s=String(xml||"");
 const code=field(s,"resultCode");
 if(code&&code!=="00"&&code!=="0")throw Error("HIRA_RESPONSE_CODE_"+code);
 const totalText=field(s,"totalCount"),total=Number(totalText);
 if(!totalText||!Number.isInteger(total)||total<0)throw Error("HIRA_MISSING_TOTAL_COUNT");
 const rows=[];
 for(const m of s.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
  const v=m[1];
  rows.push({name:field(v,"yadmNm"),phone:field(v,"telno"),address:field(v,"addr"),
   website:field(v,"hospUrl"),ykiho:field(v,"ykiho"),lat:Number(field(v,"YPos")),
   lng:Number(field(v,"XPos")),region:field(v,"sidoCdNm")});
 }
 return {total,items:rows};
}
export async function fetchHiraSeoul({serviceKey,request=fetch,numOfRows=500,maxPages=100}={}){
 if(!serviceKey||String(serviceKey).trim().length<12)throw Error("HIRA_AUTH_KEY_REQUIRED");
 if(numOfRows>1000||numOfRows<1||maxPages>100||maxPages<1)throw Error("HIRA_PAGING_LIMIT");
 let total=Infinity,all=[],pages=0;
 while(pages<maxPages&&all.length<total){
  const u=new URL(HIRA_ENDPOINT);
  u.searchParams.set("serviceKey",String(serviceKey).trim());
  u.searchParams.set("pageNo",String(pages+1));
  u.searchParams.set("numOfRows",String(numOfRows));
  u.searchParams.set("sidoCd","110000"); // Seoul HIRA region code.
  let response;
  try{response=await request(u.toString(),{headers:{Accept:"application/xml"},signal:AbortSignal.timeout(16000)});}
  catch{throw Error("HIRA_NETWORK_UNAVAILABLE");}
  if(!response.ok)throw Error("HIRA_HTTP_"+response.status);
  let xml=await response.text();
  if(xml.length>7000000)throw Error("HIRA_PAGE_TOO_LARGE");
  const parsed=parseHospBasisXml(xml);
  if(pages===0)total=parsed.total;
  else if(parsed.total!==total)throw Error("HIRA_PAGINATION_TOTAL_CHANGED");
  all.push(...parsed.items);pages++;
  if(!parsed.items.length&&all.length<total)throw Error("HIRA_INCOMPLETE_PAGE");
  if(pages>1&&pages%10===0)await new Promise(r=>setTimeout(r,1000));
 }
 if(all.length<total)throw Error("HIRA_PAGINATION_INCOMPLETE");
 return {schema_version:"skinbridge.hira-seoul-candidates.v1",source:HIRA_ATTRIBUTION,
  total,received:all.length,pages,items:all};
}
export function matchHiraWebsites(directory,hira,completedIds=new Set(),{scopeIds=null,maxPerClinic=2}={}){
 if(!Array.isArray(hira?.items)||!Array.isArray(directory?.cols)||!Array.isArray(directory?.rows))
  throw Error("INVALID_HIRA_OR_DIRECTORY");
 const col=Object.fromEntries(directory.cols.map((x,i)=>[x,i]));
 const scope=scopeIds?new Set(scopeIds):null;
 const clinicRows=directory.rows.map((r,row_index)=>({
  clinic_id:r[col.id],clinic_name:r[col.name],db_phone:r[col.tel],db_address:r[col.addr],
  row_index,partner:r[col.partner]
 })).filter(c=>!c.partner&&!completedIds.has(c.clinic_id)&&(!scope||scope.has(c.clinic_id)));
 const byName=new Map();
 for(const c of clinicRows){
  const n=norm(c.clinic_name);
  if(!byName.has(n))byName.set(n,[]);
  byName.get(n).push(c);
 }
 const hits=new Map();
 for(const p of hira.items){
  const site=asPublicWebsite(p.website),name=norm(p.name);
  if(!site||!name)continue;
  for(const c of byName.get(name)||[]){
   const phone=digits(c.db_phone),hp=digits(p.phone),address=road(c.db_address),ha=road(p.address);
   const phoneMatch=phone.length>=9&&phone===hp,roadMatch=!!address&&address===ha;
   if(!phoneMatch&&!roadMatch)continue; // Name alone cannot distinguish branches.
   if(!hits.has(c.clinic_id))hits.set(c.clinic_id,{clinic_id:c.clinic_id,clinic_name:c.clinic_name,
    row_index:c.row_index,db_phone:c.db_phone,db_address:c.db_address,candidates:[]});
   const record=hits.get(c.clinic_id);
   if(record.candidates.some(x=>x.candidate_url===site))continue;
   record.candidates.push({candidate_url:site,source_url:"https://www.data.go.kr/data/15001698/openapi.do",
    source_system:"HIRA",source_license:HIRA_ATTRIBUTION,registry_ykiho:p.ykiho||null,
    name_match:true,phone_match:phoneMatch,road_match:roadMatch,
    candidate_status:"hira_registered_url_unverified"});
  }
 }
 for(const c of hits.values()){
  c.candidates.sort((a,b)=>Number(b.phone_match)-Number(a.phone_match));
  c.candidates=c.candidates.slice(0,maxPerClinic);
 }
 return {schema_version:"skinbridge.homepage-candidate-discovery.v1",matched_clinics:hits.size,
  eligible_clinics:clinicRows.length,source_element_count:hira.items.length,
  attribution:HIRA_ATTRIBUTION,matches:[...hits.values()]};
}
