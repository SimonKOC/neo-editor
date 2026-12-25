import { OfficeEditor, toEml } from '@my-editor/ui';
import { createSample } from './sample';

const editor = OfficeEditor.create('#editor');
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
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'my-editor-test.eml';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  result.replaceChildren(...mail.warnings.map(paragraph));
});

function paragraph(text: string) {
  const p = document.createElement('p');
  p.textContent = `주의: ${text}`;
  return p;
}
