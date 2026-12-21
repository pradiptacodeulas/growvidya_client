import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { confirmAction } from '../../../utils/confirmModal';
import {
  EMPTY_PAGINATION,
  PAGE_SIZE_OPTIONS,
  parsePaginatedResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../utils/inventoryHelpers';
import {
  fetchInventoryRequisitionsApi,
  reviewInventoryRequisitionApi,
  fetchInventoryPurchaseOrdersApi,
  updateInventoryPurchaseOrderStatusApi,
  fetchInventoryGrnsApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';

const TAB_ROUTES = {
  requisitions: '/admin/inventory/requisitions',
  po: '/admin/inventory/purchase-orders',
  grn: '/admin/inventory/grn',
};

const REQ_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PARTIALLY_FULFILLED', label: 'Partially Fulfilled' },
  { value: 'FULFILLED', label: 'Fulfilled' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'DRAFT', label: 'Draft' },
];

const PO_STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'SENT_TO_VENDOR', label: 'Sent to Vendor' },
  { value: 'PARTIALLY_RECEIVED', label: 'Partially Received' },
  { value: 'FULLY_RECEIVED', label: 'Fully Received' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const PAYMENT_STATUS_FALLBACK = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIAL', label: 'Partial' },
  { value: 'PAID', label: 'Paid' },
];

const resolveTabFromPath = (path) => {
  if (path.includes('/purchase-orders')) return 'po';
  if (path.includes('/grn')) return 'grn';
  return 'requisitions';
};

const getReqStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'APPROVED' || s === 'FULFILLED') return { bg: 'success', text: undefined };
  if (s === 'REJECTED' || s === 'CANCELLED') return { bg: 'danger', text: undefined };
  if (s === 'PARTIALLY_FULFILLED') return { bg: 'info', text: 'dark' };
  if (s === 'DRAFT') return { bg: 'secondary', text: undefined };
  return { bg: 'warning', text: 'dark' };
};

const getPoStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'FULLY_RECEIVED' || s === 'APPROVED' || s === 'CLOSED') {
    return { bg: 'success', text: undefined };
  }
  if (s === 'CANCELLED') return { bg: 'danger', text: undefined };
  if (s === 'PENDING_APPROVAL') return { bg: 'warning', text: 'dark' };
  if (s === 'DRAFT') return { bg: 'secondary', text: undefined };
  return { bg: 'info', text: 'dark' };
};

const getPaymentStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'PAID') return { bg: 'success', text: undefined };
  if (s === 'PARTIAL') return { bg: 'warning', text: 'dark' };
  return { bg: 'secondary', text: undefined };
};

