<img src="apps/demo/public/logo.svg" width="64" height="64" alt="Neo Editor 로고">

# Neo Editor

표와 이미지를 편집하고, HTML로 저장하고, 메일용으로 내보낼 수 있는 웹 오피스 에디터 라이브러리입니다.
React나 Vue 없이 동작합니다.

- **[사용 매뉴얼](doc/07-user-guide.md):** 글을 쓰는 사람용. 그림을 보며 따라 할 수 있습니다.
- **[개발자 매뉴얼](doc/06-manual.md):** 페이지에 에디터를 넣는 개발자용

## Windows 프로그램

[릴리스](https://github.com/SimonKOC/neo-editor/releases)에서 설치 파일을 받습니다. 코드 서명이 없어 처음 설치할 때 Windows가 경고할 수 있습니다. 사용법은 [사용 매뉴얼](doc/07-user-guide.md#windows-프로그램)에 있습니다.

## 실행 방법

### 1. 준비

[Node.js](https://nodejs.org) 24가 필요합니다. 24에서 확인했고, 함께 설치되는 corepack을 사용합니다. pnpm은 따로 설치하지 않아도 됩니다.

```powershell
node -v
corepack --version
```

### 2. 패키지 설치 (처음 한 번)

```powershell
cd C:\MyCoding\neo-editor
corepack pnpm install
```

pnpm을 내려받을지 물으면 `Y`를 입력합니다.

### 3. 데모 실행

```powershell
corepack pnpm dev
```

브라우저에서 <http://localhost:5173>을 엽니다. 이 포트를 이미 쓰고 있으면 다른 번호로 열리므로 터미널에 나온 주소를 사용하세요.
끝낼 때는 터미널에서 `Ctrl+C`를 누릅니다.

### 4. 써보기

1. **표**: 툴바의 `표`에서 크기를 고릅니다. 셀을 드래그해 선택하면 병합할 수 있고, 열 경계를 끌면 너비가 바뀝니다. 배경색은 페인트 통 아이콘에서 추천 색이나 전체 색을 고르고 `적용`을 누릅니다.
2. **이미지**: 붙여넣거나 끌어다 놓고, 모서리를 끌어 크기를 바꿉니다. 파일은 `examples/image-server/out` 폴더에 저장됩니다.
3. **아래쪽 탭**: `HTML`에서 소스를 고치고, `미리보기`에서 결과를 봅니다. `편집`으로 돌아오면 고친 소스가 반영됩니다.
4. **파일 열기 / Word 저장**: `.docx`나 `.md` 파일을 불러오고, `.docx`로 내려받습니다.
5. **변경 추적**: 켜고 편집하면 추가와 삭제가 표시되고, 목록에서 적용하거나 취소합니다.
6. **인쇄**: 인쇄 창에서 `PDF로 저장`을 고르면 PDF가 됩니다.

데모는 문서를 저장하지 않으므로 새로고침하면 내용이 사라집니다. 메일로 바꾼 결과(`.eml`)는 [메일 서버](doc/06-manual.md#메일-서버) 예제에서 확인할 수 있습니다.

## 지금 되는 것

- **서식:** 글꼴, 크기, 굵게/기울임/밑줄/취소선, 글자색/배경색, 서식 복사, 제목, 정렬, 줄간격, 문단 간격, 들여쓰기, 목록, 다단계 번호, 인용, 링크
- **문서:** 템플릿(직접 추가하고 브라우저나 서버에 저장), 단을 나누는 레이아웃 21가지, 자동으로 바뀌는 목차, 각주, 서명
- **표:** 삽입, 행/열 추가·삭제, 셀 병합·분할, 열 너비와 행 높이 조절, 행/열 옮기기와 크기 맞추기, 셀 배경색, 테두리, 선을 그어 셀 나누기, 세로 정렬, 표 위치, 표 스타일, 행 정렬, 합계와 평균 자동 계산
- **이미지:** 파일 선택, 붙여넣기, 드래그, 크기 조절, 자르기, 회전, 정렬, 옆으로 글 흘리기
- **글자 읽기(OCR):** 이미지와 PDF 속의 한글과 영어를 글로 바꾸고, 원본과 비교해 고친 뒤 본문에 넣기
- **파일과 동영상:** 파일 첨부, 유튜브·Vimeo·네이버 TV 동영상
- **편집:** 실행 취소, 찾기/바꾸기, 특수문자
- **HTML:** 소스 보기와 편집, 위험하거나 지원하지 않는 태그와 중복 태그 정리
- **메일:** 메일용 HTML과 텍스트 본문 변환, 이미지 CID 첨부, 받는 사람마다 `{이름}` 바꾸기, `.eml` 내보내기
- **붙여넣기:** Word, Excel, 한글에서 서식, 목록, 표를 유지. Word 그림도 유지 (한글 문서 속 그림은 따로 넣어야 함). Markdown으로 적힌 글자는 서식으로 바꿈
- **Word 파일:** `.docx` 불러오기와 내보내기
- **Markdown 파일:** `.md` 불러오기. Mermaid 도표는 그림으로 바꿈
- **협업:** 댓글, 변경 추적, 여러 명이 함께 편집
- **보기:** 사이트에 맞춘 툴바 색과 모서리, 디자인 10가지(`modern`, `classic`, `minimal`, `raised`, `simple`, `soft`, `navy`, `aurora`, `paper`, `bold`), 어두운 화면, 휴대폰 화면, 인쇄와 PDF 저장, 전체 화면, 글자 수, 키보드만으로 툴바 사용 (본문에서 `Alt+F10`, 이동은 화살표)

전체 계획은 [기능 리스트](doc/01-features.md)에 있습니다.

## 내 페이지에서 사용하기

`corepack pnpm build`를 실행하면 `packages/ui/dist/`에 다음 파일이 생깁니다.

- `neo-editor.js`: CSS까지 들어 있는 단일 파일
- `content.css`: 저장한 글을 보여주는 페이지용 스타일
- `THIRD-PARTY-LICENSES.txt`: 포함된 오픈소스의 라이선스. 배포할 때 함께 넣어 주세요.

JSP, PHP, 일반 HTML 어디서나 `<script>` 하나로 쓸 수 있습니다.

```html
<script src="neo-editor.js"></script>

<form method="post">
  <textarea id="body" name="body"></textarea>
  <button>저장</button>
</form>

<script>
  var editor = NeoEditor.create('#body', { height: 400 });
</script>
```

`textarea`를 지정하면 그 자리를 편집기가 대신하고, 폼을 보낼 때 HTML이 `body` 값으로 들어갑니다. `div`를 지정하면 그 안에 편집기를 넣습니다. 빌드한 뒤 `examples/script-tag.html`을 브라우저로 열면 바로 볼 수 있습니다.

옵션, 메서드, Vue와 React, 이미지 업로드, Word 파일, 공동 편집, 메일은 [개발자 매뉴얼](doc/06-manual.md)에 있습니다.

## 구조

| 경로 | 내용 |
|---|---|
| `packages/core` | 편집 엔진, 저장/복원, XSS 필터 (UI 없음) |
| `packages/ui` | 툴바와 소스 보기를 포함한 완성형 편집기 |
| `packages/email` | 메일용 HTML 변환과 `.eml` 생성 |
| `packages/paste` | Word, Excel, 한글 붙여넣기 변환 |
| `packages/mail-server` | Node용 메일 발송 모듈 |
| `packages/react`, `packages/vue` | React, Vue 컴포넌트 |
| `packages/docx` | `.docx` 불러오기와 내보내기 |
| `packages/markdown` | `.md` 불러오기 |
| `packages/ocr` | 이미지와 PDF에서 글자 읽기 |
| `packages/collab`, `packages/collab-server` | 공동 편집 연결과 서버 |
| `apps/demo` | 데모 페이지 |
| `examples` | `<script>`, Vue, 이미지 저장, 메일 서버, 공동 편집 서버 예제 |
| `e2e` | 브라우저 테스트 |
| `doc` | 설계 문서 |

## 개발 명령

| 명령 | 내용 |
|---|---|
| `corepack pnpm dev` | 데모 실행 |
| `corepack pnpm typecheck` | 타입 검사 |
| `corepack pnpm test` | 단위 테스트 |
| `corepack pnpm e2e` | 브라우저 테스트 (Chrome 설치 필요) |
| `corepack pnpm build` | 모든 패키지와 `<script>`용 단일 파일 빌드 |
| `corepack pnpm check:packages` | 배포할 형태로 묶어 임시 프로젝트에 설치해 확인 |
| `corepack pnpm collab` | 공동 편집 예제 서버 |
| `corepack pnpm build:demo` | 데모 빌드 |

## 문서

- [사용 매뉴얼](doc/07-user-guide.md): 글을 쓰는 사람용, 그림 포함
- [개발자 매뉴얼](doc/06-manual.md): 적용 방법, 서버 연결, 옵션, 메서드
- [기능 리스트](doc/01-features.md)
- [구조 설계](doc/02-architecture.md)
- [메일 설계](doc/03-email.md)
- [개발 로드맵](doc/04-roadmap.md)
- [결정 기록](doc/05-decisions.md)

## 라이선스

[MIT](LICENSE). 누구나 상업적 용도를 포함해 자유롭게 사용, 수정, 배포할 수 있습니다. 배포할 때 저작권과 라이선스 문구를 함께 넣어 주세요.

함께 쓰는 오픈소스 패키지에는 각각의 라이선스가 적용됩니다.
