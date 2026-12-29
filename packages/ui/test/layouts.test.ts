import { EditorCore } from '@neo-editor/core';
import { exportDocx, importDocx } from '@neo-editor/docx';
import { toEmail } from '@neo-editor/email';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUTS } from '../src/layouts';

Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;
/** 행마다 칸의 글과 합친 칸 수 */
const shape = (html: string) =>
  [...parse(html).querySelectorAll('table')].map((table) => [...table.rows].map((row) => [...row.cells].map((cell) => `${cell.colSpan}:${cell.textContent!.replace(/\s/g, '')}`)));

it('언어마다 이름이 다른 레이아웃이 열다섯 개다', () => {
  for (const layouts of Object.values(DEFAULT_LAYOUTS)) expect(new Set(layouts.map(({ name }) => name)).size).toBe(15);
});

describe.each(DEFAULT_LAYOUTS.ko.map(({ name, html }) => ({ name, html })))('$name', ({ html }) => {
  it('저장, 메일, Word에서 칸이 그대로다', async () => {
    const editor = new EditorCore(document.body.appendChild(document.createElement('div')), { content: '' });
    editor.insertLayout(html);
    const saved = editor.getHTML();
    editor.destroy();
    expect(shape(saved)).toEqual(shape(html));
    const mail = (await toEmail(saved)).html;
    expect(shape(mail)).toEqual(shape(html));
    // 띄우는 열에 선이 생기지 않는다
    for (const cell of parse(mail).querySelectorAll('td')) if (!cell.textContent!.trim()) expect(cell.getAttribute('style')).not.toContain('solid');
    expect(shape((await importDocx(await exportDocx(saved))).html)).toEqual(shape(html));
  });
});
