import {
  Document,
  Page,
  View,
  Text,
  Image,
  StyleSheet,
} from '@react-pdf/renderer';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    backgroundColor: '#ffffff',
  },
  pageContainer: {
    position: 'relative',
    width: '100%',
    height: '100%',
  },
  borderImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    objectFit: 'fill',
  },
  watermarkLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  watermarkImage: {
    width: 340,
    height: 340,
    objectFit: 'contain',
    opacity: 0.12,
  },
  borderedContent: {
    flex: 1,
    paddingTop: 64,
    paddingBottom: 60,
    paddingHorizontal: 62,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  plainFrame: {
    flex: 1,
    margin: 24,
    borderWidth: 2,
    borderColor: '#0c2340',
    padding: 36,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  topMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  metaText: {
    fontSize: 9,
    fontWeight: 600,
    color: '#475569',
  },
  headerCenter: {
    alignItems: 'center',
    marginBottom: 14,
  },
  schoolName: {
    fontSize: 19,
    fontWeight: 700,
    color: '#0c2340',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  schoolBoard: {
    fontSize: 10.5,
    fontWeight: 600,
    color: '#334155',
    textAlign: 'center',
    marginTop: 3,
  },
  schoolSub: {
    fontSize: 9.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 2.5,
  },
  headingBox: {
    alignSelf: 'center',
    borderWidth: 1.5,
    borderColor: '#b48a3e',
    borderRadius: 4,
    paddingVertical: 7,
    paddingHorizontal: 24,
    marginTop: 6,
    marginBottom: 14,
  },
  heading: {
    fontSize: 16,
    fontWeight: 700,
    color: '#8a621c',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  shortDescription: {
    fontSize: 10.5,
    fontStyle: 'italic',
    color: '#475569',
    textAlign: 'center',
    marginBottom: 14,
    paddingHorizontal: 16,
    lineHeight: 1.5,
  },
  bodyWrap: {
    paddingHorizontal: 10,
    marginTop: 6,
  },
  paragraph: {
    fontSize: 11.5,
    lineHeight: 1.75,
    color: '#1e293b',
    marginBottom: 9,
  },
  emptySpacer: {
    height: 8,
  },
  h1: {
    fontSize: 17,
    fontWeight: 700,
    color: '#0c2340',
    lineHeight: 1.4,
    marginTop: 6,
    marginBottom: 8,
  },
  h2: {
    fontSize: 15,
    fontWeight: 700,
    color: '#0c2340',
    lineHeight: 1.4,
    marginTop: 6,
    marginBottom: 7,
  },
  h3: {
    fontSize: 13.5,
    fontWeight: 700,
    color: '#0c2340',
    lineHeight: 1.4,
    marginTop: 5,
    marginBottom: 6,
  },
  h4: {
    fontSize: 12,
    fontWeight: 700,
    color: '#0c2340',
    lineHeight: 1.4,
    marginTop: 4,
    marginBottom: 5,
  },
  highlight: {
    fontWeight: 700,
    color: '#0c2340',
  },
  link: {
    color: '#1d4ed8',
    textDecoration: 'underline',
  },
  code: {
    backgroundColor: '#f1f5f9',
    color: '#0f172a',
    fontSize: 10,
  },
  mark: {
    backgroundColor: '#fef08a',
  },
  listWrap: {
    marginBottom: 8,
    paddingLeft: 12,
  },
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  listMarker: {
    width: 18,
    fontSize: 11.5,
    lineHeight: 1.7,
    fontWeight: 600,
    color: '#334155',
  },
  listItemBody: {
    flex: 1,
  },
  listItemText: {
    fontSize: 11.5,
    lineHeight: 1.7,
    color: '#1e293b',
    marginBottom: 2,
  },
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: '#b48a3e',
    backgroundColor: '#f8fafc',
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginVertical: 6,
  },
  hr: {
    height: 1,
    backgroundColor: '#cbd5e1',
    marginVertical: 10,
  },
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    marginVertical: 8,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.6,
    borderBottomColor: '#cbd5e1',
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  tableHeaderCell: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRightWidth: 0.6,
    borderRightColor: '#cbd5e1',
  },
  tableCell: {
    flex: 1,
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRightWidth: 0.6,
    borderRightColor: '#cbd5e1',
  },
  tableCellLast: {
    borderRightWidth: 0,
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: 700,
    color: '#0f172a',
    lineHeight: 1.4,
  },
  tableCellText: {
    fontSize: 10,
    color: '#1e293b',
    lineHeight: 1.4,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 28,
    paddingHorizontal: 12,
  },
  sealBox: {
    width: 120,
    alignItems: 'center',
  },
  sigBox: {
    width: 170,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#0c2340',
    marginBottom: 5,
  },
  sigTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    color: '#0c2340',
    textAlign: 'center',
  },
  sigSub: {
    fontSize: 8.5,
    color: '#64748b',
    textAlign: 'center',
  },
});

