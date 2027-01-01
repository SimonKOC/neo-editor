/**
 * [태그, 속성] 목록. 20×20 좌표에 그리고 20px로 보여준다.
 * 1px 선이 흐려지지 않도록 가로선과 세로선은 .5 좌표에 놓는다.
 */
export type Icon = readonly (readonly [string, Readonly<Record<string, string | number>>])[];
type Shape = Icon[number];

/** 바탕이 되는 모양 */
const ink = (d: string, width = 1): Shape => ['path', width === 1 ? { d } : { d, 'stroke-width': width }];
/** 이 도구가 바꾸는 부분 */
const accent = (d: string, width = 1): Shape => ['path', { d, class: 'oe-i-accent', 'stroke-width': width }];
const tint = (d: string): Shape => ['path', { d, class: 'oe-i-tint' }];
const solid = (d: string): Shape => ['path', { d, class: 'oe-i-solid' }];
const danger = (d: string, width = 1): Shape => ['path', { d, class: 'oe-i-danger', 'stroke-width': width }];
const dangerTint = (d: string): Shape => ['path', { d, class: 'oe-i-danger-tint' }];
/** 지금 고른 색을 보여주는 막대 */
const swatch: Shape = ['rect', { x: 2.5, y: 15.5, width: 15, height: 3, rx: 0.75, class: 'oe-i-swatch' }];

