# Build per-district / Seoul reference price ranges from hand-read official-homepage prices (pp_*.py).
import json, runpy, re, os, statistics, urllib.parse, collections, sys
H = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]
snips = {x['clinic_id']: x for x in json.load(open(os.path.join(H, 'psnips.json'), encoding='utf-8'))}
P = {}
for i in range(8):
    for k, v in runpy.run_path(os.path.join(H, f'pp_{i}.py'))['P'].items():
        P.setdefault(k, []).extend(v)
DROP_CLINIC = {'01b9541a', '8b4a3222'}  # sample price blocks / other-city branch list
MAIN = {'juvelook1cc', 'ulthera100', 'thermage_eye225', 'shurink100', 'onda_face', 'botox_jaw', 'filler1cc', 'rejuran2cc', 'booster', 'pico1', 'potenza1'}
BAD = re.compile(r'~|부터|최소|이상|수험|샷당|부위 미표기|1\+1|조건|울트라부스터|추가')
EYE = re.compile(r'아이|눈가|eye', re.I)
IMPORT_TOX = re.compile(r'제오민|엘러간|보톡스\s*\(|디스포트|수입|allergan|xeomin|dysport|botox', re.I)
IMPORT_FIL = re.compile(r'레스틸렌|쥬비덤|벨로테로|수입|테오시알|볼루마|restylane|juvederm|belotero|teosyal', re.I)
def host(i):
    pg = snips[i]['pages']
    h = urllib.parse.urlsplit(pg[0]['url'] if pg else snips[i]['url']).netloc.lower()
    return re.sub(r'^(www|m)\.', '', h)
rows, dropped = [], collections.Counter()
for cid, items in P.items():
    if cid in DROP_CLINIC or cid not in snips: dropped['clinic'] += len(items); continue
    for key, price, unit, vat, kind, raw in items:
        txt = f'{unit} {raw}'
        if key not in MAIN: dropped['other_unit'] += 1; continue
        if kind == 'first': dropped['first_visit'] += 1; continue
        if BAD.search(txt): dropped['conditional_or_from'] += 1; continue
        if key == 'ulthera100' and EYE.search(txt): dropped['eye_only'] += 1; continue
        if not isinstance(price, int) or price < 5000: dropped['bad_price'] += 1; continue
        if key == 'onda_face':
            if not re.search(r'6\s*만\s*[줄쥴J]|60\s*,?\s*(kJ|KJ|kj|000\s*J)', txt): dropped['onda_not_60kJ'] += 1; continue
        if key == 'booster':
            if not (re.search(r'쥬베룩', txt) and re.search(r'(?<!\d)1\s*cc', txt, re.I)) or re.search(r'볼륨|택1', txt): dropped['booster_not_juvelook1cc'] += 1; continue
            key = 'juvelook1cc'
        if key == 'potenza1' and re.search(r'별도', txt): dropped['potenza_tip_extra'] += 1; continue
        if key == 'botox_jaw': key = 'botox_jaw_import' if IMPORT_TOX.search(unit) else 'botox_jaw_kr'
        if key == 'filler1cc': key = 'filler1cc_import' if IMPORT_FIL.search(unit) else 'filler1cc_kr'
        krw = round(price * 1.1) if vat == 'excl' else price
        rows.append({'clinic_id': cid, 'gu': snips[cid]['gu'], 'host': host(cid), 'key': key, 'krw': krw,
                     'listed': price, 'vat': vat, 'kind': kind, 'unit': unit, 'text': raw})
# one price per clinic per treatment (the lowest listed), then one per chain host per district
best = {}
for r in rows:
    k = (r['clinic_id'], r['key'])
    if k not in best or r['krw'] < best[k]['krw']: best[k] = r
dedup = {}
for r in best.values():
    k = (r['host'], r['gu'], r['key'])
    if k not in dedup or r['krw'] < dedup[k]['krw']: dedup[k] = r
pts = list(dedup.values())
def stats(v):
    v = sorted(v); n = len(v)
    q = statistics.quantiles(v, n=4, method='inclusive') if n >= 2 else [v[0]] * 3
    r1000 = lambda x: int(round(x / 1000.0) * 1000)
    return {'n': n, 'p25': r1000(q[0]), 'median': r1000(q[1]), 'p75': r1000(q[2]), 'min': v[0], 'max': v[-1]}
MIN_N = 5
out = {}
for key in sorted({p['key'] for p in pts}):
    ps = [p for p in pts if p['key'] == key]
    seoul_v = [p['krw'] for p in {(p['host'], p['key']): p for p in sorted(ps, key=lambda x: -x['krw'])}.values()]
    entry = {'seoul': stats(seoul_v), 'gu': {}}
    for g, grp in collections.Counter(p['gu'] for p in ps).items():
        if grp >= MIN_N: entry['gu'][g] = stats([p['krw'] for p in ps if p['gu'] == g])
    out[key] = entry
meta = {'schema': 'skinbridge.price-reference.v1', 'built': '2026-12-03', 'source': 'official clinic homepages (text prices only), verified homepages in the research ledger',
        'rules': 'one lowest valid price per clinic per treatment; chain sites counted once per district (Seoul: once overall); VAT-excluded prices x1.1; first-visit, from/~, conditional, add-on and package prices excluded; district shown only when n>=5, else Seoul',
        'not_published': True}
json.dump({'meta': meta, 'reference': out, 'points': sorted(pts, key=lambda p: (p['key'], p['krw']))}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('rows kept', len(rows), 'dropped', dict(dropped), 'points', len(pts))
for k, e in out.items():
    s = e['seoul']; print(f"{k:18} 서울 n={s['n']:3} {s['p25']:>9,}~{s['p75']:>9,} (중간 {s['median']:,})  구별: " + ', '.join(f"{g} n={x['n']} {x['median']:,}" for g, x in e['gu'].items()))
