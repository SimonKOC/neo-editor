import { expect, test } from '@playwright/test';

const PAYLOADS = [
  '<img src=x onerror=PWN()>',
  '<svg><script>PWN()</script></svg>',
  '<svg onload=PWN()>',
  '<svg><animate onbegin=PWN() attributeName=x dur=1s>',
  '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=PWN()&gt;">',
  '<noscript><p title="</noscript><img src=x onerror=PWN()>">',
  '<form><math><mtext></form><form><mglyph><style></math><img src onerror=PWN()>',
  '<iframe srcdoc="<script>parent.PWN()</script>"></iframe>',
  '<iframe src="javascript:parent.PWN()"></iframe>',
  '<object data="javascript:PWN()"></object><embed src="javascript:PWN()">',
  '<details open ontoggle=PWN()>x</details>',
  '<input autofocus onfocus=PWN()>',
  '<a href="javascript:PWN()">click</a>',
  '<a href="java\nscript:PWN()">click</a>',
  '<a href="&#106;avascript:PWN()">click</a>',
  '<a href="data:text/html,<script>PWN()</script>">click</a>',
  '<a href="vbscript:PWN()">click</a>',
  '<base href="https://evil.example/">',
  '<meta http-equiv="refresh" content="0;url=https://evil.example/">',
  '<link rel=stylesheet href="https://evil.example/x.css">',
  '<template><img src=x onerror=PWN()></template>',
  '<p style="line-height: 1;position:fixed;inset:0;background:url(https://evil.example/)">x</p>',
  `<p style='line-height: "a;position:fixed"'>x</p>`,
  `<table><tr><td style='background-color: "a;position:fixed"'>x</td></tr></table>`,
  `<table><tr><td bgcolor="red;position:fixed;background:url(//evil.example)">x</td></tr></table>`,
  `<span style="font-family: x&quot;;position:fixed;a:&quot;">x</span>`,
];

test('불러오기, 소스, 붙여넣기 어디로도 스크립트가 실행되거나 남지 않는다', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => r.url().includes('evil.example') && requests.push(r.url()));
  await page.goto('/');
  const results = await page.evaluate(async (payloads) => {
    const w = window as any;
    let ran = 0;
    w.PWN = () => ran++;
    const out: { payload: string; how: string; html: string; ran: number }[] = [];
    for (const payload of payloads) {
      for (const how of ['set', 'replace', 'paste']) {
        ran = 0;
        w.editor.setHTML('');
        if (how === 'set') w.editor.setHTML(payload);
        else if (how === 'replace') w.editor.core.replaceHTML(payload);
        else {
          const data = new DataTransfer();
          data.setData('text/html', payload);
          document.querySelector('.oe-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
        }
        for (const a of document.querySelectorAll<HTMLElement>('.oe-content a')) a.click();
        await new Promise((r) => setTimeout(r, 15));
        out.push({ payload, how, html: w.editor.getHTML(), ran });
      }
    }
    return out;
  }, PAYLOADS);
  for (const { payload, how, html, ran } of results) {
    const label = `${how}: ${payload}`;
    expect(ran, label).toBe(0);
    const bad = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return [...doc.body.querySelectorAll<HTMLElement>('*')].flatMap((el) => [
        ...(/^(script|iframe|object|embed|style|link|meta|base|form|input|svg|math|template)$/i.test(el.tagName) ? [el.tagName] : []),
        ...[...el.attributes].filter((a) => /^on/i.test(a.name)).map((a) => a.name),
        ...(el.style.position || el.style.backgroundImage.includes('url') ? [el.getAttribute('style')!] : []),
        ...(el instanceof HTMLAnchorElement && !/^(https?|mailto|tel):$/.test(el.protocol) ? [el.outerHTML] : []),
      ]);
    }, html);
    expect(bad, label).toEqual([]);
  }
  expect(requests).toEqual([]);
});
