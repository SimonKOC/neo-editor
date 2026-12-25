const ko = {
  toolbar: '편집 도구', editorArea: '본문 편집', htmlSource: 'HTML 소스', close: '닫기',
  undo: '실행 취소 (Ctrl+Z)', redo: '다시 실행 (Ctrl+Y)',
  block: '문단 종류', paragraph: '본문', heading: '제목 {0}',
  font: '글꼴', defaultFont: '기본 글꼴', size: '글자 크기', defaultSize: '크기',
  bold: '굵게 (Ctrl+B)', italic: '기울임 (Ctrl+I)', underline: '밑줄 (Ctrl+U)', strike: '취소선', superscript: '위 첨자', subscript: '아래 첨자', letter: '가',
  color: '글자색', background: '글자 배경색', backgroundLabel: '배경색', clear: '서식 지우기',
  alignLeft: '왼쪽 정렬', alignCenter: '가운데 정렬', alignRight: '오른쪽 정렬', alignJustify: '양쪽 정렬',
  left: '왼쪽', center: '가운데', right: '오른쪽', justify: '양쪽',
  lineHeight: '줄간격', letterSpacing: '자간', fullscreen: '전체 화면', fullscreenLabel: '전체 화면', characters: '글자 수 {0} (공백 제외 {1})',
  bulletList: '글머리 목록', bulletLabel: '• 목록', orderedList: '번호 목록', orderedLabel: '1. 목록',
  indent: '들여쓰기 (Ctrl+])', indentLabel: '들여쓰기', outdent: '내어쓰기 (Ctrl+[)', outdentLabel: '내어쓰기',
  quote: '인용', hr: '구분선',
  link: '링크', linkPrompt: '링크 주소 (비우면 링크 해제)', image: '이미지 넣기', imageLabel: '이미지',
  table: '표 넣기', tableLabel: '표', tablePick: '표 크기 선택', tableSize: '{0}행 × {1}열', tableInsert: '{0}행 {1}열 표 넣기',
  source: 'HTML 소스 보기',
  rowBefore: '위에 행', rowAfter: '아래에 행', rowDelete: '행 삭제',
  colBefore: '왼쪽에 열', colAfter: '오른쪽에 열', colDelete: '열 삭제',
  merge: '셀 병합', split: '셀 분할', headerRow: '제목 행', cellColor: '셀 배경', tableDelete: '표 삭제',
  border: '테두리', borderAll: '모든 테두리', borderOuter: '바깥쪽', borderInner: '안쪽', borderNone: '테두리 없음',
  borderColor: '선 색', borderWidth: '선 두께', borderStyle: '선 모양', solid: '실선', dashed: '파선', dotted: '점선',
  valign: '세로 정렬', valignTop: '위쪽 맞춤', valignMiddle: '가운데 맞춤', valignBottom: '아래쪽 맞춤',
  symbol: '특수문자', symbolGeneral: '일반', symbolMath: '수학·단위', symbolNumber: '번호', symbolArrow: '화살표·선', symbolEmoji: '이모지',
  find: '찾기/바꾸기 (Ctrl+F)', findLabel: '찾기', findText: '찾을 내용', replaceText: '바꿀 내용', matchCase: '대소문자 구분',
  findPrev: '이전', findNext: '다음', replace: '바꾸기', replaceAll: '모두 바꾸기', noMatch: '결과 없음', replaced: '{0}개를 바꿨습니다',
  print: '인쇄 / PDF로 저장', printLabel: '인쇄',
  track: '변경 추적', trackTitle: '변경 추적', trackOn: '변경 내용 추적하기', accept: '적용', reject: '취소', acceptAll: '모두 적용', rejectAll: '모두 취소',
  changeInsert: '추가', changeDelete: '삭제', changeFormat: '서식', noChanges: '변경 내용이 없습니다',
  lostImages: '그림 {0}개는 붙여넣을 수 없었습니다. 그림만 따로 복사하거나 이미지 버튼으로 넣어 주세요.',
  removed: '지원하지 않는 항목을 정리했습니다: {0}',
  'unsupported-image': '지원하지 않는 이미지 형식입니다: {0}',
};