const InventoryProcurement = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [branchVersion, setBranchVersion] = useState(0);
  const [dbOptions, setDbOptions] = useState({ paymentStatuses: [] });

  // Tab 1: Requisitions
  const [reqRows, setReqRows] = useState([]);
  const [reqPagination, setReqPagination] = useState(EMPTY_PAGINATION);
  const [reqLoading, setReqLoading] = useState(false);
  const [reqPage, setReqPage] = useState(1);
  const [reqLimit, setReqLimit] = useState(10);
  const [reqSearchInput, setReqSearchInput] = useState('');
  const [reqSearch, setReqSearch] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState('');
  const [reqActionId, setReqActionId] = useState(null);
  const reqSeqRef = useRef(0);

  // Tab 2: Purchase Orders
  const [poRows, setPoRows] = useState([]);
  const [poPagination, setPoPagination] = useState(EMPTY_PAGINATION);
  const [poLoading, setPoLoading] = useState(false);
  const [poPage, setPoPage] = useState(1);
  const [poLimit, setPoLimit] = useState(10);
  const [poSearchInput, setPoSearchInput] = useState('');
  const [poSearch, setPoSearch] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState('');
  const [poActionId, setPoActionId] = useState(null);
  const poSeqRef = useRef(0);

  // Tab 3: GRNs
  const [grnRows, setGrnRows] = useState([]);
  const [grnPagination, setGrnPagination] = useState(EMPTY_PAGINATION);
  const [grnLoading, setGrnLoading] = useState(false);
  const [grnPage, setGrnPage] = useState(1);
  const [grnLimit, setGrnLimit] = useState(10);
  const [grnSearchInput, setGrnSearchInput] = useState('');
  const [grnSearch, setGrnSearch] = useState('');
  const [grnPaymentStatusFilter, setGrnPaymentStatusFilter] = useState('');
  const grnSeqRef = useRef(0);

  // Sync tab with URL
  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname]);

  // Listen for branch switch
  useEffect(() => {
    const onBranchChange = () => {
      setReqPage(1);
      setPoPage(1);
      setGrnPage(1);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Load dynamic dropdown options once / on branch change
  useEffect(() => {
    let active = true;
    fetchInventoryOptionsApi()
      .then((res) => {
        if (active && res?.data) {
          setDbOptions(res.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [branchVersion]);

  const paymentStatusOptions = useMemo(() => {
    const dynamic = (dbOptions.paymentStatuses || []).map((opt) => ({
      value: opt.code,
      label: opt.label,
    }));
    return dynamic.length > 0 ? dynamic : PAYMENT_STATUS_FALLBACK;
  }, [dbOptions.paymentStatuses]);

  // Debounce searches (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setReqSearch(reqSearchInput.trim());
      setReqPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [reqSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPoSearch(poSearchInput.trim());
      setPoPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [poSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setGrnSearch(grnSearchInput.trim());
      setGrnPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [grnSearchInput]);

  // Fetch Tab 1: Requisitions
  const loadRequisitions = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    try {
      setReqLoading(true);
      const res = await fetchInventoryRequisitionsApi({
        page: reqPage,
        limit: reqLimit,
        search: reqSearch || undefined,
        reqStatus: reqStatusFilter || undefined,
      });
      if (seq !== reqSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, reqPage, reqLimit);
      setReqRows(parsed.items);
      setReqPagination(parsed.pagination);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load requisitions.'));
    } finally {
      if (seq === reqSeqRef.current) {
        setReqLoading(false);
      }
    }
  }, [reqPage, reqLimit, reqSearch, reqStatusFilter, branchVersion]);

  // Fetch Tab 2: Purchase Orders
  const loadPurchaseOrders = useCallback(async () => {
    const seq = ++poSeqRef.current;
    try {
      setPoLoading(true);
      const res = await fetchInventoryPurchaseOrdersApi({
        page: poPage,
        limit: poLimit,
        search: poSearch || undefined,
        poStatus: poStatusFilter || undefined,
      });
      if (seq !== poSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, poPage, poLimit);
      setPoRows(parsed.items);
      setPoPagination(parsed.pagination);
    } catch (err) {
      if (seq !== poSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load purchase orders.'));
    } finally {
      if (seq === poSeqRef.current) {
        setPoLoading(false);
      }
    }
  }, [poPage, poLimit, poSearch, poStatusFilter, branchVersion]);

  // Fetch Tab 3: GRNs
  const loadGrns = useCallback(async () => {
    const seq = ++grnSeqRef.current;
    try {
      setGrnLoading(true);
      const res = await fetchInventoryGrnsApi({
        page: grnPage,
        limit: grnLimit,
        search: grnSearch || undefined,
        paymentStatus: grnPaymentStatusFilter || undefined,
      });
      if (seq !== grnSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, grnPage, grnLimit);
      setGrnRows(parsed.items);
      setGrnPagination(parsed.pagination);
    } catch (err) {
      if (seq !== grnSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load Goods Receipt Notes.'));
    } finally {
      if (seq === grnSeqRef.current) {
        setGrnLoading(false);
      }
    }
  }, [grnPage, grnLimit, grnSearch, grnPaymentStatusFilter, branchVersion]);

  useEffect(() => {
    if (activeTab === 'requisitions') loadRequisitions();
  }, [activeTab, loadRequisitions]);

  useEffect(() => {
    if (activeTab === 'po') loadPurchaseOrders();
  }, [activeTab, loadPurchaseOrders]);

  useEffect(() => {
    if (activeTab === 'grn') loadGrns();
  }, [activeTab, loadGrns]);

  const handleTabSelect = (key) => {
    if (!key) return;
    setActiveTab(key);
    const targetPath = TAB_ROUTES[key];
    if (targetPath && location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const handleRefreshActive = () => {
    if (activeTab === 'requisitions') loadRequisitions();
    else if (activeTab === 'po') loadPurchaseOrders();
    else loadGrns();
  };

  const activeLoading =
    activeTab === 'requisitions'
      ? reqLoading
      : activeTab === 'po'
      ? poLoading
      : grnLoading;

  // Requisition Review Action
  const handleReviewRequisition = async (reqRow, action) => {
    const isApprove = action === 'APPROVE';
    const confirmed = await confirmAction({
      title: isApprove ? 'Approve Requisition' : 'Reject Requisition',
      message: isApprove
        ? `Approve requisition ${reqRow.requisition_no} for ${reqRow.target_store_name || 'this store'}?`
        : `Reject requisition ${reqRow.requisition_no}? This action cannot be undone.`,
      confirmText: isApprove ? 'Approve' : 'Reject',
      variant: isApprove ? 'success' : 'danger',
    });
    if (!confirmed) return;

    try {
      setReqActionId(reqRow.id);
      await reviewInventoryRequisitionApi(reqRow.id, { action });
      if (isApprove) {
        toast.success(`Requisition ${reqRow.requisition_no} approved.`);
      } else {
        toast.info(`Requisition ${reqRow.requisition_no} rejected.`);
      }
      loadRequisitions();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to ${action.toLowerCase()} requisition.`));
    } finally {
      setReqActionId(null);
    }
  };

  // PO Status Transition Action
  const handleUpdatePoStatus = async (po, nextStatus) => {
    const configMap = {
      APPROVED: {
        title: 'Approve Purchase Order',
        message: `Approve Purchase Order ${po.po_number} (₹${Number(
          po.grand_total || 0
        ).toLocaleString('en-IN')}) for ${po.supplier_name || 'supplier'}?`,
        confirmText: 'Approve PO',
        variant: 'success',
        successMsg: `Purchase Order ${po.po_number} approved.`,
      },
      SENT_TO_VENDOR: {
        title: 'Mark Sent to Vendor',
        message: `Mark Purchase Order ${po.po_number} as Sent to Vendor (${po.supplier_name || 'supplier'})?`,
        confirmText: 'Mark Sent',
        variant: 'primary',
        successMsg: `Purchase Order ${po.po_number} marked as Sent to Vendor.`,
      },
      CANCELLED: {
        title: 'Cancel Purchase Order',
        message: `Cancel Purchase Order ${po.po_number}? Cancelled POs cannot receive GRNs.`,
        confirmText: 'Cancel PO',
        variant: 'danger',
        successMsg: `Purchase Order ${po.po_number} cancelled.`,
      },
    };
    const cfg = configMap[nextStatus];
    if (!cfg) return;

    const confirmed = await confirmAction({
      title: cfg.title,
      message: cfg.message,
      confirmText: cfg.confirmText,
      variant: cfg.variant,
    });
    if (!confirmed) return;

    try {
      setPoActionId(po.id);
      await updateInventoryPurchaseOrderStatusApi(po.id, { po_status: nextStatus });
      toast.success(cfg.successMsg);
      loadPurchaseOrders();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update Purchase Order status.'));
    } finally {
      setPoActionId(null);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Procurement Pipeline (PR &rarr; PO &rarr; GRN)</h3>
          <p className="text-muted small mb-0">
            Requisitions, approval-gated Purchase Orders, and Goods Receipt Notes with Weighted
            Average Valuation
          </p>
        </Col>
        <Col xs="auto">
          <Button
            variant="outline-primary"
            onClick={handleRefreshActive}
            disabled={activeLoading}
          >
            {activeLoading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      <Tabs
        id="inventory-procurement-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: REQUISITIONS */}
        <Tab eventKey="requisitions" title="1. Requisitions">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs={12} md="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Requisitions Queue
                  </Card.Title>
                </Col>
                <Col xs={12} md>
                  <Stack
                    direction="horizontal"
                    gap={2}
                    className="flex-wrap justify-content-md-end"
                  >
                    <InputGroup className="datatable-search-input">
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search voucher no or store..."
                        value={reqSearchInput}
                        onChange={(e) => setReqSearchInput(e.target.value)}
                      />
                      {reqSearchInput && (
                        <Button
                          variant="outline-secondary"
                          onClick={() => setReqSearchInput('')}
                          aria-label="Clear search"
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </InputGroup>

                    <div style={{ minWidth: '185px' }}>
                      <AppSelect
                        id="req-status-filter"
                        options={REQ_STATUS_OPTIONS}
                        value={findSelectOption(REQ_STATUS_OPTIONS, reqStatusFilter)}
                        onChange={(opt) => {
                          setReqStatusFilter(opt ? opt.value : '');
                          setReqPage(1);
                        }}
                        placeholder="All Statuses"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <Button
                      variant="primary"
                      onClick={() => navigate('/admin/inventory/requisitions/new')}
                    >
                      <i className="ti ti-plus me-1"></i>
                      Add
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Voucher No</th>
                    <th>Store / Type</th>
                    <th>Requester</th>
                    <th>Items</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reqLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading requisitions...
                      </td>
                    </tr>
                  ) : reqRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        No requisitions found.
                      </td>
                    </tr>
                  ) : (
                    reqRows.map((r) => {
                      const badge = getReqStatusBadge(r.req_status);
                      const isActing = reqActionId === r.id;
                      return (
                        <tr key={r.id}>
                          <td className="fw-bold text-primary">{r.requisition_no}</td>
                          <td>
                            <span className="d-block fw-semibold">{r.target_store_name}</span>
                            <span className="small text-muted">{r.requisition_type}</span>
                          </td>
                          <td>
                            <span>{r.requester_name?.trim() || r.requester_role_type}</span>
                            <Badge bg="light" text="dark" className="border ms-1">
                              {r.priority}
                            </Badge>
                          </td>
                          <td className="small">
                            {(r.items || [])
                              .map((ri) => `${ri.item_name} (${Number(ri.requested_qty)})`)
                              .join(', ')}
                          </td>
                          <td>
                            <Badge bg={badge.bg} text={badge.text}>
                              {r.req_status}
                            </Badge>
                          </td>
                          <td className="text-end">
                            {(() => {
                              const statusUpper = String(r.req_status || '').toUpperCase();
                              const isPendingApproval = ['PENDING', 'DRAFT'].includes(statusUpper);
                              const actionItems = [
                                {
                                  key: 'view',
                                  label: 'View',
                                  icon: 'ti ti-eye',
                                  onClick: () =>
                                    navigate(`/admin/inventory/requisitions/view/${r.id}`, {
                                      state: { requisition: r },
                                    }),
                                },
                                ...(isPendingApproval
                                  ? [
                                      {
                                        key: 'edit',
                                        label: 'Edit',
                                        icon: 'ti ti-edit',
                                        variant: 'primary',
                                        disabled: isActing,
                                        onClick: () =>
                                          navigate(`/admin/inventory/requisitions/edit/${r.id}`, {
                                            state: { requisition: r },
                                          }),
                                      },
                                    ]
                                  : []),
                                ...(statusUpper === 'PENDING'
                                  ? [
                                      { divider: true },
                                      {
                                        key: 'approve',
                                        label: isActing ? 'Processing...' : 'Approve',
                                        icon: 'ti ti-check',
                                        variant: 'success',
                                        disabled: isActing,
                                        onClick: () => handleReviewRequisition(r, 'APPROVE'),
                                      },
                                      {
                                        key: 'reject',
                                        label: 'Reject',
                                        icon: 'ti ti-x',
                                        variant: 'danger',
                                        disabled: isActing,
                                        onClick: () => handleReviewRequisition(r, 'REJECT'),
                                      },
                                    ]
                                  : []),
                              ];

                              return (
                                <TableActionMenu
                                  inline={false}
                                  items={actionItems}
                                  menuWidth="165px"
                                />
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={reqPagination.page}
              limit={reqLimit}
              total={reqPagination.total}
              totalPages={reqPagination.totalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="requisitions"
              loading={reqLoading}
              onPageChange={setReqPage}
              onLimitChange={(sz) => {
                setReqLimit(sz);
                setReqPage(1);
              }}
            />
          </Card>
        </Tab>

        {/* TAB 2: PURCHASE ORDERS */}
        <Tab eventKey="po" title="2. Purchase Orders">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs={12} md="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Purchase Orders
                  </Card.Title>
                </Col>
                <Col xs={12} md>
                  <Stack
                    direction="horizontal"
                    gap={2}
                    className="flex-wrap justify-content-md-end"
                  >
                    <InputGroup className="datatable-search-input">
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search PO no, supplier, store..."
                        value={poSearchInput}
                        onChange={(e) => setPoSearchInput(e.target.value)}
                      />
                      {poSearchInput && (
                        <Button
                          variant="outline-secondary"
                          onClick={() => setPoSearchInput('')}
                          aria-label="Clear search"
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </InputGroup>

                    <div style={{ minWidth: '195px' }}>
                      <AppSelect
                        id="po-status-filter"
                        options={PO_STATUS_OPTIONS}
                        value={findSelectOption(PO_STATUS_OPTIONS, poStatusFilter)}
                        onChange={(opt) => {
                          setPoStatusFilter(opt ? opt.value : '');
                          setPoPage(1);
                        }}
                        placeholder="All Statuses"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <Button
                      variant="primary"
                      onClick={() => navigate('/admin/inventory/purchase-orders/new')}
                    >
                      <i className="ti ti-plus me-1"></i>
                      Add
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>PO Number</th>
                    <th>Supplier / Store</th>
                    <th>Items</th>
                    <th className="text-end">Grand Total</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {poLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading purchase orders...
                      </td>
                    </tr>
                  ) : poRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        No purchase orders found.
                      </td>
                    </tr>
                  ) : (
                    poRows.map((po) => {
                      const badge = getPoStatusBadge(po.po_status);
                      const isActing = poActionId === po.id;
                      const canApprove = ['DRAFT', 'PENDING_APPROVAL'].includes(po.po_status);
                      const canSendToVendor = po.po_status === 'APPROVED';
                      const canReceiveGrn = [
                        'APPROVED',
                        'SENT_TO_VENDOR',
                        'PARTIALLY_RECEIVED',
                      ].includes(po.po_status);
                      const canCancel = [
                        'DRAFT',
                        'PENDING_APPROVAL',
                        'APPROVED',
                        'SENT_TO_VENDOR',
                      ].includes(po.po_status);

                      return (
                        <tr key={po.id}>
                          <td>
                            <span className="fw-bold text-primary d-block">{po.po_number}</span>
                            {po.order_date && (
                              <span className="small text-muted">
                                {new Date(po.order_date).toLocaleDateString('en-GB')}
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="fw-bold d-block">{po.supplier_name}</span>
                            <span className="small text-muted">{po.receiving_store_name}</span>
                          </td>
                          <td className="small">
                            {(po.items || [])
                              .map(
                                (pi) =>
                                  `${pi.item_name} (${Number(pi.received_accepted_qty || 0)}/${Number(
                                    pi.ordered_qty
                                  )})`
                              )
                              .join(', ')}
                          </td>
                          <td className="text-end fw-bold">
                            ₹{Number(po.grand_total || 0).toLocaleString('en-IN')}
                          </td>
                          <td>
                            <Badge bg={badge.bg} text={badge.text}>
                              {po.po_status}
                            </Badge>
                          </td>
                          <td className="text-end">
                            <Stack
                              direction="horizontal"
                              gap={1}
                              className="justify-content-end flex-wrap"
                            >
                              <Button
                                type="button"
                                variant="outline-secondary"
                                size="sm"
                                onClick={() =>
                                  navigate(`/admin/inventory/purchase-orders/view/${po.id}`, {
                                    state: { purchaseOrder: po },
                                  })
                                }
                                title="View Purchase Order"
                              >
                                <i className="ti ti-eye me-1"></i>
                                View
                              </Button>
                              {canApprove && (
                                <Button
                                  type="button"
                                  variant="outline-success"
                                  size="sm"
                                  disabled={isActing}
                                  onClick={() => handleUpdatePoStatus(po, 'APPROVED')}
                                >
                                  Approve
                                </Button>
                              )}
                              {canSendToVendor && (
                                <Button
                                  type="button"
                                  variant="outline-info"
                                  size="sm"
                                  disabled={isActing}
                                  onClick={() => handleUpdatePoStatus(po, 'SENT_TO_VENDOR')}
                                >
                                  Send to Vendor
                                </Button>
                              )}
                              {canReceiveGrn && (
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={isActing}
                                  onClick={() =>
                                    navigate('/admin/inventory/grn/new', {
                                      state: { poId: po.id },
                                    })
                                  }
                                >
                                  Receive GRN
                                </Button>
                              )}
                              {canCancel && (
                                <Button
                                  type="button"
                                  variant="outline-danger"
                                  size="sm"
                                  disabled={isActing}
                                  onClick={() => handleUpdatePoStatus(po, 'CANCELLED')}
                                >
                                  Cancel
                                </Button>
                              )}
                            </Stack>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={poPagination.page}
              limit={poLimit}
              total={poPagination.total}
              totalPages={poPagination.totalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="purchase orders"
              loading={poLoading}
              onPageChange={setPoPage}
              onLimitChange={(sz) => {
                setPoLimit(sz);
                setPoPage(1);
              }}
            />
          </Card>
        </Tab>

        {/* TAB 3: GOODS RECEIPT NOTE (GRN) */}
        <Tab eventKey="grn" title="3. Goods Receipt / GRN">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs={12} md="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Posted Goods Receipt Notes (GRN)
                  </Card.Title>
                </Col>
                <Col xs={12} md>
                  <Stack
                    direction="horizontal"
                    gap={2}
                    className="flex-wrap justify-content-md-end"
                  >
                    <InputGroup className="datatable-search-input">
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search GRN, invoice, supplier..."
                        value={grnSearchInput}
                        onChange={(e) => setGrnSearchInput(e.target.value)}
                      />
                      {grnSearchInput && (
                        <Button
                          variant="outline-secondary"
                          onClick={() => setGrnSearchInput('')}
                          aria-label="Clear search"
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </InputGroup>

                    <div style={{ minWidth: '190px' }}>
                      <AppSelect
                        id="grn-payment-status-filter"
                        options={paymentStatusOptions}
                        value={findSelectOption(paymentStatusOptions, grnPaymentStatusFilter)}
                        onChange={(opt) => {
                          setGrnPaymentStatusFilter(opt ? opt.value : '');
                          setGrnPage(1);
                        }}
                        placeholder="All Payment Statuses"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <Button
                      variant="primary"
                      onClick={() => navigate('/admin/inventory/grn/new')}
                    >
                      <i className="ti ti-plus me-1"></i>
                      Post GRN
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>GRN No</th>
                    <th>Supplier / Store</th>
                    <th>PO / Invoice</th>
                    <th>Accepted Items</th>
                    <th>Payment Status</th>
                    <th className="text-end">Accepted Value</th>
                  </tr>
                </thead>
                <tbody>
                  {grnLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading Goods Receipt Notes...
                      </td>
                    </tr>
                  ) : grnRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        No GRN receipts posted yet.
                      </td>
                    </tr>
                  ) : (
                    grnRows.map((g) => {
                      const payBadge = getPaymentStatusBadge(g.payment_status);
                      return (
                        <tr key={g.id}>
                          <td>
                            <span className="fw-bold text-success d-block">{g.grn_number}</span>
                            {g.received_at && (
                              <span className="small text-muted">
                                {new Date(g.received_at).toLocaleDateString('en-GB')}
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="fw-bold d-block">{g.supplier_name}</span>
                            <span className="small text-muted">{g.store_name}</span>
                          </td>
                          <td className="small">
                            {g.po_number ? `PO: ${g.po_number}` : 'Direct'}
                            {g.vendor_invoice_no ? ` • Inv: ${g.vendor_invoice_no}` : ''}
                          </td>
                          <td className="small">
                            {(g.items || [])
                              .map((gi) => `${gi.item_name} (+${Number(gi.accepted_qty)})`)
                              .join(', ')}
                          </td>
                          <td>
                            <Badge bg={payBadge.bg} text={payBadge.text}>
                              {g.payment_status || 'UNPAID'}
                            </Badge>
                          </td>
                          <td className="text-end fw-bold text-dark">
                            ₹{Number(g.total_accepted_value || 0).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={grnPagination.page}
              limit={grnLimit}
              total={grnPagination.total}
              totalPages={grnPagination.totalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="GRNs"
              loading={grnLoading}
              onPageChange={setGrnPage}
              onLimitChange={(sz) => {
                setGrnLimit(sz);
                setGrnPage(1);
              }}
            />
          </Card>
        </Tab>
      </Tabs>
    </div>
  );
};

export default InventoryProcurement;
