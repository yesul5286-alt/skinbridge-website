/* 셀레나 LINE 버튼 경로 + 첫 메시지 꼬리표 (2026-11-15)
 * 라인 버튼(a.js-line)을 '친구 추가' 링크 대신 LINE 대화창(oaMessage)으로 연다.
 * 대화창에는 「您好，我想諮詢療程 #꼬리표」가 미리 입력되어, 상담 화면에서 손님이 어디서 왔는지 보인다.
 *
 * 꼬리표 규칙 (같은 탭 안에서 페이지를 옮겨도 sessionStorage 로 이어 간다)
 *   #G        구글 검색 광고 (gclid/gbraid/wbraid 또는 utm_source=google + cpc 계열)
 *   #M1234    메타 광고. utm_content={{ad.id}} 이면 광고 ID 끝 4자리, 없으면 #M
 *   #IG #TH #FB  인스타·스레드·페이스북 일반 게시물·프로필 링크 (utm_source 또는 유입 주소)
 *   #W        그 밖의 방문 (직접 입력, 검색 결과 등)
 * 꼬리표와 광고 이름 대응표는 광고 관리자의 광고 ID 로 맞춘다.
 * 이전 방식(2026-11-08): 구글 광고 손님은 lin.ee/uUMIWdP, 나머지는 lin.ee/pjUu4a4 (친구 추가 링크).
 */
