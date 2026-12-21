import { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import { confirmAction } from '../../../utils/confirmModal';
import { usePermission } from '../../../hooks/usePermission';
import adminFeesApi from '../../../api/adminFees.api';
import { fetchRoutesApi } from '../../../api/adminTransport.api';
import { fetchHostelsApi } from '../../../api/adminHostel.api';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const MONTHS_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const getMonthName = (monthVal) => {
  const found = MONTHS_OPTIONS.find((m) => Number(m.value) === Number(monthVal));
  return found ? found.label : '-';
};

const formatInr = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const ViewFeeStructure = () => {
  const { id: rawId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const id = useMemo(() => {
    if (!rawId) return null;
    const decoded = decodeParam(rawId);
    return decoded ? String(decoded) : null;
  }, [rawId]);

  const { user } = useSelector((state) => state.auth || {});
  const { isSuperAdmin } = usePermission();
  const userBranchId =
    parsePositiveBranchId(user?.branch_id ?? user?.branchId) ||
    parsePositiveBranchId(localStorage.getItem('active_branch_id'));

  const stateStructure = location.state?.structure || null;

  const [structure, setStructure] = useState(() =>
    stateStructure && String(stateStructure.id) === String(id) ? stateStructure : null
  );
  const [hostels, setHostels] = useState([]);
  const [transportRoutes, setTransportRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [reloadTrigger, setReloadTrigger] = useState(0);

  // Normalize raw numeric URLs to encoded IDs (e.g. /view/3 -> /view/Mw==)
  useEffect(() => {
    if (!rawId || !id) return;
    const encoded = encodeParam(id);
    if (encoded && rawId !== encoded && /^\d+$/.test(String(rawId).trim())) {
      const encodedPath = location.pathname.replace(/\/[^/]+$/, `/${encoded}`);
      navigate(`${encodedPath}${location.search || ''}`, { replace: true });
    }
  }, [rawId, id, location.pathname, location.search, navigate]);

  useEffect(() => {
    let active = true;

    const loadDetails = async () => {
      if (!id) {
        setLoadError('Invalid fee structure ID.');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setLoadError('');
        const res = await adminFeesApi.getStructureById(id);
        if (!active) return;

        const detail = res?.data || null;
        if (!detail) {
          setLoadError('Fee structure not found.');
          setStructure(null);
          return;
        }
        setStructure(detail);

        const comps = Array.isArray(detail.components) ? detail.components : [];
        const hasHostel = comps.some((c) => {
          const name = String(c.component_name || c.name || '').toLowerCase();
          const code = String(c.code || c.component_code || '').toLowerCase();
          return name.includes('hostel') || code === 'hostel';
        });
        const hasTransport = comps.some((c) => {
          const name = String(c.component_name || c.name || '').toLowerCase();
          const code = String(c.code || c.component_code || '').toLowerCase();
          return name.includes('transport') || code === 'trans';
        });

        const auxRequests = [];
        if (hasHostel) {
          auxRequests.push(
            fetchHostelsApi()
              .then((hRes) => (Array.isArray(hRes?.data) ? hRes.data : []))
              .catch(() => [])
          );
        } else {
          auxRequests.push(Promise.resolve([]));
        }

        if (hasTransport) {
          auxRequests.push(
            fetchRoutesApi()
              .then((rRes) =>
                Array.isArray(rRes?.data)
                  ? rRes.data
                  : Array.isArray(rRes?.routes)
                  ? rRes.routes
                  : []
              )
              .catch(() => [])
          );
        } else {
          auxRequests.push(Promise.resolve([]));
        }

        const [hostelsList, routesList] = await Promise.all(auxRequests);
        if (!active) return;
        setHostels(hostelsList);
        setTransportRoutes(routesList);
      } catch (err) {
        if (active) {
          const msg =
            err?.response?.data?.message || err?.message || 'Failed to load fee structure details.';
          setLoadError(msg);
          toast.error(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDetails();
    return () => {
      active = false;
    };
  }, [id, reloadTrigger]);

  const canManage = useMemo(() => {
    if (!structure) return false;
    if (isSuperAdmin) return true;
    if (!structure.branch_id) return false;
    if (userBranchId && String(structure.branch_id) !== String(userBranchId)) return false;
    return true;
  }, [structure, isSuperAdmin, userBranchId]);

  const { combinedRows, totalFee, hasHostelComp, hasTransportComp } = useMemo(() => {
    const comps = Array.isArray(structure?.components) ? structure.components : [];
    const kits = Array.isArray(structure?.academic_kits) ? structure.academic_kits : [];

    const rows = [];
    let sumTotal = 0;

    for (const comp of comps) {
      const amt = parseFloat(comp.amount) || 0;
      const compNameLower = String(comp.component_name || comp.name || '').toLowerCase();
      const compCodeLower = String(comp.code || comp.component_code || '').toLowerCase();
      const isDynamic =
        compNameLower.includes('hostel') ||
        compNameLower.includes('transport') ||
        compCodeLower === 'hostel' ||
        compCodeLower === 'trans';

      sumTotal += amt;
      rows.push({
        key: `comp-${comp.id || comp.fee_component_id || rows.length}`,
        rowType: 'component',
        typeLabel: 'Fee Component',
        name: comp.component_name || comp.name || '-',
        code: comp.code || comp.component_code || '-',
        amount: amt,
        isDynamic: isDynamic && amt === 0,
        kitItems: [],
      });
    }

    for (const kit of kits) {
      const kitItems = Array.isArray(kit.items) ? kit.items : [];
      const kitVal = parseFloat(kit.allocated_total ?? kit.amount) || 0;
      sumTotal += kitVal;
      rows.push({
        key: `kit-${kit.kit_bundle_id || kit.id || rows.length}`,
        rowType: 'kit',
        typeLabel: 'Academic Kit',
        name: kit.bundle_name || '-',
        code: kit.bundle_code || '-',
        amount: kitVal,
        isDynamic: false,
        kitItems,
      });
    }

    const finalTotal =
      rows.length > 0
        ? Number(sumTotal.toFixed(2))
        : Number((parseFloat(structure?.total_amount) || 0).toFixed(2));

    const hasHostel = comps.some((c) => {
      const name = String(c.component_name || c.name || '').toLowerCase();
      const code = String(c.code || c.component_code || '').toLowerCase();
      return name.includes('hostel') || code === 'hostel';
    });
    const hasTransport = comps.some((c) => {
      const name = String(c.component_name || c.name || '').toLowerCase();
      const code = String(c.code || c.component_code || '').toLowerCase();
      return name.includes('transport') || code === 'trans';
    });

    return {
      combinedRows: rows,
      totalFee: finalTotal,
      hasHostelComp: hasHostel,
      hasTransportComp: hasTransport,
    };
  }, [structure]);

  const handlePublish = async () => {
    if (!structure?.id || actionBusy) return;
    const confirmed = await confirmAction({
      title: 'Publish Fee Structure',
      message: `Are you sure you want to publish "${structure.name}"? Once published, it cannot be edited or deleted.`,
      confirmText: 'Yes, Publish',
      variant: 'success',
    });
    if (!confirmed) return;

    try {
      setActionBusy(true);
      const res = await adminFeesApi.togglePublishStructure(structure.id, 1);
      toast.success(res?.message || 'Fee structure published successfully.');
      setReloadTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to publish fee structure.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!structure?.id || actionBusy) return;
    const targetStatus = Number(structure.status) === 2 ? 1 : 2;
    const isActivating = targetStatus === 1;
    const confirmed = await confirmAction({
      title: isActivating ? 'Activate Fee Structure' : 'Deactivate Fee Structure',
      message: isActivating
        ? `Activate "${structure.name}" so it can be used for invoice generation?`
        : `Deactivate "${structure.name}"? Inactive structures are excluded from invoice generation.`,
      confirmText: isActivating ? 'Activate' : 'Deactivate',
      variant: isActivating ? 'success' : 'warning',
    });
    if (!confirmed) return;

    try {
      setActionBusy(true);
      const res = await adminFeesApi.updateStructureStatus(structure.id, targetStatus);
      toast.success(
        res?.message || `Fee structure marked ${isActivating ? 'Active' : 'Inactive'}.`
      );
      setReloadTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update status.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Fee Structure Details</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/structures' }}>
              Fee Structures
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Details</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button as={Link} to="/admin/fees/structures" variant="outline-secondary">
              <i className="ti ti-arrow-left me-1"></i>Back to Fee Structures
            </Button>
            {structure && structure.is_published !== 1 && canManage && (
              <Button
                as={Link}
                to={`/admin/fees/structures/edit/${encodeParam(structure.id)}`}
                variant="outline-primary"
              >
                <i className="ti ti-edit me-1"></i>Edit Structure
              </Button>
            )}
            {structure && canManage && (
              <Button
                type="button"
                variant={Number(structure.status) === 2 ? 'outline-success' : 'outline-warning'}
                disabled={actionBusy}
                onClick={handleToggleStatus}
              >
                <i
                  className={`ti ${
                    Number(structure.status) === 2 ? 'ti-player-play' : 'ti-player-pause'
                  } me-1`}
                ></i>
                {Number(structure.status) === 2 ? 'Activate' : 'Deactivate'}
              </Button>
            )}
            {structure && structure.is_published !== 1 && canManage && (
              <Button
                type="button"
                variant="success"
                disabled={actionBusy}
                onClick={handlePublish}
              >
                {actionBusy ? (
                  <Spinner animation="border" size="sm" className="me-1" />
                ) : (
                  <i className="ti ti-check me-1"></i>
                )}
                Publish Structure
              </Button>
            )}
          </Stack>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" variant="primary" className="mb-2" />
            <div>Loading fee structure details...</div>
          </Card.Body>
        </Card>
      ) : loadError || !structure ? (
        <Alert variant="danger" className="mb-0">
          <div className="fw-semibold mb-2">{loadError || 'Fee structure not found.'}</div>
          <Button as={Link} to="/admin/fees/structures" variant="outline-danger" size="sm">
            Back to Fee Structures
          </Button>
        </Alert>
      ) : (
        <>
          {/* Card 1: Overview & Schedule Summary */}
          <Card className="shadow-sm mb-4">
            <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                Structure Overview
              </Card.Title>
              <Stack direction="horizontal" gap={2}>
                {structure.is_published === 1 ? (
                  <Badge bg="success" className="py-2 px-3">
                    <i className="ti ti-check me-1"></i>Published
                  </Badge>
                ) : (
                  <Badge bg="warning" text="dark" className="py-2 px-3">
                    <i className="ti ti-clock me-1"></i>Draft
                  </Badge>
                )}
                {Number(structure.status) === 2 ? (
                  <Badge
                    bg="danger-subtle"
                    text="danger"
                    className="border border-danger-subtle py-2 px-3"
                  >
                    <i className="ti ti-circle-x me-1"></i>Inactive
                  </Badge>
                ) : (
                  <Badge
                    bg="success-subtle"
                    text="success"
                    className="border border-success-subtle py-2 px-3"
                  >
                    <i className="ti ti-circle-check me-1"></i>Active
                  </Badge>
                )}
              </Stack>
            </Card.Header>
            <Card.Body className="p-4">
              <Row className="g-3 mb-4 pb-3 border-bottom align-items-start">
                <Col xs={12} md={4}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Structure Name
                  </div>
                  <h5 className="fw-bold text-dark mb-0 text-break">{structure.name || '-'}</h5>
                </Col>
                <Col xs={12} md={3}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Campus / Branch
                  </div>
                  <div>
                    {structure.branch_name ? (
                      <Badge
                        bg="primary-subtle"
                        text="primary"
                        className="text-wrap text-start text-break py-1 px-2 border border-primary-subtle d-inline-flex align-items-center"
                        style={{
                          whiteSpace: 'normal',
                          wordBreak: 'break-word',
                          maxWidth: '100%',
                          lineHeight: '1.4',
                        }}
                      >
                        <i className="ti ti-building me-1 flex-shrink-0"></i>
                        <span>{structure.branch_name}</span>
                      </Badge>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </div>
                </Col>
                <Col xs={12} md={3}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Target Class
                  </div>
                  <div>
                    <Badge
                      bg="primary"
                      className="text-wrap text-start text-break py-1 px-2 d-inline-flex align-items-center"
                      style={{
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        maxWidth: '100%',
                        lineHeight: '1.4',
                      }}
                    >
                      <i className="ti ti-school me-1 flex-shrink-0"></i>
                      <span>{structure.class_names || structure.class_name || 'All Classes'}</span>
                    </Badge>
                  </div>
                </Col>
                <Col xs={12} md={2}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Academic Year
                  </div>
                  <div className="d-inline-flex align-items-center gap-2 py-1 text-dark fw-semibold">
                    <i className="ti ti-calendar text-muted"></i>
                    <span>{structure.academic_year || '-'}</span>
                  </div>
                </Col>
              </Row>

              <Row className="g-3 p-3 bg-light rounded border mx-0">
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Start Month &amp; Day</small>
                  <span className="fw-bold text-primary">
                    {getMonthName(structure.start_month || 1)}, Day{' '}
                    {structure.generate_on_day || 1}
                  </span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Billing Frequency</small>
                  <span className="fw-bold text-dark">{structure.frequency || '-'}</span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Total Fee</small>
                  <span className="fw-bold text-success">{formatInr(totalFee)}</span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Due Day</small>
                  <span className="fw-bold text-dark">Day {structure.due_day || 10}</span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Grace Period</small>
                  <span className="fw-bold text-dark">
                    {structure.grace_period_days || 0} Days
                  </span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Late Fee Rule</small>
                  <span className="fw-bold text-danger">
                    {parseFloat(structure.late_fee_amount) > 0
                      ? formatInr(structure.late_fee_amount)
                      : 'None'}
                  </span>
                </Col>
              </Row>

              {structure.description && (
                <div className="mt-3 pt-3 border-top">
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Description &amp; Notes
                  </div>
                  <p className="mb-0 text-dark">{structure.description}</p>
                </div>
              )}
            </Card.Body>
          </Card>

          {/* Card 2: Unified Fee Line Items / Components & Academic Kit Breakdown */}
          <Card className="shadow-sm mb-4">
            <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                Fee Line Items &amp; Academic Kit Breakdown
              </Card.Title>
              <Badge
                bg="primary-subtle"
                text="primary"
                className="fs-6 py-2 px-3 border border-primary-subtle fw-bold"
              >
                Total Fee: {formatInr(totalFee)}
              </Badge>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th style={{ width: '56px' }} className="text-center">
                      #
                    </th>
                    <th style={{ width: '150px' }}>Category</th>
                    <th>Component / Academic Kit</th>
                    <th style={{ width: '140px' }}>Code</th>
                    <th style={{ width: '180px' }} className="text-end">
                      Amount (₹)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {combinedRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center text-muted py-4">
                        No fee components or academic kits configured for this structure.
                      </td>
                    </tr>
                  ) : (
                    combinedRows.map((row, idx) => (
                      <tr key={row.key}>
                        <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                        <td>
                          <Badge
                            bg={row.rowType === 'kit' ? 'info-subtle' : 'primary-subtle'}
                            text={row.rowType === 'kit' ? 'info' : 'primary'}
                            className={`border ${
                              row.rowType === 'kit'
                                ? 'border-info-subtle'
                                : 'border-primary-subtle'
                            }`}
                          >
                            {row.typeLabel}
                          </Badge>
                        </td>
                        <td>
                          <div className="fw-semibold text-dark">{row.name}</div>
                        </td>
                        <td>
                          <Badge bg="light" text="secondary" className="border">
                            {row.code || '-'}
                          </Badge>
                        </td>
                        <td className="text-end fw-bold text-dark">
                          {row.isDynamic ? (
                            <Badge bg="light" text="primary" className="border">
                              <i className="ti ti-user-check me-1"></i>Dynamic per Student
                            </Badge>
                          ) : (
                            formatInr(row.amount)
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="table-light border-top">
                  <tr>
                    <th colSpan={4} className="text-end fw-bold">
                      Total Amount:
                    </th>
                    <th className="text-end fw-bold text-primary fs-6">
                      {formatInr(totalFee)}
                    </th>
                  </tr>
                </tfoot>
              </Table>
            </Card.Body>
          </Card>

          {/* Hostel Fees Breakdown Section */}
          {hasHostelComp && (
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white py-3">
                <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                  Hostel List &amp; Fee Amount
                </Card.Title>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th style={{ width: '60px' }}>#</th>
                      <th>Hostel Name</th>
                      <th className="text-end" style={{ width: '200px' }}>
                        Hostel Fee (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {hostels.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="text-center text-muted py-3">
                          No hostels registered yet.
                        </td>
                      </tr>
                    ) : (
                      hostels.map((h, idx) => (
                        <tr key={`h-${h.id || idx}`}>
                          <td>{idx + 1}</td>
                          <td className="fw-semibold text-dark">
                            {h.hostel_name || h.name || 'Hostel'}
                          </td>
                          <td className="text-end fw-bold text-primary">
                            {formatInr(h.hostel_fee || h.fee || 0)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          )}

          {/* Transport Fees Breakdown Section */}
          {hasTransportComp && (
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white py-3">
                <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                  Transport Route List &amp; Fare Amount
                </Card.Title>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th style={{ width: '60px' }}>#</th>
                      <th>Route Name</th>
                      <th className="text-end" style={{ width: '200px' }}>
                        Route Fare (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {transportRoutes.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="text-center text-muted py-3">
                          No transport routes registered yet.
                        </td>
                      </tr>
                    ) : (
                      transportRoutes.map((r, idx) => (
                        <tr key={`r-${r.id || idx}`}>
                          <td>{idx + 1}</td>
                          <td className="fw-semibold text-dark">
                            {r.transport_route || r.name}
                          </td>
                          <td className="text-end fw-bold text-primary">
                            {formatInr(r.fare || 0)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          )}
        </>
      )}
    </div>
  );
};

export default ViewFeeStructure;
