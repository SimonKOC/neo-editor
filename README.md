# Neo Editor

표와 이미지를 편집하고, HTML로 저장하고, 메일용으로 내보낼 수 있는 웹 오피스 에디터 라이브러리입니다.
React나 Vue 없이 동작합니다.

> **계획한 6단계까지 구현했습니다.** 실제 메일 수신과 한글 키보드 입력은 확인이 남아 있습니다. 아직 npm에 배포하지 않았고, API는 바뀔 수 있습니다.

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

1. **표**: 툴바의 `표`에서 크기를 고릅니다. 셀을 드래그해 선택하면 병합할 수 있고, 열 경계를 끌면 너비가 바뀝니다. 배경색은 페인트 통 아이콘에서 추천 색이나 전체 색을 고르고 `적용`을 누릅니다.
2. **이미지**: 붙여넣거나 끌어다 놓고, 모서리를 끌어 크기를 바꿉니다.
3. **아래쪽 탭**: `HTML`에서 소스를 고치고, `미리보기`에서 결과를 봅니다. `편집`으로 돌아오면 고친 소스가 반영됩니다.
4. **Word 열기 / Word 저장**: `.docx` 파일을 불러오거나 내려받습니다.
5. **변경 추적**: 켜고 편집하면 추가와 삭제가 표시되고, 목록에서 적용하거나 취소합니다.
6. **인쇄**: 인쇄 창에서 `PDF로 저장`을 고르면 PDF가 됩니다.

