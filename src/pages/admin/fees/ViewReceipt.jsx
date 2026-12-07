import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Breadcrumb, Button, Card, Col, Row, Spinner, Stack } from 'react-bootstrap';
import adminFeesApi from '../../../api/adminFees.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { generateFeeReceiptPdfBlob } from '../../../pdf/feeReceiptPdf';
import { openPdfBlobInTab, printPdfBlob, triggerPdfBlobDownload } from '../../../pdf/pdfEngine';

const ViewReceipt = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const id = decodeParam(rawId);

  const [receipt, setReceipt] = useState(null);
  const [pdfBlob, setPdfBlob] = useState(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const iframeRef = useRef(null);

  // If rawId is unencoded (e.g. raw numeric ID "4"), replace the URL with encoded ID
  useEffect(() => {
    if (rawId && /^\d+$/.test(String(rawId).trim())) {
      const encoded = encodeParam(rawId);
      const newPath = location.pathname.replace(new RegExp(`/${rawId}$`), `/${encoded}`);
      navigate(newPath, { replace: true });
    }
  }, [rawId, navigate, location.pathname]);

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    const loadReceiptPdf = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const res = await adminFeesApi.getPaymentReceiptData(id);
        const list = Array.isArray(res?.data) ? res.data : res?.data ? [res.data] : [];
        const paymentRecord = list[0] || null;

        if (!active) return;

        if (!paymentRecord) {
          setReceipt(null);
          setPdfBlob(null);
          setPdfUrl('');
          return;
        }

        setReceipt(paymentRecord);
        const blob = await generateFeeReceiptPdfBlob(paymentRecord);
        if (!active) return;

        createdUrl = window.URL.createObjectURL(blob);
        setPdfBlob(blob);
        setPdfUrl(createdUrl);
      } catch (err) {
        if (!active) return;
        console.error('Failed to generate client-side fee receipt PDF:', err);
        toast.error(err?.response?.data?.message || 'Failed to generate fee receipt PDF.');
        setReceipt(null);
        setPdfBlob(null);
        setPdfUrl('');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadReceiptPdf();

    return () => {
      active = false;
      if (createdUrl) {
        window.URL.revokeObjectURL(createdUrl);
      }
    };
  }, [id]);

  const handlePrint = () => {
    if (iframeRef.current && iframeRef.current.contentWindow) {
      try {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
        return;
      } catch (e) {
        console.warn('Iframe print focus failed:', e);
      }
    }
    if (pdfBlob) {
      printPdfBlob(pdfBlob);
      return;
    }
    window.print();
  };

  const handleDownloadPdf = async () => {
    try {
      setDownloading(true);
      const blobToSave = pdfBlob || (receipt ? await generateFeeReceiptPdfBlob(receipt) : null);
      if (!blobToSave) {
        toast.error('Receipt PDF is not ready yet.');
        return;
      }
      const cleanReceiptNo = String(receipt?.receipt_no || `REC_${id}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      triggerPdfBlobDownload(blobToSave, `Fee_Receipt_${cleanReceiptNo}.pdf`);
      toast.success('Fee receipt PDF downloaded successfully.');
    } catch (err) {
      console.error('Failed to download receipt PDF:', err);
      toast.error('Failed to generate receipt PDF.');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm p-5 text-center">
          <Spinner animation="border" variant="primary" className="mx-auto mb-3" />
          <h5 className="fw-bold mb-1">Generating Official Fee Receipt...</h5>
          <p className="text-muted mb-0">Preparing vector PDF receipt in your browser</p>
        </Card>
      </div>
    );
  }

  if (!receipt || !pdfUrl) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm p-5 text-center">
          <i className="ti ti-receipt-off display-4 text-danger mb-3"></i>
          <h4 className="fw-bold">Receipt Not Found</h4>
          <p className="text-muted mb-4">
            The requested payment receipt could not be found or has been removed.
          </p>
          <Button as={Link} to="/admin/fees/payments" variant="primary" className="mx-auto">
            <i className="ti ti-arrow-left me-1"></i> Back to Fees
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2 no-print d-print-none">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            <i className="ti ti-receipt me-2 text-primary"></i>Fee Receipt
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Payment Receipt</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-primary"
              onClick={() =>
                pdfBlob &&
                openPdfBlobInTab(pdfBlob, {
                  fallbackFileName: `Fee_Receipt_${String(receipt?.receipt_no || `REC_${id}`).replace(
                    /[^a-zA-Z0-9_-]/g,
                    '_'
                  )}.pdf`,
                })
              }
            >
              <i className="ti ti-external-link me-1"></i>Open in New Tab
            </Button>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={handleDownloadPdf}
              disabled={downloading}
            >
              {downloading ? (
                <Spinner animation="border" size="sm" className="me-1" />
              ) : (
                <i className="ti ti-download me-1"></i>
              )}
              Download PDF
            </Button>
            <Button type="button" variant="primary" onClick={handlePrint}>
              <i className="ti ti-printer me-1"></i>Print Receipt
            </Button>
            <Button as={Link} to="/admin/fees/payments" variant="outline-secondary">
              <i className="ti ti-arrow-left me-1"></i>Back to Fees
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Client-Generated Vector PDF Preview Container */}
      <Card
        className="border-0 shadow-sm mx-auto p-0 overflow-hidden"
        style={{ maxWidth: '920px', background: '#f8fafc' }}
      >
        <iframe
          ref={iframeRef}
          src={pdfUrl}
          title={`Fee_Receipt_${receipt?.receipt_no || id}`}
          style={{
            width: '100%',
            height: '82vh',
            minHeight: '780px',
            border: 'none',
            display: 'block',
            background: '#ffffff',
          }}
        />
      </Card>
    </div>
  );
};

export default ViewReceipt;
