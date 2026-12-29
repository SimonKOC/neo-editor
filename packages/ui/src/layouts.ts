import type { Language } from './i18n';
import type { Template } from './templates';

/** 칸 사이를 띄우는 빈 열의 너비. 편집기가 허용하는 가장 좁은 열이다. */
const GAP = 32;
const NONE = 'border: none';
const LIGHT = `${NONE}; background-color: #f3f5f8`;
const DARK = `${NONE}; background-color: #1e4f9c; color: #ffffff; vertical-align: middle`;
const CARD = 'border: 1px solid #c9ced6';

interface Words {
  names: string[];
  title: string;
  subtitle: string;
  heading: string;
  text: string;
  menu: string;
  items: string[];
  image: string;
  footer: string;
  good: string;
  bad: string;
  figure: string;
  date: string;
  person: string;
  role: string;
  plan: string;
  price: string;
  question: string;
  notice: string;
}

/**
 * 테두리 없는 표로 만든 단 나누기. 표라서 메일과 Word에서도 나란히 보인다.
 * 너비는 비율만 뜻한다. 넣을 때 본문 너비에 맞춘다.
 */
function build(w: Words): Template[] {
  const p = (text = '', align = '') => `<p${align && ` style="text-align: ${align}"`}>${text || '<br>'}</p>`;
  const head = (tag: string, text: string, align = 'left') =>
    `<${tag} style="text-align: ${align}; margin-top: 3pt; margin-bottom: 3pt">${text}</${tag}>`;
  const cell = (widths: number[], html: string, style = NONE) =>
    `<td${widths.length > 1 ? ` colspan="${widths.length}"` : ''} colwidth="${widths.join()}" style="${style}">${html}</td>`;
  const gap = () => cell([GAP], p());
  const row = (...cells: string[]) => `<tr>${cells.join('')}</tr>`;
  const table = (...rows: string[]) => `<table><tbody>${rows.join('')}</tbody></table>`;

  const article = head('h3', w.heading) + p(w.text);
  const long = article + p() + article;
  const picture = (width = 256) => cell([width], p() + p() + p(w.image, 'center') + p() + p(), `${NONE}; background-color: #e3e8ef; vertical-align: middle`);
  const story = () => cell([352], article, `${NONE}; vertical-align: middle`);
  const cardHead = (width = 192, text = w.heading, color = '#dbe9f9') => cell([width], p(`<strong>${text}</strong>`, 'center'), `${CARD}; background-color: ${color}`);
  const card = (width: number, html: string) => cell([width], html, CARD);
  const list = `<ul>${w.items.map((item) => `<li>${p(item)}</li>`).join('')}</ul>`;
  const menu = head('h3', w.menu) + list;
  const figure = () => cell([192], p(`<strong><span style="font-size: 28pt; color: #1e4f9c">${w.figure}</span></strong>`, 'center') + p(w.heading, 'center'), LIGHT);
  const step = (n: number) => row(cell([56], p(`<strong><span style="font-size: 20pt">${n}</span></strong>`, 'center'), DARK), gap(), cell([552], article));
  const spacer = (...widths: number[]) => row(...widths.map((width) => cell([width], p())));

  const event = () => row(cell([128], p(`<strong>${w.date}</strong>`), `${LIGHT}; border-right: 3px solid #1e4f9c`), gap(), cell([480], article));
  const plan = () => cell([192], p(`<strong><span style="font-size: 20pt; color: #1e4f9c">${w.price}</span></strong>`, 'center') + p() + list, CARD);
  const wide = [192, GAP, 192, GAP, 192];
  const ask = () => row(cell([640], p(`<strong>Q. ${w.question}</strong>`), LIGHT)) + row(cell([640], p(`A. ${w.text}`)));

  const layouts = [
    table(row(cell([304], article), gap(), cell([304], article))),
    table(row(cell([192], article), gap(), cell([192], article), gap(), cell([192], article))),
    table(
      row(cell([304, GAP, 304], head('h2', w.title) + p(w.subtitle), 'border: none; border-bottom: 2px solid #1e4f9c')),
      row(cell([304], article), gap(), cell([304], article)),
    ),
    table(row(cell([176], menu, LIGHT), gap(), cell([432], long))),
    table(row(cell([432], long), gap(), cell([176], menu, LIGHT))),
    table(
      row(cell([176, GAP, 432], head('h2', w.title, 'center') + p(w.subtitle, 'center'), DARK)),
      row(cell([176], menu, LIGHT), gap(), cell([432], long)),
      row(cell([176, GAP, 432], p(w.footer, 'center'), LIGHT)),
    ),
    table(row(cardHead(), gap(), cardHead(), gap(), cardHead()), row(card(192, p(w.text)), gap(), card(192, p(w.text)), gap(), card(192, p(w.text)))),
    table(row(card(304, article), gap(), card(304, article)), spacer(304, GAP, 304), row(card(304, article), gap(), card(304, article))),
    table(row(picture(), gap(), story())) + p() + table(row(story(), gap(), picture())),
    table(row(cell([136], article), gap(), cell([136], article), gap(), cell([136], article), gap(), cell([136], article))),
    table(row(cell([128], menu, LIGHT), gap(), cell([320], long), gap(), cell([128], menu, LIGHT))),
    table(row(picture(192), gap(), picture(192), gap(), picture(192)), row(cell([192], article), gap(), cell([192], article), gap(), cell([192], article))),
    table(row(cardHead(304, w.good, '#dcf3ea'), gap(), cardHead(304, w.bad, '#fdebd9')), row(card(304, list), gap(), card(304, list))),
    table(row(figure(), gap(), figure(), gap(), figure())),
    table(
      row(cell(wide, p() + p() + p() + p(w.image, 'center') + p() + p() + p(), `${NONE}; background-color: #e3e8ef; vertical-align: middle`)),
      row(cell([192], article), gap(), cell([192], article), gap(), cell([192], article)),
    ),
    table(event(), spacer(128, GAP, 480), event(), spacer(128, GAP, 480), event()),
    table(row(picture(160), gap(), cell([448], head('h2', w.person) + p(`<span style="color: #1e4f9c">${w.role}</span>`) + p() + p(w.text), `${NONE}; vertical-align: middle`))),
    table(row(cardHead(192, w.plan), gap(), cardHead(192, w.plan), gap(), cardHead(192, w.plan)), row(plan(), gap(), plan(), gap(), plan())),
    table(ask() + ask() + ask()),
    table(row(cell([640], head('h3', w.notice) + p(w.text), `${NONE}; border-left: 2px solid #b45309; background-color: #fdf0e2`))),
    table(step(1), spacer(56, GAP, 552), step(2), spacer(56, GAP, 552), step(3)),
  ];
  // 바로 아래에 이어서 쓸 수 있게 빈 문단을 둔다.
  return layouts.map((html, i) => ({ name: w.names[i], html: html + p() }));
}

