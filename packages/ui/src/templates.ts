import type { Language } from './i18n';

export interface Template {
  name: string;
  /** 본문에 넣을 HTML */
  html: string;
}

const HEAD = 'background-color: #dbe9f9';
const p = (text = '') => `<p>${text || '<br>'}</p>`;
const h1 = (text: string) => `<h1 style="text-align: center">${text}</h1>`;
const h2 = (text: string) => `<h2>${text}</h2>`;
const list = (tag: 'ul' | 'ol', items: string[]) => `<${tag}>${items.map((item) => `<li>${p(item)}</li>`).join('')}</${tag}>`;
const cell = (text: string, width: number, head: boolean) => `<${head ? 'th' : 'td'} colwidth="${width}"${head ? ` style="${HEAD}"` : ''}>${p(text)}</${head ? 'th' : 'td'}>`;
/** 첫 행이 제목인 표 */
const grid = (widths: number[], head: string[], rows: number) =>
  `<table><tbody><tr>${head.map((text, i) => cell(text, widths[i], true)).join('')}</tr>${`<tr>${widths.map((width) => cell('', width, false)).join('')}</tr>`.repeat(rows)}</tbody></table>`;
/** 이름과 값이 번갈아 나오는 표 */
const form = (rows: string[][]) =>
  `<table><tbody>${rows.map((row) => `<tr>${row.map((name) => cell(name, 100, true) + (row.length > 1 ? cell('', 220, false) : cell('', 540, false).replace('<td', '<td colspan="3"').replace('colwidth="540"', 'colwidth="220,100,220"'))).join('')}</tr>`).join('')}</tbody></table>`;

const ko: Template[] = [
  { name: '회의록', html: h1('회의록') + form([['일시', '장소'], ['참석자'], ['안건']]) + h2('논의 내용') + list('ol', ['', '']) + h2('결정 사항') + list('ul', ['', '']) + h2('할 일') + grid([340, 150, 150], ['내용', '담당', '기한'], 3) + p() },
  { name: '주간 보고', html: h1('주간 업무 보고') + form([['작성자', '기간']]) + h2('이번 주 한 일') + grid([400, 120, 120], ['업무', '상태', '진행률'], 3) + h2('다음 주 할 일') + list('ul', ['', '']) + h2('이슈와 요청') + list('ul', ['']) + p() },
  { name: '공지', html: h1('제목을 적으세요') + p('안녕하세요.') + p('아래와 같이 안내드립니다.') + p() + form([['일시', '장소'], ['대상'], ['내용']]) + h2('유의 사항') + list('ul', ['', '']) + p('문의: 담당자 이름, 연락처') },
  { name: '기안서', html: h1('기안서') + form([['기안자', '부서'], ['기안일', '시행일'], ['제목']]) + h2('1. 목적') + p() + h2('2. 내용') + p() + h2('3. 예산') + grid([260, 100, 130, 150], ['항목', '수량', '금액', '비고'], 3) + h2('4. 기대 효과') + p() },
  { name: '업무 메일', html: p('안녕하세요, 담당자님.') + p('회사 이름의 이름입니다.') + p() + p('다름이 아니라 아래 내용을 요청드리고자 합니다.') + p() + list('ul', ['요청 내용', '희망 기한']) + p() + p('검토 후 회신 부탁드립니다. 감사합니다.') },
];
const en: Template[] = [
  { name: 'Meeting notes', html: h1('Meeting notes') + form([['Date', 'Place'], ['Attendees'], ['Agenda']]) + h2('Discussion') + list('ol', ['', '']) + h2('Decisions') + list('ul', ['', '']) + h2('Action items') + grid([340, 150, 150], ['Task', 'Owner', 'Due'], 3) + p() },
  { name: 'Weekly report', html: h1('Weekly report') + form([['Author', 'Period']]) + h2('Done this week') + grid([400, 120, 120], ['Task', 'Status', 'Progress'], 3) + h2('Next week') + list('ul', ['', '']) + h2('Issues and requests') + list('ul', ['']) + p() },
  { name: 'Notice', html: h1('Write a title') + p('Hello,') + p('Please note the following.') + p() + form([['Date', 'Place'], ['For'], ['Details']]) + h2('Please remember') + list('ul', ['', '']) + p('Contact: name and phone number') },
  { name: 'Proposal', html: h1('Proposal') + form([['Author', 'Team'], ['Date', 'Start date'], ['Title']]) + h2('1. Purpose') + p() + h2('2. Details') + p() + h2('3. Budget') + grid([260, 100, 130, 150], ['Item', 'Quantity', 'Cost', 'Notes'], 3) + h2('4. Expected results') + p() },
  { name: 'Work email', html: p('Hello,') + p('This is Name from Company.') + p() + p('I am writing to ask for the following.') + p() + list('ul', ['What you need', 'When you need it']) + p() + p('Thank you, and I look forward to your reply.') },
];

export const DEFAULT_TEMPLATES: Record<Language, readonly Template[]> = { ko, en };
