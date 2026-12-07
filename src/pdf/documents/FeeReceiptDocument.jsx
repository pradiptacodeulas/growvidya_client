import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { formatInrCurrency, normalizeFeeReceiptData } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9.5,
    color: '#1e293b',
    backgroundColor: '#ffffff',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },

  /* Top & Bottom Tri-Color Accent Bars */
  colorBar: {
    flexDirection: 'row',
    width: '100%',
    height: 9,
  },
  barDark: {
    width: '24%',
    height: 9,
    backgroundColor: '#24516b',
  },
  barLight: {
    width: '28%',
    height: 9,
    backgroundColor: '#64c8df',
  },
  barBlue: {
    width: '48%',
    height: 9,
    backgroundColor: '#5d83c5',
  },

  /* Main Body Content */
  content: {
    paddingTop: 26,
    paddingHorizontal: 32,
    paddingBottom: 18,
    flexGrow: 1,
    flexDirection: 'column',
  },

  /* Header Row */
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: '#e2e8f0',
  },
  schoolInfo: {
    flex: 1,
    paddingRight: 14,
  },
  schoolName: {
    color: '#24516b',
    fontSize: 19,
    fontWeight: 700,
    lineHeight: 1.2,
    marginBottom: 3,
  },
  branchName: {
    color: '#4e78b6',
    fontSize: 11,
    fontWeight: 600,
    marginBottom: 3,
  },
  schoolMeta: {
    color: '#64748b',
    fontSize: 9,
    lineHeight: 1.45,
  },

  /* Right Receipt Title & Badge */
  receiptBadgeCol: {
    width: 175,
    alignItems: 'flex-end',
  },
  receiptTitle: {
    color: '#24516b',
    fontSize: 19,
    fontWeight: 700,
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  receiptNumberBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderLeftWidth: 3,
    borderLeftColor: '#5d83c5',
    borderRadius: 3,
    paddingVertical: 4,
    paddingHorizontal: 9,
    marginBottom: 5,
    alignItems: 'flex-end',
  },
  receiptNumberLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 1,
  },
  receiptNumberVal: {
    fontSize: 12.5,
    fontWeight: 700,
    color: '#166534',
  },
  metaRow: {
    fontSize: 9,
    color: '#334155',
    marginTop: 2,
    textAlign: 'right',
  },
  metaStrong: {
    fontWeight: 700,
    color: '#0f172a',
  },

  /* Student & Payment Info 2-Column Grid */
  infoGrid: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#e2e8f0',
    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 15,
  },
  infoRowPair: {
    flexDirection: 'row',
    gap: 18,
    marginBottom: 6,
  },
  infoRowPairLast: {
    flexDirection: 'row',
    gap: 18,
    marginBottom: 0,
  },
  infoItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 0.75,
    borderBottomStyle: 'dashed',
    borderBottomColor: '#cbd5e1',
    paddingBottom: 3,
    minHeight: 19,
  },
  infoLabel: {
    width: 96,
    fontSize: 8.5,
    fontWeight: 700,
    color: '#24516b',
    textTransform: 'uppercase',
  },
  infoValue: {
    flex: 1,
    fontSize: 9.5,
    fontWeight: 600,
    color: '#0f172a',
  },

  /* Fee Particulars Table */
  tableContainer: {
    marginBottom: 14,
    flexGrow: 1,
  },
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#24516b',
    borderBottomWidth: 0.75,
    borderBottomColor: '#cbd5e1',
  },
  tableHeaderCell: {
    color: '#ffffff',
    fontSize: 8.5,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.75,
    borderBottomColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  tableRowEven: {
    backgroundColor: '#f8fafc',
  },
  tableCell: {
    fontSize: 9.5,
    color: '#1e293b',
    paddingVertical: 6.5,
    paddingHorizontal: 9,
  },
  colSerial: {
    width: '9%',
    textAlign: 'center',
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
  },
  colDescription: {
    width: '61%',
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
  },
  colAmount: {
    width: '30%',
    textAlign: 'right',
  },
  colSummaryLabel: {
    width: '70%',
    textAlign: 'right',
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  colSummaryValue: {
    width: '30%',
    textAlign: 'right',
    paddingVertical: 7,
    paddingHorizontal: 9,
  },

  /* Table Summary Rows */
  invoicedRow: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderTopWidth: 1.5,
    borderTopColor: '#24516b',
    borderBottomWidth: 0.75,
    borderBottomColor: '#cbd5e1',
  },
  invoicedLabel: {
    fontSize: 10,
    fontWeight: 700,
    color: '#24516b',
  },
  invoicedValue: {
    fontSize: 10,
    fontWeight: 700,
    color: '#0f172a',
  },
  paidRow: {
    flexDirection: 'row',
    backgroundColor: '#f0fdf4',
    borderTopWidth: 0.75,
    borderTopColor: '#86efac',
    borderBottomWidth: 0.75,
    borderBottomColor: '#cbd5e1',
  },
  paidLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: '#166534',
    textTransform: 'uppercase',
  },
  paidValue: {
    fontSize: 12.5,
    fontWeight: 700,
    color: '#166534',
  },
  dueRow: {
    flexDirection: 'row',
    backgroundColor: '#fef2f2',
  },
  dueLabel: {
    fontSize: 9.5,
    fontWeight: 700,
    color: '#b91c1c',
  },
  dueValue: {
    fontSize: 10.5,
    fontWeight: 700,
    color: '#b91c1c',
  },

  /* Amount in Words */
  amountWordsBox: {
    backgroundColor: '#ffffff',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderLeftWidth: 3,
    borderLeftColor: '#64c8df',
    borderRadius: 3,
    paddingVertical: 7,
    paddingHorizontal: 11,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountWordsLabel: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#24516b',
    textTransform: 'uppercase',
    marginRight: 8,
  },
  amountWordsValue: {
    flex: 1,
    fontSize: 9.5,
    fontWeight: 600,
    fontStyle: 'italic',
    color: '#0f172a',
  },

  /* Remarks / Terms */
  termsSection: {
    marginTop: 2,
    paddingTop: 8,
    borderTopWidth: 0.75,
    borderTopStyle: 'dashed',
    borderTopColor: '#cbd5e1',
  },
  termsTitle: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#24516b',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  termsContent: {
    fontSize: 8.5,
    color: '#64748b',
    lineHeight: 1.45,
  },

  /* Signature Block */
  signaturesRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 28,
    paddingHorizontal: 10,
  },
  signatureBlock: {
    width: 145,
    alignItems: 'center',
  },
  signatureLine: {
    width: '100%',
    height: 24,
    borderBottomWidth: 0.75,
    borderBottomColor: '#64748b',
    marginBottom: 4,
  },
  signatureTitle: {
    fontSize: 9,
    fontWeight: 700,
    color: '#24516b',
  },
  signatureSubtitle: {
    fontSize: 8,
    color: '#94a3b8',
  },
});