export const DEFAULT_LAYOUTS: Record<Language, readonly Template[]> = {
  ko: build({
    names: ['2단', '3단', '제목과 2단', '왼쪽 메뉴', '오른쪽 메뉴', '머리글과 바닥글', '카드 3개', '카드 4개', '이미지와 글', '4단', '양쪽 메뉴', '이미지 카드', '비교', '숫자 강조', '큰 이미지와 3단', '일정', '프로필', '요금제', '질문과 답', '강조 상자', '단계 안내'],
    title: '제목을 적으세요', subtitle: '한 줄 설명을 적으세요.', heading: '소제목', text: '이곳에 내용을 적으세요. 글이 길어지면 칸도 함께 늘어납니다.',
    menu: '메뉴', items: ['항목 1', '항목 2', '항목 3'], image: '이미지를 넣으세요', footer: '회사 이름 | 주소 | 연락처',
    good: '장점', bad: '단점', figure: '00%', date: '0월 0일', person: '이름', role: '직책 | 부서', plan: '상품 이름', price: '00,000원', question: '질문을 적으세요', notice: '꼭 확인하세요',
  }),
  en: build({
    names: ['Two columns', 'Three columns', 'Title and two columns', 'Left sidebar', 'Right sidebar', 'Header and footer', 'Three cards', 'Four cards', 'Images and text', 'Four columns', 'Two sidebars', 'Image cards', 'Comparison', 'Key figures', 'Large image and three columns', 'Schedule', 'Profile', 'Pricing', 'Questions and answers', 'Callout', 'Steps'],
    title: 'Write a title', subtitle: 'Add a one-line description.', heading: 'Heading', text: 'Write your text here. The box grows as you add more.',
    menu: 'Menu', items: ['Item 1', 'Item 2', 'Item 3'], image: 'Insert an image', footer: 'Company | Address | Contact',
    good: 'Pros', bad: 'Cons', figure: '00%', date: 'Month 00', person: 'Name', role: 'Job title | Team', plan: 'Plan name', price: '$00', question: 'Write a question', notice: 'Please note',
  }),
};
