# Skinbridge — 비제휴 병원 수집정보 검수 도구 (시범판)

이 폴더는 **실제 홈페이지·Google Apps Script 관리자를 수정하지 않는 독립적인 검수 도구**입니다. 기존 `tw/data/dir.json`의 병원 고유 ID와 조사 자료의 `DB ID`를 연결하고 필드별로 수동 승인하는 데 사용합니다.

## 사용 방법
1. [Skinbridge 비제휴 34개 조사 엑셀]의 **34곳 진료정보** 시트만 선택해 **CSV UTF-8**로 저장합니다. 또는 동일 열 구조를 가진 JSON 레코드 배열을 준비합니다.
2. 저장소 루트에서 `python -m http.server 8000`을 실행하고, `http://localhost:8000/admin/clinic-review/`로 접속합니다. 웹서버에서는 `../../tw/data/dir.json`을 자동으로 읽습니다. 다른 환경에서는 첫 번째 버튼으로 원본 DB를 선택합니다. **`file://`로 HTML을 직접 열면 브라우저 모듈이 차단될 수 있습니다.**
3. 조사 CSV/JSON을 선택합니다. 화면에 기존 DB ID와 이름 일치 여부, 기존값, 수집값, 출처·등급이 나타납니다.
4. 각 필드에서 **승인 / 제외 / 보류**를 선택합니다. 전체 승인 버튼은 없으며 누락·중복·제휴 표기·ID 불일치·출처 없는 항목과 오래된/네트워크 공통 정보는 승인 차단됩니다.
5. **검수 상태 저장**으로 세션 JSON을 내려받고 재개할 수 있습니다. **승인 정보 내보내기**는 확인된 항목만 포함한 `skinbridge.clinic-review-approval.v1` JSON을 내려받습니다.

### 병원 대표 사진 수집 정책 (2026-12-02 추가)
- 비제휴 병원 정보 수집 시 **병원당 대표 사진 후보 1장**을 같이 조사합니다. 1순위 공식 홈페이지에 공개된 병원 내부(접수대·대기실), 2순위 병원 외관·간판, 3순위 권리 확보된 공식 시설 이미지를 사용합니다.
- 수집 자료에는 `representative_photo` 객체(`candidate_url`, `source_page_url`, `photo_type`, `selection_status`, `rights_status`, `permission_evidence_url`, `note`)를 추가합니다. 후보가 없는 곳은 `not_checked` 또는 `not_found`로 표시하여 이미지를 만들어 내지 않습니다.
- **사진이 공식 홈페이지에 공개되어 있다는 사실은 Skinbridge의 복제·상업적 게시 허가가 아닙니다.** 이용허락 증빙이 없으면 후보 출처 링크만 보관하며 이미지를 저장·재호스팅·핫링크·카드 게시하지 않습니다.
- 검수 도구는 해당 병원 공식 홈페이지 출처와 **상업적 이용 허가 증빙 URL**이 모두 있어야 대표 사진 항목의 승인을 허용합니다. 단, 이는 브라우저 시범 검수이므로 실제 배포 시 서버측 권한·이용허락 범위를 별도로 재검증해야 합니다.
- 100곳 시범 조사에서는 사진 수집 칸 100개를 생성했고 공식 홈페이지에서 실내 사진 후보 2건을 확인했습니다. **나머지 98곳은 사진 미조사이며, 후보 2건의 이용허락도 아직 확보되지 않았습니다.**
- 사용자 요청 범위는 **향후 전체 비제휴 병원 수집**에 동일하게 적용합니다. 외부 광고·의료진·환자 사진을 병원 대표 사진으로 임의 대체하지 않습니다.

### 다음 조사부터 시설 사진 후보 자동 탐색

공식 홈페이지 URL과 진료 항목·운영시간을 수집해 `skinbridge.clinic-research.v1` JSON으로 저장한 뒤 **같은 조사 회차에서 사진 후보까지 자동 수집**합니다.

```sh
node admin/clinic-review/run-facility-photo-scout.mjs \
  --input admin/clinic-review/pilot-100-20261202.json \
  --output ./clinic-research-with-photo-candidates.json \
  --csv-input admin/clinic-review/pilot-100-20261202.csv \
  --csv-output ./clinic-research-with-photo-candidates.csv \
  --limit 100 \
  --max-pages 3 \
  --delay-ms 1500
```

