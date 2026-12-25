import { exportDocx, importDocx } from '@neo-editor/docx';
import { NeoEditor, toEml } from '@neo-editor/ui';

const LOST = { images: '그림', shapes: '도형', notes: '각주', equations: '수식' };
const editor = NeoEditor.create('#editor', {
  toolbar: [...NeoEditor.defaultToolbar, '|', 'custom:openDocx', 'custom:saveDocx'],
  characterCount: true,
  autosave: { key: 'demo' },
  trackChanges: { author: '데모 사용자' },
  customTools: {
    openDocx: {
      label: 'Word 열기',
      icon: '<svg viewBox="0 0 24 24"><path d="M14 3v5h5M6 3h8l5 5v13H6z"/><path d="M12.5 18v-6M10 14.5l2.5-2.5 2.5 2.5"/></svg>',
      run: () => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.docx' });
        input.onchange = async () => {
          try {
            const { html, lost } = await importDocx(input.files![0]);
            editor.setHTML(html);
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
      icon: '<svg viewBox="0 0 24 24"><path d="M14 3v5h5M6 3h8l5 5v13H6z"/><path d="M12.5 12v6M10 15.5l2.5 2.5 2.5-2.5"/></svg>',
      run: async () => save(await exportDocx(editor.getHTML({ changes: 'accept' })), 'neo-editor.docx'),
    },
  },
});
const result = document.querySelector<HTMLElement>('#result')!;
Object.assign(window, { editor, toEml });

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
