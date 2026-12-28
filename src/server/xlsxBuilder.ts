import { buildZipBuffer } from './zipBuilder.js';

export type XlsxCellStyle =
  | 'default'
  | 'header'
  | 'currency'
  | 'integer'
  | 'label'
  | 'wrap'
  | 'date';

export type XlsxCellValue = string | number | boolean | null | undefined;

export interface XlsxCell {
  value: XlsxCellValue;
  style?: XlsxCellStyle;
}

export interface XlsxSheetInput {
  name: string;
  columns: string[];
  rows: Array<Array<XlsxCellValue | XlsxCell>>;
  /** Column widths override (in Excel character units). Auto-sized when omitted. */
  columnWidths?: number[];
  /** Default style overrides per column index (0-based) for data rows. */
  columnStyles?: Array<XlsxCellStyle | undefined>;
  /** Freeze the header row (default true when columns.length > 0). */
  freezeHeader?: boolean;
  /** Enable Excel AutoFilter on the header row (default true when rows.length > 0). */
  autoFilter?: boolean;
}

export interface XlsxWorkbookInput {
  title?: string;
  creator?: string;
  createdAt?: Date;
  sheets: XlsxSheetInput[];
}

const STYLE_INDEX: Record<XlsxCellStyle, number> = {
  default: 0,
  header: 1,
  currency: 2,
  integer: 3,
  label: 4,
  wrap: 5,
  date: 6,
};

