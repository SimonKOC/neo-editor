# my-editor

표와 이미지를 편집하고, HTML로 저장하고, 메일용으로 내보낼 수 있는 웹 오피스 에디터 라이브러리입니다.
React나 Vue 없이 동작합니다.

> **개발 중입니다 (2단계 완료).** 아직 npm에 배포하지 않았고, API는 바뀔 수 있습니다.

## 실행 방법

### 1. 준비

[Node.js](https://nodejs.org) 24가 필요합니다. 24에서 확인했고, 함께 설치되는 corepack을 사용합니다. pnpm은 따로 설치하지 않아도 됩니다.

```powershell
node -v
corepack --version
```

### 2. 패키지 설치 (처음 한 번)

```powershell
cd C:\MyCoding\my-editor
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

1. **예제 문서 열기**: 서식, 병합된 표, 이미지가 들어 있는 문서를 엽니다. 편집 중인 내용은 바뀝니다.
2. **표**: 툴바의 `표`에서 크기를 고릅니다. 셀을 드래그해 선택하면 병합할 수 있고, 열 경계를 끌면 너비가 바뀝니다.
3. **이미지**: 붙여넣거나 끌어다 놓고, 모서리를 끌어 크기를 바꿉니다.
4. **HTML**: 소스를 보고 고칩니다. 다시 누르면 편집 화면에 반영됩니다.
5. **메일 미리보기**: 메일용으로 바꾼 결과를 아래쪽에 보여줍니다.
6. **.eml 저장**: 받은 파일을 Outlook에서 열어 확인합니다.

데모는 문서를 저장하지 않으므로 새로고침하면 내용이 사라집니다.

## 지금 되는 것

- **서식:** 글꼴, 크기, 굵게/기울임/밑줄/취소선, 글자색/배경색, 제목, 정렬, 줄간격, 들여쓰기, 목록, 인용, 링크
- **표:** 삽입, 행/열 추가·삭제, 셀 병합·분할, 열 너비 조절, 셀 배경색, 테두리, 세로 정렬
- **이미지:** 파일 선택, 붙여넣기, 드래그, 크기 조절, 정렬
- **편집:** 실행 취소, 찾기/바꾸기, 특수문자
- **HTML:** 소스 보기와 편집, 위험하거나 지원하지 않는 태그 정리
- **메일:** 메일용 HTML과 텍스트 본문 변환, 이미지 CID 첨부, `.eml` 내보내기

- **붙여넣기:** Word, Excel, 한글에서 서식, 목록, 표를 유지. Word 그림도 유지 (한글 문서 속 그림은 따로 넣어야 함)

전체 계획은 [기능 리스트](doc/01-features.md)에 있습니다.

## 내 페이지에서 사용하기

`corepack pnpm build`를 실행하면 `packages/ui/dist/`에 다음 파일이 생깁니다.

- `office-editor.js`: CSS까지 들어 있는 단일 파일
- `THIRD-PARTY-LICENSES.txt`: 포함된 오픈소스의 라이선스. 배포할 때 함께 넣어 주세요.

JSP, PHP, 일반 HTML 어디서나 `<script>` 하나로 쓸 수 있습니다.

```html
<script src="office-editor.js"></script>

<form method="post">
  <textarea id="body" name="body"></textarea>
  <button>저장</button>
</form>

<script>
  var editor = OfficeEditor.create('#body', { height: 400 });
</script>
```

`textarea`를 지정하면 그 자리를 편집기가 대신하고, 폼을 보낼 때 HTML이 `body` 값으로 들어갑니다. `div`를 지정하면 그 안에 편집기를 넣습니다. 빌드한 뒤 `examples/script-tag.html`을 브라우저로 열면 바로 볼 수 있습니다.

### 옵션

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `content` | `''` | 처음에 보여줄 HTML |
| `language` | `'ko'` | `'ko'` 또는 `'en'` |
| `toolbar` | 전체 | 보여줄 도구 이름의 배열. `'\|'`는 구분선, `false`는 툴바 없음 |
| `height` | 내용에 맞춤 | 본문 높이. 숫자(px) 또는 `'60vh'` 같은 CSS 값 |
| `placeholder` | 없음 | 비어 있을 때 보여줄 안내 문구 |
| `readOnly` | `false` | 읽기 전용 |
| `uploadImage` | 없음 | `async (file) => ({ url })`. 없으면 base64로 문서에 넣음 |
| `nonce` | 없음 | CSP를 쓰는 페이지의 스타일 nonce |

도구 이름: `undo` `redo` `block` `font` `size` `bold` `italic` `underline` `strike` `color` `background` `clear` `alignLeft` `alignCenter` `alignRight` `alignJustify` `lineHeight` `bulletList` `orderedList` `outdent` `indent` `quote` `hr` `link` `image` `table` `symbol` `find` `source`

### 메서드

| 메서드 | 설명 |
|---|---|
| `getHTML()` | 저장용 HTML. 빈 문서는 `''` |
| `setHTML(html)` | 문서 불러오기. 실행 취소 기록은 새로 시작. 정리된 항목을 `{ removed }`로 반환 |
| `getText()`, `isEmpty()` | 텍스트만 얻기, 빈 문서인지 확인 |
| `isUploading()` | 이미지를 업로드하는 중인지 확인. 끝나지 않은 이미지는 `getHTML()`에 없으므로 저장 전에 확인 |
| `focus()`, `setReadOnly(true)` | 커서 두기, 읽기 전용 전환 |
| `on(event, handler)` | `change`, `selection`, `focus`, `blur`. 반환된 함수를 부르면 해제. `change`는 사용자가 편집했을 때만 발생 |
| `exportEmail()` | `Promise<{ html, text, attachments, warnings }>` |
| `OfficeEditor.toEml(mail, { subject })` | `exportEmail()` 결과를 `.eml` 문자열로 변환 |
| `destroy()` | 편집기를 없애고 `textarea`를 원래대로 되돌림 |

- 메일 발송은 포함하지 않습니다. `exportEmail()` 결과를 서버로 보내 발송해야 합니다.
- 브라우저의 XSS 필터는 우회할 수 있으므로, HTML을 저장하는 서버에서도 반드시 검증하세요.

## 메일 서버

`packages/mail-server`는 Node용 발송 모듈입니다. 인증은 반드시 직접 구현해야 합니다.

```js
import { createMailServer } from '@my-editor/mail-server';

const mail = createMailServer({
  transport: process.env.SMTP_URL,          // smtps://계정:비밀번호@smtp.example.com
  from: '알림 <noreply@example.com>',
  authorize: async (req) => (await session(req))?.userId ?? null, // null이면 거절
  allowRecipient: (address) => address.endsWith('@example.com'),  // 선택
});

// Node http: mail.handler(req, res)
// Express, NestJS 등: await mail.send(userId, req.body)
```

직접 실행해 볼 수 있는 예제입니다. SMTP를 설정하지 않으면 메일을 보내지 않고 `examples/mail-server/out`에 `.eml`로 저장합니다.

```powershell
corepack pnpm build
node examples/mail-server/server.mjs
```

## 구조

| 경로 | 내용 |
|---|---|
| `packages/core` | 편집 엔진, 저장/복원, XSS 필터 (UI 없음) |
| `packages/ui` | 툴바와 소스 보기를 포함한 완성형 편집기 |
| `packages/email` | 메일용 HTML 변환과 `.eml` 생성 |
| `packages/paste` | Word, Excel, 한글 붙여넣기 변환 |
| `packages/mail-server` | Node용 메일 발송 모듈 |
| `apps/demo` | 데모 페이지 |
| `examples` | `<script>` 사용 예제 |
| `e2e` | 브라우저 테스트 |
| `doc` | 설계 문서 |

## 개발 명령

| 명령 | 내용 |
|---|---|
| `corepack pnpm dev` | 데모 실행 |
| `corepack pnpm typecheck` | 타입 검사 |
| `corepack pnpm test` | 단위 테스트 |
| `corepack pnpm e2e` | 브라우저 테스트 (Chrome 설치 필요) |
| `corepack pnpm build` | `<script>`용 단일 파일 빌드 |
| `corepack pnpm build:demo` | 데모 빌드 |

## 문서

- [기능 리스트](doc/01-features.md)
- [구조 설계](doc/02-architecture.md)
- [메일 설계](doc/03-email.md)
- [개발 로드맵](doc/04-roadmap.md)
- [결정 기록](doc/05-decisions.md)

## 라이선스

[MIT](LICENSE). 누구나 상업적 용도를 포함해 자유롭게 사용, 수정, 배포할 수 있습니다. 배포할 때 저작권과 라이선스 문구를 함께 넣어 주세요.

함께 쓰는 오픈소스 패키지에는 각각의 라이선스가 적용됩니다.
