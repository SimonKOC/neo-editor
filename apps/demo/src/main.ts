import { exportDocx, importDocx } from '@neo-editor/docx';
import { importMarkdown } from '@neo-editor/markdown';
import { createOcr } from '@neo-editor/ocr';
import { NeoEditor, toEml, type Design, type EditorColors } from '@neo-editor/ui';

const LOST = { images: '그림', shapes: '도형', notes: '각주', equations: '수식', diagrams: '도표' };
/** 문서 앞에 표시를 붙인 아이콘. 화살표는 열기는 위, 저장은 아래 */
const fileIcon = (color: string, mark: string, arrow: string) =>
  `<svg viewBox="0 0 20 20"><path d="M6.5 4.5v-1a1 1 0 0 1 1-1h6l4 4v3M13.5 2.5v4h4"/><rect x="1.5" y="6.5" width="11" height="10" rx="1.5" fill="${color}" stroke="none"/><path stroke="#fff" stroke-width="1.3" d="${mark}"/><path class="oe-i-accent" stroke-width="1.2" d="${arrow}"/></svg>`;
const editor = NeoEditor.create('#editor', {
  // 너비 1000에서 두 줄에 들어가도록 이전 버전을 자리가 남는 첫 줄로 옮긴다.
  toolbar: ['undo', 'redo', 'versions', ...NeoEditor.defaultToolbar.slice(2).filter((item) => item !== 'versions'), '|', 'custom:openFile', 'custom:saveDocx'],
  characterCount: true,
  uploadImage: '/api/images', // vite.config.ts가 받아 서버 폴더에 저장한다
  uploadFile: '/api/files',
  ocr: createOcr({ files: '/ocr' }), // vite.config.ts가 패키지의 파일을 보여준다
  pasteMarkdown: importMarkdown,
  autosave: { key: 'demo' },
  versions: { key: 'demo' }, // 저장할 때마다 saveVersion()으로 남긴다
  documentTabs: { key: 'demo' }, // 탭 추가 버튼으로 다른 글을 함께 연다
  author: '데모 사용자',
  variables: ['이름', '회사', '직책'],
  theme: 'auto',
  customTools: {
    openFile: {
      label: '파일 열기',
      icon: fileIcon('#4b5563', 'M4 9.5h6M4 11.5h6M4 13.5h4', 'M16 17.5v-6M13.9 13.6l2.1-2.1 2.1 2.1'),
      run: (editor) => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.docx,.md,.markdown' });
        input.onchange = async () => {
          const file = input.files![0];
          try {
            const { html, lost } = await (/\.(md|markdown)$/i.test(file.name) ? importMarkdown(file) : importDocx(file));
            editor.setHTML(html);
            void editor.uploadEmbeddedImages(); // 파일 속 그림도 서버에 저장한다
            const names = Object.entries(lost).map(([kind, count]) => `${LOST[kind as keyof typeof LOST]} ${count}개`);
            result.replaceChildren(...(names.length ? [paragraph(`옮기지 못한 항목이 있습니다. ${names.join(', ')}`)] : []));
          } catch (error) {
            result.textContent = `오류: ${(error as Error).message}`;
          }
        };
        input.click();
      },
    },
    saveDocx: {
      label: 'Word 저장',
      icon: fileIcon('#2b5fb8', 'm3.8 9 1.6 5L7 9.6 8.6 14l1.6-5', 'M16 11.5v6M13.9 15.4l2.1 2.1 2.1-2.1'),
      run: async (editor) => save(await exportDocx(editor.getHTML({ changes: 'accept' })), 'neo-editor.docx'),
    },
  },
});
const result = document.querySelector<HTMLElement>('#result')!;
Object.assign(window, { editor, toEml });

const design = document.querySelector<HTMLSelectElement>('#design')!;
const applyDesign = () => editor.setDesign(design.value as Design);
design.addEventListener('change', applyDesign);
applyDesign(); // 새로고침하면 브라우저가 고른 값을 기억하기도 한다

// 색과 모서리. 건드린 것만 바꾸고 나머지는 디자인을 따른다.
let colors: EditorColors = {};
document.querySelector('#toolbar-color')!.addEventListener('input', (event) => {
  const { value } = event.target as HTMLInputElement;
  editor.setColors((colors = { ...colors, toolbar: value, footer: value }));
});
document.querySelector('#accent-color')!.addEventListener('input', (event) => {
  editor.setColors((colors = { ...colors, accent: (event.target as HTMLInputElement).value }));
});
document.querySelector('#radius')!.addEventListener('input', (event) => editor.setRadius(Number((event.target as HTMLInputElement).value)));
document.querySelector('#reset')!.addEventListener('click', () => {
  editor.setColors((colors = {}));
  editor.setRadius();
  for (const input of document.querySelectorAll<HTMLInputElement>('header input')) input.value = input.defaultValue;
});

document.querySelector<HTMLButtonElement>('#save')!.addEventListener('click', async () => {
  // 보고 있는 탭을 저장한다. 탭을 쓰지 않으면 처음에 만든 editor다.
  const tabs = editor.getDocumentTabs()!;
  const { id, editor: current } = tabs.getActive();
  if (current.isUploading() || !(await current.uploadEmbeddedImages())) {
    result.textContent = '아직 올리지 못한 이미지가 있습니다. 잠시 뒤에 다시 저장해 주세요.';
    return;
  }
  result.textContent = '';

  // 1. 편집한 본문을 변수에 담는다.
  const contents: string = current.getHTML();
  tabs.markSaved(id, contents); // 탭에서 저장하지 않았다는 점을 없앤다

  void current.saveVersion().catch(console.error); // 이전 버전에서 비교하고 되돌릴 수 있게 남긴다

  // 2. 팝업 페이지(saved.html)가 window.opener.savedContents로 읽을 수 있게 둔다. 실제 서비스에서는 여기서 contents를 서버로 보낸다.
  Object.assign(window, { savedContents: contents });

  // 3. 팝업 페이지를 연다. 이미 열려 있으면 그 창을 다시 불러온다.
  const popup = window.open('saved.html', 'saved', 'width=800,height=600');
  if (popup) popup.focus();
  else result.textContent = '브라우저가 팝업을 막았습니다. 이 사이트의 팝업을 허용해 주세요.';
});

function save(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function paragraph(text: string) {
  const p = document.createElement('p');
  p.textContent = `주의: ${text}`;
  return p;
}
