# 구조 설계

## 기술 선택

| 항목 | 선택 | 이유 |
|---|---|---|
| 편집 엔진 | Tiptap 코어 (ProseMirror 기반, MIT) | 한글 IME, 커서, Undo, 표 편집의 기반을 직접 만들지 않기 위함 |
| 언어 | TypeScript | 라이브러리 사용자에게 타입 제공 |
| 저장소 | pnpm 모노레포 | 패키지를 나눠 배포 |
| 빌드 | Vite | ESM과 단일 파일을 함께 생성 |
| 테스트 | Vitest, Playwright | 변환 로직과 실제 브라우저 편집을 각각 검증 |

직접 만드는 부분: 툴바와 대화상자, 표 UI, Office 붙여넣기 정리, 메일용 HTML 변환.

Tiptap에는 유료 확장도 있으므로 MIT 확장만 사용한다. 버전과 라이선스는 설치할 때 확인한다.

## 패키지

```text
neo-editor/
  packages/
    core/         편집 엔진, 스키마, 명령, 공개 API (UI 없음)
    ui/           툴바, 대화상자, 컨텍스트 메뉴, 테마
    paste/          Word / Excel / HWP 붙여넣기 정리, Markdown 글자 알아보기
    email/          메일용 HTML 변환
    mail-server/    Node 발송 모듈 (SMTP)
    react/, vue/    얇은 래퍼
    docx/           .docx 불러오기와 내보내기
    markdown/       .md 불러오기 (Mermaid 도표 포함)
    ocr/            이미지와 PDF에서 글자 읽기 (브라우저)
    collab/         공동 편집 연결 (Yjs)
    collab-server/  공동 편집 WebSocket 서버
  apps/demo/      데모 및 테스트 페이지
  apps/desktop/   Windows 프로그램 (Tauri). src는 화면, src-tauri는 Rust
  doc/            설계 문서
```

`docx`, `markdown`, `ocr`, `collab`, 서버 패키지는 필요한 곳에서만 설치한다. `ui`는 이들에 의존하지 않으며, 버튼은 `customTools`로, `ocr`는 같은 이름의 옵션으로, Markdown 붙여넣기는 `pasteMarkdown` 옵션으로 연결한다. `<script>`용 단일 파일에도 들어 있지 않다.

## 제공 방식

- npm용 ESM
- JSP, PHP 등에서 `<script>` 한 줄로 쓰는 단일 파일
- React, Vue 래퍼
- CSS 클래스에는 고유 접두사를 붙여 호스트 페이지와 충돌을 막는다

## 공개 API

사용법과 옵션은 `06-manual.md`에 있다. 설계에서 지킬 점:

- `setHTML()`은 문서를 새로 여는 것이다. 실행 취소 기록을 새로 시작하고 `change`를 내지 않는다. 사용자 편집에 해당하는 교체(소스 보기)는 내부의 `replaceHTML()`을 쓴다.
- 여러 글을 여는 탭(`packages/ui/src/tabs.ts`)은 에디터를 감싸기만 한다. `NeoEditor`는 탭을 모르고, 저장하는 HTML도 같다.
- 빈 문서의 `getHTML()`은 빈 문자열이다.
- 이미지와 첨부 파일의 저장 위치는 라이브러리가 정하지 않고 `uploadImage`, `uploadFile`로 사용하는 쪽에 맡긴다. 서버 예제는 `examples/image-server`에 있다.
- 화면 문구는 `packages/ui/src/i18n.ts`에만 둔다. `core`는 문구 대신 오류 코드(`EditorError`)를 낸다.
- 스타일은 `<head>` 맨 앞에 한 번만 넣어 호스트 페이지가 덮어쓸 수 있게 한다.

## HTML 규칙

- 우리 에디터가 만드는 HTML을 표준으로 한다.
- `getHTML()` 결과를 `setHTML()`로 다시 열고 저장하면 같은 HTML이 나와야 한다. 자동 테스트로 보장한다.
- 브라우저가 합치는 연속 공백은 `&nbsp;`로, 빈 문단은 `<p><br></p>`로 저장한다.
- 문단 간격은 pt 단위의 `margin-top`, `margin-bottom`, 다단계 번호는 `<ol data-numbering="multi">`, 목차는 `<nav data-toc>`로 저장한다. 목차의 내용과 제목의 `id`는 저장할 때마다 새로 만든다.
- 이미지 정렬은 `data-align`, 열 너비는 `colwidth` 속성으로 저장한다.
- 추적 중인 변경은 `<ins>`, `<del>`로, 표의 행과 셀은 `data-changes` 속성으로 저장한다.
- 편집 엔진은 스키마에 없는 태그와 속성을 버린다. 새 기능을 넣을 때 필요한 속성을 스키마에 함께 정의한다.
- 되풀이되는 글자 태그는 저장할 때 정리한다. 나란히 있는 똑같은 태그는 합치고, 빈 `<span>`과 효과 없는 스타일은 없앤다.
- 소스 편집에서 지원하지 않는 태그나 속성이 정리되면 사용자에게 알린다.

## 보안