/** Remove XML 1.0 illegal control characters so Excel/LibreOffice/Sheets never flag corruption. */
function stripIllegalXmlChars(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

function escapeXml(input: string): string {
  return stripIllegalXmlChars(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Convert 0-based column index to Excel letter reference (0 -> A, 25 -> Z, 26 -> AA). */
export function columnIndexToLetters(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/** Excel sheet names: max 31 chars, cannot contain : \ / ? * [ ], cannot be empty or duplicate. */
export function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = stripIllegalXmlChars(raw)
    .replace(/[:\\/?*[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^'+|'+$/g, '');
  const base = (cleaned || 'Planilha').slice(0, 31);
  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function normalizeCell(raw: XlsxCellValue | XlsxCell, fallbackStyle: XlsxCellStyle): XlsxCell {
  if (raw !== null && typeof raw === 'object' && 'value' in raw) {
    return {
      value: raw.value,
      style: raw.style ?? fallbackStyle,
    };
  }
  return { value: raw, style: fallbackStyle };
}

function cellDisplayLength(value: XlsxCellValue): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'boolean') return 4;
  if (typeof value === 'number') return String(value).length + 4;
  const lines = String(value).split(/\r?\n/);
  return lines.reduce((max, line) => Math.max(max, line.length), 0);
}

function renderCellXml(ref: string, cell: XlsxCell): string {
  const styleIdx = STYLE_INDEX[cell.style ?? 'default'];
  const v = cell.value;
  if (v === null || v === undefined || v === '') {
    return `<c r="${ref}" s="${styleIdx}"/>`;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    return `<c r="${ref}" s="${styleIdx}"><v>${v}</v></c>`;
  }
  if (typeof v === 'boolean') {
    return `<c r="${ref}" s="${styleIdx}" t="b"><v>${v ? 1 : 0}</v></c>`;
  }
  const str = stripIllegalXmlChars(String(v)).replace(/\r\n/g, '\n');
  const needsPreserve = /^\s|\s$|\n/.test(str);
  const spaceAttr = needsPreserve ? ' xml:space="preserve"' : '';
  return `<c r="${ref}" s="${styleIdx}" t="inlineStr"><is><t${spaceAttr}>${escapeXml(str)}</t></is></c>`;
}

function computeColumnWidths(sheet: XlsxSheetInput): number[] {
  const colCount = Math.max(
    sheet.columns.length,
    sheet.rows.reduce((max, row) => Math.max(max, row.length), 0),
  );
  const widths: number[] = [];
  for (let c = 0; c < colCount; c += 1) {
    if (sheet.columnWidths && Number.isFinite(sheet.columnWidths[c])) {
      widths.push(Math.max(8, Math.min(64, sheet.columnWidths[c])));
      continue;
    }
    let maxLen = cellDisplayLength(sheet.columns[c] ?? '');
    const sampleLimit = Math.min(sheet.rows.length, 250);
    for (let r = 0; r < sampleLimit; r += 1) {
      const normalized = normalizeCell(sheet.rows[r]?.[c], 'default');
      maxLen = Math.max(maxLen, cellDisplayLength(normalized.value));
    }
    widths.push(Math.max(11, Math.min(48, maxLen + 3)));
  }
  return widths;
}

function buildWorksheetXml(sheet: XlsxSheetInput): string {
  const colCount = Math.max(
    sheet.columns.length,
    sheet.rows.reduce((max, row) => Math.max(max, row.length), 0),
    1,
  );
  const hasHeader = sheet.columns.length > 0;
  const freezeHeader = sheet.freezeHeader ?? hasHeader;
  const autoFilter = (sheet.autoFilter ?? true) && hasHeader && sheet.rows.length > 0;
  const lastCol = columnIndexToLetters(colCount - 1);
  const totalRows = (hasHeader ? 1 : 0) + sheet.rows.length;
  const dimensionRef = totalRows > 0 ? `A1:${lastCol}${totalRows}` : 'A1';

  const widths = computeColumnWidths(sheet);
  const colsXml = widths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w.toFixed(1)}" customWidth="1"/>`,
    )
    .join('');

  const rowXmlParts: string[] = [];
  let rowNumber = 1;

  if (hasHeader) {
    const headerCells = sheet.columns
      .map((col, idx) =>
        renderCellXml(`${columnIndexToLetters(idx)}${rowNumber}`, {
          value: col,
          style: 'header',
        }),
      )
      .join('');
    rowXmlParts.push(`<row r="${rowNumber}" ht="24" customHeight="1">${headerCells}</row>`);
    rowNumber += 1;
  }

  for (const rawRow of sheet.rows) {
    const cellsXml: string[] = [];
    for (let c = 0; c < colCount; c += 1) {
      const defaultStyle = sheet.columnStyles?.[c] ?? 'default';
      const cell = normalizeCell(rawRow[c], defaultStyle);
      cellsXml.push(renderCellXml(`${columnIndexToLetters(c)}${rowNumber}`, cell));
    }
    rowXmlParts.push(`<row r="${rowNumber}">${cellsXml.join('')}</row>`);
    rowNumber += 1;
  }

  const paneXml = freezeHeader
    ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
    : '';
  const autoFilterXml = autoFilter
    ? `<autoFilter ref="A1:${lastCol}${Math.max(1, totalRows)}"/>`
    : '';

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<dimension ref="${dimensionRef}"/>`,
    `<sheetViews><sheetView workbookViewId="0">${paneXml}</sheetView></sheetViews>`,
    '<sheetFormatPr defaultRowHeight="18"/>',
    `<cols>${colsXml}</cols>`,
    `<sheetData>${rowXmlParts.join('')}</sheetData>`,
    autoFilterXml,
    '</worksheet>',
  ].join('');
}

function buildStylesXml(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<numFmts count="2">',
    '<numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00"/>',
    '<numFmt numFmtId="165" formatCode="#,##0"/>',
    '</numFmts>',
    '<fonts count="3">',
    '<font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF064E3B"/><name val="Calibri"/></font>',
    '</fonts>',
    '<fills count="4">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF047857"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>',
    '</fills>',
    '<borders count="3">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FF065F46"/></bottom><diagonal/></border>',
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE2E8F0"/></bottom><diagonal/></border>',
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="7">',
    // 0: default
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    // 1: header
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left" wrapText="1"/></xf>',
    // 2: currency BRL
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="2" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf>',
    // 3: integer
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="2" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf>',
    // 4: label
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
    // 5: wrapped text
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>',
    // 6: date text
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="center"/></xf>',
    '</cellXfs>',
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('');
}

export function buildXlsxBuffer(workbook: XlsxWorkbookInput): Buffer {
  if (!workbook.sheets.length) {
    throw new Error('A planilha precisa ter pelo menos uma aba.');
  }
  const usedNames = new Set<string>();
  const resolvedSheets = workbook.sheets.map((sheet, index) => ({
    ...sheet,
    id: index + 1,
    safeName: sanitizeSheetName(sheet.name, usedNames),
  }));

  const createdIso = (workbook.createdAt ?? new Date()).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const title = workbook.title || 'Dados Consolidados';
  const creator = workbook.creator || 'ZapSaaSPro';

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>',
    ...resolvedSheets.map(
      (s) =>
        `<Override PartName="/xl/worksheets/sheet${s.id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    ),
    '</Types>',
  ].join('');

  const rootRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>',
    '</Relationships>',
  ].join('');

  const coreXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    `<dc:title>${escapeXml(title)}</dc:title>`,
    `<dc:creator>${escapeXml(creator)}</dc:creator>`,
    `<cp:lastModifiedBy>${escapeXml(creator)}</cp:lastModifiedBy>`,
    `<dcterms:created xsi:type="dcterms:W3CDTF">${createdIso}</dcterms:created>`,
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${createdIso}</dcterms:modified>`,
    '</cp:coreProperties>',
  ].join('');

  const appXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">',
    '<Application>ZapSaaSPro Excel Exporter</Application>',
    `<HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>${resolvedSheets.length}</vt:i4></vt:variant></vt:vector></HeadingPairs>`,
    `<TitlesOfParts><vt:vector size="${resolvedSheets.length}" baseType="lpstr">${resolvedSheets.map((s) => `<vt:lpstr>${escapeXml(s.safeName)}</vt:lpstr>`).join('')}</vt:vector></TitlesOfParts>`,
    '</Properties>',
  ].join('');

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<sheets>${resolvedSheets
      .map(
        (s) =>
          `<sheet name="${escapeXml(s.safeName)}" sheetId="${s.id}" r:id="rId${s.id}"/>`,
      )
      .join('')}</sheets>`,
    '</workbook>',
  ].join('');

  const workbookRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...resolvedSheets.map(
      (s) =>
        `<Relationship Id="rId${s.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.id}.xml"/>`,
    ),
    `<Relationship Id="rId${resolvedSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    '</Relationships>',
  ].join('');

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml, compress: true },
    { name: '_rels/.rels', content: rootRelsXml, compress: true },
    { name: 'docProps/core.xml', content: coreXml, compress: true },
    { name: 'docProps/app.xml', content: appXml, compress: true },
    { name: 'xl/workbook.xml', content: workbookXml, compress: true },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml, compress: true },
    { name: 'xl/styles.xml', content: buildStylesXml(), compress: true },
    ...resolvedSheets.map((s) => ({
      name: `xl/worksheets/sheet${s.id}.xml`,
      content: buildWorksheetXml(s),
      compress: true,
    })),
  ]);
}
