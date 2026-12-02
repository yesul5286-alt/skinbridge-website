Read treatment prices from text taken from Seoul clinics' official homepages, and write them as a Python dict. No web access; use only the given text. Never guess or convert quantities.

Input: blocks starting with `### <clinic_id> <clinic name> (<district>)` followed by lines from that clinic's own site (Korean).

Target treatments (key → what counts):
- `ulthera100`: 울쎄라 / Ulthera(py) — price for exactly 100샷. (300샷 etc. → use key `ulthera_other` with the shot count in unit.)
- `thermage_eye225`: 써마지 눈가/아이 — exactly 225샷. (Other Thermage prices → `thermage_other` with unit.)
- `shurink100`: 슈링크 (incl. 슈링크 유니버스) — exactly 100샷. (Other shot counts → `shurink_other` with unit.)
- `onda_face`: 온다 리프팅 — face (얼굴/전체얼굴), one session; put shot/kJ in unit if given. Body → skip.
- `botox_jaw`: 사각턱(턱) 보톡스/톡신 — one session. Put brand in unit (e.g. '국산', '나보타', '제오민', '보톡스(엘러간)', '코어톡스', brand not stated → '').
- `filler1cc`: 필러 — exactly 1cc (any area). Put brand in unit (e.g. '국산', '레스틸렌', '쥬비덤', '벨로테로').
- `rejuran2cc`: 리쥬란 힐러 — exactly 2cc. (1cc or other → `rejuran_other` with unit.)
- `booster`: 물광주사 or 쥬베룩 (스킨) — one session; put which one and amount in unit (e.g. '쥬베룩 2cc', '물광 1회').
- `pico1`: 피코토닝 (피코레이저 토닝, 피코슈어/피코플러스 토닝) — one session, full face. Packages of N sessions → skip unless the per-session price is written.
- `potenza1`: 포텐자 — one session, full face; put tip/option in unit if given.

Output (exactly this shape):
```
P = {
'<clinic_id>': [
  ('<key>', <price in KRW as int>, '<unit/brand note or empty>', '<vat>', '<kind>', '<short original text, max 40 chars>'),
  ...
],
...
}
```
- price: the price a customer pays as written. '9.9만원' → 99000, '49,000원' → 49000. If both a list price and a discounted/event price are shown for the same item, take the discounted one. Ignore per-shot add-ons, "부터/~" ranges only if no single number is clear (then skip).
- vat: 'incl' if the text says VAT 포함, 'excl' if VAT 별도/부가세 별도, else 'unk'.
- kind: 'event' (이벤트/할인/특가/프로모션/월간), 'first' (첫방문/첫구매/체험가/1인1회), 'regular' (정상가/가격표), else 'unk'.
- One clinic may have several rows (e.g. two botox brands). Skip combo packages (A+B 세트), memberships, multi-session packages, and anything you cannot tie to one target treatment and quantity.
- Skip a whole block if it is clearly another branch's or a different clinic's price list.
- Include only clinics with at least one row. Use only clinic_ids from the input.
- Check the file: `python -c "import runpy;P=runpy.run_path(r'<output>')['P'];print(len(P),sum(len(v) for v in P.values()))"`.

Final report (short, in Korean): blocks read, clinics written, rows written, main reasons for skips, anything doubtful.
