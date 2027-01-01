// 사용 매뉴얼(doc/07-user-guide.md)에 넣을 화면을 찍는다. 실행: corepack pnpm guide:images
import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const OUT = fileURLToPath(new URL('../doc/images/guide/', import.meta.url));
const URL_ = 'http://127.0.0.1:5198/';
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', 'apps/demo', '--host', '127.0.0.1', '--port', '5198', '--strictPort'], { stdio: 'inherit' });
for (let i = 0; ; i++) {
  if (await fetch(URL_).then((r) => r.ok, () => false)) break;
  if (i > 60 || server.exitCode !== null) throw new Error('데모 서버를 열지 못했습니다');
  await new Promise((done) => setTimeout(done, 250));
}

/** 설명에 쓰는 풍경 그림 */
const picture = (sky, hill, front) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300"><rect width="480" height="300" fill="${sky}"/><circle cx="370" cy="80" r="34" fill="#fff" opacity=".85"/><path d="M0 220 130 90l90 90 70-60 190 150v30H0z" fill="${hill}"/><path d="M0 250q120-50 240-10t240-20v80H0z" fill="${front}"/></svg>`)}`;
const LAKE = picture('#a9d3ee', '#5d87a8', '#3f7d63');
const SUNSET = picture('#f8c79b', '#b0688a', '#5a4777');
const td = (text, width, style = '') => `<td colwidth="${width}" style="${style}"><p>${text}</p></td>`;
const HEAD = 'background-color: #dbe9f9';
const TABLE = `<table><tbody><tr>${['지점', '1월', '2월', '3월'].map((t) => td(`<strong>${t}</strong>`, 130, HEAD)).join('')}</tr>${[['서울', '120', '135', '150'], ['부산', '80', '92', '88'], ['합계', '200', '227', '238']].map((r) => `<tr>${r.map((t) => td(t, 130)).join('')}</tr>`).join('')}</tbody></table>`;
const LONG = '이번 워크숍은 호수 옆 연수원에서 1박 2일로 진행했습니다. 첫날에는 상반기 성과를 나누고 둘째 날에는 조별로 하반기 계획을 세웠습니다. 참석한 분들의 의견을 모아 다음 달까지 실행 계획을 정리할 예정입니다. ';

const browser = await chromium.launch({ channel: 'chrome' });
const open = async (options = {}) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 1.5, locale: 'ko-KR', ...options });
  // 바깥 사이트에는 연결하지 않는다.
  await page.route(/ytimg\.com/, (route) => route.fulfill({ contentType: 'image/svg+xml', body: decodeURIComponent(SUNSET.split(',')[1]) }));
  await page.goto(URL_);
  await page.addStyleTag({ content: 'header { display: none !important; } body { background: #fff !important; } main { padding: 16px !important; } #editor { margin: 0 !important; --oe-left: 0px !important; } *, *::before { transition: none !important; } .oe-content { caret-color: transparent; }' });
  return page;
};
const page = await open();
const editor = page.locator('.oe-area .oe-content');
const bar = page.locator('.oe-toolbar');
const tool = (name) => bar.getByRole('button', { name, exact: true });

async function start(html, height = 300) {
  await page.keyboard.press('Escape');
  await page.evaluate(([value, h]) => {
    window.editor.setView('edit');
    window.editor.setHeight(h);
    window.editor.setWidth(940);
    window.editor.setHTML(value);
  }, [html, height]);
}

/** 편집기와 열린 창이 모두 들어가게 찍는다. only를 주면 그 부분만 찍는다. */
async function shot(name, { only, on = page } = {}) {
  await on.waitForTimeout(150);
  const clip = await on.evaluate((selector) => {
    const all = selector ? document.querySelectorAll(selector) : document.querySelectorAll('.oe-root, .oe-panel, .oe-selection-bar');
    const boxes = [...all].map((el) => el.getBoundingClientRect()).filter((box) => box.width);
    const gap = 10;
    const x = Math.max(0, Math.min(...boxes.map((b) => b.left)) - gap);
    const y = Math.max(0, Math.min(...boxes.map((b) => b.top)) - gap);
    return { x, y, width: Math.min(innerWidth, Math.max(...boxes.map((b) => b.right)) + gap) - x, height: Math.min(innerHeight, Math.max(...boxes.map((b) => b.bottom)) + gap) - y };
  }, only);
  await on.screenshot({ path: `${OUT}${name}.png`, clip });
}

