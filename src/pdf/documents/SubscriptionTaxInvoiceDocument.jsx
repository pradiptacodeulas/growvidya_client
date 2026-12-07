import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer';
import { formatInrCurrency, formatReceiptDate, numberToIndianWords } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 8.5,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    paddingVertical: 26,
    paddingHorizontal: 30,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2340',
    paddingBottom: 10,
    marginBottom: 12,
  },
  companyCol: {
    flex: 1,
    paddingRight: 16,
  },
  logo: {
    height: 28,
    width: 110,
    objectFit: 'contain',
    objectPosition: 'left',
    marginBottom: 5,
  },
  companyName: {
    fontSize: 13,
    fontWeight: 700,
    color: '#0c2340',
    marginBottom: 2,
  },
  muted: {
    fontSize: 8,
    color: '#475569',
    lineHeight: 1.4,
  },
  titleCol: {
    width: 190,
    alignItems: 'flex-end',
  },
  docTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0c2340',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  metaLine: {
    fontSize: 8.2,
    color: '#334155',
    marginTop: 1.5,
  },
  bold: {
    fontWeight: 700,
    color: '#0f172a',
  },

  /* Two-Column Billing Box */
  twoCol: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  infoCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 9,
  },
  cardLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
    marginBottom: 4,
  },

  /* Items Table */
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    marginBottom: 10,
  },
  trHead: {
    flexDirection: 'row',
    backgroundColor: '#0c2340',
  },
  th: {
    color: '#ffffff',
    fontSize: 7.2,
    fontWeight: 700,
    paddingVertical: 5.5,
    paddingHorizontal: 5,
    textTransform: 'uppercase',
  },
  tr: {
    flexDirection: 'row',
    borderTopWidth: 0.6,
    borderTopColor: '#cbd5e1',
  },
  trEven: {
    backgroundColor: '#f8fafc',
  },
  td: {
    fontSize: 8,
    color: '#1e293b',
    paddingVertical: 5.5,
    paddingHorizontal: 5,
  },

  /* Bottom Totals + Bank Details */
  bottomGrid: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 10,
  },
  leftMeta: {
    flex: 1,
  },
  totalsBox: {
    width: 225,
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    backgroundColor: '#f8fafc',
    padding: 8,
  },
  totRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 3.5,
  },
  grandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#0c2340',
    paddingTop: 5,
    marginTop: 3,
  },
  wordsBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderLeftWidth: 3,
    borderLeftColor: '#0c2340',
    padding: 7,
    marginBottom: 8,
  },
  bankBox: {
    borderWidth: 0.75,
    borderColor: '#e2e8f0',
    borderRadius: 4,
    padding: 7,
    marginBottom: 6,
  },
  shippingBox: {
    backgroundColor: '#eff6ff',
    borderWidth: 0.75,
    borderColor: '#bfdbfe',
    borderRadius: 4,
    padding: 7,
    marginBottom: 8,
  },
  footer: {
    borderTopWidth: 0.75,
    borderTopColor: '#e2e8f0',
    paddingTop: 7,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 7.5,
    color: '#64748b',
  },
});

const formatPaymentMethod = (method) => {
  const key = String(method || '').toLowerCase();
  if (key === 'razorpay') return 'Razorpay Online Checkout';
  if (key === 'free_trial') return 'Free Trial Activation';
  if (key === 'coupon_100') return '100% Promotional Coupon';
  if (key === 'bank_transfer') return 'Offline Bank Transfer (UTR)';
  return method ? String(method).replace(/_/g, ' ') : 'Verified Payment';
};

