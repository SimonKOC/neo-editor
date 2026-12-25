import type { Page } from '@playwright/test';

/** 메일 호환성 확인용 문서 (doc/03-email.md) */
export function createSample(): string {
  function drawImage(): string {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 240;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#2f6fbf';
    g.fillRect(0, 0, 480, 240);
    g.fillStyle = '#ffd34d';
    g.beginPath();
    g.arc(120, 120, 70, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold 48px sans-serif';
    g.fillText('480×240', 220, 137);
    return canvas.toDataURL('image/png');
  }
  const src = drawImage();
  const cell = (text: string, width: string, extra = '', style = '') =>
    `<td colwidth="${width}" ${extra} style="${style}"><p>${text}</p></td>`;
  return `
<h1>분기 보고서 예제</h1>
<p>기본 문단입니다. <strong>굵게</strong>, <em>기울임</em>, <u>밑줄</u>, <s>취소선</s>, <span style="color: #c00000">빨간 글자</span>, <span style="background-color: #fff2a8">배경색</span>.</p>
<p><span style="font-family: Batang, serif; font-size: 20px">바탕 20px</span> <span style="font-family: Gulim, sans-serif; font-size: 13px">굴림 13px</span></p>
<p style="line-height: 2">줄간격 2.0 문단입니다. 여러 줄로 나뉘도록 조금 길게 적습니다. 메일 프로그램에서도 줄 사이가 넓게 보여야 하고, 글꼴과 크기가 편집기와 비슷해야 합니다. 이 문장은 줄바꿈을 확인하기 위한 것입니다.</p>
<p><br></p>
<h2 style="text-align: center">가운데 제목</h2>
<table><tbody>
<tr>${cell('구분', '120', 'rowspan="2"', 'background-color: #dbe9f9')}${cell('매출 (가로 병합)', '180,260', 'colspan="2"', 'background-color: #dbe9f9')}</tr>
<tr>${cell('국내', '180', '', 'background-color: #eef4fb')}${cell('해외', '260', '', 'background-color: #eef4fb')}</tr>
<tr>${cell('1분기', '120')}${cell('1,200', '180')}${cell('넓은 열에 들어가는 조금 긴 설명입니다', '260')}</tr>
<tr>${cell('합계 (가로 병합)', '120,180', 'colspan="2"')}${cell('3,400', '260')}</tr>
</tbody></table>
<p><br></p>
<img src="${src}" alt="가운데 이미지" width="240" height="120" data-align="center">
<img src="${src}" alt="오른쪽 이미지" width="120" height="60" data-align="right">
<ul><li><p>첫째 항목</p><ul><li><p>안쪽 항목</p><ol><li><p>셋째 단계</p></li></ol></li></ul></li><li><p>둘째 항목</p></li></ul>
<blockquote><p>인용문입니다.</p></blockquote>
<hr>
<p>링크: <a href="https://example.com">example.com 열기</a></p>`;
}

/** 서식, 병합된 표, 이미지가 들어 있는 문서를 연다. */
export async function openSample(page: Page): Promise<void> {
  const html = await page.evaluate(createSample);
  await page.evaluate((value) => (window as any).editor.setHTML(value), html);
}
