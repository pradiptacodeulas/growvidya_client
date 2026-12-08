import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, Col, ProgressBar, Row, Spinner, Table } from 'react-bootstrap';
import { useSubscription } from '../../../context/SubscriptionContext';

const formatDateShort = (val) => {
  if (!val) return '—';
  const str = String(val).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) {
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return str;
};

const Media = () => {
  const { storageQuota, subscription, loading, refreshSubscription } = useSubscription();

  const usedBytes = Number(storageQuota?.usedBytes) || 0;
  const totalAllowedBytes = Number(storageQuota?.totalAllowedBytes || storageQuota?.allocatedBytes) || 0;
  const usagePercent = Number(storageQuota?.usagePercent) || 0;
  const baseStorageGb = Number(storageQuota?.baseStorageGb ?? subscription?.included_storage_gb) || 0;
  const addonStorageGb = Number(storageQuota?.addonStorageGb) || 0;
  const totalAllowedGb = Number(storageQuota?.totalAllowedGb) || Number((baseStorageGb + addonStorageGb).toFixed(2));
  const usedFormatted = storageQuota?.usedFormatted || '0 MB';
  const allowedFormatted = storageQuota?.allowedFormatted || `${totalAllowedGb} GB`;
  const remainingFormatted =
    storageQuota?.remainingFormatted ||
    (totalAllowedBytes > usedBytes ? storageQuota?.allowedFormatted || '0 MB' : '0 MB');

  const categories = useMemo(
    () => (Array.isArray(storageQuota?.categoriesBreakdown) ? storageQuota.categoriesBreakdown : []),
    [storageQuota?.categoriesBreakdown]
  );

  const branchesUsage = useMemo(
    () => (Array.isArray(storageQuota?.branchesUsage) ? storageQuota.branchesUsage : []),
    [storageQuota?.branchesUsage]
  );

  const activeAddons = useMemo(
    () => (Array.isArray(storageQuota?.activeAddons) ? storageQuota.activeAddons : []),
    [storageQuota?.activeAddons]
  );

  const totalFilesCount = useMemo(
    () => categories.reduce((acc, item) => acc + (Number(item.fileCount) || 0), 0),
    [categories]
  );

  const progressVariant =
    usagePercent >= 90 ? 'danger' : usagePercent >= 75 ? 'warning' : 'primary';

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Cloud Storage &amp; Media Usage</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Media &amp; Storage
              </li>
            </ol>
          </nav>
        </Col>

        <Col xs="auto" className="d-flex align-items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline-primary"
            className="d-inline-flex align-items-center"
            onClick={() => refreshSubscription && refreshSubscription()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            <span>Refresh</span>
          </Button>
          <Button
            as={Link}
            to="/admin/subscription?tab=addons"
            variant="primary"
            className="d-inline-flex align-items-center fw-semibold"
          >
            <i className="ti ti-cloud-plus me-2"></i>
            <span>Expand Cloud Storage</span>
          </Button>
        </Col>
      </Row>

      {/* KPI Row */}
      <Row className="g-3 mb-4">
        <Col xl={3} sm={6} className="d-flex">
          <Card className="border-0 shadow-sm flex-fill">
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="text-muted small fw-semibold text-uppercase">Total Allocated</span>
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary rounded"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-cloud"></i>
                </span>
              </div>
              <h4 className="fw-bold text-dark mb-1">{loading && !storageQuota ? '...' : allowedFormatted}</h4>
              <p className="text-muted small mb-0">
                {baseStorageGb} GB Plan {addonStorageGb > 0 ? `+ ${addonStorageGb} GB Add-ons` : 'Included'}
              </p>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="border-0 shadow-sm flex-fill">
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="text-muted small fw-semibold text-uppercase">Storage Used</span>
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-info-subtle text-info rounded"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-database"></i>
                </span>
              </div>
              <h4 className="fw-bold text-dark mb-1">{loading && !storageQuota ? '...' : usedFormatted}</h4>
              <p className="text-muted small mb-0">
                {usagePercent}% utilized across {totalFilesCount.toLocaleString('en-IN')} files
              </p>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="border-0 shadow-sm flex-fill">
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="text-muted small fw-semibold text-uppercase">Available Space</span>
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-success-subtle text-success rounded"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-circle-check"></i>
                </span>
              </div>
              <h4 className="fw-bold text-dark mb-1">{loading && !storageQuota ? '...' : remainingFormatted}</h4>
              <p className="text-muted small mb-0">
                {usagePercent >= 100 ? 'Storage limit reached' : 'Ready for school uploads'}
              </p>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="border-0 shadow-sm flex-fill">
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="text-muted small fw-semibold text-uppercase">Storage Add-ons</span>
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-warning-subtle text-warning rounded"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-packages"></i>
                </span>
              </div>
              <h4 className="fw-bold text-dark mb-1">{activeAddons.length}</h4>
              <p className="text-muted small mb-0">
                {activeAddons.length > 0 ? `+${addonStorageGb} GB active expansion` : 'No active storage add-ons'}
              </p>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Quota Progress Bar */}
      <Card className="border-0 shadow-sm mb-4">
        <Card.Body className="p-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <div>
              <h6 className="fw-bold text-dark mb-0">
                Institutional Cloud Storage Meter ({subscription?.plan_name || 'Current Plan'})
              </h6>
              <span className="text-muted small">
                {storageQuota?.usedMBFormatted || usedFormatted} used out of {allowedFormatted}
              </span>
            </div>
            <Badge
              pill
              bg={
                usagePercent >= 90
                  ? 'danger-subtle'
                  : usagePercent >= 75
                  ? 'warning-subtle'
                  : 'success-subtle'
              }
              text={
                usagePercent >= 90
                  ? 'danger-emphasis'
                  : usagePercent >= 75
                  ? 'warning-emphasis'
                  : 'success-emphasis'
              }
              className={`border px-3 py-2 ${
                usagePercent >= 90
                  ? 'border-danger-subtle'
                  : usagePercent >= 75
                  ? 'border-warning-subtle'
                  : 'border-success-subtle'
              }`}
            >
              {usagePercent}% Used
            </Badge>
          </div>

          <ProgressBar
            now={Math.min(100, Math.max(0, usagePercent))}
            variant={progressVariant}
            style={{ height: '10px' }}
          />

          {usagePercent >= 85 && (
            <Alert
              variant="warning"
              className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3 mb-0 py-2 px-3 small"
            >
              <span>
                <i className="ti ti-alert-circle me-2"></i>
                Your institution is approaching its cloud storage limit. New document and study material uploads are blocked at 100%.
              </span>
              <Button as={Link} to="/admin/subscription?tab=addons" size="sm" variant="warning" className="fw-semibold">
                Buy Storage Pack
              </Button>
            </Alert>
          )}
        </Card.Body>
      </Card>

      <Row className="g-4">
        {/* Category Breakdown */}
        <Col lg={7} className="d-flex">
          <Card className="border-0 shadow-sm flex-fill">
            <Card.Header className="bg-white border-bottom py-3">
              <h6 className="fw-bold text-dark mb-0">
                <i className="ti ti-folders text-primary me-2"></i>
                Media &amp; Document Category Breakdown
              </h6>
            </Card.Header>
            <Card.Body className="p-0">
              {categories.length === 0 ? (
                <div className="py-5 text-center text-muted small">
                  <i className="ti ti-photo-off fs-1 d-block mb-2 opacity-50"></i>
                  No uploaded media or document files recorded yet.
                </div>
              ) : (
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-uppercase text-muted">
                      <th className="ps-4">Category</th>
                      <th className="text-end">Files</th>
                      <th className="text-end pe-4">Size</th>
                    </tr>
                  </thead>
                  <tbody className="small">
                    {categories.map((cat) => (
                      <tr key={cat.category}>
                        <td className="ps-4 fw-semibold text-dark">{cat.label || cat.category}</td>
                        <td className="text-end text-muted">
                          {Number(cat.fileCount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="text-end pe-4 fw-bold text-dark">
                          {cat.formatted || cat.mbFormatted || '0 B'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card.Body>
          </Card>
        </Col>

        {/* Campus Storage & Active Add-on Packs */}
        <Col lg={5} className="d-flex flex-column gap-4">
          {branchesUsage.length > 0 && (
            <Card className="border-0 shadow-sm">
              <Card.Header className="bg-white border-bottom py-3">
                <h6 className="fw-bold text-dark mb-0">
                  <i className="ti ti-building-community text-primary me-2"></i>
                  Storage by Campus
                </h6>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-uppercase text-muted">
                      <th className="ps-4">Campus</th>
                      <th className="text-end">Docs / LMS</th>
                      <th className="text-end pe-4">Used</th>
                    </tr>
                  </thead>
                  <tbody className="small">
                    {branchesUsage.map((b) => (
                      <tr key={b.branch_id}>
                        <td className="ps-4">
                          <div className="fw-semibold text-dark">{b.branch_name}</div>
                          <span className="text-muted small">{b.branch_code}</span>
                        </td>
                        <td className="text-end text-muted small">
                          {(Number(b.documents_count) || 0) + (Number(b.materials_count) || 0)}
                        </td>
                        <td className="text-end pe-4 fw-bold text-dark">
                          {b.formatted || b.mbFormatted || '0 B'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          )}

          <Card className="border-0 shadow-sm flex-fill">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <h6 className="fw-bold text-dark mb-0">
                <i className="ti ti-server-bolt text-primary me-2"></i>
                Active Storage Expansion Packs
              </h6>
              <Link to="/admin/subscription?tab=addons" className="small fw-semibold text-primary text-decoration-none d-inline-flex align-items-center">
                <i className="ti ti-plus me-1"></i>Add
              </Link>
            </Card.Header>
            <Card.Body className="p-3">
              {activeAddons.length === 0 ? (
                <div className="text-center py-4 text-muted small">
                  Running on {baseStorageGb} GB included plan storage.
                </div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {activeAddons.map((ad) => (
                    <div
                      key={ad.order_id || ad.order_no}
                      className="p-2 px-3 rounded border bg-light d-flex align-items-center justify-content-between small"
                    >
                      <div>
                        <div className="fw-bold text-dark">{ad.plan_name}</div>
                        <div className="text-muted small">
                          {ad.order_no ? `${ad.order_no} • ` : ''}
                          Valid till {formatDateShort(ad.end_date)}
                        </div>
                      </div>
                      <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle fw-bold">
                        +{ad.capacity_gb} GB
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Media;
