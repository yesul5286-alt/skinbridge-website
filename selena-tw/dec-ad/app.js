(() => {
  'use strict';
  const boxes = Array.from(document.querySelectorAll('.offer-input'));
  const counter = document.getElementById('cnt');
  const button = document.getElementById('lineBtn');
  const buttonLabel = document.getElementById('lineLabel');
  const toast = document.getElementById('toast');
  const money = amount => Number(amount).toLocaleString('en-US');
  let toastTimer;

  const picked = () => boxes.filter(box => box.checked);
  const message = () => {
    const selected = picked();
    const lines = selected.length
      ? selected.map(box => `・${box.dataset.name}｜含稅 ₩${money(box.dataset.gross)}`)
      : ['・想先了解適合我的療程'];
    return ['您好，我看到 SELENA 12月活動，想詢問：', ...lines,
      '', '預計來韓日期：', '想諮詢的膚況／部位：', '#SELENA_202612'].join('\n');
  };

  function update() {
    const count = picked().length;
    counter.textContent = String(count);
    buttonLabel.textContent = count ? '用 LINE 詢問已選療程' : 'LINE 中文諮詢';
    button.href = window.selenaLine
      ? window.selenaLine.withTag(message())
      : 'https://lin.ee/pjUu4a4';
  }

  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('on'), 4200);
  }

  boxes.forEach(box => box.addEventListener('change', update));
  // Keep existing Meta destinations. Local and review previews never load the pixel.
  const production = /^(www\.)?skinbridgekorea\.com$/.test(window.location.hostname)
    && window.location.pathname === '/selena-tw/dec-ad/'
    && !new URLSearchParams(window.location.search).has('preview');
  const pixelIds = ['4662163010727947', '1668583751442846'];
  if (production && !window.selenaPixelInitialized) {
    (function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=true;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=true;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s);})(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    pixelIds.forEach(id => window.fbq('init', id));
    pixelIds.forEach(id => window.fbq('trackSingle', id, 'PageView'));
    window.selenaPixelInitialized = true;
  }

  button.addEventListener('click', () => {
    update();
    if (production && typeof window.fbq === 'function') {
      // Contact records a LINE opening, not a received inquiry or confirmed booking.
      pixelIds.forEach(id => window.fbq('trackSingle', id, 'Contact', {
        content_name: 'SELENA December 2026',
        content_ids: picked().map(box => box.value),
        content_type: 'product'
      }));
    }
    if (window.selenaLine) {
      showToast('LINE 開啟後，請確認內容並傳送；諮詢不代表預約完成。');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(message()).then(
        () => showToast('已複製詢問內容，請在 LINE 貼上並傳送。'),
        () => showToast('請在 LINE 告訴我們想了解的療程。')
      );
    } else {
      showToast('請在 LINE 告訴我們想了解的療程。');
    }
  });
  window.addEventListener('pageshow', update);
  update();
})();
