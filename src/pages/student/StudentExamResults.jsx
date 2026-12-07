import { useEffect, useState, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { Accordion, Badge, Button, Card, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentExamResultsApi } from '../../api/studentPortal.api';
import { openMarksheetPdfInTab } from '../../pdf/recordsPdf';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';

const formatScore = (val) => {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
};

const StudentExamResults = () => {
  const { student } = useSelector((state) => state.studentAuth);

  const [examData, setExamData] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(true);

  const loadResults = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchStudentExamResultsApi({ page, limit });
        const payload = res?.data?.data ?? res?.data ?? {};
        if (Array.isArray(payload)) {
          setExamData(payload);
          setPagination({ total: payload.length, page: 1, limit, totalPages: 1 });
        } else {
          const items = Array.isArray(payload.items) ? payload.items : [];
          setExamData(items);
          setPagination(
            payload.pagination || { total: items.length, page, limit, totalPages: 1 }
          );
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load examination results.');
        }
        setExamData([]);
        setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadResults({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadResults]);

  const handleOpenStudentMarksheetPdf = async (exam) => {
    try {
      const termName = exam.exam_name || exam.name || 'Examination';
      const subjects = Array.isArray(exam.subjects) ? exam.subjects : [];
      let totalObtained = 0;
      let totalFull = 0;
      const mappedSubjects = subjects.map((s) => {
        const obtained = parseFloat(s.obtained ?? s.total ?? 0) || 0;
        const full = parseFloat(s.max_marks ?? s.full_marks ?? 100) || 100;
        totalObtained += obtained;
        totalFull += full;
        return {
          subject_name: s.subject_name || s.name || '-',
          terms: {
            [termName]: {
              total: obtained,
              full_marks: full,
              grade: s.grade_name || s.grade || '-',
            },
          },
        };
      });
      const pct = totalFull > 0 ? ((totalObtained / totalFull) * 100).toFixed(2) : '0.00';
      const studentFullName =
        student?.full_name ||
        `${student?.first_name || ''} ${student?.last_name || ''}`.trim() ||
        'Student';

      await openMarksheetPdfInTab(
        [
          {
            school: {
              school_name: student?.school_name || student?.schoolName || 'School',
              school_address: student?.school_address || '',
            },
            student: {
              id: student?.id,
              first_name: studentFullName,
              last_name: '',
              admission_no: student?.admission_number || student?.admission_no || '-',
              class_name: exam.class_name || student?.class_name || '-',
              section_name: student?.section_name || '',
              roll_no: student?.roll_number || student?.roll_no || '-',
              father_name: student?.father_name || '-',
              dob: student?.dob || student?.date_of_birth || '',
            },
            academic_year: exam.academic_year || '-',
            terms: [{ name: termName, exam_types: [] }],
            subjects: mappedSubjects,
            summary: {
              total_marks_obtained: totalObtained,
              grand_full_marks: totalFull,
              overall_percentage: exam.percentage ?? pct,
              overall_grade: exam.overallGrade || exam.grade || '-',
              result_status: exam.result_status || 'PASS',
            },
          },
        ],
        {
          title: `Marksheet - ${termName}`,
          fallbackFileName: `Marksheet_${studentFullName.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
        }
      );
    } catch (err) {
      console.error('Failed to open student marksheet PDF:', err);
      toast.error('Failed to open marksheet PDF.');
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">Examination Results &amp; Marksheets</h3>
          <p className="text-muted fs-14 mb-0">
            Review your published exam marksheets, subject-wise marks breakdown, overall percentage, and grades.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <Badge bg="primary" className="fs-13 px-3 py-2">
            {pagination.total} Published Exam{pagination.total === 1 ? '' : 's'}
          </Badge>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadResults()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* Single Results Card with Server Pagination */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom py-3">
          <h5 className="card-title mb-0 fw-bold">Published Examination Marksheets</h5>
        </Card.Header>
        <Card.Body>
          {loading ? (
            <div className="text-center py-5 text-muted fs-14">
              <Spinner animation="border" size="sm" className="me-2 text-primary" />
              Loading examination results...
            </div>
          ) : examData.length === 0 ? (
            <NoData
              title="No Exam Results Published"
              message="Examination marksheets will appear here once published by your school."
              imageHeight={120}
              py={4}
            />
          ) : (
            <Accordion defaultActiveKey="0">
              {examData.map((exam, eIdx) => {
                const subjects = Array.isArray(exam.subjects) ? exam.subjects : [];
                const dynamicTypes =
                  Array.isArray(exam.exam_types) && exam.exam_types.length > 0
                    ? exam.exam_types
                    : null;
                const hasPct = exam.percentage !== null && exam.percentage !== undefined;
                const examClass = exam.class_name || student?.class_name || '-';

                return (
                  <Accordion.Item
                    key={exam.exam_result_id || exam.exam_id || eIdx}
                    eventKey={String(eIdx)}
                    className={`border rounded overflow-hidden ${
                      eIdx < examData.length - 1 ? 'mb-3' : 'mb-0'
                    }`}
                  >
                    <Accordion.Header>
                      <div className="d-flex align-items-center justify-content-between w-100 flex-wrap gap-2 pe-3">
                        <div>
                          <span className="fw-bold text-dark fs-15 d-block">
                            {exam.exam_name || exam.name || `Examination ${eIdx + 1}`}
                          </span>
                          <span className="text-muted fs-13">
                            Session: {exam.academic_year || 'Current Session'} &middot; Class:{' '}
                            {examClass}
                          </span>
                        </div>
                        <div className="d-flex align-items-center gap-2">
                          {hasPct && (
                            <Badge bg="primary" className="fs-13 px-3 py-2">
                              Overall: {exam.percentage}%
                            </Badge>
                          )}
                          {(exam.overallGrade || exam.grade) && (
                            <Badge bg="success" className="fs-13 px-3 py-2">
                              Grade: {exam.overallGrade || exam.grade}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </Accordion.Header>
                    <Accordion.Body className="p-0">
                      <div className="d-flex justify-content-end px-3 py-2 bg-light border-bottom">
                        <Button
                          variant="outline-primary"
                          size="sm"
                          onClick={() => handleOpenStudentMarksheetPdf(exam)}
                        >
                          <i className="ti ti-file-type-pdf me-1"></i>View Marksheet PDF (New Tab)
                        </Button>
                      </div>
                      <div className="table-responsive">
                        <Table hover className="align-middle mb-0">
                          <thead className="table-light">
                            <tr className="fs-13 text-muted text-uppercase">
                              <th>Subject</th>
                              {dynamicTypes ? (
                                dynamicTypes.map((typeName) => (
                                  <th key={typeName} className="text-center">
                                    {typeName}
                                  </th>
                                ))
                              ) : (
                                <>
                                  <th className="text-center">Practical</th>
                                  <th className="text-center">Assessment</th>
                                  <th className="text-center">Theory</th>
                                </>
                              )}
                              <th className="text-center">Max Marks</th>
                              <th className="text-center">Obtained</th>
                              <th className="text-end">Grade</th>
                            </tr>
                          </thead>
                          <tbody>
                            {subjects.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={(dynamicTypes ? dynamicTypes.length : 3) + 4}
                                  className="text-center py-4 text-muted border-bottom-0 fs-14"
                                >
                                  No subject marks recorded for this examination.
                                </td>
                              </tr>
                            ) : (
                              subjects.map((sub, sIdx) => {
                                const obtainedVal = sub.obtained ?? sub.obtained_marks ?? sub.marks;
                                const maxVal = sub.full_marks ?? sub.max_marks;
                                return (
                                  <tr key={sub.subject_id || sub.id || sIdx}>
                                    <td className="fw-semibold text-dark fs-14">
                                      {sub.subject_name || sub.name || `Subject ${sIdx + 1}`}
                                    </td>
                                    {dynamicTypes ? (
                                      dynamicTypes.map((typeName) => (
                                        <td key={typeName} className="text-center fs-14">
                                          {formatScore(sub.marks_by_type?.[typeName])}
                                        </td>
                                      ))
                                    ) : (
                                      <>
                                        <td className="text-center fs-14">
                                          {formatScore(sub.practical)}
                                        </td>
                                        <td className="text-center fs-14">
                                          {formatScore(sub.assessment)}
                                        </td>
                                        <td className="text-center fs-14">
                                          {formatScore(sub.theory)}
                                        </td>
                                      </>
                                    )}
                                    <td className="text-center fs-14 text-muted">
                                      {maxVal && Number(maxVal) > 0 ? formatScore(maxVal) : '-'}
                                    </td>
                                    <td className="text-center fw-bold text-dark fs-14">
                                      {formatScore(obtainedVal)}
                                    </td>
                                    <td className="text-end">
                                      <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                                        {sub.grade_name || sub.grade || '-'}
                                      </Badge>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                          {subjects.length > 0 && (
                            <tfoot className="table-light fw-bold">
                              <tr>
                                <td
                                  colSpan={(dynamicTypes ? dynamicTypes.length : 3) + 1}
                                  className="border-bottom-0"
                                >
                                  Grand Total
                                </td>
                                <td className="text-center border-bottom-0">
                                  {exam.totalMarks > 0 ? formatScore(exam.totalMarks) : '-'}
                                </td>
                                <td className="text-center text-primary border-bottom-0">
                                  {formatScore(exam.obtainedMarks)}
                                </td>
                                <td className="text-end border-bottom-0">
                                  {hasPct ? `${exam.percentage}%` : '-'}{' '}
                                  {exam.overallGrade ? `(${exam.overallGrade})` : ''}
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </Table>
                      </div>
                    </Accordion.Body>
                  </Accordion.Item>
                );
              })}
            </Accordion>
          )}
        </Card.Body>

        {pagination.total > 0 && (
          <Card.Footer className="bg-white border-top py-3">
            <StudentPagination
              pagination={pagination}
              onPageChange={(nextPage) => setPage(nextPage)}
              onLimitChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              limitOptions={[5, 10, 25]}
              disabled={loading}
            />
          </Card.Footer>
        )}
      </Card>
    </div>
  );
};

export default StudentExamResults;
