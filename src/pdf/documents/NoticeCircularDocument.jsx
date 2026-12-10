import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { formatReceiptDate } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 10,
    color: '#1e293b',
    backgroundColor: '#ffffff',
    padding: 40,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#0c2340',
    paddingBottom: 12,
    marginBottom: 14,
  },
  schoolName: {
    fontSize: 18,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  schoolSub: {
    fontSize: 9,
    color: '#64748b',
    marginTop: 3,
    textAlign: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  metaText: {
    fontSize: 9,
    fontWeight: 600,
    color: '#475569',
  },
  badgeWrap: {
    alignItems: 'center',
    marginBottom: 14,
  },
  badge: {
    backgroundColor: '#0c2340',
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 1.4,
    paddingVertical: 4,
    paddingHorizontal: 18,
    borderRadius: 3,
    textTransform: 'uppercase',
  },
  subject: {
    fontSize: 13.5,
    fontWeight: 700,
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 16,
    textDecoration: 'underline',
  },
  paragraph: {
    fontSize: 10.5,
    lineHeight: 1.75,
    color: '#1e293b',
    textAlign: 'justify',
    marginBottom: 10,
  },
  audienceBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 8,
    marginTop: 14,
  },
  sigWrap: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 36,
  },
  sigCol: {
    width: 170,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 24,
    borderBottomWidth: 0.75,
    borderBottomColor: '#64748b',
    marginBottom: 4,
  },
  sigText: {
    fontSize: 9.5,
    fontWeight: 700,
    color: '#0c2340',
  },
  sigSub: {
    fontSize: 8,
    color: '#64748b',
  },
});

const htmlToParagraphs = (rawHtml) => {
  if (!rawHtml) return ['No notice content provided.'];
  const plain = String(rawHtml)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n\n────────────────────────\n\n')
    .replace(/<\/(p|div|h[1-6]|blockquote|table)>/gi, '\n\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/<[^>]+>/g, '');
  const list = plain
    .split(/\n\s*\n+/)
    .map((p) =>
      p
        .split('\n')
        .map((line) => line.replace(/\s*\|\s*$/, '').replace(/[ \t]+/g, ' ').trim())
        .filter(Boolean)
        .join('\n')
    )
    .filter(Boolean);
  return list.length > 0 ? list : ['No notice content provided.'];
};

const NoticeCircularDocument = ({
  notice = {},
  schoolName = 'Growvidya School',
  schoolAddress = '',
  recipients = [],
}) => {
  const refNo = notice.id ? `NOTICE-${String(notice.id).padStart(4, '0')}` : 'OFFICIAL NOTICE';
  const noticeDate = formatReceiptDate(notice.notice_date || notice.publish_date || notice.created_at);
  const paragraphs = htmlToParagraphs(notice.message || notice.description || notice.content);

  return (
    <Document
      title={`Notice - ${notice.title || refNo}`}
      creator="Growvidya School ERP"
    >
      <Page size="A4" style={styles.page}>
        <View>
          <View style={styles.header}>
            <Text style={styles.schoolName}>{notice.school_name || schoolName}</Text>
            {Boolean(notice.school_address || schoolAddress) && (
              <Text style={styles.schoolSub}>{notice.school_address || schoolAddress}</Text>
            )}
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.metaText}>Ref No: {refNo}</Text>
            <Text style={styles.metaText}>Date: {noticeDate}</Text>
          </View>

          <View style={styles.badgeWrap}>
            <Text style={styles.badge}>OFFICIAL NOTICE / CIRCULAR</Text>
          </View>

          <Text style={styles.subject}>{notice.title || 'School Circular'}</Text>

          {paragraphs.map((para, idx) => (
            <Text key={`p-${idx}`} style={styles.paragraph}>
              {para}
            </Text>
          ))}

          {Array.isArray(recipients) && recipients.length > 0 && (
            <View style={styles.audienceBox} wrap={false}>
              <Text style={{ fontSize: 8.5, color: '#475569' }}>
                <Text style={{ fontWeight: 700, color: '#0c2340' }}>Circulated To: </Text>
                {recipients.join(', ')}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.sigWrap} wrap={false}>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigText}>Principal / Administration</Text>
            <Text style={styles.sigSub}>{notice.school_name || schoolName}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
};

export default NoticeCircularDocument;
