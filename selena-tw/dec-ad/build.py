"""Render December information in the original November page structure."""
from pathlib import Path
from html import escape
import json
import re

from banners import group_banner, hero_banner, price_sheet, lifting_plan_banner

HERE = Path(__file__).resolve().parent
offers = json.loads((HERE / 'offers.json').read_text(encoding='utf-8'))
assert len(offers) == 22
assert len({offer['id'] for offer in offers}) == 22
assert all(offer['gross'] == offer['net'] * 11 // 10 for offer in offers)
GROUPS = {
    'lifting': [o for o in offers if o['category'] in ('lifting', 'contour')],
    'juvelook': [o for o in offers if o['category'] == 'hydration'],
    'potenza': [o for o in offers if o['category'] in ('pores', 'brightening')],
}
assert [len(v) for v in GROUPS.values()] == [8, 7, 7]


def render_card(offer):
    name = escape(offer['name'])
    return (
        f'<label class="item"><input type="checkbox" data-id="{offer["id"]}" '
        f'data-name="{name}" data-net="{offer["net"]}">'
        f'<span class="t"><b>{name}</b>'
        f'<div class="p">{offer["net"]:,}韓元<span>未含增值稅</span></div>'
        '</span></label>'
    )


page = (HERE / 'index.template.html').read_text(encoding='utf-8')
page = page.replace('{{GROUP}}', group_banner())
page = page.replace('{{LIFTING_PLAN}}', lifting_plan_banner())
for kind, rows in GROUPS.items():
    page = page.replace('{{' + kind.upper() + '_HERO}}', hero_banner(kind))
    page = page.replace('{{' + kind.upper() + '_SHEET}}', price_sheet(kind, rows))
    page = page.replace('{{' + kind.upper() + '_ITEMS}}', '\n   '.join(map(render_card, rows)))

assert '{{' not in page
assert len(re.findall(r'type="checkbox"', page)) == 22
for stale in ('11月', '2026.11.01', '11.30', '341,000', '204,000', '237,000', '2,386,000'):
    assert stale not in page, f'Stale November text: {stale}'
assert '2026.12.01' in page and '12.31' in page
assert '同行 5% 折扣：4人以上同行' in page
assert '回饋金' not in page and '廣告截圖' not in page
assert 'LDM 12分鐘' in page
(HERE / 'index.html').write_text(page, encoding='utf-8')
print(f'Rendered 22 December offers in the November layout ({len(page):,} characters).')
