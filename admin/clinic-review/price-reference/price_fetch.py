# Collect price text for 10 reference treatments from verified official homepages (robots.txt respected).
# Keeps only lines near a treatment keyword that also carry a KRW price. Usage: price_fetch.py <repo> <out.json>
import json, re, glob, ssl, time, html, sys, urllib.request, urllib.robotparser, urllib.parse
from concurrent.futures import ThreadPoolExecutor
R, OUT = sys.argv[1], sys.argv[2]
UA = "SkinbridgeClinicResearch/1.0 (official price check)"
ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
d = json.load(open(R + '/tw/data/dir.json', encoding='utf-8')); c = {k: i for i, k in enumerate(d['cols'])}
gu = d['gu']; rows = {r[0]: r for r in d['rows']}
def g(i):
    v = rows[i][c['gu']]; return gu[v] if isinstance(v, int) else v
T = []
for f in sorted(glob.glob(R + '/admin/clinic-review/research-batches/*.json')):
    for r in json.load(open(f, encoding='utf-8'))['records']:
        o = r.get('official_homepage') or {}
        if o.get('url') and str(o.get('status', '')).startswith('verified') and r['clinic_id'] in rows:
            T.append({'clinic_id': r['clinic_id'], 'name': r['clinic_name'], 'gu': g(r['clinic_id']), 'url': o['url']})
seen = set(); T = [t for t in T if not (t['clinic_id'] in seen or seen.add(t['clinic_id']))]
PRICE = re.compile(r'\d{1,3}(?:,\d{3})+\s*원|\d+(?:\.\d+)?\s*만\s*원?|₩\s*\d|\d{4,7}\s*원')
TREAT = re.compile(r'울쎄라|ulthera|써마지|thermage|슈링크|shurink|온다|onda|보톡스|보톡|톡신|botox|제오민|나보타|코어톡스|사각턱|필러|filler|리쥬란|rejuran|물광|쥬베룩|juvelook|스킨\s*부스터|피코|pico|포텐자|potenza', re.I)
LINK = re.compile(r'가격|비용|이벤트|event|price|수가|비급여|할인|프로모션|promotion|시술\s*안내|menu', re.I)
def get(u, robots):
    p = urllib.parse.urlsplit(u); base = f'{p.scheme}://{p.netloc}'
    if base not in robots:
        rp = urllib.robotparser.RobotFileParser()
        try: rp.parse(urllib.request.urlopen(urllib.request.Request(base + '/robots.txt', headers={'User-Agent': UA}), timeout=10, context=ctx).read().decode('utf-8', 'ignore').splitlines())
        except Exception: rp.parse([])
        robots[base] = rp
    if not robots[base].can_fetch(UA, u): return None, u
    time.sleep(0.6)
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA, 'Accept-Language': 'ko'}), timeout=15, context=ctx) as r:
        raw = r.read(3_000_000); cs = r.headers.get_content_charset(); fu = r.geturl()
    for e in [cs, 'utf-8', 'cp949']:
        if e:
            try: return raw.decode(e), fu
            except Exception: pass
    return raw.decode('utf-8', 'ignore'), fu
def text(h):
    h = re.sub(r'(?is)<(script|style|noscript)[^>]*>.*?</\1>', ' ', h)
    h = re.sub(r'(?i)<br\s*/?>|</(p|div|li|tr|td|th|dt|dd|h\d|span|a)>', '\n', h)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    return [l for l in (re.sub(r'[ \t\xa0]+', ' ', x).strip() for x in t.splitlines()) if l]
def snip(lines):
    keep = set()
    for i, l in enumerate(lines):
        if TREAT.search(l):
            win = range(max(0, i - 1), min(len(lines), i + 5))
            if any(PRICE.search(lines[j]) for j in win): keep.update(win)
    return '\n'.join(lines[i] for i in sorted(keep))
def work(t):
    robots = {}; out = dict(t); out['pages'] = []
    try:
        h, f = get(t['url'], robots)
        if h is None: out['error'] = 'robots'; return out
        out['pages'].append({'url': f, 'snip': snip(text(h))[:3000]})
        host = urllib.parse.urlsplit(f).netloc; cand = []
        for m in re.finditer(r'(?is)<a[^>]+href=["\']([^"\'#]+)["\'][^>]*>(.*?)</a>', h):
            v = urllib.parse.urljoin(f, m.group(1))
            if urllib.parse.urlsplit(v).netloc == host and LINK.search(m.group(1) + ' ' + re.sub(r'<[^>]+>', ' ', m.group(2))) and v not in cand and v != f:
                cand.append(v)
        for v in cand[:5]:
            try:
                h2, f2 = get(v, robots)
                if h2: out['pages'].append({'url': f2, 'snip': snip(text(h2))[:3000]})
            except Exception: pass
    except Exception as e:
        out['error'] = type(e).__name__ + ': ' + str(e)[:100]
    return out
with ThreadPoolExecutor(10) as ex: res = list(ex.map(work, T))
json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('clinics', len(T), 'with price text', sum(1 for x in res if any(p['snip'] for p in x['pages'])), 'errors', sum(1 for x in res if 'error' in x))