- **대상**: `website_status=official_site_checked`이고 `fields.key=website`가 확인된 병원만. 아직 사이트가 확인되지 않은 병원과 사진 후보가 이미 존재하는 병원은 건너뜁니다.
- **탐색 순서**: 공식 웹사이트의 메인 HTML → 공식 도메인 내 시설·병원환경·내부·갤러리 페이지(최대 3페이지). 이미지 파일은 내려받지 않고 HTML의 URL·alt 등 메타데이터만 확인합니다. 사람/모델/시술 전후/이벤트 이미지와 로고는 후보에서 제외합니다.
- **결과**: 병원마다 `representative_photo` 1개 객체를 유지합니다. `candidate_url`, `source_page_url`, `photo_type`, `selection_status`를 저장하고 `rights_status=unverified`로 처리합니다. `auto_candidate_needs_visual_review` 상태는 **시설 사진이라고 시각적으로 확정한 상태가 아닙니다**.
- **접근 제한**: 공식 도메인이 아닌 링크를 열지 않고, `robots.txt` 금지·접속 실패·DNS 안전 검사 실패를 우회하지 않습니다. 이 경우 `robots_blocked`, `robots_unavailable`, `fetch_failed`, `dns_not_public_or_unavailable`, `not_found` 등으로 남깁니다. 자바스크립트에서만 렌더링되는 사진은 탐지하지 못할 수 있습니다.
- **서버 부하 배려**: 한 병원 최대 3개 HTML 페이지, 페이지 사이 기본 1.5초 이상 간격(`robots.txt`의 crawl-delay가 있으면 그 값 우선), 요청당 기본 8초 제한, HTML 최대 2MB입니다. 병원별·사이트별 접근 정책과 이용조건은 별도 확인합니다.
- **검수와 저작권**: 후보 URL을 발견한 것만으로 상업적 복제/재호스팅/직접 링크 허가가 생기지 않습니다. 실제 이미지 시각 검수와 이용 허가 증빙을 마치기 전에는 관리자 승인 및 홈페이지 게재를 차단합니다. 실물 사진이 불명확하면 `not_found`로 남기며 생성/임의 대체하지 않습니다.
- **쓰기 위치**: `--output`과 `--csv-output`은 새로운 검수용 파일을 만들어야 합니다. 기존 원본 JSON/CSV와 `tw/data/dir.json`은 덮어쓰지 않습니다. GitHub main 병합·배포·실서비스 업로드는 하지 않습니다.

### 조사 진행률·재검색·갱신 상태

- `admin/clinic-review/research-dashboard.html`은 **GitHub 작업 브랜치의 조사 원장과 배치 JSON을 읽기만 하는** 관리자 검수용 대시보드입니다. 사이트 메인 디자인이나 운영 DB에는 영향을 주지 않습니다.
- 대시보드에서 비제휴 표시 전체 병원 수, 고유 ID 기준 조사 완료/남은 수, 공식 홈페이지·시술·진료시간·공식 인스타그램·사진 후보 확보 수를 별도로 표시합니다.
- `research-ops.mjs`는 미확인 홈페이지 **7일 이상 경과 후 재검색**, 공식 사이트 정보 **30일 이상 경과 후 재검토**, 시술·진료시간·사진·공식 인스타그램 누락 보완, 지점·주소 불일치 수동 검수 대상을 구분합니다. 이는 작업 추천 목록이며 실제 검증을 수행했다고 뜻하지 않습니다.
- `node admin/clinic-review/research-queue.mjs`로 원장의 진행률과 재검토 추천 대상을 확인할 수 있고, `--json` 옵션으로 자동화 처리용 JSON을 출력할 수 있습니다. 재검색 후 원본 조사 배치를 덮어쓰거나 기존 기본조사 완료 수를 중복으로 올리면 안 됩니다.
- 기존 `Skinbridge 비제휴 병원 자동조사`의 **시간별 작업 프롬프트**에 이 큐를 참고하도록 추가했습니다. 공식 홈페이지 검증·결과 기록은 자동조사의 각 회차에서 수행되며, 현재 저장소에 사이트 무단 스크래핑/자동 배포를 위한 별도 GitHub Actions 주기 실행기는 없습니다.
- GitHub의 **Draft PR #5** 범위에서 구현·검증 중이며 별도 승인 전에는 운영 main 병합·실사이트 공개·사진 게시를 하지 않습니다.

