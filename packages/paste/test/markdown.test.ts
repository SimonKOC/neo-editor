import { expect, it } from 'vitest';
import { isMarkdown } from '../src';

it.each([
  ['제목', '## 요약\r\n\r\n내용'],
  ['제목과 목록', '# 회의록\n\n- 가\n- 나'],
  ['굵게', '이것은 **중요(필수)**합니다.'],
  ['붙여 쓴 굵게', '이것은**중요**합니다.'],
  ['표', '| 가 | 나 |\n|---|:-:|\n| 1 | 2 |'],
  ['바깥 선이 없는 표', '가 | 나\n--- | ---\n1 | 2'],
  ['코드 블록', '실행:\n```bash\nnpm i\n```'],
  ['할 일', '- [ ] 하나'],
  ['링크', '[문서](https://example.com)를 보세요'],
  ['목록과 코드', '1. `a`를 연다\n2. 저장한다'],
])('Markdown이다: %s', (_name, text) => expect(isMarkdown(text)).toBe(true));

it.each([
  ['보통 글', '안녕하세요.\n3월 2일 회의입니다.'],
  ['줄표 목록', '- 사과\n- 배'],
  ['번호 목록', '1. 하나\n2. 둘'],
  ['해시태그', '#워크숍 #안내'],
  ['셸 스크립트', '#!/bin/sh\n# 설치\nnpm i\n# 실행\nnpm start'],
  ['설정 파일', '# 서버 목록\nservers:\n  - a\n  - b'],
  ['거듭제곱', 'a = 2**3**2\nb = (x)**2 + (y)**2'],
  ['파이썬 인자', 'f(**a, **b)\nf(**a,**b)'],
  ['파일 경로', 'src/**/a/**/b.ts, **/dist/**'],
  ['주석', '/** 설명 **/\n/** 둘 */'],
  ['별표로 가린 값', '비밀번호: ******** / 010-****-1234'],
  ['메일의 인용', '> 지난 메일\n\n네, 알겠습니다.'],
  ['메일 서명', '감사합니다.\n\n---\n홍길동'],
  ['표처럼 보이는 글', '서울 | 부산\n대구 | 광주'],
])('Markdown이 아니다: %s', (_name, text) => expect(isMarkdown(text)).toBe(false));

it('긴 글도 금방 확인한다', () => {
  const start = performance.now();
  for (const part of ['**가 ', '`', '[', '[가](https://a', '[가](', '| ', '```\n', '- \n', '|-', ' ']) isMarkdown(part.repeat(20_000));
  expect(performance.now() - start).toBeLessThan(2000);
});