export type Messages = typeof ko;

const en: Messages = {
  toolbar: 'Editing tools', editorArea: 'Document body', htmlSource: 'HTML code', close: 'Close',
  undo: 'Undo (Ctrl+Z)', redo: 'Redo (Ctrl+Y)',
  block: 'Paragraph style', paragraph: 'Body', heading: 'Heading {0}',
  font: 'Font', defaultFont: 'Default font', size: 'Font size', defaultSize: 'Size',
  bold: 'Bold (Ctrl+B)', italic: 'Italic (Ctrl+I)', underline: 'Underline (Ctrl+U)', strike: 'Strikethrough', superscript: 'Superscript', subscript: 'Subscript', letter: 'A',
  color: 'Text color', background: 'Highlight color', backgroundLabel: 'Highlight', clear: 'Clear formatting',
  alignLeft: 'Align left', alignCenter: 'Align center', alignRight: 'Align right', alignJustify: 'Justify',
  left: 'Left', center: 'Center', right: 'Right', justify: 'Justify',
  lineHeight: 'Line spacing', letterSpacing: 'Letter spacing', fullscreen: 'Full screen', fullscreenLabel: 'Full screen', characters: '{0} characters ({1} without spaces)',
  bulletList: 'Bulleted list', bulletLabel: '• List', orderedList: 'Numbered list', orderedLabel: '1. List',
  indent: 'Increase indent (Ctrl+])', indentLabel: 'Indent', outdent: 'Decrease indent (Ctrl+[)', outdentLabel: 'Outdent',
  quote: 'Quote', hr: 'Divider',
  link: 'Link', linkPrompt: 'Link address (leave empty to remove)', image: 'Insert image', imageLabel: 'Image',
  table: 'Insert table', tableLabel: 'Table', tablePick: 'Choose a size', tableSize: '{0} × {1}', tableInsert: 'Insert {0} by {1} table',
  source: 'View HTML source',
  rowBefore: 'Row above', rowAfter: 'Row below', rowDelete: 'Delete row',
  colBefore: 'Column left', colAfter: 'Column right', colDelete: 'Delete column',
  merge: 'Merge cells', split: 'Split cell', headerRow: 'Header row', cellColor: 'Cell color', tableDelete: 'Delete table',
  border: 'Borders', borderAll: 'All borders', borderOuter: 'Outside', borderInner: 'Inside', borderNone: 'No borders',
  borderColor: 'Line color', borderWidth: 'Line width', borderStyle: 'Line style', solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted',
  valign: 'Vertical alignment', valignTop: 'Align top', valignMiddle: 'Align middle', valignBottom: 'Align bottom',
  symbol: 'Symbols', symbolGeneral: 'General', symbolMath: 'Math and units', symbolNumber: 'Numbers', symbolArrow: 'Arrows and lines', symbolEmoji: 'Emoji',
  find: 'Find and replace (Ctrl+F)', findLabel: 'Find', findText: 'Find', replaceText: 'Replace with', matchCase: 'Match case',
  findPrev: 'Previous', findNext: 'Next', replace: 'Replace', replaceAll: 'Replace all', noMatch: 'No results', replaced: '{0} replaced',
  print: 'Print / Save as PDF', printLabel: 'Print',
  track: 'Changes', trackTitle: 'Track Changes', trackOn: 'Track changes', accept: 'Accept', reject: 'Reject', acceptAll: 'Accept all', rejectAll: 'Reject all',
  changeInsert: 'Added', changeDelete: 'Deleted', changeFormat: 'Formatted', noChanges: 'No changes',
  lostImages: '{0} image(s) could not be pasted. Copy each image by itself or use the Image button.',
  removed: 'Unsupported content was removed: {0}',
  'unsupported-image': 'Unsupported image format: {0}',
};

export type Language = 'ko' | 'en';
export const MESSAGES: Record<Language, Messages> = { ko, en };

export function format(template: string, ...values: (string | number)[]): string {
  return template.replace(/\{(\d)\}/g, (_all, i) => String(values[Number(i)] ?? ''));
}
