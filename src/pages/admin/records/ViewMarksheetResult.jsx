import { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { Button, Spinner, Stack } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import adminExaminationApi from '../../../api/adminExamination.api';
import { decodeParam } from '../../../utils/idHelper';

const ViewMarksheetResult = () => {
  const { studentId, yearId, classId } = useParams();
  const [searchParams] = useSearchParams();

  const rawStudentId = studentId || searchParams.get('student_id') || searchParams.get('id') || '';
  const rawYearId = yearId || searchParams.get('academic_year') || searchParams.get('academicYearId') || '';
  const rawClassId = classId || searchParams.get('class_id') || searchParams.get('classId') || '';

  const effectiveStudentId = decodeParam(rawStudentId);
  const effectiveYearId = decodeParam(rawYearId);
  const effectiveClassId = decodeParam(rawClassId);

  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const iframeRef = useRef(null);

  useEffect(() => {
    fetchPdfPreview();
    return () => {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
      }
    };
  }, [effectiveStudentId, effectiveYearId, effectiveClassId]);

  const fetchPdfPreview = async () => {
    if (!effectiveStudentId) {
      setLoading(false);
      setError('Please select a valid student to view their marksheet.');
      return;
    }
    try {
      setLoading(true);
      setError(null);

      const blob = await adminExaminationApi.downloadStudentMarksheetPdf(effectiveStudentId, {
        academicYearId: effectiveYearId || undefined,
        classId: effectiveClassId || undefined,
      });

      if (!blob || blob.size === 0) {
        throw new Error('Marksheet is not available for this student.');
      }

      const url = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      setPdfBlobUrl(url);
    } catch (err) {
      console.error('Failed to load marksheet PDF preview:', err);
      let errorMsg = 'Marksheet record is not available for the selected student.';
      if (err.response && err.response.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          if (json.message) errorMsg = json.message;
        } catch (e) {}
      } else if (err.message) {
        errorMsg = err.message;
      }
      setError(errorMsg);
      toast.warning(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!pdfBlobUrl) {
      toast.warning('PDF is not ready for download.');
      return;
    }

    try {
      setDownloading(true);
      const link = document.createElement('a');
      link.href = pdfBlobUrl;
      link.setAttribute('download', `Marksheet_${effectiveStudentId}_${Date.now()}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Marksheet PDF downloaded successfully!');
    } catch (e) {
      console.error('Download error:', e);
      toast.error('Failed to initiate download.');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (iframeRef.current) {
      try {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
      } catch (e) {
        window.print();
      }
    } else {
      window.print();
    }
  };

  return (
    <div className="w-100 vh-100 position-relative bg-dark d-flex flex-column m-0 p-0 overflow-hidden">
      {/* Floating Action Buttons Toolbar (Icon-Only) */}
      {!loading && !error && (
        <div
          className="position-fixed d-flex align-items-center gap-2 d-print-none"
          style={{
            bottom: '24px',
            right: '28px',
            zIndex: 9999,
            backgroundColor: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(10px)',
            padding: '6px 8px',
            borderRadius: '50px',
            boxShadow: '0 8px 30px rgba(0, 0, 0, 0.25)',
            border: '1px solid rgba(255, 255, 255, 0.6)',
          }}
        >
          <Button
            type="button"
            variant="outline-dark"
            size="sm"
            className="rounded-circle d-flex align-items-center justify-content-center"
            style={{ width: '40px', height: '40px' }}
            onClick={handlePrint}
            title="Print Marksheet"
          >
            <i className="ti ti-printer"></i>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            className="rounded-circle d-flex align-items-center justify-content-center"
            style={{ width: '40px', height: '40px' }}
            onClick={handleDownloadPdf}
            disabled={downloading}
            title="Download Official A4 PDF"
          >
            {downloading ? (
              <Spinner animation="border" size="sm" />
            ) : (
              <i className="ti ti-download"></i>
            )}
          </Button>
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div className="d-flex flex-column align-items-center justify-content-center w-100 h-100 bg-light p-4">
          <Spinner
            animation="border"
            variant="primary"
            className="mb-3"
            style={{ width: '3.5rem', height: '3.5rem' }}
          />
          <h5 className="text-dark fw-bold mb-1">Generating Official A4 Marksheet PDF...</h5>
          <p className="text-muted small">
            Rendering multi-term scholastic performance and official watermark
          </p>
        </div>
      ) : error ? (
        <div className="d-flex flex-column align-items-center justify-content-center w-100 h-100 bg-light p-5 text-center">
          <div className="bg-white p-4 rounded-circle mb-3 shadow-sm">
            <i
              className="ti ti-file-certificate text-muted opacity-75"
              style={{ fontSize: '3rem' }}
            ></i>
          </div>
          <h4 className="text-dark fw-bold mb-2">Marksheet Not Available</h4>
          <p className="text-muted mb-4" style={{ maxWidth: '480px' }}>
            {error.includes('not available') || error.includes('No student marksheet')
              ? 'No examination marks have been published or entered for this student in the selected Academic Session.'
              : error}
          </p>
          <Stack direction="horizontal" gap={2} className="justify-content-center flex-wrap">
            <Button as={Link} to="/admin/records/marksheet" variant="outline-secondary" size="sm">
              <i className="ti ti-arrow-left me-1"></i> Back to Marksheet List
            </Button>
            <Button as={Link} to="/admin/examinations/results" variant="primary" size="sm">
              <i className="ti ti-edit me-1"></i> Enter Exam Marks
            </Button>
            <Button type="button" variant="outline-secondary" size="sm" onClick={fetchPdfPreview}>
              <i className="ti ti-refresh me-1"></i> Retry
            </Button>
          </Stack>
        </div>
      ) : (
        <iframe
          ref={iframeRef}
          src={`${pdfBlobUrl}#toolbar=0&navpanes=0&scrollbar=1`}
          className="w-100 h-100 border-0 m-0 p-0"
          style={{ width: '100vw', height: '100vh', display: 'block' }}
          title="Marksheet PDF Full Preview"
        />
      )}
    </div>
  );
};

export default ViewMarksheetResult;
