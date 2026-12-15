/**
 * Zero-dependency Office Open XML (.xlsx) Workbook Generator
 * Produces a standards-compliant .xlsx ZIP archive with styled headers,
 * auto-fitted column widths, borders, and multiple worksheets.
 */

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const escapeXml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const colIndexToLetter = (index) => {
  let n = index + 1;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - 1) / 26);
  }
  return str;
};

// Standard CRC-32 implementation for ZIP archive packaging
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const createZipArchive = (files) => {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  files.forEach((file) => {
    const nameBytes = encoder.encode(file.name);
    const dataBytes =
      file.data instanceof Uint8Array ? file.data : encoder.encode(String(file.data));
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + name + data)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // General purpose bit flag (UTF-8)
    lv.setUint16(8, 0, true); // Compression method (0 = Store)
    lv.setUint16(10, 0, true); // File last mod time
    lv.setUint16(12, 0x5421, true); // File last mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory file header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Compression (0 = Store)
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  });

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  [...localParts, ...centralParts, eocd].forEach((part) => {
    output.set(part, pos);
    pos += part.length;
  });
  return output;
};

/**
 * Style indices in xl/styles.xml:
 * 0 = Default cell
 * 1 = Report Title Banner (Bold 14pt Blue text, light blue fill)
 * 2 = Report Subtitle / Metadata (10pt Bold Dark Slate, light gray fill)
 * 3 = Table Header (Bold 10pt White text, #3D5EE1 Blue fill, thin border)
 * 4 = Normal Data Cell (10pt text, thin border)
 * 5 = Numeric / Currency Cell (10pt number, thin border, right aligned)
 * 6 = Highlighted Summary / Totals Row (Bold 10pt Dark text, soft indigo fill, thin border)
 * 7 = Highlighted Summary Numeric Cell (Bold 10pt number, soft indigo fill, thin border)
 * 8 = Alert / Lost / Overdue Status Cell (Bold 10pt Red text, soft red fill, thin border)
 * 9 = Settled / Returned Status Cell (Bold 10pt Green text, soft green fill, thin border)
 */
const buildStylesXml = () => `${XML_HEADER}
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1E3A8A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF334155"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFB91C1C"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF15803D"/><name val="Calibri"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF3D5EE1"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF2FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF2F2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF0FDF4"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="10">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="5" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="6" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
  </cellXfs>
</styleSheet>`;

const buildWorksheetXml = ({ title, subtitle, columns, rows }) => {
  const colCount = columns.length;
  const lastColLetter = colIndexToLetter(Math.max(0, colCount - 1));

  // Compute column widths based on header & cell content
  const colsXml = columns
    .map((col, idx) => {
      const headerLen = String(col.header || '').length;
      const maxCellLen = rows.reduce((max, r) => {
        const rawVal = r.values[idx];
        const len = String(rawVal ?? '').length;
        return len > max ? len : max;
      }, headerLen);
      const width = Math.min(48, Math.max(col.width || 14, maxCellLen + 4));
      return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`;
    })
    .join('');

  const xmlRows = [];

  // Row 1: Title Banner
  const titleCells = columns
    .map((_, idx) => {
      const ref = `${colIndexToLetter(idx)}1`;
      if (idx === 0) {
        return `<c r="${ref}" t="inlineStr" s="1"><is><t>${escapeXml(title)}</t></is></c>`;
      }
      return `<c r="${ref}" s="1"/>`;
    })
    .join('');
  xmlRows.push(`<row r="1" ht="26" customHeight="1">${titleCells}</row>`);

  // Row 2: Subtitle / Audit Metadata Banner
  const subCells = columns
    .map((_, idx) => {
      const ref = `${colIndexToLetter(idx)}2`;
      if (idx === 0) {
        return `<c r="${ref}" t="inlineStr" s="2"><is><t>${escapeXml(subtitle)}</t></is></c>`;
      }
      return `<c r="${ref}" s="2"/>`;
    })
    .join('');
  xmlRows.push(`<row r="2" ht="20" customHeight="1">${subCells}</row>`);

  // Row 3: Column Headers
  const headerCells = columns
    .map((col, idx) => {
      const ref = `${colIndexToLetter(idx)}3`;
      return `<c r="${ref}" t="inlineStr" s="3"><is><t>${escapeXml(col.header)}</t></is></c>`;
    })
    .join('');
  xmlRows.push(`<row r="3" ht="24" customHeight="1">${headerCells}</row>`);

  // Data Rows starting at Row 4
  rows.forEach((rowObj, rIdx) => {
    const excelRowNum = rIdx + 4;
    const isSummaryRow = Boolean(rowObj.isSummary);
    const cellsXml = columns
      .map((col, cIdx) => {
        const ref = `${colIndexToLetter(cIdx)}${excelRowNum}`;
        const raw = rowObj.values[cIdx];
        const cellStyleOverride = rowObj.cellStyles?.[cIdx];

        if (col.type === 'currency' || col.type === 'number') {
          const numVal = Number(raw);
          if (!Number.isNaN(numVal) && raw !== '' && raw !== null && raw !== undefined) {
            const styleId =
              cellStyleOverride ??
              (isSummaryRow ? (col.type === 'currency' ? 7 : 6) : col.type === 'currency' ? 5 : 4);
            return `<c r="${ref}" s="${styleId}"><v>${numVal}</v></c>`;
          }
        }

        const styleId = cellStyleOverride ?? (isSummaryRow ? 6 : 4);
        return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t>${escapeXml(raw ?? '-')}</t></is></c>`;
      })
      .join('');
    xmlRows.push(
      `<row r="${excelRowNum}" ht="${isSummaryRow ? 22 : 19}" customHeight="1">${cellsXml}</row>`
    );
  });

  return `${XML_HEADER}
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${xmlRows.join('')}</sheetData>
  <mergeCells count="2">
    <mergeCell ref="A1:${lastColLetter}1"/>
    <mergeCell ref="A2:${lastColLetter}2"/>
  </mergeCells>
</worksheet>`;
};