const formatCertDate = (raw) => {
  if (!raw) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const d = String(raw.getDate()).padStart(2, '0');
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const y = raw.getFullYear();
    return `${d}/${m}/${y}`;
  }
  const str = String(raw).trim();
  if (!str) return '';
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const d = String(parsed.getDate()).padStart(2, '0');
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const y = parsed.getFullYear();
    return `${d}/${m}/${y}`;
  }
  return str;
};

const getStudentBindings = (cert) => {
  const fullName = `${cert.first_name || ''} ${cert.last_name || ''}`.trim();
  const guardian = String(cert.guardian_name || cert.father_name || '').trim();
  const dob = formatCertDate(cert.date_of_birth);
  const clsName = String(cert.class_name || '').trim();
  const secName = String(cert.section_name || '').trim();
  const rollNo =
    cert.roll_number !== undefined && cert.roll_number !== null && String(cert.roll_number).trim()
      ? String(cert.roll_number).trim()
      : '';
  const admNo = String(cert.admission_number || cert.admission_no || '').trim();
  const admDate = formatCertDate(cert.admission_date);
  const issueDate = formatCertDate(cert.certificate_date || cert.date);
  const leavingDate = formatCertDate(cert.leaving_date || cert.certificate_date || cert.date);
  const academicYear = String(
    cert.academic_year_name ||
      (cert.academic_year && !/^\d+$/.test(String(cert.academic_year)) ? cert.academic_year : '')
  ).trim();
  const city = String(cert.city || '').trim();
  const state = String(cert.state || '').trim();
  const country = String(cert.country || '').trim();
  const place = String(cert.school_city || cert.city || '').trim();

  return {
    name: fullName,
    student_name: fullName,
    guardian_name: guardian,
    father_name: guardian,
    date_of_birth: dob,
    dob,
    class: clsName,
    class_name: clsName,
    section: secName,
    section_name: secName,
    roll_number: rollNo,
    roll_no: rollNo,
    admission_no: admNo,
    admission_number: admNo,
    admission_date: admDate,
    leaving_date: leavingDate,
    academic_year: academicYear,
    date: issueDate,
    issue_date: issueDate,
    city,
    state,
    country,
    place,
  };
};

const PLACEHOLDER_REGEX = /\{\{\s*([a-z_]+)\s*\}\}/gi;

const parseCssFontSizeToPt = (rawValue) => {
  if (!rawValue) return null;
  const match = String(rawValue).trim().match(/^(\d+(?:\.\d+)?)(px|pt|rem|em)$/i);
  if (!match) return null;
  const numeric = Number(match[1]);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const unit = match[2].toLowerCase();
  let pt = numeric;
  if (unit === 'px') pt = numeric * 0.75;
  else if (unit === 'rem' || unit === 'em') pt = numeric * 11.5;
  return Math.min(36, Math.max(8, Math.round(pt * 10) / 10));
};

