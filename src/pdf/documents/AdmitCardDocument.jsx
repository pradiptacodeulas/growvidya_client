import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer';
import { formatReceiptDate } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9.5,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    padding: 26,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  outerBorder: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#0c2340',
    padding: 18,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2340',
    paddingBottom: 10,
    marginBottom: 10,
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
  schoolTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  schoolSub: {
    fontSize: 8.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 2,
  },
  titleBand: {
    backgroundColor: '#0c2340',
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 12,
  },
  titleBandText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  examMetaLine: {
    textAlign: 'center',
    fontSize: 10,
    fontWeight: 700,
    color: '#1e3a8a',
    marginBottom: 12,
  },

  /* Student Details + Photo */
  profileRow: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 10,
  },
  profileGrid: {
    flex: 1,
  },
  infoLine: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  infoLabel: {
    width: 96,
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
  photoBox: {
    width: 74,
    height: 88,
    borderWidth: 1,
    borderColor: '#94a3b8',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImg: {
    width: 74,
    height: 88,
    objectFit: 'cover',
  },
  photoPlaceholder: {
    fontSize: 7.5,
    color: '#94a3b8',
    textAlign: 'center',
  },

  /* Schedule Table */
  sectionTitle: {
    fontSize: 9.5,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    marginBottom: 12,
  },
  trHead: {
    flexDirection: 'row',
    backgroundColor: '#0c2340',
  },
  th: {
    color: '#ffffff',
    fontSize: 8,
    fontWeight: 700,
    textTransform: 'uppercase',
    paddingVertical: 6,
    paddingHorizontal: 6,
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
    fontSize: 8.5,
    color: '#1e293b',
    paddingVertical: 5.5,
    paddingHorizontal: 6,
  },

  /* Instructions */
  instructionsBox: {
    borderWidth: 0.75,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 4,
    padding: 9,
    marginBottom: 12,
  },
  instTitle: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#0c2340',
    marginBottom: 3,
    textTransform: 'uppercase',
  },
  instItem: {
    fontSize: 7.8,
    color: '#475569',
    lineHeight: 1.45,
  },

  /* Signatures */
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingTop: 10,
  },
  sigCol: {
    width: 145,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 22,
    borderBottomWidth: 0.75,
    borderBottomColor: '#64748b',
    marginBottom: 3,
  },
  sigLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: '#0c2340',
  },
  issueFooter: {
    fontSize: 7.5,
    color: '#64748b',
    textAlign: 'right',
    marginTop: 8,
  },
});

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const formatTime12 = (tStr) => {
  if (!tStr) return '';
  if (/\b(AM|PM)\b/i.test(tStr)) return tStr;
  const parts = String(tStr).split(':');
  if (parts.length >= 2) {
    let h = parseInt(parts[0], 10);
    const min = parts[1];
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${String(h).padStart(2, '0')}:${min} ${ampm}`;
  }
  return tStr;
};

const formatScheduleDate = (raw) => {
  if (!raw) return { date: '-', day: '-' };
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return { date: String(raw), day: '-' };
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return {
    date: `${dd}/${mm}/${d.getFullYear()}`,
    day: DAY_NAMES[d.getDay()] || '-',
  };
};

const AdmitCardPage = ({ item }) => {
  const school = item.school || {};
  const student = item.student || {};
  const exam = item.exam || {};
  const schedules = Array.isArray(item.schedules) ? item.schedules : [];

  const studentName = `${student.first_name || ''} ${student.last_name || ''}`.trim() || '-';
  const examName = exam.exam_name || exam.title || item.exam_name || 'Examination';
  const session = item.academic_year || student.academic_year || '-';

  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.outerBorder}>
        <View>
          {/* School Header */}
          <View style={styles.header}>
            {Boolean(item.school_logo_data_uri) && (
              <Image src={item.school_logo_data_uri} style={styles.logo} />
            )}
            <View style={styles.headerText}>
              <Text style={styles.schoolTitle}>
                {school.school_title || school.school_name || 'SCHOOL'}
              </Text>
              {Boolean(school.affiliation_board) && (
                <Text style={styles.schoolSub}>{school.affiliation_board}</Text>
              )}
              {Boolean(school.address || school.school_address) && (
                <Text style={styles.schoolSub}>{school.address || school.school_address}</Text>
              )}
            </View>
          </View>

          <View style={styles.titleBand}>
            <Text style={styles.titleBandText}>EXAMINATION ADMIT CARD</Text>
          </View>
          <Text style={styles.examMetaLine}>
            {examName} — Academic Session {session}
          </Text>

          {/* Student Profile + Photo */}
          <View style={styles.profileRow} wrap={false}>
            <View style={styles.profileGrid}>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>Student Name:</Text>
                <Text style={styles.infoVal}>{studentName}</Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>Father's Name:</Text>
                <Text style={styles.infoVal}>{student.father_name || '-'}</Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>Class &amp; Section:</Text>
                <Text style={styles.infoVal}>
                  {student.class_name || '-'}{student.section_name ? ` (${student.section_name})` : ''}
                </Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>Roll Number:</Text>
                <Text style={styles.infoVal}>{student.roll_number || student.roll_no || '-'}</Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>Admission No.:</Text>
                <Text style={styles.infoVal}>{student.admission_number || student.admission_no || '-'}</Text>
              </View>
              <View style={[styles.infoLine, { marginBottom: 0 }]}>
                <Text style={styles.infoLabel}>DOB / Gender:</Text>
                <Text style={styles.infoVal}>
                  {formatReceiptDate(student.dob || student.date_of_birth)} / {student.gender || '-'}
                </Text>
              </View>
            </View>

            <View style={styles.photoBox}>
              {item.student_photo_data_uri ? (
                <Image src={item.student_photo_data_uri} style={styles.photoImg} />
              ) : (
                <Text style={styles.photoPlaceholder}>STUDENT{'\n'}PHOTO</Text>
              )}
            </View>
          </View>

          {/* Exam Schedule Table */}
          <Text style={styles.sectionTitle}>Examination Timetable</Text>
          <View style={styles.table}>
            <View style={styles.trHead} fixed>
              <Text style={[styles.th, { width: '8%', textAlign: 'center' }]}>#</Text>
              <Text style={[styles.th, { width: '16%' }]}>Date</Text>
              <Text style={[styles.th, { width: '15%' }]}>Day</Text>
              <Text style={[styles.th, { width: '31%' }]}>Subject</Text>
              <Text style={[styles.th, { width: '18%' }]}>Timing</Text>
              <Text style={[styles.th, { width: '12%' }]}>Room</Text>
            </View>

            {schedules.length === 0 ? (
              <View style={styles.tr}>
                <Text style={[styles.td, { width: '100%', textAlign: 'center', color: '#64748b' }]}>
                  No subject exam schedules configured for this exam.
                </Text>
              </View>
            ) : (
              schedules.map((sch, idx) => {
                const { date, day } = formatScheduleDate(sch.date || sch.exam_date);
                const sTime = formatTime12(sch.start_time);
                const eTime = formatTime12(sch.end_time);
                const timing = sTime && eTime ? `${sTime} - ${eTime}` : sTime || eTime || '-';
                return (
                  <View
                    key={`sch-${sch.id || idx}`}
                    style={[styles.tr, idx % 2 === 1 && styles.trEven]}
                    wrap={false}
                  >
                    <Text style={[styles.td, { width: '8%', textAlign: 'center' }]}>{idx + 1}</Text>
                    <Text style={[styles.td, { width: '16%', fontWeight: 600 }]}>{date}</Text>
                    <Text style={[styles.td, { width: '15%' }]}>{day}</Text>
                    <Text style={[styles.td, { width: '31%', fontWeight: 600 }]}>
                      {sch.subject_name || sch.subject || '-'}
                    </Text>
                    <Text style={[styles.td, { width: '18%' }]}>{timing}</Text>
                    <Text style={[styles.td, { width: '12%' }]}>{sch.room_no || sch.room || '-'}</Text>
                  </View>
                );
              })
            )}
          </View>
        </View>

        <View wrap={false}>
          <View style={styles.instructionsBox}>
            <Text style={styles.instTitle}>Important Instructions for Candidates</Text>
            <Text style={styles.instItem}>1. Candidate must carry this Admit Card to the examination hall for every paper.</Text>
            <Text style={styles.instItem}>2. Reach the examination centre at least 20 minutes before the scheduled start time.</Text>
            <Text style={styles.instItem}>3. Electronic gadgets, calculators (unless permitted), and unauthorized notes are strictly prohibited.</Text>
          </View>

          <View style={styles.sigRow}>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigLabel}>Student Signature</Text>
            </View>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigLabel}>Exam Controller</Text>
            </View>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigLabel}>Principal</Text>
            </View>
          </View>

          <Text style={styles.issueFooter}>
            Issued On: {formatReceiptDate(new Date().toISOString())}
          </Text>
        </View>
      </View>
    </Page>
  );
};

const AdmitCardDocument = ({ items = [] }) => {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  return (
    <Document title={`Admit Cards (${list.length})`} creator="Growvidya School ERP">
      {list.map((item, idx) => (
        <AdmitCardPage key={`admit-${item.student?.id || idx}`} item={item} />
      ))}
    </Document>
  );
};

export default AdmitCardDocument;