const formatDateShort = (val) => (val ? new Date(val).toLocaleDateString('en-GB') : '-');

/**
 * Generates and downloads a comprehensive multi-sheet Excel (.xlsx) file
 * containing all member borrowing, return, lost item, and fine ledger records
 * for the Shelf Stock Verification & Circulation Audit Report.
 */
export const exportAuditMemberLedgerToExcel = ({ audit = {}, summaryMetrics = {}, logs = [] }) => {
  const auditNo = audit.audit_no || '';
  const libraryName = audit.library_name || '-';
  const auditDate = formatDateShort(audit.audit_date);

  const metaSubtitle = `Audit Voucher: ${auditNo}  |  Library: ${libraryName}  |  Audit Date: ${auditDate}  |  Expected: ${
    audit.total_expected ?? 0
  }  |  Found: ${audit.total_scanned ?? 0}  |  Missing/Lost: ${
    audit.total_missing ?? 0
  }  |  Total Loans: ${logs.length}`;

  // =========================================================
  // SHEET 1: COMPLETE MEMBER BORROWING, RETURN, LOST & FINE LEDGER
  // =========================================================
  const sheet1Columns = [
    { header: 'S.No.', width: 8, type: 'number' },
    { header: 'Loan Voucher No.', width: 18 },
    { header: 'Accession No.', width: 15 },
    { header: 'Barcode', width: 15 },
    { header: 'Book Title', width: 32 },
    { header: 'Category', width: 20 },
    { header: 'Book Reach (Members / Total Borrows)', width: 28 },
    { header: 'Member Name', width: 24 },
    { header: 'Library Card No.', width: 18 },
    { header: 'Member Type', width: 14 },
    { header: 'Class / Section', width: 16 },
    { header: 'Issued Date', width: 14 },
    { header: 'Due Date', width: 14 },
    { header: 'Renewals', width: 11, type: 'number' },
    { header: 'Returned Date', width: 14 },
    { header: 'Return / Overdue Status', width: 26 },
    { header: 'Days Past Due', width: 14, type: 'number' },
    { header: 'Loan Status', width: 18 },
    { header: 'Book / Return Condition', width: 20 },
    { header: 'Fine Voucher No(s)', width: 18 },
    { header: 'Fine Type(s)', width: 16 },
    { header: 'Fine Assessed (INR)', width: 18, type: 'currency' },
    { header: 'Fine Paid (INR)', width: 16, type: 'currency' },
    { header: 'Fine Waived (INR)', width: 16, type: 'currency' },
    { header: 'Fine Balance Due (INR)', width: 20, type: 'currency' },
    { header: 'Fine Payment Status', width: 18 },
    { header: 'Remarks', width: 28 },
  ];

  let totalAssessed = 0;
  let totalPaid = 0;
  let totalWaived = 0;
  let totalBalance = 0;

  const sheet1Rows = logs.map((log, idx) => {
    const isLost =
      log.loan_status === 'LOST_REPORTED' ||
      log.return_condition === 'LOST';
    const isReturned = Boolean(log.returned_at);
    const daysPastDue = Math.max(0, Number(log.days_past_due || 0));

    const fineAssessed = Number(log.fine_assessed || 0);
    const finePaid = Number(log.fine_paid || 0);
    const fineWaived = Number(log.fine_waived || 0);
    const fineBalance = Number(log.fine_balance || 0);

    totalAssessed += fineAssessed;
    totalPaid += finePaid;
    totalWaived += fineWaived;
    totalBalance += fineBalance;

    let returnStatusLabel = 'Currently Checked Out';
    if (isLost) {
      returnStatusLabel = 'LOST - Not Returned';
    } else if (isReturned) {
      returnStatusLabel =
        daysPastDue > 0 ? `Returned (${daysPastDue} day(s) late)` : 'Returned On Time';
    } else if (daysPastDue > 0) {
      returnStatusLabel = `Overdue by ${daysPastDue} day(s)`;
    }

    const classSection = log.class_name
      ? `${log.class_name}${log.section_name ? ` - ${log.section_name}` : ''}`
      : '-';

    const finePaymentStatus =
      fineAssessed > 0 ? String(log.fine_statuses || '-') : '-';

    return {
      values: [
        idx + 1,
        log.circulation_no || '-',
        log.accession_no || '-',
        log.barcode_code || '-',
        log.book_title || '-',
        log.category_name || '-',
        `${log.book_unique_members || 1} Member(s) / ${log.book_total_borrows || 1}x Total`,
        String(log.member_name || '-').trim(),
        log.library_card_no || '-',
        log.member_type || '-',
        classSection,
        formatDateShort(log.issued_at),
        formatDateShort(log.due_date),
        Number(log.renewal_count || 0),
        isLost ? 'Not Returned (Lost)' : formatDateShort(log.returned_at),
        returnStatusLabel,
        daysPastDue,
        String(log.loan_status || '-').replace(/_/g, ' '),
        String(log.return_condition || log.copy_current_condition || '-').replace(/_/g, ' '),
        log.fine_nos || '-',
        log.fine_types ? String(log.fine_types).replace(/_/g, ' ') : '-',
        fineAssessed,
        finePaid,
        fineWaived,
        fineBalance,
        finePaymentStatus,
        log.remarks || '-',
      ],
      cellStyles: {
        15: isLost || (!isReturned && daysPastDue > 0) ? 8 : isReturned ? 9 : 4,
        17: isLost || log.loan_status === 'OVERDUE' ? 8 : log.loan_status === 'RETURNED' ? 9 : 4,
        25: fineBalance > 0 ? 8 : fineAssessed > 0 ? 9 : 4,
      },
    };
  });

  // Add Summary Row at the bottom of Sheet 1
  sheet1Rows.push({
    isSummary: true,
    values: [
      '',
      'TOTAL SUMMARY',
      `${logs.length} Record(s)`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      `Returned: ${summaryMetrics.returnedLoansCount ?? 0} | Out: ${
        summaryMetrics.activeLoansCount ?? 0
      } | Lost: ${summaryMetrics.lostLoansCount ?? 0}`,
      '',
      '',
      '',
      '',
      'TOTAL FINES:',
      totalAssessed,
      totalPaid,
      totalWaived,
      totalBalance,
      totalBalance > 0 ? 'BALANCE DUE' : 'ALL SETTLED',
      '',
    ],
  });

  // =========================================================
  // SHEET 2: MEMBER-WISE BORROWING & FINE SUMMARY
  // =========================================================
  const memberMap = new Map();
  logs.forEach((log) => {
    const cardKey = log.library_card_no || `MEM-${log.member_name}`;
    if (!memberMap.has(cardKey)) {
      memberMap.set(cardKey, {
        member_name: String(log.member_name || '-').trim(),
        library_card_no: log.library_card_no || '-',
        member_type: log.member_type || '-',
        class_section: log.class_name
          ? `${log.class_name}${log.section_name ? ` - ${log.section_name}` : ''}`
          : '-',
        total_borrowed: 0,
        returned_count: 0,
        active_count: 0,
        late_or_overdue_count: 0,
        lost_count: 0,
        fine_assessed: 0,
        fine_paid: 0,
        fine_waived: 0,
        fine_balance: 0,
        books_list: [],
      });
    }
    const entry = memberMap.get(cardKey);
    const isLost =
      log.loan_status === 'LOST_REPORTED' ||
      log.return_condition === 'LOST';
    const isReturned = Boolean(log.returned_at);
    const daysPastDue = Math.max(0, Number(log.days_past_due || 0));

    entry.total_borrowed += 1;
    if (isLost) {
      entry.lost_count += 1;
    } else if (isReturned) {
      entry.returned_count += 1;
    } else {
      entry.active_count += 1;
    }
    if (daysPastDue > 0 || log.loan_status === 'OVERDUE') {
      entry.late_or_overdue_count += 1;
    }

    entry.fine_assessed += Number(log.fine_assessed || 0);
    entry.fine_paid += Number(log.fine_paid || 0);
    entry.fine_waived += Number(log.fine_waived || 0);
    entry.fine_balance += Number(log.fine_balance || 0);
    if (log.book_title && !entry.books_list.includes(log.book_title)) {
      entry.books_list.push(log.book_title);
    }
  });

  const sheet2Columns = [
    { header: 'S.No.', width: 8, type: 'number' },
    { header: 'Member Name', width: 24 },
    { header: 'Library Card No.', width: 18 },
    { header: 'Member Type', width: 14 },
    { header: 'Class / Section', width: 16 },
    { header: 'Total Books Borrowed', width: 20, type: 'number' },
    { header: 'Returned Books', width: 16, type: 'number' },
    { header: 'Currently Checked Out', width: 20, type: 'number' },
    { header: 'Overdue / Late Loans', width: 20, type: 'number' },
    { header: 'Lost Books', width: 14, type: 'number' },
    { header: 'Total Fine Assessed (INR)', width: 22, type: 'currency' },
    { header: 'Total Fine Paid (INR)', width: 20, type: 'currency' },
    { header: 'Total Fine Waived (INR)', width: 20, type: 'currency' },
    { header: 'Fine Balance Due (INR)', width: 20, type: 'currency' },
    { header: 'Member Clearance Status', width: 24 },
    { header: 'Borrowed Book Titles', width: 42 },
  ];

  const memberList = Array.from(memberMap.values());
  const sheet2Rows = memberList.map((m, idx) => {
    const hasPendingIssues = m.active_count > 0 || m.fine_balance > 0;
    const clearanceText =
      m.fine_balance > 0
        ? `FINE DUE (INR ${m.fine_balance.toFixed(2)})`
        : m.active_count > 0
        ? `${m.active_count} BOOK(S) UNRETURNED`
        : 'CLEARED';

    return {
      values: [
        idx + 1,
        m.member_name,
        m.library_card_no,
        m.member_type,
        m.class_section,
        m.total_borrowed,
        m.returned_count,
        m.active_count,
        m.late_or_overdue_count,
        m.lost_count,
        m.fine_assessed,
        m.fine_paid,
        m.fine_waived,
        m.fine_balance,
        clearanceText,
        m.books_list.join('; '),
      ],
      cellStyles: {
        14: hasPendingIssues ? 8 : 9,
      },
    };
  });

  const sheet1Xml = buildWorksheetXml({
    title: `Shelf Stock Verification & Circulation Audit Report - Member Borrowing, Return, Lost & Fine Ledger`,
    subtitle: metaSubtitle,
    columns: sheet1Columns,
    rows: sheet1Rows,
  });

  const sheet2Xml = buildWorksheetXml({
    title: `Member-Wise Borrowing, Return, Lost Items & Fine Summary (${memberList.length} Members)`,
    subtitle: metaSubtitle,
    columns: sheet2Columns,
    rows: sheet2Rows,
  });

  const contentTypesXml = `${XML_HEADER}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `${XML_HEADER}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `${XML_HEADER}
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Member Borrowing &amp; Fine Ledger" sheetId="1" r:id="rId1"/>
    <sheet name="Member-Wise Summary" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `${XML_HEADER}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipBytes = createZipArchive([
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1Xml },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2Xml },
  ]);

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([zipBytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanAuditNo = String(auditNo).replace(/[^a-zA-Z0-9_-]/g, '_');
    link.href = url;
    link.download = `Library_Audit_Member_Ledger_${cleanAuditNo}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }

  return zipBytes;
};

const formatReportDate = (dateStr) => {
  if (!dateStr || String(dateStr).startsWith('0000')) return '-';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(dateStr);
  }
};

/**
 * Generates and downloads a styled Excel (.xlsx) workbook for the unified Academic Report.
 */
export const exportAcademicReportToExcel = ({
  summary = {},
  students = [],
  searchTerm = '',
}) => {
  const academicYear = summary.academicYear || 'All';
  const shift = summary.shift || 'All';
  const className = summary.className || 'All';
  const sectionName = summary.sectionName || 'All';
  const statusLabel = summary.status || 'All';
  const exportedOn = new Date().toLocaleDateString('en-GB');

  const titleParts = ['Academic Report'];
  if (className && className !== 'All' && className !== '-' && className !== '—') {
    titleParts.push(
      sectionName && sectionName !== 'All' && sectionName !== '-' && sectionName !== '—'
        ? `${className} (${sectionName})`
        : className
    );
  }
  const title = titleParts.join(' - ');

  const subtitleParts = [
    `Academic Year: ${academicYear}`,
    `Shift: ${shift}`,
    `Class: ${className}`,
    `Section: ${sectionName}`,
    `Status: ${statusLabel}`,
    `Total Students: ${students.length}`,
    `Exported On: ${exportedOn}`,
  ];
  if (searchTerm && String(searchTerm).trim()) {
    subtitleParts.push(`Search Filter: "${String(searchTerm).trim()}"`);
  }
  const subtitle = subtitleParts.join('  |  ');

  const columns = [
    { header: 'Sl No.', width: 8, type: 'number' },
    { header: 'Admission No.', width: 18 },
    { header: 'Roll No.', width: 12 },
    { header: 'Name', width: 26 },
    { header: 'Class', width: 16 },
    { header: 'Section', width: 14 },
    { header: 'Gender', width: 12 },
    { header: 'Parent Name', width: 24 },
    { header: 'Parent Phone', width: 16 },
    { header: 'Phone', width: 16 },
    { header: 'Email', width: 28 },
    { header: 'Admission Date', width: 16 },
    { header: 'DOB', width: 15 },
    { header: 'Status', width: 14 },
  ];

  let activeCount = 0;
  let inactiveCount = 0;
  let promotedCount = 0;
  let graduatedCount = 0;

  const rows = students.map((student, idx) => {
    const statusCode = Number(student.status);
    let statusLabelText = 'Inactive';
    let statusStyle = 8;

    if (statusCode === 1) {
      statusLabelText = 'Active';
      statusStyle = 9;
      activeCount += 1;
    } else if (statusCode === 3) {
      statusLabelText = 'Promoted';
      statusStyle = 6;
      promotedCount += 1;
    } else if (statusCode === 5) {
      statusLabelText = 'Graduated';
      statusStyle = 6;
      graduatedCount += 1;
    } else {
      inactiveCount += 1;
    }

    return {
      values: [
        idx + 1,
        student.admission_number || '-',
        student.roll_number || '-',
        String(student.full_name || '').trim() || '-',
        student.class_name || '-',
        student.section_name || '-',
        student.gender || '-',
        String(student.parent_name || '').trim() || '-',
        student.parent_phone || '-',
        student.phone || '-',
        student.email || '-',
        formatReportDate(student.admission_date),
        formatReportDate(student.date_of_birth),
        statusLabelText,
      ],
      cellStyles: {
        13: statusStyle,
      },
    };
  });

  const statusBreakdownParts = [
    `Active: ${activeCount}`,
    `Inactive: ${inactiveCount}`,
  ];
  if (promotedCount > 0) statusBreakdownParts.push(`Promoted: ${promotedCount}`);
  if (graduatedCount > 0) statusBreakdownParts.push(`Graduated: ${graduatedCount}`);

  rows.push({
    isSummary: true,
    values: [
      '',
      'TOTAL SUMMARY',
      '',
      `${students.length} Student(s)`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      statusBreakdownParts.join(' | '),
    ],
  });

  const sheet1Xml = buildWorksheetXml({
    title,
    subtitle,
    columns,
    rows,
  });

  const contentTypesXml = `${XML_HEADER}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `${XML_HEADER}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `${XML_HEADER}
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Academic Report" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `${XML_HEADER}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipBytes = createZipArchive([
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1Xml },
  ]);

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([zipBytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = [className, sectionName]
      .filter((v) => v && v !== 'All' && v !== '-' && v !== '—')
      .join('_')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const dateStamp = new Date().toISOString().split('T')[0];
    link.href = url;
    link.download = `Academic_Report${slug ? `_${slug}` : ''}_${dateStamp}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }

  return zipBytes;
};

/**
 * Shared helper to package a single-sheet styled .xlsx workbook and trigger browser download.
 */
const buildAndDownloadSingleSheetExcel = ({ sheetName, title, subtitle, columns, rows, filename }) => {
  const safeSheetName = String(sheetName || 'Report').replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'Report';
  const sheet1Xml = buildWorksheetXml({ title, subtitle, columns, rows });

  const contentTypesXml = `${XML_HEADER}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `${XML_HEADER}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `${XML_HEADER}
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `${XML_HEADER}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipBytes = createZipArchive([
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1Xml },
  ]);

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([zipBytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }

  return zipBytes;
};

/**
 * Generates and downloads a styled Excel (.xlsx) workbook for the Fee Collection & Dues Report.
 */
export const exportFeeReportToExcel = ({
  view = 'invoices',
  summary = {},
  records = [],
  filters = {},
}) => {
  const exportedOn = new Date().toLocaleDateString('en-GB');
  const dateStamp = new Date().toISOString().split('T')[0];

  if (view === 'payments') {
    const columns = [
      { header: 'Sl No.', width: 8, type: 'number' },
      { header: 'Receipt No.', width: 20 },
      { header: 'Transaction No.', width: 20 },
      { header: 'Invoice No.', width: 20 },
      { header: 'Admission No.', width: 16 },
      { header: 'Student Name', width: 24 },
      { header: 'Class / Section', width: 18 },
      { header: 'Payment Date', width: 15 },
      { header: 'Payment Method', width: 16 },
      { header: 'Reference No.', width: 18 },
      { header: 'Amount Paid (INR)', width: 18, type: 'currency' },
      { header: 'Late Fee (INR)', width: 16, type: 'currency' },
      { header: 'Status', width: 14 },
    ];

    let totalPaid = 0;
    let totalLate = 0;
    const rows = records.map((r, idx) => {
      const amt = Number(r.amount_paid || 0);
      const late = Number(r.late_fee_paid || 0);
      totalPaid += amt;
      totalLate += late;
      const isOk = String(r.status || '').toLowerCase() === 'success';
      const classSec = r.class_name
        ? `${r.class_name}${r.section_name ? ` - ${r.section_name}` : ''}`
        : '-';
      return {
        values: [
          idx + 1,
          r.receipt_no || '-',
          r.txn_no || '-',
          r.invoice_no || '-',
          r.admission_number || '-',
          r.student_name || '-',
          classSec,
          formatReportDate(r.payment_date),
          r.payment_method || '-',
          r.reference_no || '-',
          amt,
          late,
          r.status || 'Success',
        ],
        cellStyles: { 12: isOk ? 9 : 8 },
      };
    });

    rows.push({
      isSummary: true,
      values: [
        '',
        'TOTAL PAYMENTS',
        `${records.length} Receipt(s)`,
        '',
        '',
        '',
        '',
        '',
        '',
        'TOTAL:',
        totalPaid,
        totalLate,
        '',
      ],
    });

    const subtitle = [
      `View: Payment Collections`,
      filters.fromDate || filters.toDate
        ? `Date Range: ${filters.fromDate || 'Start'} to ${filters.toDate || 'Today'}`
        : null,
      filters.paymentMethod ? `Method: ${filters.paymentMethod}` : null,
      `Receipts: ${records.length}`,
      `Exported On: ${exportedOn}`,
    ]
      .filter(Boolean)
      .join('  |  ');

    return buildAndDownloadSingleSheetExcel({
      sheetName: 'Fee Payments Report',
      title: 'Fee Collection Report - Payment Receipts',
      subtitle,
      columns,
      rows,
      filename: `Fee_Payments_Report_${dateStamp}.xlsx`,
    });
  }

  const isDefaulters = view === 'defaulters';
  const columns = [
    { header: 'Sl No.', width: 8, type: 'number' },
    { header: 'Invoice No.', width: 20 },
    { header: 'Title', width: 22 },
    { header: 'Admission No.', width: 16 },
    { header: 'Student Name', width: 24 },
    { header: 'Class / Section', width: 18 },
    { header: 'Parent Contact', width: 22 },
    { header: 'Issue Date', width: 14 },
    { header: 'Due Date', width: 14 },
    { header: 'Total Amount (INR)', width: 18, type: 'currency' },
    { header: 'Paid Amount (INR)', width: 18, type: 'currency' },
    { header: 'Due Amount (INR)', width: 18, type: 'currency' },
    { header: 'Status', width: 14 },
  ];

  let sumTotal = 0;
  let sumPaid = 0;
  let sumDue = 0;
  const rows = records.map((r, idx) => {
    const tAmt = Number(r.total_amount || 0);
    const pAmt = Number(r.paid_amount || 0);
    const dAmt = Number(r.due_amount || 0);
    sumTotal += tAmt;
    sumPaid += pAmt;
    sumDue += dAmt;
    const statusLower = String(r.status || '').toLowerCase();
    const statusStyle = statusLower === 'paid' ? 9 : statusLower === 'overdue' || dAmt > 0 ? 8 : 4;
    const classSec = r.class_name
      ? `${r.class_name}${r.section_name ? ` - ${r.section_name}` : ''}`
      : '-';
    const parentContact = [r.parent_name, r.parent_phone || r.student_phone]
      .filter(Boolean)
      .join(' / ') || '-';
    return {
      values: [
        idx + 1,
        r.invoice_no || '-',
        r.title || '-',
        r.admission_number || '-',
        r.student_name || '-',
        classSec,
        parentContact,
        formatReportDate(r.issue_date),
        formatReportDate(r.due_date),
        tAmt,
        pAmt,
        dAmt,
        r.status || 'Unpaid',
      ],
      cellStyles: { 12: statusStyle },
    };
  });

  rows.push({
    isSummary: true,
    values: [
      '',
      'TOTAL SUMMARY',
      `${records.length} Invoice(s)`,
      '',
      '',
      '',
      '',
      '',
      'TOTAL:',
      sumTotal,
      sumPaid,
      sumDue,
      `Collection: ${summary.collectionRatePct ?? 0}%`,
    ],
  });

  const subtitle = [
    `View: ${isDefaulters ? 'Fee Defaulters & Pending Dues' : 'Invoices & Dues'}`,
    `Invoiced: INR ${Number(summary.totalInvoiced || sumTotal).toFixed(2)}`,
    `Collected: INR ${Number(summary.totalCollected || sumPaid).toFixed(2)}`,
    `Outstanding: INR ${Number(summary.totalDue || sumDue).toFixed(2)}`,
    `Exported On: ${exportedOn}`,
  ].join('  |  ');

  return buildAndDownloadSingleSheetExcel({
    sheetName: isDefaulters ? 'Fee Defaulters' : 'Fee Invoices Report',
    title: isDefaulters ? 'Fee Defaulters & Pending Dues Report' : 'Fee Collection & Invoices Report',
    subtitle,
    columns,
    rows,
    filename: `Fee_${isDefaulters ? 'Defaulters' : 'Invoices'}_Report_${dateStamp}.xlsx`,
  });
};

/**
 * Generates and downloads a styled Excel (.xlsx) workbook for the Exam Result & Analytics Report.
 */
export const exportExamReportToExcel = ({ summary = {}, records = [], filters = {} }) => {
  const exportedOn = new Date().toLocaleDateString('en-GB');
  const dateStamp = new Date().toISOString().split('T')[0];

  const columns = [
    { header: 'Rank', width: 8, type: 'number' },
    { header: 'Admission No.', width: 16 },
    { header: 'Roll No.', width: 12 },
    { header: 'Student Name', width: 24 },
    { header: 'Exam', width: 22 },
    { header: 'Class / Section', width: 18 },
    { header: 'Academic Year', width: 16 },
    { header: 'Marks Obtained', width: 16, type: 'number' },
    { header: 'Max Marks', width: 14, type: 'number' },
    { header: 'Percentage (%)', width: 16, type: 'currency' },
    { header: 'Grade', width: 10 },
    { header: 'Result', width: 14 },
  ];

  const rows = records.map((r, idx) => {
    const code = Number(r.result_status);
    const label = r.result_label || (code === 1 ? 'Pass' : code === 2 ? 'Fail' : 'Pending');
    const style = code === 1 ? 9 : code === 2 ? 8 : 6;
    const classSec = r.class_name
      ? `${r.class_name}${r.section_name ? ` - ${r.section_name}` : ''}`
      : '-';
    return {
      values: [
        r.rank || idx + 1,
        r.admission_number || '-',
        r.roll_number || '-',
        r.student_name || '-',
        r.exam_name || '-',
        classSec,
        r.academic_year || '-',
        Number(r.total_marks || 0),
        Number(r.max_marks || 0),
        Number(r.percentage || 0),
        r.grade_name || '-',
        label,
      ],
      cellStyles: { 11: style },
    };
  });

  rows.push({
    isSummary: true,
    values: [
      '',
      'SUMMARY',
      '',
      `${records.length} Student(s)`,
      '',
      '',
      '',
      '',
      'AVG %:',
      Number(summary.averagePercentage || 0),
      '',
      `Pass: ${summary.passedCount ?? 0} | Fail: ${summary.failedCount ?? 0} (${summary.passPercentage ?? 0}%)`,
    ],
  });

  const subtitle = [
    filters.examLabel ? `Exam: ${filters.examLabel}` : 'Exam: All',
    `Appeared: ${summary.totalAppeared ?? records.length}`,
    `Passed: ${summary.passedCount ?? 0}`,
    `Failed: ${summary.failedCount ?? 0}`,
    `Pass Rate: ${summary.passPercentage ?? 0}%`,
    `Avg: ${summary.averagePercentage ?? 0}%`,
    `Exported On: ${exportedOn}`,
  ].join('  |  ');

  const slug = filters.examLabel
    ? `_${String(filters.examLabel).replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')}`
    : '';

  return buildAndDownloadSingleSheetExcel({
    sheetName: 'Exam Result Report',
    title: `Exam Result & Analytics Report${filters.examLabel ? ` - ${filters.examLabel}` : ''}`,
    subtitle,
    columns,
    rows,
    filename: `Exam_Result_Report${slug}_${dateStamp}.xlsx`,
  });
};

/**
 * Generates and downloads a styled Excel (.xlsx) workbook for the Payroll & Salary Payout Report.
 */
export const exportPayrollReportToExcel = ({ summary = {}, records = [], filters = {} }) => {
  const exportedOn = new Date().toLocaleDateString('en-GB');
  const dateStamp = new Date().toISOString().split('T')[0];

  const columns = [
    { header: 'Sl No.', width: 8, type: 'number' },
    { header: 'Employee Code', width: 16 },
    { header: 'Employee Name', width: 24 },
    { header: 'Category', width: 14 },
    { header: 'Role', width: 18 },
    { header: 'Transaction ID', width: 24 },
    { header: 'Payment Date', width: 15 },
    { header: 'Basic Salary (INR)', width: 18, type: 'currency' },
    { header: 'Deductions (INR)', width: 18, type: 'currency' },
    { header: 'Net Salary (INR)', width: 18, type: 'currency' },
    { header: 'Payment Status', width: 16 },
  ];

  let sumBasic = 0;
  let sumDed = 0;
  let sumNet = 0;
  const rows = records.map((r, idx) => {
    const basic = Number(r.basic_salary || 0);
    const ded = Number(r.total_deductions || 0);
    const net = Number(r.net_salary || 0);
    sumBasic += basic;
    sumDed += ded;
    sumNet += net;
    const code = Number(r.payment_status);
    const label = r.payment_status_label || (code === 1 ? 'Paid' : code === 2 ? 'Pending' : 'Failed');
    const style = code === 1 ? 9 : code === 3 ? 8 : 6;
    return {
      values: [
        idx + 1,
        r.employee_code || '-',
        r.employee_name || '-',
        r.employee_type || '-',
        r.role_name || '-',
        r.transaction_id || '-',
        formatReportDate(r.payment_date),
        basic,
        ded,
        net,
        label,
      ],
      cellStyles: { 10: style },
    };
  });

  rows.push({
    isSummary: true,
    values: [
      '',
      'TOTAL PAYROLL',
      `${records.length} Record(s)`,
      '',
      '',
      '',
      'TOTAL:',
      sumBasic,
      sumDed,
      sumNet,
      `Paid: ${summary.paidCount ?? 0} | Pending: ${summary.pendingCount ?? 0} | Failed: ${summary.failedCount ?? 0}`,
    ],
  });

  const subtitle = [
    filters.salaryMonth ? `Salary Month: ${filters.salaryMonth}` : 'Period: All Months',
    `Records: ${records.length}`,
    `Total Net Payout: INR ${Number(summary.totalNetSalary || sumNet).toFixed(2)}`,
    `Paid: ${summary.paidCount ?? 0}`,
    `Pending: ${summary.pendingCount ?? 0}`,
    `Exported On: ${exportedOn}`,
  ].join('  |  ');

  const slug = filters.salaryMonth ? `_${filters.salaryMonth}` : '';

  return buildAndDownloadSingleSheetExcel({
    sheetName: 'Payroll Report',
    title: `Payroll & Salary Payout Report${filters.salaryMonth ? ` (${filters.salaryMonth})` : ''}`,
    subtitle,
    columns,
    rows,
    filename: `Payroll_Report${slug}_${dateStamp}.xlsx`,
  });
};
