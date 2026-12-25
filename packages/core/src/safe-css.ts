/**
 * 공동 편집이나 JSON으로 들어온 값은 HTML 필터를 거치지 않는다.
 * 화면에 그리기 직전에 다른 스타일이나 외부 주소를 끼워 넣을 수 없는 값인지 확인한다.
 */
export function safeCss(value: unknown): value is string {
  return typeof value === 'string' && value.length < 200 && !/[;{}\\<>]|url\s*\(|expression|\/\*/i.test(value);
}
