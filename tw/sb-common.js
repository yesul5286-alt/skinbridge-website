/* ===== 설정 ===== */
const LINE_ID = "@911xoyoc";          // 스킨 브릿지 LINE 공식 계정 ID
const LIFF_ID = "2012557390-efGtDTc1"; // LIFF 앱 "Skin Bridge 申請" (주소 https://www.skinbridgekorea.com/apply/, 친구 추가 Aggressive)
const SHEET_URL = "https://script.google.com/macros/s/AKfycbz-YzlW7zmdNgjbvBS_gRTcaHsQduwrXHz3MZAIV4KG3RXmCTUjdIHjwKn8uxBQqBY39g/exec"; // 구글 시트 "Skin Bridge 신청서" 웹 앱
const IS_SITE = /(^|\.)skinbridgekorea\.com$/.test(location.hostname); // 실제 홈페이지에서만 true
let TWD_RATE = 41.6, FX_DATE = "";   // 1 NT$ = 41.6원(2026.11) = 예비값. 실제 값은 /tw/data/fx.json(매일 자동 갱신)에서 읽음

/* ===== 데이터 ===== */
const REGIONS = ["首爾","釜山","濟州","大邱"];
const CATS = ["電波拉提","微針","膠原增生","肌膚管理","雷射","肉毒"];
const CONCERNS = ["拉提","毛孔","痘痘","痘疤","色素","輪廓","皺紋","彈力","身體雕塑"];
const TREATS = ["Ultherapy","Thermage","Potenza","Rejuran","ONDA","肉毒","玻尿酸","InMode","水光","線雕","抽脂"];
const TRAITS = ["院長親診","女醫師","全預約制","私人空間","拉提專門","中文諮詢","可辦退稅","車站直達"];
const LANGS = [["中文","中"],["英文","英"],["日文","日"]];

/* 병원마다 정하는 것
   perk : 예약하면 주는 서비스(없으면 "")
   camp : 체험단(없으면 null)
     end    마감일, target 대상 시술, cats 시술 분류, example 예시 여부
     tiers  혜택 단계(위에서부터 큰 혜택) — type: "free" 또는 할인율 숫자, quota 인원, influencer 인플루언서 한정, items 무료 시술 내용 */
