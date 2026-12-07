import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { formatInrCurrency, formatReceiptDate, numberToIndianWords } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9.5,
    color: '#1e293b',
    backgroundColor: '#ffffff',
    paddingTop: 28,
    paddingHorizontal: 32,
    paddingBottom: 24,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1.5,
    borderBottomColor: '#24516b',
    paddingBottom: 12,
    marginBottom: 14,
  },
  schoolCol: {
    flex: 1,
    paddingRight: 16,
  },
  schoolName: {
    fontSize: 17,
    fontWeight: 700,
    color: '#24516b',
    marginBottom: 3,
  },
  schoolMeta: {
    fontSize: 8.5,
    color: '#64748b',
    lineHeight: 1.4,
  },
  invoiceCol: {
    width: 180,
    alignItems: 'flex-end',
  },
  invoiceTitle: {
    fontSize: 17,
    fontWeight: 700,
    color: '#24516b',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  invoiceNo: {
    fontSize: 11,
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: 4,
  },
  statusBadge: {
    paddingVertical: 2.5,
    paddingHorizontal: 8,
    borderRadius: 3,
    fontSize: 8,
    fontWeight: 700,
    textTransform: 'uppercase',
    marginBottom: 5,
  },
  metaLine: {
    fontSize: 8.5,
    color: '#475569',
    marginTop: 1.5,
  },
  metaBold: {
    fontWeight: 700,
    color: '#0f172a',
  },

  /* Student Info Box */
  infoBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#e2e8f0',
    borderRadius: 4,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  infoRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 4,
  },
  infoPair: {
    flex: 1,
    flexDirection: 'row',
  },
  infoLabel: {
    width: 90,
    fontSize: 8.5,
    fontWeight: 700,
    color: '#475569',
  },
  infoVal: {
    flex: 1,
    fontSize: 9,
    fontWeight: 600,
    color: '#0f172a',
  },

  /* Items Table */
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    marginBottom: 12,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#24516b',
  },
  th: {
    color: '#ffffff',
    fontSize: 8.5,
    fontWeight: 700,
    textTransform: 'uppercase',
    paddingVertical: 6.5,
    paddingHorizontal: 8,
  },
  tr: {
    flexDirection: 'row',
    borderTopWidth: 0.75,
    borderTopColor: '#cbd5e1',
  },
  trEven: {
    backgroundColor: '#f8fafc',
  },
  td: {
    fontSize: 9,
    color: '#1e293b',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  colIdx: {
    width: '9%',
    textAlign: 'center',
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
  },
  colDesc: {
    width: '63%',
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
  },
  colAmt: {
    width: '28%',
    textAlign: 'right',
  },

  /* Summary Box */
  summaryWrap: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 12,
  },
  summaryBox: {
    width: 240,
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 9,
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sumDivider: {
    borderTopWidth: 0.75,
    borderTopColor: '#cbd5e1',
    marginVertical: 4,
  },
  sumLabel: {
    fontSize: 9,
    color: '#475569',
  },
  sumVal: {
    fontSize: 9.5,
    fontWeight: 700,
    color: '#0f172a',
  },
  dueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
    paddingTop: 5,
    marginTop: 2,
  },

  wordsBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderLeftWidth: 3,
    borderLeftColor: '#24516b',
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 12,
    flexDirection: 'row',
  },
  wordsLabel: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#24516b',
    marginRight: 6,
  },
  wordsVal: {
    flex: 1,
    fontSize: 8.5,
    fontStyle: 'italic',
    color: '#0f172a',
  },

  /* Payment History */
  sectionTitle: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#475569',
    textTransform: 'uppercase',
    marginBottom: 5,
  },

  /* Signatures */
  signaturesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 26,
    paddingTop: 12,
    borderTopWidth: 0.75,
    borderTopColor: '#e2e8f0',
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
    fontSize: 8.5,
    color: '#475569',
    fontWeight: 600,
  },
});

const getStatusStyle = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'paid') return { backgroundColor: '#dcfce7', color: '#166534' };
  if (s === 'partial') return { backgroundColor: '#fef3c7', color: '#92400e' };
  return { backgroundColor: '#fee2e2', color: '#991b1b' };
};

