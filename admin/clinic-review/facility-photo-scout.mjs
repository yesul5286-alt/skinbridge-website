/*
 * Skinbridge facility photo scout — OFFICIAL site metadata ONLY.
 * No downloading image bytes, hotlinking or publishing. All picks need visual/rights review.
 */
import {isIP} from "node:net";

const POSITIVE = /(?:interior|exterior|facility|lobby|reception|waiting|tour|showroom|clinic.?inside|hospital.?interior|environment|inside|front.?desk|space|병원내부|병원외관|외관|간판|내부전경|대기실|접수대|리셉션|병원환경|시설안내|병원둘러보기|인테리어|시설사진|診所環境)/i;
const NEGATIVE = /(?:before.?after|after.?before|before|after|patient|doctor|medical.?team|staff|model|portrait|surgery|procedure|treatment|testimonial|review|event|discount|sale|coupon|promotion|popup|poster|banner|logo|icon|sprite|avatar|youtube|kakao|insta|facebook|instagram|원장|의료진|모델|환자|시술전후|비포애프터|시술사진|이벤트|할인|체험단|후기|가격표|광고|포스터|배너|로고|의사)/i;
const FACILITY_PAGE = /(?:facility|interior|exterior|tour|gallery|hospital.view|clinic.view|inside|space|environment|clinic.environment|hospital.info|about.?clinic|introduce.?clinic|병원환경|시설안내|병원둘러보기|병원시설|둘러보기|진료환경|인테리어)/i;
const FACILITY_ANCHOR = /(?:시설|둘러보기|환경|인테리어|내부|외관|오시는 길|병원 소개|진료 공간|clinic|tour|interior|gallery|space|facility|hospital|environment)/i;
const BAD_PAGE = /(?:price|event|consult|booking|contact|notice|review|doctor|team|staff|procedure|treatment|blog|news|login|회원|예약|상담|이벤트|시술|가격|의료진|후기)/i;
const MAX_HTML = 2_000_000;
const UA = "SkinbridgeResearchBot";
const uaHeader = UA + "/0.1 (+https://www.skinbridgekorea.com/)";

