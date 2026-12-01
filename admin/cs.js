/* Skin Bridge 관리자 — 예약 CS 작업함 (2026-12-02)
 * admin.js 가 불러온다. 서버 함수: adminCsList / adminCsPreview / adminCsMove / adminCsSave / adminCsTake / adminCsAlt / adminCsUndo (Code.gs)
 * 설계: skin-bridge/예약UX/2-CS자동화-설계.md — 상태 버튼은 지금 상태에서 갈 수 있는 것만, 고객 메시지는 미리보기 후 보냄,
 * 확정은 확정 일시·주소가 있어야, 비제휴는 유치등록·협력 확인 후에만. */
(function(){
const $ = s => document.querySelector(s);
const h = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const call = (fn, ...a) => new Promise((ok, no) => google.script.run.withSuccessHandler(ok).withFailureHandler(no)[fn](...a));
const FLOW = ["새 신청", "확인 중", "고객 확인 필요", "일정 조정", "예약 확정", "방문 완료"];
const ENDS = ["진행 불가", "취소", "노쇼"];
const TPL_OF = { "고객 확인 필요":"T2 추가 정보 요청", "일정 조정":"T3 일정 조정", "예약 확정":"T4 예약 확정", "진행 불가":"T5 예약 불가·대안 여부", "취소":"T8 취소 확인" };
let D = null, cur = null, filter = "진행 중", busy = false;

const toLocal = s => String(s || "").replace(" ", "T").slice(0, 16);
const fromLocal = s => String(s || "").replace("T", " ");
const parse = s => { const m = String(s || "").match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) - 9 * 3600e3 : NaN; };
const nowMs = () => Date.now();
function left(x){
  if (!x.due) return "";
  const hrs = (parse(x.due) - nowMs()) / 3600e3;
  if (x.overdue) return `<span class="cs-late">${Math.max(1, Math.round(-hrs))}시간 지남</span>`;
  return hrs < 24 ? `${Math.max(0, Math.round(hrs))}시간 남음` : `${Math.round(hrs / 24)}일 남음`;
}
const FILTERS = {
  "진행 중": x => !["방문 완료", "노쇼", "진행 불가"].includes(x.state) && !(x.state === "취소" && !x["다음 작업"]) || (x.state === "진행 불가" && x["다음 작업"]),
  "지연": x => x.overdue,
  "내 담당": x => x["담당자"] === D.me && FILTERS["진행 중"](x),
  "미배정": x => !x["담당자"] && FILTERS["진행 중"](x),
  "비제휴": x => x["병원 유형"] === "비제휴" && FILTERS["진행 중"](x),
  "곧 방문": x => x.state === "예약 확정" && parse(x.visit) - nowMs() < 2 * 864e5,
  "종료": x => !FILTERS["진행 중"](x)
};

/* 전체 작업함(자세히). 2026-12-02부터 첫 화면은 아래 '단순 화면'(할 일 탭)이고, 이 화면은 카드의 '자세히'·'전체 목록'으로 연다 */
async function open(rid){
  document.getElementById("wrap").classList.add("cs-on");
  const ed = $("#editor");
  ed.innerHTML = `<div class="cs-top"><button class="btn sm" id="csBack">← 할 일로</button><h2>예약 CS · 전체</h2><span id="csStat" class="hint"></span><button class="btn sm" id="csReload">새로고침</button></div>
    <div id="csWarn"></div><div class="cs-grid"><div class="cs-side"><div class="cs-fil" id="csFil"></div><div id="csList"><p class="empty">불러오는 중…</p></div></div><div id="csDet" class="cs-det"><p class="empty">왼쪽에서 예약을 고르세요.</p></div></div>`;
  await load();
  if (rid && D) { cur = D.rows.find(r => r.rid === rid) || null; if (cur && !FILTERS[filter](cur)) filter = "종료"; draw(); }
}
async function load(keep){
  try { D = await call("adminCsList"); }
  catch (e) {
    const m = String(e && e.message || e);
    $("#csList").innerHTML = `<p class="err-box">${/adminCsList/.test(m) ? "서버(Apps Script)에 예약 CS 코드가 아직 없어요. Code.gs 를 새 버전으로 배포해 주세요." : h(m)}</p>`;
    return;
  }
  if (keep && cur) cur = D.rows.find(r => r.rid === cur.rid) || null;
  const tick = D.lastTick ? (parse(D.now) - parse(D.lastTick)) / 60000 : Infinity;
  $("#csStat").innerHTML = `이번 달 LINE ${D.quota.used || 0}/200건${D.quota.at ? ` (${h(D.quota.at)} 기준)` : ""}`;
  $("#csWarn").innerHTML = [
    tick > 60 ? `<p class="cs-warnbox">자동 점검이 ${D.lastTick ? "1시간 넘게 멈춰 있어요" : "아직 꺼져 있어요"}. 기한 알림·전날 알림·재시도가 안 돼요 → 시트 메뉴 [Skin Bridge 발송] → '예약 CS: 자동 점검 켜기'</p>` : "",
    D.quota.stop ? `<p class="cs-warnbox">이번 달 LINE 무료 건수를 다 써서 자동 발송이 멈췄어요. 고객 안내는 LINE 1:1 채팅으로 해 주세요.</p>` : (D.quota.used >= 160 ? `<p class="cs-warnbox">LINE ${D.quota.used}건 사용 — 190건부터 방문 후 안내가 멈춰요.</p>` : "")
  ].join("");
  draw();
}
function draw(){
  $("#csFil").innerHTML = Object.keys(FILTERS).map(k => `<button class="${k === filter ? "on" : ""}" data-f="${k}">${k} ${D.rows.filter(FILTERS[k]).length}</button>`).join("");
  const list = D.rows.filter(FILTERS[filter]).sort((a, b) => (parse(a.due) || 9e15) - (parse(b.due) || 9e15));
  $("#csList").innerHTML = list.length ? list.map(x => `<button class="cs-item ${cur && cur.rid === x.rid ? "on" : ""}" data-rid="${h(x.rid)}">
      <span class="cs-l1"><b>${h(x["이름"] || x["LINE 이름"])}</b> · ${h(x["병원"])}<span class="cs-due">${left(x)}</span></span>
      <span class="cs-l2"><span class="cs-chip st">${h(x.state)}</span>${x["병원 유형"] === "비제휴" ? '<span class="cs-chip np">비제휴</span>' : ""}${String(x["알림 수신"]).indexOf("수신 불가") === 0 ? '<span class="cs-chip bad">LINE 수신 불가</span>' : ""}${h(x["다음 작업"])}</span>
      <span class="cs-l2">${h(x["담당자"] ? x["담당자"].split("@")[0] : "미배정")} · ${h(x.rid)}</span></button>`).join("")
    : `<p class="empty">해당 없음</p>`;
  drawDet();
}
function field(k, label, type, ph){
  const v = cur[k] || "";
  if (type === "area") return `<label class="f">${label}<textarea data-k="${k}" rows="2" placeholder="${h(ph || "")}">${h(v)}</textarea></label>`;
  if (type === "dt") return `<label class="f">${label}<input type="datetime-local" data-k="${k}" value="${h(toLocal(k === "확정 방문 일시" ? cur.visit : v))}"></label>`;
  return `<label class="f">${label}<input data-k="${k}" value="${h(v)}" placeholder="${h(ph || "")}"></label>`;
}
function drawDet(){
  const x = cur, box = $("#csDet");
  if (!x) { box.innerHTML = `<p class="empty">왼쪽에서 예약을 고르세요.</p>`; return; }
  const np = x.np || null, idx = FLOW.indexOf(x.state);
  const lineSt = !x.hasLine ? "LINE 없음" : String(x["알림 수신"] || "받음");
  const addr = (D.clinicAddr || {})[x["병원 id"]] || "";
  box.innerHTML = `
    <div class="cs-head"><h3>${h(x["이름"] || x["LINE 이름"])} <span class="cs-chip">${h(x.rid)}</span>${x["병원 유형"] === "비제휴" ? '<span class="cs-chip np">비제휴</span>' : '<span class="cs-chip">제휴</span>'}</h3>
      <p class="hint">LINE ${h(x["LINE 이름"])} · 알림 <b class="${lineSt === "받음" ? "" : "cs-bad"}">${h(lineSt)}</b> · 담당 ${x["담당자"] ? h(x["담당자"]) : "<b>미배정</b>"} ${x["담당자"] === D.me ? "" : `<button class="btn sm" data-a="take">내가 맡기</button>`}</p></div>
    <ol class="cs-steps">${FLOW.map((s, i) => `<li class="${s === x.state ? "cur" : idx > i ? "done" : ""}">${s}</li>`).join("")}${ENDS.includes(x.state) ? `<li class="cur end">${h(x.state)}</li>` : ""}</ol>
    <div class="cs-boxes">
      <div class="cs-box next"><h4>다음 작업</h4>
        <input data-k="다음 작업" value="${h(x["다음 작업"])}" placeholder="(없음)">
        <label class="f">처리 기한(한국 시간)<input type="datetime-local" data-k="처리 기한" value="${h(toLocal(x.due))}"></label>
        <div class="cs-row">${left(x)}<span style="flex:1"></span>
          ${x.state === "확인 중" ? `<button class="btn sm" data-a="asked">병원에 문의함(24시간)</button>` : ""}
          ${x["다음 작업"] ? `<button class="btn sm" data-a="clear">다음 작업 완료</button>` : ""}</div></div>
      <div class="cs-box"><h4>병원</h4><b>${h(x["병원"])}</b><div class="hint">${h(x["병원 id"])}${x["병원 유형"] === "비제휴" ? " · 협력 조건 미확정 — 예약·혜택 약속 금지" : ""}</div></div>
      <div class="cs-box"><h4>희망 (고객 입력, 미확정)</h4><b>${h(String(x["희망 날짜"]).slice(0, 10))} ${h(x["희망 시간"])}</b><div class="hint">${h(x["시술·체험단"])}</div></div>
      <div class="cs-box"><h4>생년월일 (병원 전달용)</h4><b>${h(String(x["생년월일(전원)"] || x["출생 연도"] || "—").split(",").join(" / "))}</b><div class="hint">본인 먼저, 인원 수만큼</div></div>
      <div class="cs-box"><h4>마지막 고객 연락</h4>${h(x["마지막 고객 연락"] || "—")}<div class="hint">상태 바뀐 때 ${h(x["마지막 상태 변경"])}</div></div>
    </div>
    ${x["고객 입력"] ? `<div class="cs-box cs-cust"><h4>고객이 보낸 내용</h4><pre>${h(x["고객 입력"])}</pre></div>` : ""}
    ${x["피부 고민"] ? `<details class="cs-box"><summary>신청 내용 전체</summary><pre>${h(x["피부 고민"])}</pre></details>` : ""}
    ${np ? `<fieldset class="cs-np"><legend>비제휴 확인 (순서대로)</legend>
      <div class="grid">
        <label class="f">1. 외국인환자 유치기관 등록<select data-np="reg">${["미확인", "등록", "미등록", "확인 불가"].map(o => `<option ${np.reg === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>
        <label class="f">확인 일자·출처<input data-np="regSrc" value="${h(np.regSrc)}" placeholder="예: 12/03 의료해외진출 사이트 조회"></label>
        <label class="f">2. 병원 협력 의향<select data-np="coop">${["미확인", "있음", "없음", "답 없음"].map(o => `<option ${np.coop === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>
        <label class="f">3. 조건(수수료·혜택)<select data-np="cond">${["미정", "확정"].map(o => `<option ${np.cond === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>
      </div><p class="hint">1·2가 '등록'·'있음'이 되기 전에는 예약 확정이 잠겨요. 3이 확정되기 전에는 고객에게 혜택·할인을 말하지 않아요.</p></fieldset>` : ""}
    <fieldset><legend>확정·안내 정보 (병원이 확인해 준 값만)</legend><div class="grid">
      ${field("확정 방문 일시", "확정 방문 일시(한국)", "dt")}
      <label class="f">확정 주소<input data-k="확정 주소" value="${h(x["확정 주소"])}" placeholder="${h(addr || "병원 주소")}">${addr && !x["확정 주소"] ? `<button class="btn sm cs-fill" data-a="addr">병원 정보 주소 넣기</button>` : ""}</label>
      ${field("확인된 비용", "확인된 비용(비우면 메시지에서 빠짐)", "", "예: 諮詢費 免費")}
      ${field("확인된 준비사항", "확인된 준비사항(비우면 빠짐)", "", "예: 請攜帶護照")}
      ${field("필요 항목", "고객에게 받을 정보(한 줄에 하나, 번체)", "area", "希望時段\n同行人數")}
      ${field("병원 제안 시간", "병원 제안 시간(한 줄에 하나)", "area", "2026-12-05 14:00\n2026-12-06 11:00")}
      ${field("불가 사유", "불가 사유(내부용, 고객에게 안 감)", "")}
    </div><div class="cs-row"><span class="msg" id="csMsg"></span><button class="btn" data-a="save">저장</button></div></fieldset>
    ${x.state === "진행 불가" && String(x["대안 희망"]).indexOf("예") === 0 ? `<fieldset><legend>대안 제휴 병원 추천 (고객이 「想看推薦」을 누름)</legend>
      <label class="f">추천 병원(한 줄에 하나, 번체 — 제휴 병원만)<textarea id="csAlt" data-k="대안 추천" rows="3" placeholder="SELENA：弘大入口站 8 號出口">${h(x["대안 추천"])}</textarea></label>
      <div class="cs-row"><span style="flex:1"></span><button class="btn pri" data-a="alt">T9 미리보기·보내기</button></div></fieldset>` : ""}
    <div class="cs-moves">${(x.moves || []).map(s => `<button class="btn ${s === "예약 확정" ? "pri" : ENDS.includes(s) ? "del" : ""}" data-to="${h(s)}">→ ${h(s)}${TPL_OF[s] ? " · 고객 안내" : ""}</button>`).join("") || `<span class="hint">더 바꿀 수 없는 상태예요.</span>`}</div>
    <div class="cs-box"><h4>이력</h4><ul class="cs-tl">${(x.events || []).slice().reverse().map(e => `<li><span class="hint">${h(e[0])}</span> <b>${h(String(e[1]).split("@")[0])}</b> ${h(e[2])} · ${h(e[3])} <span class="${/실패|보류/.test(e[4]) ? "cs-bad" : "hint"}">${h(e[4])}</span></li>`).join("") || `<li class="hint">아직 없음</li>`}</ul>
      ${x["발송 기록"] ? `<details><summary>발송 기록</summary><pre>${h(x["발송 기록"])}</pre></details>` : ""}</div>`;
}
function readPatch(){
  const p = {};
  document.querySelectorAll("#csDet [data-k]").forEach(i => { p[i.dataset.k] = i.type === "datetime-local" ? fromLocal(i.value) : i.value; });
  if (cur.np) { const o = Object.assign({}, cur.np); document.querySelectorAll("#csDet [data-np]").forEach(i => o[i.dataset.np] = i.value); p["비제휴 확인"] = o; }
  return p;
}
const say = (t, kind) => { const m = $("#csMsg"); if (m) { m.textContent = t; m.className = "msg " + (kind || ""); } };
function modal(html){
  const bg = document.createElement("div"); bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal cs-modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(bg);
  bg.addEventListener("click", e => { if (e.target === bg || e.target.dataset.x) bg.remove(); });
  return bg;
}
async function preview(to){
  const p = readPatch();
  delete p["다음 작업"]; delete p["처리 기한"];        // 상태를 옮기면 다음 작업·기한은 새 상태의 기본값으로
  if (!p["확정 방문 일시"]) delete p["확정 방문 일시"];
  let pv;
  try { pv = await call("adminCsPreview", cur.rid, to, p); } catch (e) { say("미리보기 실패: " + (e.message || e), "err"); return; }
  const canSend = pv.key && pv.line && !pv.notFriend && (!pv.muted || to === "취소");
  const blockMsg = !pv.line ? "LINE userId 가 없어 보낼 수 없어요." : pv.notFriend ? "이 고객은 LINE 친구가 아니거나 차단했어요 — 저장만 하고 1:1 채팅으로 연락하세요." : pv.muted && to !== "취소" ? "고객이 이 예약 알림을 껐어요." : "";
  const lockSave = pv.missing.length && (to === "예약 확정" || to === "T9");
  const bg = modal(`<h3>${to === "T9" ? "대안 병원 추천" : `${h(cur.state)} → ${h(to)}`}</h3>
    ${pv.key ? `<p class="hint">고객에게 갈 LINE · ${h(pv.label)} · 한국 시간 기준, 비어 있는 선택 줄은 자동으로 빠져요</p><pre class="cs-bubble">${h(pv.text)}</pre>` : `<p class="hint">고객 메시지 없이 상태만 바뀌어요.</p>`}
    ${pv.missing.length ? `<p class="cs-bad">먼저 채워야 해요: ${h(pv.missing.join(", "))}</p>` : ""}
    ${blockMsg && pv.key ? `<p class="cs-bad">${h(blockMsg)}</p>` : ""}
    <div class="modal-acts"><button class="btn" data-x="1">닫기</button>
      ${to === "T9" ? "" : `<button class="btn" data-go="0" ${lockSave ? "disabled" : ""}>${pv.key ? "상태만 저장" : "바꾸기"}</button>`}
      ${pv.key ? `<button class="btn pri" data-go="1" ${pv.missing.length || !canSend ? "disabled" : ""}>저장하고 LINE 보내기</button>` : ""}</div>`);
  bg.addEventListener("click", async e => {
    const g = e.target.dataset.go; if (g == null || busy) return;
    busy = true; e.target.disabled = true; e.target.textContent = "처리 중…";
    try {
      const r = to === "T9" ? await call("adminCsAlt", cur.rid, cur.rev, p["대안 추천"]) : await call("adminCsMove", cur.rid, cur.rev, to, p, g === "1");
      bg.remove(); await load(true);
      say(r.sent ? (r.sent.ok ? (r.sent.dup ? "이미 보낸 메시지라 다시 보내지 않았어요." : "저장하고 LINE 보냈어요.") : "상태는 저장했지만 LINE 은 못 보냈어요: " + r.sent.reason) : "저장했어요.", r.sent && !r.sent.ok ? "err" : "ok");
    } catch (err) { bg.remove(); say(String(err.message || err), "err"); }
    finally { busy = false; }
  });
}
document.addEventListener("click", async e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.id === "csOpen") return SIMPLE.start();
  if (!$("#csDet") && !$("#csList")) return;
  if (t.id === "csBack") return NAV.back();
  if (t.id === "csReload") return load(true);
  if (t.dataset.f) { filter = t.dataset.f; return draw(); }
  if (t.dataset.rid && t.classList.contains("cs-item")) { cur = D.rows.find(r => r.rid === t.dataset.rid); return draw(); }
  if (t.dataset.to) return preview(t.dataset.to);
  const a = t.dataset.a; if (!a || busy) return;
  if (a === "addr") { const i = document.querySelector('#csDet [data-k="확정 주소"]'); i.value = (D.clinicAddr || {})[cur["병원 id"]] || ""; t.remove(); return; }
  if (a === "alt") return preview("T9");
  busy = true; t.disabled = true;
  try {
    if (a === "take") await call("adminCsTake", cur.rid);
    else {
      const p = readPatch();
      if (a === "asked") { p["다음 작업"] = "병원 회신 대기"; p["처리 기한"] = fmtK(nowMs() + 24 * 3600e3); }
      if (a === "clear") { p["다음 작업"] = ""; p["처리 기한"] = ""; }
      if (cur.state === "예약 확정" || !p["확정 방문 일시"]) delete p["확정 방문 일시"];   // 확정 후 일시 변경은 [일정 조정]으로
      if (!p["처리 기한"] && a !== "clear") delete p["처리 기한"];
      await call("adminCsSave", cur.rid, cur.rev, p);
    }
    await load(true); say("저장했어요.", "ok");
  } catch (err) { say(String(err.message || err), "err"); }
  finally { busy = false; t.disabled = false; }
});
const fmtK = ms => { const d = new Date(ms + 9 * 3600e3), p = n => String(n).padStart(2, "0"); return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; };

/* ════════ 단순 화면(2026-12-02 사용자 승인 시안: 예약UX/시안-CS작업함-단순.html) ════════
 * 위쪽 탭 3개(할 일·곧 방문·기다리는 중) + 카드마다 할 일 한 줄·버튼 하나. 세부는 '자세히'(위 전체 작업함).
 * 잘못 눌렀을 때: LINE 이 안 가는 버튼은 10초 [되돌리기](서버 adminCsUndo), LINE 이 가는 버튼은 두 번 눌러야 보냄.
 * 뒤로가기: 선택 창 한 단계씩 → 이전 탭 → 병원 관리. Apps Script 안에서는 google.script.history 를 쓴다. */
const NAV = (() => {
  const GH = window.google && google.script && google.script.history;
  let handler = null;
  if (GH) GH.setChangeHandler(e => handler && handler(e.state || null));
  else addEventListener("popstate", e => handler && handler(e.state || null));
  return {
    push: st => GH ? GH.push(st) : history.pushState(st, ""),
    back: () => history.back(),
    on: f => { handler = f; }
  };
})();
const SIMPLE = (() => {
  let tab = "now", stack = [], undoTimer = null, rows = [];
  const fin = x => ["방문 완료", "노쇼"].includes(x.state) || (x.state === "취소" && !x["다음 작업"]) || (x.state === "진행 불가" && !x["다음 작업"]);
  const past = x => x.visit && parse(x.visit) < nowMs();
  /* 2026-12-02 참석 확인: 방문 18시간 전까지 고객이 '會到診'을 안 누르면 '할 일'로 */
  const needAttend = x => x.state === "예약 확정" && !past(x) && !x["참석 확인"] && parse(x.visit) - nowMs() < 18 * 3600e3;
  const lastSaid = x => { const l = String(x["고객 입력"] || "").trim().split("\n").pop() || ""; return l.replace(/^\[[^\]]*\]\s*/, ""); };
  const waitsCustomer = x => (x.state === "고객 확인 필요" && /고객 답 대기/.test(x["다음 작업"])) || (x.state === "일정 조정" && /고객 시간 선택/.test(x["다음 작업"]));
  /* 카드 한 장: [할 일 문장, 버튼들] — 버튼 { t: 글자, a: 동작, sec: 보조 버튼 } */
  function todo(x){
    const nx = String(x["다음 작업"] || ""), np = x["병원 유형"] === "비제휴";
    const ask = [np ? "이 병원에 협력·예약 가능한지 물어보기" : "병원에 이 시간 되는지 물어보기", [{ t: "병원에 물어봤어요", a: "asked" }]];
    if (x.state === "새 신청") return ask;
    if (needAttend(x)) return ["참석 확인이 아직 없어요 → LINE 1:1 채팅으로 확인하기", [{ t: "확인했어요", a: "attendok" }]];
    if (x.state === "예약 확정" && past(x)) return ["왔는지 기록하기", [{ t: "왔어요", a: "came" }, { t: "안 왔어요", a: "noshow", sec: 1 }]];
    if (x.state === "취소" && nx) return ["고객이 취소했어요 → 병원에 알리기", [{ t: "병원에 알렸어요", a: "clear" }]];
    if (x.state === "진행 불가" && nx) return ["고객이 근처 제휴 병원 추천을 원해요", [{ t: "추천 병원 보내기", a: "alt" }]];
    if (/고객 답 확인|고객이 고른|변경 요청/.test(nx)) return [`고객 답: “${lastSaid(x)}” → 병원에 전달하기`, [{ t: "병원에 전달했어요", a: "relayed" }, { t: "병원이 답했어요", a: "answered", sec: 1 }]];
    if (nx === "병원에 문의" || /유치등록/.test(nx)) return ask;
    if (waitsCustomer(x)) return ["고객 답 기다리는 중", []];
    if (["확인 중", "고객 확인 필요", "일정 조정"].includes(x.state)) return ["병원 답 받아서 정리하기", [{ t: "병원이 답했어요", a: "answered" }]];
    return [nx || x.state, []];
  }
  function where(x){
    if (fin(x)) return "";
    if (x.state === "예약 확정" && !past(x)) return needAttend(x) ? "now" : "soon";
    if (x.overdue || x.state === "새 신청" || (x.state === "예약 확정" && past(x)) || x.state === "취소" || x.state === "진행 불가") return "now";
    if (/고객 답 확인|고객이 고른|변경 요청|병원에 문의|유치등록/.test(x["다음 작업"] || "")) return "now";
    return "wait";
  }
  const ago = s => { const ms = nowMs() - parse(s); if (!(ms >= 0)) return ""; const m = Math.round(ms / 60000); return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
  function card(x){
    const [line, btns] = todo(x), np = x["병원 유형"] === "비제휴";
    const when = x.overdue ? "⚠ " + left(x).replace(/<[^>]+>/g, "") : ago(x["마지막 상태 변경"]);
    const att = x.state === "예약 확정" && !past(x) ? (x["참석 확인"] ? " · 참석 확인 ✓" : " · 참석 확인 전") : "";
    const meta = x.visit ? `방문 ${h(x.visit)}${att}` : `희망 ${h(String(x["희망 날짜"]).slice(0, 25))} ${h(x["희망 시간"])}`;
    return `<div class="sc-card ${x.overdue ? "late" : ""}" data-rid="${h(x.rid)}">
      <div class="sc-top"><b>${h(x["이름"] || x["LINE 이름"])}</b> · ${h(x["병원"])}${np ? '<span class="sc-np">비제휴</span>' : ""}${String(x["알림 수신"]).indexOf("수신 불가") === 0 ? '<span class="sc-np bad">LINE 수신 불가</span>' : ""}<span class="sc-when">${h(when)}</span></div>
      <div class="sc-todo">${h(line)}</div>
      <div class="sc-meta">${meta} · ${h(String(x["시술·체험단"]).split("｜")[0])}</div>
      <div class="sc-row">${btns.map(b => `<button class="sc-go ${b.sec ? "sec" : ""}" data-sa="${b.a}">${h(b.t)}</button>`).join("")}<button class="sc-more" data-sa="detail">자세히</button></div></div>`;
  }
  async function start(){
    document.getElementById("wrap").classList.add("cs-on");
    NAV.push({ cs: "simple", tab: "now", sheet: 0 });
    tab = "now"; stack = []; frame();
    await refresh();
  }
  function frame(){
    $("#editor").innerHTML = `<div class="cs-top"><button class="btn sm" data-sa="home">← 병원 관리</button><h2>예약 CS</h2><span id="csStat" class="hint"></span><button class="btn sm" data-sa="stats">숫자</button><button class="btn sm" data-sa="full">전체 목록</button><button class="btn sm" data-sa="reload">새로고침</button></div>
      <div id="csWarn"></div>
      <nav class="sc-tabs" role="tablist"><button data-tab="now">할 일<span class="sc-c" id="scNow"></span></button><button data-tab="soon">곧 방문<span class="sc-c" id="scSoon"></span></button><button data-tab="wait">기다리는 중<span class="sc-c" id="scWait"></span></button></nav>
      <p class="hint" id="scHint"></p><div id="scList"><p class="empty">불러오는 중…</p></div>`;
  }
  async function refresh(){
    if (!document.getElementById("scList")) frame();
    try { D = await call("adminCsList"); }
    catch (e) { const m = String(e && e.message || e); $("#scList").innerHTML = `<p class="err-box">${/adminCsList/.test(m) ? "서버(Apps Script)에 예약 CS 코드가 아직 없어요. Code.gs 를 새 버전으로 배포해 주세요." : h(m)}</p>`; return; }
    rows = D.rows;
    const tick = D.lastTick ? (parse(D.now) - parse(D.lastTick)) / 60000 : Infinity;
    $("#csStat").textContent = `이번 달 LINE ${D.quota.used || 0}/200건`;
    $("#csWarn").innerHTML = (tick > 60 ? `<p class="cs-warnbox">자동 점검이 ${D.lastTick ? "1시간 넘게 멈춰 있어요" : "아직 꺼져 있어요"} → 시트 메뉴 [Skin Bridge 발송] → '예약 CS: 자동 점검 켜기'</p>` : "")
      + (D.quota.stop ? `<p class="cs-warnbox">이번 달 LINE 무료 건수를 다 써서 자동 발송이 멈췄어요. 고객 안내는 LINE 1:1 채팅으로 해 주세요.</p>` : "");
    paint();
  }
  const HINT = { now: "위에서부터 하나씩 누르면 돼요.", soon: "전날 18시에 LINE 알림이 자동으로 가요. 할 일은 없어요.", wait: "병원·고객 답을 기다리는 중이에요. 늦어지면 '할 일'로 자동으로 올라와요." };
  function paint(){
    if (!document.getElementById("scList")) frame();
    const g = { now: [], soon: [], wait: [] };
    rows.forEach(x => { const w = where(x); if (w) g[w].push(x); });
    g.now.sort((a, b) => b.overdue - a.overdue || (parse(a.due) || 9e15) - (parse(b.due) || 9e15));
    g.soon.sort((a, b) => parse(a.visit) - parse(b.visit));
    $("#scNow").textContent = g.now.length; $("#scNow").classList.toggle("red", g.now.some(x => x.overdue));
    $("#scSoon").textContent = g.soon.length; $("#scWait").textContent = g.wait.length;
    document.querySelectorAll(".sc-tabs [data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
    $("#scHint").textContent = HINT[tab];
    $("#scList").innerHTML = g[tab].map(card).join("") || `<p class="empty">${tab === "now" ? "지금 할 일이 없어요." : tab === "soon" ? "곧 방문할 고객이 없어요." : "기다리는 건이 없어요."}</p>`;
    paintSheet();
  }
  /* 선택 창(아래에서 올라오는 창). 단계마다 기록 → 뒤로가기로 한 단계씩 닫힘 */
  function sheet(html){ stack.push(html); NAV.push({ cs: "simple", tab, sheet: stack.length }); paintSheet(); }
  function paintSheet(){
    let bg = document.getElementById("scBg");
    const top = stack[stack.length - 1];
    if (!top) { if (bg) bg.remove(); return; }
    if (!bg) { bg = document.createElement("div"); bg.id = "scBg"; bg.className = "sc-bg"; document.body.appendChild(bg); }
    bg.innerHTML = `<div class="sc-sheet" role="dialog" aria-modal="true"><button class="sc-back" data-sa="back">← ${stack.length > 1 ? "이전 단계" : "닫기"}</button>${top}</div>`;
  }
  function closeAll(){ const n = stack.length; stack = []; paintSheet(); if (n) history.go(-n); }
  NAV.on(st => {
    if (!st || !st.cs) {   // 단순 화면보다 더 뒤로: 병원 관리로
      stack = []; paintSheet(); document.getElementById("wrap").classList.remove("cs-on");
      $("#editor").innerHTML = `<p class="empty">왼쪽에서 병원을 고르거나 새 병원을 추가하세요.</p>`; return;
    }
    if (st.cs === "full") return;
    if (st.cs === "stats") return stats(st.days || 30);
    const want = st.sheet || 0;
    if (stack.length > want) { stack.length = want; paintSheet(); return; }
    tab = st.tab || "now";
    if (!document.getElementById("scList")) { frame(); refresh(); } else paint();
  });
  function toast(text, undoId){
    let el = document.getElementById("scToast");
    if (!el) { el = document.createElement("div"); el.id = "scToast"; el.className = "sc-toast"; document.body.appendChild(el); }
    clearTimeout(undoTimer);
    el.innerHTML = `<span>${h(text)}</span>${undoId ? `<button data-sa="undo" data-u="${h(undoId)}">되돌리기</button>` : ""}`;
    el.classList.add("on");
    undoTimer = setTimeout(() => el.classList.remove("on"), undoId ? 10000 : 4000);
  }
  const X = rid => rows.find(r => r.rid === rid);
  async function run(btn, fn, okText){
    if (busy) return; busy = true; const label = btn.textContent; btn.disabled = true; btn.textContent = "처리 중…";
    try {
      const r = await fn(); closeAll(); await refresh();
      const sent = r && r.sent;
      if (sent && !sent.ok) toast("저장했지만 LINE 은 못 보냈어요: " + sent.reason);
      else toast(okText, r && r.undoId);
    } catch (e) { btn.disabled = false; btn.textContent = label; alertBox(String(e && e.message || e)); }
    finally { busy = false; }
  }
  const alertBox = text => {
    const bg = document.createElement("div"); bg.className = "modal-bg";
    bg.innerHTML = `<div class="modal" role="alertdialog"><p>${h(text)}</p><div class="modal-acts"><button class="btn pri">확인</button></div></div>`;
    document.body.appendChild(bg); bg.querySelector("button").addEventListener("click", () => bg.remove()); bg.querySelector("button").focus();
  };
  /* LINE 이 가는 버튼: 처음 누르면 '정말 보낼까요?'로 바뀌고, 한 번 더 눌러야 보냄 */
  function sure(btn){ if (btn.dataset.sure) return true; btn.dataset.sure = "1"; btn.textContent = "정말 보낼까요? 한 번 더 누르면 고객에게 LINE 이 가요"; btn.classList.add("warn"); return false; }
  const LABEL = { oksend: "확정하고 고객에게 알리기", othersend: "고객에게 고르라고 보내기", asksend: "고객에게 물어보기", nosend: "고객에게 알리기", altsend: "추천 보내기" };
  let pvTimer = null;
  function preview(x, patch){
    clearTimeout(pvTimer);
    pvTimer = setTimeout(async () => { try { const pv = await call("adminCsPreview", x.rid, "예약 확정", patch); const el = document.getElementById("scPv"); if (el) el.textContent = pv.text; } catch (e) {} }, 400);
  }
  function choose(x){
    sheet(`<h3>${h(x["이름"] || x["LINE 이름"])} · ${h(x["병원"])}</h3><p class="sc-q">병원이 뭐라고 했나요?</p>
      <div class="sc-choice"><button class="sc-go" data-sa="okform" data-r="${h(x.rid)}">이 시간 가능해요</button>
      <button class="sc-go sec" data-sa="otherform" data-r="${h(x.rid)}">다른 시간을 제안했어요</button>
      <button class="sc-go sec" data-sa="askform" data-r="${h(x.rid)}">고객에게 더 물어볼 게 있대요</button>
      <button class="sc-go sec" data-sa="noform" data-r="${h(x.rid)}">안 된대요</button></div>`);
  }
  document.addEventListener("click", async e => {
    if (e.target.id === "scBg") return history.back();
    const b = e.target.closest("[data-sa],.sc-tabs [data-tab]"); if (!b) return;
    if (b.dataset.tab) { if (b.dataset.tab !== tab) { tab = b.dataset.tab; NAV.push({ cs: "simple", tab, sheet: 0 }); paint(); } return; }
    const a = b.dataset.sa, holder = b.closest("[data-rid]"), rid = b.dataset.r || (holder && holder.dataset.rid);
    const x = rid && X(rid), v = id => (document.getElementById(id) || {}).value || "";
    if (a === "back" || a === "home") return history.back();
    if (a === "reload") return refresh();
    if (a === "full") { NAV.push({ cs: "full" }); return open(); }
    if (a === "stats") { NAV.push({ cs: "stats", days: 30 }); return stats(30); }
    if (a === "days") { const d = Number(b.dataset.d); NAV.push({ cs: "stats", days: d }); return stats(d); }
    if (a === "detail") { NAV.push({ cs: "full", rid }); return open(rid); }
    if (a === "undo") {
      b.disabled = true;
      try { await call("adminCsUndo", b.dataset.u); document.getElementById("scToast").classList.remove("on"); await refresh(); toast("되돌렸어요"); }
      catch (err) { alertBox(String(err && err.message || err)); }
      return;
    }
    if (!x) return;
    const name = x["이름"] || x["LINE 이름"], np = x["병원 유형"] === "비제휴";
    const in24 = () => fmtK(nowMs() + 24 * 3600e3);
    if (a === "asked") {
      const p = { "다음 작업": np ? "병원 협력·예약 답 대기" : "병원 회신 대기", "처리 기한": in24() };
      return run(b, () => x.state === "새 신청" ? call("adminCsMove", x.rid, x.rev, "확인 중", p, false) : call("adminCsSave", x.rid, x.rev, p), `${name}: '기다리는 중'으로 옮겼어요`);
    }
    if (a === "relayed") {
      const p = { "다음 작업": "병원 회신 대기", "처리 기한": in24() };
      return run(b, () => x.state === "고객 확인 필요" ? call("adminCsMove", x.rid, x.rev, "확인 중", p, false) : call("adminCsSave", x.rid, x.rev, p), `${name}: '기다리는 중'으로 옮겼어요`);
    }
    if (a === "clear") return run(b, () => call("adminCsSave", x.rid, x.rev, { "다음 작업": "", "처리 기한": "" }), `${name}: 처리 끝`);
    if (a === "attendok") return run(b, () => call("adminCsSave", x.rid, x.rev, { "참석 확인": "담당자 확인 " + fmtK(nowMs()) }), `${name}: 참석 확인했어요`);
    if (a === "came") return run(b, () => call("adminCsMove", x.rid, x.rev, "방문 완료", {}, false), `${name}: 방문 완료 — 다음 날 11시에 방문 후 안내가 자동으로 가요`);
    if (a === "noshow") return run(b, () => call("adminCsMove", x.rid, x.rev, "노쇼", {}, false), `${name}: 노쇼로 기록했어요(고객에게 메시지 없음)`);
    if (a === "answered") return choose(x);
    if (a === "okform") {
      const addr = x["확정 주소"] || (D.clinicAddr || {})[x["병원 id"]] || "";
      return sheet(`<h3>예약 확정</h3><p class="sc-q">두 가지만 확인해 주세요.</p>
        <label class="f">방문 날짜·시간(한국 시간)<input type="datetime-local" id="scDt"></label>
        <label class="f">주소${addr ? " (병원 정보에서 자동)" : ""}<input id="scAddr" value="${h(addr)}" placeholder="병원 주소"></label>
        ${np ? `<label class="chk"><input type="checkbox" id="scReg"> 외국인환자 유치기관 등록을 확인했어요</label><label class="chk"><input type="checkbox" id="scCoop"> 병원이 협력하기로 했어요</label>` : ""}
        <details class="sc-in"><summary>비용·준비사항 적기(선택 — 병원이 알려 준 것만)</summary><label class="f">비용<input id="scFee" placeholder="예: 諮詢費 免費"></label><label class="f">준비사항<input id="scPrep" placeholder="예: 請攜帶護照"></label></details>
        <details class="sc-in"><summary>고객에게 갈 LINE 보기</summary><pre class="cs-bubble" id="scPv">날짜를 고르면 보여요</pre></details>
        <button class="sc-go" data-sa="oksend" data-r="${h(x.rid)}" disabled>${LABEL.oksend}</button>`);
    }
    if (a === "otherform") return sheet(`<h3>다른 시간 제안</h3><p class="sc-q">병원이 말한 시간을 골라 주세요(최대 3개).</p>
        <label class="f">시간 1<input type="datetime-local" class="scProp"></label><label class="f">시간 2(선택)<input type="datetime-local" class="scProp"></label><label class="f">시간 3(선택)<input type="datetime-local" class="scProp"></label>
        <button class="sc-go" data-sa="othersend" data-r="${h(x.rid)}" disabled>${LABEL.othersend}</button>`);
    if (a === "askform") return sheet(`<h3>고객에게 더 물어보기</h3><p class="sc-q">병원이 더 알고 싶어 하는 걸 한 줄에 하나씩(번체로) 적어 주세요.</p>
        <label class="f">물어볼 것<textarea id="scNeed" rows="3" placeholder="希望時段&#10;同行人數"></textarea></label>
        <button class="sc-go" data-sa="asksend" data-r="${h(x.rid)}" disabled>${LABEL.asksend}</button>`);
    if (a === "noform") return sheet(`<h3>예약이 안 된대요</h3><p class="sc-q">고객에게 '이번엔 어렵다, 원하면 근처 제휴 병원을 소개한다'고 보내요.</p>
        <label class="f">이유(내부용, 고객에게 안 감)<input id="scWhy" placeholder="예: 12월 예약 마감"></label>
        <button class="sc-go" data-sa="nosend" data-r="${h(x.rid)}">${LABEL.nosend}</button>`);
    if (a === "alt") return sheet(`<h3>근처 제휴 병원 추천</h3><p class="sc-q">추천할 제휴 병원을 한 줄에 하나씩(번체로) 적어 주세요.</p>
        <label class="f">추천 병원<textarea id="scAlt" rows="3" placeholder="SELENA：弘大入口站 8 號出口"></textarea></label>
        <button class="sc-go" data-sa="altsend" data-r="${h(x.rid)}" disabled>${LABEL.altsend}</button>`);
    if (a === "oksend") {
      if (np && !(document.getElementById("scReg").checked && document.getElementById("scCoop").checked)) return alertBox("비제휴 병원은 등록 확인과 협력 확인을 먼저 체크해 주세요.");
      if (!sure(b)) return;
      const p = { "확정 방문 일시": fromLocal(v("scDt")), "확정 주소": v("scAddr").trim(), "확인된 비용": v("scFee").trim(), "확인된 준비사항": v("scPrep").trim() };
      if (np) p["비제휴 확인"] = Object.assign({}, x.np || {}, { reg: "등록", coop: "있음", regSrc: (x.np && x.np.regSrc) || "단순 화면에서 확인 " + fmtK(nowMs()) });
      return run(b, () => call("adminCsMove", x.rid, x.rev, "예약 확정", p, true), `${name}: 확정 LINE 을 보냈어요 — '곧 방문'으로 옮겼어요`);
    }
    if (a === "othersend") { if (!sure(b)) return; const t = [...document.querySelectorAll(".scProp")].map(i => fromLocal(i.value)).filter(Boolean).join("\n");
      return run(b, () => call("adminCsMove", x.rid, x.rev, "일정 조정", { "병원 제안 시간": t }, true), `${name}: 고객에게 시간 고르기를 보냈어요`); }
    if (a === "asksend") { if (!sure(b)) return; return run(b, () => call("adminCsMove", x.rid, x.rev, "고객 확인 필요", { "필요 항목": v("scNeed").trim() }, true), `${name}: 고객에게 물어봤어요`); }
    if (a === "nosend") { if (!sure(b)) return; return run(b, () => call("adminCsMove", x.rid, x.rev, "진행 불가", { "불가 사유": v("scWhy").trim() }, true), `${name}: 고객에게 알렸어요`); }
    if (a === "altsend") { if (!sure(b)) return; return run(b, () => call("adminCsAlt", x.rid, x.rev, v("scAlt")), `${name}: 추천 병원을 보냈어요`); }
  });
  /* 입력이 다 차야 보내기 버튼이 켜짐 + 확정 미리보기. 입력을 바꾸면 '정말 보낼까요?'는 처음으로 */
  document.addEventListener("input", () => {
    const go = document.querySelector("#scBg .sc-go[data-sa$='send']"); if (!go) return;
    const x = X(go.dataset.r), v = id => (document.getElementById(id) || {}).value || "";
    if (go.dataset.sa === "oksend") { go.disabled = !(v("scDt") && v("scAddr").trim()); if (v("scDt")) preview(x, { "확정 방문 일시": fromLocal(v("scDt")), "확정 주소": v("scAddr"), "확인된 비용": v("scFee"), "확인된 준비사항": v("scPrep") }); }
    if (go.dataset.sa === "othersend") go.disabled = !document.querySelector(".scProp").value;
    if (go.dataset.sa === "asksend") go.disabled = !v("scNeed").trim();
    if (go.dataset.sa === "altsend") go.disabled = !v("scAlt").trim();
    if (go.dataset.sure) { delete go.dataset.sure; go.classList.remove("warn"); go.textContent = LABEL[go.dataset.sa]; }
  });
  /* 숫자 화면: 최근 30·90일 신청 기준 */
  async function stats(days){
    $("#editor").innerHTML = `<div class="cs-top"><button class="btn sm" data-sa="back">← 할 일로</button><h2>예약 CS · 숫자</h2>
      <span class="sc-days">${[30, 90].map(d => `<button class="btn sm ${d === days ? "pri" : ""}" data-sa="days" data-d="${d}">최근 ${d}일</button>`).join("")}</span></div>
      <div id="stBox"><p class="empty">계산 중…</p></div>`;
    let S;
    try { S = await call("adminCsStats", days); }
    catch (e) { const m = String(e && e.message || e); $("#stBox").innerHTML = `<p class="err-box">${/adminCsStats/.test(m) ? "서버(Apps Script)에 숫자 기능이 아직 없어요. Code.gs 를 새 버전으로 배포해 주세요." : h(m)}</p>`; return; }
    const pct = v => v == null ? "—" : v + "%";
    const T = (big, label, sub, warn) => `<div class="st-tile ${warn ? "warn" : ""}"><b>${big}</b><span>${h(label)}</span>${sub ? `<small>${h(sub)}</small>` : ""}</div>`;
    const sent = Object.keys(S.sent || {}).sort().map(k => `${k} ${S.sent[k]}건`).join(" · ") || "없음";
    $("#stBox").innerHTML = `<p class="hint">최근 ${S.days}일 동안 들어온 예약 ${S.total}건 기준이에요(체험단 제외). 건수가 적으면 비율은 참고만 해 주세요.</p>
      <div class="st-grid">
        ${T(S.total, "예약 신청", `제휴 ${S.partner} · 비제휴 ${S.nonpartner}`)}
        ${T(pct(S.confirmRate), "예약 확정률", `확정 ${S.confirmed}건`)}
        ${T(S.firstReplyHoursMedian == null ? "—" : S.firstReplyHoursMedian + "시간", "첫 처리까지(중간값)", `담당자가 처음 손댄 ${S.firstReplyCount}건 기준`, S.firstReplyHoursMedian > 2)}
        ${T(S.overdueNow, "지금 기한 지난 건", "할 일 탭의 빨간 건", S.overdueNow > 0)}
        ${T(pct(S.visitRate), "방문 완료율", `방문 ${S.visited} · 노쇼 ${S.noshow}`)}
        ${T(pct(S.noshowRate), "노쇼율", "", S.noshowRate > 10)}
        ${T(pct(S.cancelRate), "취소율", `취소 ${S.canceled}건`)}
        ${T(pct(S.attendRate), "참석 확인을 누른 비율", "방문 완료·노쇼 건 중")}
        ${T(pct(S.npRate), "비제휴 연결 성공률", `비제휴 ${S.nonpartner}건 중 확정 ${S.npConfirmed}`)}
        ${T(pct(S.altRate), "진행 불가 → 대안 추천 원함", `${S.altWanted} / ${S.notPossible}건`)}
        ${T(`${S.lineUsedThisMonth}/200`, "이번 달 LINE 사용", S.lineAt ? S.lineAt + " 기준" : "", S.lineUsedThisMonth >= 160)}
      </div>
      <p class="hint" style="margin-top:12px">보낸 LINE(최근 ${S.days}일): ${h(sent)}</p>
      <p class="hint">예약 1건당 CS 비용·기여이익은 병원 정산 수수료와 담당자 시급이 정해지면 추가할 수 있어요.</p>`;
  }
  return { start };
})();

// 왼쪽 메뉴에 '예약 CS' 버튼
const stack = document.querySelector("aside .stack");
if (stack && !document.getElementById("csOpen")) {
  const b = document.createElement("button"); b.className = "btn pri"; b.id = "csOpen"; b.textContent = "예약 CS 작업함";
  stack.insertBefore(b, stack.firstChild);
}
})();
