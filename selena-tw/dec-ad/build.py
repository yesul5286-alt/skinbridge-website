"""Render the static December landing from the transcribed clinic offer sheet."""
import json
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
offers = json.loads((HERE / 'offers.json').read_text())
by_id = {offer['id']: offer for offer in offers}
featured = {'rejuran-2', 'juvelook-2', 'pore-juvelook-4', 'hifu-600', 'rf-hifu-600', 'onda-inmode'}

def price(offer):
    return (f'<div class="price">₩{offer["gross"]:,}<small>韓元・含稅</small></div>'
            f'<span class="tax">未稅 ₩{offer["net"]:,} ＋ 10% VAT</span>')

def checkbox(offer):
    return (f'<input class="offer-input" type="checkbox" id="offer-{offer["id"]}" value="{offer["id"]}" '
            f'data-name="{escape(offer["name"], quote=True)}" data-net="{offer["net"]}" data-gross="{offer["gross"]}" '
            f'aria-label="諮詢 {escape(offer["name"], quote=True)}，含稅{offer["gross"]:,}韓元">')

def card(offer, title=None, tag=None, compact=False):
    content = f'<span class="offer-tag">{escape(tag)}</span>' if tag else ''
    content += f'<h3>{escape(title or offer["name"])}</h3>'
    if title:
        content += f'<p class="detail">{escape(offer["name"])}</p>'
    content += price(offer)
    return (f'<label class="offer{" compact" if compact else ""}" for="offer-{offer["id"]}">'
            f'{checkbox(offer)}<span class="offer-body">{content}</span></label>')

hero = by_id['rejuran-2']
hero_html = (f'<label class="hero-offer" for="offer-{hero["id"]}"><span class="offer-tag">12月保養提案</span>'
             '<h2>麗珠蘭黑盒 2cc</h2><p class="composition">＋ LDM 5分鐘</p>'
             f'{price(hero)}<span class="hero-select">{checkbox(hero)}勾選，詢問這個組合</span></label>')
skin_html = '\n'.join([
    card(by_id['juvelook-2'], 'Juvelook Skin 2cc', '喬雅露・LDM保養'),
    card(by_id['pore-juvelook-4'], '毛孔・膚質療程組合', 'Juvelook Skin 4cc搭配組合')
])
lifting_html = '\n'.join(card(by_id[key], compact=True) for key in ['hifu-600', 'rf-hifu-600', 'onda-inmode'])
categories = [
    ('hydration', '水潤・膚質保養'),
    ('pores', '毛孔管理與緊緻拉提'),
    ('brightening', '雷射與保養組合'),
    ('lifting', '拉提組合'),
    ('contour', 'UP & V Line'),
]
groups = []
for category, name in categories:
    remaining = [offer for offer in offers if offer['category'] == category and offer['id'] not in featured]
    cards = '\n'.join(card(offer, compact=True) for offer in remaining)
    groups.append(f'<details class="catalog-group"><summary><span>{name}</span><span class="summary-count">'
                  f'{len(remaining)}項<span class="expand" aria-hidden="true">+</span></span></summary>'
                  f'<div class="group-offers">{cards}</div></details>')
html = (HERE / 'index.template.html').read_text()
for key, value in {'HERO_OFFER':hero_html, 'SKIN_OFFERS':skin_html, 'LIFTING_OFFERS':lifting_html, 'CATALOG':'\n'.join(groups)}.items():
    html = html.replace('{{' + key + '}}', value)
(HERE / 'index.html').write_text(html)
print(f'Rendered {len(offers)} unique offers to {HERE / "index.html"}')
