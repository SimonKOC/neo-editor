interface AskOptions {
  /** 처음에 눌릴 버튼. 글을 쓰는 중에 저절로 뜨는 창은 Enter로 일이 시작되지 않게 바꾼다. */
  focus?: number;
  /** 글 아래에 보여줄 것 */
  detail?: HTMLElement;
}

/** 앱 안에서 묻는 창. 고른 버튼의 번호를 돌려주고, Esc를 누르면 마지막 버튼을 고른 것으로 본다. */
export function ask(text: string, buttons: readonly string[] = ['확인'], { focus = 0, detail }: AskOptions = {}): Promise<number> {
  const dialog = document.createElement('dialog');
  const message = document.createElement('p');
  const actions = document.createElement('div');
  dialog.className = 'ask';
  message.id = 'ask-text';
  message.textContent = text;
  dialog.setAttribute('aria-labelledby', message.id);
  const before = document.activeElement;
  return new Promise((resolve) => {
    let chosen = buttons.length - 1;
    actions.append(
      ...buttons.map((label, index) => {
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label, autofocus: index === focus });
        button.onclick = () => {
          chosen = index;
          dialog.close();
        };
        return button;
      }),
    );
    dialog.onclose = () => {
      dialog.remove();
      if (before instanceof HTMLElement) before.focus();
      resolve(chosen);
    };
    dialog.append(message, ...(detail ? [detail] : []), actions);
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** 일이 끝날 때까지 편집을 막고 알리는 창. 닫는 함수를 돌려준다. */
export function showBusy(text: string): () => void {
  const dialog = document.createElement('dialog');
  const message = document.createElement('p');
  dialog.className = 'ask';
  message.textContent = text;
  message.setAttribute('role', 'status');
  dialog.oncancel = (event) => event.preventDefault();
  dialog.onkeydown = (event) => event.key === 'Escape' && event.preventDefault();
  dialog.append(message);
  document.body.append(dialog);
  dialog.showModal();
  return () => dialog.remove();
}
