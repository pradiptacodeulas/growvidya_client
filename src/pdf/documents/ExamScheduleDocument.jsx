import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { formatReceiptDate } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    padding: 32,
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
  docTitle: {
    fontSize: 12.5,
    fontWeight: 700,
    color: '#1d4ed8',
    marginTop: 4,
    letterSpacing: 0.6,
  },
  metaLine: {
    fontSize: 9,
    color: '#475569',
    marginTop: 3,
  },
  table: {
    width: '100%',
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
    fontSize: 8,
    fontWeight: 700,
    paddingVertical: 6.5,
    paddingHorizontal: 6,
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
    fontSize: 8.5,
    color: '#1e293b',
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 28,
  },
  sigCol: {
    width: 155,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 22,
    borderBottomWidth: 0.75,
    borderBottomColor: '#64748b',
    marginBottom: 4,
  },
  sigText: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#0c2340',
  },
});

const formatTime12 = (t) => {
  if (!t) return '';
  if (/\b(AM|PM)\b/i.test(t)) return t;
  const parts = String(t).split(':');
  if (parts.length < 2) return t;
  let h = parseInt(parts[0], 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${parts[1]} ${ampm}`;
};

const ExamScheduleDocument = ({
  schoolName = 'Growvidya School',
  examName = 'Examination Date Sheet',
  className = '',
  academicYear = '',
  schedules = [],
}) => {
  const list = Array.isArray(schedules) ? schedules : [];

  return (
    <Document title={`Exam Schedule - ${examName}`} creator="Growvidya School ERP">
      <Page size="A4" style={styles.page}>
        <View>
          <View style={styles.header}>
            <Text style={styles.schoolName}>{schoolName}</Text>
            <Text style={styles.docTitle}>EXAMINATION SCHEDULE / DATE SHEET</Text>
            <Text style={styles.metaLine}>
              {[examName, className ? `Class: ${className}` : '', academicYear ? `Session: ${academicYear}` : '']
                .filter(Boolean)
                .join('  •  ')}
            </Text>
          </View>

          <View style={styles.table}>
            <View style={styles.trHead} fixed>
              <Text style={[styles.th, { width: '7%', textAlign: 'center' }]}>#</Text>
              <Text style={[styles.th, { width: '16%' }]}>Date</Text>
              <Text style={[styles.th, { width: '17%' }]}>Class</Text>
              <Text style={[styles.th, { width: '26%' }]}>Subject</Text>
              <Text style={[styles.th, { width: '20%' }]}>Timing</Text>
              <Text style={[styles.th, { width: '14%', textAlign: 'center' }]}>Full / Pass</Text>
            </View>

            {list.length === 0 ? (
              <View style={styles.tr}>
                <Text style={[styles.td, { width: '100%', textAlign: 'center', color: '#64748b' }]}>
                  No exam schedules found for the selected filter.
                </Text>
              </View>
            ) : (
              list.map((sch, idx) => {
                const timing =
                  sch.start_time && sch.end_time
                    ? `${formatTime12(sch.start_time)} - ${formatTime12(sch.end_time)}`
                    : formatTime12(sch.start_time) || '-';
                const marks =
                  sch.full_marks || sch.max_marks
                    ? `${sch.full_marks || sch.max_marks} / ${sch.pass_marks ?? '-'}`
                    : '-';
                return (
                  <View
                    key={`ex-${sch.id || idx}`}
                    style={[styles.tr, idx % 2 === 1 && styles.trEven]}
                    wrap={false}
                  >
                    <Text style={[styles.td, { width: '7%', textAlign: 'center' }]}>{idx + 1}</Text>
                    <Text style={[styles.td, { width: '16%', fontWeight: 600 }]}>
                      {formatReceiptDate(sch.exam_date || sch.date)}
                    </Text>
                    <Text style={[styles.td, { width: '17%' }]}>{sch.class_name || className || '-'}</Text>
                    <Text style={[styles.td, { width: '26%', fontWeight: 600 }]}>
                      {sch.subject_name || sch.subject || '-'}
                    </Text>
                    <Text style={[styles.td, { width: '20%' }]}>{timing}</Text>
                    <Text style={[styles.td, { width: '14%', textAlign: 'center' }]}>{marks}</Text>
                  </View>
                );
              })
            )}
          </View>
        </View>

        <View wrap={false}>
          <View style={styles.sigRow}>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigText}>Controller of Examinations</Text>
            </View>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigText}>Principal</Text>
            </View>
          </View>
          <Text style={{ fontSize: 7.5, color: '#64748b', textAlign: 'right', marginTop: 10 }}>
            Published On: {formatReceiptDate(new Date().toISOString())}
          </Text>
        </View>
      </Page>
    </Document>
  );
};

export default ExamScheduleDocument;