### 주의
- **운영 DB·홈페이지·Google Sheet·Apps Script를 자동 수정하지 않습니다.** 승인 JSON도 운영에 직접 적용 가능한 패치가 아닙니다. 실제 반영은 별도 서버측 검증·관리자 승인 및 배포 검토가 필요합니다.
- 이 페이지는 GitHub Pages에 포함되어 접근할 수 있게 될 경우 URL을 아는 사람이 열 수 있습니다. 현재는 별도 계정 로그인/권한 부여를 구현하지 않았으므로 **환자 개인정보·계약서·미공개 사진/가격**을 입력하지 마세요. 파일 입력은 브라우저 메모리에서만 처리하고 서버에 전송하지 않습니다.
- 기존 `dir.json`에 없는 **홈페이지 URL/시술·장비 정보**는 승인 내보내기에서 보조 필드로만 다룹니다. 사이트 필드로 직접 매핑하지 않습니다.
- `hours.mon~sun`의 **공란은 미확인**, '휴진/휴무' 명시는 별도 값입니다. 일요일 정보가 없는 경우 임의로 휴진을 채우지 않습니다.
- `네트워크 공통 메뉴(지점별 미확인)` 및 `과거 행사`는 해당 지점의 현재 시술로 승인하지 않습니다.
- `partner` 열 공란이 실제 비제휴 계약의 법적 증거는 아니고, 외국인환자 유치등록도 별도 검증 대상입니다.

## 품질 확인
```sh
node --test admin/clinic-review/core.test.mjs admin/clinic-review/pilot100.test.mjs admin/clinic-review/facility-photo-scout.test.mjs admin/clinic-review/research-ops.test.mjs
```

## 이후 적용 단계 (이번 PR 범위 밖)
1. Google Apps Script 관리자의 실사용 인증·권한 체계를 확인.
2. 승인된 내역을 서버에서 재검증(병원 ID, 제출자 권한, 기존 DB SHA, 출처, 지점, 변경 이력).
3. 비제휴 병원 공개·예약 링크와 외국인환자 유치등록·저작권 정책을 검토.
4. 운영 반영을 별도 승인한 경우에만 관리 시스템에 연결.

시범조사에 사용한 **공개된 병원 기본정보 및 출처 링크**가 포함된 `pilot-100-20261202.json` / `.csv`는 이 PR 브랜치에 수동 커밋했습니다. 병원 사진 **이미지 파일 자체**, 사용허가서, 환자 정보, 계약자료 등 비공개 자료는 저장소에 커밋하지 않습니다. 향후 자동 수집분도 검수 전에는 저장소에 자동 게시하지 않습니다.


### 중단 시 자동 재개 방식 — 작업 브랜치 준비 단계 (2026-12-02)

사용자가 요청한 목표는 **한 번 시작 → 공식 출처 조사 배치 저장 → 다음 실행 자동 요청 → 전수조사 완료 시 종료**다.

- `research-continuation.mjs`는 `tw/data/dir.json`의 Git blob SHA, 3,513개 비제휴 병원 ID, 기록된 배치 ID 및 조사 원장의 처리 수, 최초 3,423개 대기열 스냅샷을 대조하고, **현재 미조사 대상만** 다음 최대 30개 조사 후보로 반환한다. `node admin/clinic-review/research-continuation.mjs`는 읽기 전용이다.
- `research-continuation.test.mjs`는 원본 변경, 중복 조사, 대기열 행 번호 불일치, 원장 카운터 불일치 시 조사 중단되는지 테스트한다.
- `.github/workflows/clinic-research-resumable.yml`은 **스테이징 워크플로**다. 검증 가능한 조사 워커가 연결되어 있고 실제 조사량이 증가한 경우에만 결과를 작업 브랜치에 커밋한 뒤 `workflow_dispatch`로 다음 1회차를 이어서 요청하도록 설계했다. 진전이 없거나 공식 검증 워커가 없으면 다음 회차를 무한 반복하지 않고 **중단**한다.
- **현재 자동 실행 불가 조건:** `admin/clinic-review/research-source-worker.mjs`에 실제 공식 홈페이지 검색·대조 구현이 없다. GitHub Actions `workflow_dispatch`는 워크플로 파일이 기본 브랜치에 등록되어야 가능하므로 **별도 승인 없이 main 브랜치에 등록하지 않는다**. 이 두 조건이 충족되기 전에는 무인 3,413곳 전수조사가 가동된 상태가 아니다.
- 기본 브랜치에는 조사 전용 워크플로 등록만 별도 검토해야 하며, 연구 코드·병원 배치 JSON·운영 DB·홈페이지 디자인을 병합할 필요는 없다. 유료 API, 제3자 사이트 약관을 위반하는 대량 크롤링, 사진 복제·게시, 예약 연계 및 실서비스 배포는 별도 승인이 필요하다.
- 기존 매시간 ChatGPT 조사 작업은 이 대체 경로가 실제로 작동한다고 검증되기 전까지 무단 중단하거나 완료로 표시하지 않는다. 계획/대기열에 있는 병원은 실조사 완료 건수로 집계하지 않는다.


