import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Accordion, Badge, Button, Card, Spinner, Table } from 'react-bootstrap';
import { fetchChildExamResultsApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import { openMarksheetPdfInTab } from '../../pdf/recordsPdf';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';

const formatScore = (val) => {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return Number.isInteger(num) ? String(num) : Number(num.toFixed(2)).toString();
};

const parsePositiveMarks = (val) => {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (Number.isNaN(num) || num <= 0) return null;
  return num;
};

const resolveExamTypes = (exam, subjects) => {
  if (Array.isArray(exam?.exam_types) && exam.exam_types.length > 0) {
    return exam.exam_types;
  }
  const typeSet = new Set();
  (subjects || []).forEach((sub) => {
    Object.keys(sub.marks_by_type || {}).forEach((t) => {
      if (t) typeSet.add(t);
    });
    Object.keys(sub.full_marks_by_type || {}).forEach((t) => {
      if (t) typeSet.add(t);
    });
  });
  if (typeSet.size > 0) {
    return Array.from(typeSet);
  }
  const inferred = [];
  if ((subjects || []).some((s) => s.practical !== null && s.practical !== undefined)) {
    inferred.push('Practical');
  }
  if ((subjects || []).some((s) => s.assessment !== null && s.assessment !== undefined)) {
    inferred.push('Assessment');
  }
  if ((subjects || []).some((s) => s.theory !== null && s.theory !== undefined)) {
    inferred.push('Theory');
  }
  return inferred;
};

const getComponentValues = (sub, typeName) => {
  if (
    Object.prototype.hasOwnProperty.call(sub.marks_by_type || {}, typeName) ||
    Object.prototype.hasOwnProperty.call(sub.full_marks_by_type || {}, typeName)
  ) {
    return {
      score: sub.marks_by_type?.[typeName],
      full: sub.full_marks_by_type?.[typeName],
    };
  }
  const lower = String(typeName || '').toLowerCase();
  if (lower.includes('pract')) {
    return { score: sub.practical, full: sub.practical_full_marks };
  }
  if (lower.includes('assess') || lower.includes('asses')) {
    return { score: sub.assessment, full: sub.assessment_full_marks };
  }
  if (lower.includes('theor') || lower.includes('written')) {
    return { score: sub.theory, full: sub.theory_full_marks };
  }
  return { score: null, full: null };
};

const ParentExamResults = () => {
  const { activeChild, parent } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [examResults, setExamResults] = useState([]);
  const [expandedExams, setExpandedExams] = useState(['0']);

  useEffect(() => {
    const loadResults = async () => {
      if (!activeChild?.id) return;
      try {
        setLoading(true);
        const res = await fetchChildExamResultsApi(activeChild.id);
        const list = Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data)
            ? res.data
            : [];
        setExamResults(list);
      } catch (err) {
        console.error('Failed to load exam results:', err);
      } finally {
        setLoading(false);
      }
    };

    loadResults();
  }, [activeChild?.id]);

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || '-';
  const className = activeChild?.class_name || '-';
  const sectionName = activeChild?.section_name || '-';
  const rollNumber = activeChild?.roll_number || '-';

  const displayResults = examResults || [];

  // Helper to group or format marks by subject while preserving configured full marks
  const formatSubjectMarks = (marksList = [], subjectsList = []) => {
    if (Array.isArray(subjectsList) && subjectsList.length > 0) {
      return subjectsList.map((sub) => {
        const obtained =
          sub.obtained !== null && sub.obtained !== undefined
            ? sub.obtained
            : sub.obtained_marks !== null && sub.obtained_marks !== undefined
              ? sub.obtained_marks
              : sub.total !== null && sub.total !== undefined
                ? sub.total
                : null;
        const fullMarks = parsePositiveMarks(sub.full_marks ?? sub.max_marks);
        return {
          subject_id: sub.subject_id,
          subject_name: sub.subject_name || 'Subject',
          practical: sub.practical ?? null,
          assessment: sub.assessment ?? null,
          theory: sub.theory ?? null,
          practical_full_marks: parsePositiveMarks(sub.practical_full_marks),
          assessment_full_marks: parsePositiveMarks(sub.assessment_full_marks),
          theory_full_marks: parsePositiveMarks(sub.theory_full_marks),
          marks_by_type: sub.marks_by_type || {},
          full_marks_by_type: sub.full_marks_by_type || {},
          obtained,
          total: obtained !== null ? formatScore(obtained) : '-',
          full_marks: fullMarks,
          grade_name: sub.grade_name || sub.grade || '-',
        };
      });
    }

    const subjectMap = new Map();

    marksList.forEach((m) => {
      const subKey = m.subject_id ?? m.subject_name ?? 'Subject';
      const subName = m.subject_name || 'Subject';
      const existing = subjectMap.get(subKey) || {
        subject_id: m.subject_id,
        subject_name: subName,
        practical: null,
        assessment: null,
        theory: null,
        practical_full_marks: null,
        assessment_full_marks: null,
        theory_full_marks: null,
        marks_by_type: {},
        full_marks_by_type: {},
        full_marks_sum: 0,
        has_full_marks: false,
        grade_name: m.grade_name || m.grade || '-',
      };

      const rawTypeName = m.exam_type_name || m.exam_type || '';
      const typeName = String(rawTypeName).toLowerCase();
      const score = m.marks !== undefined && m.marks !== null && m.marks !== '' ? Number(m.marks) : null;
      const compMax = parsePositiveMarks(m.full_marks ?? m.max_marks);

      if (rawTypeName && score !== null && !Number.isNaN(score)) {
        existing.marks_by_type[rawTypeName] = score;
      }
      if (rawTypeName && compMax !== null) {
        existing.full_marks_by_type[rawTypeName] = compMax;
      }
      if (compMax !== null) {
        existing.full_marks_sum = Number((existing.full_marks_sum + compMax).toFixed(2));
        existing.has_full_marks = true;
      }

      if (typeName.includes('pract')) {
        existing.practical = score;
        if (compMax !== null) existing.practical_full_marks = compMax;
      } else if (typeName.includes('asses') || typeName.includes('assess')) {
        existing.assessment = score;
        if (compMax !== null) existing.assessment_full_marks = compMax;
      } else if (typeName.includes('theor') || typeName.includes('written')) {
        existing.theory = score;
        if (compMax !== null) existing.theory_full_marks = compMax;
      } else {
        if (m.practical !== undefined && m.practical !== null) existing.practical = Number(m.practical);
        if (m.assessment !== undefined && m.assessment !== null) existing.assessment = Number(m.assessment);
        if (m.assesment !== undefined && m.assesment !== null) existing.assessment = Number(m.assesment);
        if (m.theory !== undefined && m.theory !== null) existing.theory = Number(m.theory);
        if (existing.theory === null && score !== null) existing.theory = score;
      }

      if (m.grade_name) existing.grade_name = m.grade_name;
      subjectMap.set(subKey, existing);
    });

    return Array.from(subjectMap.values()).map((sub) => {
      const typeValues = Object.values(sub.marks_by_type).filter(
        (v) => v !== null && v !== undefined && !Number.isNaN(Number(v))
      );
      let obtained = null;
      if (typeValues.length > 0) {
        obtained = Number(typeValues.reduce((sum, v) => sum + Number(v), 0).toFixed(2));
      } else {
        const p = sub.practical !== null ? Number(sub.practical) : NaN;
        const a = sub.assessment !== null ? Number(sub.assessment) : NaN;
        const t = sub.theory !== null ? Number(sub.theory) : NaN;
        if (!Number.isNaN(p) || !Number.isNaN(a) || !Number.isNaN(t)) {
          obtained = Number(
            ((Number.isNaN(p) ? 0 : p) + (Number.isNaN(a) ? 0 : a) + (Number.isNaN(t) ? 0 : t)).toFixed(2)
          );
        }
      }
      return {
        ...sub,
        obtained,
        total: obtained !== null ? formatScore(obtained) : '-',
        full_marks: sub.has_full_marks ? sub.full_marks_sum : null,
      };
    });
  };

  const renderScoreWithFull = (score, full) => {
    const hasScore = score !== null && score !== undefined && score !== '' && !Number.isNaN(Number(score));
    const fullVal = parsePositiveMarks(full);
    if (!hasScore) return <span className="text-muted">-</span>;
    return (
      <span>
        <span className="fw-semibold text-primary">{formatScore(score)}</span>
        {fullVal !== null && (
          <span className="text-muted small ms-1">/ {formatScore(fullVal)}</span>
        )}
      </span>
    );
  };

  const handleOpenExamMarksheetPdf = async (exam, subjectsList) => {
    try {
      const termName = exam.exam_name || 'Examination';
      const dynamicTypes =
        Array.isArray(exam.exam_types) && exam.exam_types.length > 0 ? exam.exam_types : [];
      let totalObtained = 0;
      let totalFull = 0;
      const mappedSubjects = (subjectsList || []).map((s) => {
        const obtained = s.obtained !== null && s.obtained !== undefined ? Number(s.obtained) || 0 : 0;
        const full = parsePositiveMarks(s.full_marks ?? s.max_marks);
        totalObtained = Number((totalObtained + obtained).toFixed(2));
        if (full !== null) {
          totalFull = Number((totalFull + full).toFixed(2));
        }

        const typesMap = {};
        dynamicTypes.forEach((et) => {
          const compScore = s.marks_by_type?.[et];
          const compFull = parsePositiveMarks(s.full_marks_by_type?.[et]);
          if (compScore !== undefined || compFull !== null) {
            typesMap[et] = {
              marks: compScore !== undefined ? compScore : null,
              full_marks: compFull,
              is_absent: false,
            };
          }
        });

        return {
          subject_name: s.subject_name,
          terms: {
            [termName]: {
              total: obtained,
              full_marks: full ?? 0,
              grade: s.grade_name || '-',
              types: typesMap,
            },
          },
        };
      });
      const pct = totalFull > 0 ? ((totalObtained / totalFull) * 100).toFixed(2) : '0.00';
      const resolvedStatus =
        Number(exam.result_status) === 2 || String(exam.result_status || '').toUpperCase().includes('FAIL')
          ? 'FAIL'
          : 'PASS';

      await openMarksheetPdfInTab(
        [
          {
            school: {
              school_name: parent?.school_name || parent?.schoolName || 'School',
              school_address: parent?.school_address || parent?.address || '',
            },
            student: {
              id: activeChild?.id,
              first_name: fullName,
              last_name: '',
              admission_no: admNo,
              class_name: exam.class_name || className,
              section_name: sectionName,
              roll_no: rollNumber,
              father_name: activeChild?.father_name || parent?.name || '-',
              dob: activeChild?.dob || activeChild?.date_of_birth || '',
            },
            academic_year: exam.academic_year || '-',
            terms: [{ name: termName, exam_types: dynamicTypes }],
            subjects: mappedSubjects,
            summary: {
              total_marks_obtained: totalObtained,
              grand_full_marks: totalFull,
              overall_percentage: exam.percentage ?? pct,
              overall_grade: exam.overallGrade || exam.grade || '-',
              result_status: resolvedStatus,
            },
          },
        ],
        {
          title: `Marksheet - ${termName}`,
          fallbackFileName: `Marksheet_${String(fullName).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
        }
      );
    } catch (err) {
      console.error('Failed to open parent marksheet PDF:', err);
      toast.error('Failed to open marksheet PDF.');
    }
  };

  return (
    <div className="content">
      {/* Student Profile Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={photo}
                name={fullName}
                size={60}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h5 className="fw-bold text-dark mb-0">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                    Admission Number : {admNo}
                  </Badge>
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName !== '-' && sectionName ? `(${sectionName})` : ''}
                    </strong>
                  </span>
                  <span className="text-muted opacity-50">&bull;</span>
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-list-numbers me-1 text-info"></i>
                    Roll No: <strong className="text-dark ms-1">{rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex gap-2">
              <Link
                to="/parent/dashboard"
                className="btn btn-outline-secondary btn-sm fw-semibold d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-1"></i> Back to Dashboard
              </Link>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Academic Exam Results Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3">
          <Card.Title as="h5" className="fw-bold text-dark mb-0">
            Academic Exam Results
          </Card.Title>
        </Card.Header>
        <Card.Body className="p-4">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span>Loading exam results...</span>
            </div>
          ) : displayResults.length === 0 ? (
            <NoData
              title="No Exam Results Published Yet"
              message="Exam results and marksheets will appear here once published by the school administration."
              imageHeight={120}
              py={4}
            />
          ) : (
            <Accordion
              id="examResultAccordion"
              activeKey={expandedExams}
              onSelect={(keys) => setExpandedExams(Array.isArray(keys) ? keys : keys ? [keys] : [])}
              alwaysOpen
            >
              {displayResults.map((exam, idx) => {
                const subjects = formatSubjectMarks(exam.marks || [], exam.subjects || []);
                const examTypesList = resolveExamTypes(exam, subjects);
                const componentColCount = examTypesList.length;

                const computedObtained = Number(
                  subjects
                    .reduce((sum, s) => sum + (s.obtained !== null ? Number(s.obtained) || 0 : 0), 0)
                    .toFixed(2)
                );
                const computedFull = Number(
                  subjects
                    .reduce((sum, s) => sum + (s.full_marks !== null ? Number(s.full_marks) : 0), 0)
                    .toFixed(2)
                );
                const grandFullMarks =
                  parsePositiveMarks(exam.totalMarks) ?? (computedFull > 0 ? computedFull : null);
                const grandObtained =
                  exam.obtainedMarks !== null && exam.obtainedMarks !== undefined
                    ? Number(exam.obtainedMarks)
                    : computedObtained;
                const examPct =
                  exam.percentage !== null && exam.percentage !== undefined
                    ? exam.percentage
                    : grandFullMarks !== null && grandFullMarks > 0
                      ? Number(((grandObtained / grandFullMarks) * 100).toFixed(2))
                      : null;

                return (
                  <Accordion.Item
                    key={exam.exam_result_id || exam.exam_id || idx}
                    eventKey={String(idx)}
                    className="border rounded-3 mb-3 overflow-hidden shadow-sm"
                  >
                    <Accordion.Header>
                      <div className="d-flex align-items-center justify-content-between w-100 flex-wrap gap-2 pe-3">
                        <div className="d-flex align-items-center flex-wrap gap-2 fw-bold text-dark">

                          <span>{exam.exam_name || `Term-${idx + 1}`}</span>
                          {exam.academic_year && (
                            <Badge bg="light" text="muted" className="border fw-normal">
                              Session: {exam.academic_year}
                            </Badge>
                          )}
                        </div>
                        <div className="d-flex align-items-center flex-wrap gap-2">
                          {grandFullMarks !== null && (
                            <Badge
                              bg="light"
                              text="dark"
                              className="border fw-semibold px-2 py-1"
                            >
                              Marks: {formatScore(grandObtained)} / {formatScore(grandFullMarks)}
                            </Badge>
                          )}
                          {examPct !== null && (
                            <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle px-2 py-1">
                              {formatScore(examPct)}%
                            </Badge>
                          )}
                          {(exam.overallGrade || exam.grade) && (exam.overallGrade || exam.grade) !== '-' && (
                            <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle px-2 py-1">
                              Grade: {exam.overallGrade || exam.grade}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </Accordion.Header>
                    <Accordion.Body className="p-0">
                      <div className="d-flex justify-content-end px-3 py-2 bg-light border-bottom">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline-primary"
                          className="fw-semibold"
                          onClick={() => handleOpenExamMarksheetPdf(exam, subjects)}
                        >
                          View Marksheet
                        </Button>
                      </div>
                      <Table striped bordered hover responsive className="align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th className="ps-3 py-3">Subject Name</th>
                            {examTypesList.map((typeName) => (
                              <th key={typeName} className="text-center py-3">
                                {typeName}
                              </th>
                            ))}
                            <th className="text-center py-3">Full Marks</th>
                            <th className="text-center py-3">Obtained Marks</th>
                            <th className="text-center pe-3 py-3">Grade</th>
                          </tr>
                        </thead>
                        <tbody>
                          {subjects.length === 0 ? (
                            <tr>
                              <td
                                colSpan={componentColCount + 4}
                                className="text-center py-4 text-muted"
                              >
                                No subject marks recorded for this examination.
                              </td>
                            </tr>
                          ) : (
                            subjects.map((sub, sIdx) => (
                              <tr key={sub.subject_id || sIdx}>
                                <td className="ps-3 fw-bold text-dark">{sub.subject_name}</td>
                                {examTypesList.map((typeName) => {
                                  const { score, full } = getComponentValues(sub, typeName);
                                  return (
                                    <td key={typeName} className="text-center">
                                      {renderScoreWithFull(score, full)}
                                    </td>
                                  );
                                })}
                                <td className="text-center fw-semibold text-secondary">
                                  {sub.full_marks !== null ? formatScore(sub.full_marks) : '-'}
                                </td>
                                <td className="text-center fw-bold text-dark">
                                  {sub.total}
                                </td>
                                <td className="text-center pe-3">
                                  <Badge
                                    bg="success-subtle"
                                    text="success-emphasis"
                                    className="border border-success-subtle px-3 py-1"
                                  >
                                    {sub.grade_name || '-'}
                                  </Badge>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        {subjects.length > 0 && (
                          <tfoot className="table-light fw-bold">
                            <tr>
                              <td colSpan={componentColCount + 1} className="ps-3 py-2">
                                Grand Total
                              </td>
                              <td className="text-center py-2 text-secondary">
                                {grandFullMarks !== null ? formatScore(grandFullMarks) : '-'}
                              </td>
                              <td className="text-center py-2 text-primary">
                                {formatScore(grandObtained)}
                              </td>
                              <td className="text-center pe-3 py-2">
                                {examPct !== null ? `${formatScore(examPct)}%` : '-'}
                                {(exam.overallGrade || exam.grade) && (exam.overallGrade || exam.grade) !== '-'
                                  ? ` (${exam.overallGrade || exam.grade})`
                                  : ''}
                              </td>
                            </tr>
                          </tfoot>
                        )}
                      </Table>
                    </Accordion.Body>
                  </Accordion.Item>
                );
              })}
            </Accordion>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default ParentExamResults;
