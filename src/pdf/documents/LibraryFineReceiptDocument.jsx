import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { formatInrCurrency, formatReceiptDate, numberToIndianWords } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9.5,
    color: '#1e293b',
    backgroundColor: '#ffffff',
    padding: 34,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2340',
    paddingBottom: 10,
    marginBottom: 14,
  },
  schoolName: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0c2340',
  },
  subText: {
    fontSize: 8.5,
    color: '#64748b',
    marginTop: 2,
  },
  titleCol: {
    alignItems: 'flex-end',
  },
  docTitle: {
    fontSize: 14,
    fontWeight: 700,
    color: '#0c2340',
  },
  fineNo: {
    fontSize: 11,
    fontWeight: 700,
    color: '#166534',
    marginTop: 2,
  },
  box: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 12,
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    marginBottom: 5,
  },
  label: {
    width: 120,
    fontSize: 8.5,
    fontWeight: 700,
    color: '#475569',
  },
  val: {
    flex: 1,
    fontSize: 9,
    fontWeight: 600,
    color: '#0f172a',
  },
  table: {
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    marginBottom: 14,
  },
  trHead: {
    flexDirection: 'row',
    backgroundColor: '#0c2340',
  },
  th: {
    color: '#ffffff',
    fontSize: 8.5,
    fontWeight: 700,
    padding: 7,
  },
  tr: {
    flexDirection: 'row',
    borderTopWidth: 0.75,
    borderTopColor: '#cbd5e1',
  },
  td: {
    fontSize: 9,
    padding: 7,
  },
  wordsBox: {
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderLeftWidth: 3,
    borderLeftColor: '#0c2340',
    padding: 8,
    marginBottom: 14,
  },
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 32,
  },
  sigCol: {
    width: 150,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 22,
    borderBottomWidth: 0.75,
    borderBottomColor: '#64748b',
    marginBottom: 4,
  },
  sigLabel: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#0c2340',
  },
});

const LibraryFineReceiptDocument = ({ fine = {}, schoolName = '' }) => {
  const assessed = Number(fine.fine_amount || fine.amount || 0);
  const paid = Number(fine.paid_amount || 0);
  const waived = Number(fine.waived_amount || 0);
  const balance = Math.max(0, assessed - paid - waived);

  return (
    <Document
      title={`Library Fine Receipt - ${fine.fine_no || fine.id || ''}`}
      creator="Growvidya School ERP"
    >
      <Page size="A4" style={styles.page}>
        <View>
          <View style={styles.header}>
            <View>
              <Text style={styles.schoolName}>{fine.school_name || schoolName || 'SCHOOL LIBRARY'}</Text>
              <Text style={styles.subText}>Library Accounts &amp; Fine Settlement Desk</Text>
            </View>
            <View style={styles.titleCol}>
              <Text style={styles.docTitle}>LIBRARY FINE RECEIPT</Text>
              <Text style={styles.fineNo}>{fine.fine_no || `FINE-${fine.id || ''}`}</Text>
              <Text style={styles.subText}>Date: {formatReceiptDate(fine.paid_at || fine.updated_at || fine.created_at)}</Text>
            </View>
          </View>

          <View style={styles.box} wrap={false}>
            <View style={styles.row}>
              <Text style={styles.label}>Member Name:</Text>
              <Text style={styles.val}>{fine.member_name || '-'}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Library Card No.:</Text>
              <Text style={styles.val}>{fine.library_card_no || '-'}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Fine Type / Reason:</Text>
              <Text style={styles.val}>
                {String(fine.fine_type || 'OVERDUE').replace(/_/g, ' ')}
                {fine.book_title ? ` — ${fine.book_title}` : ''}
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Payment Status:</Text>
              <Text style={styles.val}>{String(fine.fine_status || 'UNPAID').toUpperCase()}</Text>
            </View>
            {Boolean(fine.payment_method || fine.reference_no) && (
              <View style={[styles.row, { marginBottom: 0 }]}>
                <Text style={styles.label}>Mode / Reference:</Text>
                <Text style={styles.val}>
                  {[fine.payment_method, fine.reference_no].filter(Boolean).join(' | ')}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.table} wrap={false}>
            <View style={styles.trHead}>
              <Text style={[styles.th, { width: '70%' }]}>Particulars</Text>
              <Text style={[styles.th, { width: '30%', textAlign: 'right' }]}>Amount (₹)</Text>
            </View>
            <View style={styles.tr}>
              <Text style={[styles.td, { width: '70%' }]}>Total Library Fine Assessed</Text>
              <Text style={[styles.td, { width: '30%', textAlign: 'right', fontWeight: 700 }]}>
                {formatInrCurrency(assessed)}
              </Text>
            </View>
            {waived > 0 && (
              <View style={styles.tr}>
                <Text style={[styles.td, { width: '70%', color: '#0284c7' }]}>Waived Amount</Text>
                <Text style={[styles.td, { width: '30%', textAlign: 'right', color: '#0284c7', fontWeight: 700 }]}>
                  -{formatInrCurrency(waived)}
                </Text>
              </View>
            )}
            <View style={[styles.tr, { backgroundColor: '#f0fdf4' }]}>
              <Text style={[styles.td, { width: '70%', fontWeight: 700, color: '#166534' }]}>
                Amount Paid
              </Text>
              <Text style={[styles.td, { width: '30%', textAlign: 'right', fontWeight: 700, color: '#166534' }]}>
                {formatInrCurrency(paid)}
              </Text>
            </View>
            <View style={[styles.tr, { backgroundColor: balance > 0 ? '#fef2f2' : '#f8fafc' }]}>
              <Text style={[styles.td, { width: '70%', fontWeight: 700 }]}>Remaining Balance</Text>
              <Text style={[styles.td, { width: '30%', textAlign: 'right', fontWeight: 700 }]}>
                {formatInrCurrency(balance)}
              </Text>
            </View>
          </View>

          <View style={styles.wordsBox} wrap={false}>
            <Text style={{ fontSize: 8.5, fontWeight: 700, color: '#0c2340' }}>
              Amount Paid in Words:{' '}
              <Text style={{ fontWeight: 400, fontStyle: 'italic', color: '#0f172a' }}>
                {numberToIndianWords(paid > 0 ? paid : assessed)}
              </Text>
            </Text>
          </View>

          {Boolean(fine.remarks) && (
            <Text style={{ fontSize: 8.5, color: '#475569' }}>Remarks: {fine.remarks}</Text>
          )}
        </View>

        <View style={styles.sigRow} wrap={false}>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigLabel}>Member Signature</Text>
          </View>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigLabel}>Librarian / Accounts</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
};

export default LibraryFineReceiptDocument;
