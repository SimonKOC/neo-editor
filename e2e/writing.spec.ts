import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDemo } from './demo';

const tool = (page: Page, name: string) => page.locator('.oe-toolbar').getByRole('button', { name, exact: true });
const body = (page: Page) => page.locator('.oe-area .oe-content');
const html = (page: Page) => page.evaluate(() => (window as any).editor.getHTML() as string);
const set = (page: Page, content: string) => page.evaluate((value) => (window as any).editor.setHTML(value), content);
const shot = async (page: Page, name: string) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const axe = async (page: Page, area: string) => {
  const { violations } = await new AxeBuilder({ page }).include(area).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
};
/** 왼쪽 위만 빨간 가로 200, 세로 100 그림 */
const picture = (page: Page) =>
  page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 200, height: 100 });
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#00f';
    context.fillRect(0, 0, 200, 100);
    context.fillStyle = '#f00';
    context.fillRect(0, 0, 100, 50);
    (window as any).editor.setHTML(`<p>앞</p><img src="${canvas.toDataURL()}" width="200" height="100"><p>뒤</p>`);
  });
const image = (page: Page) => body(page).locator('img');
/** 화면의 그림에서 0~1 위치의 색 */
const pixel = (page: Page, x: number, y: number) =>
  image(page).evaluate(async (img: HTMLImageElement, [x, y]) => {
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
    const context = canvas.getContext('2d')!;
    context.drawImage(img, 0, 0);
    const [r, , b] = context.getImageData(x * canvas.width, y * canvas.height, 1, 1).data;
    return r > b ? 'red' : 'blue';
  }, [x, y] as const);
const size = (page: Page) => image(page).evaluate((img: HTMLImageElement) => [img.offsetWidth, img.offsetHeight]);

test.beforeEach(({ page }) => openDemo(page));

test('템플릿을 견본을 보고 골라 넣고, 실행 취소한다', async ({ page }) => {
  await set(page, '');
  await tool(page, '템플릿').click();
  await expect(page.locator('.oe-template-list:not(.oe-template-mine) .oe-thumb')).toHaveCount(5);
  await shot(page, 'template');
  await axe(page, '.oe-templates');
  await tool(page, '회의록').click();
  await expect(body(page).locator('h1')).toHaveText('회의록');
  await expect(body(page).locator('> :first-child')).toHaveJSProperty('tagName', 'H1');
  await expect(body(page).locator('table')).toHaveCount(2);
  // 처음부터 채울 수 있게 커서를 맨 앞에 둔다
  await expect(body(page).locator('h1')).toBeInViewport();
  expect(await page.evaluate(() => (window as any).editor.core.engine.state.selection.from)).toBe(1);
  await shot(page, 'template-in');
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => (window as any).editor.isEmpty())).toBe(true);
});

