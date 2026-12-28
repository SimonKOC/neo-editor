export interface SignatureOptions {
  /** 서버 등에 저장해 둔 서명의 HTML. 주면 이 브라우저에 저장한 것보다 먼저 쓴다. */
  html?: string;
  /** 사용자가 서명을 바꾸면 불린다. 지우면 빈 문자열. 주면 이 브라우저에는 저장하지 않는다. */
  onSave?: (html: string) => void;
  /** 이 브라우저에 저장할 때의 이름. 한 브라우저를 여러 사용자가 쓰면 사용자마다 다르게 준다. */
  key?: string;
}

const PREFIX = 'neo-editor-signature:';

/** 서명 하나를 기억한다. */
export class SignatureKeeper {
  private readonly key: string;
  private html: string | null;

  constructor(private readonly options: SignatureOptions = {}) {
    this.key = PREFIX + (options.key ?? 'default');
    this.html = options.html ?? null;
  }

  get(): string {
    if (this.html !== null || this.options.onSave) return this.html ?? '';
    try {
      return localStorage.getItem(this.key) ?? ''; // 다른 탭에서 바꿨을 수 있어 그때마다 읽는다
    } catch {
      return ''; // 저장소를 막아 둔 브라우저
    }
  }

  /** 이미지가 커서 저장할 수 없으면 false */
  set(html: string): boolean {
    if (this.options.onSave) {
      this.html = html;
      this.options.onSave(html);
      return true;
    }
    try {
      if (html) localStorage.setItem(this.key, html);
      else localStorage.removeItem(this.key);
      this.html = null;
      return true;
    } catch {
      return false;
    }
  }
}