const InvoicePage = ({ invoice, fallbackContext = {} }) => {
  const schoolName = invoice.school_name || fallbackContext.schoolName || '';
  const schoolAddress = invoice.school_address || fallbackContext.schoolAddress || '';
  const schoolPhone = invoice.school_phone || fallbackContext.schoolPhone || '';
  const schoolEmail = invoice.school_email || fallbackContext.schoolEmail || '';
  const schoolCode = invoice.school_code || fallbackContext.schoolCode || '';

  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const subtotal =
    items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0) ||
    parseFloat(invoice.subtotal || invoice.total_amount || 0);
  const concession = parseFloat(invoice.concession_amount || 0);
  const totalAmount = parseFloat(invoice.total_amount || subtotal || 0);
  const paidAmount = parseFloat(invoice.paid_amount || 0);
  const dueAmount =
    invoice.due_amount !== undefined && invoice.due_amount !== null
      ? parseFloat(invoice.due_amount)
      : Math.max(0, totalAmount - paidAmount);

  const verifiedPayments = (invoice.payments || []).filter((p) =>
    ['success', 'verified', 'paid', 'completed', '1'].includes(
      String(p?.status ?? '').trim().toLowerCase()
    )
  );

  const studentName = `${invoice.first_name || ''} ${invoice.last_name || ''}`.trim() || '-';
  const classSec = `${invoice.class_name || '-'}${invoice.section_name ? ` (${invoice.section_name})` : ''}`;

  return (
    <Page size="A4" style={styles.page}>
      <View>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.schoolCol}>
            {Boolean(schoolName) && <Text style={styles.schoolName}>{schoolName}</Text>}
            {Boolean(schoolCode) && <Text style={styles.schoolMeta}>Code: {schoolCode}</Text>}
            {Boolean(schoolAddress) && <Text style={styles.schoolMeta}>{schoolAddress}</Text>}
            {(schoolPhone || schoolEmail) && (
              <Text style={styles.schoolMeta}>
                {[schoolPhone ? `Phone: ${schoolPhone}` : '', schoolEmail ? `Email: ${schoolEmail}` : '']
                  .filter(Boolean)
                  .join(' | ')}
              </Text>
            )}
          </View>

          <View style={styles.invoiceCol}>
            <Text style={styles.invoiceTitle}>FEE INVOICE</Text>
            <Text style={styles.invoiceNo}>{invoice.invoice_no || `INV-${invoice.id}`}</Text>
            <Text style={[styles.statusBadge, getStatusStyle(invoice.status)]}>
              {String(invoice.status || 'Unpaid').toUpperCase()}
            </Text>
            <Text style={styles.metaLine}>
              <Text style={styles.metaBold}>Issue Date: </Text>
              {formatReceiptDate(invoice.issue_date || invoice.created_at)}
            </Text>
            {Boolean(invoice.due_date) && (
              <Text style={styles.metaLine}>
                <Text style={styles.metaBold}>Due Date: </Text>
                {formatReceiptDate(invoice.due_date)}
              </Text>
            )}
          </View>
        </View>

        {/* Student Details */}
        <View style={styles.infoBox} wrap={false}>
          <View style={styles.infoRow}>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Student Name:</Text>
              <Text style={styles.infoVal}>{studentName}</Text>
            </View>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Admission No.:</Text>
              <Text style={styles.infoVal}>{invoice.admission_number || '-'}</Text>
            </View>
          </View>
          <View style={styles.infoRow}>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Class &amp; Section:</Text>
              <Text style={styles.infoVal}>{classSec}</Text>
            </View>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Roll Number:</Text>
              <Text style={styles.infoVal}>{invoice.roll_number || '-'}</Text>
            </View>
          </View>
          <View style={[styles.infoRow, { marginBottom: 0 }]}>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Invoice Title:</Text>
              <Text style={styles.infoVal}>{invoice.title || 'School Fee Demand'}</Text>
            </View>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Academic Year:</Text>
              <Text style={styles.infoVal}>{invoice.academic_year || '-'}</Text>
            </View>
          </View>
        </View>

        {/* Line Items Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader} fixed>
            <Text style={[styles.th, styles.colIdx]}>#</Text>
            <Text style={[styles.th, styles.colDesc]}>Fee Component</Text>
            <Text style={[styles.th, styles.colAmt]}>Amount (₹)</Text>
          </View>

          {items.length === 0 ? (
            <View style={styles.tr}>
              <Text style={[styles.td, styles.colIdx]}>1</Text>
              <Text style={[styles.td, styles.colDesc]}>{invoice.title || 'School Fees'}</Text>
              <Text style={[styles.td, styles.colAmt, { fontWeight: 700 }]}>
                {formatInrCurrency(totalAmount)}
              </Text>
            </View>
          ) : (
            items.map((item, idx) => (
              <View
                key={`inv-item-${item.id || idx}`}
                style={[styles.tr, idx % 2 === 1 && styles.trEven]}
                wrap={false}
              >
                <Text style={[styles.td, styles.colIdx]}>{idx + 1}</Text>
                <Text style={[styles.td, styles.colDesc]}>
                  {item.component_name || 'Fee Component'}
                </Text>
                <Text style={[styles.td, styles.colAmt, { fontWeight: 700 }]}>
                  {formatInrCurrency(item.amount)}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Financial Summary */}
        <View style={styles.summaryWrap} wrap={false}>
          <View style={styles.summaryBox}>
            <View style={styles.sumRow}>
              <Text style={styles.sumLabel}>Subtotal Components:</Text>
              <Text style={styles.sumVal}>{formatInrCurrency(subtotal)}</Text>
            </View>
            {concession > 0 && (
              <View style={styles.sumRow}>
                <Text style={[styles.sumLabel, { color: '#0284c7' }]}>Concession / Waiver:</Text>
                <Text style={[styles.sumVal, { color: '#0284c7' }]}>
                  -{formatInrCurrency(concession)}
                </Text>
              </View>
            )}
            <View style={styles.sumDivider} />
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, { fontWeight: 700, color: '#0f172a' }]}>
                Total Amount:
              </Text>
              <Text style={styles.sumVal}>{formatInrCurrency(totalAmount)}</Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, { color: '#166534' }]}>Paid Amount:</Text>
              <Text style={[styles.sumVal, { color: '#166534' }]}>
                {formatInrCurrency(paidAmount)}
              </Text>
            </View>
            <View style={styles.dueRow}>
              <Text style={{ fontSize: 10.5, fontWeight: 700, color: '#b91c1c' }}>
                Remaining Balance:
              </Text>
              <Text style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c' }}>
                {formatInrCurrency(dueAmount)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.wordsBox} wrap={false}>
          <Text style={styles.wordsLabel}>Total in Words:</Text>
          <Text style={styles.wordsVal}>{numberToIndianWords(totalAmount)}</Text>
        </View>

        {/* Payment History */}
        {verifiedPayments.length > 0 && (
          <View wrap={false}>
            <Text style={styles.sectionTitle}>Verified Payment History</Text>
            <View style={styles.table}>
              <View style={[styles.tableHeader, { backgroundColor: '#475569' }]}>
                <Text style={[styles.th, { width: '24%' }]}>Receipt #</Text>
                <Text style={[styles.th, { width: '20%' }]}>Date</Text>
                <Text style={[styles.th, { width: '28%' }]}>Method / Ref</Text>
                <Text style={[styles.th, { width: '28%', textAlign: 'right' }]}>Paid (₹)</Text>
              </View>
              {verifiedPayments.map((p, idx) => (
                <View key={`pay-${p.id || idx}`} style={styles.tr}>
                  <Text style={[styles.td, { width: '24%', fontWeight: 700 }]}>{p.receipt_no || '-'}</Text>
                  <Text style={[styles.td, { width: '20%' }]}>{formatReceiptDate(p.payment_date)}</Text>
                  <Text style={[styles.td, { width: '28%' }]}>
                    {p.payment_method || '-'}{p.reference_no ? ` (${p.reference_no})` : ''}
                  </Text>
                  <Text style={[styles.td, { width: '28%', textAlign: 'right', fontWeight: 700, color: '#166534' }]}>
                    {formatInrCurrency(p.amount_paid)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* Signatures */}
      <View style={styles.signaturesRow} wrap={false}>
        <View style={styles.sigCol}>
          <View style={styles.sigLine} />
          <Text style={styles.sigText}>Accounts Officer Signature</Text>
        </View>
        <View style={styles.sigCol}>
          <View style={styles.sigLine} />
          <Text style={styles.sigText}>Parent / Guardian Signature</Text>
        </View>
      </View>
    </Page>
  );
};

const FeeInvoiceDocument = ({ invoices = [], fallbackContext = {} }) => {
  const list = (Array.isArray(invoices) ? invoices : [invoices]).filter(Boolean);
  const title =
    list.length === 1
      ? `Fee Invoice - ${list[0].invoice_no || list[0].id}`
      : `Fee Invoices Batch (${list.length})`;

  return (
    <Document title={title} creator="Growvidya School ERP">
      {list.map((inv, idx) => (
        <InvoicePage
          key={`invoice-${inv.id || idx}`}
          invoice={inv}
          fallbackContext={fallbackContext}
        />
      ))}
    </Document>
  );
};

export default FeeInvoiceDocument;
