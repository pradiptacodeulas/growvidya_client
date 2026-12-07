import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer';
import { formatReceiptDate } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 9,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    padding: 24,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  frame: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#0c2340',
    padding: 16,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2340',
    paddingBottom: 9,
    marginBottom: 8,
  },
  logo: {
    width: 46,
    height: 46,
    objectFit: 'contain',
    marginRight: 10,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  schoolTitle: {
    fontSize: 15.5,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  schoolSub: {
    fontSize: 8,
    color: '#475569',
    textAlign: 'center',
    marginTop: 1.5,
  },
  banner: {
    backgroundColor: '#0c2340',
    paddingVertical: 4.5,
    paddingHorizontal: 14,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 10,
  },
  bannerText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: 0.8,
  },

  /* Student Info Box */
  studentBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 9,
    marginBottom: 10,
  },
  infoRow: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 3.5,
  },
  infoPair: {
    flex: 1,
    flexDirection: 'row',
  },
  infoLabel: {
    width: 82,
    fontSize: 8,
    fontWeight: 700,
    color: '#475569',
  },
  infoVal: {
    flex: 1,
    fontSize: 8.5,
    fontWeight: 600,
    color: '#0f172a',
  },

  /* Term Table */
  termTitle: {
    fontSize: 9,
    fontWeight: 700,
    color: '#0c2340',
    backgroundColor: '#e2e8f0',
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    marginTop: 6,
  },
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    marginBottom: 8,
  },
  trHead: {
    flexDirection: 'row',
    backgroundColor: '#1e3a5f',
  },
  th: {
    color: '#ffffff',
    fontSize: 7.5,
    fontWeight: 700,
    paddingVertical: 5,
    paddingHorizontal: 5,
    textAlign: 'center',
  },
  tr: {
    flexDirection: 'row',
    borderTopWidth: 0.6,
    borderTopColor: '#cbd5e1',
  },
  trEven: {
    backgroundColor: '#f8fafc',
  },
  trTotal: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#0c2340',
    backgroundColor: '#eff6ff',
  },
  td: {
    fontSize: 8,
    color: '#1e293b',
    paddingVertical: 4.5,
    paddingHorizontal: 5,
    textAlign: 'center',
  },

  /* Summary Cards */
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    marginBottom: 10,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  sumLabel: {
    fontSize: 7,
    fontWeight: 700,
    color: '#64748b',
    textTransform: 'uppercase',
  },
  sumValue: {
    fontSize: 11,
    fontWeight: 700,
    color: '#0c2340',
    marginTop: 2,
  },

  /* Grade Legend */
  gradeLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    borderWidth: 0.6,
    borderColor: '#e2e8f0',
    padding: 6,
    borderRadius: 3,
    marginBottom: 10,
    backgroundColor: '#f8fafc',
  },
  gradeItem: {
    fontSize: 7.2,
    color: '#475569',
  },

  /* Signatures */
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  sigCol: {
    width: 140,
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
});

const computeGrade = (pct, grades = []) => {
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) return '-';
  const val = Number(pct);
  for (const g of grades) {
    const min = Number(g.min_percentage ?? g.min_mark ?? 0);
    const max = Number(g.max_percentage ?? g.max_mark ?? 100);
    if (val >= min && val <= max) {
      return g.grade_name || g.grade || '-';
    }
  }
  return '-';
};

const formatMarkCell = (m, fm, isAbsent) => {
  if (m === null || m === undefined) return 'NA';
  const score = Number(m) === 0 && isAbsent ? 'A' : String(m);
  return fm !== null && fm !== undefined ? `${score}/${fm}` : score;
};