const box = (x: number, y: number, w: number, h: number, r = 1) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1-${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1-${r}-${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r}-${r}z`;
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`;
/** 가로와 세로를 바꿔 행 아이콘으로 열 아이콘을 만든다. */
const transpose = (icon: Icon): Icon => icon.map(([tag, attrs]) => [tag, { ...attrs, transform: 'matrix(0 1 1 0 0 0)' }]);

const LETTER = 1.4;
const TWO = 'c.2-1.1.9-1.7 2-1.7 1.2 0 2 .7 2 1.7 0 1.5-2.1 2.3-4.1 4.3h4.3';
const LIST_LINES = ink('M8.5 4.5h8M8.5 10.5h8M8.5 16.5h8');
const INDENT_LINES = ink('M3.5 4.5h13M10.5 8.5h6M10.5 12.5h6M3.5 16.5h13');
const TABLE = box(2.5, 2.5, 15, 15);
const CELL = ink(TABLE);

/** 옅게 채우고 선을 두른 모양. 새로 생기거나 없어지는 칸 */
const added = (d: string): Shape[] => [tint(d), accent(d)];
const removed = (d: string): Shape[] => [dangerTint(d), danger(d)];

const rowBefore: Icon = [ink(box(2.5, 10.5, 14, 7)), ink('M9.5 10.5v7'), ...added(box(2.5, 1.5, 14, 6)), accent('M7.5 4.5h4M9.5 2.5v4')];
const rowAfter: Icon = [ink(box(2.5, 1.5, 14, 7)), ink('M9.5 1.5v7'), ...added(box(2.5, 11.5, 14, 6)), accent('M7.5 14.5h4M9.5 12.5v4')];
const rowDelete: Icon = [
  ink('M2.5 4.5v-1a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v1M2.5 14.5v1a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1M9.5 2.5v2M9.5 14.5v2'),
  ...removed(box(2.5, 6.5, 14, 6)),
  danger('m8 8 3 3M11 8l-3 3', 1.2),
];
const mergeBase = [tint('M2.5 6.5h14v6h-14z'), ink(box(2.5, 2.5, 14, 14)), ink('M2.5 6.5h14M2.5 12.5h14M9.5 2.5v4M9.5 12.5v4')];

/** 테두리 위치 아이콘. 바꾸지 않는 선은 점선으로 보여준다. */
const borderIcon = (d: string): Icon => [
  ['path', { d: 'M3.5 3.5h12v12h-12zM9.5 3.5v12M3.5 9.5h12', 'stroke-dasharray': '0.1 2' }],
  ...(d ? [accent(d, 2)] : []),
];
const PENCIL = 'm4.5 14.5.8-3 7.5-7.5 2.2 2.2-7.5 7.5z';

export const ICONS = {
  undo: [ink('M6.5 3.5l-3 3 3 3M3.5 6.5h8a4.5 4.5 0 0 1 0 9h-4', 1.25)],
  redo: [ink('M13.5 3.5l3 3-3 3M16.5 6.5h-8a4.5 4.5 0 0 0 0 9h4', 1.25)],

  sizeUp: [ink('m2.5 16.5 4.5-12 4.5 12M4 12.5h6', LETTER), accent('m13 7.5 2.5-3 2.5 3', LETTER)],
  sizeDown: [ink('m3.5 16.5 3.5-9 3.5 9M4.7 13.5h4.6', LETTER), accent('m13 4.5 2.5 3 2.5-3', LETTER)],
  bold: [ink('M6 4h4.5a3 3 0 0 1 0 6H6zM6 10h5.5a3 3 0 0 1 0 6H6z', 2)],
  italic: [ink('M8.5 3.5h6M5.5 16.5h6M11.5 3.5l-3 13', LETTER)],
  underline: [ink('M5.5 2.5v6.5a4.5 4.5 0 0 0 9 0V2.5', LETTER), accent('M4.5 17.5h11')],
  strike: [
    ink('M14 5.8c-.6-1.5-2-2.3-4-2.3-2.4 0-4 1.2-4 3 0 .7.2 1.3.7 1.8M5.7 13.7c.5 1.8 2.1 2.8 4.3 2.8 2.5 0 4.2-1.2 4.2-3.1 0-.3 0-.6-.1-.9', LETTER),
    accent('M3.5 10.5h13'),
  ],
  superscript: [ink('m3.5 7.5 7 9M10.5 7.5l-7 9', LETTER), accent(`M13 4.2${TWO}`, 1.2)],
  subscript: [ink('m3.5 3.5 7 9M10.5 3.5l-7 9', LETTER), accent(`M13 13.2${TWO}`, 1.2)],
  color: [ink('m5.5 12.5 4.5-10 4.5 10M7 9.5h6', LETTER), swatch],
  background: [
    tint('m7.5 9-1 1v1.5l-2 2h5l1-1.5z'),
    ink('m7.5 9 5.6-6.1a1.4 1.4 0 0 1 2 0l1.5 1.5a1.4 1.4 0 0 1 0 2L10.5 12zM7.5 9l-1 1v1.5l-2 2h4.5l1.5-1.5'),
    swatch,
  ],
  copyFormat: [
    tint('M5.5 10.5h9v7h-9z'),
    ink('M8.5 6.5v-3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v3'),
    ink(box(4.5, 6.5, 11, 4)),
    accent('M5.5 10.5v7h9v-7M8.5 17.5v-3M11.5 17.5v-4'),
  ],
  clear: [
    ink('m2.5 13.5 4.5-10 2.7 6M4.2 9.5h5', LETTER),
    tint('m9.5 14 2.2-2.2 3.5 3.5-1.2 1.2h-2z'),
    accent('m9.5 14 4.5-4.5 3.5 3.5-3.5 3.5h-2zM11.7 11.8l3.5 3.5M14 16.5h3.5'),
  ],

  alignLeft: [ink('M3.5 4.5h13M3.5 8.5h8M3.5 12.5h13M3.5 16.5h8')],
  alignCenter: [ink('M3.5 4.5h13M6.5 8.5h7M3.5 12.5h13M6.5 16.5h7')],
  alignRight: [ink('M3.5 4.5h13M8.5 8.5h8M3.5 12.5h13M8.5 16.5h8')],
  alignJustify: [ink('M3.5 4.5h13M3.5 8.5h13M3.5 12.5h13M3.5 16.5h13')],
  lineHeight: [ink('M10.5 4.5h6M10.5 10.5h6M10.5 16.5h6'), accent('M5.5 3.5v14M3.5 5.5l2-2 2 2M3.5 15.5l2 2 2-2')],
  letterSpacing: [
    ink('m6.5 11.5 3.5-8 3.5 8M7.8 8.5h4.4', 1.2),
    accent('M3.5 15.5h13M5.5 13.5l-2 2 2 2M14.5 13.5l2 2-2 2'),
  ],

  bulletList: [LIST_LINES, solid(dot(4.5, 4.5, 1.5) + dot(4.5, 10.5, 1.5) + dot(4.5, 16.5, 1.5))],
  orderedList: [
    LIST_LINES,
    accent('M3.5 3l1-.5v4M3.3 9.4c.2-.6.6-.9 1.2-.9.7 0 1.2.4 1.2 1 0 .9-1.3 1.6-2.4 3h2.5M3.4 14.5h2.2L4.4 16c.9 0 1.4.5 1.4 1.2 0 .8-.6 1.3-1.3 1.3-.6 0-1-.2-1.3-.7'),
  ],
  multilevelList: [
    ink('M8.5 4.5h8M11.5 10.5h5M11.5 16.5h5'),
    accent('M3.5 3l1-.5v4M3 8.8l1-.5v4M8 8.8l1-.5v4M3 14.8l1-.5v4M7.6 15.2c.2-.6.6-.9 1.1-.9.6 0 1.1.4 1.1.9 0 .8-1.2 1.5-2.2 3h2.3'),
    solid(dot(6, 12, 0.7) + dot(6, 18, 0.7)),
  ],
  spacing: [ink('M3.5 8.5h13M3.5 11.5h9'), accent('M10 1.5v4.5M8 4l2 2 2-2M10 18.5V14M8 16l2-2 2 2')],
  template: [tint('M3.5 2.5h13v4h-13z'), ink('M3.5 2.5h13v15h-13zM3.5 6.5h13'), accent('M6 9.5h8M6 12h8M6 14.5h5')],
  trash: [ink('M3.5 5.5h13M7.5 5.5v-2h5v2M5.5 5.5l.7 11h7.6l.7-11'), danger('M8.5 8.5v5M11.5 8.5v5')],
  layout: [tint('M2.5 7.5h5v10h-5z'), ink(box(2.5, 2.5, 15, 15)), accent('M2.5 7.5h15M7.5 7.5v10')],
  versions: [ink('M4.2 6.5a7 7 0 1 1-1.1 5.5'), ink('M3.5 2.8v4h4'), accent('M10 6v4.5l3 1.8', 1.3)],
  add: [accent('M10 5v10M5 10h10', 1.3)],
  close: [ink('m6.5 6.5 7 7M13.5 6.5l-7 7', 1.3)],
  newTab: [
    ink('M1.5 4a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v2h9a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z'),
    accent('M4.6 8.3v5a1.2 1.2 0 0 0 1.2 1.2h.4M3.4 10.3h2.8M11 10.5v4M11 12.5a1.7 2 0 1 0-3.4 0a1.7 2 0 1 0 3.4 0M13 8.3v6.2M13 12.5a1.7 2 0 1 0 3.4 0a1.7 2 0 1 0-3.4 0', 1.2),
  ],
  toc: [ink('M3.5 4.5h9M6.5 8.5h6M6.5 12.5h6M3.5 16.5h9'), solid(dot(16, 4.5, 1) + dot(16, 8.5, 1) + dot(16, 12.5, 1) + dot(16, 16.5, 1))],
  footnote: [ink('M3 3.5h7M3 7.5h11M3 11.5h6'), accent('M13.2 2.700l1.6-.9v4', 1.3), accent('M3 15.500h2M7.5 15.500h9')],
  signature: [ink('M3 17.5h14'), accent('M3 13.5c2.5-1 5-6 5.2-8.5 .1-1.7-1.5-1.7-1.7 0-.3 3 .5 8 2 8 1.2 0 1.5-3.5 2.7-3.5 1 0 .5 2.5 1.6 2.5 1 0 1.2-1 2-1 .7 0 .9.5 2 .5', 1.2)],
  variable: [ink('M7.5 3.500c-2 0-2.5.8-2.5 2.500v2c0 1.2-.6 2-2 2 1.4 0 2 .8 2 2v2c0 1.7.5 2.5 2.5 2.500M12.5 3.500c2 0 2.5.8 2.5 2.500v2c0 1.2.6 2 2 2-1.4 0-2 .8-2 2v2c0 1.7-.5 2.5-2.5 2.5', 1.2), solid(dot(10, 8, 1.5) + 'M7 13.500a3 3 0 0 1 6 0z')],
  crop: [ink('M5.5 1.500v13h13'), accent('M1.5 5.500h13v13')],
  rotateLeft: [ink(box(5.5, 9.5, 9, 8)), accent('M4 6.500a7 7 0 0 1 11-1.500M4 3v3.500h3.5')],
  rotateRight: [ink(box(5.5, 9.5, 9, 8)), accent('M16 6.500a7 7 0 0 0-11-1.500M16 3v3.500h-3.5')],
  outdent: [INDENT_LINES, accent('M5.5 8.5l-2 2 2 2M3.5 10.5h4')],
  indent: [INDENT_LINES, accent('M5.5 8.5l2 2-2 2M3.5 10.5h4')],
  quote: [
    tint('M3.5 9.5h5v5h-5zM11.5 9.5h5v5h-5z'),
    ink('M3.5 9.5h5v5h-5zM3.5 9.5c0-2.4 1.2-4 3.5-4.5M11.5 9.5h5v5h-5zM11.5 9.5c0-2.4 1.2-4 3.5-4.5'),
  ],
  hr: [ink('M3.5 4.5h13M3.5 16.5h8'), accent('M3 10h14', 1.6)],

  link: [ink('M8.5 14.5h-2a4 4 0 0 1 0-8h2M11.5 6.5h2a4 4 0 0 1 0 8h-2', 1.2), accent('M6.5 10.5h7', 1.2)],
  image: [
    tint('m3 14 4.5-4.5 3.5 3.5 2-2 4.5 4v1.5h-14z'),
    ink(box(2.5, 3.5, 15, 13, 1.5)),
    accent('m3 14 4.5-4.5 3.5 3.5 2-2 4 3.6'),
    solid(dot(13, 7.2, 1.3)),
  ],
  imageBeside: [
    ink(box(1.5, 5.5, 8, 9)),
    ink('m2 13 2.5-3 2 2 1-1 1.8 2'),
    tint(box(11.5, 5.5, 7, 9)),
    accent(box(11.5, 5.5, 7, 9)),
    accent('M15 8v4M13 10h4'),
  ],
  video: [tint(box(2.5, 4.5, 15, 11, 1.5)), ink(box(2.5, 4.5, 15, 11, 1.5)), accent('m8.5 7.5 4 2.5-4 2.5z'), solid('m8.5 7.5 4 2.5-4 2.5z')],
  file: [accent('m16.8 9.3-7 7a4.4 4.4 0 0 1-6.2-6.2l7.3-7.3a2.9 2.9 0 0 1 4.1 4.1l-7.2 7.2a1.4 1.4 0 0 1-2-2l6.5-6.5', 1.2)],
  wrapNone: [ink('M2.5 2.5h15M2.5 17.5h15'), tint(box(2.5, 5.5, 15, 9)), accent(box(2.5, 5.5, 15, 9))],
  wrapLeft: [tint(box(2.5, 3.5, 7, 7)), accent(box(2.5, 3.5, 7, 7)), ink('M12.5 3.5h5M12.5 7h5M12.5 10.5h5M2.5 13.5h15M2.5 16.5h10')],
  wrapRight: [tint(box(10.5, 3.5, 7, 7)), accent(box(10.5, 3.5, 7, 7)), ink('M2.5 3.5h5M2.5 7h5M2.5 10.5h5M2.5 13.5h15M2.5 16.5h10')],
  caption: [
    tint('m4 9.5 3.5-3 3 2.5 2-1.5 4 3v1h-13z'),
    ink(box(3.5, 2.5, 13, 9)),
    ink('m4 9.5 3.5-3 3 2.5 2-1.5 3.5 2.5'),
    accent('M4.5 14.5h11M6.5 17.5h7'),
  ],
  table: [tint('M2.5 2.5h15v5h-15z'), CELL, ink('M2.5 7.5h15M2.5 12.5h15M7.5 7.5v10M12.5 7.5v10')],
  symbol: [ink('M3.5 16.5H8v-2.3C6 13.2 4.8 11.3 4.8 9A5.2 5.2 0 0 1 10 3.5 5.2 5.2 0 0 1 15.2 9c0 2.3-1.2 4.2-3.2 5.2v2.3h4.5', LETTER)],

  ocr: [
    ink('M2.5 4.5v-1a1 1 0 0 1 1-1h2M14.5 2.5h2a1 1 0 0 1 1 1v1M17.5 15.5v1a1 1 0 0 1-1 1h-2M5.5 17.5h-2a1 1 0 0 1-1-1v-1'),
    accent(`${box(1.7, 6.5, 4.4, 7, 2.1)}M12 8.3a2 1.8 0 0 0-4 .2v3a2 1.8 0 0 0 4 .2M14 13.5v-7h1.9a2 2 0 0 1 0 4H14M16 10.5l2.2 3`, 1.3),
  ],
  find: [tint(dot(8.5, 8.5, 5)), ink(dot(8.5, 8.5, 5), 1.2), accent('m12.6 12.6 4.4 4.4', 2)],
  track: [
    ink('M8.5 17.5h-4a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1h7l3 3v2M11.5 2.5v3h3M6.5 8.5h5M6.5 11.5h3'),
    tint('m9.5 17.5.7-2.7 5.3-5.3 2 2-5.3 5.3z'),
    accent('m9.5 17.5.7-2.7 5.3-5.3 2 2-5.3 5.3z'),
  ],
  comment: [
    tint('M3.5 3.5h13a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-7l-3.5 3.5v-3.5h-2.5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z'),
    ink('M3.5 3.5h13a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-7l-3.5 3.5v-3.5h-2.5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z'),
    accent('M6.5 7.5h7M6.5 10.5h4'),
  ],
  print: [
    ink('M5.5 6.5v-4h9v4M5.5 14.5h-2a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2'),
    tint('M5.5 11.5h9v6h-9z'),
    accent('M5.5 11.5h9v6h-9zM7.5 14.5h5'),
    solid(dot(14.5, 9, 0.8)),
  ],
  fullscreen: [ink('M3.5 7.5v-4h4M16.5 12.5v4h-4'), accent('M12.5 3.5h4v4M16.5 3.5l-5 5M7.5 16.5h-4v-4M3.5 16.5l5-5')],
  more: [solid(`${dot(4.5, 10, 1.5)}${dot(10, 10, 1.5)}${dot(15.5, 10, 1.5)}`)],
  fold: [ink('m5.5 12.5 4.5-4.5 4.5 4.5', 1.4)],
  source: [ink('m6.5 6.5-4 4 4 4M13.5 6.5l4 4-4 4', 1.2), accent('m11.5 4.5-3 12', 1.2)],

  rowBefore, rowAfter, rowDelete,
  colBefore: transpose(rowBefore), colAfter: transpose(rowAfter), colDelete: transpose(rowDelete),
  merge: [...mergeBase, accent('M4.5 9.5h3M6 8l1.5 1.5L6 11M14.5 9.5h-3M13 8l-1.5 1.5L13 11')],
  split: [...mergeBase, accent('M9.5 6.5v6M7.5 9.5h-3M6 8 4.5 9.5 6 11M11.5 9.5h3M13 8l1.5 1.5L13 11')],
  headerRow: [ink('M2.5 7.5v9a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-9M2.5 12.5h15M10.5 7.5v10'), ...added('M2.5 7.5v-4a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v4z')],
  tableStyle: [
    tint('M2.5 9.5h9v3h-9z'),
    ink('M7.5 16.5h-4a1 1 0 0 1-1-1v-9M2.5 9.5h9M2.5 12.5h6'),
    ...added('M2.5 5.5v-2a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v2z'),
    accent('m17.5 9.5-4.3 4.7', 1.6),
    solid('M12.6 13.8c-1.6 0-2.4 1-2.4 2.1 0 .8-.5 1.3-1.2 1.5 2.4 1.1 5.4.3 5.4-2z'),
  ],
  cellColor: [
    tint('M4.5 8.5h10l-5 5z'),
    ink('m9 3.5 5.3 5.2-4.4 4.4a1.2 1.2 0 0 1-1.7 0L4.4 9.3a1.2 1.2 0 0 1 0-1.7zM7.2 1.7 9 3.5M4.2 8.5h9.9'),
    solid('M16.4 9.6c1 1.3 1.4 2 1.4 2.6a1.4 1.4 0 0 1-2.8 0c0-.6.4-1.3 1.4-2.6z'),
    swatch,
  ],
  border: [ink('M9.5 4v11M4 9.5h11'), accent('M3 3h13v13H3z', 1.6)],
  borderAll: borderIcon('M3.5 3.5h12v12h-12zM9.5 3.5v12M3.5 9.5h12'),
  borderOuter: borderIcon('M3.5 3.5h12v12h-12z'),
  borderInner: borderIcon('M9.5 3.5v12M3.5 9.5h12'),
  borderNone: borderIcon(''),
  borderTop: borderIcon('M3.5 3.5h12'),
  borderBottom: borderIcon('M3.5 15.5h12'),
  borderLeft: borderIcon('M3.5 3.5v12'),
  borderRight: borderIcon('M15.5 3.5v12'),
  borderHorizontal: borderIcon('M3.5 9.5h12'),
  borderVertical: borderIcon('M9.5 3.5v12'),
  borderDraw: [tint(PENCIL), ink(PENCIL), accent('M3.5 17.5h13')],
  borderErase: [dangerTint('m4 11.5 3.5-3.5 5 5-2 2H7.5z'), ink('m4 11.5 7.5-7.5 5 5-6 6H7.5zM7.5 8l5 5'), danger('M3.5 17.5h13')],
  valignTop: [CELL, accent('M5.5 5.5h9M5.5 8.5h6')],
  valignMiddle: [CELL, accent('M5.5 8.5h9M5.5 11.5h6')],
  valignBottom: [CELL, accent('M5.5 11.5h9M5.5 14.5h6')],
  moveLines: [tint('M2.5 7.5h8v5h-8z'), ink('M2.5 3.5h8v13h-8zM2.5 7.5h8M2.5 12.5h8'), accent('M15 4.5v11M13 6.5l2-2 2 2M13 13.5l2 2 2-2')],
  moveUp: [accent('M10 16V4M5.5 8.5 10 4l4.5 4.5', 1.4)],
  moveDown: [accent('M10 4v12M5.5 11.5 10 16l4.5-4.5', 1.4)],
  moveLeft: [accent('M16 10H4M8.5 5.5 4 10l4.5 4.5', 1.4)],
  moveRight: [accent('M4 10h12M11.5 5.5 16 10l-4.5 4.5', 1.4)],
  distribute: [ink('M2.5 2.5h15v8h-15zM7.5 2.5v8M12.5 2.5v8'), accent('M2.5 15.5h15M4.5 13.5l-2 2 2 2M15.5 13.5l2 2-2 2')],
  distributeColumns: [ink('M2.5 4.5h15v11h-15z'), accent('M7.5 4.5v11M12.5 4.5v11')],
  distributeRows: [ink('M3.5 2.5h13v15h-13z'), accent('M3.5 7.5h13M3.5 12.5h13')],
  placeLeft: [ink('M2.5 2.5h15M2.5 17.5h15'), ...added(box(2.5, 5.5, 9, 9)), accent('M2.5 10h9')],
  placeCenter: [ink('M2.5 2.5h15M2.5 17.5h15'), ...added(box(5.5, 5.5, 9, 9)), accent('M5.5 10h9')],
  placeRight: [ink('M2.5 2.5h15M2.5 17.5h15'), ...added(box(8.5, 5.5, 9, 9)), accent('M8.5 10h9')],
  sort: [ink('M2.5 4.5h4M2.5 8.5h6M2.5 12.5h8M2.5 16.5h10'), accent('M15 3.5v11M12.5 12l2.5 2.5 2.5-2.5')],
  sortAsc: [ink('M2.5 4.5h4M2.5 8.5h6M2.5 12.5h8M2.5 16.5h10'), accent('M15 3.5v11M12.5 12l2.5 2.5 2.5-2.5')],
  sortDesc: [ink('M2.5 4.5h10M2.5 8.5h8M2.5 12.5h6M2.5 16.5h4'), accent('M15 3.5v11M12.5 12l2.5 2.5 2.5-2.5')],
  total: [accent('M14.5 6V3.5h-9l5 6.5-5 6.5h9V14', 1.4)],
  tableDelete: [
    ink('M8.5 16.5h-5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v4M2.5 7.5h14M2.5 12.5h5M7.5 7.5v9'),
    ...removed(dot(14, 14, 4)),
    danger('m12.6 12.6 2.8 2.8M15.4 12.6l-2.8 2.8', 1.2),
  ],
} satisfies Record<string, Icon>;

export function drawIcon(icon: Icon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', 'oe-icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of icon) {
    const el = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
    svg.append(el);
  }
  return svg;
}