const CLINICS = [
  { id:"selena", name:"SELENA", region:"首爾", area:"弘大", tone:"t1", example:false,
    rating:"4.9", reviews:339,
    tags:["中文諮詢","週日也看診","外國顧客同價"],
    address:"弘大入口站 8 號出口正前方・Kakao Friends 所在大樓 9 樓",
    langs:"韓・繁中・簡中・日・英",
    about:"所有設備皆為原廠正品認證，價格事先公開，外國顧客與韓國顧客同價。",
    policy:"不提供睡眠麻醉、鼻部填充、線雕。",
    more:"https://skinbridgekorea.com/selena-tw/",
    menu:[
      {n:"鳳凰電波 Thermage FLX", s:"眼周 225 發", krw:1089000},
      {n:"鳳凰電波 Thermage FLX", s:"眼周 450 發", krw:1790000},
      {n:"鳳凰電波 Thermage FLX", s:"全臉 600 發", krw:1990000},
      {n:"Potenza 微針電波", s:"", krw:null},
      {n:"Juvelook 膠原增生", s:"", krw:null},
      {n:"Volnewmer 電波拉提", s:"", krw:null},
      {n:"Ultherapy PRIME 音波拉提", s:"", krw:null},
    ],
    perk:"舒緩保濕護理 1 次", perkExample:true,
    station:"弘大入口站 8 號出口",
    features:[
      {icon:"train",  label:"8 號出口步行 1 分鐘"},
      {icon:"shield", label:"設備原廠正品認證"},
      {icon:"chat",   label:"繁中・簡中・日・英諮詢"},
      {icon:"tag",    label:"外國顧客同價"},
      {icon:"cal",    label:"週日也看診"},
      {icon:"list",   label:"價格事先公開"},
    ],
    intro:"SELENA 位於弘大入口站 8 號出口正前方。所有設備皆為原廠正品認證，價格事先公開，外國顧客與韓國顧客同價。\n不提供睡眠麻醉、鼻部填充、線雕，只建議真正需要的療程。",
    fields:["電波拉提","音波拉提","微針","膠原增生","肌膚管理"],
    doctors:[
      {name:"Lee Sang-kyung", role:"代表院長", tags:["臨床經歷 10 年以上","Potenza Key Doctor","Juvelook Key Doctor","Volnewmer Key Doctor"]},
    ],
    hours:null, hoursExample:true,
    monthly:{ month:"11 月", note:"VAT 另計", example:false, items:[
      {n:"鳳凰電波 Thermage FLX", s:"眼周 225 發", krw:1089000},
      {n:"鳳凰電波 Thermage FLX", s:"眼周 450 發", krw:1790000},
      {n:"鳳凰電波 Thermage FLX", s:"全臉 600 發", krw:1990000},
    ]},
    camp:{ end:"2026-11-30", target:"Potenza・Juvelook・Volnewmer", cats:["微針","膠原增生","電波拉提"], example:true,
      tiers:[
        {type:"free", quota:2,  influencer:true,  items:"Potenza 微針電波 1 次"},
        {type:20,     quota:3,  influencer:true},
        {type:15,     quota:5,  influencer:false},
        {type:10,     quota:10, influencer:false},
        {type:5,      quota:20, influencer:false},
      ]}},
  { id:"gangnam-a", name:"江南 範例診所 A", region:"首爾", area:"江南", tone:"t3", example:true,
    tags:["中文諮詢"], address:"（範例）江南站附近", langs:"韓・繁中", about:"範例內容。", policy:"", more:"",
    menu:[{n:"音波拉提",s:"",krw:null},{n:"肉毒除皺",s:"",krw:null}],
    perk:"肉毒 1 部位", camp:{ end:"2026-11-25", target:"音波拉提", cats:["電波拉提"], example:true,
      tiers:[{type:20, quota:2, influencer:true},{type:10, quota:5, influencer:false}]}},
  { id:"busan-b", name:"釜山 範例診所 B", region:"釜山", area:"西面", tone:"t5", example:true,
    tags:["中文諮詢"], address:"（範例）西面站附近", langs:"韓・繁中", about:"範例內容。", policy:"", more:"",
    menu:[{n:"水光肌膚管理",s:"",krw:null},{n:"皮秒雷射",s:"",krw:null}],
    perk:"", camp:{ end:"2026-11-28", target:"水光肌膚管理", cats:["肌膚管理"], example:true,
      tiers:[{type:"free", quota:1, influencer:true, items:"水光肌膚管理 1 次"},{type:15, quota:5, influencer:false},{type:5, quota:10, influencer:false}]}},
  { id:"jeju-c", name:"濟州 範例診所 C", region:"濟州", area:"濟州市", tone:"t2", example:true,
    tags:["中文諮詢"], address:"（範例）濟州市", langs:"韓・繁中", about:"範例內容。", policy:"", more:"",
    menu:[{n:"皮秒雷射",s:"",krw:null}],
    perk:"術後鎮靜面膜", camp:null},
  { id:"daegu-d", name:"大邱 範例診所 D", region:"大邱", area:"東城路", tone:"t4", example:true,
    tags:["中文諮詢"], address:"（範例）東城路", langs:"韓・繁中", about:"範例內容。", policy:"", more:"",
    menu:[{n:"肉毒除皺",s:"",krw:null}],
    perk:"", camp:{ end:"2026-12-05", target:"肉毒除皺", cats:["肉毒"], example:true,
      tiers:[{type:10, quota:5, influencer:false},{type:5, quota:10, influencer:false}]}},
];

