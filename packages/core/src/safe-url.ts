/** http(s)나 도메인 없는 주소면 그대로, 아니면(javascript:, data: 등) 빈 문자열을 돌려준다. */
export function safeUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  // 브라우저는 주소 속의 공백과 제어 문자를 빼고 읽으므로 빼고 확인한다.
  const url = value.trim();
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(url.replace(/[\x00-\x20]/g, ''))?.[1].toLowerCase();
  return !scheme || scheme === 'http' || scheme === 'https' ? url : '';
}