- `setHTML`, 소스 편집, 붙여넣기에 모두 XSS 필터를 적용한다.
- `script`, 이벤트 속성(`onclick` 등), `javascript:` 링크를 제거한다.
- `<iframe>`은 정해 둔 동영상 사이트의 재생 주소만 남긴다 (`packages/core/src/video.ts`).
- 댓글과 변경 기록은 저장한 HTML에 들어 있다. 공개할 글에서는 `getHTML({ changes: 'accept', comments: 'remove' })`로 뺀다.
- 클라이언트 필터는 우회할 수 있으므로, 저장하는 서버에서도 검증해야 한다고 사용 문서에 명시한다.

메일 발송 서버는 클라이언트가 만든 HTML을 믿지 않고 `sanitize-html`로 다시 거른다. 사용법은 `06-manual.md`에 있다.

## Windows 프로그램

`apps/desktop`은 에디터를 그대로 쓰고, 창과 PC의 기능만 Rust(`src-tauri`)가 맡는다. 에디터의 기능은 `packages`에 만들어 웹과 함께 쓴다.

- 화면은 실행 파일에 든 것만 보여주고, 글 속의 링크는 기본 브라우저나 메일 프로그램에서 연다.
- 파일은 `src-tauri/src/files.rs`의 명령으로만 읽고 쓴다. 사용자가 창에서 고른 파일과 최근 문서가 아니면 거부한다. Tauri의 파일 플러그인은 쓰지 않는다.
- 저장은 옆에 임시 파일을 다 쓴 뒤 바꾼다. 연 뒤에 파일이 달라졌으면 쓰지 않고 화면이 묻는다.
- 메뉴(`menu.rs`)와 창 닫기는 이름만 화면에 알리고, 할 일은 `src/main.ts`의 `commands`에 모은다. 단축키도 화면이 받는다.
- CSP로 앱에 든 스크립트만 실행한다. Tauri가 `style-src`를 고치면 에디터의 스타일이 막히므로 그 항목만 고치지 않게 했다.
- Tauri의 끌어 놓기 처리는 끈다. 켜면 본문에 이미지를 끌어 놓을 수 없다.
- 글자 읽기(OCR) 파일도 실행 파일에 넣어 인터넷 없이 쓴다.

- PDF는 인쇄용 HTML을 보이지 않는 창에 띄워 WebView2의 `PrintToPdf`로 만든다(`pdf.rs`). 그 창은 스크립트를 끄고, 글은 `print://` 주소로 그 창에만 준다.
- 새로고침 같은 브라우저 단축키는 끈다.
- 탐색기에서 연 파일은 명령줄로 받아 Rust가 보관하고(`files.rs`의 `waiting`), 화면이 준비되거나 묻는 창이 닫히면 가져간다.
- 설치 프로그램은 NSIS다. 파일 연결은 `src-tauri/windows/hooks.nsh`에서 등록한다.
- 새 버전은 GitHub 릴리스의 `latest.json`에서 찾는다(`update.rs`). 받은 파일은 앱에 든 공개 키로 서명을 확인하고, 서명에 적힌 버전이 안내한 버전과 다르면 설치하지 않는다.
- 오픈소스 고지(`licenses.txt`)는 빌드할 때 `licenses.ts`가 실제로 들어간 npm과 Rust 패키지에서 모은다. 허용 목록에 없는 라이선스나 라이선스 파일이 없는 패키지가 있으면 빌드가 멈춘다. 패키지 안에 미리 합쳐진 C 라이브러리 등의 고지는 `licenses/`에 두고 `EMBEDDED`에 적는다.

### 새 버전 배포

1. `apps/desktop/package.json`의 `version`을 올리고 커밋한다.
2. `desktop-v0.1.0`처럼 같은 버전의 태그를 푸시한다. `.github/workflows/release.yml`이 설치 파일과 `latest.json`을 만들어 릴리스 초안으로 올린다.
3. 초안의 설치 파일을 확인하고 공개한다. 공개하면 쓰는 사람에게 업데이트가 안내된다. 이 저장소의 다른 릴리스를 최신으로 표시하면 앱이 `latest.json`을 찾지 못하므로 주의한다.

서명 키는 저장소에 넣지 않는다. 개인 키를 GitHub 저장소의 비밀 값 `TAURI_SIGNING_PRIVATE_KEY`에 넣어 두고 따로 백업한다. 키를 잃으면 이미 설치한 사람에게 업데이트를 보낼 수 없다.

## 패키지 해석

저장소 안에서는 `@neo-editor/source` 조건으로 다른 패키지의 소스를 바로 쓰고, 배포본에서는 `dist`를 쓴다. 설정은 `scripts/conditions.ts`에 있다. 새 패키지의 `package.json`에도 같은 `exports`를 넣어야 한다.

## 위험 요소

| 위험 | 대응 |
|---|---|
| 메일 프로그램마다 다른 표시, 특히 구형 Outlook | 메일용 변환을 분리하고 0단계에서 먼저 검증 (`03-email.md`) |
| 한글 IME 조합 중 오류 | 0단계에서 검증. 자동 테스트만으로 부족하므로 실제 입력도 확인 |
| Office/HWP가 프로그램과 버전마다 다른 HTML 생성 | 실제 클립보드 샘플을 모아 회귀 테스트로 관리 |
| 병합된 셀과 열 너비가 저장 중 손실 | 저장/복원 자동 테스트에 포함 |
