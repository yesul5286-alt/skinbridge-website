/* 셀레나 고민별 페이지 selena-tw/design/ (2026-12-12)
 * 메타 픽셀: 페이지 열림 = PageView, LINE 버튼 누름 = Contact (go·dec-ad 와 같은 두 픽셀).
 * 버튼 주소·출처 기록은 ../line-routing.js 가 맡는다 (data-line="friend" → 친구 추가 화면, data-pos → 누른 곳).
 * 실제 사이트 주소에서만 픽셀을 켠다. ?preview 를 붙이면 꺼진다.
 */
(function(){
  var IDS=["4662163010727947","1668583751442846"];
  var isProduction=/^(www\.)?skinbridgekorea\.com$/.test(location.hostname)
    && /^\/selena-tw\/design\/(?:index\.html)?$/.test(location.pathname)
    && !new URLSearchParams(location.search).has('preview');
  if(isProduction && !window.selenaPixelInitialized){
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    IDS.forEach(function(id){fbq('init',id)});
    IDS.forEach(function(id){fbq('trackSingle',id,'PageView')});
    window.selenaPixelInitialized=true;
  }
  document.querySelectorAll('a.js-line').forEach(function(a){
    a.addEventListener('click',function(){
      if(isProduction && typeof window.fbq==='function'){IDS.forEach(function(id){window.fbq('trackSingle',id,'Contact')})}
    });
  });
})();