test('쓴 글을 이름을 정해 템플릿으로 추가하고, 다른 글에 넣고, 삭제한다', async ({ page }) => {
  await set(page, '');
  await tool(page, '템플릿').click();
  const name = page.getByRole('textbox', { name: '템플릿 이름' });
  await expect(name).toBeDisabled(); // 쓴 글이 없다
  await page.keyboard.press('Escape');

  const title = '우리 견적서';
  const written = '<h2>견적서</h2><p>금액: <strong>10,000원</strong></p>';
  await set(page, written);
  await tool(page, '템플릿').click();
  const add = tool(page, '템플릿 추가');
  await add.click();
  await expect(page.locator('.oe-templates [role=alert]')).toHaveText('템플릿 이름을 적으세요.');
  await name.fill('회의록');
  await add.click();
  await expect(page.locator('.oe-templates [role=alert]')).toHaveText('같은 이름의 템플릿이 있습니다.');
  await name.fill(title);
  await name.press('Enter');
  await expect(page.locator('.oe-notice')).toContainText(title);
  await expect(tool(page, title)).toBeVisible();
  await expect(name).toHaveValue('');
  expect(await html(page)).toBe(written); // 쓰던 글은 그대로다
  await axe(page, '.oe-templates');
  await shot(page, 'template-mine');

  // 새로 열어도 남아 있고, 넣을 수 있다
  await openDemo(page);
  await set(page, '');
  await tool(page, '템플릿').click();
  await tool(page, title).click();
  expect(await html(page)).toBe(written);

  // 한 번 묻고 지운다. 카드의 나머지 부분을 눌러도 본문에 들어가지 않는다
  await tool(page, '템플릿').click();
  await tool(page, `${title} 삭제`).click();
  await axe(page, '.oe-templates');
  await shot(page, 'template-delete');
  await tool(page, '취소').click();
  await expect(tool(page, title)).toBeVisible();
  await tool(page, `${title} 삭제`).click();
  await tool(page, '삭제').click();
  await expect(tool(page, title)).toHaveCount(0);
  await expect(name).toBeVisible();
  expect(await html(page)).toBe(written);
  await openDemo(page);
  await tool(page, '템플릿').click();
  await expect(tool(page, '회의록')).toBeVisible();
  await expect(tool(page, title)).toHaveCount(0);
});

test('템플릿을 저장하지 못하면 이유를 보여주고 적은 이름을 남긴다', async ({ page }) => {
  await set(page, '<p>글</p>');
  // 저장 공간을 다 채운다
  await page.evaluate(() => {
    for (let size = 4_000_000; size >= 1; size = Math.floor(size / 2)) {
      try {
        for (let i = 0; ; i++) localStorage.setItem(`fill-${size}-${i}`, 'x'.repeat(size));
      } catch {
        // 더 작은 값으로 채운다
      }
    }
  });
  await tool(page, '템플릿').click();
  await page.getByRole('textbox', { name: '템플릿 이름' }).fill('견적');
  await tool(page, '템플릿 추가').click();
  await expect(page.locator('.oe-templates [role=alert]')).toContainText('저장 공간이 모자랍니다');
  await expect(page.getByRole('textbox', { name: '템플릿 이름' })).toHaveValue('견적');
  await expect(tool(page, '템플릿 추가')).toBeEnabled();
});

test('레이아웃을 모두 본문 너비에 맞춰 넣고, 저장했다 열어도 같다', async ({ page }) => {
  await set(page, '');
  await tool(page, '레이아웃').click();
  const cards = page.locator('.oe-layouts:not([hidden]) .oe-template');
  await expect(cards).toHaveCount(21);
  await shot(page, 'layout');
  await axe(page, '.oe-layouts');
  await page.keyboard.press('Escape');
  for (let i = 0; i < 21; i++) {
    await set(page, '');
    await tool(page, '레이아웃').click();
    await cards.nth(i).click();
    await expect(cards.nth(i)).toBeHidden();
    const gaps = await body(page).evaluate((el) => {
      const { paddingLeft, paddingRight } = getComputedStyle(el);
      const width = el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      return [...el.querySelectorAll('table')].map((table) => width - table.getBoundingClientRect().width);
    });
    expect(gaps.length).toBeGreaterThan(0);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(8);
    }
    await shot(page, `layout-${i + 1}`);
    const saved = await html(page);
    await set(page, saved);
    expect(await html(page)).toBe(saved);
  }
  // 테두리 없는 칸은 마우스를 올렸을 때만 자리가 보인다
  await set(page, '');
  await tool(page, '레이아웃').click();
  await tool(page, '2단').click();
  const cell = body(page).locator('td').first();
  const outline = () => cell.evaluate((el) => getComputedStyle(el).outlineStyle);
  await page.mouse.move(0, 0);
  expect(await outline()).toBe('none');
  await cell.hover();
  expect(await outline()).toBe('dashed');
  // 표 안에서 또 넣으면 표 아래에 들어간다
  await cell.click();
  await tool(page, '레이아웃').click();
  await tool(page, '3단').click();
  await expect(body(page).locator('table')).toHaveCount(2);
  await expect(body(page).locator('td table')).toHaveCount(0);
});

