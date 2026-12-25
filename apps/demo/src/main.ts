import { exportDocx, importDocx } from '@my-editor/docx';
import { OfficeEditor, toEml } from '@my-editor/ui';
import { createSample } from './sample';

const LOST = { images: '그림', shapes: '도형', notes: '각주', equations: '수식' };
const editor = OfficeEditor.create('#editor', {
  toolbar: [...OfficeEditor.defaultToolbar, '|', 'custom:openDocx', 'custom:saveDocx'],
  characterCount: true,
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
      run: async () => save(await exportDocx(editor.getHTML({ changes: 'accept' })), 'my-editor.docx'),
    },
  },
});
const result = document.querySelector<HTMLElement>('#result')!;
Object.assign(window, { editor, toEml });

const click = (id: string, run: () => unknown) => {
  document.getElementById(id)!.onclick = async () => {
    try {
      await run();
    } catch (error) {
      result.textContent = `오류: ${error instanceof Error ? error.message : error}`;
    }
  };
};

click('sample', () => editor.setHTML(createSample()));

click('preview', async () => {
  const mail = await editor.exportEmail();
  const frame = document.createElement('iframe');
  frame.title = '메일 미리보기';
  frame.setAttribute('sandbox', '');
  // 브라우저에는 첨부가 없으므로 미리보기에서만 CID를 이미지로 되돌린다.
  frame.srcdoc = mail.attachments.reduce(
    (html, a) => html.replaceAll(`cid:${a.cid}`, `data:${a.contentType};base64,${a.content}`),
    mail.html,
  );
  result.replaceChildren(...mail.warnings.map(paragraph), frame);
});

click('eml', async () => {
  const mail = await editor.exportEmail();
  const blob = new Blob([toEml(mail, { subject: 'my-editor 메일 확인', draft: true })], { type: 'message/rfc822' });
  save(blob, 'my-editor-test.eml');
  result.replaceChildren(...mail.warnings.map(paragraph));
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