export function validateSiteUrl(value) {
  try {
    const u = new URL(String(value||"").trim());
    const host=u.hostname.toLowerCase().replace(/\.$/,"");
    if(!["https:","http:"].includes(u.protocol)||u.username||u.password||u.hash) return "";
    if(!host.includes(".")||host==="localhost"||host.endsWith(".local")||host.endsWith(".internal")||host.endsWith(".localhost")||isIP(host))return "";
    if(u.port&&!["80","443"].includes(u.port))return "";
    return u.href;
  }catch{return "";}
}
const siteHost = u => new URL(u).hostname.toLowerCase().replace(/^www\./,"");
const sameClinicHost=(a,b)=>siteHost(a)===siteHost(b);
const decode=s=>String(s||"").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">");
function attrMap(tag) {
  const attrs={}; const re=/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let m; while((m=re.exec(tag))){attrs[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]??"");}
  return attrs;
}
function officialLink(base,href) {
  try {
    const u=new URL(decode(href),base);
    if(!validateSiteUrl(u.href))return "";
    if(!sameClinicHost(base,u.href))return "";
    u.hash="";return u.href;
  }catch{return "";}
}
function assetLink(base,href) {
  try {
    const u=new URL(decode(href),base);
    if(!validateSiteUrl(u.href))return "";
    u.hash="";return u.href;
  }catch{return "";}
}
function pngOrPhoto(url) {
  const u=new URL(url);
  if(/\.(?:svg|gif|ico|pdf|mp4|webm)(?:$|\?)/i.test(u.pathname))return false;
  if(/(?:\/(?:css|fonts|icons)\/|\/favicon)/i.test(u.pathname))return false;
  return true;
}
function imageScore(candidate,page) {
  const tokens=[candidate.alt,candidate.title,candidate.className,new URL(candidate.url).pathname].join(" ");
  if(NEGATIVE.test(tokens))return null;
  const hasFacilityToken=POSITIVE.test(tokens),facilityPage=FACILITY_PAGE.test(page);
  if(!hasFacilityToken&&!facilityPage)return null;
  const w=Number(candidate.width)||0,h=Number(candidate.height)||0;
  if((w&&w<250)||(h&&h<160))return null;
  const inter=/(?:interior|lobby|reception|waiting|inside|space|hospital.?interior|대기실|접수대|내부|진료실|인테리어|리셉션|診所環境)/i.test(tokens);
  const outer=/(?:exterior|outside|entrance|signboard|facade|building|외관|간판|전경)/i.test(tokens);
  let score=hasFacilityToken?12:0;
  if(facilityPage)score+=8;
  if(inter)score+=6;
  else if(outer)score+=2;
  if(w>=600)score+=2;
  else if(w>=350)score+=1;
  if(candidate.alt)score+=1;
  if(candidate.fromMeta)score-=8;
  if(score<8)return null;
  return {...candidate,score,photo_type:inter?"병원 내부(자동 추정)":outer?"병원 외관·간판(자동 추정)":"병원 시설(자동 추정)"};
}
export function findFacilityLinks(html,pageUrl,{limit=3}={}) {
  const list=[], seen=new Set();
  const re=/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;let m;
  while((m=re.exec(html||""))){
    const attr=attrMap("<a "+m[1]+">");
    const href=officialLink(pageUrl,attr.href||"");
    if(!href||seen.has(href)||href===pageUrl)continue;
    const text=decode(m[2].replace(/<[^>]+>/g," ")).replace(/\s+/g," ");
    const hint=new URL(href).pathname+" "+text+" "+(attr.title||"");
    if(!FACILITY_ANCHOR.test(hint)||BAD_PAGE.test(hint))continue;
    seen.add(href);
    const score=FACILITY_PAGE.test(hint)?10:3;
    list.push({url:href,score});
  }
  return list.sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.url);
}
export function findPhotoCandidates(html,pageUrl) {
  const candidates=[]; const seen=new Set();
  const img=/<img\b[^>]*>/gi;let m;
  while((m=img.exec(html||""))){
    const a=attrMap(m[0]);
    let raw=a["data-src"]||a["data-original"]||a["data-lazy-src"]||a.src||"";
    if((!raw||raw.startsWith("data:"))&&(a["data-srcset"]||a.srcset)) raw=(a["data-srcset"]||a.srcset).split(",").at(-1).trim().split(/\s+/)[0];
    const url=assetLink(pageUrl,raw);
    if(!url||seen.has(url)||!pngOrPhoto(url))continue;
    seen.add(url);
    const result=imageScore({
      url,alt:a.alt||"",title:a.title||"",className:[a.class||"",a.id||""].join(" "),
      width:a.width,height:a.height,fromMeta:false
    },pageUrl);
    if(result)candidates.push(result);
  }
  // Images embedded in inline CSS; only use them on an identified facilities page.
  if(FACILITY_PAGE.test(pageUrl)){
    const css=/background(?:-image)?\s*:\s*[^;>]*url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
    while((m=css.exec(html||""))){
      const url=assetLink(pageUrl,m[1]);if(!url||seen.has(url)||!pngOrPhoto(url))continue;
      seen.add(url);
      const r=imageScore({url,alt:"",title:"",className:"",fromMeta:false},pageUrl);
      if(r)candidates.push(r);
    }
  }
  return candidates.sort((a,b)=>b.score-a.score);
}
export function robotsPolicy(raw,userAgent=UA) {
  let groups=[],current={ua:[],rules:[],delay:0};
  const push=()=>{if(current.ua.length)groups.push(current);current={ua:[],rules:[],delay:0};};
  for(const line of String(raw||"").split(/\r?\n/)){
    const clean=line.split("#")[0].trim(), pos=clean.indexOf(":");
    if(pos<0)continue;
    const key=clean.slice(0,pos).toLowerCase().trim(), value=clean.slice(pos+1).trim();
    if(key==="user-agent"){if(current.rules.length||current.delay)push();current.ua.push(value.toLowerCase());}
    else if(key==="allow"||key==="disallow"){if(current.ua.length&&value)current.rules.push({allow:key==="allow",path:value});}
    else if(key==="crawl-delay"&&current.ua.length){const n=Number(value);if(Number.isFinite(n)&&n>0)current.delay=Math.min(20,n);}
  }
  push();
  const ua=userAgent.toLowerCase();
  let chosen=groups.filter(g=>g.ua.some(x=>x!=="*"&&ua.includes(x)));
  if(!chosen.length)chosen=groups.filter(g=>g.ua.includes("*"));
  const rules=chosen.flatMap(g=>g.rules),delay=Math.max(0,...chosen.map(g=>g.delay));
  const allows=path=>{
    let winning=null,weight=-1;
    for(const rule of rules){
      let source=rule.path.replace(/[|\\{}()[\]^$+?.]/g,"\\$&").replace(/\*/g,".*");
      if(rule.path.endsWith("$"))source=source.slice(0,-2)+"$";
      let re;try{re=new RegExp("^"+source);}catch{continue;}
      if(!re.test(path))continue;
      const n=rule.path.replace(/\*/g,"").length;
      if(n>weight||(n===weight&&rule.allow)){winning=rule.allow;weight=n;}
    }
    return winning!==false;
  };
  return {allows,crawlDelayMs:delay*1000};
}
async function request(url,fetcher,timeoutMs) {
  let current=url;
  for(let i=0;i<3;i++){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs);
    try{
      const r=await fetcher(current,{headers:{"User-Agent":uaHeader,"Accept":"text/html,text/plain;q=0.9,*/*;q=0.2"},redirect:"manual",signal:ctrl.signal});
      if([301,302,303,307,308].includes(r.status)){
        const loc=r.headers?.get?.("location");
        if(!loc)throw new Error("redirect_without_location");
        const next=officialLink(url,new URL(loc,current).href);
        if(!next)throw new Error("redirect_official_host_mismatch");
        current=next;continue;
      }
      const type=r.headers?.get?.("content-type")||"";
      if((r.status===200||r.status===404||r.status===410)&&(/text\/|application\/html|application\/xhtml|^$/.test(type))){
        const clen=Number(r.headers?.get?.("content-length")||"0");
        if(clen>MAX_HTML)throw new Error("response_too_large");
        const body=(await r.text()).slice(0,MAX_HTML);
        return {status:r.status,body,url:current};
      }
      return {status:r.status,body:"",url:current};
    }finally{clearTimeout(timer);}
  }
  throw new Error("too_many_redirects");
}
const wait=ms=>ms>0?new Promise(r=>setTimeout(r,ms)):Promise.resolve();
/**
 * Discover ONE photo URL from an already verified official clinic website.
 * Does not fetch image bytes, does not grant permission, and never publishes.
 */