test('이미지를 돌리고, 실행 취소하면 돌아온다', async ({ page }) => {
  await picture(page);
  await image(page).click();
  await page.getByRole('button', { name: '오른쪽으로 돌리기' }).click();
  await expect.poll(() => size(page)).toEqual([100, 200]);
  expect([await pixel(page, 0.75, 0.25), await pixel(page, 0.25, 0.25), await pixel(page, 0.75, 0.75)]).toEqual(['red', 'blue', 'blue']);
  expect(await image(page).getAttribute('src')).not.toMatch(/^data:/); // 서버에 올린 주소다
  await page.getByRole('button', { name: '왼쪽으로 돌리기' }).click();
  await expect.poll(() => size(page)).toEqual([200, 100]);
  expect(await pixel(page, 0.25, 0.25)).toBe('red');
  await page.keyboard.press('Control+z');
  await expect.poll(() => size(page)).toEqual([100, 200]);
});

test('이미지를 끌어서 자른다', async ({ page }) => {
  await picture(page);
  await image(page).click();
  await shot(page, 'image-tools');
  const crop = page.getByRole('button', { name: '자르기' });
  await crop.click();
  await expect(page.locator('.oe-crop-box')).toBeFocused();
  await axe(page, '.oe-crop');
  const box = (await image(page).boundingBox())!;
  const drag = async (handle: string, x: number, y: number) => {
    const from = (await page.locator(`.oe-crop-${handle}`).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + x, box.y + y, { steps: 4 });
    await page.mouse.up();
  };
  await drag('nw', -30, -30); // 그림 밖으로 끌면 끝에서 멈춘다
  await drag('se', 100, 50);
  await shot(page, 'image-crop');
  await page.locator('.oe-crop').getByRole('button', { name: '적용' }).click();
  await expect(page.locator('.oe-crop')).toHaveCount(0);
  await expect.poll(async () => (await size(page)).map((v) => Math.round(v / 5) * 5)).toEqual([100, 50]);
  expect([await pixel(page, 0.1, 0.1), await pixel(page, 0.9, 0.9)]).toEqual(['red', 'red']);
});