/** 번호를 붙인다. [요소, 가로 위치(0~1), 세로 위치(0~1)] */
const number = (marks, small = false) =>
  page.evaluate(([list, tiny]) => {
    document.querySelectorAll('.guide-mark').forEach((el) => el.remove());
    list.forEach(([selector, x, y], i) => {
      const target = typeof selector === 'string' ? document.querySelector(selector) : document.querySelectorAll(selector[0])[selector[1]];
      const box = target.getBoundingClientRect();
      const mark = Object.assign(document.createElement('b'), { className: 'guide-mark', textContent: String(i + 1) });
      const size = tiny ? 15 : 24;
      mark.style.cssText = `position:fixed;z-index:99999;left:${box.left + box.width * x - size / 2}px;top:${box.top + box.height * y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:#d6336c;color:#fff;font:700 ${tiny ? 10 : 13}px/${size}px 'Malgun Gothic',sans-serif;text-align:center;box-shadow:0 0 0 2px #fff`;
      document.body.append(mark);
    });
  }, [marks, small]);
const clearNumbers = () => page.evaluate(() => document.querySelectorAll('.guide-mark').forEach((el) => el.remove()));

// 화면 구성
await start(`<h2>상반기 워크숍 안내</h2><p>안녕하세요. 상반기 워크숍 일정을 알려드립니다.</p><p></p>${TABLE}<p></p>`, 330);
await editor.locator('td').nth(5).click();
await number([['.oe-toolbar > .oe-row', 0.85, 0.7], ['.oe-table-tools', 0.93, 0.5], ['.oe-content', 0.85, 0.4], ['.oe-tabs', 1.08, 0.5], ['.oe-resize-y', 0.57, 0.5], ['.oe-resize-left', 0.5, -0.45], ['.oe-count', -0.06, 0.5], ['.oe-corner > .oe-btn', 0.5, 1.4], ['.oe-fold', 0.5, 1.4]]);
await shot('01-overview');
await clearNumbers();

// 도구 이름. 아이콘 아래에 번호를 붙인다.
const spread = await page.addStyleTag({ content: '.oe-toolbar .oe-row { row-gap: 26px !important; padding-bottom: 24px !important; }' });
const names = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.oe-toolbar > .oe-row')];
  const lines = [];
  for (const row of rows) {
    const items = [...row.querySelectorAll('.oe-group > *, .oe-picker > .oe-btn')].filter((el) => !el.closest('.oe-panel') && !el.matches('.oe-picker') && el.offsetWidth);
    for (const el of items) {
      const top = Math.round(el.getBoundingClientRect().top / 20);
      const line = lines.find((l) => l.row === row && l.top === top) ?? lines[lines.push({ row, top, items: [] }) - 1];
      line.items.push(el);
    }
  }
  return lines.map((line, n) => line.items.map((el) => {
    el.dataset.guide = String(n);
    const named = el.matches('[aria-label], [title]') ? el : el.querySelector('[aria-label], [title]');
    return named?.getAttribute('aria-label') ?? named?.getAttribute('title') ?? '?';
  }));
});
for (const [n, line] of names.entries()) {
  const file = `02-toolbar-${n + 1}`;
  await number(line.map((_, i) => [[`[data-guide="${n}"]`, i], 0.5, 1.4]), true);
  await shot(file, { only: `[data-guide="${n}"], .guide-mark` });
  console.log(file, line.map((name, i) => `${i + 1} ${name}`).join(' | '));
}
await clearNumbers();
await spread.evaluate((el) => el.remove());

// 글자 선택 메뉴와 글자색
await start('<h2>상반기 워크숍 안내</h2><p>안녕하세요. 상반기 워크숍 일정을 알려드립니다.</p><p>참석 여부는 <strong>6월 20일</strong>까지 알려 주세요.</p><p>장소는 호수 연수원입니다.</p>', 220);
await editor.locator('strong').dblclick();
await page.locator('.oe-selection-bar').waitFor();
await shot('03-selection-menu');
await start('<h2>상반기 워크숍 안내</h2><p>참석 여부는 <strong>6월 20일</strong>까지 알려 주세요.</p>', 330);
await editor.locator('strong').dblclick();
await tool('글자색').click();
await shot('04-color');

// 접은 툴바의 더보기
await start('<h2>상반기 워크숍 안내</h2><p>안녕하세요. 상반기 워크숍 일정을 알려드립니다.</p><p>참석 여부는 6월 20일까지 알려 주세요.</p><p>장소는 호수 연수원입니다.</p>', 230);
await page.evaluate(() => window.editor.setToolbarCollapsed(true));
await editor.locator('p').first().click();
await tool('더보기').click();
await shot('23-more');
await page.evaluate(() => window.editor.setToolbarCollapsed(false));