export async function discoverFacilityPhoto(website,{
  fetcher=fetch,maxPages=3,timeoutMs=8000,minDelayMs=1200,sleep=wait
}={}) {
  const site=validateSiteUrl(website);
  const base={candidate_url:"",source_page_url:"",photo_type:"",rights_status:"unverified",
    permission_evidence_url:"",selection_status:"not_found",note:"공식 시설 사진을 찾지 못함; 수동 확인 필요"};
  if(!site)return {...base,selection_status:"invalid_official_url",note:"공식 사이트 URL 형식 오류/비공개 네트워크 URL"};
  try{
    const robot=await request(new URL("/robots.txt",site).href,fetcher,timeoutMs);
    if(robot.status!==200&&robot.status!==404&&robot.status!==410)
      return {...base,selection_status:"robots_unavailable",note:"robots.txt 접근 실패/금지로 검색 중단"};
    const policy=robot.status===200?robotsPolicy(robot.body):{allows:()=>true,crawlDelayMs:0};
    const delay=Math.max(minDelayMs,policy.crawlDelayMs);
    if(!policy.allows(new URL(site).pathname||"/"))return {...base,selection_status:"robots_blocked",note:"robots.txt 규칙으로 공식 페이지 접근 금지"};
    const pages=[site],visited=new Set(),photos=[];
    while(pages.length&&visited.size<Math.max(1,Math.min(maxPages,4))){
      const page=pages.shift();
      if(visited.has(page)||!policy.allows(new URL(page).pathname||"/"))continue;
      if(visited.size)await sleep(delay);
      visited.add(page);
      let response;
      try{response=await request(page,fetcher,timeoutMs);}catch{continue;}
      if(response.status!==200)continue;
      const found=findPhotoCandidates(response.body,response.url);
      for(const f of found)photos.push({...f,pageUrl:response.url});
      if(visited.size===1)for(const u of findFacilityLinks(response.body,response.url,{limit:3}))if(!visited.has(u))pages.push(u);
    }
    photos.sort((a,b)=>b.score-a.score);
    if(!photos.length)return {...base,selection_status:visited.size?"not_found":"fetch_failed",note:"공식 홈페이지 이미지 메타데이터에서 시설 사진 미발견"};
    const first=photos[0];
    return {candidate_url:first.url,source_page_url:first.pageUrl,photo_type:first.photo_type,
      rights_status:"unverified",permission_evidence_url:"",
      selection_status:"auto_candidate_needs_visual_review",
      note:"공식 홈페이지 HTML에서 자동 추정. 실제 시설 여부, 권리자·상업적 사용 허가, 지점 일치 여부를 직접 검증해야 함."};
  }catch(e){
    return {...base,selection_status:"fetch_failed",note:"수집 실패(접근 제한·시간 초과 등): "+String(e.message||e).slice(0,130)};
  }
}
