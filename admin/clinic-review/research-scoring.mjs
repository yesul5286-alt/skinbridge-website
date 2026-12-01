/* Research-only prioritization. Scores evidence completeness, NOT medical quality or authorization to refer. */
export const official = (status,url)=>String(status||"").startsWith("verified") && Boolean(url);
const recorded = (status,url)=>status==="official_site_listed" && Boolean(url);
export function assessClinic(r){
  const site=r.official_homepage||{}, services=r.services||{}, hours=r.hours||{}, ig=r.instagram||{}, photo=r.representative_photo||{};
  const website=official(site.status,site.url) && Boolean(site.evidence_url);
  const treatments=website && recorded(services.status,services.evidence_url) && Array.isArray(services.categories) && services.categories.length>0;
  const timetable=website && recorded(hours.status,hours.evidence_url) && Array.isArray(hours.days) && hours.days.some(Boolean);
  const instagram=website && official(ig.status,ig.account_url) && Boolean(ig.evidence_url);
  const photoCandidate=Boolean(photo.candidate_url)&&Boolean(photo.source_page_url);
  const photoRights=photoCandidate && photo.rights_status==="permission_documented" && Boolean(photo.permission_evidence_url);
  const warnings=Array.isArray(r.warnings)?r.warnings:[];
  const hasConflict=Boolean(site.review_required)||String(site.status||"").includes("conflict")||warnings.some(x=>/충돌|불일치|다른 병원|주소 상이|전화 상이|branch conflict|mismatch/i.test(String(x)));
  const score=Number(website)*30+Number(treatments)*25+Number(timetable)*20+Number(instagram)*10+Number(photoCandidate)*10+Number(photoRights)*5;
  return {
    clinic_id:r.clinic_id,score,max_score:100,
    website,treatments,timetable,instagram,photo_candidate:photoCandidate,photo_rights:photoRights,
    needs_manual_review:hasConflict,
    website_content_stage:!website?"unverified":hasConflict?"manual_review":!treatments||!timetable?"needs_enrichment":"research_ready",
    public_photo_allowed:photoRights&&!hasConflict,
    booking_link_allowed:false,
    medical_specialty_certified:false,
    note:"Research completeness only. Not patient booking clearance, foreign-patient registration verification, medical quality, or permission to publish."
  };
}
