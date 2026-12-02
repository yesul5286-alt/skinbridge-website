"""台幣 참고 환율 → tw/data/fx.json  (GitHub Actions fx-daily.yml 이 평일 매일 실행)

원/대만달러 = 한국수출입은행 원/미국달러(매매기준율) ÷ 대만 중앙은행 대만달러/미국달러(銀行間收盤匯率)
키: 환경변수 EXIM_KEY (저장소 Secrets). 출력하지 않는다.
대만은행(rate.bot.com.tw)은 자동 접속 차단 화면이 있어 쓰지 않는다.
실패하면 기존 fx.json 을 그대로 두고 0이 아닌 코드로 끝낸다(사이트는 마지막 값을 계속 씀).
"""
import datetime, json, os, ssl, sys, urllib.parse, urllib.request


def fail(msg):
    print('::error::' + msg)   # GitHub Actions 화면 Annotations에 보이게
    sys.exit(1)

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'tw', 'data', 'fx.json')
EXIM = 'https://oapi.koreaexim.go.kr/site/program/financial/exchangeJSON?'
CBC = 'https://www.cbc.gov.tw/public/data/OpenData/' + urllib.parse.quote('外匯局') + '/FTDOpenData015.csv'
UA = {'User-Agent': 'Mozilla/5.0'}
CTX = ssl.create_default_context()
CTX.verify_flags &= ~getattr(ssl, 'VERIFY_X509_STRICT', 0)   # 검증은 하되 3.13+ 엄격 모드만 끔(대만 중앙은행 인증서)
KST = datetime.timezone(datetime.timedelta(hours=9))


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30, context=CTX) as r:
        return r.read()


def krw_per_usd(key):
    day = datetime.datetime.now(KST).date()
    for _ in range(10):
        d = day.strftime('%Y%m%d')
        rows = json.loads(get(EXIM + urllib.parse.urlencode({'authkey': key, 'searchdate': d, 'data': 'AP01'})).decode('utf-8'))
        if rows and rows[0].get('result') not in (1, None):
            fail('수출입은행 API result=%s (3: 키 오류·만료, 4: 하루 횟수 초과)' % rows[0].get('result'))
        usd = [x for x in rows if x.get('cur_unit') == 'USD']
        if usd:
            return d, float(usd[0]['deal_bas_r'].replace(',', ''))
        day -= datetime.timedelta(days=1)
    fail('수출입은행: 최근 10일 미국 달러 환율 없음')


def twd_per_usd():
    rows = [l.split(',') for l in get(CBC).decode('utf-8-sig', 'replace').splitlines() if l[:1].isdigit()]
    return rows[-1][0], float(rows[-1][1])


def main():
    key = os.environ.get('EXIM_KEY', '').strip()
    if not key:
        fail('EXIM_KEY 없음')
    try:
        dk, k = krw_per_usd(key)
    except Exception as e:
        fail('수출입은행 실패: %s %s' % (type(e).__name__, str(e)[:200].replace(key, '***')))
    try:
        dt, w = twd_per_usd()
    except Exception as e:
        fail('대만 중앙은행 실패: %s %s' % (type(e).__name__, str(e)[:200]))
    r = round(k / w, 2)
    if not 20 < r < 80:
        fail('환율 값 이상: %s' % r)
    res = {'krw_per_twd': r, 'date_kr': dk, 'date_tw': dt, 'krw_per_usd': k, 'twd_per_usd': w,
           'src': ['한국수출입은행 현재환율 API(매매기준율)', '中央銀行 銀行間市場新台幣對美元收盤匯率'],
           'made': datetime.datetime.now(KST).strftime('%Y-%m-%d %H:%M KST')}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('1 NT$ = %s KRW (KR %s / TW %s)' % (r, dk, dt))


if __name__ == '__main__':
    main()