(() => {
  const LINE_ID = '@168qbbhv';
  const params = new URLSearchParams(window.location.search);
  const get = key => (params.get(key) || '').trim().toLowerCase();
  const source = get('utm_source');
  const medium = get('utm_medium');
  const network = get('network');
  const content = (params.get('utm_content') || '').trim();
  const googleClick = ['gclid', 'gbraid', 'wbraid'].some(key => (params.get(key) || '').trim());
  const metaClick = params.has('fbclid');

  const SEARCH_PAID = ['cpc', 'ppc', 'paidsearch', 'paid_search'];
  const SOCIAL_PAID = ['cpc', 'ppc', 'paid', 'paid_social', 'paidsocial', 'ads', 'ad'];
  const META_SOURCES = ['meta', 'facebook', 'fb', 'ig', 'instagram', 'threads'];

  function socialFromReferrer() {
    let host = '';
    try { host = new URL(document.referrer).hostname.toLowerCase(); } catch (_) { return ''; }
    if (/(^|\.)threads\.(net|com)$/.test(host)) return '#TH';
    if (/(^|\.)instagram\.com$/.test(host)) return '#IG';
    if (/(^|\.)(facebook|fb|messenger)\.com$/.test(host)) return '#FB';
    return '';
  }

  function tagFromLanding() {
    // 구글 검색 광고
    const nonGoogle = source && source !== 'google';
    const nonSearch = (medium && !SEARCH_PAID.includes(medium)) || (network && !['g', 's'].includes(network)) || metaClick;
    if (!nonGoogle && !nonSearch && (googleClick || (source === 'google' && SEARCH_PAID.includes(medium)))) return '#G';
    // 메타 광고 (utm 이 메타 + 유료)
    if (META_SOURCES.includes(source) && SOCIAL_PAID.includes(medium)) {
      const digits = content.replace(/\D/g, '');
      return digits.length >= 4 ? '#M' + digits.slice(-4) : '#M';
    }
    // 일반 소셜 (utm 지정)
    if (source === 'threads') return '#TH';
    if (source === 'ig' || source === 'instagram') return '#IG';
    if (source === 'fb' || source === 'facebook') return '#FB';
    // utm 없이 들어온 경우: 유입 주소로 판단. fbclid 만 있으면 메타 쪽(광고·게시물 구분 불가)
    const social = socialFromReferrer();
    if (social) return social;
    if (metaClick) return '#M';
    return '';
  }

  let tag = tagFromLanding();
  try {
    if (tag) sessionStorage.setItem('selenaLineTag', tag);
    else tag = sessionStorage.getItem('selenaLineTag') || '';
  } catch (_) { /* 저장소를 못 쓰면 현재 주소만으로 판단 */ }
  if (!tag) tag = '#W';

  // 2026-12-05: PC 브라우저는 대화창 주소(oaMessage)를 열면 LINE 홈페이지로 넘어가 버린다(웹 채팅 없음).
  // PC 에서는 친구 추가 링크(QR 코드 화면)로 보내고, 휴대폰·태블릿만 대화창+꼬리표로 연다.
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile|Line\//i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const FRIEND_URL = 'https://lin.ee/pjUu4a4';
  const href = text => isMobile
    ? 'https://line.me/R/oaMessage/' + encodeURIComponent(LINE_ID) + '/?' + encodeURIComponent(text)
    : FRIEND_URL;

  // 다른 스크립트(nov-ad 의 시술 선택 등)에서 문구를 바꿔 쓸 수 있게 공개
  window.selenaLine = { tag, href, withTag: text => href(text + '\n' + tag) };

  // 2026-12-08: 휴대폰 친구 추가는 lin.ee 대신 line.me/R 주소로 연다.
  // lin.ee 는 LINE 앱이 바로 열리는 주소가 아니라서, 페이스북·인스타 앱 안에서 누르면
  // 「Open LINE to continue」 웹 화면이 한 번 더 뜬다(go/ 광고 클릭 9번 → 친구 추가 0명).
  // line.me/R/* 은 LINE 앱이 등록한 주소라 누르면 앱이 바로 열린다(dec-ad 대화창 링크와 같은 방식).
  const FRIEND_APP_URL = 'https://line.me/R/ti/p/' + encodeURIComponent(LINE_ID);
  const friendHref = () => isMobile ? FRIEND_APP_URL : FRIEND_URL;

  document.querySelectorAll('a.js-line').forEach(link => {
    // 2026-12-05: data-line="friend" 버튼(go/ 한 화면 페이지)은 대화창 대신 친구 추가 링크로 연다
    link.href = link.dataset.line === 'friend' ? friendHref() : href('您好，我想諮詢療程 ' + tag);
    link.dataset.lineSource = tag;
  });

  // 2026-12-05 출처 기록: LINE 버튼을 누른 순간 꼬리표·utm 을 시트에 남긴다 (손님 화면 변화 없음).
  // LINE 웹훅의 친구 추가·첫 메시지와 시간으로 짝지어 출처를 붙인다. 서버: 셀레나 LINE 출처 Apps Script.
  // 개인 정보는 보내지 않는다 (무작위 클릭 ID, 꼬리표, utm, 페이지 경로, 앱 안 브라우저 종류만).
  const TRACK_URL = 'https://script.google.com/macros/s/AKfycbxE9jqCrYzUS7z_QhO7jRHO6ZtB2lPun_JeKiLP-9IEDHVTIqGv_oK9t-FyX-JyLfZJhw/exec';
  if (TRACK_URL) {
    const ua = navigator.userAgent || '';
    const app = /FBAN|FBAV|FB_IAB/.test(ua) ? 'FB' : /Instagram/.test(ua) ? 'IG' : /Line\//.test(ua) ? 'LINE' : /Barcelona|Threads/.test(ua) ? 'TH' : '';
    // 2026-12-09 메타에 실제 결과 돌려주기: LINE 친구 추가가 이 클릭과 짝지어지면 서버가 메타 전환 API 로 알린다.
    // 메타가 같은 광고 클릭으로 알아보도록 광고 클릭 ID(fbclid → fbc)와 브라우저 ID(_fbp)를 함께 보낸다.
    // 이름·전화 같은 개인 정보는 보내지 않는다.
    const cookie = name => {
      const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : '';
    };
    const fbclid = (params.get('fbclid') || '').trim();
    try {
      if (fbclid) sessionStorage.setItem('selenaFbc', 'fb.1.' + Date.now() + '.' + fbclid);
    } catch (_) { /* 저장소를 못 쓰면 쿠키만 쓴다 */ }
    const fbc = () => {
      let saved = '';
      try { saved = sessionStorage.getItem('selenaFbc') || ''; } catch (_) { /* 무시 */ }
      return cookie('_fbc') || saved;
    };
    const post = (url, data) => {
      try {
        if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([data], { type: 'text/plain' }))) return;
      } catch (_) { /* 아래 방법으로 */ }
      try { fetch(url, { method: 'POST', body: data, mode: 'no-cors', keepalive: true }); } catch (_) { /* 기록 실패는 무시 */ }
    };
    // 2026-12-11: data-pos 가 있는 버튼(go/)은 누른 뒤 3초 안에 LINE 앱으로 넘어갔는지도 남긴다.
    //   app = 화면이 가려짐(LINE 앱이 열림), page = 다른 웹 화면으로 이동(「請啟動LINE應用程式」), stay = 그대로
    const watch = id => {
      let last = '';
      const tell = r => { if (last === r || last === 'page') return; last = r; post(TRACK_URL + '?t=r', JSON.stringify({ id, r })); };
      const onHide = () => { if (document.visibilityState === 'hidden') tell('app'); };
      const onPage = () => tell('page');
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', onPage);
      setTimeout(() => {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onPage);
        if (!last) tell('stay');
      }, 3000);
    };
    const send = pos => {
      const id = (Math.random().toString(36).slice(2, 10) + '00000000').slice(0, 8);
      const data = JSON.stringify({
        id,
        tag, pos,
        us: params.get('utm_source') || '', um: params.get('utm_medium') || '',
        uc: params.get('utm_campaign') || '', ut: content,
        pl: params.get('utm_term') || '', // 메타 노출 위치: 광고 링크의 utm_term={{placement}} (2026-12-15)
        pg: location.pathname + (params.has('preview') ? ' (preview)' : ''),
        app,
        fbc: fbc(), fbp: cookie('_fbp'), ua: ua.slice(0, 400),
        url: location.origin + location.pathname
      });
      post(TRACK_URL + '?t=c', data);
      if (pos) watch(id);
    };
    document.addEventListener('click', e => {
      const link = e.target.closest && e.target.closest('a.js-line');
      if (link) send(link.dataset.pos || '');
    }, true);
  }
})();
