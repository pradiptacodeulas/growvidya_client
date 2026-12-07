import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { fetchChildExamResultsApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import { openMarksheetPdfInTab } from '../../pdf/recordsPdf';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';

const ParentExamResults = () => {
  const { activeChild, parent } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [examResults, setExamResults] = useState([]);
  const [expandedExams, setExpandedExams] = useState({ 0: true });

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

  const toggleAccordion = (index) => {
    setExpandedExams((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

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

  // Helper to group or format marks by subject
  const formatSubjectMarks = (marksList = [], subjectsList = []) => {
    if (Array.isArray(subjectsList) && subjectsList.length > 0 && (!marksList || marksList.length === 0)) {
      return subjectsList.map((sub) => ({
        subject_name: sub.subject_name || 'Subject',
        practical: sub.practical !== null && sub.practical !== undefined ? String(sub.practical) : '-',
        assessment: sub.assessment !== null && sub.assessment !== undefined ? String(sub.assessment) : '-',
        theory: sub.theory !== null && sub.theory !== undefined ? String(sub.theory) : '-',
        total: sub.obtained !== null && sub.obtained !== undefined ? String(sub.obtained) : '-',
        grade_name: sub.grade_name || sub.grade || '-',
      }));
    }

    const subjectMap = new Map();

    marksList.forEach((m) => {
      const subName = m.subject_name || 'Subject';
      const existing = subjectMap.get(subName) || {
        subject_name: subName,
        practical: '-',
        assessment: '-',
        theory: '-',
        grade_name: m.grade_name || m.grade || '-',
      };

      const typeName = String(m.exam_type_name || m.exam_type || '').toLowerCase();
      const score = m.marks !== undefined && m.marks !== null ? String(m.marks) : '-';

      if (typeName.includes('pract')) {
        existing.practical = score;
      } else if (typeName.includes('asses') || typeName.includes('assess')) {
        existing.assessment = score;
      } else if (typeName.includes('theor') || typeName.includes('written')) {
        existing.theory = score;
      } else {
        if (m.practical !== undefined && m.practical !== null) existing.practical = String(m.practical);
        if (m.assessment !== undefined && m.assessment !== null) existing.assessment = String(m.assessment);
        if (m.assesment !== undefined && m.assesment !== null) existing.assessment = String(m.assesment);
        if (m.theory !== undefined && m.theory !== null) existing.theory = String(m.theory);
        if (existing.theory === '-' && score !== '-') existing.theory = score;
      }

      if (m.grade_name) existing.grade_name = m.grade_name;
      subjectMap.set(subName, existing);
    });

    return Array.from(subjectMap.values()).map((sub) => {
      const p = parseFloat(sub.practical);
      const a = parseFloat(sub.assessment);
      const t = parseFloat(sub.theory);
      const hasAny = !isNaN(p) || !isNaN(a) || !isNaN(t);
      const total = hasAny ? (isNaN(p) ? 0 : p) + (isNaN(a) ? 0 : a) + (isNaN(t) ? 0 : t) : '-';
      return {
        ...sub,
        total: total !== '-' ? String(total) : '-',
      };
    });
  };

  const handleOpenExamMarksheetPdf = async (exam, subjectsList) => {
    try {
      const termName = exam.exam_name || 'Examination';
      let totalObtained = 0;
      let totalFull = 0;
      const mappedSubjects = (subjectsList || []).map((s) => {
        const obtained = parseFloat(s.total) || 0;
        const full = parseFloat(s.full_marks || s.max_marks || 100) || 100;
        totalObtained += obtained;
        totalFull += full;
        return {
          subject_name: s.subject_name,
          terms: {
            [termName]: {
              total: obtained,
              full_marks: full,
              grade: s.grade_name || '-',
            },
          },
        };
      });
      const pct = totalFull > 0 ? ((totalObtained / totalFull) * 100).toFixed(2) : '0.00';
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
              class_name: className,
              section_name: sectionName,
              roll_no: rollNumber,
              father_name: activeChild?.father_name || parent?.name || '-',
              dob: activeChild?.dob || activeChild?.date_of_birth || '',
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
          fallbackFileName: `Marksheet_${String(fullName).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
        }
      );
    } catch (err) {
      console.error('Failed to open parent marksheet PDF:', err);
      toast.error('Failed to open marksheet PDF.');
    }
  };

  return (
    <div className="content content-two">
      {/* Student Profile Card (Clean Light Theme) */}
      <div className="card border shadow-sm rounded-3 mb-4 bg-white">
        <div className="card-body p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={photo}
                name={fullName}
                size={60}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3 shadow-2xs"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h4 className="fw-bold text-dark mb-0 fs-18">{fullName}</h4>
                  <span className="badge bg-primary-subtle text-primary border border-primary-subtle fs-12 fw-semibold px-2 py-1">
                    <i className="fa-solid fa-id-badge me-1"></i>Adm: {admNo}
                  </span>
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 fs-13 text-muted">
                  <span className="d-flex align-items-center">
                    <i className="fa-solid fa-graduation-cap me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName !== '-' && sectionName ? `(${sectionName})` : ''}
                    </strong>
                  </span>
                  <span className="text-muted opacity-50">•</span>
                  <span className="d-flex align-items-center">
                    <i className="fa-solid fa-list-ol me-1 text-info"></i>
                    Roll No: <strong className="text-dark ms-1">{rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex gap-2">
              <Link
                to="/parent/dashboard"
                className="btn btn-outline-secondary btn-sm fw-semibold shadow-2xs d-flex align-items-center px-3"
              >
                <i className="fa-solid fa-arrow-left me-1"></i> Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
      {/* /Student Profile Card */}

      {/* Academic Exam Results Card */}
      <div className="card border-0 shadow-sm rounded-3">
        <div className="card-header bg-white py-3 border-bottom">
          <h5 className="fw-bold text-dark mb-0 fs-16">
            <i className="fa-solid fa-square-poll-vertical me-2 text-success"></i>Academic Exam Results
          </h5>
        </div>
        <div className="card-body p-4">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary me-2" role="status"></div>
              <span className="text-muted">Loading exam results...</span>
            </div>
          ) : displayResults.length === 0 ? (
            <NoData
              title="No Exam Results Published Yet"
              message="Exam results and marksheets will appear here once published by the school administration."
              imageHeight={120}
              py={4}
            />
          ) : (
            <div className="accordion accordion-flush" id="examResultAccordion">
              {displayResults.map((exam, idx) => {
                const isExpanded = Boolean(expandedExams[idx]);
                const subjects = formatSubjectMarks(exam.marks || [], exam.subjects || []);

                return (
                  <div key={exam.exam_id || idx} className="accordion-item border rounded-3 mb-3 overflow-hidden shadow-sm">
                    <h2 className="accordion-header" id={`heading${idx}`}>
                      <button
                        className={`accordion-button fw-bold fs-15 text-dark bg-light ${
                          !isExpanded ? 'collapsed' : ''
                        }`}
                        type="button"
                        onClick={() => toggleAccordion(idx)}
                        aria-expanded={isExpanded}
                        aria-controls={`collapse${idx}`}
                      >
                        <i className="fa-solid fa-award text-success me-2 fs-18"></i>
                        <span>{exam.exam_name || `Term-${idx + 1}`}</span>
                        {exam.academic_year && (
                          <span className="badge bg-white text-muted border ms-2 fw-normal fs-12">
                            Session: {exam.academic_year}
                          </span>
                        )}
                      </button>
                    </h2>
                    <div
                      id={`collapse${idx}`}
                      className={`accordion-collapse collapse ${isExpanded ? 'show' : ''}`}
                      aria-labelledby={`heading${idx}`}
                      data-bs-parent="#examResultAccordion"
                    >
                      <div className="accordion-body p-0">
                        <div className="d-flex justify-content-end px-3 py-2 bg-light border-bottom">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary fw-semibold"
                            onClick={() => handleOpenExamMarksheetPdf(exam, subjects)}
                          >
                            <i className="fa-solid fa-file-pdf me-1"></i>View Marksheet PDF (New Tab)
                          </button>
                        </div>
                        <div className="table-responsive">
                          <table className="table table-hover align-middle mb-0">
                            <thead className="bg-light">
                              <tr>
                                <th className="ps-3 py-3">Subject Name</th>
                                <th className="text-center py-3">Practical</th>
                                <th className="text-center py-3">Assesment</th>
                                <th className="text-center py-3">Theory</th>
                                <th className="text-center py-3">Total</th>
                                <th className="text-center pe-3 py-3">Grade</th>
                              </tr>
                            </thead>
                            <tbody>
                              {subjects.map((sub, sIdx) => (
                                <tr key={sIdx}>
                                  <td className="ps-3 fw-bold text-dark">{sub.subject_name}</td>
                                  <td className="text-center fw-semibold text-primary">{sub.practical}</td>
                                  <td className="text-center fw-semibold text-primary">{sub.assessment}</td>
                                  <td className="text-center fw-semibold text-primary">{sub.theory}</td>
                                  <td className="text-center fw-bold text-dark">{sub.total}</td>
                                  <td className="text-center pe-3">
                                    <span className="badge bg-success bg-opacity-10 text-success fw-bold px-3 py-1 fs-12">
                                      {sub.grade_name || '-'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ParentExamResults;