// 각주
await start('<h2>상반기 매출 보고</h2><p>전체 매출은 지난해보다 12% 늘었습니다.<sup data-footnote="1월부터 6월까지의 매출이며, 반품은 뺐습니다."></sup> 온라인 매출<sup data-footnote="자사 쇼핑몰과 오픈마켓을 더한 값입니다."></sup>이 가장 크게 늘었습니다.</p>', 330);
await editor.locator('sup').first().click();
await page.locator('.oe-comment-card').waitFor();
await shot('38-footnote');

// 문단 간격, 다단계 번호, 템플릿, 목차, 서명
await start('<h2>상반기 워크숍 안내</h2><p>안녕하세요. 상반기 워크숍 일정을 알려드립니다.</p><p style="margin-top: 6pt; margin-bottom: 12pt">참석 여부는 6월 20일까지 알려 주세요.</p><p>장소는 호수 연수원입니다.</p>', 230);
await editor.locator('p').nth(1).click();
await tool('문단 간격').click();
await shot('26-spacing');
await start('<ol data-numbering="multi"><li><p>준비</p><ol data-numbering="multi"><li><p>장소 예약</p><ol data-numbering="multi"><li><p>연수원</p></li><li><p>식당</p></li></ol></li><li><p>참석 확인</p></li></ol></li><li><p>진행</p></li></ol>', 190);
await shot('27-multilevel');
await start('<p></p>', 420);
await tool('템플릿').click();
await shot('28-template');
await start('<h1 style="text-align: center">견적서</h1><p>아래와 같이 견적을 드립니다.</p><p></p>' + TABLE + '<p></p><p>유효 기간: 견적일로부터 30일</p>', 480);
await tool('템플릿').click();
await page.getByRole('textbox', { name: '템플릿 이름' }).fill('견적서');
await tool('템플릿 추가').click();
await page.locator('.oe-notice button').last().click(); // 알림을 닫으면 창도 닫힌다
await tool('템플릿').click();
await shot('33-template-mine');
await start('<p></p>', 560);
{
  const paper = await browser.newPage({ viewport: { width: 700, height: 300 } });
  await paper.setContent('<body style="margin:32px;background:#fff;font:26px/1.7 \'Malgun Gothic\'">회의 결과를 알려 드립니다.<br>다음 회의는 12월 29일입니다.<br>장소는 본사 회의실입니다.');
  const buffer = await paper.screenshot();
  await paper.close();
  await tool('글자 읽기 (OCR)').click();
  await page.locator('.oe-ocr input[type="file"]').setInputFiles({ name: '회의.png', mimeType: 'image/png', buffer });
  await page.waitForFunction(() => document.querySelector('.oe-ocr textarea').value, null, { timeout: 60_000 });
  await shot('35-ocr');
}
await start('<p></p>', 480);
await tool('레이아웃').click();
await shot('32-layout');
{
  const draft = (day, place) => `<h2>상반기 워크숍 안내</h2><p>참석 여부는 6월 ${day}일까지 알려 주세요.</p><p>${place}</p>${TABLE}`;
  await start(draft(20, '장소는 추후 알려드립니다.'), 560);
  await page.evaluate(() => window.editor.saveVersion('팀장 검토본'));
  await start(draft(25, '준비물은 편한 옷과 운동화입니다.').replace('227', '231'), 560);
  await tool('이전 버전').click();
  await page.frameLocator('.oe-versions iframe').locator('ins').first().waitFor();
  await shot('36-versions');
}
await start('<h2>워크숍 안내</h2><p>참석 여부를 알려 주세요.</p>', 200);
await tool('탭 추가').click();
await page.evaluate(() => {
  const tabs = window.editor.getDocumentTabs();
  tabs.rename('main', '공지문');
  tabs.rename(tabs.getActive().id, '견적서');
});
await page.keyboard.type('요청하신 견적을 보내드립니다.');
await page.mouse.move(500, 700);
await page.waitForTimeout(400); // 글자 수를 셀 때까지 기다린다
await shot('37-tabs');
await page.evaluate(() => {
  const tabs = window.editor.getDocumentTabs();
  tabs.close(tabs.getActive().id);
});
await start('<nav data-toc></nav><h1>워크숍 안내</h1><p>일정을 알려드립니다.</p><h2>일정</h2><p>6월 27일과 28일</p><h2>준비물</h2><p>편한 옷</p>', 400);
await shot('29-toc');
await start('<p>확인 부탁드립니다.</p><p></p><p><strong>김하늘</strong> 드림</p><p><span style="color: #5c6370">호수상사 영업팀</span></p>', 330);
await page.evaluate(() => {
  const { core } = window.editor;
  const { doc } = core.engine.state;
  core.engine.chain().focus().setTextSelection({ from: doc.child(0).nodeSize + doc.child(1).nodeSize + 1, to: doc.content.size - 1 }).run();
});
await tool('서명').click();
await shot('30-signature');
await page.keyboard.press('Escape');

