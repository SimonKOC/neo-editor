import { Fragment, type Node, type Schema } from '@tiptap/pm/model';
import { NodeSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { BORDER, MIN } from './table-width';

/** 셀의 좌우 여백 */
export const PADDING = 16;
const NONE = { top: 'none', right: 'none', bottom: 'none', left: 'none' };

export interface ImageAttrs {
  src: string;
  alt: string;
  width: number | null;
  height: number | null;
}
interface Size {
  width: number;
  height: number;
}

/** 이미지가 나란히 놓인 줄(테두리 없는 한 행짜리 표) 안에 있으면 그 표와 칸 번호 */
export function imageRowAt(doc: Node, at: number): { pos: number; node: Node; index: number } | null {
  const $at = doc.resolve(at);
  if ($at.depth < 3 || $at.parent.type.name !== 'tableCell' || $at.index() !== 0) return null;
  const node = $at.node(-2);
  if (node.type.name !== 'table' || node.childCount !== 1) return null;
  const isPicture = (cell: Node) =>
    cell.firstChild?.type.name === 'image' && !!cell.attrs.borders && Object.values(cell.attrs.borders).every((line) => line === 'none');
  return node.firstChild!.children.every(isPicture) ? { pos: $at.before(-2), node, index: $at.index(-1) } : null;
}

/**
 * at에 있는 이미지 옆에 다른 이미지를 놓는다. 저장, 메일, Word, 변경 추적에서 따로 처리하지 않도록 테두리 없는 표를 쓴다.
 * 모두 같은 높이로 맞추고, 원래보다 키우지는 않는다.
 */
export function placeBeside(
  state: EditorState,
  at: number,
  added: ImageAttrs[],
  available: number,
  measure: (pos: number, node: Node) => Size | null,
): Transaction {
  const { tr, doc, schema } = state;
  const { image, tableCell } = schema.nodes;
  const row = imageRowAt(doc, at);
  const cells: { cell: Node; size: Size | null }[] = [];
  let [from, to] = [at, at];
  if (row) {
    [from, to] = [row.pos, row.pos + row.node.nodeSize];
    row.node.firstChild!.forEach((cell, offset) => cells.push({ cell, size: measure(row.pos + 3 + offset, cell.firstChild!) }));
  } else {
    const node = doc.nodeAt(at)!;
    const next = doc.nodeAt(at + node.nodeSize);
    const caption = next?.attrs.caption ? [next] : []; // 캡션은 이미지를 따라간다
    to = [node, ...caption].reduce((end, item) => end + item.nodeSize, at);
    cells.push({ cell: tableCell.create({ borders: NONE }, [node, ...caption]), size: measure(at, node) });
  }
  const index = row?.index ?? 0;
  cells.splice(
    index + 1,
    0,
    ...added.map((attrs) => ({
      cell: tableCell.create({ borders: NONE }, image.create(attrs)),
      size: attrs.width && attrs.height ? { width: attrs.width, height: attrs.height } : null,
    })),
  );

  const table = layOut(schema, cells, available, row?.node);
  tr.replaceWith(from, to, table);
  // 이어서 또 넣을 수 있게 마지막에 넣은 이미지를 선택한다.
  if (state.selection instanceof NodeSelection && state.selection.from === at) {
    let pos = from + 3;
    for (let i = 0; i < index + added.length; i++) pos += table.firstChild!.child(i).nodeSize;
    tr.setSelection(NodeSelection.create(tr.doc, pos)).scrollIntoView();
  }
  return tr;
}

function layOut(schema: Schema, cells: { cell: Node; size: Size | null }[], available: number, old?: Node): Node {
  const ratios = cells.map(({ size }) => (size ? size.width / size.height : 1.5)); // 크기를 모르면 흔한 사진 비율로 본다
  const fit = (available - BORDER - PADDING * cells.length) / ratios.reduce((a, b) => a + b, 0);
  const height = Math.min(fit, ...cells.map(({ size }) => size?.height ?? Infinity));
  const sized = cells.map(({ cell, size }, i) => {
    const width = Math.max(MIN - PADDING, Math.floor(ratios[i] * height));
    const picture = cell.firstChild!;
    // 칸 안에서는 글을 흘릴 자리가 없다.
    const align = String(picture.attrs.align).startsWith('wrap-') ? null : picture.attrs.align;
    const attrs = { ...picture.attrs, align, width, height: size && Math.max(1, Math.round(width / ratios[i])) };
    return cell.type.create(
      { ...cell.attrs, colwidth: [width + PADDING] },
      cell.content.replaceChild(0, picture.type.create(attrs, null, picture.marks)),
      cell.marks,
    );
  });
  const { table, tableRow } = schema.nodes;
  return table.create(old?.attrs, Fragment.from(tableRow.create(old?.firstChild!.attrs, sized)));
}
