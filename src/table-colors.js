import { normalizeColor } from './color-preferences.js';

export const TABLE_COLOR_FIELDS = Object.freeze({
  background: '整张表格背景', header: '表头背景', odd: '奇数行背景', even: '偶数行背景',
  text: '表格文字', border: '单元格边框', cell: '所选单元格背景'
});

const tableKeys = Object.keys(TABLE_COLOR_FIELDS).filter((key) => key !== 'cell');
export const DEFAULT_TABLE_COLORS = Object.freeze(Object.fromEntries(Object.keys(TABLE_COLOR_FIELDS).map((key) => [key, null])));
export const TABLE_COLOR_TEMPLATES = [
  ['蓝白商务', '#FFFFFF', '#CEDFF5', '#F1F6FC', '#E3EEF9', '#142942', '#859FBA'],
  ['米黄阅读', '#FFFCF3', '#F1DCA7', '#FFFAE9', '#F8ECCE', '#3C2D1D', '#AB9369'],
  ['粉色柔和', '#FFF7F9', '#F1CFDA', '#FFF0F4', '#F8E1EB', '#452433', '#BD8C9E'],
  ['紫色', '#FBF8FF', '#E0D1F4', '#F8F0FF', '#F0E5FB', '#332445', '#A58FBC'],
  ['薄荷绿', '#F6FFFA', '#C8E8D7', '#ECFAF2', '#DEF2E8', '#1C3B2E', '#84AC98'],
  ['灰色商务', '#FFFFFF', '#D9DEE3', '#F5F7F9', '#E9EDF1', '#232C36', '#929DA8']
].map(([name, ...values]) => ({ name, palette: Object.fromEntries(tableKeys.map((key, index) => [key, values[index]])) }));

export function encodeTableColors(colors) {
  const fields = tableKeys.map((key) => normalizeColor(colors[key])?.slice(1) ?? '');
  return fields.some(Boolean) ? fields.join(',') : null;
}

export function decodeTableColors(encoded) {
  const colors = { ...DEFAULT_TABLE_COLORS };
  const fields = typeof encoded === 'string' ? encoded.split(',') : [];
  if (fields.length === tableKeys.length) {
    tableKeys.forEach((key, index) => { colors[key] = normalizeColor('#' + fields[index]); });
  }
  return colors;
}

export function decodeCellColor(encoded) {
  return normalizeColor('#' + encoded);
}

export function tableColorStyle(colors) {
  return Object.keys(TABLE_COLOR_FIELDS).flatMap((key) => {
    const color = normalizeColor(colors[key]);
    return color ? [`--table-color-${key}:${color}`] : [];
  }).join(';');
}

function cellMarkers(cell) {
  const markers = {};
  for (let child = cell?.firstChild; child?.type === 'htmlInline'; child = child.next) {
    const match = /^<!--rollcat-(table|cell):([a-f0-9,]{1,41})-->$/i.exec(child.literal);
    if (!match) break;
    markers[match[1]] = match[2];
  }
  return markers;
}

// Toast UI calls these for the viewer, source preview and export viewer.
export const tableColorRenderers = {
  table(node, { entering, origin }) {
    const token = origin();
    const encoded = entering && cellMarkers(node.firstChild?.firstChild?.firstChild).table;
    if (encoded) {
      const style = tableColorStyle(decodeTableColors(encoded));
      if (style) token.attributes = { ...token.attributes, 'data-rollcat-table': encoded, style };
    }
    return token;
  },
  tableCell(node, { entering, origin }) {
    const token = origin();
    const color = entering && decodeCellColor(cellMarkers(node).cell);
    if (color && token.type === 'openTag') {
      token.attributes = { ...token.attributes, 'data-rollcat-cell': color.slice(1), style: tableColorStyle({ cell: color }) };
    }
    return token;
  }
};

export function tableColorEditorPlugin(openTableColors) {
  return ({ pmState, pmView }) => {
    const { Plugin } = pmState;
    const { Decoration, DecorationSet } = pmView;

    function build(doc) {
      const decorations = [];
      doc.descendants((node, position) => {
        let style;
        if (node.type.name === 'table') {
          style = tableColorStyle(decodeTableColors(node.attrs.rollcatColors));
        } else if (node.type.name === 'tableHeadCell' || node.type.name === 'tableBodyCell') {
          style = tableColorStyle({ cell: decodeCellColor(node.attrs['data-rollcat-cell']) });
        }
        if (style) decorations.push(Decoration.node(position, position + node.nodeSize, { style }));
      });
      return DecorationSet.create(doc, decorations);
    }

    return {
      wysiwygCommands: {
        rollcatTableColors: ({ tableCell }) => {
          openTableColors(tableCell);
          return true;
        }
      },
      wysiwygPlugins: [() => new Plugin({
        state: {
          init: (_, { doc }) => build(doc),
          apply: (transaction, current) => transaction.docChanged ? build(transaction.doc) : current
        },
        props: { decorations(state) { return this.getState(state); } }
      })]
    };
  };
}
