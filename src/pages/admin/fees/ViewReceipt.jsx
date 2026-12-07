import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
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
        <div className="card border-0 shadow-sm p-5 text-center">
          <div className="spinner-border text-primary mx-auto mb-3" role="status"></div>
          <h5 className="fw-bold mb-1">Generating Official Fee Receipt...</h5>
          <p className="text-muted mb-0">Preparing vector PDF receipt in your browser</p>
        </div>
      </div>
    );
  }

  if (!receipt || !pdfUrl) {
    return (
      <div className="content">
        <div className="card border-0 shadow-sm p-5 text-center">
          <i className="ti ti-receipt-off fs-48 text-danger mb-3"></i>
          <h4 className="fw-bold">Receipt Not Found</h4>
          <p className="text-muted mb-4">
            The requested payment receipt could not be found or has been removed.
          </p>
          <Link to="/admin/fees/payments" className="btn btn-primary mx-auto">
            <i className="ti ti-arrow-left me-1"></i> Back to Fees
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 no-print">
        <div>
          <h3 className="page-title mb-1">
            <i className="ti ti-receipt me-2 text-primary"></i>Fee Receipt
          </h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/fees/dashboard">Fees</Link>
              </li>
              <li className="breadcrumb-item active">Payment Receipt</li>
            </ol>
          </nav>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-primary"
            onClick={() =>
              pdfBlob &&
              openPdfBlobInTab(pdfBlob, {
                fallbackFileName: `Fee_Receipt_${String(receipt?.receipt_no || `REC_${id}`).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
              })
            }
          >
            <i className="ti ti-external-link me-1"></i>Open in New Tab
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={handleDownloadPdf}
            disabled={downloading}
          >
            {downloading ? (
              <span className="spinner-border spinner-border-sm me-1" role="status"></span>
            ) : (
              <i className="ti ti-download me-1"></i>
            )}
            Download PDF
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePrint}
          >
            <i className="ti ti-printer me-1"></i>Print Receipt
          </button>
          <Link to="/admin/fees/payments" className="btn btn-outline-secondary">
            <i className="ti ti-arrow-left me-1"></i>Back to Fees
          </Link>
        </div>
      </div>
      {/* /Page Header */}

      {/* Client-Generated Vector PDF Preview Container */}
      <div className="card border-0 shadow-sm mx-auto p-0 overflow-hidden" style={{ maxWidth: '920px', background: '#f8fafc' }}>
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
      </div>
    </div>
  );
};

export default ViewReceipt;
