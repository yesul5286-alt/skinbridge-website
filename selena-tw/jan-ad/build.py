"""1월(2027.01.01–01.31) 셀레나 광고 페이지 생성. 실행: python -X utf8 selena-tw/jan-ad/build.py
가격은 병원 1월 포스터 '變美的 27 種方法'기준, 부가세 별도. 포스터 이미지는 아래 목록과 겹쳐서 넣지 않는다(2026-12-31 사용자 결정).
모델 배너는 dec-ad/banners.py 를 그대로 쓰고 달·기간·대표 조합만 바꾼다."""
from html import escape
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'dec-ad'))
import banners  # noqa: E402

LIFTING = [('新年打造 V 臉美人', [
    ('海芙音波 600發＋LDM 5分鐘', 219000),
    ('Onda 70kJ＋鈦提升 40kJ', 1150000),
    ('Onda 70kJ＋美版音波 300發', 1658000),
    ('海芙電波 600發＋美版音波 600發', 2670000),
    ('美版音波 600發＋鳳凰電波 600發', 4000000),
]), ('色素、毛孔、緊緻、保濕，一次性綜合改善', [
    ('皮秒淨膚＋海芙電波 600發＋海芙音波 600發＋黃金微針＋麗珠蘭黑盒 4cc＋LDM 12分鐘', 1419000),
    ('皮秒淨膚＋Onda 70kJ＋海芙音波 600發＋黃金微針＋麗珠蘭黑盒 4cc＋LDM 12分鐘', 1419000),
])]
PORES = [('毛孔管理，打造細膩美肌', [
    ('黃金微針＋再生LED＋軟膜', 149000),
    ('黃金微針＋喬雅露水光針 4cc＋再生LED＋軟膜', 378000),
    ('黃金微針＋麗珠蘭黑盒 4cc＋再生LED＋軟膜', 529000),
    ('皮秒雷射飛梭＋黃金微針＋麗珠蘭黑盒 4cc＋LDM 12分鐘', 680000),
])]
SKIN = [('打造白皙透亮美肌', [
    ('皮秒淨膚＋白玉針', 113000),
    ('皮秒雙重淨膚＋白玉針', 163000),
    ('皮秒淨膚＋麗珠蘭黑盒 4cc＋LDM美白模式 12分鐘', 514000),
    ('皮秒淨膚＋麗珠蘭黑盒 4cc＋白玉針＋LDM美白模式 12分鐘', 559000),
]), ('打好基礎，改善肌膚根本問題', [
    ('鮭魚針（PDRN）1cc', 22000),
    ('水光針（Lilied M）1cc', 22000),
    ('韓國產除皺肉毒 1個部位', 17000),
    ('韓國產瘦臉肉毒 50U', 21000),
])]
BODY = [('由內而外補充營養', [
    ('白玉針＋LDM 12分鐘', 115000),
    ('NAD+ 營養點滴＋LDM水滴提升 20分鐘', 463000),
    ('高端營養點滴＋LDM水滴提升 20分鐘', 289000),
]), ('新年煥新，打造纖細身材', [
    ('身體Onda 200kJ', 1160000),
    ('身體Onda 100kJ＋身體瘦身針 10cc', 829000),
    ('身體Onda 200kJ＋身體瘦身針 20cc', 1650000),
    ('身體Onda 400kJ＋身體狐狸針 20cc', 2580000),
    ('身體Onda 400kJ＋身體瘦身針 20cc', 2800000),
])]
GROUPS = {'LIFTING': LIFTING, 'PORES': PORES, 'SKIN': SKIN, 'BODY': BODY}
assert sum(len(r) for g in GROUPS.values() for _, r in g) == 27

banners._KINDS['potenza'].update({
    'offer': '黃金微針＋再生LED＋軟膜', 'price': 149000,
    'description': '搭配再生LED與軟膜保養',
    'bullets': ('黃金微針', '喬雅露水光針', '麗珠蘭黑盒'),
})


def to_jan(svg):
    return (svg.replace('2026.12.01 – 12.31', '2027.01.01 – 01.31')
            .replace('2026.12.01–12.31', '2027.01.01–01.31').replace('12月', '1月'))


def hero(kind):
    svg = banners.hero_banner(kind)
    # img/{kind}.jpg 는 nov-ad 원본에서 「11月限定優惠」 줄만 지운 것 → 같은 자리에 1월로 다시 쓴다
    svg = svg.replace(f'../nov-ad/img/{kind}.jpg', f'img/{kind}.jpg')
    svg, n = re.subn(r'<rect x="64" y="350"[^>]*/>', '', svg)
    svg, m = re.subn(r'<text x="65" y="410"([^>]*?) textLength="79"[^>]*>12</text>',
                     r'<text x="65" y="410"\1>1月限定優惠</text>', svg)
    assert n == m == 1 and f'img/{kind}.jpg' in svg
    return to_jan(svg)


def cards(groups):
    out = []
    for title, rows in groups:
        out.append(f'<h3>{escape(title)}</h3>')
        for name, net in rows:
            n = escape(name)
            out.append(f'<label class="item"><input type="checkbox" data-name="{n}" data-net="{net}">'
                       f'<span class="t"><b>{n}</b><span class="p">{net:,}韓元<span>未含增值稅</span></span></span></label>')
    return '\n   '.join(out)


# 세르프 600샷 얼리버드(병원 포스터 2026-12-24): 1월 149만·2월 159만·3월부터 169만, 부가세 별도. 27가지와 별개 행사
XERF = ('XERF 電波 600發（1月早鳥）', 1490000, '2月 159萬、3月起 169萬韓元。須於1月內完成療程購買')


def xerf_item():
    name, net, sub = XERF
    return (f'<label class="item"><input type="checkbox" data-name="{escape(name)}" data-net="{net}">'
            f'<span class="t"><b>{escape(name)}</b><span class="p">{net:,}韓元<span>未含增值稅</span></span>'
            f'<small>{escape(sub)}</small></span></label>')


page = (HERE / 'index.template.html').read_text(encoding='utf-8')
# 4명 이상 동행, 1인 300만 원(부가세 전) 이상 → 5% 할인. 1월에도 유지(2026-12-31 사용자 확인)
page = page.replace('{{GROUP}}', to_jan(banners.group_banner()))
page = page.replace('{{LIFTING_HERO}}', hero('lifting')).replace('{{PORES_HERO}}', hero('potenza'))
page = page.replace('{{LIFTING_PLAN}}', banners.lifting_plan_banner())
page = page.replace('{{XERF_ITEM}}', xerf_item())
for key, groups in GROUPS.items():
    page = page.replace('{{' + key + '_ITEMS}}', cards(groups))
assert '{{' not in page and page.count('type="checkbox"') == 28
for stale in ('12月', '11月', '2026.', '1,154,000'):
    assert stale not in page, stale
assert page.count('4人以上同行') >= 2
(HERE / 'index.html').write_text(page, encoding='utf-8', newline='\n')
print('ok', len(page))
