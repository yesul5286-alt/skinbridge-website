/*
 * One-shot OSM (ODbL) clinic website candidate discovery.
 * OSM entries are candidate URLs only. Never interpret OSM or a search snippet
 * as independent proof that a clinic owns a site or offers a treatment.
 */
export const OSM_ATTRIBUTION="© OpenStreetMap contributors (ODbL) https://www.openstreetmap.org/copyright";
const BBOX=[37.40,126.70,37.75,127.25];
const qbox=BBOX.join(",");
export const OSM_QUERY=[
 "[out:json][timeout:60];(",
 'nwr["website"]["healthcare"~"^(clinic|doctor|hospital|dermatologist)$"]('+qbox+');',
 'nwr["contact:website"]["healthcare"~"^(clinic|doctor|hospital|dermatologist)$"]('+qbox+');',
 'nwr["website"]["amenity"~"^(clinic|doctors|hospital)$"]('+qbox+');',
 'nwr["contact:website"]["amenity"~"^(clinic|doctors|hospital)$"]('+qbox+');',
 ");out center tags;"
].join("");

const norm=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^가-힣a-z0-9]/g,"").replace(/의원$/,"");
const onlyDigits=s=>String(s||"").replace(/\D/g,"");
export function asPublicWebsite(s){
 try {
  const u=new URL(String(s||"").trim());
  if(!["https:","http:"].includes(u.protocol)||u.username||u.password||u.port)return null;
  const h=u.hostname.toLowerCase();
  if(!h.includes(".")||h==="localhost"||h.endsWith(".local")||
     /^(\d+\.?){4}$/.test(h)||["facebook.com","instagram.com","blog.naver.com","map.naver.com","place.map.kakao.com","youtube.com","youtu.be"].some(x=>h===x||h.endsWith("."+x)))return null;
  u.hash="";return u.toString();
 }catch{return null;}
}
function distanceMeters(a,b,c,d){
 const R=6371000, rad=x=>x*Math.PI/180, dy=rad(c-a),dx=rad(d-b);
 const h=Math.sin(dy/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(dx/2)**2;
 return R*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function matchOsmCandidates(directory,osm,completedIds=new Set(),{scopeIds=null,maxPerClinic=3}={}){
 if(!directory||!Array.isArray(directory.cols)||!Array.isArray(directory.rows)||!Array.isArray(osm?.elements))
  throw new Error("Directory or OSM snapshot malformed");
 const col=Object.fromEntries(directory.cols.map((k,i)=>[k,i]));
 for(const k of ["id","name","lat","lng","partner","tel","addr"])
  if(!(k in col))throw new Error("Missing directory column "+k);
 const scope=scopeIds?new Set(scopeIds):null, mapped=new Map();
 const clinics=directory.rows.map((row,row_index)=>({
  clinic_id:row[col.id],clinic_name:row[col.name],row_index,phone:row[col.tel],address:row[col.addr],
  lat:Number(row[col.lat]),lng:Number(row[col.lng]),partner:row[col.partner]
 })).filter(x=>!x.partner&&!completedIds.has(x.clinic_id)&&(!scope||scope.has(x.clinic_id))&&Number.isFinite(x.lat)&&Number.isFinite(x.lng));
 const osmSites=[];
 for(const e of osm.elements){
  const t=e.tags||{},website=asPublicWebsite(t.website||t["contact:website"]||t.url);
  const lat=Number(e.lat??e.center?.lat),lng=Number(e.lon??e.center?.lon);
  if(!website||!Number.isFinite(lat)||!Number.isFinite(lng)||!e.type||!e.id)continue;
  const name=t["name:ko"]||t.name||t["official_name:ko"]||t.official_name||"";
  const phone=t["contact:phone"]||t.phone||"",n=norm(name);
  if(!n&&!onlyDigits(phone))continue;
  osmSites.push({osm_type:e.type,osm_id:e.id,name,phone,lat,lng,website,n});
 }
 for(const c of clinics){
  const names=norm(c.clinic_name),phone=onlyDigits(c.phone),hits=[];
  for(const o of osmSites){
   // Strict match within walking distance; a shared network brand alone is insufficient.
   const d=distanceMeters(c.lat,c.lng,o.lat,o.lng);
   if(d>250)continue;
   const nameExact=names.length>=3&&names===o.n;
   const phoneExact=phone.length>=9&&phone===onlyDigits(o.phone);
   if(!nameExact&&!phoneExact)continue;
   hits.push({candidate_url:o.website,source_url:"https://www.openstreetmap.org/"+o.osm_type+"/"+o.osm_id,
    osm_type:o.osm_type,osm_id:o.osm_id,name_match:nameExact,phone_match:phoneExact,
    distance_m:Math.round(d),candidate_status:"osm_candidate_unverified",
    discovery_source:"openstreetmap",rights:OSM_ATTRIBUTION});
  }
  hits.sort((a,b)=>Number(b.name_match&&b.phone_match)-Number(a.name_match&&a.phone_match)||a.distance_m-b.distance_m);
  const unique=[],domains=new Set();
  for(const x of hits){
    const domain=new URL(x.candidate_url).hostname;
    if(domains.has(domain))continue;
    domains.add(domain);unique.push(x);
    if(unique.length>=maxPerClinic)break;
  }
  if(unique.length)mapped.set(c.clinic_id,{clinic_id:c.clinic_id,clinic_name:c.clinic_name,
   row_index:c.row_index,db_phone:c.phone,db_address:c.address,candidates:unique});
 }
 return {schema_version:"skinbridge.homepage-candidate-discovery.v1",
  matched_clinics:mapped.size,eligible_clinics:clinics.length,
  source_element_count:osmSites.length,attribution:OSM_ATTRIBUTION,
  matches:[...mapped.values()]};
}
