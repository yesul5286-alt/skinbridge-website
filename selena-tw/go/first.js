/* 광고별 첫 화면 (2026-12-11)
 * 온다·쥬베룩 광고를 눌러도 맨 위가 리쥬란이던 것을 고친다. 광고 주소는 바꾸지 않고 utm_content(광고 ID)로 고른다.
 * 새 광고를 만들면 index.html 의 광고 ID 표에 한 줄 추가한다. 표에 없으면 원래대로 리쥬란이 먼저다.
 * 가격·문구는 페이지에 이미 있는 포스터와 같다.
 */
(function(){
  var first=window.selenaFirst;
  if(!first)return;
  var $=function(id){return document.getElementById(id)};
  var hero=$('hero'),poster=hero.querySelector('.poster'),price=hero.querySelector('.strip b');
  var rejuran=poster.querySelector('img');
  function toHero(from){
    var img=from.querySelector('img');
    img.loading='eager';
    poster.replaceChild(img,rejuran);
    rejuran.loading='lazy';rejuran.removeAttribute('fetchpriority');
  }
  if(first==='juvelook'){
    toHero($('skinPoster'));
    price.textContent='378,000';
    price.nextSibling.textContent='韓元・未含增值稅・2027.01.01–01.31';
    $('skinPoster').appendChild(rejuran);
    $('skinPill').textContent='麗珠蘭 REJURAN';
  }
  if(first==='onda'){
    toHero($('liftPoster'));
    poster.classList.add('tall'); // 온다 포스터는 3:4
    $('liftPoster').remove();
    price.textContent='1,150,000';
    price.nextSibling.textContent='韓元起・未含增值稅・2027.01.01–01.31';
    $('liftTitle').textContent='ONDA 複合式拉提方案';
    $('midText').textContent='想了解 ONDA？LINE 立即諮詢';
    $('skin').parentNode.insertBefore($('lift'),$('skin'));
  }
  document.documentElement.className='';
})();
