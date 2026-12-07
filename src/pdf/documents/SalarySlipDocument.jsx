import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { formatInrCurrency, numberToIndianWords } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9.5,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    padding: 34,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2340',
    paddingBottom: 10,
    marginBottom: 14,
  },
  schoolName: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 12.5,
    fontWeight: 700,
    color: '#1e293b',
    marginTop: 4,
  },
  metaTable: {
    borderWidth: 0.75,
    borderColor: '#334155',
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.75,
    borderBottomColor: '#cbd5e1',
  },
  metaCell: {
    width: '50%',
    paddingVertical: 6,
    paddingHorizontal: 9,
    fontSize: 9,
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
  },
  bold: {
    fontWeight: 700,
  },
  payTable: {
    borderWidth: 0.75,
    borderColor: '#334155',
    marginBottom: 14,
  },
  payHead: {
    flexDirection: 'row',
    backgroundColor: '#0c2340',
  },
  th: {
    color: '#ffffff',
    fontSize: 8.5,
    fontWeight: 700,
    paddingVertical: 6.5,
    paddingHorizontal: 8,
  },
  tr: {
    flexDirection: 'row',
    borderTopWidth: 0.75,
    borderTopColor: '#cbd5e1',
  },
  td: {
    fontSize: 9,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
  },
  netRow: {
    flexDirection: 'row',
    borderTopWidth: 1.2,
    borderTopColor: '#0c2340',
    backgroundColor: '#f0fdf4',
  },
  wordsBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderLeftWidth: 3,
    borderLeftColor: '#0c2340',
    padding: 8,
    marginBottom: 16,
  },
  sigWrap: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 34,
  },
  sigBox: {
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
  sigLabel: {
    fontSize: 9,
    fontWeight: 700,
    color: '#0c2340',
  },
  footnote: {
    fontSize: 8,
    color: '#64748b',
    textAlign: 'center',
    borderTopWidth: 0.6,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
  },
});

const formatMonthYear = (dateStr) => {
  if (!dateStr) return 'Monthly';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

const SalarySlipDocument = ({ salary = {}, context = {} }) => {
  const monthYear = formatMonthYear(salary.payment_date);
  const designation =
    salary.type_name ||
    (Number(salary.user_type) === 2 ? 'Teacher' : Number(salary.user_type) === 3 ? 'Driver' : 'Staff');
  const basic = Number(salary.basic_salary || 0);
  const deductions = Number(salary.total_deductions || 0);
  const net = Number(salary.net_salary || Math.max(0, basic - deductions));
  const schoolName = salary.school_name || context.schoolName || 'Growvidya Institution';

  return (
    <Document
      title={`Salary Slip - ${salary.employee_name || 'Employee'} (${monthYear})`}
      creator="Growvidya School ERP"
    >
      <Page size="A4" style={styles.page}>
        <View>
          <View style={styles.header}>
            <Text style={styles.schoolName}>{schoolName}</Text>
            <Text style={styles.title}>Salary Slip — {monthYear}</Text>
          </View>

          <View style={styles.metaTable} wrap={false}>
            <View style={styles.metaRow}>
              <Text style={styles.metaCell}>
                <Text style={styles.bold}>Employee Name: </Text>
                {salary.employee_name || '—'}
              </Text>
              <Text style={[styles.metaCell, { borderRightWidth: 0 }]}>
                <Text style={styles.bold}>Employee ID: </Text>
                {salary.employee_id || '—'}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaCell}>
                <Text style={styles.bold}>Designation: </Text>
                {designation}
              </Text>
              <Text style={[styles.metaCell, { borderRightWidth: 0 }]}>
                <Text style={styles.bold}>Payment Date: </Text>
                {salary.payment_date || '—'}
              </Text>
            </View>
            <View style={[styles.metaRow, { borderBottomWidth: 0 }]}>
              <Text style={styles.metaCell}>
                <Text style={styles.bold}>Campus / Branch: </Text>
                {salary.campus_name || context.branchName || 'Main Campus'}
              </Text>
              <Text style={[styles.metaCell, { borderRightWidth: 0 }]}>
                <Text style={styles.bold}>Transaction Ref: </Text>
                {salary.transaction_id || salary.reference_no || '—'}
              </Text>
            </View>
          </View>

          <View style={styles.payTable} wrap={false}>
            <View style={styles.payHead}>
              <Text style={[styles.th, { width: '32%' }]}>Earnings</Text>
              <Text style={[styles.th, { width: '18%', textAlign: 'right' }]}>Amount</Text>
              <Text style={[styles.th, { width: '32%' }]}>Deductions</Text>
              <Text style={[styles.th, { width: '18%', textAlign: 'right' }]}>Amount</Text>
            </View>

            <View style={styles.tr}>
              <Text style={[styles.td, { width: '32%' }]}>Basic Salary</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right' }]}>{formatInrCurrency(basic)}</Text>
              <Text style={[styles.td, { width: '32%' }]}>Provident Fund</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right', borderRightWidth: 0 }]}>
                {formatInrCurrency(0)}
              </Text>
            </View>

            <View style={styles.tr}>
              <Text style={[styles.td, { width: '32%' }]}>House Rent Allowance</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right' }]}>{formatInrCurrency(0)}</Text>
              <Text style={[styles.td, { width: '32%' }]}>Professional Tax</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right', borderRightWidth: 0 }]}>
                {formatInrCurrency(0)}
              </Text>
            </View>

            <View style={styles.tr}>
              <Text style={[styles.td, { width: '32%' }]}>Medical Allowance</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right' }]}>{formatInrCurrency(0)}</Text>
              <Text style={[styles.td, { width: '32%' }]}>Leave / Other Deductions</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right', borderRightWidth: 0 }]}>
                {formatInrCurrency(deductions)}
              </Text>
            </View>

            <View style={[styles.tr, { backgroundColor: '#f1f5f9' }]}>
              <Text style={[styles.td, { width: '32%', fontWeight: 700 }]}>Total Earnings</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right', fontWeight: 700 }]}>
                {formatInrCurrency(basic)}
              </Text>
              <Text style={[styles.td, { width: '32%', fontWeight: 700 }]}>Total Deductions</Text>
              <Text style={[styles.td, { width: '18%', textAlign: 'right', fontWeight: 700, borderRightWidth: 0 }]}>
                {formatInrCurrency(deductions)}
              </Text>
            </View>

            <View style={styles.netRow}>
              <Text style={[styles.td, { width: '82%', fontWeight: 700, fontSize: 10.5, color: '#166534' }]}>
                Net Salary Payable
              </Text>
              <Text
                style={[
                  styles.td,
                  { width: '18%', textAlign: 'right', fontWeight: 700, fontSize: 10.5, color: '#166534', borderRightWidth: 0 },
                ]}
              >
                {formatInrCurrency(net)}
              </Text>
            </View>
          </View>

          <View style={styles.wordsBox} wrap={false}>
            <Text style={{ fontSize: 9, fontWeight: 700, color: '#0c2340' }}>
              Amount in Words:{' '}
              <Text style={{ fontWeight: 400, fontStyle: 'italic', color: '#0f172a' }}>
                {numberToIndianWords(net)}
              </Text>
            </Text>
          </View>

          <View style={styles.sigWrap} wrap={false}>
            <View style={styles.sigBox}>
              <View style={styles.sigLine} />
              <Text style={styles.sigLabel}>Authorized Signature</Text>
            </View>
          </View>
        </View>

        <Text style={styles.footnote}>
          This is a computer-generated salary slip and does not require a physical stamp or seal.
        </Text>
      </Page>
    </Document>
  );
};

export default SalarySlipDocument;