const mapCssFontFamilyToPdf = (rawValue) => {
  if (!rawValue) return null;
  const normalized = String(rawValue).replace(/['"]+/g, '').trim().toLowerCase();
  if (!normalized) return null;
  if (/\b(courier|consolas|monaco|menlo|monospace)\b/.test(normalized)) {
    return 'Courier';
  }
  if (
    /\b(times|georgia|garamond|palatino|cambria)\b/.test(normalized) ||
    /(?:^|,\s*)serif\s*$/.test(normalized)
  ) {
    return 'Times-Roman';
  }
  return 'NotoSans';
};

const buildInlineStyle = (marks = {}, isHighlight = false) => {
  const styleObj = {};
  if (marks.bold || isHighlight) styleObj.fontWeight = 700;
  if (marks.italic) styleObj.fontStyle = 'italic';
  if (marks.fontFamily) styleObj.fontFamily = marks.fontFamily;
  if (marks.fontSize) styleObj.fontSize = marks.fontSize;
  if (marks.underline && marks.strike) {
    styleObj.textDecoration = 'underline line-through';
  } else if (marks.underline) {
    styleObj.textDecoration = 'underline';
  } else if (marks.strike) {
    styleObj.textDecoration = 'line-through';
  }
  if (marks.link) {
    styleObj.color = '#1d4ed8';
    styleObj.textDecoration = 'underline';
  }
  if (isHighlight) {
    styleObj.color = '#0c2340';
  }
  if (marks.code) {
    styleObj.backgroundColor = '#f1f5f9';
    if (!marks.fontSize) styleObj.fontSize = 10;
  }
  if (marks.mark) {
    styleObj.backgroundColor = '#fef08a';
  }
  return styleObj;
};

const renderTextWithPlaceholders = (text, bindings, marks, keyPrefix) => {
  if (!text) return [];
  const normalized = String(text).replace(/\u00A0/g, ' ');
  const nodes = [];
  let lastIndex = 0;
  let match;
  PLACEHOLDER_REGEX.lastIndex = 0;

  while ((match = PLACEHOLDER_REGEX.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      const literal = normalized.slice(lastIndex, match.index);
      const inlineStyle = buildInlineStyle(marks, false);
      nodes.push(
        Object.keys(inlineStyle).length > 0 ? (
          <Text key={`${keyPrefix}-t-${lastIndex}`} style={inlineStyle}>
            {literal}
          </Text>
        ) : (
          literal
        )
      );
    }

    const tokenKey = String(match[1] || '').toLowerCase();
    const boundVal = Object.prototype.hasOwnProperty.call(bindings, tokenKey)
      ? bindings[tokenKey]
      : '';
    if (boundVal) {
      nodes.push(
        <Text
          key={`${keyPrefix}-p-${match.index}`}
          style={buildInlineStyle(marks, true)}
        >
          {boundVal}
        </Text>
      );
    }
    lastIndex = PLACEHOLDER_REGEX.lastIndex;
  }

  if (lastIndex < normalized.length) {
    const tail = normalized.slice(lastIndex);
    const inlineStyle = buildInlineStyle(marks, false);
    nodes.push(
      Object.keys(inlineStyle).length > 0 ? (
        <Text key={`${keyPrefix}-e-${lastIndex}`} style={inlineStyle}>
          {tail}
        </Text>
      ) : (
        tail
      )
    );
  }

  return nodes;
};

const getElementAlign = (el) => {
  if (!el) return null;
  const styleAttr = el.getAttribute ? el.getAttribute('style') || '' : '';
  const alignMatch = styleAttr.match(/text-align\s*:\s*(left|center|right|justify)/i);
  if (alignMatch) return alignMatch[1].toLowerCase();
  const alignAttr = el.getAttribute ? el.getAttribute('align') || '' : '';
  if (/^(left|center|right|justify)$/i.test(alignAttr.trim())) {
    return alignAttr.trim().toLowerCase();
  }
  return null;
};

const renderInlineChildren = (domNodes, bindings, marks = {}, keyPrefix = 'in') => {
  const out = [];
  Array.from(domNodes || []).forEach((node, idx) => {
    const k = `${keyPrefix}-${idx}`;
    if (node.nodeType === 3) {
      out.push(...renderTextWithPlaceholders(node.nodeValue || '', bindings, marks, k));
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();

    if (tag === 'br') {
      out.push('\n');
      return;
    }

    const nextMarks = { ...marks };
    if (tag === 'strong' || tag === 'b') nextMarks.bold = true;
    else if (tag === 'em' || tag === 'i') nextMarks.italic = true;
    else if (tag === 'u') nextMarks.underline = true;
    else if (tag === 's' || tag === 'del' || tag === 'strike') nextMarks.strike = true;
    else if (tag === 'a') nextMarks.link = true;
    else if (tag === 'code') nextMarks.code = true;
    else if (tag === 'mark') nextMarks.mark = true;

    const styleAttr = node.getAttribute('style') || '';
    if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(styleAttr)) nextMarks.bold = true;
    if (/font-style\s*:\s*italic/i.test(styleAttr)) nextMarks.italic = true;
    if (/text-decoration[^;]*underline/i.test(styleAttr)) nextMarks.underline = true;
    if (/text-decoration[^;]*line-through/i.test(styleAttr)) nextMarks.strike = true;

    const fontSizeMatch = styleAttr.match(/font-size\s*:\s*([^;]+)/i);
    if (fontSizeMatch) {
      const parsedSize = parseCssFontSizeToPt(fontSizeMatch[1]);
      if (parsedSize) nextMarks.fontSize = parsedSize;
    }

    const fontFamilyMatch = styleAttr.match(/font-family\s*:\s*([^;]+)/i);
    if (fontFamilyMatch) {
      const mappedFamily = mapCssFontFamilyToPdf(fontFamilyMatch[1]);
      if (mappedFamily) nextMarks.fontFamily = mappedFamily;
    }

    out.push(...renderInlineChildren(node.childNodes, bindings, nextMarks, k));
  });
  return out;
};

const hasVisibleInlineContent = (inlineNodes) =>
  inlineNodes.some((n) => {
    if (typeof n === 'string') return n.replace(/\n/g, '').trim().length > 0;
    return Boolean(n);
  });

const BLOCK_TAGS = new Set([
  'p',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'blockquote',
  'hr',
  'table',
  'pre',
]);

const renderBlockNode = (node, bindings, keyPrefix, inheritedMarks = {}, inListItem = false) => {
  if (node.nodeType === 3) {
    const raw = (node.nodeValue || '').trim();
    if (!raw) return null;
    const inline = renderTextWithPlaceholders(node.nodeValue || '', bindings, inheritedMarks, keyPrefix);
    if (!hasVisibleInlineContent(inline)) return null;
    return (
      <Text key={keyPrefix} style={inListItem ? styles.listItemText : styles.paragraph}>
        {inline}
      </Text>
    );
  }

  if (node.nodeType !== 1) return null;
  const tag = node.tagName.toLowerCase();
  const align = getElementAlign(node);
  const alignStyle = align ? { textAlign: align } : null;

  if (tag === 'hr') {
    return <View key={keyPrefix} style={styles.hr} />;
  }

  if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
    const headingStyle =
      tag === 'h1'
        ? styles.h1
        : tag === 'h2'
        ? styles.h2
        : tag === 'h3'
        ? styles.h3
        : styles.h4;
    const inline = renderInlineChildren(
      node.childNodes,
      bindings,
      { ...inheritedMarks, bold: true },
      keyPrefix
    );
    if (!hasVisibleInlineContent(inline)) return null;
    return (
      <Text key={keyPrefix} style={[headingStyle, alignStyle]}>
        {inline}
      </Text>
    );
  }

  if (tag === 'p' || tag === 'pre') {
    const inline = renderInlineChildren(node.childNodes, bindings, inheritedMarks, keyPrefix);
    if (!hasVisibleInlineContent(inline)) {
      return inListItem ? null : <View key={keyPrefix} style={styles.emptySpacer} />;
    }
    return (
      <Text
        key={keyPrefix}
        style={[inListItem ? styles.listItemText : styles.paragraph, alignStyle]}
      >
        {inline}
      </Text>
    );
  }

  if (tag === 'div') {
    const hasBlockChild = Array.from(node.childNodes).some(
      (c) => c.nodeType === 1 && BLOCK_TAGS.has(c.tagName.toLowerCase())
    );
    if (hasBlockChild) {
      return (
        <View key={keyPrefix}>
          {Array.from(node.childNodes).map((child, idx) =>
            renderBlockNode(child, bindings, `${keyPrefix}-d-${idx}`, inheritedMarks, inListItem)
          )}
        </View>
      );
    }
    const inline = renderInlineChildren(node.childNodes, bindings, inheritedMarks, keyPrefix);
    if (!hasVisibleInlineContent(inline)) return null;
    return (
      <Text
        key={keyPrefix}
        style={[inListItem ? styles.listItemText : styles.paragraph, alignStyle]}
      >
        {inline}
      </Text>
    );
  }

  if (tag === 'blockquote') {
    return (
      <View key={keyPrefix} style={styles.blockquote}>
        {Array.from(node.childNodes).map((child, idx) =>
          renderBlockNode(
            child,
            bindings,
            `${keyPrefix}-bq-${idx}`,
            { ...inheritedMarks, italic: true },
            false
          )
        )}
      </View>
    );
  }

  if (tag === 'ul' || tag === 'ol') {
    const items = Array.from(node.children || []).filter(
      (c) => c.tagName && c.tagName.toLowerCase() === 'li'
    );
    if (items.length === 0) return null;
    return (
      <View key={keyPrefix} style={styles.listWrap}>
        {items.map((li, liIdx) => {
          const marker = tag === 'ol' ? `${liIdx + 1}.` : '•';
          const hasBlockChild = Array.from(li.childNodes).some(
            (c) => c.nodeType === 1 && BLOCK_TAGS.has(c.tagName.toLowerCase())
          );
          return (
            <View key={`${keyPrefix}-li-${liIdx}`} style={styles.listItemRow}>
              <Text style={styles.listMarker}>{marker}</Text>
              <View style={styles.listItemBody}>
                {hasBlockChild ? (
                  Array.from(li.childNodes).map((child, cIdx) =>
                    renderBlockNode(
                      child,
                      bindings,
                      `${keyPrefix}-li-${liIdx}-c-${cIdx}`,
                      inheritedMarks,
                      true
                    )
                  )
                ) : (
                  <Text style={[styles.listItemText, getElementAlign(li) ? { textAlign: getElementAlign(li) } : null]}>
                    {renderInlineChildren(
                      li.childNodes,
                      bindings,
                      inheritedMarks,
                      `${keyPrefix}-li-${liIdx}-in`
                    )}
                  </Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
    );
  }

  if (tag === 'table') {
    const trNodes = Array.from(node.querySelectorAll('tr'));
    if (trNodes.length === 0) return null;
    return (
      <View key={keyPrefix} style={styles.table}>
        {trNodes.map((tr, rIdx) => {
          const cells = Array.from(tr.children || []).filter((c) => {
            const ct = c.tagName?.toLowerCase();
            return ct === 'th' || ct === 'td';
          });
          if (cells.length === 0) return null;
          return (
            <View
              key={`${keyPrefix}-tr-${rIdx}`}
              style={[styles.tableRow, rIdx === trNodes.length - 1 && styles.tableRowLast]}
            >
              {cells.map((cell, cIdx) => {
                const isHeader = cell.tagName.toLowerCase() === 'th';
                const cellAlign = getElementAlign(cell);
                const inline = renderInlineChildren(
                  cell.childNodes,
                  bindings,
                  { ...inheritedMarks, bold: inheritedMarks.bold || isHeader },
                  `${keyPrefix}-tr-${rIdx}-c-${cIdx}`
                );
                return (
                  <View
                    key={`${keyPrefix}-tr-${rIdx}-td-${cIdx}`}
                    style={[
                      isHeader ? styles.tableHeaderCell : styles.tableCell,
                      cIdx === cells.length - 1 && styles.tableCellLast,
                    ]}
                  >
                    <Text
                      style={[
                        isHeader ? styles.tableHeaderText : styles.tableCellText,
                        cellAlign ? { textAlign: cellAlign } : null,
                      ]}
                    >
                      {hasVisibleInlineContent(inline) ? inline : ' '}
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
    );
  }

  // Fallback for unexpected inline element at root
  const inline = renderInlineChildren([node], bindings, inheritedMarks, keyPrefix);
  if (!hasVisibleInlineContent(inline)) return null;
  return (
    <Text key={keyPrefix} style={inListItem ? styles.listItemText : styles.paragraph}>
      {inline}
    </Text>
  );
};

const renderCertificateRichBody = (rawDescription, cert) => {
  if (!rawDescription || !String(rawDescription).trim()) {
    return null;
  }

  const source = String(rawDescription);
  const bindings = getStudentBindings(cert);
  const hasHtml = /<[a-z][\s\S]*>/i.test(source);

  if (hasHtml && typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const parsedDoc = parser.parseFromString(source, 'text/html');
    const blocks = Array.from(parsedDoc.body.childNodes)
      .map((node, idx) => renderBlockNode(node, bindings, `blk-${idx}`))
      .filter(Boolean);
    if (blocks.length > 0) {
      return blocks;
    }
  }

  // Plain-text template support: preserve both paragraph breaks and intentional line breaks
  return source
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((para, pIdx) => {
      const trimmedPara = para.trim();
      if (!trimmedPara) return null;
      const lines = trimmedPara.split('\n');
      const inlineRuns = [];
      lines.forEach((line, lIdx) => {
        if (lIdx > 0) inlineRuns.push('\n');
        inlineRuns.push(
          ...renderTextWithPlaceholders(line.trim(), bindings, {}, `pt-${pIdx}-${lIdx}`)
        );
      });
      return (
        <Text key={`pt-${pIdx}`} style={styles.paragraph}>
          {inlineRuns}
        </Text>
      );
    })
    .filter(Boolean);
};

const CertificateInner = ({ cert }) => {
  const serialNo = cert.id ? `CERT-${String(cert.id).padStart(5, '0')}` : '';
  const issueDate = formatCertDate(cert.certificate_date || cert.date);
  const heading = String(cert.certificate_heading || cert.template_name || '').trim();
  const shortDesc = String(cert.short_description || '').trim();
  const rawBody = cert.template_description || cert.certificate_description || cert.description || '';
  const bodyNodes = renderCertificateRichBody(rawBody, cert);
  const certifiedBy = String(cert.certified_by || '').trim();
  const affiliation = String(cert.affiliation_board || cert.affiliation || '').trim();

  return (
    <>
      <View>
        {(Boolean(serialNo) || Boolean(issueDate)) && (
          <View style={styles.topMetaRow}>
            <Text style={styles.metaText}>{serialNo ? `Ref / Serial No: ${serialNo}` : ''}</Text>
            <Text style={styles.metaText}>{issueDate ? `Date: ${issueDate}` : ''}</Text>
          </View>
        )}

        <View style={styles.headerCenter}>
          {Boolean(cert.school_name) && (
            <Text style={styles.schoolName}>{cert.school_name}</Text>
          )}
          {Boolean(affiliation) && (
            <Text style={styles.schoolBoard}>{affiliation}</Text>
          )}
          {Boolean(cert.school_address) && (
            <Text style={styles.schoolSub}>{cert.school_address}</Text>
          )}
          {Boolean(cert.school_code) && (
            <Text style={styles.schoolSub}>School Code: {cert.school_code}</Text>
          )}
        </View>

        {Boolean(heading) && (
          <View style={styles.headingBox}>
            <Text style={styles.heading}>{heading}</Text>
          </View>
        )}
        {Boolean(shortDesc) && <Text style={styles.shortDescription}>{shortDesc}</Text>}

        {Boolean(bodyNodes) && <View style={styles.bodyWrap}>{bodyNodes}</View>}
      </View>

      {Boolean(certifiedBy) && (
        <View style={styles.footerRow}>
          <View style={styles.sealBox}>
            <Text style={styles.sigSub}>School Seal</Text>
          </View>
          <View style={styles.sigBox}>
            <View style={styles.sigLine} />
            <Text style={styles.sigTitle}>{certifiedBy}</Text>
            <Text style={styles.sigSub}>Authorized Signatory</Text>
          </View>
        </View>
      )}
    </>
  );
};

const CertificatePage = ({ cert }) => (
  <Page size="A4" style={styles.page} wrap={false}>
    <View style={styles.pageContainer}>
      {Boolean(cert.border_image_data_uri) && (
        <Image src={cert.border_image_data_uri} style={styles.borderImage} />
      )}
      {Boolean(cert.school_logo_data_uri) && (
        <View style={styles.watermarkLayer}>
          <Image src={cert.school_logo_data_uri} style={styles.watermarkImage} />
        </View>
      )}
      <View style={cert.border_image_data_uri ? styles.borderedContent : styles.plainFrame}>
        <CertificateInner cert={cert} />
      </View>
    </View>
  </Page>
);

const CertificateDocument = ({ certificates = [] }) => {
  const list = (Array.isArray(certificates) ? certificates : [certificates]).filter(Boolean);
  return (
    <Document title={`Student Certificates (${list.length})`} creator="Growvidya School ERP">
      {list.map((cert, idx) => (
        <CertificatePage key={`cert-${cert.id || idx}`} cert={cert} />
      ))}
    </Document>
  );
};

export default CertificateDocument;
