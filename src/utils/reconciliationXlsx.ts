import type { Account } from '../types';
import { orderAccountsHierarchically } from './accounts';
import { normalizeInstitutionLabel } from './bankLogos';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ReconciliationRow {
  name: string;
  institution: string;
  balanceCents: number;
  note: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Nome file locale con timestamp: mai in conflitto e distinto dai backup automatici. */
export function buildReconciliationFilename(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = pad2(now.getMonth() + 1);
  const dd = pad2(now.getDate());
  const hh = pad2(now.getHours());
  const mi = pad2(now.getMinutes());
  const ss = pad2(now.getSeconds());
  return `sentinel-censimento-${yyyy}-${mm}-${dd}_${hh}${mi}${ss}.xlsx`;
}

/** Estrae solo i conti attivi (no carte, no archiviati) ordinati con i Pocket indentati. */
export function buildReconciliationRows(
  accounts: Account[],
  accountBalances: ReadonlyMap<string, number>
): ReconciliationRow[] {
  const activeNonCard = accounts.filter((a) => a.type !== 'card' && !a.isArchived);
  return orderAccountsHierarchically(activeNonCard).map(({ account, depth }) => {
    const notes: string[] = [];
    if (depth > 0 || account.parentAccountId) notes.push('Pocket');
    if (account.isHiddenFromTotals) notes.push('Nascosto');
    if (account.isBroker) notes.push('Broker');
    return {
      name: depth > 0 ? `↳ ${account.name}` : account.name,
      institution: normalizeInstitutionLabel(account.institution),
      balanceCents: accountBalances.get(account.id) ?? 0,
      note: notes.join(' · '),
    };
  });
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatCentsNumber(cents: number): string {
  return (cents / 100).toFixed(2);
}

/* ==========================================================================
   Generatore ZIP minimale (metodo STORE, zero dipendenze esterne)
   ========================================================================== */
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC32_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipStore(entries: Array<{ path: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const data = entry.data;
    const checksum = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // Compression method: STORE
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date (valid DOS date)
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory header signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed to extract
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Compression method: STORE
    cv.setUint16(12, 0, true); // Mod time
    cv.setUint16(14, 0x5421, true); // Mod date
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra length
    cv.setUint16(32, 0, true); // Comment length
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal file attributes
    cv.setUint32(38, 0, true); // External file attributes
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralChunks.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const chunk of localChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  out.set(eocd, pos);
  return out;
}

/* ==========================================================================
   XML OOXML del foglio di censimento
   ========================================================================== */
const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const WORKBOOK_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Censimento Conti" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

const WORKBOOK_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

/**
 * Stili:
 * 0 = testo normale
 * 1 = header scuro grassetto
 * 2 = testo cella normale con bordo
 * 3 = importo € con bordo
 * 4 = input saldo reale (sfondo azzurrino/ambra chiarissimo editabile)
 * 5 = totale etichetta grassetto
 * 6 = totale importo € grassetto
 * dxfs (formattazione condizionale su Differenza):
 * 0 = positivo (> 0) → verde
 * 1 = negativo (< 0) → rosso
 * 2 = zero (= 0) → verde chiaro/neutro
 */
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00 &quot;€&quot;;-#,##0.00 &quot;€&quot;;0.00 &quot;€&quot;"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/><color rgb="FF111827"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF111827"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEFCE8"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="medium"><color rgb="FF334155"/></top>
      <bottom style="double"><color rgb="FF334155"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="2" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
  </cellXfs>
  <dxfs count="3">
    <dxf>
      <font><b/><color rgb="FF166534"/></font>
      <fill><patternFill patternType="solid"><bgColor rgb="FFDCFCE7"/></patternFill></fill>
    </dxf>
    <dxf>
      <font><b/><color rgb="FF991B1B"/></font>
      <fill><patternFill patternType="solid"><bgColor rgb="FFFEE2E2"/></patternFill></fill>
    </dxf>
    <dxf>
      <font><color rgb="FF166534"/></font>
      <fill><patternFill patternType="solid"><bgColor rgb="FFF0FDF4"/></patternFill></fill>
    </dxf>
  </dxfs>
</styleSheet>`;

function buildSheetXml(rows: ReconciliationRow[]): string {
  const rowXmls: string[] = [];

  // Riga 1: header
  rowXmls.push(
    `<row r="1" ht="24" customHeight="1">` +
      `<c r="A1" t="inlineStr" s="1"><is><t>Conto</t></is></c>` +
      `<c r="B1" t="inlineStr" s="1"><is><t>Istituto</t></is></c>` +
      `<c r="C1" t="inlineStr" s="1"><is><t>Saldo app (€)</t></is></c>` +
      `<c r="D1" t="inlineStr" s="1"><is><t>Saldo reale (€)</t></is></c>` +
      `<c r="E1" t="inlineStr" s="1"><is><t>Differenza (€)</t></is></c>` +
      `<c r="F1" t="inlineStr" s="1"><is><t>Note</t></is></c>` +
    `</row>`
  );

  rows.forEach((row, idx) => {
    const r = idx + 2;
    const diffFormula = `IF(ISBLANK(D${r}),"",ROUND(D${r}-C${r},2))`;
    rowXmls.push(
      `<row r="${r}" ht="20" customHeight="1">` +
        `<c r="A${r}" t="inlineStr" s="2"><is><t>${escapeXml(row.name)}</t></is></c>` +
        `<c r="B${r}" t="inlineStr" s="2"><is><t>${escapeXml(row.institution)}</t></is></c>` +
        `<c r="C${r}" s="3"><v>${formatCentsNumber(row.balanceCents)}</v></c>` +
        `<c r="D${r}" s="4"/>` +
        `<c r="E${r}" s="3"><f>${diffFormula}</f></c>` +
        `<c r="F${r}" t="inlineStr" s="2"><is><t>${escapeXml(row.note)}</t></is></c>` +
      `</row>`
    );
  });

  const lastDataRow = rows.length + 1;
  const totalRow = lastDataRow + 1;
  const hasData = rows.length > 0;
  const sumApp = hasData ? `ROUND(SUM(C2:C${lastDataRow}),2)` : '0';
  const sumReal = hasData ? `IF(COUNT(D2:D${lastDataRow})=0,"",ROUND(SUM(D2:D${lastDataRow}),2))` : '""';
  const sumDiff = hasData ? `IF(COUNT(D2:D${lastDataRow})=0,"",ROUND(SUM(E2:E${lastDataRow}),2))` : '""';

  rowXmls.push(
    `<row r="${totalRow}" ht="22" customHeight="1">` +
      `<c r="A${totalRow}" t="inlineStr" s="5"><is><t>TOTALE</t></is></c>` +
      `<c r="B${totalRow}" s="5"/>` +
      `<c r="C${totalRow}" s="6"><f>${sumApp}</f></c>` +
      `<c r="D${totalRow}" s="6"><f>${sumReal}</f></c>` +
      `<c r="E${totalRow}" s="6"><f>${sumDiff}</f></c>` +
      `<c r="F${totalRow}" s="5"/>` +
    `</row>`
  );

  // Conditional formatting con AND(ISNUMBER(...)) così le celle vuote ("") restano neutre in Excel/Fogli.
  const cfRange = `E2:E${totalRow}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>
    <col min="1" max="1" width="28" customWidth="1"/>
    <col min="2" max="2" width="18" customWidth="1"/>
    <col min="3" max="3" width="16" customWidth="1"/>
    <col min="4" max="4" width="16" customWidth="1"/>
    <col min="5" max="5" width="16" customWidth="1"/>
    <col min="6" max="6" width="24" customWidth="1"/>
  </cols>
  <sheetData>
    ${rowXmls.join('\n    ')}
  </sheetData>
  <conditionalFormatting sqref="${cfRange}">
    <cfRule type="expression" dxfId="0" priority="1"><formula>AND(ISNUMBER(E2),E2&gt;0)</formula></cfRule>
    <cfRule type="expression" dxfId="1" priority="2"><formula>AND(ISNUMBER(E2),E2&lt;0)</formula></cfRule>
    <cfRule type="expression" dxfId="2" priority="3"><formula>AND(ISNUMBER(E2),E2=0)</formula></cfRule>
  </conditionalFormatting>
</worksheet>`;
}

/** Genera i byte di un vero file .xlsx compatibile con Excel e Google Fogli. */
export function buildReconciliationXlsxBytes(
  accounts: Account[],
  accountBalances: ReadonlyMap<string, number>
): Uint8Array {
  const rows = buildReconciliationRows(accounts, accountBalances);
  const enc = new TextEncoder();
  return buildZipStore([
    { path: '[Content_Types].xml', data: enc.encode(CONTENT_TYPES_XML) },
    { path: '_rels/.rels', data: enc.encode(ROOT_RELS_XML) },
    { path: 'xl/workbook.xml', data: enc.encode(WORKBOOK_XML) },
    { path: 'xl/_rels/workbook.xml.rels', data: enc.encode(WORKBOOK_RELS_XML) },
    { path: 'xl/styles.xml', data: enc.encode(STYLES_XML) },
    { path: 'xl/worksheets/sheet1.xml', data: enc.encode(buildSheetXml(rows)) },
  ]);
}