### 공식 홈페이지 후보 탐색·직접검증 처리량 시험 (2026-12-02)

**목적:** 기존 30곳 단위의 수동 검색 호출을 늘리는 대신, **대기 중인 1,000곳의 공식 홈페이지 후보를 1회 공개 데이터 검색으로 선별**하고 그중 최대 **120개 사이트를 한 번의 실행에서 4개씩 병렬 검사**합니다.

- `homepage-candidate-source.mjs`: 서울 범위 OpenStreetMap(Overpass) 공개정보에서 **웹사이트 태그가 있는 의료기관 후보**를 한 번만 조회, 원본 DB의 이름/전화와 GPS 위치 250m 이내 대조. 이름 또는 전화 일치하지 않으면 제외. 결과는 *공식 사이트 후보*일 뿐 검증된 정보가 아닙니다.
- `homepage-evidence.mjs`: 공개 DNS인지 확인, robots.txt 제한 준수, 웹사이트 직접 HTML 확인, 병원명 + 독립적인 주소/전화가 함께 있을 때만 `verified_direct`로 반환. 403/502/접속불가 등은 미확인으로 유지합니다. 병원 홈페이지의 동적 JS 사이트는 자동 확인에 실패할 수 있습니다.
- `run-homepage-throughput.mjs`: 전체 1,000곳 코호트에서 이미 조사한 고유 ID를 제외한 뒤 한 번에 후보를 선별하여 최대 120개 URL을 동시 검증하고, **원장과 구분된 연구 리포트**만 출력합니다. 의료서비스 품질 평가, 환자 유치 자격·예약 승인 아님.
- `.github/workflows/clinic-homepage-throughput.yml`: 실행 요청 파일이 작업 브랜치에 생성될 때 **1회에 한해** 실행. 후보/검증 결과 리포트만 `homepage-scout-results/`에 저장하며 `tw/data/dir.json`, `research-ledger-v1.json` 및 `main`은 변경하지 않습니다. 공식 URL 직접검증된 결과도 원장 반영 전 중복·지점 확인 및 검수가 필요합니다.
- **출처/저작권:** OSM © OpenStreetMap contributors, Open Database License (ODbL): https://www.openstreetmap.org/copyright . 공개 데이터의 사이트 URL 태그는 어디까지나 발견 후보; 환자·의료광고 정보로 직접 사용 금지. 재배포할 경우 ODbL 의무 검토.
- **네이버 검색 API는 사용하지 않음:** 2026-09-07 이후 검색 API 약관은 검색결과 저장/AI 활용/수익목적 등 제약이 있으므로 본 병원 DB 구축의 자동 검색 소스로 사용하지 않습니다. https://developers.naver.com/products/terms/
- **속도 KPI:** "대상 대조 / 후보 발견 / URL 직접 접근 시도 / 독립 근거로 공식 확인"을 서로 다른 지표로 기록. 배치 설정 변경만으로 실제 검증량이 증가했다고 주장하지 않음.
- **안전:** 한 번의 OSM API 공개 추출만 시도하며 사이트 방문은 최대 4개 병렬·최대 120개. robots.txt, 공개 주소 검증, 요청 시간/문서 크기 제한을 우회하지 않습니다. 무료 데이터 서비스의 공유자원 제한에 걸리면 중단하고 오류 기록을 보존합니다. 이 실행에는 시설사진 수집/인스타그램 자동검증을 포함하지 않습니다.

```sh
node --test admin/clinic-review/homepage-throughput.test.mjs
node admin/clinic-review/run-homepage-throughput.mjs --output /tmp/skinbridge-homepage-throughput.json --verify-limit 120 --concurrency 4
```

**주의:** 이 파일은 조사 엔진 시험 실행이 실제로 1,000곳의 최종 검증을 마쳤다는 뜻이 아닙니다. 공식 사이트가 확인되지 않은 곳은 미확인으로 유지하고, 운영정보 변경은 별도 승인받아야 합니다.
