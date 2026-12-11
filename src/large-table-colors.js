import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { decodeCellColor, decodeTableColors, encodeTableColors } from './table-colors.js';

function readMarkers(doc, from) {
  let to = from;
  const colors = {};
  for (let index = 0; index < 2 && to < doc.length; index += 1) {
    const text = doc.sliceString(to, Math.min(doc.lineAt(to).to, to + 64));
    const match = /^<!--rollcat-(table|cell):([a-f0-9,]{1,41})-->/i.exec(text);
    if (!match) break;
    colors[match[1]] = match[2];
    to += match[0].length;
  }
  return { from, to, colors };
}

function findAncestor(node, name) {
  while (node && node.name !== name) node = node.parent;
  return node;
}

function firstHeaderStart(doc, table) {
  const header = table.getChild('TableHeader');
  const first = header?.firstChild;
  if (!first) return null;
  if (first.name !== 'TableDelimiter') return first.from;
  const next = first.nextSibling;
  if (next?.name === 'TableCell') return next.from;
  return next?.from ?? first.to;
}

function bodyRowNumber(doc, table, row) {
  return doc.lineAt(row.from).number - doc.lineAt(table.from).number - 1;
}

export function largeTablePreviewColors(doc, node, tableCache) {
  const row = node.name === 'TableCell' ? node.parent : node;
  const table = row.parent;
  if (table?.name !== 'Table') return null;
  if (!tableCache.has(table.from)) {
    const first = firstHeaderStart(doc, table);
    const encoded = first === null ? null : readMarkers(doc, first).colors.table;
    tableCache.set(table.from, encoded ? decodeTableColors(encoded) : null);
  }
  const palette = tableCache.get(table.from);
  const marker = node.name === 'TableCell' ? readMarkers(doc, node.from) : null;
  const cell = decodeCellColor(marker?.colors.cell);
  if (!palette && !cell && !marker?.colors.table) return null;
  const background = row.name === 'TableHeader'
    ? palette?.header : palette?.[bodyRowNumber(doc, table, row) % 2 ? 'odd' : 'even'];
  return { background: cell ?? background ?? palette?.background, text: palette?.text, border: palette?.border, marker };
}

export function largeTableColorTarget(view) {
  const { state } = view;
  const { doc } = state;
  const position = state.selection.main.head;
  const tree = ensureSyntaxTree(state, position, 40) ?? syntaxTree(state);
  const cell = findAncestor(tree.resolveInner(position, -1), 'TableCell') ??
    findAncestor(tree.resolveInner(position, 1), 'TableCell');
  const table = findAncestor(cell, 'Table');
  if (!cell || !table) return null;
  const header = table.getChild('TableHeader');
  const first = firstHeaderStart(doc, table);
  if (first === null) return null;
  const tableMarker = readMarkers(doc, first);
  const cellMarker = readMarkers(doc, cell.from);
  const selected = cell.parent;
  const rowNumber = selected.name === 'TableHeader' ? 0 : bodyRowNumber(doc, table, selected);
  const firstBody = header.nextSibling?.nextSibling;
  const row1 = rowNumber % 2 === 1 ? selected : firstBody;
  const row2 = rowNumber > 0 && rowNumber % 2 === 0 ? selected : firstBody?.nextSibling;
  const columnIndex = selected.getChildren('TableCell').findIndex((column) => column.from === cell.from);
  const rows = [header, row1, row2].map((row) => (row?.getChildren('TableCell') ?? [])
    .slice(Math.max(0, columnIndex - 2), Math.max(0, columnIndex - 2) + 4)
    .map((column) => {
      const entry = readMarkers(doc, column.from);
      return {
        text: doc.sliceString(entry.to, Math.min(column.to, entry.to + 60)),
        color: decodeCellColor(entry.colors.cell), selected: column.from === cell.from
      };
    }));

  function encode({ table: all, cell: one }) {
    return (all ? `<!--rollcat-table:${all}-->` : '') + (one ? `<!--rollcat-cell:${one}-->` : '');
  }

  return {
    row: rowNumber + 1, column: columnIndex + 1, rows,
    restoreFocus: () => view.focus(),
    initial: { ...decodeTableColors(tableMarker.colors.table), cell: decodeCellColor(cellMarker.colors.cell) },
    commit(colors) {
      if (view.state.doc !== doc || view.state.readOnly) return '表格已变化，请重新打开配色。';
      const tableColor = encodeTableColors(colors);
      const cellColor = colors.cell?.slice(1) || null;
      const changes = tableMarker.from === cellMarker.from
        ? [{ ...tableMarker, insert: encode({ table: tableColor, cell: cellColor }) }]
        : [
          { ...tableMarker, insert: encode({ ...tableMarker.colors, table: tableColor }) },
          { ...cellMarker, insert: encode({ ...cellMarker.colors, cell: cellColor }) }
        ];
      const edited = changes.filter(({ from, to, insert }) => doc.sliceString(from, to) !== insert);
      if (edited.length) view.dispatch({ changes: edited.map(({ from, to, insert }) => ({ from, to, insert })) });
    }
  };
}
