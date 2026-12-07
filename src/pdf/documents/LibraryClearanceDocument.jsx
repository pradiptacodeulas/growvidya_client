import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer';
import { formatInrCurrency, formatReceiptDate } from '../pdfFormatters';

const COPY_META = {
  OFFICE: { label: 'OFFICE COPY', color: '#1e3a8a', bg: '#eff6ff' },
  LIBRARY: { label: 'LIBRARY RECORD COPY', color: '#0f766e', bg: '#f0fdfa' },
  MEMBER: { label: 'MEMBER / STUDENT COPY', color: '#166534', bg: '#f0fdf4' },
};

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9.5,
    color: '#1e293b',
    backgroundColor: '#ffffff',
    padding: 36,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  frame: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#0c2340',
    padding: 22,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  copyBadge: {
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 3,
    fontSize: 8.5,
    fontWeight: 700,
    letterSpacing: 0.6,
  },
  certNo: {
    fontSize: 9,
    fontWeight: 700,
    color: '#475569',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2340',
    paddingBottom: 10,
    marginBottom: 14,
  },
  logo: {
    width: 48,
    height: 48,
    objectFit: 'contain',
    marginRight: 12,
  },
  headerText: {
    flex: 1,
    alignItems: 'center',
  },
  schoolName: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  schoolSub: {
    fontSize: 8.5,
    color: '#64748b',
    marginTop: 2,
    textAlign: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: 700,
    color: '#0c2340',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  statement: {
    fontSize: 10,
    lineHeight: 1.65,
    color: '#1e293b',
    marginBottom: 14,
    textAlign: 'justify',
  },
  bold: {
    fontWeight: 700,
    color: '#0c2340',
  },
  infoTable: {
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    marginBottom: 14,
  },
  infoRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.75,
    borderBottomColor: '#cbd5e1',
  },
  infoLabelCell: {
    width: '32%',
    backgroundColor: '#f8fafc',
    paddingVertical: 6,
    paddingHorizontal: 9,
    fontSize: 8.5,
    fontWeight: 700,
    color: '#475569',
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
  },
  infoValCell: {
    width: '68%',
    paddingVertical: 6,
    paddingHorizontal: 9,
    fontSize: 9,
    fontWeight: 600,
    color: '#0f172a',
  },
  clearanceBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 4,
    padding: 10,
    marginBottom: 14,
  },
  clearanceTitle: {
    fontSize: 9.5,
    fontWeight: 700,
    color: '#166534',
    marginBottom: 4,
  },
  clearanceText: {
    fontSize: 8.5,
    color: '#15803d',
    lineHeight: 1.45,
  },
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 28,
  },
  sigCol: {
    width: 150,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 24,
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

const ClearanceCopyPage = ({ certificate, copyKey, schoolLogoUri }) => {
  const meta = COPY_META[copyKey] || COPY_META.OFFICE;
  const certNo = certificate.certificate_no || `LCC-${certificate.id || ''}`;
  const memberName = certificate.member_name || certificate.candidate_name || '-';
  const memberType = String(certificate.member_type || 'STUDENT').toUpperCase();
  const cardNo = certificate.library_card_no || '-';
  const issuedDate = formatReceiptDate(certificate.issued_at || certificate.created_at);
  const outstandingBooks = Number(certificate.open_loans_count ?? certificate.unreturned_books ?? 0);
  const outstandingFines = Number(certificate.pending_fines_amount ?? certificate.unpaid_fines ?? 0);

  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.frame}>
        <View>
          <View style={styles.topBar}>
            <Text style={[styles.copyBadge, { backgroundColor: meta.bg, color: meta.color }]}>
              {meta.label}
            </Text>
            <Text style={styles.certNo}>Certificate No: {certNo}</Text>
          </View>

          <View style={styles.header}>
            {Boolean(schoolLogoUri) && <Image src={schoolLogoUri} style={styles.logo} />}
            <View style={styles.headerText}>
              <Text style={styles.schoolName}>{certificate.school_name || 'SCHOOL LIBRARY'}</Text>
              {Boolean(certificate.branch_name || certificate.school_address) && (
                <Text style={styles.schoolSub}>
                  {certificate.branch_name || certificate.school_address}
                </Text>
              )}
            </View>
          </View>

          <Text style={styles.title}>Library No-Dues Clearance Certificate</Text>

          <Text style={styles.statement}>
            This is to certify that <Text style={styles.bold}>{memberName}</Text> ({memberType}
            {cardNo !== '-' ? `, Library Card No: ${cardNo}` : ''}) has returned all library books
            and cleared all library dues/fines as of{' '}
            <Text style={styles.bold}>{issuedDate}</Text>. There are no pending obligations towards
            the School Library.
          </Text>

          <View style={styles.infoTable} wrap={false}>
            {[
              ['Member Name', memberName],
              ['Member Category', memberType],
              ['Library Card No.', cardNo],
              ['Admission / Emp Ref', certificate.admission_number || certificate.employee_code || '-'],
              ['Class / Department', certificate.class_section || certificate.department || '-'],
              ['Purpose / Remarks', certificate.purpose || certificate.remarks || 'General Clearance'],
              ['Unreturned Books', String(outstandingBooks)],
              ['Pending Library Fines', formatInrCurrency(outstandingFines)],
              ['Date of Issue', issuedDate],
            ].map(([label, val], idx, arr) => (
              <View
                key={label}
                style={[styles.infoRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
              >
                <Text style={styles.infoLabelCell}>{label}</Text>
                <Text style={styles.infoValCell}>{val}</Text>
              </View>
            ))}
          </View>

          <View style={styles.clearanceBox} wrap={false}>
            <Text style={styles.clearanceTitle}>STATUS: CLEARED — NO LIBRARY DUES PENDING</Text>
            <Text style={styles.clearanceText}>
              Verified against active library circulation, overdue ledger, and fine settlement records.
            </Text>
          </View>
        </View>

        <View style={styles.sigRow} wrap={false}>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigLabel}>Librarian Signature</Text>
          </View>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigLabel}>Member / Guardian</Text>
          </View>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigLabel}>Principal / Head</Text>
          </View>
        </View>
      </View>
    </Page>
  );
};

const LibraryClearanceDocument = ({ certificate = {}, copyType = 'ALL', schoolLogoUri = '' }) => {
  const normalized = String(copyType || 'ALL').trim().toUpperCase();
  const copyList =
    normalized === 'ALL'
      ? ['OFFICE', 'LIBRARY', 'MEMBER']
      : COPY_META[normalized]
      ? [normalized]
      : ['OFFICE', 'LIBRARY', 'MEMBER'];

  return (
    <Document
      title={`Library Clearance - ${certificate.certificate_no || certificate.id || ''}`}
      creator="Growvidya School ERP"
    >
      {copyList.map((ck) => (
        <ClearanceCopyPage
          key={ck}
          certificate={certificate}
          copyKey={ck}
          schoolLogoUri={schoolLogoUri}
        />
      ))}
    </Document>
  );
};

export default LibraryClearanceDocument;