const MarksheetPage = ({ item }) => {
  const school = item.school || {};
  const student = item.student || {};
  const terms = Array.isArray(item.terms) ? item.terms : [];
  const subjects = Array.isArray(item.subjects) ? item.subjects : [];
  const grades = Array.isArray(item.grades) ? item.grades : [];
  const summary = item.summary || {};

  const studentName = `${student.first_name || ''} ${student.last_name || ''}`.trim() || '-';
  const totalObtained = summary.total_marks_obtained ?? item.total_marks_obtained ?? 0;
  const grandFull = summary.grand_full_marks ?? item.grand_full_marks ?? 0;
  const percentage =
    summary.overall_percentage ??
    item.overall_percentage ??
    (grandFull > 0 ? ((Number(totalObtained) / Number(grandFull)) * 100).toFixed(2) : '0.00');
  const overallGrade =
    summary.overall_grade || item.overall_grade || computeGrade(percentage, grades);
  const resultStatus = String(summary.result_status || item.result_status || 'PASS').toUpperCase();
  const isPass = !resultStatus.includes('FAIL');

  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.frame}>
        <View>
          {/* School Header */}
          <View style={styles.header}>
            {Boolean(item.school_logo_data_uri) && (
              <Image src={item.school_logo_data_uri} style={styles.logo} />
            )}
            <View style={styles.headerCenter}>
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

          <View style={styles.banner}>
            <Text style={styles.bannerText}>
              STATEMENT OF MARKS — SESSION {item.academic_year || student.academic_year || '-'}
            </Text>
          </View>

          {/* Student Info */}
          <View style={styles.studentBox} wrap={false}>
            <View style={styles.infoRow}>
              <View style={styles.infoPair}>
                <Text style={styles.infoLabel}>Student Name:</Text>
                <Text style={styles.infoVal}>{studentName}</Text>
              </View>
              <View style={styles.infoPair}>
                <Text style={styles.infoLabel}>Admission No.:</Text>
                <Text style={styles.infoVal}>{student.admission_no || student.admission_number || '-'}</Text>
              </View>
            </View>
            <View style={styles.infoRow}>
              <View style={styles.infoPair}>
                <Text style={styles.infoLabel}>Class &amp; Section:</Text>
                <Text style={styles.infoVal}>
                  {student.class_name || '-'}{student.section_name ? ` (${student.section_name})` : ''}
                </Text>
              </View>
              <View style={styles.infoPair}>
                <Text style={styles.infoLabel}>Roll Number:</Text>
                <Text style={styles.infoVal}>{student.roll_no || student.roll_number || '-'}</Text>
              </View>
            </View>
            <View style={[styles.infoRow, { marginBottom: 0 }]}>
              <View style={styles.infoPair}>
                <Text style={styles.infoLabel}>Father's Name:</Text>
                <Text style={styles.infoVal}>{student.father_name || '-'}</Text>
              </View>
              <View style={styles.infoPair}>
                <Text style={styles.infoLabel}>Date of Birth:</Text>
                <Text style={styles.infoVal}>{formatReceiptDate(student.dob || student.date_of_birth)}</Text>
              </View>
            </View>
          </View>

          {/* Term Tables */}
          {terms.length === 0 || subjects.length === 0 ? (
            <View style={[styles.table, { padding: 14 }]}>
              <Text style={{ textAlign: 'center', color: '#64748b' }}>
                No subject marks recorded for this student.
              </Text>
            </View>
          ) : (
            terms.map((term, tIdx) => {
              const examTypes = Array.isArray(term.exam_types) ? term.exam_types : [];
              const subjectWidth = examTypes.length > 1 ? '28%' : '38%';
              const dynWidth =
                examTypes.length > 0
                  ? `${Math.floor(32 / examTypes.length)}%`
                  : '0%';

              let termObtainedSum = 0;
              let termFullSum = 0;

              const rows = subjects
                .map((sub) => {
                  const tData = sub.terms ? sub.terms[term.name] : null;
                  if (!tData) return null;
                  const subTotal = Number(tData.total ?? tData.marks_obtained ?? 0);
                  const subFull = Number(tData.full_marks ?? 0);
                  termObtainedSum += subTotal;
                  termFullSum += subFull;
                  const subPct = subFull > 0 ? (subTotal / subFull) * 100 : null;
                  return {
                    name: sub.subject_name || sub.name || '-',
                    tData,
                    subTotal,
                    subFull,
                    grade: tData.grade || computeGrade(subPct, grades),
                  };
                })
                .filter(Boolean);

              return (
                <View key={`term-${term.name || tIdx}`}>
                  <Text style={styles.termTitle}>{term.name || `Term ${tIdx + 1}`}</Text>
                  <View style={styles.table}>
                    <View style={styles.trHead} fixed>
                      <Text style={[styles.th, { width: subjectWidth, textAlign: 'left' }]}>Subject</Text>
                      {examTypes.map((et) => (
                        <Text key={et} style={[styles.th, { width: dynWidth }]}>
                          {et}
                        </Text>
                      ))}
                      <Text style={[styles.th, { flex: 1 }]}>Obtained</Text>
                      <Text style={[styles.th, { flex: 1 }]}>Full</Text>
                      <Text style={[styles.th, { width: '12%' }]}>Grade</Text>
                    </View>

                    {rows.map((r, rIdx) => (
                      <View
                        key={`sub-${r.name}-${rIdx}`}
                        style={[styles.tr, rIdx % 2 === 1 && styles.trEven]}
                        wrap={false}
                      >
                        <Text style={[styles.td, { width: subjectWidth, textAlign: 'left', fontWeight: 600 }]}>
                          {r.name}
                        </Text>
                        {examTypes.map((et) => {
                          const cell = r.tData.types ? r.tData.types[et] : null;
                          const txt = cell
                            ? formatMarkCell(cell.marks, cell.full_marks, cell.is_absent)
                            : 'NA';
                          const isAbs = cell && Number(cell.marks) === 0 && cell.is_absent;
                          return (
                            <Text
                              key={et}
                              style={[
                                styles.td,
                                { width: dynWidth },
                                isAbs && { color: '#dc2626', fontWeight: 700 },
                              ]}
                            >
                              {txt}
                            </Text>
                          );
                        })}
                        <Text style={[styles.td, { flex: 1, fontWeight: 700 }]}>{r.subTotal}</Text>
                        <Text style={[styles.td, { flex: 1 }]}>{r.subFull}</Text>
                        <Text style={[styles.td, { width: '12%', fontWeight: 700 }]}>{r.grade}</Text>
                      </View>
                    ))}

                    <View style={styles.trTotal} wrap={false}>
                      <Text style={[styles.td, { width: subjectWidth, textAlign: 'left', fontWeight: 700 }]}>
                        Term Total
                      </Text>
                      {examTypes.map((et) => (
                        <Text key={et} style={[styles.td, { width: dynWidth }]}>-</Text>
                      ))}
                      <Text style={[styles.td, { flex: 1, fontWeight: 700 }]}>{termObtainedSum}</Text>
                      <Text style={[styles.td, { flex: 1, fontWeight: 700 }]}>{termFullSum}</Text>
                      <Text style={[styles.td, { width: '12%', fontWeight: 700 }]}>
                        {computeGrade(termFullSum > 0 ? (termObtainedSum / termFullSum) * 100 : 0, grades)}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}

          {/* Overall Performance Summary */}
          <View style={styles.summaryRow} wrap={false}>
            <View style={styles.summaryCard}>
              <Text style={styles.sumLabel}>Total Marks</Text>
              <Text style={styles.sumValue}>
                {totalObtained} / {grandFull}
              </Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.sumLabel}>Percentage</Text>
              <Text style={styles.sumValue}>{percentage}%</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.sumLabel}>Overall Grade</Text>
              <Text style={styles.sumValue}>{overallGrade}</Text>
            </View>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: isPass ? '#f0fdf4' : '#fef2f2' },
              ]}
            >
              <Text style={styles.sumLabel}>Result</Text>
              <Text style={[styles.sumValue, { color: isPass ? '#166534' : '#b91c1c' }]}>
                {resultStatus}
              </Text>
            </View>
          </View>
        </View>

        <View wrap={false}>
          {grades.length > 0 && (
            <View style={styles.gradeLegend}>
              <Text style={[styles.gradeItem, { fontWeight: 700 }]}>Grading Scale:</Text>
              {grades.map((g, i) => (
                <Text key={`g-${i}`} style={styles.gradeItem}>
                  {g.grade_name || g.grade} ({g.min_percentage ?? g.min_mark}%-{g.max_percentage ?? g.max_mark}%)
                </Text>
              ))}
            </View>
          )}

          <View style={styles.sigRow}>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigLabel}>Class Teacher</Text>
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

          <Text style={{ fontSize: 7.5, color: '#64748b', textAlign: 'right', marginTop: 8 }}>
            Date of Issue: {formatReceiptDate(item.issue_date || new Date().toISOString())}
          </Text>
        </View>
      </View>
    </Page>
  );
};

const MarksheetDocument = ({ items = [] }) => {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  return (
    <Document title={`Marksheet (${list.length})`} creator="Growvidya School ERP">
      {list.map((item, idx) => (
        <MarksheetPage key={`ms-${item.student?.id || idx}`} item={item} />
      ))}
    </Document>
  );
};

export default MarksheetDocument;