// 표
await start('<p></p>', 300);
await tool('표 넣기').click();
await page.getByRole('button', { name: '4행 3열 표 넣기' }).hover();
await shot('05-table-insert');
await start(`${TABLE}<p></p>`, 220);
const cell = (n) => editor.locator('td').nth(n);
const drag = async (from, to) => {
  const [a, b] = [await cell(from).boundingBox(), await cell(to).boundingBox()];
  await page.mouse.move(a.x + 60, a.y + 18);
  await page.mouse.down();
  await page.mouse.move(b.x + 60, b.y + 18, { steps: 6 });
  await page.mouse.up();
};
await drag(5, 7);
await number([[['.oe-area .oe-content td', 5], 0.5, 0.5], [['.oe-area .oe-content td', 7], 0.5, 0.5], ['.oe-table-tools [aria-label="셀 병합"]', 0.5, 1.15]]);
await shot('06-table-merge');
await clearNumbers();
await cell(5).click();
await tool('셀 분할').click();
await shot('22-table-split');
await page.keyboard.press('Escape');
await cell(4).click();
await tool('행·열 옮기기').click();
await shot('24-table-move');
await page.keyboard.press('Escape');
await page.evaluate((html) => window.editor.setHTML(html), TABLE.replace(/<tr>(?!.*<tr>).*?<\/tr>/, ''));
await drag(5, 11);
await tool('합계와 평균').click();
await shot('25-table-total');
await page.keyboard.press('Escape');
await page.evaluate((html) => window.editor.setHTML(html), TABLE);
await cell(5).click();
await tool('표 스타일').click();
await shot('07-table-style');
await page.keyboard.press('Escape');
await drag(4, 11);
await tool('테두리').click();
await shot('08-table-border');
await page.keyboard.press('Escape');
await start(`${TABLE}<p></p>`, 220);
await cell(5).click();
await tool('테두리').click();
await tool('2px').click();
await tool('선 그리기').click();
{
  const [a, b] = [await cell(5).boundingBox(), await cell(13).boundingBox()];
  await page.mouse.move(a.x + 70, a.y + 4);
  await page.mouse.down();
  await page.mouse.move(b.x + 70, b.y + b.height - 6, { steps: 6 });
  await shot('34-draw-line');
  await page.mouse.up();
}
await page.keyboard.press('Escape');
await tool('테두리').click();
await tool('1px').click();
await page.keyboard.press('Escape');

