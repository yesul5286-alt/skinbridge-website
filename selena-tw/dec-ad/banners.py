"""December copy on the existing November artwork, using native SVG only.

The source JPEGs are read by the browser and are never rewritten.  Hero
portraits, logos, compositions and the original tax notices stay in place.
Only the dated offer copy is covered with SVG shapes and real text.  Price
sheets use the same dark background, white cards and wine-coloured prices;
their height grows to accommodate the complete December offer list.
"""

from html import escape
import re
import unicodedata


_SANS = "'Noto Sans TC', 'Noto Sans CJK TC', sans-serif"
_SERIF = "'Noto Serif TC', 'Noto Serif CJK TC', serif"
_PRICE = "'Times New Roman', Times, serif"
_WINE = "#a32129"
_GOLD = "#dfc795"
_KINDS = {
    "lifting": {
        "english": "Signature One-Day Lifting",
        "title": "一日拉提",
        "sheet_title": "一日拉提",
        "offer": "海芙音波 600發＋LDM 5分鐘",
        "price": 219000,
        "description": "海芙音波 600發＋LDM 5分鐘",
        "description_y": 472,
        "description_mask": (62, 443, 344, 38),
        "bullets": ("海芙音波・電波", "ONDA・鈦提升", "美版音波"),
    },
    "juvelook": {
        "english": "Doctor Custom Face Design",
        "title": "喬雅露",
        "sheet_title": "喬雅露・水光",
        "offer": "Juvelook Skin 2cc＋LDM 5分鐘",
        "price": 146000,
        "description": "Juvelook Skin 2cc＋LDM 5分鐘",
        "description_y": 472,
        "description_mask": (62, 443, 347, 38),
        "bullets": ("Juvelook Skin", "麗珠蘭", "Lilied 水光"),
    },
    "potenza": {
        "english": "K-Skin Booster",
        "title": "黃金微針",
        "sheet_title": "黃金微針・雷射",
        "offer": "黃金微針 DDR 300發＋RF射頻保養",
        "price": 329000,
        "description": "搭配 DDR 微針與 RF 射頻保養",
        "description_y": 509,
        "description_mask": (62, 481, 344, 37),
        "bullets": ("黃金微針", "皮秒雷射", "RF射頻保養"),
    },
}


def _kind(kind):
    if kind not in _KINDS:
        raise ValueError(f"Unknown banner kind: {kind!r}")
    return _KINDS[kind]


def _text(x, y, value, *, size=26, fill="#fff", weight=700,
          family=_SANS, anchor="start", extra=""):
    return (
        f'<text x="{x}" y="{y}" font-family="{escape(family, quote=True)}" '
        f'font-size="{size}" font-weight="{weight}" fill="{fill}" '
        f'text-anchor="{anchor}"{(" " + extra) if extra else ""}>'
        f'{escape(str(value))}</text>'
    )


def _rect(x, y, width, height, fill, *, radius=0, extra=""):
    return (
        f'<rect x="{x}" y="{y}" width="{width}" height="{height}" '
        f'rx="{radius}" fill="{fill}"{(" " + extra) if extra else ""}/>'
    )


def _image(name, width=1080, height=1080, *, extra=""):
    return (
        f'<image href="../nov-ad/img/{escape(name, quote=True)}" '
        f'width="{width}" height="{height}" '
        f'preserveAspectRatio="xMidYMid meet"{(" " + extra) if extra else ""}/>'
    )


def _svg(key, title, body, *, width=1080, height=1080):
    return (
        f'<svg class="event-banner event-banner-{key}" '
        f'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" role="img" '
        f'aria-label="{escape(title, quote=True)}" '
        f'style="display:block;width:100%;height:auto;overflow:hidden">'
        f'<title>{escape(title)}</title>{body}</svg>'
    )


def group_banner():
    """Group offer (4+ people, each KRW 3M+ before VAT, 5% off) on the old artwork."""
    body = [
        '<defs><linearGradient id="dec-group-gold" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#f7e3b4"/><stop offset="1" stop-color="#b88a45"/>'
        '</linearGradient></defs>',
        '<image href="img/group-bg.jpg" width="1080" height="1080"/>',
        _rect(396, 150, 288, 42, _WINE, radius=21),
        _text(540, 180, "SELENA 弘大 12月限定", size=25, anchor="middle"),
        _text(540, 292, "4人以上同行", size=68, weight=900, fill="#fff", anchor="middle"),
        _text(540, 362, "每人消費滿 300萬韓元", size=40, fill=_GOLD, anchor="middle"),
        _text(292, 612, "享", size=64, weight=900, anchor="middle"),
        _text(575, 636, "5%", size=290, fill="url(#dec-group-gold)",
              family=_SERIF, anchor="middle"),
        _text(540, 748, "折扣優惠", size=92, weight=900, anchor="middle"),
        _text(540, 812, "2026.12.01 – 12.31", size=26, fill="#d8d5ce", anchor="middle"),
        _rect(192, 886, 696, 76, "none", radius=38,
              extra=f'stroke="{_GOLD}" stroke-width="2"'),
        _text(540, 935, "揪姊妹一起來，每人享 95 折", size=32, fill=_GOLD, anchor="middle"),
        _text(540, 1020, "＊消費金額以未含增值稅計算｜每人皆須消費滿 300萬韓元",
              size=24, weight=500, fill="#d8d5ce", anchor="middle"),
    ]
    return _svg(
        "group", "SELENA 12月：4人以上同行，每人消費滿300萬韓元（未含增值稅），"
        "每人享5%折扣；2026.12.01–12.31。",
        "".join(body),
    )


