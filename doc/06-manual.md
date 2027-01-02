# Neo Editor 개발자 매뉴얼

페이지에 에디터를 넣고 서버와 연결하는 개발자를 위한 매뉴얼입니다. 화면에서 쓰는 방법은 [사용 매뉴얼](07-user-guide.md)에 있습니다.

**시작하기**
- [빠르게 시작하기](#빠르게-시작하기) · [본문 저장하고 불러오기](#본문-저장하고-불러오기) · [화면 맞추기](#화면-맞추기) · [React](#react) · [Vue](#vue)

**서버 연결**
- [이미지 업로드](#이미지-업로드) · [파일 첨부](#파일-첨부) · [글자 읽기 연결](#글자-읽기-연결) · [템플릿 저장](#템플릿-저장)

**글 보관**
- [임시 저장](#임시-저장) · [이전 버전 저장](#이전-버전-저장) · [탭 만들기](#탭-만들기)

**연동**
- [Word 파일](#word-파일) · [공동 편집](#공동-편집) · [메일 보내기](#메일-보내기) · [메일 서버](#메일-서버)

**찾아보기**
- [옵션](#옵션) · [도구 이름](#도구-이름) · [메서드](#메서드) · [보안](#보안) · [자주 겪는 문제](#자주-겪는-문제)

코드에 나오는 서버 주소와 사용자 ID는 모두 예시입니다.

## 빠르게 시작하기

### 1. 파일 준비하기

아직 npm에 배포하지 않았습니다. `corepack pnpm build`를 실행하고 `packages/ui/dist/`의 파일을 복사해서 씁니다.

| 파일 | 용도 |
|---|---|
| `neo-editor.js` | CSS까지 들어 있는 에디터 |
| `content.css` | 저장한 글을 보여주는 페이지용 스타일 |
| `THIRD-PARTY-LICENSES.txt` | 포함된 오픈소스의 라이선스. 배포할 때 함께 넣음 |

`neo-editor.js`에는 Word와 Markdown 파일, 브라우저에서 글자 읽기, 공동 편집, 메일 서버가 들어 있지 않습니다. `@neo-editor/docx`처럼 따로 있는 패키지이며, 필요한 곳에서만 넣습니다.

### 2. 페이지에 넣기

```html
<script src="neo-editor.js"></script>

<div id="editor"></div>

<script>
  const editor = NeoEditor.create('#editor', { height: 400 });
</script>
```

휴대폰에서도 쓰려면 페이지의 `<head>`에 `<meta name="viewport" content="width=device-width, initial-scale=1">`이 있어야 합니다.

### 3. 폼에서 쓰기

`textarea`를 지정하면 그 자리를 에디터가 대신하고, 폼을 보낼 때 HTML이 `body` 값으로 들어갑니다.

```html
<form method="post">
  <textarea id="body" name="body"></textarea>
  <button>저장</button>
</form>

<script>
  const editor = NeoEditor.create('#body', { height: 400 });
</script>
```

실행되는 예제는 `examples/script-tag.html`에 있습니다.

### 4. 실제 서비스에 맞추기

처음에는 이 정도를 함께 켜는 것을 권합니다. 연결하지 않은 기능의 버튼은 화면에 나오지 않습니다.

```js
const editor = NeoEditor.create('#editor', {
  height: 500,
  uploadImage: '/api/images',                 // 없으면 이미지가 본문에 들어가 글이 매우 커진다
  uploadFile: '/api/files',                   // 파일 첨부
  autosave: { key: `${userId}:post-15` },      // 쓰던 글을 브라우저에 임시 저장
  versions: { key: `${userId}:post-15` },      // 이전 버전 비교와 복원
  author: userName,                           // 댓글과 변경 기록에 남길 이름
  characterCount: true,
});
```

| 하고 싶은 것 | 켜는 옵션 | 설명 |
|---|---|---|
| 이미지를 서버에 저장 | `uploadImage` | [이미지 업로드](#이미지-업로드) |
| 파일 첨부 | `uploadFile` | [파일 첨부](#파일-첨부) |
| 이미지와 PDF에서 글자 읽기 | `ocr` | [글자 읽기 연결](#글자-읽기-연결) |
| 쓰던 글 되살리기 | `autosave` | [임시 저장](#임시-저장) |
| 저장한 시점별 비교와 복원 | `versions` | [이전 버전 저장](#이전-버전-저장) |
| 다른 글을 탭으로 함께 열기 | `documentTabs` | [탭 만들기](#탭-만들기) |
| 추가한 템플릿을 서버에 저장 | `userTemplates` | [템플릿 저장](#템플릿-저장) |
| 받는 사람마다 이름 바꾸기 | `variables` | [메일 보내기](#메일-보내기) |
| Word 열기와 저장 버튼 | `customTools` | [Word 파일](#word-파일) |
| Markdown 불러오기 | `customTools` | [Markdown 파일](#markdown-파일) |
| Markdown 붙여넣기 | `pasteMarkdown` | [Markdown 붙여넣기](#markdown-붙여넣기) |
| 여러 명이 함께 편집 | `collaboration` | [공동 편집](#공동-편집) |

## 본문 저장하고 불러오기

### 저장하기

저장 버튼은 에디터 밖에 두고, 누를 때 본문을 변수에 담습니다.

```html
<button type="button" id="save">저장</button>

<script>
  document.querySelector('#save').addEventListener('click', async () => {
    // 1. 이미지를 모두 올렸는지 확인한다.
    if (editor.isUploading() || !(await editor.uploadEmbeddedImages())) {
      return alert('아직 올리지 못한 이미지가 있습니다. 잠시 뒤에 저장해 주세요.');
    }

    // 2. 편집한 본문(HTML 문자열)을 서버로 보낸다.
    const contents = editor.getHTML();
    const response = await fetch('/api/save', { method: 'POST', body: contents });
    if (!response.ok) return alert('저장하지 못했습니다.');

    // 3. autosave와 versions를 켰을 때만 부른다.
    await editor.clearDraft(contents);
    await editor.saveVersion();
  });
</script>
```

`uploadImage`를 연결하지 않았으면 `uploadEmbeddedImages()` 확인은 빼세요. 본문이 비어 있으면 `getHTML()`은 `''`입니다. `documentTabs`를 켰으면 `editor.getHTML()`은 처음 글만 돌려주므로 [탭 추가 아이콘 넣기](#탭-추가-아이콘-넣기)처럼 저장하세요.

### 불러오기

```js
editor.setHTML(contents);
```

실행 취소 기록은 새로 시작하고 `change` 이벤트는 발생하지 않습니다. 처음부터 보여줄 글이면 `content` 옵션으로 줘도 됩니다.

### 저장한 글 보여주기

에디터 없이 글만 보여주는 페이지에서는 `content.css`를 넣고 `oe-content` 클래스로 감쌉니다.

```html
<link rel="stylesheet" href="content.css" />
<div class="oe-content">저장한 HTML</div>
```

### 공개할 글에서 빼야 하는 것

댓글과 변경 기록은 HTML에 함께 저장됩니다. 화면에 보이지 않아도 페이지 소스에는 남으므로, 글을 공개할 때는 뺀 HTML을 쓰세요.

```js
const published = editor.getHTML({ changes: 'accept', comments: 'remove' });
```

### 서버 필터에서 지우면 안 되는 것

서버에서도 HTML을 걸러야 합니다. 이때 다음은 남겨 두세요.

| 저장되는 것 | 용도 |
|---|---|
| `<iframe>` 중 주소가 `https://www.youtube-nocookie.com/embed/`, `https://player.vimeo.com/video/`, `https://tv.naver.com/embed/`로 시작하는 것 | 동영상. 다른 주소는 지울 것 |
| `<ins>`, `<del>`, `data-changes` | 변경 추적 기록. 표의 행과 셀은 `data-changes`에 기록 |
| `<span data-comment="…">` | 댓글 |
| `<a>`의 `download`, `data-attachment` | 첨부 파일 |
| `<nav data-toc>`, 제목의 `id` | 목차 |
| `<sup data-footnote="…">` | 각주. 내용이 이 속성에 있음. 아래쪽의 `<section data-footnotes>`는 저장할 때마다 다시 만듦 |
| `<ol data-numbering="multi">` | 다단계 번호 |
| 표 셀의 `data-total` | 합계와 평균의 자동 계산. 지우면 값만 남고 다시 계산하지 않음 |
| `data-align`, `colwidth` | 이미지 위치, 표의 열 너비 |

## 화면 맞추기

### 툴바 고르기

`toolbar`에 보여줄 도구를 순서대로 적습니다. `'|'`는 구분선입니다. 이름은 [도구 이름](#도구-이름)에 있습니다.

```js
// 필요한 것만
NeoEditor.create('#editor', { toolbar: ['bold', 'italic', 'color', '|', 'link', 'image', 'table'] });

// 기본에서 몇 개만 빼기
NeoEditor.create('#editor', { toolbar: NeoEditor.defaultToolbar.filter((name) => name !== 'video' && name !== 'symbol') });
```

직접 만든 버튼은 `customTools`로 정의하고 `'custom:이름'`으로 넣습니다. `run`은 누른 에디터를 받습니다.

```js
NeoEditor.create('#editor', {
  toolbar: [...NeoEditor.defaultToolbar, '|', 'custom:today'],
  customTools: {
    today: { label: '작성일', run: (editor) => editor.core.insertHTML(`<p>작성일: ${new Date().toLocaleDateString('ko-KR')}</p>`) },
  },
});
```

툴바의 줄 수는 너비에 따라 달라집니다. 좁은 자리에서는 도구를 줄이거나 `toolbarCollapsed: true`로 접어 두세요. 휴대폰에서는 버튼이 커지고 여러 줄로 나오며, 접으면 옆으로 미는 한 줄이 됩니다.

### 크기 정하기

- **고정:** `height: 500`
- **내용에 맞춰 늘리기:** `minHeight: 300, maxHeight: 800`. 800px까지 늘어나고 그다음은 안에서 스크롤됩니다.
- **툴바까지 포함한 높이:** `heightIncludesToolbar: true`를 함께 줍니다.
- **HTML 태그에 적기:** `<div id="editor" data-height="500">`. [HTML 태그로 주기](#html-태그로-주기)

에디터는 놓인 자리(부모 요소)의 왼쪽 끝에서 시작합니다. 왼쪽으로도 넓힐 수 있게 하려면 자리를 넓게 주고, `--oe-left`로 처음 위치를 정합니다. 다음은 1200px 자리의 가운데에 800px로 놓는 예입니다.

```html
<div id="editor" data-width="800" style="width: 1200px; --oe-left: 200px"></div>
```

### 디자인 고르기

`design` 옵션으로 열 가지 중 하나를 고릅니다. 생략하면 `modern`입니다.

```js
NeoEditor.create('#editor', { design: 'classic' });
```

HTML 태그에 적어도 됩니다.

```html
<div id="editor" data-design="minimal"></div>
```

| 값 | 모양 | 어울리는 곳 |
|---|---|---|
| `modern` | 옅은 회색 툴바, 둥근 모서리, 파란 강조색 | 일반 웹 서비스 |
| `classic` | 각진 모서리, 뚜렷한 선, 진한 회색 툴바 | 사내 시스템, 게시판, 관리자 화면 |
| `minimal` | 흰 바탕에 흑백, 구분선 없음 | 블로그, 글쓰기 화면 |
| `raised` | 도구 묶음과 버튼이 도드라진 입체 | 설치형 프로그램 느낌의 업무 화면 |
| `simple` | 바깥 상자 없이 선만, 단색 아이콘. 켜진 도구만 강조색 | 다른 입력 칸과 함께 놓는 폼, 댓글 |
| `soft` | 툴바에 옅은 보라색, 많이 둥근 모서리. `--oe-accent`를 정하면 그 색을 입힘 | 교육, 커뮤니티 |
| `navy` | 툴바와 거기서 여는 창만 진한 남색 | 금융, 기업용 서비스 |
| `aurora` | 툴바에 파랑에서 분홍으로 번지는 색, 반투명한 도구 묶음 | 새로 시작하는 서비스, 디자인·AI 도구 |
| `paper` | 크림색 종이와 갈색. 편집하는 본문의 바탕도 옅은 크림색이지만 저장한 글의 바탕은 정하지 않음 | 글쓰기, 출판, 일기 |
| `bold` | 노란 툴바, 굵은 검은 선, 또렷한 그림자 | 이벤트, 개성 있는 브랜드 |

| | |
|---|---|
| **modern**<br>![modern 디자인](images/design/modern.png) | **classic**<br>![classic 디자인](images/design/classic.png) |
| **minimal**<br>![minimal 디자인](images/design/minimal.png) | **raised**<br>![raised 디자인](images/design/raised.png) |
| **simple**<br>![simple 디자인](images/design/simple.png) | **soft**<br>![soft 디자인](images/design/soft.png) |
| **navy**<br>![navy 디자인](images/design/navy.png) | **aurora**<br>![aurora 디자인](images/design/aurora.png) |
| **paper**<br>![paper 디자인](images/design/paper.png) | **bold**<br>![bold 디자인](images/design/bold.png) |

버튼의 크기와 자리, 기능은 모두 같습니다. 실행 중에는 `setDesign('minimal')`로 바꿉니다. 어두운 화면과 강조색은 어느 디자인에서나 함께 쓸 수 있고, 저장한 HTML은 바뀌지 않습니다.

### 사이트에 맞는 색과 모서리

디자인을 고른 뒤 사이트의 색에 맞게 고칠 수 있습니다. 바꿀 것만 적으면 나머지는 디자인을 따릅니다.

```js
NeoEditor.create('#editor', {
  design: 'modern',
  colors: {
    accent: '#0f766e',  // 아이콘의 강조, 선택 표시, 적용 버튼
    toolbar: '#0f4c47', // 툴바의 바탕
    border: '#0f4c47',  // 바깥 테두리와 구분선
  },
  radius: 4, // 모서리(px). 0이면 각짐
});
```

![툴바 색과 모서리를 바꾼 화면](images/design/colors.png)

| `colors`의 이름 | 바뀌는 곳 | HTML 태그 |
|---|---|---|
| `accent` | 아이콘의 강조, 선택 표시, `적용` 버튼 | `data-accent-color` |
| `toolbar` | 툴바의 바탕 | `data-toolbar-color` |
| `footer` | 아래 막대의 바탕 | `data-footer-color` |
| `border` | 바깥 테두리와 구분선 | `data-border-color` |

```html
<div id="editor" data-toolbar-color="#0f4c47" data-accent-color="#0f766e" data-radius="4"></div>
```

- 툴바와 아래 막대의 글자, 아이콘, 구분선 색은 따로 정하지 않습니다. 바탕색에 맞춰 읽을 수 있는 색으로 자동으로 바뀝니다. 진한 바탕이면 글자가 흰색이 되고, 강조색도 필요한 만큼 밝아집니다.
- 툴바에서 여는 창은 `toolbar` 색을 따르지 않고 디자인의 색으로 보입니다.
- 색은 `#0f766e`, `teal`, `rgb(…)` 같은 CSS 색이면 됩니다. `var(--brand)`처럼 사이트에서 정한 변수도 쓸 수 있습니다. 변수의 값이 나중에 바뀌면 `setColors`를 다시 부르세요.
- 정한 색은 어두운 화면에서도 같습니다. 어두운 화면에서 다른 색을 쓰려면 `setTheme`과 함께 `setColors`를 부르세요.
- `radius`는 `modern`의 기본이 12입니다. `simple`은 바깥 상자가 없어 버튼과 창의 모서리만 바뀝니다.

실행 중에는 `setColors`와 `setRadius`로 바꿉니다. `setColors`는 앞서 정한 색에 더하지 않고 새로 정하므로, 유지할 색도 함께 적으세요.

```js
editor.setColors({ toolbar: '#1e2f4d', footer: '#1e2f4d' });
editor.setRadius(0);

editor.setColors(); // 디자인의 색으로 되돌리기
editor.setRadius(null);
```

데모 페이지 오른쪽 위에서 색과 모서리를 바꿔 볼 수 있습니다.

### 어두운 화면과 강조색

`theme` 옵션에 `'dark'`를 주면 어두운 화면으로 보이고, `'auto'`를 주면 사용자의 기기 설정을 따릅니다. 기본은 밝은 화면입니다. 실행 중에는 `setTheme('dark')`로 바꿉니다.

어두운 화면은 편집할 때만 적용됩니다. 저장한 HTML과 메일은 같고, `미리보기` 탭은 늘 실제 결과대로 흰 바탕에 보여줍니다. 어두운 글자색은 읽을 수 있게 밝혀 보여주지만, 바탕색을 정한 셀과 형광펜은 원래 색 그대로 보입니다. 검은색으로 정한 표 테두리는 어두운 화면에서 잘 보이지 않습니다.

강조색만 바꾼다면 `colors` 대신 CSS로도 됩니다. 사용하는 페이지의 CSS에서 `--oe-accent`를 정하면 아이콘, 선택 표시, `적용` 버튼이 그 색으로 바뀝니다. 이 방법에서는 버튼의 글자가 늘 흰색이므로 진한 색을 고르세요. 둘 다 정하면 `colors`가 우선합니다.

```css
:root { --oe-accent: #0f766e; }
```

`customTools`의 아이콘에서도 선에 `class="oe-i-accent"`를 주면 같은 색을 따라갑니다.

## React

```jsx
import { useRef, useState } from 'react';
import { NeoEditor } from '@neo-editor/react';

function Page() {
  const editorRef = useRef(null);
  const [contents, setContents] = useState('');

  return (
    <>
      <button onClick={() => setContents(editorRef.current.getHTML())}>저장</button>
      <NeoEditor ref={editorRef} height={400} />
    </>
  );
}
```

- 값을 계속 받으려면 `value`와 `onChange`를 씁니다. 옵션은 속성으로 바로 줍니다.
- `value`와 `readOnly` 외의 옵션을 바꾸려면 `key`를 바꿔 새로 만듭니다.

## Vue

### HTML 본문에 바로 쓰기

빌드 도구 없이 자바스크립트만으로 씁니다. 실행되는 예제는 `examples/vue.html`에 있습니다.

```html
<script src="vue.global.prod.js"></script>
<script src="neo-editor.js"></script>

<div id="app">
  <button type="button" @click="save">저장</button>
  <div ref="host"></div>
</div>

<script>
  const { createApp, ref, onMounted, onBeforeUnmount } = Vue;

  createApp({
    setup() {
      const host = ref(null);
      const contents = ref('');
      let editor = null; // 에디터는 ref()에 넣지 않는다

      onMounted(() => { editor = NeoEditor.create(host.value, { height: 400 }); });
      onBeforeUnmount(() => editor.destroy());
      const save = () => { contents.value = editor.getHTML(); };

      return { host, contents, save };
    },
  }).mount('#app');
</script>
```

### 컴포넌트로 쓰기

```vue
<script setup>
import { ref } from 'vue';
import { NeoEditor } from '@neo-editor/vue';

const editorRef = ref(null);
const contents = ref('');
const save = () => { contents.value = editorRef.value.editor.getHTML(); };
</script>

<template>
  <button @click="save">저장</button>
  <NeoEditor ref="editorRef" :options="{ height: 400 }" />
</template>
```

- 저장 버튼 없이 값을 계속 받으려면 `v-model="contents"`를 씁니다. 입력이 잠깐 멈추거나 에디터를 벗어날 때 바뀝니다.
- `:read-only`로 읽기 전용을 바꾸고, `@ready`로 만들어진 에디터를 받습니다.
- `options`는 처음 만들 때만 쓰입니다. 바꾸려면 `key`를 바꿔 새로 만듭니다.

## 이미지 업로드

이미지를 서버의 정해진 폴더에 저장하고, 본문에는 주소만 넣습니다. 이미지를 받을 서버 주소를 `uploadImage`에 적습니다.

```js
NeoEditor.create('#editor', { uploadImage: '/api/images' }); // 주소는 예시
```

`uploadImage`를 주지 않으면 이미지가 base64로 HTML 안에 들어가 본문이 매우 커집니다.

### 서버가 할 일

| | 내용 |
|---|---|
| 요청 | `POST`, `multipart/form-data`. 이미지 파일은 `file` 칸에 하나씩 |
| 성공 응답 | `{ "url": "/uploads/2026/12/이름.png" }` |
| 실패 응답 | 400 이상의 상태와 `{ "message": "이유" }`. 이유가 에디터 위쪽에 표시됨 |

Node 예제는 `examples/image-server/images.mjs`에 있고, 데모가 이 파일을 씁니다. 저장할 폴더는 `dir`, 보여줄 주소는 `publicPath`로 정합니다.

```js
const images = createImageHandler({
  dir: 'D:/files/images',
  publicPath: '/uploads',
  authorize: (req) => isLoggedIn(req), // 로그인 확인. 직접 구현
});
```

데모의 저장 폴더는 `examples/image-server/out`이고, `UPLOAD_DIR` 환경 변수로 바꿀 수 있습니다.

- **검증:** 로그인, 파일 크기, 실제 파일 내용이 이미지인지 서버에서 확인하세요. SVG는 스크립트를 담을 수 있으므로 받지 않는 것이 안전합니다.
- **파일 이름:** 사용자가 준 이름을 그대로 쓰지 말고 새로 만드세요.
- **메일:** `/uploads/...`처럼 도메인 없는 주소를 돌려주면 메일을 보낼 때 이미지가 첨부됩니다. `https://`로 시작하는 주소는 링크로 나가므로, 받는 사람이 로그인 없이 열 수 있어야 합니다.
- **정리:** 본문에서 지운 이미지의 파일은 서버에 남습니다.

### 직접 올리기

인증 헤더를 붙이거나 응답 형식이 다르면 주소 대신 함수를 줍니다. 오류를 던지면 메시지가 에디터 위쪽에 표시됩니다.

```js
NeoEditor.create('#editor', {
  uploadImage: async (file) => {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch('/api/images', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    if (!response.ok) throw new Error('이미지를 올리지 못했습니다.');
    return { url: (await response.json()).url };
  },
});
```

### 이미 base64로 들어 있는 이미지

Word에서 붙여넣은 그림은 자동으로 올립니다. Word 파일을 열거나 예전에 base64로 저장한 글을 불러왔을 때는 직접 부릅니다.

```js
editor.setHTML(html);
await editor.uploadEmbeddedImages(); // 모두 바꿨으면 true
```

## 파일 첨부

파일을 받을 서버 주소를 `uploadFile`에 적습니다. 요청과 응답은 [이미지 업로드](#이미지-업로드)와 같고, 주소 대신 함수를 줄 수도 있습니다.

```js
NeoEditor.create('#editor', { uploadImage: '/api/images', uploadFile: '/api/files' }); // 주소는 예시
```

본문에는 파일이 아니라 링크만 저장됩니다. `<a href="…" download="보고서.pdf" data-attachment="크기(바이트)">` 모양이며, 서버의 필터에서 `download`와 `data-attachment` 속성을 지우지 마세요.

- **내려받게 하기:** 저장한 파일은 `Content-Disposition: attachment`로 응답하세요. HTML 같은 파일이 같은 사이트의 페이지로 열리면 로그인 정보를 빼앗길 수 있습니다. `examples/image-server/images.mjs`가 이렇게 합니다.
- **권한:** 글을 볼 수 있는 사람만 받아야 하는 파일이라면 내려받는 주소에서도 로그인을 확인하세요.
- **메일:** 용량 때문에 메일에 넣지 않고 링크로 보냅니다. 받는 사람이 열 수 있는 주소여야 합니다.

## 글자 읽기 연결

`ocr` 옵션을 주면 이미지와 PDF에서 글자를 읽는 버튼이 보입니다. 브라우저 안에서 읽거나 서버에 맡길 수 있습니다.

### 브라우저에서 읽기

`@neo-editor/ocr`는 한국어와 영어를 읽습니다. 파일을 밖으로 보내지 않고, 인터넷이 없는 사내망에서도 됩니다.

먼저 엔진과 언어 데이터를 사이트의 공개 폴더에 복사합니다. 모두 약 20MB이며, 그중 브라우저가 쓰는 것만 처음 한 번 내려받습니다.

```powershell
npx neo-editor-ocr public/ocr
```

```js
import { createOcr } from '@neo-editor/ocr';

NeoEditor.create('#editor', { ocr: createOcr({ files: '/ocr' }) }); // 복사한 폴더의 주소
```

- **파일 형식:** 서버가 `.js`와 `.mjs`를 `text/javascript`로 보내야 합니다. 폴더는 에디터가 있는 페이지와 같은 도메인에 두세요.
- **PDF:** 글이 들어 있는 쪽은 그 글을 그대로 꺼내고, 스캔한 쪽만 글자를 읽습니다. 스캔한 쪽에 문서번호처럼 짧은 글이 찍혀 있으면 그림에서도 읽어 더 많은 쪽을 씁니다. 암호가 걸린 PDF는 읽을 수 없습니다.
- **정확도:** 화면이나 문서를 또렷하게 찍은 이미지에 맞습니다. 비슷한 글자나 숫자를 틀릴 수 있으므로 금액과 번호는 꼭 확인해야 합니다. 손글씨는 거의 읽지 못하고, 몇 줄뿐인 2단 글은 좌우가 섞일 수 있습니다.
- **다른 언어:** `languages: ['kor', 'eng', 'jpn']`처럼 주고, 그 언어의 `jpn.traineddata.gz`를 같은 폴더에 넣습니다.
- **CSP:** `script-src`에 `'self' 'wasm-unsafe-eval'`, `worker-src`에 `'self'`, 원본을 보여주는 `img-src`와 `frame-src`에 `blob:`이 필요합니다.
- **에디터 없이 쓰기:** `const { text } = await createOcr({ files: '/ocr' })(file);`

### 서버에서 읽기

사내 OCR이나 클라우드 OCR을 쓰거나, `<script>`로만 에디터를 넣은 페이지라면 서버 주소를 적습니다.

```js
NeoEditor.create('#editor', { ocr: '/api/ocr' }); // 주소는 예시
```

| | 내용 |
|---|---|
| 요청 | `POST`, `multipart/form-data`. 파일은 `file` 칸에 하나씩 |
| 성공 응답 | `{ "text": "읽은 글" }`. 줄은 `\n`으로 나눔 |
| 실패 응답 | 400 이상의 상태와 `{ "message": "이유" }`. 이유가 창에 표시됨 |

로그인과 파일 크기는 서버에서 확인하세요. 클라우드의 비밀 키는 페이지에 적지 말고 서버에 두세요. 요청 형식이 다르면 주소 대신 `async (file, { onProgress, signal }) => ({ text })` 함수를 줍니다. `onProgress(0.5)`로 진행 정도를 알리고, 사용자가 취소하면 `signal`이 중단됩니다.

## 템플릿 저장

사용자가 추가한 템플릿은 기본으로 이 브라우저에 저장됩니다. 서버나 DB에 저장하려면 `userTemplates`에 서버 주소를 적습니다.

```js
NeoEditor.create('#editor', { userTemplates: '/api/templates' }); // 주소는 예시
```

### 서버가 할 일

| 요청 | 하는 일 | 성공 응답 |
|---|---|---|
| `GET` | 로그인한 사용자의 목록. 새것이 앞에 오게 함 | `{ "templates": [{ "name": "견적서", "html": "<h1>…" }] }` |
| `POST`, JSON `{ name, html }` | 추가 | `{}` |
| `DELETE ?name=견적서` | 삭제 | `{}` |

실패하면 400 이상의 상태와 `{ "message": "이유" }`를 돌려줍니다. 이유가 템플릿 창에 표시됩니다.

- **사용자마다 나누기:** 같은 사이트의 주소면 로그인 쿠키가 함께 갑니다. 사용자는 요청에 적힌 값이 아니라 로그인 정보로 구분하세요.
- **DB:** `templates(user_id, name, html, created_at)` 표에 `(user_id, name)`을 고유 키로 두면 됩니다. 팀이 함께 쓰는 템플릿은 `user_id` 대신 팀 번호로 나눕니다.
- **검증:** 이름과 내용의 길이를 제한하세요. 에디터는 템플릿을 넣을 때 스크립트를 걸러내지만, 다른 화면에서 HTML을 보여준다면 서버에서도 걸러야 합니다.

### 직접 저장하기

인증 헤더를 붙이거나 요청 형식이 다르면 주소 대신 함수를 줍니다. 오류를 던지면 메시지가 템플릿 창에 표시됩니다.

```js
const call = async (path, init) => {
  const response = await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  if (!response.ok) throw new Error('다시 로그인해 주세요.');
  return response.json();
};
NeoEditor.create('#editor', {
  userTemplates: {
    load: () => call('/my/templates'), // [{ name, html }]
    add: (template) => call('/my/templates', { method: 'POST', body: JSON.stringify(template) }),
    remove: (name) => call(`/my/templates/${encodeURIComponent(name)}`, { method: 'DELETE' }),
  },
});
```

## 임시 저장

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

## 이전 버전 저장

```js
const editor = NeoEditor.create('#editor', { versions: { key: `${userId}:post-15` } });

await saveToServer(editor.getHTML());
await editor.saveVersion(); // 저장할 때마다 남긴다. 이름을 붙이려면 saveVersion('검토본')
```

저절로 남기지 않으므로 글을 저장한 뒤 `saveVersion()`을 부릅니다. `{ key }`를 주면 이 브라우저(IndexedDB)에 남고, 문서마다 50개가 넘으면 오래된 것부터 지웁니다. 개수는 `max`로 바꿉니다. 다른 PC에서는 보이지 않으므로, 여러 사람이 고치는 글이면 서버에 저장하세요.

### 버전을 서버에 저장하기

`versions`에 서버 주소를 적습니다. 문서마다 주소가 달라야 합니다.

```js
NeoEditor.create('#editor', { versions: '/api/versions?post=15', author: '김하늘' }); // 주소는 예시
```

| 요청 | 보내는 것 | 돌려줄 것 |
|---|---|---|
| `GET /api/versions?post=15` | 없음 | `{ "versions": [{ "id": "7", "savedAt": 1798600000000, "author": "김하늘", "name": "검토본" }] }`. `savedAt`은 ms 숫자나 ISO 문자열이고, `author`와 `name`은 없어도 됨 |
| `GET /api/versions?post=15&id=7` | 없음 | `{ "html": "<p>…</p>" }` |
| `POST /api/versions?post=15` | `{ "html", "savedAt", "author", "name" }` (JSON) | `{}` |

- 실패하면 400 이상의 상태와 `{ "message": "이유" }`를 돌려주면 화면에 이유가 보입니다.
- 서버는 로그인한 사용자가 그 문서를 볼 수 있는지 요청마다 확인하고, `author`와 `savedAt`은 보낸 값을 믿지 말고 서버에서 정하세요.
- 글을 저장할 때 서버가 스스로 버전을 남긴다면 `saveVersion()`은 부르지 않아도 됩니다.
- 버전에는 이미지의 주소만 들어 있습니다. 서버에서 이미지를 지우면 예전 버전에서도 보이지 않습니다.

요청 방식이 다르면 `{ list, read, add }`를 직접 줍니다. 모두 Promise를 돌려주고, 실패하면 오류를 던집니다.

```js
NeoEditor.create('#editor', {
  versions: {
    list: async () => [{ id: '7', savedAt: 1798600000000 }],
    read: async (id) => '<p>그때의 글</p>',
    add: async ({ html, savedAt, author, name }) => {},
  },
});
```

## 탭 만들기

글 하나를 쓰는 화면에서 다른 글도 열게 하려면 `documentTabs` 옵션을, 처음부터 여러 글을 여는 화면이면 `createTabs()`를 씁니다.

### 탭 추가 아이콘 넣기

```js
const editor = NeoEditor.create('#editor', { content: savedHTML, documentTabs: { key: `${userId}:tabs` } });

// 저장 버튼: 보고 있는 탭을 저장한다
const tabs = editor.getDocumentTabs();
const { id, title, html } = tabs.getActive(); // 처음 글의 id는 'main'
await saveToServer(id, title, html);
tabs.markSaved(id, html);
```

`editor`는 언제나 처음 글입니다. **추가한 탭의 글은 `editor.getHTML()`에 들어 있지 않으므로** 저장 버튼을 위처럼 고치세요. 폼의 `textarea`와 React/Vue의 값에도 처음 글만 들어갑니다.

- `title`은 처음 글의 탭 이름입니다. `key`, `max`, `editor`, `confirmClose`는 아래 `createTabs()`의 옵션과 같습니다.
- `key`는 추가한 탭만 남깁니다. 처음 글은 사이트나 `autosave`가 맡습니다.
- 추가한 탭은 처음 에디터의 옵션을 그대로 씁니다. 다르게 할 것만 `editor`에 적습니다. `setDesign()`, `setTheme()`, `setColors()`, `setRadius()`는 모든 탭에 적용됩니다.
- `versions`가 `{ key }`면 탭마다 따로 남습니다. 서버 주소나 함수면 추가한 탭에서는 꺼지므로 `editor: (tab) => ({ versions: '/api/versions?post=' + tab.id })`처럼 주세요.
- `customTools`의 `run(editor)`은 보고 있는 탭의 에디터를 받습니다. 바깥의 `editor` 변수 대신 이 값을 쓰세요.
- `toolbar`를 직접 정했으면 `'newTab'`을 넣어야 아이콘이 보입니다.

### 처음부터 여러 글 열기

`NeoEditor.createTabs()`는 Promise를 돌려줍니다.

```js
const tabs = await NeoEditor.createTabs('#editor', {
  key: `${userId}:tabs`, // 새로고침해도 탭과 쓰던 글이 돌아온다
  documents: [{ id: '15', title: '공지문', html: savedHTML }],
  editor: (tab) => ({ height: 400, versions: { key: `${userId}:${tab.id}` } }),
});

const { id, title, html } = tabs.getActive();
await saveToServer(id, title, html);
tabs.markSaved(id, html); // 저장하지 않았다는 점을 없앤다. 저장하는 동안 더 쓴 내용이 있으면 남는다
```

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `documents` | 빈 글 하나 | 처음에 열 글. `{ id, title, html }`의 배열이며 모두 생략할 수 있음. `key`로 돌아온 탭이 있으면 쓰지 않음 |
| `editor` | 없음 | 에디터 [옵션](#옵션). 탭마다 다르게 하려면 `(tab) => 옵션` 함수. `content`, `autosave`, `collaboration`, `documentTabs`, `language`는 쓸 수 없음 |
| `key` | 없음 | 탭과 글을 이 브라우저에 남길 이름. 사용자마다 달라야 함. 없으면 새로고침할 때 사라짐 |
| `max` | `20` | 열 수 있는 탭의 수 |
| `confirmClose` | 기본 안내 | 저장하지 않은 탭을 사용자가 닫을 때 부를 함수. `async (tab) => true`면 닫고 `false`면 둠. 저장할지 직접 물을 때 씀. `close()`로 닫을 때는 부르지 않음 |
| `language` | `'ko'` | 탭과 에디터의 언어. `'ko'`, `'en'` |

| 메서드 | 설명 |
|---|---|
| `open({ id, title, html })` | 새 탭으로 열기. 같은 `id`가 열려 있으면 쓰던 글을 두고 그 탭으로 감. 더 열 수 없으면 `null` |
| `getActive()` | 보고 있는 탭. `{ id, title, html, isDirty, editor }`이며 `editor`에서 에디터의 [메서드](#메서드)를 씀 |
| `getTabs()` | 모든 탭을 순서대로. `editor`는 없음 |
| `activate(id)` | 그 탭 보여주기. 없으면 `false` |
| `rename(id, title)` | 이름 바꾸기. 60자까지 |
| `markSaved(id, html)` | 저장한 것으로 표시. `id`를 생략하면 보고 있는 탭, `html`을 생략하면 지금 글 |
| `hasUnsaved()` | 저장하지 않은 탭이 있는지 |
| `close(id)` | 묻지 않고 닫기 |
| `on(event, handler)` | `add`, `activate`, `change`(글, 이름, 순서), `close`. `handler`는 탭을 받음. 반환된 함수를 부르면 해제 |
| `destroy()` | 모두 없애기. 브라우저에 남긴 탭은 지우지 않음 |

- `versions`를 쓰면 예제처럼 탭마다 `key`나 주소를 다르게 하세요. 같으면 다른 글의 버전이 섞입니다.
- 에디터는 탭을 처음 볼 때 만듭니다. 보지 않은 탭의 `html`은 처음에 준 그대로입니다.
- `key`를 쓰면 바뀐 뒤 1초가 지나거나 페이지를 떠날 때 남기고, 30일 동안 쓰지 않으면 돌아오지 않습니다. 서버의 글이 그사이 바뀌었어도 이 브라우저의 글이 열립니다. 여러 사람이 쓰는 컴퓨터라면 `key`를 쓰지 마세요.
- 같은 `key`를 두 창에서 열면 먼저 연 창만 남기고, 나중 창에는 안내가 보입니다.
- `key` 없이 쓰면 페이지를 떠나기 전에 `hasUnsaved()`로 확인해 알려 주세요.
- 공동 편집은 `documentTabs`의 처음 글에서만 됩니다. React와 Vue 컴포넌트에서는 `documentTabs`를 쓰세요. `createTabs()`는 컴포넌트가 없으므로 화면이 만들어진 뒤 직접 부르고, 없어질 때 `destroy()`를 부릅니다.

## Word 파일

```js
import { exportDocx, importDocx } from '@neo-editor/docx';

const { html, lost } = await importDocx(file); // lost: 옮기지 못한 그림, 도형, 각주, 수식의 개수. 각주는 내용을 찾을 수 없을 때만
editor.setHTML(html);

const blob = await exportDocx(editor.getHTML()); // 추적 중인 변경은 적용한 상태로 저장
```

### 툴바에 Word 버튼 넣기

Word 버튼은 기본 툴바에 없습니다. `customTools`로 넣습니다. 아이콘까지 넣은 예는 데모의 `apps/demo/src/main.ts`에 있습니다.

```js
NeoEditor.create('#editor', {
  toolbar: [...NeoEditor.defaultToolbar, '|', 'custom:openDocx', 'custom:saveDocx'],
  customTools: {
    openDocx: {
      label: 'Word 열기',
      run: (editor) => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.docx' });
        input.onchange = async () => {
          try {
            editor.setHTML((await importDocx(input.files[0])).html); // 쓰던 글은 불러온 내용으로 바뀐다
            await editor.uploadEmbeddedImages(); // uploadImage를 연결했을 때
          } catch (error) {
            alert(error.message);
          }
        };
        input.click();
      },
    },
    saveDocx: {
      label: 'Word 저장',
      run: async (editor) => {
        const url = URL.createObjectURL(await exportDocx(editor.getHTML()));
        Object.assign(document.createElement('a'), { href: url, download: '문서.docx' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    },
  },
});
```

### 옮기지 않는 것

예전 `.doc` 파일, 머리글/바닥글, 수식, 도형은 옮기지 않습니다. 각주와 미주는 글자만 옮기고 모두 각주가 됩니다. 줄간격은 배수를 그대로 옮기므로 Word에서 조금 더 넓게 보입니다.

## Markdown 파일

```js
import { importMarkdown } from '@neo-editor/markdown';

const { html, lost } = await importMarkdown(file); // 파일이나 글자. lost: 옮기지 못한 그림(images)과 도표(diagrams)의 개수
editor.setHTML(html);
await editor.uploadEmbeddedImages(); // uploadImage를 연결했을 때. 도표 그림도 서버에 저장
```

- 툴바 버튼은 [Word 버튼](#툴바에-word-버튼-넣기)처럼 `customTools`로 넣습니다. `accept`는 `.md,.markdown`으로 합니다.
- `html`에는 파일 속 HTML이 거르지 않은 채 들어 있습니다. `setHTML()`은 위험한 태그를 거르지만, 다른 곳에 바로 쓰려면 먼저 거르세요.
- 글자가 아닌 파일이나 10MB가 넘는 파일이면 `MarkdownError`가 발생합니다.
- 코드 블록의 언어가 `mermaid`이면 PNG 그림으로 바꿉니다. 브라우저에서만 됩니다. 그리는 프로그램은 도표가 있는 파일을 처음 열 때 받습니다.
- 글을 Markdown으로 저장하는 기능은 없습니다.

### Markdown 붙여넣기

```js
NeoEditor.create('#editor', { pasteMarkdown: importMarkdown });
```

서식 없이 복사한 글자가 Markdown이면 서식으로 바꿔 넣습니다. 이 옵션이 없으면 글자 그대로 들어갑니다.

- `importMarkdown` 대신 `async (text) => ({ html, lost })` 함수를 줄 수 있습니다. `lost`는 생략할 수 있고, `html`은 에디터가 거릅니다.
- 제목(`##`), 표, 코드 블록, 굵은 글자, 링크, 할 일 목록 중 하나가 있거나, 목록과 `` `코드` ``처럼 흔한 표시가 두 가지 이상 있으면 Markdown으로 봅니다. VS Code의 Markdown 파일에서 복사한 글은 항상 바꿉니다.
- 코드 블록 안에 붙여넣은 글은 바꾸지 않습니다. 표 안에 표가 든 글을 붙여넣을 때도 글자 그대로 둡니다.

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

서버는 `packages/collab-server`를 씁니다. `authorize`에서 로그인과 문서 권한을 반드시 확인하세요. 예제는 `examples/collab/server.mjs`에 있습니다. 함께 편집할 때 저장의 기준은 HTML이 아니라 서버의 `save`로 넘어오는 상태입니다. `save`가 실패하면 간격을 늘려 가며(최대 1분) 다시 부르고, 서버를 끌 때는 `close()`를 기다립니다.

## 메일 보내기

에디터는 메일을 직접 보내지 않습니다. 메일용으로 바꾼 결과를 서버로 보내 발송합니다.

```js
const { html, text, attachments, warnings } = await editor.exportEmail();
```

본문의 base64 이미지는 첨부 파일로 분리됩니다. 추적 중인 변경은 모두 적용한 상태로 나갑니다.

받는 사람마다 이름 등을 바꿔 보내려면 `variables` 옵션으로 자리의 이름을 정하고, 보낼 때 값을 줍니다.

```js
const editor = NeoEditor.create('#editor', { variables: ['이름', '회사'] });

for (const person of people) {
  const mail = await editor.exportEmail({ variables: { 이름: person.name, 회사: person.company } });
  if (mail.warnings.length) continue; // 바꾸지 않은 자리가 남았는지 확인
  await send(person.email, mail); // 사용하는 서버로 보내는 함수
}
```

값은 글자로만 들어가므로 HTML이 섞여 있어도 실행되지 않습니다. 링크 주소 속의 `{이름}`도 바뀝니다. 값을 주지 않은 자리는 그대로 남고 `warnings`에 나옵니다.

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

## 옵션

`NeoEditor.create('#editor', { … })`에 줍니다. React에서는 속성으로, Vue에서는 `options`로 줍니다.

### 본문과 언어

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `content` | `''` | 처음에 보여줄 HTML |
| `placeholder` | 없음 | 비어 있을 때 보여줄 안내 문구 |
| `readOnly` | `false` | 읽기 전용 |
| `language` | `'ko'` | `'ko'` 또는 `'en'` |
| `author` | 없음 | 댓글과 변경 기록에 남길 이름 |

### 툴바와 메뉴

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `toolbar` | 전체 | 보여줄 도구 이름의 배열. `'\|'`는 구분선, `false`는 툴바 없음 |
| `selectionToolbar` | 글꼴, 크기, 서식, 색, 링크 | 글자를 선택하면 뜨는 메뉴의 도구 이름 배열. `false`면 뜨지 않음. 생략하면 `NeoEditor.defaultSelectionToolbar` 중 `toolbar`에 있는 도구만 보임 |
| `imageToolbar` | `true` | 이미지를 누르면 너비를 적거나 고르는 메뉴 표시. `toolbar`가 `false`면 기본이 `false` |
| `toolbarCollapsible` | `true` | 툴바 오른쪽에 접기 버튼 표시. `false`면 버튼이 없고 `setToolbarCollapsed()`로만 접을 수 있으며, 접으면 툴바가 완전히 사라짐 |
| `toolbarCollapsed` | `false` | `true`면 처음부터 툴바를 맨 윗줄만 남기고 접어 둠 |
| `tabs` | `true` | 아래쪽의 편집/HTML/미리보기 탭 |
| `characterCount` | `false` | 아래쪽에 글자 수 표시 |
| `customTools` | 없음 | 직접 만든 버튼. `{ save: { label, icon, run: (editor) => {} } }`로 정의하고 `toolbar`에 `'custom:save'`로 넣음. `icon`은 `<svg>` 문자열이며(`viewBox="0 0 20 20"` 권장, 1px 선으로 표시) 생략하면 `label`을 글자로 표시 |

### 크기

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `height` | 내용에 맞춤 | 본문 높이. 숫자(px) 또는 `'60vh'` 같은 CSS 값 |
| `minHeight`, `maxHeight` | 없음 | 최소, 최대 높이. `height` 없이 `{ minHeight: 300, maxHeight: 800 }`으로 주면 300px에서 시작해 내용에 맞춰 800px까지 늘어나고, 그다음은 안에서 스크롤됨 |
| `heightIncludesToolbar` | `false` | `true`면 `height`, `minHeight`, `maxHeight`를 툴바와 아래쪽 막대까지 포함한 전체 높이로 봄 |
| `width` | 놓인 자리를 채움 | 에디터 전체의 너비. 숫자(px) 또는 `'80%'` 같은 CSS 값. 놓인 자리(부모 요소)보다 넓어지지는 않음 |
| `minWidth`, `maxWidth` | 없음 | 최소, 최대 너비 |
| `resizable` | `true` | 아래쪽 막대의 손잡이로 높이와 너비 조절. `'height'`나 `'width'`를 주면 그쪽만, `false`면 둘 다 끔 |

### 모양

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `design` | `'modern'` | 화면의 모양. `'modern'`, `'classic'`, `'minimal'`, `'raised'`, `'simple'`, `'soft'`, `'navy'`, `'aurora'`, `'paper'`, `'bold'`. [디자인 고르기](#디자인-고르기) 참고 |
| `colors` | 디자인의 색 | 사이트에 맞춘 색. `{ accent, toolbar, footer, border }` 중 바꿀 것만 적음. [사이트에 맞는 색과 모서리](#사이트에-맞는-색과-모서리) 참고 |
| `radius` | 디자인의 모서리 | 에디터 모서리의 둥근 정도(px, 0~30). 버튼과 창의 모서리도 같은 비율로 바뀜 |
| `theme` | `'light'` | `'dark'`면 어두운 화면, `'auto'`면 기기 설정을 따름 |
| `fonts` | `NeoEditor.defaultFonts` | 글꼴 목록. `'Pretendard'`처럼 이름만 주거나 `{ label: '나눔고딕', family: "'Nanum Gothic', sans-serif" }`로 줌. 웹 글꼴은 페이지에서 직접 불러와야 하고, 미리보기와 인쇄에는 PC에 설치된 글꼴만 적용됨 |
| `localFonts` | `true` | 글꼴 목록에 "내 PC 글꼴 불러오기" 표시. PC용 Chrome과 Edge의 HTTPS(또는 localhost) 페이지에서만 보이고, 처음 한 번 권한을 물음 |
| `nonce` | 없음 | CSP를 쓰는 페이지의 스타일 nonce |

### 이미지, 파일, 글자 읽기

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `uploadImage` | 없음 | 이미지를 받을 서버 주소(`'/api/images'`) 또는 `async (file) => ({ url })`. 없으면 base64로 문서에 넣음. [이미지 업로드](#이미지-업로드) 참고 |
| `imageWidth` | `240` | 새로 넣는 이미지의 최대 너비(px). `'full'`이면 본문 너비까지. 이보다 작은 이미지는 키우지 않음 |
| `uploadFile` | 없음 | 첨부 파일을 받을 서버 주소(`'/api/files'`) 또는 `async (file) => ({ url })`. 없으면 `파일 첨부` 버튼이 보이지 않음. [파일 첨부](#파일-첨부) 참고 |
| `ocr` | 없음 | 이미지와 PDF에서 글자를 읽을 방법. `createOcr({ files })`, 서버 주소(`'/api/ocr'`), 또는 `async (file, { onProgress, signal }) => ({ text })`. 없으면 `글자 읽기` 버튼이 보이지 않음. [글자 읽기 연결](#글자-읽기-연결) 참고 |
| `pasteMarkdown` | 없음 | Markdown으로 적힌 글자를 붙여넣을 때 서식으로 바꿀 함수. `@neo-editor/markdown`의 `importMarkdown`. 없으면 글자 그대로 넣음. [Markdown 붙여넣기](#markdown-붙여넣기) 참고 |

### 글 보관

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `autosave` | 없음 | `{ key }`. 작성 중인 글을 브라우저에 임시 저장. [임시 저장](#임시-저장) 참고 |
| `versions` | 없음 | 저장한 시점별로 글을 남겨 비교하고 되돌릴 곳. 이 브라우저면 `{ key, max }`, 서버면 주소(`'/api/versions?post=15'`), 직접 저장하면 `{ list, read, add }`. 없으면 `이전 버전` 버튼이 보이지 않음. [이전 버전 저장](#이전-버전-저장) 참고 |
| `documentTabs` | `false` | 툴바의 `탭 추가`로 다른 글을 탭으로 함께 열기. `true`나 `{ title, key, max, editor }`. 없으면 버튼이 보이지 않음. [탭 추가 아이콘 넣기](#탭-추가-아이콘-넣기) |

### 양식과 메일

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `templates` | `NeoEditor.defaultTemplates[language]` | `템플릿` 버튼으로 고를 양식. `[{ name: '견적서', html: '<h1>견적서</h1>' }]`. 기본 양식에 더하려면 `[...NeoEditor.defaultTemplates.ko, 내양식]`, 빈 배열이면 `userTemplates`를 주지 않는 한 버튼이 보이지 않음 |
| `userTemplates` | 이 브라우저에 저장 | 사용자가 추가하는 템플릿을 둘 곳. 서버 주소(`'/api/templates'`), 직접 저장하는 `{ load, add, remove }`, 브라우저 안에서 사용자마다 나누는 `{ key: userId }`. `false`면 추가할 수 없음. [템플릿 저장](#템플릿-저장) 참고 |
| `layouts` | `NeoEditor.defaultLayouts[language]` | `레이아웃` 버튼으로 고를 단 나누기. `templates`와 같은 `[{ name, html }]`. 표로 만들고 모든 셀에 `colwidth`를 적으면 그 비율로 본문 너비에 맞춤. 빈 배열이면 버튼이 보이지 않음 |
| `signature` | 이 브라우저에 저장 | `{ html, onSave: (html) => {} }`를 주면 서버 등에 저장한 서명을 씀. 서명을 지우면 `onSave('')`. 한 브라우저를 여러 사용자가 쓰면 `{ key: userId }`로 나눔 |
| `variables` | 없음 | 메일을 보낼 때 바꿀 자리의 이름. `['이름', '회사']`를 주면 `받는 사람 정보` 버튼이 보이고 본문의 `{이름}`을 눈에 띄게 표시. [메일 보내기](#메일-보내기) 참고 |

### 협업

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `trackChanges` | 없음 | `{ enabled: true }`면 처음부터 변경을 추적함. `author`도 주면 변경 기록에는 이 이름을 씀 |
| `collaboration` | 없음 | 공동 편집 연결. [공동 편집](#공동-편집) 참고 |

### HTML 태그로 주기

크기, 툴바 접기, 디자인과 색은 HTML 태그에도 적을 수 있습니다. `data-height`, `data-min-height`, `data-max-height`, `data-width`, `data-min-width`, `data-max-width`, `data-toolbar-collapsible`, `data-toolbar-collapsed`, `data-design`, `data-theme`, `data-accent-color`, `data-toolbar-color`, `data-footer-color`, `data-border-color`, `data-radius`를 쓰고, 코드에서 같은 옵션을 주면 코드가 우선합니다.

```html
<div id="editor" data-height="500" data-width="800"></div>
<textarea id="body" data-min-height="300" data-max-height="60vh"></textarea>
<div id="memo" data-toolbar-collapsed="true"></div>
```

### 도구 이름

`toolbar`와 `selectionToolbar`에 적는 이름입니다. 기본 배열은 `NeoEditor.defaultToolbar`에 있습니다.

| 묶음 | 이름 |
|---|---|
| 되돌리기 | `undo` 실행 취소, `redo` 다시 실행 |
| 글자 | `block` 문단 종류, `font` 글꼴, `size` 크기, `sizeUp` 글자 크게, `sizeDown` 글자 작게, `bold` 굵게, `italic` 기울임, `underline` 밑줄, `strike` 취소선, `superscript` 위 첨자, `subscript` 아래 첨자, `color` 글자색, `background` 배경색, `copyFormat` 서식 복사, `clear` 서식 지우기 |
| 문단 | `alignLeft` `alignCenter` `alignRight` `alignJustify` 정렬, `lineHeight` 줄간격, `spacing` 문단 간격, `letterSpacing` 자간 |
| 목록 | `bulletList` 글머리 목록, `orderedList` 번호 목록, `multilevelList` 다단계 번호, `outdent` 내어쓰기, `indent` 들여쓰기 |
| 넣기 | `quote` 인용, `hr` 구분선, `link` 링크, `image` 이미지, `imageBeside` 나란히 넣기, `caption` 캡션, `video` 동영상, `file` 파일 첨부, `table` 표, `symbol` 특수문자 |
| 문서 | `template` 템플릿, `layout` 레이아웃, `toc` 목차, `footnote` 각주, `signature` 서명, `variable` 받는 사람 정보, `ocr` 글자 읽기 |
| 검토 | `find` 찾기/바꾸기, `track` 변경 추적, `comment` 댓글, `versions` 이전 버전 |
| 보기 | `newTab` 탭 추가, `print` 인쇄, `fullscreen` 전체 화면, `source` HTML 소스 보기 |

- `file`, `ocr`, `versions`, `newTab`, `variable`은 배열에 있어도 짝이 되는 옵션(`uploadFile`, `ocr`, `versions`, `documentTabs`, `variables`)을 줘야 보입니다.
- `source`는 `tabs: false`일 때만 기본으로 들어갑니다.
- `fullscreen`은 순서와 상관없이 툴바 오른쪽 위에 놓입니다.
- 표 도구는 `toolbar`와 별도로 아랫줄에 나옵니다.

## 메서드

`create()`가 돌려준 `editor`에서 부릅니다. `core.`로 시작하는 것은 `editor.core.splitCells(2, 2)`처럼, `NeoEditor.`로 시작하는 것은 그대로 부릅니다.

### 글 읽고 쓰기

| 메서드 | 설명 |
|---|---|
| `getHTML()` | 저장용 HTML. 빈 문서는 `''`. 되풀이된 글자 태그와 빈 `<span>`은 정리해서 돌려줌. 변경을 적용하고 댓글을 뺀 최종본은 `getHTML({ changes: 'accept', comments: 'remove' })` |
| `setHTML(html)` | 문서 불러오기. 실행 취소 기록은 새로 시작. 정리된 항목을 `{ removed }`로 반환 |
| `getText()`, `isEmpty()` | 텍스트만 얻기, 빈 문서인지 확인 |
| `core.insertHTML(html, cursor)`, `core.getSelectionHTML()` | 커서 자리에 HTML 넣기, 선택한 내용의 HTML 얻기. `cursor`는 넣은 뒤 커서를 둘 곳으로 `'end'`(기본) 또는 `'start'` |
| `isUploading()` | 이미지나 첨부 파일을 업로드하는 중인지 확인. 끝나지 않은 것은 `getHTML()`에 없으므로 저장 전에 확인 |
| `uploadEmbeddedImages()` | 본문에 base64로 들어 있는 이미지를 `uploadImage`로 올려 주소로 바꿈. 끝나면 남은 base64가 없는지를 `true`/`false`로 반환 |

### 글 보관

| 메서드 | 설명 |
|---|---|
| `clearDraft(savedHTML)` | 서버에 저장한 뒤 임시 저장한 글 지우기 |
| `saveVersion(name)` | 지금 글을 버전으로 남기기. `versions` 옵션이 있어야 함. 이름은 생략할 수 있음. 비었거나 마지막 버전과 같아서 남기지 않았으면 `false` |
| `core.compareWith(html)` | 예전 글과 지금 글을 비교해 `{ html, changes, before }`로 얻기. `html`은 바뀐 곳에 `data-diff`가 붙은 보기용이므로 저장하지 않음 |
| `getDocumentTabs()` | 함께 연 탭. [탭 만들기](#탭-만들기)의 메서드를 씀. `documentTabs`를 켜지 않았으면 `null` |

### 화면

| 메서드 | 설명 |
|---|---|
| `focus()`, `setReadOnly(true)` | 커서 두기, 읽기 전용 전환 |
| `setView('edit')`, `getView()` | 화면 전환. `'edit'`, `'source'`, `'preview'` |
| `setFullscreen(true)`, `isFullscreen()` | 전체 화면 전환, 전체 화면인지 확인 |
| `setToolbarCollapsed(true)`, `isToolbarCollapsed()` | 툴바를 맨 윗줄만 남기고 접기/펴기, 접혀 있는지 확인 |
| `useTool(name)` | 툴바의 도구를 누른 것과 같음. 창이 열리는 도구면 열고 커서를 옮김. 직접 만든 메뉴나 단축키에서 `editor.useTool('link')`처럼 씀. `toolbar`에 없거나 지금 쓸 수 없는 도구면 `false`. `image`와 `file`은 브라우저가 파일 창을 막지 않도록 누르거나 키를 친 직후에 불러야 함 |
| `setHeight(height)`, `getHeight()` | 높이 바꾸기(숫자는 px, `null`이면 내용에 맞춤), 지금 높이(px) 얻기 |
| `setWidth(width)`, `getWidth()` | 너비 바꾸기(숫자는 px, `null`이면 놓인 자리를 채움), 지금 너비(px) 얻기 |
| `setDesign(design)` | 화면의 모양 바꾸기. 이름 목록은 `NeoEditor.designs` |
| `setColors(colors)` | 색 바꾸기. 적지 않은 색은 디자인의 색으로 돌아가며, `setColors()`는 모두 되돌림 |
| `setRadius(radius)` | 모서리의 둥근 정도(px) 바꾸기. `null`이면 디자인의 모서리로 되돌림 |
| `setTheme(theme)` | 밝은 화면 `'light'`, 어두운 화면 `'dark'`, 기기 설정대로 `'auto'` |

### 이벤트와 정리

| 메서드 | 설명 |
|---|---|
| `on(event, handler)` | `change`, `selection`, `focus`, `blur`. 반환된 함수를 부르면 해제. `change`는 사용자가 편집했을 때만, `blur`는 본문이나 HTML 소스를 벗어날 때 발생 |
| `destroy()` | 편집기를 없애고 `textarea`를 원래대로 되돌림 |

### 인쇄와 메일

| 메서드 | 설명 |
|---|---|
| `print()` | 인쇄 창 열기 |
| `getPrintHTML()` | 인쇄용 HTML 문서 전체를 문자열로 얻기 |
| `exportEmail({ variables })` | `Promise<{ html, text, attachments, warnings }>`. `variables`는 `{ 이름: '김하늘' }`처럼 받는 사람의 값 |
| `NeoEditor.fillVariables(html, values)` | `getHTML()`로 얻은 HTML의 `{이름}`을 값으로 바꾼 HTML |
| `NeoEditor.toEml(mail, { subject })` | `exportEmail()` 결과를 `.eml` 문자열로 변환 |

### 넣기

| 메서드 | 설명 |
|---|---|
| `core.insertImages(files)`, `core.insertFiles(files)` | 커서 자리에 이미지나 첨부 파일(`File`의 배열) 넣기. 업로드가 끝나면 완료되는 `Promise`를 돌려줌. `insertFiles`는 `uploadFile`이 있을 때만 동작 |
| `core.rotateImage(direction)`, `core.cropImage({ x, y, width, height })` | 선택한 이미지를 90도 돌리기(`left`, `right`), 자르기. 영역은 이미지의 너비와 높이를 1로 본 값 |
| `core.insertVideo(address)` | 커서 자리에 동영상 넣기. 쓸 수 없는 주소면 `false` |
| `core.insertTable(rows, columns, hasHeader)` | 커서 자리에 표 넣기. `hasHeader`가 `true`면 첫 줄이 제목 행 |
| `core.insertTableOfContents()` | 목차 넣기 |
| `core.insertFootnote(text)` | 커서나 선택한 글자 뒤에 각주 넣기. 넣을 수 없는 곳이면 `false` |
| `core.getFootnotes()`, `core.getSelectedFootnote()` | 각주의 번호, 내용, 위치. 순서대로 모두, 또는 선택한 것 하나 |
| `core.updateFootnote(text)` | 선택한 각주의 내용 바꾸기. `''`를 주면 지움 |
| `core.insertLayout(html)` | 단을 나눈 표를 커서가 있는 문단이나 표 아래에 본문 너비에 맞춰 넣기. `html`은 `NeoEditor.defaultLayouts.ko[0].html`이나 `layouts`에 준 것과 같은 모양 |
| `core.getParagraphSpacing()` | 선택한 문단의 간격 `{ before, after }`(pt). 기본 간격이면 `null`, 문단마다 다르면 `undefined` |

### 표

| 메서드 | 설명 |
|---|---|
| `core.splitCells(rows, columns)` | 선택한 셀이나 커서가 있는 셀을 나눔. 표 밖이면 `false` |
| `core.moveTableLine(direction)` | 선택한 행(`up`, `down`)이나 열(`left`, `right`) 옮기기. 옮길 수 없으면 `false` |
| `core.distributeColumns()`, `core.distributeRows()` | 열 너비, 행 높이를 같게 맞추기 |
| `core.setTableAlign(align)`, `core.getTableAlign()` | 표 위치. `left`, `center`, `right` |
| `core.sortTable(direction)` | 커서가 있는 열로 행 정렬. `asc`, `desc`. 정렬할 수 없으면 `false` |
| `core.getTableTotal(mode)`, `core.insertTableTotal(mode, label)` | 합계(`sum`)나 평균(`average`)을 얻거나 넣기. `label`은 새 행을 만들 때 첫 칸에 적을 글. 넣은 값은 편집할 때 자동으로 다시 계산되고, 글을 불러오기만 할 때는 바뀌지 않음 |
| `core.isTableTotalAuto(mode)` | 지금 넣으면 자동으로 다시 계산되는지. `false`면 값만 들어감 |

### 변경 추적과 댓글

| 메서드 | 설명 |
|---|---|
| `core.getChanges()`, `core.acceptChange(id)`, `core.rejectChange(id)`, `core.setTracking(true)` | 변경 추적. `id`를 생략하면 모든 변경에 적용 |
| `core.getComments()`, `core.addComment(text)`, `core.replyComment(id, text)`, `core.resolveComment(id)`, `core.deleteComment(id)` | 댓글. `addComment`는 선택한 글자에 달고 `id`를 돌려줌 |

## 보안

브라우저의 필터는 우회할 수 있습니다. 서버에서 다음을 직접 확인해야 합니다.

- **본문:** HTML을 저장하기 전에 서버에서도 거르세요. 남겨야 하는 것은 [서버 필터에서 지우면 안 되는 것](#서버-필터에서-지우면-안-되는-것)에 있습니다.
- **권한:** 이미지, 파일, 템플릿, 버전, 메일 요청마다 로그인과 문서 권한을 확인하세요.
- **올린 파일:** 크기와 실제 형식을 확인하고, 이름은 새로 만드세요. SVG는 받지 않고, 첨부 파일은 `Content-Disposition: attachment`로 응답하는 것이 안전합니다.
- **작성자 이름:** `author`는 브라우저에서 바꿀 수 있는 값이라 증거로 쓸 수 없습니다.
- **여러 사람이 쓰는 PC:** `autosave`, `versions`, `documentTabs`의 `key`, 템플릿과 서명은 브라우저에 글을 남깁니다. `key`에 사용자 ID를 넣어 나누고, 남으면 안 되는 글에는 쓰지 마세요.

CSP를 쓰는 페이지에서는 쓰는 기능에 맞춰 다음을 허용합니다.

| 기능 | 필요한 설정 |
|---|---|
| 에디터 스타일 | `style-src`의 nonce. 같은 값을 `nonce` 옵션으로 줌 |
| 글자색, 정렬처럼 태그의 `style`로 저장되는 서식 | `style-src-attr 'unsafe-inline'`. 저장한 글을 보여주는 페이지에도 필요함. 없으면 저장한 글에서 서식이 보이지 않음 |
| 동영상 | `frame-src`에 동영상 사이트. 유튜브의 대표 그림을 보려면 `img-src`에 `https://i.ytimg.com` |
| 브라우저에서 글자 읽기 | [브라우저에서 읽기](#브라우저에서-읽기)의 CSP 항목 |

## 자주 겪는 문제

| 증상 | 확인할 것 |
|---|---|
| 저장한 HTML이 너무 큼 | [`uploadImage`](#이미지-업로드)를 연결했는지 확인 |
| 저장한 글에 방금 넣은 이미지가 없음 | 업로드가 끝나기 전일 수 있음. `isUploading()`으로 확인 |
| 넣은 태그나 스타일이 사라짐 | 지원하지 않거나 위험한 내용은 지워짐. `setHTML()`이 돌려주는 `removed`로 확인 |
| 저장한 글의 모양이 에디터와 다름 | [`content.css`와 `oe-content`](#저장한-글-보여주기)를 넣었는지 확인 |
| 툴바가 보이지 않음 | `toolbar: false`, `readOnly`, 또는 `toolbarCollapsible: false`로 접은 상태인지 확인 |
| 추가한 템플릿이나 서명이 다른 PC에서 보이지 않음 | 기본으로 브라우저에 저장됨. [`userTemplates`](#템플릿-저장)와 `signature`를 서버에 연결 |
| 한 PC를 여러 사람이 쓰는데 템플릿이 섞임 | `userTemplates: { key: userId }`로 나눔 |
| `글자 읽기`에서 필요한 파일을 불러오지 못했다고 나옴 | `files`에 적은 폴더에 파일을 복사했는지, `languages`에 적은 언어의 데이터가 있는지, `.mjs`를 `text/javascript`로 보내는지 확인 |
| `파일 첨부`, `받는 사람 정보`, `글자 읽기` 버튼이 없음 | [`uploadFile`](#파일-첨부), [`variables`](#메일-보내기), [`ocr`](#글자-읽기-연결)을 줬는지 확인 |
| `탭 추가` 버튼이 없음 | [`documentTabs`](#탭-추가-아이콘-넣기)를 켰는지, `toolbar`를 직접 정했으면 `'newTab'`을 넣었는지 확인 |
| 추가한 탭의 글이 저장되지 않음 | `editor.getHTML()`은 처음 글만 돌려줌. `editor.getDocumentTabs().getActive()`로 읽어 저장 |
| 저장했는데 탭의 점이 사라지지 않음 | 저장한 뒤 `markSaved(id, html)`을 불렀는지 확인 |
| 새로고침하면 추가한 탭이 사라짐 | `documentTabs: { key }`를 줬는지, 같은 `key`로 다른 창에서 먼저 열어 두지 않았는지 확인 |
| `unknown toolbar item` 오류 | `toolbar`의 도구 이름을 [옵션](#옵션)의 목록과 비교 |