/* ===== 도우미 ===== */
const $ = s => document.querySelector(s);
const clinicOf = id => CLINICS.find(c => c.id === id);
const today = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const daysLeft = end => Math.round((new Date(end + "T00:00:00") - today()) / 864e5);
const won = n => "₩" + n.toLocaleString("en-US");
const twd = n => "≈ NT$" + (Math.round(n / TWD_RATE / 10) * 10).toLocaleString("en-US");
const esc = s => String(s).replace(/[&<>"]/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
const exTag = c => c.example ? '<span class="ex">範例</span>' : "";

const ICON = {
  train:'<path d="M7 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z"/><path d="M4 11h16M9 21l-2 0 2-4M15 21h2l-2-4"/><circle cx="8.5" cy="14" r=".6"/><circle cx="15.5" cy="14" r=".6"/>',
  shield:'<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6Z"/><path d="m8.8 12 2.3 2.3 4.2-4.6"/>',
  chat:'<path d="M4 5h16v11H9l-5 4Z"/><path d="M8 9.5h8M8 12.5h5"/>',
  tag:'<path d="M3.5 12.5V4h8.5l8.5 8.5-8.5 8.5Z"/><circle cx="8" cy="8.5" r="1.3"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  list:'<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>'
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.list}</svg>`;
const DAYS = ["週一","週二","週三","週四","週五","週六","週日"];
const HOME_URL = /\/apply\//.test(location.pathname) ? "/tw/" : "#";
const stars = n => "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
const tierLabel = t => t.type === "free" ? "免費體驗" : `${t.type}% OFF`;
const tierKey = t => t.type === "free" ? "free" : String(t.type);

/* 체험단 목록은 병원 데이터에서 만든다
   (2026-11-14) 모든 제휴 병원이 기본으로 '全療程 10% OFF·인원 제한 없음·매달 말일 마감' 체험단을 가진다.
   병원이 따로 넣은 다른 단계(예: 셀레나 무료 1명)는 그 병원 마감일까지 함께 보인다.
   quota 0 = 인원 제한 없음(名額不限). */
const STD_RATE = 10;
const STD_NOTES = "【合作發布要求】\n1. 到院當天發布 Instagram 限時動態 1 則，並標註 @skinbridge_kr\n2. 體驗後 1 週內發布 Instagram 貼文 1 則：照片 5 張以上、內文 200 字以上\n3. 貼文加入共同創作者：@skinbridge_kr\n4. 追蹤帳號：@skinbridge_kr\n5. 限時動態與貼文皆須標示「#合作」（或使用 Instagram「付費合作」標籤）";
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthEnd = () => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
const tierRank = t => t.type === "free" ? 1000 : Number(t.type) || 0;
let CAMPS = [];
function campFor(c){
  /* 2026-12-02(11/30 감사): '예시'로 표시된 혜택(camp.example)은 실제 고객 화면에 쓰지 않음. 예시 병원은 미리보기에서만 */
  const own = c.camp && (!c.camp.example || (c.example && !IS_SITE)) && Array.isArray(c.camp.tiers) ? c.camp.tiers : [];
  if (c.example) {
    return !IS_SITE && own.length && c.camp.end ? { end: c.camp.end, target: c.camp.target, cats: c.camp.cats, tiers: own, example: true } : null;
  }
  const ownOpen = own.length > 0 && c.camp.end && daysLeft(c.camp.end) >= 0;
  const std = ownOpen ? own.find(t => tierKey(t) === String(STD_RATE)) : null;
  const extras = ownOpen ? own.filter(t => tierKey(t) !== String(STD_RATE)) : [];
  const tiers = [...extras, { type: STD_RATE, quota: 0, all: true, influencer: false, items: "", notes: (std && std.notes) || STD_NOTES }]
    .sort((a, b) => tierRank(b) - tierRank(a));
  return { end: monthEnd(), target: (ownOpen && c.camp.target) || "全療程 10% OFF", cats: (ownOpen && c.camp.cats) || [], tiers, example: false };
}
function buildCamps(){ CAMPS = CLINICS.map(c => [c, campFor(c)]).filter(([, k]) => k).map(([c, k]) => ({
  id: c.id, clinic: c.id, tone: c.tone, end: k.end, cats: k.cats || [], target: k.target,
  example: c.example || k.example, tiers: k.tiers,
  title: `${c.name} 體驗團`,
  quota: k.tiers.some(t => !t.quota) ? 0 : k.tiers.reduce((s, t) => s + t.quota, 0),
  best: tierLabel(k.tiers[0])
})); }
const quotaTxt = q => q ? `招募 <span class="num">${q}</span> 名` : "名額不限";
buildCamps();

/* 관리자 시트의 최신 병원 데이터를 읽는다.
   2026-12-02: 서버(Apps Script)가 캐시가 비었을 때 6초 넘게 걸려 예전 6초 제한에 걸리면 이 파일의 예시 데이터(範例診所)가 고객에게 보였다.
   - 기다리는 시간 20초
   - 성공한 데이터는 이 브라우저에 보관(localStorage "sb-data", 14일) → 다음 방문 첫 화면부터 그 데이터, 서버 실패 때도 그 데이터
   - 이 파일의 예시 병원(example:true)은 고객 화면에 쓰지 않음 */
const DATA_URL = SHEET_URL ? SHEET_URL + "?action=data" : "";
function normClinic(c){
  return Object.assign({ tone:"t1", tags:[], menu:[], features:null, doctors:[], photos:[], fields:null, perk:"", camp:null,
    address:"", langs:"", about:"", policy:"", more:"", area:"", region:"首爾" }, c);
}
async function loadData(){
  if (!DATA_URL) return false;
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), DATA_WAIT);
    const r = await fetch(DATA_URL, { signal: ctl.signal }); clearTimeout(timer);
    const j = await r.json();
    if (!j || !Array.isArray(j.clinics) || !j.clinics.length) return !!DATA_CACHED;
    CLINICS.splice(0, CLINICS.length, ...j.clinics.map(normClinic));
    buildCamps();
    try { localStorage.setItem("sb-data", JSON.stringify({ t: Date.now(), clinics: j.clinics })); } catch (_) {}
    return true;
  } catch (_) { return !!DATA_CACHED; }   /* 서버 실패: 보관해 둔 데이터가 있으면 그걸로 계속 */
}
const DATA_WAIT = 20000;
let DATA_CACHED = false;
(function primeData(){
  try {
    const c = JSON.parse(localStorage.getItem("sb-data") || "null");
    if (c && Array.isArray(c.clinics) && c.clinics.length && Date.now() - c.t < 14 * 864e5) {
      CLINICS.splice(0, CLINICS.length, ...c.clinics.map(normClinic)); DATA_CACHED = true; buildCamps(); return;
    }
  } catch (_) {}
  const real = CLINICS.filter(c => !c.example);   /* 보관 데이터가 없으면 예시 병원은 빼고 시작 */
  CLINICS.splice(0, CLINICS.length, ...real); buildCamps();
})();
const bg = (c, i) => { const u = c.photos && c.photos[i || 0]; return u ? ` style="background-image:url('${String(u).replace(/['"()\\]/g, "")}')"` : ""; };
const openCamps = () => CAMPS.filter(k => daysLeft(k.end) >= 0);
const campOf = id => openCamps().find(k => k.clinic === id);
/* 2026-12-02 체험단 카드 문구(A1 시안 선택): 시트 campHook·campSub 칸이 있으면 그것, 없으면 아래 기본값, 그것도 없으면 특색 시술 첫 줄·특징 첫 줄.
   문구는 시트의 특징·요약 칸에서 뽑음(최상급 표현 빼기). 숫자 주장은 병원 상세에 '院方統計' 표시가 있음. */