const formatNum = (val) =>
  (parseFloat(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const SubscriptionTaxInvoiceDocument = ({ payload = {} }) => {
  const order = payload.order || payload || {};
  const gstSettings = payload.gstSettings || {};
  const footerSetting = payload.footerSetting || {};
  const companyLogoUri = payload.companyLogoDataUri || '';

  const companyName = gstSettings.company_legal_name || 'Growvidya Technologies';
  const companyAddress = gstSettings.company_address || '';
  const companyGstin = gstSettings.company_gstin || '';
  const companyContact = [
    gstSettings.company_phone ? `Mobile: ${gstSettings.company_phone}` : '',
    gstSettings.company_email ? `Email: ${gstSettings.company_email}` : '',
  ]
    .filter(Boolean)
    .join('   ');
  const hsnSac = gstSettings.hsn_sac_code || '998314';

  const school = order.school || {};
  const schoolName = school.name || order.school_name || 'Registered Institution';
  const schoolCode = school.code || order.school_code || '';
  const schoolAddress = school.address || order.school_address || order.shipping_address || '';
  const schoolState = order.billing_state_name || school.state || order.school_state || '';
  const schoolLocation = [school.city || order.school_city, schoolState, school.postal_code || order.school_postal_code]
    .filter(Boolean)
    .join(', ');
  const schoolPhone = school.phone || order.school_phone || '';
  const schoolEmail = school.email || order.school_email || '';

  const taxType = order.tax_type || 'none';
  const isIntra = taxType === 'intra_state';
  const isInter = taxType === 'inter_state';

  const cgstRate = parseFloat(order.cgst_percentage) || 0;
  const sgstRate = parseFloat(order.sgst_percentage) || 0;
  const igstRate = parseFloat(order.igst_percentage) || 0;

  const subtotalAmount = parseFloat(order.subtotal_amount ?? order.grand_total) || 0;
  const discountAmount = parseFloat(order.discount_amount) || 0;
  const taxableAmount =
    order.taxable_amount !== undefined && order.taxable_amount !== null
      ? parseFloat(order.taxable_amount) || 0
      : Math.max(0, Math.round((subtotalAmount - discountAmount) * 100) / 100);
  const cgstAmount = parseFloat(order.cgst_amount) || 0;
  const sgstAmount = parseFloat(order.sgst_amount) || 0;
  const igstAmount = parseFloat(order.igst_amount) || 0;
  const grandTotal = parseFloat(order.grand_total) || Math.round((taxableAmount + cgstAmount + sgstAmount + igstAmount) * 100) / 100;

  const rawItems =
    Array.isArray(order.line_items) && order.line_items.length > 0
      ? order.line_items
      : [
          {
            title: order.plan_name || 'Institutional Subscription License',
            quantity: 1,
            unit_price: subtotalAmount,
            total_price: subtotalAmount,
          },
        ];

  const totalGrossItems = rawItems.reduce(
    (sum, item) => sum + (parseFloat(item.total_price ?? item.total) || 0),
    0
  );

  const computedItems = rawItems.map((item, idx) => {
    const qty = Number(item.quantity || 1);
    const unitPrice = parseFloat(item.unit_price) || 0;
    const grossLine = parseFloat(item.total_price ?? item.total) || 0;
    const share = totalGrossItems > 0 ? grossLine / totalGrossItems : 0;
    const lineTaxable =
      discountAmount > 0 ? Math.round(taxableAmount * share * 100) / 100 : grossLine;
    const lineCgst = isIntra ? Math.round(lineTaxable * (cgstRate / 100) * 100) / 100 : 0;
    const lineSgst = isIntra ? Math.round(lineTaxable * (sgstRate / 100) * 100) / 100 : 0;
    const lineIgst = isInter ? Math.round(lineTaxable * (igstRate / 100) * 100) / 100 : 0;
    const lineFinal = Math.round((lineTaxable + lineCgst + lineSgst + lineIgst) * 100) / 100;
    return {
      idx: idx + 1,
      title: item.title || 'Subscription Item',
      qty,
      unitPrice,
      lineTaxable,
      lineCgst,
      lineSgst,
      lineIgst,
      lineFinal,
    };
  });

  const txnRef = order.razorpay_payment_id || order.utr_number || order.razorpay_order_id || order.order_no || '—';
  const validity =
    order.start_date && order.end_date
      ? `${formatReceiptDate(order.start_date)} to ${formatReceiptDate(order.end_date)}`
      : order.cycle_meta?.label || order.billing_cycle || '';
  const bank = order.bank_details || order.bank || null;
  const invNo = order.invoice_no || order.order_no || 'TAX-INVOICE';

  return (
    <Document title={`Tax Invoice - ${invNo}`} creator="Growvidya SaaS Billing Engine">
      <Page size="A4" style={styles.page}>
        <View>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.companyCol}>
              {Boolean(companyLogoUri) && <Image src={companyLogoUri} style={styles.logo} />}
              <Text style={styles.companyName}>{companyName}</Text>
              {Boolean(companyAddress) && <Text style={styles.muted}>{companyAddress}</Text>}
              {Boolean(companyGstin) && (
                <Text style={styles.muted}>
                  <Text style={styles.bold}>GSTIN: </Text>
                  {companyGstin}
                </Text>
              )}
              {Boolean(companyContact) && <Text style={styles.muted}>{companyContact}</Text>}
            </View>

            <View style={styles.titleCol}>
              <Text style={styles.docTitle}>TAX INVOICE</Text>
              <Text style={styles.metaLine}>
                <Text style={styles.bold}>Invoice No: </Text>
                {invNo}
              </Text>
              <Text style={styles.metaLine}>
                <Text style={styles.bold}>Order Ref: </Text>
                {order.order_no || '—'}
              </Text>
              <Text style={styles.metaLine}>
                <Text style={styles.bold}>Invoice Date: </Text>
                {formatReceiptDate(order.paid_at || order.created_at)}
              </Text>
              <Text style={styles.metaLine}>
                <Text style={styles.bold}>Place of Supply: </Text>
                {(schoolState || gstSettings.home_state_name || '—').toUpperCase()}
              </Text>
            </View>
          </View>

          {/* Bill To + Payment Info */}
          <View style={styles.twoCol} wrap={false}>
            <View style={styles.infoCard}>
              <Text style={styles.cardLabel}>Billed To Institution</Text>
              <Text style={[styles.bold, { fontSize: 10, marginBottom: 2 }]}>
                {schoolName}
                {schoolCode ? ` (${schoolCode})` : ''}
              </Text>
              {Boolean(schoolAddress) && <Text style={styles.muted}>{schoolAddress}</Text>}
              {Boolean(schoolLocation) && <Text style={styles.muted}>{schoolLocation}</Text>}
              {Boolean(schoolPhone) && <Text style={styles.muted}>Phone: {schoolPhone}</Text>}
              {Boolean(schoolEmail) && <Text style={styles.muted}>Email: {schoolEmail}</Text>}
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.cardLabel}>Payment &amp; License Details</Text>
              <Text style={styles.muted}>
                <Text style={styles.bold}>Status: </Text>PAID &amp; VERIFIED
              </Text>
              <Text style={styles.muted}>
                <Text style={styles.bold}>Payment Mode: </Text>
                {formatPaymentMethod(order.payment_method)}
              </Text>
              <Text style={styles.muted}>
                <Text style={styles.bold}>Transaction Ref: </Text>
                {txnRef}
              </Text>
              {Boolean(validity) && (
                <Text style={styles.muted}>
                  <Text style={styles.bold}>Validity Period: </Text>
                  {validity}
                </Text>
              )}
            </View>
          </View>

          {/* Line Items Table */}
          <View style={styles.table}>
            <View style={styles.trHead} fixed>
              <Text style={[styles.th, { width: '5%', textAlign: 'center' }]}>#</Text>
              <Text style={[styles.th, { width: isIntra ? '28%' : isInter ? '34%' : '42%' }]}>
                Description
              </Text>
              <Text style={[styles.th, { width: '10%', textAlign: 'center' }]}>HSN/SAC</Text>
              <Text style={[styles.th, { width: '11%', textAlign: 'right' }]}>Rate</Text>
              <Text style={[styles.th, { width: '6%', textAlign: 'center' }]}>Qty</Text>
              <Text style={[styles.th, { width: '12%', textAlign: 'right' }]}>Taxable</Text>
              {isIntra && (
                <>
                  <Text style={[styles.th, { width: '8%', textAlign: 'right' }]}>CGST</Text>
                  <Text style={[styles.th, { width: '8%', textAlign: 'right' }]}>SGST</Text>
                </>
              )}
              {isInter && (
                <Text style={[styles.th, { width: '10%', textAlign: 'right' }]}>IGST</Text>
              )}
              <Text style={[styles.th, { width: '12%', textAlign: 'right' }]}>Total (₹)</Text>
            </View>

            {computedItems.map((it, idx) => (
              <View
                key={`line-${it.idx}`}
                style={[styles.tr, idx % 2 === 1 && styles.trEven]}
                wrap={false}
              >
                <Text style={[styles.td, { width: '5%', textAlign: 'center' }]}>{it.idx}</Text>
                <Text style={[styles.td, { width: isIntra ? '28%' : isInter ? '34%' : '42%', fontWeight: 600 }]}>
                  {it.title}
                </Text>
                <Text style={[styles.td, { width: '10%', textAlign: 'center' }]}>{hsnSac}</Text>
                <Text style={[styles.td, { width: '11%', textAlign: 'right' }]}>
                  {formatNum(it.unitPrice)}
                </Text>
                <Text style={[styles.td, { width: '6%', textAlign: 'center' }]}>{it.qty}</Text>
                <Text style={[styles.td, { width: '12%', textAlign: 'right' }]}>
                  {formatNum(it.lineTaxable)}
                </Text>
                {isIntra && (
                  <>
                    <Text style={[styles.td, { width: '8%', textAlign: 'right' }]}>
                      {formatNum(it.lineCgst)}
                    </Text>
                    <Text style={[styles.td, { width: '8%', textAlign: 'right' }]}>
                      {formatNum(it.lineSgst)}
                    </Text>
                  </>
                )}
                {isInter && (
                  <Text style={[styles.td, { width: '10%', textAlign: 'right' }]}>
                    {formatNum(it.lineIgst)}
                  </Text>
                )}
                <Text style={[styles.td, { width: '12%', textAlign: 'right', fontWeight: 700 }]}>
                  {formatNum(it.lineFinal)}
                </Text>
              </View>
            ))}
          </View>

          {/* Bottom Summary + Amount in Words + Bank */}
          <View style={styles.bottomGrid} wrap={false}>
            <View style={styles.leftMeta}>
              <View style={styles.wordsBox}>
                <Text style={{ fontSize: 7.5, fontWeight: 700, color: '#0c2340', marginBottom: 2 }}>
                  TOTAL AMOUNT IN WORDS
                </Text>
                <Text style={{ fontSize: 8.5, fontStyle: 'italic', color: '#0f172a' }}>
                  {numberToIndianWords(grandTotal)}
                </Text>
              </View>

              {bank && (bank.bank_name || bank.account_number) && (
                <View style={styles.bankBox}>
                  <Text style={styles.cardLabel}>Seller Bank Details</Text>
                  {Boolean(bank.bank_name) && <Text style={styles.muted}>Bank: {bank.bank_name}</Text>}
                  {Boolean(bank.account_number) && (
                    <Text style={styles.muted}>A/C No: {bank.account_number}</Text>
                  )}
                  {Boolean(bank.ifsc_code) && <Text style={styles.muted}>IFSC: {bank.ifsc_code}</Text>}
                  {Boolean(bank.upi_id) && <Text style={styles.muted}>UPI: {bank.upi_id}</Text>}
                </View>
              )}

              {Boolean(order.shipping_address) && (
                <View style={styles.shippingBox}>
                  <Text style={[styles.cardLabel, { color: '#1d4ed8' }]}>
                    Hardware Dispatch / Shipping Address
                  </Text>
                  <Text style={styles.muted}>{order.shipping_address}</Text>
                </View>
              )}
            </View>

            <View style={styles.totalsBox}>
              {discountAmount > 0 && (
                <>
                  <View style={styles.totRow}>
                    <Text style={styles.muted}>Gross Subtotal</Text>
                    <Text style={styles.bold}>{formatInrCurrency(subtotalAmount)}</Text>
                  </View>
                  <View style={styles.totRow}>
                    <Text style={[styles.muted, { color: '#166534' }]}>
                      Coupon Discount{order.coupon_code ? ` (${order.coupon_code})` : ''}
                    </Text>
                    <Text style={[styles.bold, { color: '#166534' }]}>
                      - {formatInrCurrency(discountAmount)}
                    </Text>
                  </View>
                </>
              )}
              <View style={styles.totRow}>
                <Text style={styles.muted}>Taxable Amount</Text>
                <Text style={styles.bold}>{formatInrCurrency(taxableAmount)}</Text>
              </View>
              {isIntra && (
                <>
                  <View style={styles.totRow}>
                    <Text style={styles.muted}>CGST ({cgstRate}%)</Text>
                    <Text style={styles.bold}>{formatInrCurrency(cgstAmount)}</Text>
                  </View>
                  <View style={styles.totRow}>
                    <Text style={styles.muted}>SGST ({sgstRate}%)</Text>
                    <Text style={styles.bold}>{formatInrCurrency(sgstAmount)}</Text>
                  </View>
                </>
              )}
              {isInter && (
                <View style={styles.totRow}>
                  <Text style={styles.muted}>IGST ({igstRate}%)</Text>
                  <Text style={styles.bold}>{formatInrCurrency(igstAmount)}</Text>
                </View>
              )}
              <View style={styles.grandRow}>
                <Text style={{ fontSize: 10.5, fontWeight: 700, color: '#0c2340' }}>Grand Total</Text>
                <Text style={{ fontSize: 11, fontWeight: 700, color: '#166534' }}>
                  {formatInrCurrency(grandTotal)}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.footer} wrap={false}>
          <Text style={styles.footerText}>
            {footerSetting.footer_text ||
              'This is a computer-generated official Tax Invoice. No physical signature is required.'}
          </Text>
          <Text style={styles.footerText}>Currency: {order.currency || 'INR'}</Text>
        </View>
      </Page>
    </Document>
  );
};

export default SubscriptionTaxInvoiceDocument;
