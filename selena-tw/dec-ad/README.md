# SELENA Taiwan · December 2026 landing draft

## Scope and source

New route: `/selena-tw/dec-ad/`. Derived from the live November landing at
`https://www.skinbridgekorea.com/selena-tw/nov-ad/` and the clinic's December
poster provided in this conversation. The original poster is preserved unchanged
at `img/december-offers.png`.

The November page, shared LINE routing, root homepage, main Taiwan homepage,
domain configuration, existing open pull requests and ad accounts are unchanged.
This branch is for review. No production deployment or ad spend is included.

## December decisions

- Preserve the original ivory, wine and gold palette, the 600 px layout, the
  existing SELENA model photograph and the checkbox-to-LINE consultation flow.
- Lead with Rejuran black 2 cc + LDM 5 minutes; follow with Juvelook Skin 2 cc
  and the 4 cc pore-care combination. This order is a campaign hypothesis,
  not a claim of popularity or conversion performance.
- Present three lifting/contour options and keep the remaining offers in
  expandable categories. All 22 poster offers appear once.
- Primary prices include 10% VAT. The original pre-tax amount is shown under
  every price. No FX conversion or competitor-price claim is used.
- Do not carry November's 5% reward, unsupported free gifts, device generations,
  injection methods or guaranteed results into this campaign.
- Dates use December 1–31, 2026, matching the current campaign context. The
  supplied poster gives December 1–31 without specifying a year.

## Source of truth and rebuild

`offers.json` contains all 22 original names, pre-tax amounts and calculated
VAT-inclusive amounts. `index.template.html` contains the page structure.
Run `python selena-tw/dec-ad/build.py` from the repository root after editing
either file. Commit the regenerated `index.html`; the deployed page does not
need Python or a JSON fetch at runtime.

The main artwork uses a CSS crop of the existing November model asset.
The bottom 27% is clipped so its old promotional panel never appears.
The December poster remains available in an expandable original-image section.

## Consultation and measurement

- Reuse `../line-routing.js?v=20261115-tag`, including the existing official
  account `@168qbbhv`, source tags and `https://lin.ee/pjUu4a4` fallback.
- Prepare the selected names, VAT-inclusive prices, a December introduction,
  travel-date prompt, `#SELENA_202612` and the existing source tag before opening
  LINE. The visitor still has to review and send the message.
- Keep the two existing Meta Pixel destinations. Pixels load only on the
  production hostname and exact December route, and never with `?preview`.
- `Contact` continues to mean a LINE link click. It is not a received inquiry,
  qualified patient, confirmed reservation or paid visit. Evaluate business
  performance with these downstream outcomes and acquisition cost separately.

## Review before launch

Confirm December clinic availability and any fees not specified on the poster.
Confirm device/tip and delivery-method details if those are to be stated in ad
copy. Do not infer them from labels such as 黃金微針, DDR, SFA or 美版音波.
The attached poster is the only price/offer source used for this draft.

Review the page and selected hero offer before merging. Merge/deploy only this
new route through the existing GitHub Pages workflow; do not overwrite November.

## Review artifacts and checks · 2026-12-01

- `review/SELENA_December_Draft_v1.html`: portable review page, with local assets,
  styling and behavior embedded. Open it in a browser. External Google Fonts
  are optional; local fonts are the fallback. This snapshot never loads pixels.
- `review/SELENA_December_Mobile_v1.jpg`: the verified 390 px mobile first screen.
- Original 22 names and prices checked against the poster; all VAT amounts,
  unique rendered IDs, asset references and JavaScript syntax checked.
- Browser review at 320 and 390 px found no horizontal overflow. Removed the
  old promotional panel from the visible crop of the November model image.
- Selection, deselection, category expansion, navigation and combined LINE
  message content verified. December campaign and Meta source tags survived.
- Poster, model and clinic images loaded. Preview did not load a Meta pixel.
- Actual LINE submission and production pixel delivery were not performed.

The portable review file is a snapshot: regenerate it after changes instead of
using it as the editable source. Production assets are the files in this folder.