const CAMP_HOOK = { selena:["Potenza Key Doctor 院長","弘大站 1 分鐘・365 天看診"], drtunes:["清潭獨棟・全預約制","分層拉提・慢齡理念"],
  ajour:["線雕 7,000+ 例","江南站地下直達・平日至 21:00"], t1:["Thermage 指導委員院長","設備 20 多種・可辦退稅"],
  violacell:["到院 1:1 AI 膚況分析","可當天施術・正品用量證明"], dasibom:["正直・正品・正量","新村站直連・與韓國人同價"],
  arden:["院長 100% 親自操作","VIP 獨立診療室・可中文翻譯"], sinsang:["皮膚＋整形 兩層一次看","週五夜診至 21:00"],
  dadosan:["5 層獨棟・一人一間診室","3 科專科醫師團隊"], oganacell:["皮膚科專科醫師 8 位","1:1 客製皮膚矯正"] };
const campHook = c => c.campHook || (CAMP_HOOK[c.id] || [])[0] || (c.programs && c.programs[0] && c.programs[0].title) || "全療程 10% OFF";
const campSub = c => c.campSub || (CAMP_HOOK[c.id] || [])[1] || (c.features && c.features[0] && (c.features[0].label || c.features[0])) || "";
/* 마감 표시: 7일 이내일 때만 'M/D 截止'(매달 반복되는 D-day는 진짜 마감처럼 안 보여서 뺌) */
const campDue = k => { const d = daysLeft(k.end); if (d > 7) return ""; const m = String(k.end).match(/\d{4}-(\d{2})-(\d{2})/); return d === 0 ? "今天截止" : m ? `${+m[1]}/${+m[2]} 截止` : "D-" + d; };