def hero_banner(kind):
    """Preserve the original model image and replace offer text in place."""
    data = _kind(kind)
    prefix = f"dec-{kind}"
    body = [
        '<defs>'
        f'<linearGradient id="{prefix}-copy-bg" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#1c1b19"/>'
        '<stop offset=".55" stop-color="#1e1d1b"/>'
        '<stop offset="1" stop-color="#201e1c"/>'
        '</linearGradient></defs>',
        _image(f"{kind}.jpg"),
        # Only the two numeric month glyphs are covered: the original
        # category title, Chinese headline and nearby portrait stay visible.
        _rect(64, 350, 80, 69, "#1c1b19"),
        _text(65, 410, "12", size=70, weight=900,
              extra='textLength="79" lengthAdjust="spacingAndGlyphs"'),
    ]
    x, y, width, height = data["description_mask"]
    body.extend([
        _rect(x, y, width, height, f"url(#{prefix}-copy-bg)"),
        _text(65, data["description_y"], data["description"], size=24,
              fill="#e7e5df", extra='textLength="335" lengthAdjust="spacingAndGlyphs"'),
        _rect(62, 548, 228, 35, f"url(#{prefix}-copy-bg)"),
        _text(65, 575, "2026.12.01 – 12.31", size=23,
              fill="#dedcd5", extra='textLength="207" lengthAdjust="spacingAndGlyphs"'),
        # Retain the original white/red offer box, rounded corners and tax note.
        _rect(85, 813, 612, 160, "#fff"),
        _text(96, 854, data["offer"], size=27, fill="#191917"),
        _text(96, 954, f'{data["price"]:,}', size=102, fill=_WINE,
              family=_PRICE, extra='textLength="327" lengthAdjust="spacingAndGlyphs"'),
        _text(425, 951, "韓元起~", size=37, fill=_WINE),
        _rect(727, 812, 279, 153, _WINE),
    ])
    for y, bullet in zip((853, 895, 937), data["bullets"]):
        body.append(_text(735, y, "✓", size=29, fill="#ead2a0"))
        body.append(_text(762, y, bullet, size=25))
    return _svg(
        f"hero-{kind}",
        f'{data["title"]} 12月限定優惠，2026.12.01–12.31。'
        f'{data["offer"]}，{data["price"]:,}韓元起，未含增值稅。',
        "".join(body),
    )


def _text_width(value, size):
    """Conservative width estimate for the Noto Sans TC card text."""
    units = 0.0
    for char in value:
        if unicodedata.east_asian_width(char) in ("W", "F"):
            units += 1.0
        elif char.isspace():
            units += 0.32
        elif char in "MW@%":
            units += 1.0
        elif char in "ilI.,:;!|'":
            units += 0.36
        elif char.isupper():
            units += 0.76
        elif char.isdigit():
            units += 0.64
        else:
            units += 0.66
    return units * size


def _wrap(value, width=560, size=30):
    # Keep Latin names and dose units together, while allowing CJK wrapping.
    tokens = re.findall(r"[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*|\s+|.", value)
    lines = []
    line = ""
    for token in tokens:
        if not line and token.isspace():
            continue
        if line and _text_width(line + token, size) > width:
            # Carry a joining plus to the next line with its ingredient.
            trailing = ""
            if line.rstrip().endswith(("＋", "+")):
                trailing = line.rstrip()[-1]
                line = line.rstrip()[:-1]
            lines.append(line.rstrip())
            line = trailing + token.lstrip()
        else:
            line += token
    if line.strip():
        lines.append(line.strip())
    # Repair single-character orphans without changing any card's line count.
    # In 「...＋軟 / 膜」 move the complete 「＋軟膜」 component to line two.
    for index in range(1, len(lines)):
        if len(lines[index].lstrip("＋+").strip()) != 1:
            continue
        previous = lines[index - 1]
        split_at = max(previous.rfind("＋"), previous.rfind("+"))
        if split_at > 0:
            joined = previous[split_at:] + lines[index]
            if _text_width(joined, size) <= width:
                lines[index - 1] = previous[:split_at].rstrip()
                lines[index] = joined
    return lines