test('자르기를 Esc로 그만두고, 다른 사이트가 막은 이미지는 안내한다', async ({ page }) => {
  await picture(page);
  const before = await html(page);
  await image(page).click();
  await page.getByRole('button', { name: '자르기' }).click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Escape');
  await expect(page.locator('.oe-crop')).toHaveCount(0);
  expect(await html(page)).toBe(before);

  await page.route('https://blocked.test/**', (route) => route.fulfill({ headers: { 'access-control-allow-origin': 'https://other.test' }, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60"/></svg>' }));
  await set(page, '<img src="https://blocked.test/a.svg" width="80" height="60"><p></p>');
  await image(page).click();
  await page.getByRole('button', { name: '오른쪽으로 돌리기' }).click();
  await expect(page.locator('.oe-notice')).toContainText('자르거나 돌릴 수 없습니다');
  await expect(image(page)).toHaveAttribute('src', 'https://blocked.test/a.svg');
});

test('문단 간격을 정한다', async ({ page }) => {
  await set(page, '<p>가</p><p>나</p>');
  await body(page).locator('p').first().click();
  await tool(page, '문단 간격').click();
  await page.getByLabel('위 (pt)').fill('6');
  await page.getByLabel('아래 (pt)').fill('12');
  await shot(page, 'spacing');
  await axe(page, '.oe-spacing');
  await page.keyboard.press('Enter');
  await expect(body(page).locator('p').first()).toHaveCSS('margin-bottom', '16px');
  await tool(page, '문단 간격').click();
  await expect(page.getByLabel('위 (pt)')).toHaveValue('6');
  await tool(page, '기본 간격').click();
  expect(await html(page)).toBe('<p>가</p><p>나</p>');
});

test('다단계 번호를 매기고 Tab으로 단계를 내린다', async ({ page }) => {
  await set(page, '<p>가</p>');
  await body(page).locator('p').click();
  await tool(page, '다단계 번호').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('나');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('다');
  await expect(tool(page, '다단계 번호')).toHaveAttribute('aria-pressed', 'true');
  await expect(tool(page, '번호 목록')).toHaveAttribute('aria-pressed', 'false');
  await shot(page, 'multilevel');
  await expect(body(page).locator('ol ol ol')).toHaveCSS('counter-reset', /oe-n 0/);
  const mail = await page.evaluate(() => (window as any).editor.exportEmail());
  expect(mail.text.split('\n').map((line: string) => line.trim().replace(/\s+/g, ' '))).toEqual(['1. 가', '1.1. 나', '1.1.1. 다', '']);
  await tool(page, '번호 목록').click(); // 보통 번호로 돌아간다
  expect(await html(page)).not.toContain('data-numbering');
  await expect(body(page).locator('ol ol ol')).toHaveCount(1);
});

test('서명을 저장해 다른 글에 넣고, 새로 열어도 남는다', async ({ page }) => {
  await set(page, '<p>본문</p>');
  await tool(page, '서명').click();
  await expect(tool(page, '서명 넣기')).toBeDisabled();
  await axe(page, '.oe-signature');
  await expect(tool(page, '저장한 서명 지우기')).toBeHidden();
  await page.keyboard.press('Escape');
  await set(page, '<p><strong>김하늘</strong></p><p>영업팀</p>');
  await body(page).click();
  await page.keyboard.press('Control+a');
  await tool(page, '서명').click();
  await tool(page, '선택한 내용을 서명으로 저장').click();
  await expect(page.locator('.oe-notice')).toContainText('서명을 저장했습니다');
  await openDemo(page);
  await set(page, '<p>안녕하세요</p><p></p>');
  await body(page).locator('p').last().click();
  await tool(page, '서명').click();
  await shot(page, 'signature');
  await tool(page, '서명 넣기').click();
  expect(await html(page)).toBe('<p>안녕하세요</p><p><strong>김하늘</strong></p><p>영업팀</p>');
  await tool(page, '서명').click();
  await tool(page, '저장한 서명 지우기').click();
  await tool(page, '서명').click();
  await expect(tool(page, '서명 넣기')).toBeDisabled();
});

test('받는 사람 정보를 넣고 사람마다 바꿔 보낸다', async ({ page }) => {
  await set(page, '<p>님께</p>');
  await body(page).locator('p').click();
  await page.waitForTimeout(250); // 엔진은 포커스를 받고 200ms 안에 맨 앞으로 간 커서를 브라우저의 오류로 보고 되돌린다
  await page.keyboard.press('Home');
  await tool(page, '받는 사람 정보').click();
  await axe(page, '.oe-list:not([hidden])');
  await tool(page, '이름').click();
  await expect(body(page).locator('.oe-variable')).toHaveText('{이름}');
  await shot(page, 'variable');
  const texts = await page.evaluate(() => Promise.all(['김하늘', '이바다'].map(async (이름) => (await (window as any).editor.exportEmail({ variables: { 이름 } })).text)));
  expect(texts).toEqual(['김하늘님께\n', '이바다님께\n']);
});

test('목차를 넣고, 누르면 그 제목으로 간다', async ({ page }) => {
  await set(page, `<p></p><h1>첫 장</h1>${'<p>글</p>'.repeat(40)}<h2>안쪽</h2><p>끝</p>`);
  await body(page).locator('p').first().click();
  await tool(page, '목차').click();
  const toc = body(page).locator('nav');
  await expect(toc.locator('a')).toHaveText(['첫 장', '안쪽']);
  await body(page).locator('h1').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' 시작');
  await expect(toc.locator('a')).toHaveText(['첫 장 시작', '안쪽']);
  await shot(page, 'toc');
  await toc.getByText('안쪽').click();
  await expect(body(page).locator('h2')).toBeInViewport();
  await page.keyboard.type('X');
  await expect(body(page).locator('h2')).toHaveText('X안쪽');
  await page.getByRole('tab', { name: '미리보기' }).click();
  const preview = page.frameLocator('.oe-preview');
  await preview.locator('nav a').last().click();
  await expect(preview.locator('h2')).toBeInViewport();
  expect(page.context().pages()).toHaveLength(1);
});

test('변경을 추적하는 중에 돌린 이미지는 취소하면 돌아온다', async ({ page }) => {
  await picture(page);
  const before = await html(page);
  await page.evaluate(() => (window as any).editor.core.setTracking(true));
  await image(page).click();
  await page.getByRole('button', { name: '오른쪽으로 돌리기' }).click();
  await expect.poll(async () => (await html(page)).includes('data:image')).toBe(true); // 원래 이미지를 기억한다
  await page.waitForFunction(() => !(window as any).editor.isUploading());
  const both = await page.evaluate(() => ['accept', 'reject'].map((changes) => (window as any).editor.getHTML({ changes })));
  expect(both[0]).toContain('width="100" height="200"');
  expect(both[1]).toBe(before);
});

test('나란히 놓은 이미지는 칸 너비를 지키며 돌리고, 돌리는 동안 앞에 글을 써도 그 이미지를 바꾼다', async ({ page }) => {
  await picture(page);
  await image(page).click();
  const src = (await image(page).getAttribute('src'))!;
  await page.evaluate((s) => (window as any).editor.setHTML(`<p>앞</p><table><tbody><tr><td colwidth="217" style="border: none"><img src="${s}" width="200" height="100"></td><td colwidth="217" style="border: none"><img src="${s}" width="200" height="100"></td></tr></tbody></table><p></p>`), src);
  await image(page).nth(1).click();
  const cells = () => body(page).locator('td').evaluateAll((all) => all.map((el) => (el as HTMLElement).offsetWidth));
  const before = await cells();
  await page.evaluate(() => {
    const { core } = (window as any).editor;
    void core.rotateImage('left');
    core.engine.view.dispatch(core.engine.state.tr.insertText('먼저 쓴 글 ', 1));
  });
  await expect.poll(() => image(page).evaluateAll((all) => all.map((el) => (el as HTMLElement).offsetHeight))).toEqual([100, 400]);
  expect((await cells()).map((w, i) => Math.abs(w - before[i]) <= 1)).toEqual([true, true]);
  await expect(body(page).locator('p').first()).toHaveText('먼저 쓴 글 앞');
});

test('템플릿 목록이 늦게 와도 그사이 추가한 템플릿이 사라지지 않는다', async ({ page }) => {
  await page.evaluate(() => {
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'slow';
    let items = [{ name: '전부터', html: '<p>1</p>' }];
    let wait = 800;
    (window as any).editor.constructor.create(host, {
      content: '<p>새 글</p>',
      userTemplates: {
        load: () => {
          const found = [...items];
          const delay = wait;
          wait = 50;
          return new Promise((resolve) => setTimeout(() => resolve(found), delay));
        },
        add: async (item: any) => void (items = [item, ...items]),
        remove: async () => {},
      },
    });
  });
  const slow = page.locator('#slow');
  await slow.getByRole('button', { name: '템플릿', exact: true }).click();
  await slow.getByLabel('템플릿 이름').fill('방금');
  await slow.getByRole('button', { name: '템플릿 추가' }).click();
  await expect(slow.locator('.oe-template-mine .oe-template')).toHaveCount(2);
  await page.waitForTimeout(900);
  await expect(slow.locator('.oe-template-mine .oe-template')).toHaveCount(2);
});
