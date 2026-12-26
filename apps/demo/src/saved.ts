// 이 페이지를 연 창(index.html)이 담아 둔 본문을 읽는다.
const contents: string | undefined = window.opener?.savedContents;

document.querySelector('#contents')!.textContent =
  contents === undefined ? '편집 화면에서 저장 버튼을 눌러 주세요.' : contents || '(내용 없음)';
document.querySelector<HTMLButtonElement>('#close')!.addEventListener('click', () => window.close());

export {};
