# SELENA Taiwan · December 2026

## Latest user decision · 2026-12-01

The user selected: keep the existing November event page and change only its
information for December. The prior new visual concepts are not applied.

The source page is `/selena-tw/nov-ad/`. Its 600 px layout, ivory/wine/gold
palette, type, original model photographs, section order, checkbox cards and
fixed LINE consultation bar are retained. The new campaign route is
`/selena-tw/dec-ad/`. The November page and its image files remain unchanged.

## Updated information

- December 1–31, 2026; December labels in the page, banners and LINE message.
- All 22 treatment combinations, doses and pre-tax prices from the user's
  December poster, preserved unchanged in `img/december-offers.png`.
- The original display convention is retained: prices exclude VAT and say
  `未含增值稅`. Render `offers.json`'s `net`; do not mix it with `gross`.
- The three existing sections contain lifting/contour (8), Juvelook/skin
  boosters (7), and microneedling/laser packages (7).
- The RF 900 + HIFU 900 combination includes LDM **12 minutes**, not 15.
- November-only combinations such as FORMA + fox injection, UltraCol,
  under-eye filler and Skinvive are replaced with the supplied December offers.
- The plan illustration retains its 1,658,000 KRW pre-tax offer, with the
  device-generation wording removed to match the December source.

## Unchanged 5% reward

The user explicitly requested continuation of the November reward. It requires
spending at least KRW 3,000,000 before VAT and presenting the ad screenshot
during LINE consultation. Credit cannot be used the same day and is valid for
six months. This is future-use credit, not an immediate discount.

## Source and rendering

`offers.json` is the treatment/price source. `index.template.html` preserves the
November page structure. `style.css` contains the original November stylesheet
plus the SVG display rule. `banners.py` keeps the original banner photographs
and logos and updates information using native SVG text layers. It renders the
price sheets with the original dark background, white cards and wine amounts;
their height follows the increased number of December items. No newly generated
model or Christmas campaign artwork is used.

Rebuild from the repository root:

```sh
python selena-tw/dec-ad/build.py
```

Commit the generated `index.html` together with its source files. No Python or
JSON fetch is needed by visitors. Original image references intentionally point
to `../nov-ad/img/` so the approved photographs are reused without re-encoding.

## Consultation and measurement

Reuse `../line-routing.js?v=20261115-tag`, the existing official LINE account
`@168qbbhv`, source tags and `https://lin.ee/pjUu4a4` fallback. Preserve the
selection count, selected procedure names, travel-date prompt and screenshot
reminder; the introduction and `#SELENA_202612` identify the December campaign.
The visitor reviews and sends the prepared message in LINE.

The two original Meta Pixel destinations are retained. Pixels and Contact
tracking run only on the production hostname and December route, never under
`?preview`. Contact means a LINE link click, not a received inquiry or booking.

## Prior work and scope

The previous alternative design is preserved in Git history at commit
`f1b36a7f0332b1e362acd6e6a59172849ff5cf33`. Files under `review/` are superseded
historical previews and are not the current page or production artifacts.
The root homepage, `/tw/`, November page, shared routing, domain configuration,
ad accounts and budgets are outside this information update.