def price_sheet(kind, offers):
    """The original price-sheet layout, extended vertically for all offers.

    ``offers`` contains dictionaries with ``name``, ``net`` and ``id``.
    Names are wrapped before layout; neither content nor prices are truncated.
    """
    data = _kind(kind)
    entries = []
    for offer in offers:
        name = str(offer["name"])
        net = int(offer["net"])
        if net < 0:
            raise ValueError("Offer prices must be non-negative")
        lines = _wrap(name)
        highlighted = str(offer.get("id", "")) == "onda-us-hifu-300"
        card_height = max(120, 48 + len(lines) * 40 + (30 if highlighted else 0))
        entries.append((name, net, lines, highlighted, card_height))

    top = {"lifting": 340, "juvelook": 400, "potenza": 350}[kind]
    gap = 16
    cards_bottom = top + sum(item[4] for item in entries) + max(0, len(entries) - 1) * gap
    height = max(1080, cards_bottom + 132)
    prefix = f"dec-{kind}-sheet"
    body = [
        '<defs>'
        f'<linearGradient id="{prefix}-bg" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#322e2b"/>'
        '<stop offset=".35" stop-color="#25221e"/>'
        '<stop offset="1" stop-color="#181715"/>'
        '</linearGradient>'
        f'<radialGradient id="{prefix}-glow">'
        '<stop offset="0" stop-color="#82766a" stop-opacity=".14"/>'
        '<stop offset="1" stop-color="#82766a" stop-opacity="0"/>'
        '</radialGradient>'
        f'<clipPath id="{prefix}-brand"><rect x="790" y="38" width="247" height="62"/></clipPath>'
        '</defs>',
        _image(f"{kind}-list.jpg"),
        _rect(0, 0, 1080, height, f"url(#{prefix}-bg)"),
        f'<ellipse cx="430" cy="330" rx="470" ry="540" fill="url(#{prefix}-glow)"/>',
        # Reuse the original logo pixels; no logo redrawing or model editing.
        _image(f"{kind}-list.jpg", extra=f'clip-path="url(#{prefix}-brand)"'),
        _rect(446, 66, 188, 44, _WINE, radius=22),
        _text(540, 98, "SELENA 弘大", size=26, anchor="middle"),
        _text(540, 163, data["english"], size=39, family=_PRICE,
              weight=600, anchor="middle", extra='font-style="italic"'),
        _text(540, 242, f'{data["sheet_title"]} 12月限定優惠',
              size=60 if kind == "lifting" else 55, weight=900, anchor="middle"),
        _text(540, 318 if kind == "juvelook" else 275, "2026.12.01 – 12.31", size=22,
              fill="#d1cdc5", anchor="middle"),
    ]
    if kind == "juvelook":
        body.append(_text(540, 286, "劑量與部位由醫師看診後決定", size=21,
                          fill="#d1cdc5", anchor="middle"))

    y = top
    for name, net, lines, highlighted, card_height in entries:
        border = f'stroke="{_GOLD}" stroke-width="4"' if highlighted else ""
        body.append(_rect(70, y, 940, card_height, "#fff", radius=21, extra=border))
        text_y = y + (card_height - len(lines) * 40) / 2 + 29
        if highlighted:
            body.append(_rect(102, y + 17, 118, 29, _WINE, radius=15))
            body.append(_text(161, y + 39, "人氣組合", size=19, anchor="middle"))
            text_y += 15
        for index, line in enumerate(lines):
            body.append(_text(102, text_y + index * 40, line, size=30, fill="#1e1e1b"))
        amount_y = y + card_height / 2 + 18
        body.append(_text(935, amount_y, f"{net:,}", size=49,
                          fill=_WINE, family=_PRICE, anchor="end"))
        body.append(_text(938, amount_y, "韓元", size=23, fill=_WINE))
        y += card_height + gap

    body.append(_text(
        540, height - 44,
        "*以上價格為韓元，未含增值稅｜效果因人而異，療程由醫師看診後決定",
        size=19, fill="#c4c0b7", anchor="middle", weight=500,
    ))
    label = f'{data["sheet_title"]} 12月優惠價格表，共{len(entries)}項；價格為韓元，未含增值稅。'
    return _svg(f"prices-{kind}", label, "".join(body), height=height)


def lifting_plan_banner():
    """Retain the planning illustration and price, updating the offer name."""
    body = [
        '<defs><linearGradient id="dec-plan-copy-bg" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#1d1823"/>'
        '<stop offset=".12" stop-color="#111a29"/>'
        '<stop offset="1" stop-color="#111b2b"/>'
        '</linearGradient></defs>',
        _image("lifting-plan.jpg", width=1122, height=1402),
        _rect(86, 1117, 962, 78, "url(#dec-plan-copy-bg)"),
        _text(561, 1175, "美版音波 300發 × ONDA 70kJ", size=58,
              family=_SERIF, weight=500, anchor="middle"),
    ]
    return _svg(
        "lifting-plan", "同樣300發，為什麼打的位置不一樣？規劃示意。"
        "美版音波300發×ONDA70kJ，165.8萬韓元，未含增值稅。",
        "".join(body), width=1122, height=1402,
    )