const TriColorBar = () => (
  <View style={styles.colorBar} fixed>
    <View style={styles.barDark} />
    <View style={styles.barLight} />
    <View style={styles.barBlue} />
  </View>
);

const ReceiptPage = ({ receipt }) => (
  <Page size="A4" style={styles.page}>
    <TriColorBar />

    <View style={styles.content}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.schoolInfo}>
          {Boolean(receipt.schoolName) && (
            <Text style={styles.schoolName}>{receipt.schoolName}</Text>
          )}
          {Boolean(receipt.branchName) && (
            <Text style={styles.branchName}>{receipt.branchName}</Text>
          )}
          {Boolean(receipt.schoolAddress) && (
            <Text style={styles.schoolMeta}>{receipt.schoolAddress}</Text>
          )}
          {Boolean(receipt.schoolContact) && (
            <Text style={styles.schoolMeta}>{receipt.schoolContact}</Text>
          )}
        </View>

        <View style={styles.receiptBadgeCol}>
          <Text style={styles.receiptTitle}>FEE RECEIPT</Text>
          <View style={styles.receiptNumberBox}>
            <Text style={styles.receiptNumberLabel}>Receipt Number</Text>
            <Text style={styles.receiptNumberVal}>{receipt.receiptNo}</Text>
          </View>
          <Text style={styles.metaRow}>
            <Text style={styles.metaStrong}>Date: </Text>
            {receipt.paymentDate}
          </Text>
          {Boolean(receipt.invoiceNo) && (
            <Text style={styles.metaRow}>
              <Text style={styles.metaStrong}>Invoice #: </Text>
              {receipt.invoiceNo}
            </Text>
          )}
          {Boolean(receipt.txnNo) && (
            <Text style={styles.metaRow}>
              <Text style={styles.metaStrong}>Txn / Ref #: </Text>
              {receipt.txnNo}
            </Text>
          )}
        </View>
      </View>

      {/* Student & Payment Metadata Grid */}
      <View style={styles.infoGrid} wrap={false}>
        <View style={styles.infoRowPair}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Student Name</Text>
            <Text style={styles.infoValue}>{receipt.studentName}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Admission No.</Text>
            <Text style={styles.infoValue}>{receipt.admissionNumber}</Text>
          </View>
        </View>

        <View style={styles.infoRowPair}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Class &amp; Section</Text>
            <Text style={styles.infoValue}>{receipt.classSection}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Roll Number</Text>
            <Text style={styles.infoValue}>{receipt.rollNumber}</Text>
          </View>
        </View>

        <View style={styles.infoRowPairLast}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Payment Mode</Text>
            <Text style={styles.infoValue}>{receipt.paymentMethod}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Billing Session</Text>
            <Text style={styles.infoValue}>{receipt.academicSession}</Text>
          </View>
        </View>
      </View>

      {/* Fee Particulars Table */}
      <View style={styles.tableContainer}>
        <View style={styles.table}>
          <View style={styles.tableHeaderRow} fixed>
            <Text style={[styles.tableHeaderCell, styles.colSerial]}>#</Text>
            <Text style={[styles.tableHeaderCell, styles.colDescription]}>
              Fee Particulars / Description
            </Text>
            <Text style={[styles.tableHeaderCell, styles.colAmount]}>
              Amount (₹)
            </Text>
          </View>

          {receipt.items.map((item, idx) => (
            <View
              key={`${receipt.id}-item-${idx}`}
              style={[styles.tableRow, idx % 2 === 1 && styles.tableRowEven]}
              wrap={false}
            >
              <Text style={[styles.tableCell, styles.colSerial]}>{item.serial}</Text>
              <Text style={[styles.tableCell, styles.colDescription]}>
                {item.description}
              </Text>
              <Text
                style={[
                  styles.tableCell,
                  styles.colAmount,
                  { fontWeight: 700 },
                ]}
              >
                {formatInrCurrency(item.amount)}
              </Text>
            </View>
          ))}

          {receipt.showInvoiceTotal && (
            <View style={styles.invoicedRow} wrap={false}>
              <Text style={[styles.colSummaryLabel, styles.invoicedLabel]}>
                Total Invoiced Amount
              </Text>
              <Text style={[styles.colSummaryValue, styles.invoicedValue]}>
                {formatInrCurrency(receipt.totalInvoiced)}
              </Text>
            </View>
          )}

          <View style={styles.paidRow} wrap={false}>
            <Text style={[styles.colSummaryLabel, styles.paidLabel]}>
              Total Amount Paid
            </Text>
            <Text style={[styles.colSummaryValue, styles.paidValue]}>
              {formatInrCurrency(receipt.amountPaid)}
            </Text>
          </View>

          {receipt.showDue && (
            <View style={styles.dueRow} wrap={false}>
              <Text style={[styles.colSummaryLabel, styles.dueLabel]}>
                Remaining Invoice Balance
              </Text>
              <Text style={[styles.colSummaryValue, styles.dueValue]}>
                {formatInrCurrency(receipt.totalDue)}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Bottom Summary & Signature Block */}
      <View wrap={false}>
        <View style={styles.amountWordsBox}>
          <Text style={styles.amountWordsLabel}>Rupees in words:</Text>
          <Text style={styles.amountWordsValue}>{receipt.amountInWords}</Text>
        </View>

        <View style={styles.termsSection}>
          <Text style={styles.termsTitle}>Remarks / Terms:</Text>
          <Text style={styles.termsContent}>{receipt.remarksOrTerms}</Text>
        </View>

        <View style={styles.signaturesRow}>
          <View style={styles.signatureBlock}>
            <View style={styles.signatureLine} />
            <Text style={styles.signatureTitle}>Authorized Signatory</Text>
            <Text style={styles.signatureSubtitle}>Accounts Department</Text>
          </View>
        </View>
      </View>
    </View>

    <TriColorBar />
  </Page>
);

/**
 * Pure-vector A4 Portrait Fee Payment Receipt Document (Single or Batch).
 */
const FeeReceiptDocument = ({ payments = [], fallbackContext = {} }) => {
  const list = Array.isArray(payments) ? payments : [payments];
  const normalized = list
    .filter(Boolean)
    .map((p) => normalizeFeeReceiptData(p, fallbackContext));

  const title =
    normalized.length === 1
      ? `Fee Receipt - ${normalized[0].receiptNo}`
      : `Fee Receipts (${normalized.length})`;

  return (
    <Document
      title={title}
      author={normalized[0]?.schoolName || 'Growvidya'}
      creator="Growvidya School ERP"
    >
      {normalized.map((receipt, index) => (
        <ReceiptPage key={`${receipt.id}-${index}`} receipt={receipt} />
      ))}
    </Document>
  );
};

export default FeeReceiptDocument;
