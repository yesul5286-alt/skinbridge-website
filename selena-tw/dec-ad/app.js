(function(){
  var IDS=["4662163010727947","1668583751442846"];
  var isProduction=/^(www\.)?skinbridgekorea\.com$/.test(location.hostname)
    && /^\/selena-tw\/dec-ad\/(?:index\.html)?$/.test(location.pathname)
    && !new URLSearchParams(location.search).has('preview');
  if(isProduction && !window.selenaPixelInitialized){
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    IDS.forEach(function(id){fbq('init',id)});
    IDS.forEach(function(id){fbq('trackSingle',id,'PageView')});
    window.selenaPixelInitialized=true;
  }
  var boxes=[].slice.call(document.querySelectorAll('.item input'));
  var cnt=document.getElementById('cnt'),label=document.getElementById('lineLabel');
  function picked(){return boxes.filter(function(b){return b.checked}).map(function(b){return b.dataset.name})}
  function update(){var n=picked().length;cnt.textContent=n;label.textContent=n?'以 LINE 詢問已選療程':'LINE 中文諮詢'}
  boxes.forEach(function(b){b.addEventListener('change',update)});
  var toast=document.getElementById('toast'),tt;
  function show(msg){toast.textContent=msg;toast.classList.add('on');clearTimeout(tt);tt=setTimeout(function(){toast.classList.remove('on')},4200)}
  document.getElementById('lineBtn').addEventListener('click',function(){
    if(isProduction && typeof window.fbq==='function'){IDS.forEach(function(id){window.fbq('trackSingle',id,'Contact')})}
    var list=picked();
    var text='您好，我看到 SELENA 12月廣告，想詢問：\n'+(list.length?list.map(function(s){return '・'+s}).join('\n'):'・（想了解的療程）')+'\n預計來韓日期：\n（我會附上廣告截圖）\n#SELENA_202612';
    // 2026-11-15: 고른 시술 + 유입 꼬리표를 LINE 대화창에 미리 입력해서 연다 (line-routing.js)
    // 2026-12-09: 버튼은 data-line="friend" → 휴대폰은 LINE 계정 프로필(친구 추가) 화면으로 연다.
    // 대화창에 미리 넣던 문구는 넣을 수 없으니, 누를 때 복사해 두고 친구 추가 뒤 붙여 넣게 안내한다.
    if(window.selenaLine && this.dataset.line!=='friend'){this.href=window.selenaLine.withTag(text);show('LINE 開啟後，直接傳送訊息即可');return;}
    try{
      navigator.clipboard.writeText(text).then(function(){show('已複製詢問內容，加好友後請在聊天室貼上，並附上廣告截圖')},function(){show('加好友後，請告訴我們想了解的療程，並附上廣告截圖')});
    }catch(e){show('加好友後，請告訴我們想了解的療程，並附上廣告截圖')}
  });
  update();
})();