// 이미지
const img = editor.locator('img[src]').first();
await start(`<p>숙소 앞 호수입니다.</p><img src="${LAKE}" width="240" height="150"><p>아침에 산책하기 좋습니다.</p>`, 330);
await img.click();
await shot('09-image-menu');
await start(`<p>숙소 앞 호수입니다.</p><img src="${LAKE}" width="320" height="200"><p></p>`, 330);
await img.click();
await page.getByRole('button', { name: '자르기' }).click();
await shot('31-image-crop');
await page.keyboard.press('Escape');
await start(`<img src="${LAKE}" width="240" height="150" data-align="wrap-left"><p>${LONG.repeat(3)}</p>`, 230);
await shot('10-image-wrap');
await start(`<img src="${LAKE}" width="240" height="150">`, 260);
await img.click();
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tool('이미지 나란히 넣기').click()]);
const png = await page.evaluate(async (src) => {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: 480, height: 300 });
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1];
}, SUNSET);
await chooser.setFiles({ name: '노을.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
await editor.locator('img[src]').nth(1).waitFor();
await page.waitForFunction(() => !window.editor.isUploading());
await page.evaluate(() => document.activeElement.blur());
await shot('11-image-beside');

// 동영상과 첨부 파일
await start('<p>지난 워크숍 영상입니다.</p>', 240);
await editor.locator('p').click();
await tool('동영상 넣기').click();
await page.getByLabel('동영상 주소').fill('https://youtu.be/abcDEF12345');
await shot('12-video-insert');
await start('<p>신청서를 내려받아 작성해 주세요.</p><p><a href="/files/form" download="참가 신청서.docx" data-attachment="24576">참가 신청서.docx (24KB)</a></p>', 120);
await shot('13-attachment');

// 찾기, 변경 추적, 댓글
await start('<p>워크숍 일정을 알려드립니다. 워크숍 장소는 호수 연수원입니다.</p><p>워크숍 참석 여부를 알려 주세요.</p>', 140);
await editor.locator('p').first().click();
await page.keyboard.press('Control+f');
await page.getByLabel('찾을 내용').fill('워크숍');
await page.getByLabel('바꿀 내용').fill('연수');
await shot('14-find');
await page.keyboard.press('Escape');
await start('<p>참석 여부는 6월 20일까지 알려 주세요.</p><p>장소는 호수 연수원입니다.</p>', 330);
await page.evaluate(() => {
  const { core } = window.editor;
  core.setTracking(true);
  const text = core.engine.state.doc.textContent;
  const at = text.indexOf('20일') + 1;
  core.engine.chain().setTextSelection({ from: at, to: at + 2 }).insertContent('25').run();
});
await page.evaluate(() => document.activeElement.blur());
await shot('15-track-text', { only: '.oe-area .oe-content p' });
await tool('변경 추적').click();
await shot('16-track-list');
await page.keyboard.press('Escape');
await page.evaluate(() => { const { core } = window.editor; core.acceptChange(); core.setTracking(false); });
await start('<p>참석 여부는 <strong>6월 20일</strong>까지 알려 주세요.</p><p>장소는 호수 연수원입니다.</p>', 260);
await page.evaluate(() => {
  const { core } = window.editor;
  const from = core.engine.state.doc.textContent.indexOf('6월') + 1;
  core.engine.commands.setTextSelection({ from, to: from + '6월 20일'.length });
  core.options.author = '김하늘';
  const id = core.addComment('하루만 더 늦출 수 있을까요?');
  core.options.author = '박바다';
  core.replyComment(id, '네, 21일로 바꾸겠습니다.');
  core.engine.commands.setTextSelection(1); // 선택 메뉴가 아래 문단을 가리지 않게 한다
});
await editor.locator('p').last().click();
await page.locator('[data-comment]').first().click();
await page.locator('.oe-comment-card').waitFor();
await shot('17-comment');

// 미리보기와 어두운 화면
await start(`<h2>상반기 워크숍 안내</h2><p>안녕하세요. 상반기 워크숍 일정을 알려드립니다.</p>${TABLE}<p></p>`, 260);
await page.getByRole('tab', { name: '미리보기' }).click();
await page.waitForTimeout(400);
await shot('18-preview');
await page.getByRole('tab', { name: '편집' }).click();
await page.evaluate(() => window.editor.setTheme('dark'));
await shot('19-dark');

// 디자인. 개발자용 매뉴얼에 쓴다
const DESIGNS = fileURLToPath(new URL('../doc/images/design/', import.meta.url));
await mkdir(DESIGNS, { recursive: true });
await page.evaluate(() => window.editor.setTheme('light'));
await editor.locator('td').nth(5).click();
for (const design of ['modern', 'classic', 'minimal', 'raised', 'simple', 'soft', 'navy', 'aurora', 'paper', 'bold']) {
  await page.evaluate((name) => window.editor.setDesign(name), design);
  await shot(`../design/${design}`);
}

// 색 직접 지정
await page.evaluate(() => {
  window.editor.setDesign('modern');
  window.editor.setColors({ accent: '#0f766e', toolbar: '#0f4c47', border: '#0f4c47' });
  window.editor.setRadius(4);
});
await shot('../design/colors');
await page.evaluate(() => {
  window.editor.setColors();
  window.editor.setRadius();
});

// 휴대폰
const phone = await open({ viewport: { width: 380, height: 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
await phone.evaluate((html) => { window.editor.setHeight(280); window.editor.setHTML(html); }, `<h2>상반기 워크숍 안내</h2><p>${LONG}</p><p></p>`);
await shot('20-mobile', { on: phone });
await phone.locator('.oe-fold').tap();
await shot('21-mobile-folded', { on: phone });

await browser.close();
server.kill();
