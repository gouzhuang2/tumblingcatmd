import { colorElement, openColorDialog } from './color-dialog.js';
import {
  decodeCellColor, decodeTableColors, DEFAULT_TABLE_COLORS, encodeTableColors,
  TABLE_COLOR_FIELDS, TABLE_COLOR_TEMPLATES, tableColorStyle
} from './table-colors.js';

function tableTargets(view, clickedCell) {
  const { doc, selection } = view.state;
  const $position = clickedCell ? doc.resolve(view.posAtDOM(clickedCell, 0)) : selection.$from;
  let table;
  let cell;
  for (let depth = $position.depth; depth > 0; depth -= 1) {
    const node = $position.node(depth);
    const position = $position.before(depth);
    if (node.type.name === 'tableBodyCell' || node.type.name === 'tableHeadCell') cell = { node, position };
    if (node.type.name === 'table') { table = { node, position }; break; }
  }
  return { table, cell };
}

function makeTablePreview(rows) {
  const section = colorElement('div', { className: 'color-demo table-color-demo' });
  const sample = colorElement('table', { ariaLabel: '表格配色预览' });
  for (const [index, cells] of rows.entries()) {
    if (!cells.length) continue;
    const row = colorElement('tr');
    for (const item of cells) {
      const preview = colorElement(index ? 'td' : 'th', { textContent: item.text.trim().slice(0, 60) || ' ' });
      if (item.color) preview.style.cssText = tableColorStyle({ cell: item.color });
      if (item.selected) preview.dataset.selectedCell = '';
      row.append(preview);
    }
    (index ? (sample.tBodies[0] ?? sample.createTBody()) : sample.createTHead()).append(row);
  }
  section.append(sample);
  return section;
}

export function openTableColorDialog({ row, column, rows, initial, commit, restoreFocus }) {
  openColorDialog({
    title: `表格配色（第 ${row} 行，第 ${column} 列）`,
    fields: TABLE_COLOR_FIELDS, initial, defaults: DEFAULT_TABLE_COLORS, canClear: true,
    savedKey: 'mdeditor.table-color-templates', builtIns: TABLE_COLOR_TEMPLATES, preserveOnLoad: ['cell'],
    createPreview: () => makeTablePreview(rows),
    preview(colors, demo) {
      demo.querySelector('table').style.cssText = tableColorStyle({ ...colors, cell: null });
      const selected = demo.querySelector('[data-selected-cell]');
      if (selected) selected.style.cssText = tableColorStyle({ cell: colors.cell });
    },
    commit, restoreFocus
  });
}

export function editTableColors(view, clickedCell, setStatus) {
  const { table, cell } = tableTargets(view, clickedCell);
  if (!table || !cell) {
    setStatus('请先将光标放入要着色的 Markdown 表格。');
    return;
  }
  if (table.node.attrs.rawHTML) {
    setStatus('表格配色适用于 Markdown 管道表格。');
    return;
  }

  const tableDOM = view.nodeDOM(table.position);
  const cellDOM = view.nodeDOM(cell.position);
  if (!(tableDOM instanceof HTMLTableElement) || !(cellDOM instanceof HTMLTableCellElement)) return;
  const initial = decodeTableColors(table.node.attrs.rollcatColors);
  initial.cell = decodeCellColor(cell.node.attrs['data-rollcat-cell']);

  const rows = [...tableDOM.rows];
  const selectedRow = cellDOM.parentElement;
  const sampleRows = rows.slice(0, 3);
  if (!sampleRows.includes(selectedRow)) sampleRows[1 + (selectedRow.sectionRowIndex % 2)] = selectedRow;
  const from = Math.max(0, cellDOM.cellIndex - 2);
  openTableColorDialog({
    row: selectedRow.rowIndex + 1,
    column: cellDOM.cellIndex + 1,
    initial,
    restoreFocus: () => view.focus(),
    rows: sampleRows.map((row) => [...row.cells].slice(from, from + 4).map((cell) => ({
      text: cell.textContent, color: decodeCellColor(cell.dataset.rollcatCell), selected: cell === cellDOM
    }))),
    commit(colors) {
      const { state } = view;
      if (state.doc.nodeAt(table.position) !== table.node || state.doc.nodeAt(cell.position) !== cell.node) {
        return '表格已变化，请重新打开配色。';
      }
      const transaction = state.tr;
      const encodedTable = encodeTableColors(colors);
      const encodedCell = colors.cell?.slice(1) || null;
      if (encodedTable !== table.node.attrs.rollcatColors) {
        transaction.setNodeMarkup(table.position, undefined, { ...table.node.attrs, rollcatColors: encodedTable });
      }
      if (encodedCell !== cell.node.attrs['data-rollcat-cell']) {
        transaction.setNodeMarkup(cell.position, undefined, { ...cell.node.attrs, 'data-rollcat-cell': encodedCell });
      }
      if (transaction.docChanged) view.dispatch(transaction);
    }
  });
}
