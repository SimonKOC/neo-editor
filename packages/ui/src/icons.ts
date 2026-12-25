import {
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, Baseline, Bold, CodeXml, FilePenLine,
  Grid2x2, Grid2x2X, Highlighter, Image, Italic, Link, List, ListIndentDecrease, ListIndentIncrease, ListOrdered, Maximize, Minus, Omega,
  PaintBucket, Paintbrush, Printer, Redo2, RemoveFormatting, Search, Strikethrough, Subscript, Superscript, Table, TableCellsMerge, TableCellsSplit,
  TextAlignCenter, TextAlignEnd, TextAlignJustify, TextAlignStart, TextQuote, Underline, Undo2,
} from 'lucide';

/** [태그, 속성] 목록. 24×24 좌표에 선으로 그린다. */
export type Icon = readonly (readonly [string, Readonly<Record<string, string | number | undefined>>])[];

const path = (...lines: string[]): Icon => lines.map((d) => ['path', { d }] as const);
const PLUS_TOP = 'M12 2v6M9 5h6';
const CROSS = 'm9 9 6 6M15 9l-6 6';
/** 행/열 추가와 삭제는 어느 쪽에 생기는지 보이도록 직접 그린다. */
const rowBefore = path('M4 12h16v9H4z', 'M12 12v9', PLUS_TOP);
const colBefore = path('M12 4v16h9V4z', 'M12 12h9', 'M2 12h6M5 9v6');

export const ICONS = {
  undo: Undo2, redo: Redo2,
  bold: Bold, italic: Italic, underline: Underline, strike: Strikethrough, superscript: Superscript, subscript: Subscript,
  color: Baseline, background: Highlighter, clear: RemoveFormatting, copyFormat: Paintbrush,
  caption: path('M4 3h16v11H4z', 'm7 11 3.5-4 2.5 3 1.5-1.5L17 11', 'M5 18h14M8 21.5h8'),
  alignLeft: TextAlignStart, alignCenter: TextAlignCenter, alignRight: TextAlignEnd, alignJustify: TextAlignJustify,
  lineHeight: path('M11 6h10M11 12h10M11 18h10', 'M5 4v16M2.5 6.5 5 4l2.5 2.5M2.5 17.5 5 20l2.5-2.5'),
  letterSpacing: path('m7 13 5-10 5 10M9 9.5h6', 'M3 19h18M5.5 16.5 3 19l2.5 2.5M18.5 16.5 21 19l-2.5 2.5'),
  bulletList: List, orderedList: ListOrdered, outdent: ListIndentDecrease, indent: ListIndentIncrease,
  quote: TextQuote, hr: Minus, link: Link, image: Image, table: Table, symbol: Omega,
  find: Search, track: FilePenLine, print: Printer, fullscreen: Maximize, source: CodeXml,
  rowBefore,
  rowAfter: path('M4 3h16v9H4z', 'M12 3v9', 'M12 16v6M9 19h6'),
  rowDelete: path('M3 7h18v10H3z', CROSS),
  colBefore,
  colAfter: path('M3 4v16h9V4z', 'M3 12h9', 'M16 12h6M19 9v6'),
  colDelete: path('M7 3h10v18H7z', CROSS),
  merge: TableCellsMerge, split: TableCellsSplit,
  headerRow: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['path', { d: 'M3 3h18v6H3z', fill: 'currentColor' }], ['path', { d: 'M3 15h18M12 9v12' }]],
  tableStyle: [['path', { d: 'M3 4h18v5H3z', fill: 'currentColor', 'fill-opacity': 0.35 }], ['path', { d: 'M3 4h18v16H3zM3 9h18M3 14.5h18M10 9v11' }]],
  cellColor: PaintBucket, border: Grid2x2, tableDelete: Grid2x2X,
  valignTop: AlignVerticalJustifyStart, valignMiddle: AlignVerticalJustifyCenter, valignBottom: AlignVerticalJustifyEnd,
} satisfies Record<string, Icon>;

export function drawIcon(icon: Icon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'oe-icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of icon) {
    const el = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs)) if (value !== undefined) el.setAttribute(name, String(value));
    svg.append(el);
  }
  return svg;
}
