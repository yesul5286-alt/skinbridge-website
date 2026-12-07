/*
 * Conservative, source-first website verification.
 * The only success state requires clinic name plus independent phone or
 * street-address confirmation in readable clinic-owned HTML.
 * Missing evidence is NOT proof of clinic closure or website absence.
 */
import {lookup} from "node:dns/promises";
import {isIP} from "node:net";
const UA="SkinbridgeClinicResearch/1.0 (+homepage-evidence-check)";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const norm=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^가-힣a-z0-9]/g,"").replace(/의원$/,"");
const digits=s=>String(s||"").replace(/\D/g,"");
export function publicAddress(ip){
 if(isIP(ip)===4){
  const a=ip.split(".").map(Number),x=a[0],y=a[1];
  return !(x===0||x===10||x===127||x>=224||(x===169&&y===254)||
   (x===172&&y>=16&&y<=31)||(x===192&&y===168)||
   (x===100&&y>=64&&y<=127)||(x===192&&y===0)||
   (x===198&&(y===18||y===19)));
 }
 if(isIP(ip)===6){
  const x=ip.toLowerCase();
  return !(x==="::"||x==="::1"||x.startsWith("fc")||x.startsWith("fd")||
   x.startsWith("fe8")||x.startsWith("fe9")||x.startsWith("fea")||
   x.startsWith("feb")||x.startsWith("ff")||x.startsWith("2001:db8")||
   x.startsWith("::ffff:"));
 }
 return false;
}
function validatedUrl(raw){
 try{
  const u=new URL(raw);
  if(!["http:","https:"].includes(u.protocol)||u.username||u.password||
    u.port||u.hostname==="localhost"||u.hostname.endsWith(".local")||
    !u.hostname.includes(".")||isIP(u.hostname))return null;
  return u;
 }catch{return null;}
}
export async function safeRequest(url,{request=fetch,dns=lookup,timeoutMs=9000,maxRedirects=2}={}){
 let parsed=validatedUrl(url);if(!parsed)return {status:0,error:"invalid_url"};
 const originalHost=parsed.hostname;
 for(let redirects=0;redirects<=maxRedirects;redirects++){
  let addresses;
  try{addresses=await dns(parsed.hostname,{all:true});}catch{return {status:0,error:"dns_lookup_failed"};}
  if(!Array.isArray(addresses)||!addresses.length||addresses.some(x=>!publicAddress(x.address)))
    return {status:0,error:"non_public_dns"};
  let res;
  try{
    res=await request(parsed.toString(),{method:"GET",headers:{"User-Agent":UA,Accept:"text/html,text/plain;q=0.8,*/*;q=0.2"},
      redirect:"manual",signal:AbortSignal.timeout(timeoutMs)});
  }catch{return {status:0,error:"network_unavailable"};}
  if([301,302,303,307,308].includes(res.status)){
    const next=res.headers?.get("location");
    if(!next)return {status:res.status,error:"redirect_missing_location"};
    const following=validatedUrl(new URL(next,parsed).toString());
    if(!following||following.hostname!==originalHost)return {status:res.status,error:"cross_domain_redirect"};
    parsed=following;continue;
  }
  return {status:res.status,response:res,url:parsed.toString()};
 }
 return {status:0,error:"redirect_limit"};
}
export function allowedByRobots(body,path){
 // Conservative parser: apply group(s) addressing our UA or '*'.
 let selected=false,seenRules=false,allow=[],disallow=[],agents=[];
 const groups=[],flush=()=>{if(agents.length)groups.push({agents:[...agents],allow:[...allow],disallow:[...disallow]});agents=[];allow=[];disallow=[];seenRules=false;};
 for(const line of String(body||"").split(/\r?\n/)){
  const txt=line.split("#")[0].trim();
  if(!txt){if(agents.length)flush();continue;}
  const m=/^([A-Za-z-]+)\s*:\s*(.*)$/.exec(txt);if(!m)continue;
  const key=m[1].toLowerCase(),value=m[2].trim();
  if(key==="user-agent"){if(seenRules)flush();agents.push(value.toLowerCase());continue;}
  if(key==="allow"||key==="disallow"){
   seenRules=true;if(key==="allow")allow.push(value);else disallow.push(value);
  }
 }
 flush();
 let groupsSelected=groups.filter(g=>g.agents.some(a=>a!=="*"&&UA.toLowerCase().includes(a)));
 if(!groupsSelected.length)groupsSelected=groups.filter(g=>g.agents.includes("*"));
 if(!groupsSelected.length)return true;
 const decisions=[];
 for(const g of groupsSelected){
  for(const d of g.disallow)if(d&&path.startsWith(d))decisions.push({length:d.length,allow:false});
  for(const d of g.allow)if(d&&path.startsWith(d))decisions.push({length:d.length,allow:true});
 }
 decisions.sort((a,b)=>b.length-a.length||Number(b.allow)-Number(a.allow));
 return decisions[0]?.allow??true;
}
export async function fetchClinicHtml(url,opts={},robotsCache=new Map(),htmlCache=new Map()){
 const u=validatedUrl(url);
 if(!u)return {status:"not_verified",reason:"invalid_url"};
 const robotsKey=u.origin;
 if(!robotsCache.has(robotsKey)){
  robotsCache.set(robotsKey,(async()=>{
   const r=await safeRequest(u.origin+"/robots.txt",opts);
   if(r.status===404)return {ok:true,rules:""};
   if(r.status!==200||!r.response)return {ok:false,reason:r.error||"robots_unavailable_"+r.status};
   const body=await r.response.text();
   return {ok:true,rules:body.slice(0,100000)};
  })());
 }
 const robots=await robotsCache.get(robotsKey);
 if(!robots.ok)return {status:"not_verified",reason:robots.reason};
 if(!allowedByRobots(robots.rules,u.pathname))return {status:"not_verified",reason:"robots_disallowed"};
 if(!htmlCache.has(u.toString())){
  htmlCache.set(u.toString(),(async()=>{
   if(opts.delayMs)await sleep(opts.delayMs);
   const r=await safeRequest(u.toString(),opts);
   if(r.status!==200||!r.response)return {status:"not_verified",reason:r.error||"http_"+r.status};
   const ct=String(r.response.headers?.get("content-type")||"").toLowerCase();
   if(ct&&!ct.includes("text/html")&&!ct.includes("text/plain"))return {status:"not_verified",reason:"not_html"};
   const size=Number(r.response.headers?.get("content-length")||0);
   if(size>500000)return {status:"not_verified",reason:"html_too_large"};
   const body=await r.response.text();
   if(body.length>500000)return {status:"not_verified",reason:"html_too_large"};
   return {status:"fetched",url:r.url,body};
  })());
 }
 return htmlCache.get(u.toString());
}
export function assessOfficialHtml(clinic,page){
 if(page.status!=="fetched")return {status:"not_verified",reason:page.reason||"page_not_loaded"};
 const clean=String(page.body||"").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ")
  .replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/\s+/g," ");
 const flat=norm(clean),name=norm(clinic.clinic_name),phone=digits(clinic.db_phone);
 const nameMatch=name.length>=3&&flat.includes(name);
 const phoneMatch=phone.length>=9&&Array.from(clean.matchAll(/(?<!\d)(?:\+?82[-.\s]?|0)\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g),m=>digits(m[0])).some(p=>p===phone||p.replace(/^82/,"0")===phone);
 const road=/([가-힣0-9]+(?:대로|로|길))\s*(\d+(?:-\d+)?)/.exec(clinic.db_address||"");
 const streetMatch=Boolean(road&&Array.from(clean.matchAll(/([가-힣0-9]+(?:대로|로|길))\s*(\d+(?:-\d+)?)(?![\d-])/g),m=>norm(m[1])+":"+m[2]).includes(norm(road[1])+":"+road[2]));
 const confirmed=nameMatch&&(phoneMatch||streetMatch);
 return {status:confirmed?"verified_direct":"not_verified",reason:confirmed?"name_and_independent_contact_on_official_page":"insufficient_official_identity_evidence",
  name_match:nameMatch,phone_match:phoneMatch,street_match:streetMatch,evidence_url:page.url};
}
export async function verifyDiscoveredClinics(matches,{concurrency=4,limit=100,request=fetch,dns=lookup,delayMs=600}={}){
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>6||limit>1000||limit<1)throw Error("unsafe worker limits");
 const selected=matches.slice(0,limit),results=new Array(selected.length);
 const robotsCache=new Map(),htmlCache=new Map();
 let cursor=0;
 async function runner(){
  while(cursor<selected.length){
   const i=cursor++,m=selected[i],c=m.candidates[0];
   try{
    const page=await fetchClinicHtml(c.candidate_url,{request,dns,delayMs},robotsCache,htmlCache);
    results[i]={clinic_id:m.clinic_id,clinic_name:m.clinic_name,row_index:m.row_index,candidate_url:c.candidate_url,
     source_url:c.source_url,source:c.source_system==="HIRA"?"HIRA official registry candidate + direct clinic-site attempt":"OpenStreetMap ODbL candidate + direct clinic-site attempt",
     ...assessOfficialHtml(m,page)};
   }catch(e){results[i]={clinic_id:m.clinic_id,candidate_url:c.candidate_url,
      source_url:c.source_url,status:"not_verified",reason:"verification_error"};}
  }
 }
 await Promise.all(Array.from({length:Math.min(concurrency,selected.length)},runner));
 return results;
}