const state = { sheet:"", region:"全部", cat:"全部", q:"", cq:"", dirArea:"", dirTab:false, dirN:20, tab:"price", prefill:null, f:{ area:"", concern:"", treat:"", lang:"", trait:"", camp:false, ben:"", sort:"rec" } };

function ddLabel(k){ const d = daysLeft(k.end); return d === 0 ? "今天截止" : "D-" + d; }

function campCard(k){
  const c = clinicOf(k.clinic), d = daysLeft(k.end);
  const inf = k.tiers.filter(t => t.influencer).reduce((s, t) => s + t.quota, 0);
  return `<a class="camp" href="#c-${c.id}">
    ${c.photos && c.photos.length
      ? `<div class="cimg" style="--bg:url('${esc(c.photos[0]).replace(/'/g, "")}')"><img src="${esc(c.photos[0])}" alt="${esc(c.name)}" loading="lazy"></div>`
      : `<div class="cimg ph ${k.tone}"></div>`}
    <div class="cchips">${campDue(k) ? `<span class="dd2 hot">${campDue(k)}</span>` : ""}${k.tiers.map(t => `<span class="best">${tierLabel(t)}</span>`).join("")}</div>
    <span class="loc">${c.region} · ${esc(c.area)}</span>
    <div class="t">${esc(campHook(c))}${k.example ? '<span class="ex">範例</span>' : ""}</div>
    ${campSub(c) ? `<div class="s">${esc(campSub(c))}</div>` : ""}
    <div class="m">${esc(c.name)}${k.quota ? ` · 共 <span class="num">${k.quota}</span> 名` : ""}${inf ? `（網紅 ${inf}）` : ""}</div>
  </a>`;
}
function clinicCard(c){
  const k = campOf(c.id);
  const sub = [c.rating ? `★ <span class="num">${c.rating}</span>` : "", ...c.tags.slice(0,2)].filter(Boolean).join(" · ");
  return `<a class="clinic" href="#c-${c.id}">
    ${c.logo ? `<div class="logo-ph"><img src="${esc(c.logo)}" alt="${esc(c.name)} logo" loading="lazy"></div>`
             : `<div class="ph ${c.tone} ${c.photos && c.photos.length ? "has-img" : ""}"${bg(c)}>${c.region.toUpperCase()}</div>`}
    <div class="bd"><span class="loc">${c.region} · ${esc(c.area)}</span>
      <div class="n">${esc(c.name)}${exTag(c)}</div>
      <div class="s">${sub}</div>
      ${c.perk ? `<div class="perk-s">預約即贈 ${esc(c.perk)}</div>` : ""}
      <div class="go">${k ? `體驗團 ${k.tiers.map(tierLabel).join("・")} · ` : ""}預約諮詢 →</div></div>
  </a>`;
}
function ladder(k){
  return `<ol class="ladder">${k.tiers.map((t, i) => `<li class="lv lv${Math.min(i,2)}">
      <span class="tl">${tierLabel(t)}</span>
      <span class="tq">${t.quota ? `<span class="num">${t.quota}</span> 名` : "名額不限"}</span>
      ${t.influencer ? `<span class="inf">網紅限定</span>` : ""}
      ${t.items ? `<span class="ti">${esc(t.items)}</span>` : ""}
    </li>`).join("")}</ol>`;
}
function perkBox(c){
  return c.perk ? `<div class="perk"><span class="en">BOOKING GIFT</span><b>預約諮詢即贈：${esc(c.perk)}</b>${c.perkExample ? '<span class="ex">範例</span>' : ""}</div>` : "";
}
function chips(list, cur, key){
  return `<div class="chips" role="group">${["全部", ...list].map(v =>
    `<button class="chip ${v === cur ? "on" : ""}" data-${key}="${v}" aria-pressed="${v === cur}">${v}</button>`).join("")}</div>`;
}
function section(en, title, more, body){
  return `<section class="sec"><div class="sh"><div><span class="en">${en}</span><h2>${title}</h2></div>${more ? `<a href="${more}">更多 →</a>` : ""}</div>${body}</section>`;
}

