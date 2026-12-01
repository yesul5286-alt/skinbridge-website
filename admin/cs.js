/* Skin Bridge 관리자 — 예약 CS 작업함 (2026-12-02)
 * admin.js 가 불러온다. 서버 함수: adminCsList / adminCsPreview / adminCsMove / adminCsSave / adminCsTake / adminCsAlt (Code.gs)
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

async function open(){
  document.getElementById("wrap").classList.add("cs-on");
  const ed = $("#editor");
  ed.innerHTML = `<div class="cs-top"><button class="btn sm" id="csBack">← 병원 관리</button><h2>예약 CS</h2><span id="csStat" class="hint"></span><button class="btn sm" id="csReload">새로고침</button></div>
    <div id="csWarn"></div><div class="cs-grid"><div class="cs-side"><div class="cs-fil" id="csFil"></div><div id="csList"><p class="empty">불러오는 중…</p></div></div><div id="csDet" class="cs-det"><p class="empty">왼쪽에서 예약을 고르세요.</p></div></div>`;
  await load();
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
  if (t.id === "csOpen") return open();
  if (!$("#csDet") && !$("#csList")) return;
  if (t.id === "csBack") { document.getElementById("wrap").classList.remove("cs-on"); $("#editor").innerHTML = `<p class="empty">왼쪽에서 병원을 고르거나 새 병원을 추가하세요.</p>`; return; }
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

// 왼쪽 메뉴에 '예약 CS' 버튼
const stack = document.querySelector("aside .stack");
if (stack && !document.getElementById("csOpen")) {
  const b = document.createElement("button"); b.className = "btn pri"; b.id = "csOpen"; b.textContent = "예약 CS 작업함";
  stack.insertBefore(b, stack.firstChild);
}
})();