데모는 문서를 저장하지 않으므로 새로고침하면 내용이 사라집니다. 메일로 바꾼 결과(`.eml`)는 [메일 서버](#메일-서버) 예제에서 확인할 수 있습니다.

## 지금 되는 것

- **서식:** 글꼴, 크기, 굵게/기울임/밑줄/취소선, 글자색/배경색, 서식 복사, 제목, 정렬, 줄간격, 들여쓰기, 목록, 인용, 링크
- **표:** 삽입, 행/열 추가·삭제, 셀 병합·분할, 열 너비 조절, 셀 배경색, 테두리, 세로 정렬, 표 스타일
- **이미지:** 파일 선택, 붙여넣기, 드래그, 크기 조절, 정렬
- **편집:** 실행 취소, 찾기/바꾸기, 특수문자
- **HTML:** 소스 보기와 편집, 위험하거나 지원하지 않는 태그 정리
- **메일:** 메일용 HTML과 텍스트 본문 변환, 이미지 CID 첨부, `.eml` 내보내기
- **붙여넣기:** Word, Excel, 한글에서 서식, 목록, 표를 유지. Word 그림도 유지 (한글 문서 속 그림은 따로 넣어야 함)
- **Word 파일:** `.docx` 불러오기와 내보내기
- **협업:** 변경 추적, 여러 명이 함께 편집
- **보기:** 인쇄와 PDF 저장, 전체 화면, 글자 수, 키보드만으로 툴바 사용 (본문에서 `Alt+F10`, 이동은 화살표)

전체 계획은 [기능 리스트](doc/01-features.md)에 있습니다.

## 내 페이지에서 사용하기

`corepack pnpm build`를 실행하면 `packages/ui/dist/`에 다음 파일이 생깁니다.

- `neo-editor.js`: CSS까지 들어 있는 단일 파일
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

### 옵션

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `content` | `''` | 처음에 보여줄 HTML |
| `language` | `'ko'` | `'ko'` 또는 `'en'` |
| `toolbar` | 전체 | 보여줄 도구 이름의 배열. `'\|'`는 구분선, `false`는 툴바 없음 |
| `height` | 내용에 맞춤 | 본문 높이. 숫자(px) 또는 `'60vh'` 같은 CSS 값 |
| `minHeight`, `maxHeight` | 없음 | 최소, 최대 높이. `height` 없이 `{ minHeight: 300, maxHeight: 800 }`으로 주면 300px에서 시작해 내용에 맞춰 800px까지 늘어나고, 그다음은 안에서 스크롤됨 |
| `heightIncludesToolbar` | `false` | `true`면 위의 높이를 툴바와 아래쪽 막대까지 포함한 전체 높이로 봄 |
| `resizable` | `true` | 아래쪽 막대를 끌어 높이 조절. 두 번 누르면 처음 높이로 돌아감 |
| `placeholder` | 없음 | 비어 있을 때 보여줄 안내 문구 |
| `readOnly` | `false` | 읽기 전용 |
| `uploadImage` | 없음 | `async (file) => ({ url })`. 없으면 base64로 문서에 넣음 |
| `tabs` | `true` | 아래쪽의 편집/HTML/미리보기 탭 |
| `autosave` | 없음 | `{ key }`. 작성 중인 글을 브라우저에 임시 저장. 아래 [임시 저장](#임시-저장) 참고 |
| `characterCount` | `false` | 아래쪽에 글자 수 표시 |
| `trackChanges` | 없음 | `{ author, enabled }`. 변경 기록에 남길 이름과 처음부터 켤지 여부 |
| `fonts` | `NeoEditor.defaultFonts` | 글꼴 목록. `'Pretendard'`처럼 이름만 주거나 `{ label: '나눔고딕', family: "'Nanum Gothic', sans-serif" }`로 줌. 웹 글꼴은 페이지에서 직접 불러와야 하고, 미리보기와 인쇄에는 PC에 설치된 글꼴만 적용됨 |
| `localFonts` | `true` | 글꼴 목록에 "내 PC 글꼴 불러오기" 표시. PC용 Chrome과 Edge의 HTTPS(또는 localhost) 페이지에서만 보이고, 처음 한 번 권한을 물음 |
| `customTools` | 없음 | 직접 만든 버튼. `{ save: { label, icon, run: (editor) => {} } }`로 정의하고 `toolbar`에 `'custom:save'`로 넣음. `icon`은 `<svg>` 문자열이며(`viewBox="0 0 20 20"` 권장, 1px 선으로 표시) 생략하면 `label`을 글자로 표시 |
| `collaboration` | 없음 | 공동 편집 연결. 아래 [공동 편집](#공동-편집) 참고 |
| `nonce` | 없음 | CSP를 쓰는 페이지의 스타일 nonce |

도구 이름: `undo` `redo` `block` `font` `size` `bold` `italic` `underline` `strike` `superscript` `subscript` `color` `background` `copyFormat` `clear` `alignLeft` `alignCenter` `alignRight` `alignJustify` `lineHeight` `letterSpacing` `bulletList` `orderedList` `outdent` `indent` `quote` `hr` `link` `image` `caption` `table` `symbol` `find` `track` `print` `fullscreen` `source`. `source`는 탭을 껐을 때만 기본으로 들어갑니다. 기본 배열은 `NeoEditor.defaultToolbar`에 있습니다.

높이는 HTML 태그에도 적을 수 있습니다. `data-height`, `data-min-height`, `data-max-height`를 쓰고, 코드에서 같은 옵션을 주면 코드가 우선합니다.

```html
<div id="editor" data-height="500"></div>
<textarea id="body" data-min-height="300" data-max-height="60vh"></textarea>
```

### 메서드

| 메서드 | 설명 |
|---|---|
| `getHTML()` | 저장용 HTML. 빈 문서는 `''`. 추적 중인 변경을 적용한 최종본은 `getHTML({ changes: 'accept' })` |
| `setHTML(html)` | 문서 불러오기. 실행 취소 기록은 새로 시작. 정리된 항목을 `{ removed }`로 반환 |
| `setHeight(height)`, `getHeight()` | 높이 바꾸기(숫자는 px, `null`이면 내용에 맞춤), 지금 높이(px) 얻기 |
| `getText()`, `isEmpty()` | 텍스트만 얻기, 빈 문서인지 확인 |
| `isUploading()` | 이미지를 업로드하는 중인지 확인. 끝나지 않은 이미지는 `getHTML()`에 없으므로 저장 전에 확인 |
| `focus()`, `setReadOnly(true)` | 커서 두기, 읽기 전용 전환 |
| `on(event, handler)` | `change`, `selection`, `focus`, `blur`. 반환된 함수를 부르면 해제. `change`는 사용자가 편집했을 때만 발생 |
| `setView('edit')`, `getView()` | 화면 전환. `'edit'`, `'source'`, `'preview'` |
| `print()` | 인쇄 창 열기 |
| `clearDraft(savedHTML)` | 서버에 저장한 뒤 임시 저장한 글 지우기 |
| `core.getChanges()`, `core.acceptChange(id)`, `core.rejectChange(id)`, `core.setTracking(true)` | 변경 추적. `id`를 생략하면 모든 변경에 적용 |
| `exportEmail()` | `Promise<{ html, text, attachments, warnings }>` |
| `NeoEditor.toEml(mail, { subject })` | `exportEmail()` 결과를 `.eml` 문자열로 변환 |
| `destroy()` | 편집기를 없애고 `textarea`를 원래대로 되돌림 |

### 임시 저장

```js
const editor = NeoEditor.create('#editor', { autosave: { key: `${userId}:post-15` } });

const html = editor.getHTML();
await saveToServer(html);
await editor.clearDraft(html); // 저장하는 동안 더 쓴 내용은 계속 보관
```

입력을 멈추고 1.5초 뒤와 페이지를 떠날 때 저장합니다. 같은 `key`로 다시 열면 `복구`와 `삭제`를 고르는 줄이 나타납니다. 문서 내용과 같으면 묻지 않습니다.

- `key`는 사용자와 문서마다 다르게 정하세요. 같으면 다른 글이 복구될 수 있습니다.
- 글은 서버가 아니라 이 브라우저(IndexedDB, localStorage)에만 남습니다. 여러 사람이 쓰는 컴퓨터라면 로그아웃할 때 지우거나 쓰지 마세요.
- `delay`(ms)와 `maxAgeDays`(기본 7일)로 저장 간격과 보관 기간을 바꿉니다. 공동 편집에서는 동작하지 않습니다.

### 저장한 HTML 보여주기

글을 보여주는 페이지에서는 `packages/ui/dist/content.css`를 넣고 `oe-content` 클래스로 감쌉니다.

```html
<link rel="stylesheet" href="content.css" />
<div class="oe-content">저장한 HTML</div>
```

- 메일 발송은 포함하지 않습니다. `exportEmail()` 결과를 서버로 보내 발송해야 합니다.
- 브라우저의 XSS 필터는 우회할 수 있으므로, HTML을 저장하는 서버에서도 반드시 검증하세요.

## React와 Vue

```jsx
import { NeoEditor } from '@neo-editor/react';

<NeoEditor value={html} onChange={setHtml} height={400} uploadImage={upload} ref={editorRef} />
```

```vue
<script setup>
import { NeoEditor } from '@neo-editor/vue';
</script>

<NeoEditor v-model="html" :options="{ height: 400, uploadImage: upload }" />
```

값은 입력이 잠깐 멈추거나 편집기를 벗어날 때 전달됩니다. 바로 저장해야 하면 편집기의 `getHTML()`을 부르세요. `value`와 `readOnly` 외의 옵션을 바꾸려면 `key`를 바꿔 새로 만듭니다.

## Word 파일

```js
import { exportDocx, importDocx } from '@neo-editor/docx';

const { html, lost } = await importDocx(file); // lost: 옮기지 못한 그림, 도형, 각주, 수식의 개수
editor.setHTML(html);

const blob = await exportDocx(editor.getHTML()); // 추적 중인 변경은 적용한 상태로 저장
```

예전 `.doc` 파일, 머리글/바닥글, 각주, 수식, 도형은 옮기지 않습니다. 줄간격은 배수를 그대로 옮기므로 Word에서 조금 더 넓게 보입니다.

## 공동 편집

직접 실행해 보려면 터미널 두 개가 필요합니다.

```powershell
corepack pnpm collab
corepack pnpm dev
```

<http://localhost:5173/collab.html>을 창 두 개로 엽니다. (5173, 5174 포트만 허용합니다.)

```js
import { createCollaboration } from '@neo-editor/collab';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';

const doc = new Y.Doc();
const provider = new WebsocketProvider('wss://example.com/collab', '문서-1', doc);
NeoEditor.create('#editor', {
  collaboration: createCollaboration({ document: doc, awareness: provider.awareness, user: { name: '홍길동' } }),
});
```

서버는 `packages/collab-server`를 씁니다. `authorize`에서 로그인과 문서 권한을 반드시 확인하세요. 예제는 `examples/collab/server.mjs`에 있습니다. 함께 편집할 때 저장의 기준은 HTML이 아니라 서버의 `save`로 넘어오는 상태입니다.

## 메일 서버

`packages/mail-server`는 Node용 발송 모듈입니다. 인증은 반드시 직접 구현해야 합니다.

```js
import { createMailServer } from '@neo-editor/mail-server';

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
| `packages/react`, `packages/vue` | React, Vue 컴포넌트 |
| `packages/docx` | `.docx` 불러오기와 내보내기 |
| `packages/collab`, `packages/collab-server` | 공동 편집 연결과 서버 |
| `apps/demo` | 데모 페이지 |
| `examples` | `<script>`, 메일 서버, 공동 편집 서버 예제 |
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

- [기능 리스트](doc/01-features.md)
- [구조 설계](doc/02-architecture.md)
- [메일 설계](doc/03-email.md)
- [개발 로드맵](doc/04-roadmap.md)
- [결정 기록](doc/05-decisions.md)

## 라이선스

[MIT](LICENSE). 누구나 상업적 용도를 포함해 자유롭게 사용, 수정, 배포할 수 있습니다. 배포할 때 저작권과 라이선스 문구를 함께 넣어 주세요.

함께 쓰는 오픈소스 패키지에는 각각의 라이선스가 적용됩니다.