/* ===== 유입 경로·전환 추적 (2026-12-02, 설계: side-session-notes tracking-design-20261202.md) =====
   - 처음 들어온 경로를 localStorage 'sb-src'에 30일 보관. 광고 클릭(fbclid·gclid)이나 utm_source가 새로 오면 덮어씀.
   - sbSrc(): 예약·체험단 제출 때 서버 'src' 칸(시트 41번째 '유입')으로 보낼 한 줄. action=want(名錄)의 src와는 다른 값이니 거기엔 보내지 않음.
   - sbTrack(name, params): Meta 픽셀·GA4. ID가 비어 있으면 아무것도 안 보냄. 운영 주소에서만, ?preview 면 꺼짐.
     name: page_view / view_clinic {clinic} / search {q} / line {page} / form_start / login_start / Lead {clinic, type, id}
   - 메타는 의료 분야 제한이 있어 병원 ID 말고는 보내지 않음(시술명·고민·검색어 X). 클릭 ID 원문은 저장하지 않음(종류만). */
const SB_PIXEL_ID = "";   // 스킨브릿지 메타 픽셀 ID (셀레나 픽셀과 분리, 사용자에게 받으면 넣기)
const SB_GA4_ID = "";     // GA4 측정 ID "G-…"
const SB_TRACK_ON = /(^|\.)skinbridgekorea\.com$/.test(location.hostname) && !/[?&]preview\b/.test(location.search);
const SB_SRC_KEY = "sb-src", SB_SRC_MS = 30 * 864e5;
function sbTagOf(o){
  const PAID = ["cpc", "ppc", "paid", "paid_social", "paidsocial", "ads", "ad", "paidsearch", "paid_search"];
  const s = o.s || "", m = o.m || "", ref = o.ref || "";
  if (o.ck === "gclid" || (s === "google" && PAID.includes(m))) return "#G";
  if (["meta", "facebook", "fb", "ig", "instagram", "threads"].includes(s) && PAID.includes(m)) { const d = String(o.ct || "").replace(/\D/g, ""); return d.length >= 4 ? "#M" + d.slice(-4) : "#M"; }
  if (s === "threads" || /(^|\.)threads\.(net|com)$/.test(ref)) return "#TH";
  if (s === "ig" || s === "instagram" || /(^|\.)instagram\.com$/.test(ref)) return "#IG";
  if (s === "fb" || s === "facebook" || /(^|\.)(facebook|fb|messenger)\.com$/.test(ref)) return "#FB";
  if (s === "line" || /(^|\.)line\.me$/.test(ref)) return "#LINE";
  if (o.ck === "fbclid") return "#M";
  if (/(^|\.)google\./.test(ref)) return "#SEO";
  return "#W";
}
function sbSrcRead(){
  try { const o = JSON.parse(localStorage.getItem(SB_SRC_KEY)); if (o && o.t && Date.now() - Date.parse(o.t) < SB_SRC_MS) return o; } catch (_) {}
  return null;
}
(function sbSrcRecord(){
  try {
    const q = new URLSearchParams(location.search);
    const g = k => (q.get(k) || "").trim().slice(0, 60);
    const ck = ["gclid", "gbraid", "wbraid"].some(k => q.get(k)) ? "gclid" : q.get("fbclid") ? "fbclid" : "";
    let ref = ""; try { ref = new URL(document.referrer).hostname.toLowerCase(); } catch (_) {}
    if (/(^|\.)skinbridgekorea\.com$/.test(ref) || ref === location.hostname || /^access\.line\.me$|^liff\./.test(ref)) ref = "";  // 사이트 안 이동·LINE 로그인 복귀 제외
    const o = { s: g("utm_source").toLowerCase(), m: g("utm_medium").toLowerCase(), c: g("utm_campaign"), ct: g("utm_content"), ck, ref,
                lp: (location.pathname + location.hash).slice(0, 60), t: new Date().toISOString() };
    o.tag = sbTagOf(o);
    const old = sbSrcRead();
    if (!old || ck || o.s) localStorage.setItem(SB_SRC_KEY, JSON.stringify(o));
  } catch (_) {}
})();
function sbSrc(){
  const o = sbSrcRead(); if (!o) return "";
  const clean = v => String(v || "").replace(/[|=\s]+/g, " ").trim();
  return ["tag", "s", "m", "c", "ct", "ck", "ref", "lp", "t"].filter(k => o[k]).map(k => k + "=" + clean(o[k])).join("|").slice(0, 300);
}
let sbTrackReady = false;
function sbTrackInit(){
  if (sbTrackReady) return; sbTrackReady = true;
  if (SB_PIXEL_ID) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
    fbq("init", SB_PIXEL_ID);
  }
  if (SB_GA4_ID) {
    const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(SB_GA4_ID); document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function(){ dataLayer.push(arguments); };
    gtag("js", new Date()); gtag("config", SB_GA4_ID, { send_page_view: false });
  }
}
function sbTrack(name, p){
  if (!SB_TRACK_ON || !(SB_PIXEL_ID || SB_GA4_ID)) return;
  try {
    sbTrackInit(); p = p || {};
    const fb = (...a) => { if (SB_PIXEL_ID && window.fbq) fbq(...a); };
    const ga = (ev, x) => { if (SB_GA4_ID && window.gtag) gtag("event", ev, x || {}); };
    const tag = (sbSrcRead() || {}).tag || "";
    if (name === "page_view") { fb("trackSingle", SB_PIXEL_ID, "PageView"); ga("page_view", { page_location: location.href, page_title: document.title }); }
    else if (name === "view_clinic") { fb("trackSingle", SB_PIXEL_ID, "ViewContent", { content_ids: [p.clinic], content_type: "product" }); ga("view_item", { items: [{ item_id: p.clinic }] }); }
    else if (name === "search") { fb("trackSingle", SB_PIXEL_ID, "Search"); ga("search", { search_term: String(p.q || "").slice(0, 60) }); }
    else if (name === "line") { fb("trackSingle", SB_PIXEL_ID, "Contact"); ga("contact_line", { page: p.page || "", src_tag: tag }); }
    else if (name === "Lead") { fb("trackSingle", SB_PIXEL_ID, "Lead", { content_ids: [p.clinic || ""] }, p.id ? { eventID: String(p.id) } : undefined); ga("generate_lead", { clinic: p.clinic || "", lead_type: p.type || "", src_tag: tag }); }
    else { fb("trackSingleCustom", SB_PIXEL_ID, name); ga(name, {}); }
  } catch (_) {}
}
