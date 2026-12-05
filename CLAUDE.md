# CLAUDE.md

## 이 저장소는
- 가상 회사 **누리정밀**의 통합 ERP 실습 저장소입니다.

## 기준 문서
- 요구사항: `docs/02_요구사항정의서.md` (번호 `REQ-001` 형식)
- 설계: `docs/03_설계서.md` (데이터 13종, 화면 `SCR-xx`, 권한)
- 할 일: `docs/작업목록.md` (작업 `T-xx`, 끝나면 `[x]`)

## 폴더 구조
- `index.html` — 화면 틀 하나 (해시 라우팅)
- `css/` — 스타일 (`style.css`)
- `js/store.js` — 저장 창구 (데이터 읽기·쓰기 전담)
- `js/app.js` — 메뉴, 라우팅, 역할 바꾸기
- `js/csv.js` — CSV 읽기·쓰기 도구 (화면 없음)
- `js/modules/` — 화면별 코드
- `data/` — 초기 데이터 CSV

## 데이터 규칙
- 데이터는 `js/store.js` 함수로만 읽고 쓴다 (`localStorage` 직접 사용 금지)
- 함수: `list` · `get` · `save` · `remove` · `stockOf` · `exportAll` · `importAll`
- 화면 설정 함수: `getRole` · `setRole` (고른 역할 `nuri.role`, 저장 대상 13종 아님)
- store 함수는 모두 `async`, 부르는 쪽은 반드시 `await`
- 저장 이름은 영어(`workOrders`), 화면 표시는 한글(작업지시)
- 금액은 원 단위 정수 (소수점 없음, 부가세 제외)
- 날짜는 문자열 `YYYY-MM-DD`
- 재고는 따로 저장하지 않고 `stockMoves` 합계로 계산

## 코드 규칙
- 기능마다 관련 요구사항 번호를 주석으로 단다 (`// REQ-003`)

## 웹페이지 규칙
- 외부 라이브러리 금지 (CDN 포함, HTML·CSS·JS 직접 작성)
- `<meta charset="utf-8">` 필수
- `word-break: keep-all` 적용
- 휴대폰 375px 폭에서 가로 스크롤 없음

## 문서 규칙
- 맨 위에 가상 회사 문서임을 표시
- 표 맨 아래에 합계 또는 요약 행
- 인코딩은 UTF-8 (BOM 없음)
- 예외: 화면에서 내려받는 엑셀용 CSV(REQ-018)는 BOM 포함 (엑셀 한글 깨짐 방지). `data/` 안의 CSV는 그대로 BOM 없음

## 일하는 방식
- 작업이 끝나면 바꾼 파일과 관련 요구사항 번호(REQ-xxx)를 요약

## 하지 말 것
- 실제 개인정보 사용 (이름·연락처·주소 등은 가상으로)
- 요구사항에 없는 기능 임의 추가
