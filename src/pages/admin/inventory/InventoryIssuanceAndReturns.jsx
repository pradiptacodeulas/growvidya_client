import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  ListGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import {
  EMPTY_PAGINATION,
  PAGE_SIZE_OPTIONS,
  parsePaginatedResponse,
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../utils/inventoryHelpers';
import {
  fetchInventoryIssuesApi,
  fetchInventoryReturnsApi,
  processInventoryReturnApi,
  checkInventoryNoDuesApi,
  fetchInventoryStoresApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';
import { fetchStudentsApi } from '../../../api/adminStudent.api';
import { fetchTeachersApi } from '../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';

const TAB_ROUTES = {
  issuance: '/admin/inventory/issuance',
  returns: '/admin/inventory/returns',
};

const ISSUE_STATUS_OPTIONS = [
  { value: 'ISSUED', label: 'Issued' },
  { value: 'PARTIALLY_RETURNED', label: 'Partially Returned' },
  { value: 'CLOSED_RETURNED', label: 'Closed / Returned' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const RECIPIENT_TYPE_FALLBACK = [
  { value: 'STUDENT', label: 'Student' },
  { value: 'TEACHER', label: 'Teacher' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'HOSTEL_ROOM', label: 'Hostel Room' },
  { value: 'TRANSPORT_BUS', label: 'Transport Bus' },
];

const RETURN_DISPOSITION_FALLBACK = [
  { value: 'GOOD_RESTOCK', label: 'Good Restock' },
  { value: 'DAMAGED_REPAIR', label: 'Damaged Repair' },
  { value: 'DAMAGED_SCRAP', label: 'Damaged Scrap' },
  { value: 'LOST_SETTLEMENT', label: 'Lost Settlement' },
];

const EMPTY_RETURN_FORM = {
  issue_item_id: '',
  return_to_store_id: '',
  returned_qty: 1,
  return_disposition: 'GOOD_RESTOCK',
  penalty_amount: 0,
  remarks: '',
};

const resolveTabFromPath = (path) => {
  if (path.includes('/returns')) return 'returns';
  return 'issuance';
};

const getIssueStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'CLOSED_RETURNED') return { bg: 'success', text: undefined };
  if (s === 'OVERDUE' || s === 'CANCELLED') return { bg: 'danger', text: undefined };
  if (s === 'PARTIALLY_RETURNED') return { bg: 'warning', text: 'dark' };
  return { bg: 'primary', text: undefined };
};

const getDispositionBadge = (disposition) => {
  const d = String(disposition || '').toUpperCase();
  if (d === 'GOOD_RESTOCK') return { bg: 'success', text: undefined };
  if (d === 'DAMAGED_REPAIR') return { bg: 'warning', text: 'dark' };
  return { bg: 'danger', text: undefined };
};

const InventoryIssuanceAndReturns = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [branchVersion, setBranchVersion] = useState(0);

  // Shared lookups
  const [stores, setStores] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    recipientTypes: [],
    returnDispositions: [],
  });

  // Tab 1: Stock & Kit Issuance
  const [issueRows, setIssueRows] = useState([]);
  const [issuePagination, setIssuePagination] = useState(EMPTY_PAGINATION);
  const [issueLoading, setIssueLoading] = useState(false);
  const [issuePage, setIssuePage] = useState(1);
  const [issueLimit, setIssueLimit] = useState(10);
  const [issueSearchInput, setIssueSearchInput] = useState('');
  const [issueSearch, setIssueSearch] = useState('');
  const [recipientTypeFilter, setRecipientTypeFilter] = useState('');
  const [issueStatusFilter, setIssueStatusFilter] = useState('');
  const [storeFilter, setStoreFilter] = useState('');
  const issueSeqRef = useRef(0);

  // Tab 2: Returns & Damage Penalties
  const [returnRows, setReturnRows] = useState([]);
  const [returnPagination, setReturnPagination] = useState(EMPTY_PAGINATION);
  const [returnLoading, setReturnLoading] = useState(false);
  const [returnPage, setReturnPage] = useState(1);
  const [returnLimit, setReturnLimit] = useState(10);
  const [returnSearchInput, setReturnSearchInput] = useState('');
  const [returnSearch, setReturnSearch] = useState('');
  const [dispositionFilter, setDispositionFilter] = useState('');
  const returnSeqRef = useRef(0);

  // Process Return Modal state
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnForm, setReturnForm] = useState(EMPTY_RETURN_FORM);
  const [returnSaving, setReturnSaving] = useState(false);
  const returnSubmitLockRef = useRef(false);
  const [openIssuesForReturn, setOpenIssuesForReturn] = useState([]);
  const [loadingReturnableItems, setLoadingReturnableItems] = useState(false);

  // Tab 3: TC & Exit No-Dues Clearance Check
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [peopleLoadedVersion, setPeopleLoadedVersion] = useState(-1);
  const [noDuesQuery, setNoDuesQuery] = useState({
    recipient_type: 'STUDENT',
    recipient_id: '',
  });
  const [noDuesLoading, setNoDuesLoading] = useState(false);
  const [noDuesResult, setNoDuesResult] = useState(null);

  // Sync URL pathname changes to tab (does not override manual switch to 'nodues')
  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname]);

  // Branch switch handler
  useEffect(() => {
    const onBranchChange = () => {
      setIssuePage(1);
      setReturnPage(1);
      setNoDuesResult(null);
      setNoDuesQuery((prev) => ({ ...prev, recipient_id: '' }));
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Load stores and dynamic options
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
      fetchInventoryOptionsApi().catch(() => ({ data: null })),
    ]).then(([stRes, optRes]) => {
      if (!active) return;
      setStores(unwrapListResponse(stRes));
      if (optRes?.data) {
        setDbOptions(optRes.data);
      }
    });
    return () => {
      active = false;
    };
  }, [branchVersion]);

  // Lazy-load students, teachers, staff when No-Dues tab is opened
  useEffect(() => {
    if (activeTab !== 'nodues' || peopleLoadedVersion === branchVersion) return;
    let active = true;
    setLoadingPeople(true);
    Promise.all([
      fetchStudentsApi({ limit: 500 }).catch(() => ({ data: [] })),
      fetchTeachersApi({ limit: 500 }).catch(() => ({ data: [] })),
      fetchStaffApi({ limit: 500 }).catch(() => ({ data: [] })),
    ])
      .then(([stuRes, tchRes, stfRes]) => {
        if (!active) return;
        const stuList = Array.isArray(stuRes?.data?.students)
          ? stuRes.data.students
          : Array.isArray(stuRes?.students)
          ? stuRes.students
          : unwrapListResponse(stuRes);
        setStudents(stuList);

        const tchList = Array.isArray(tchRes?.data?.teachers)
          ? tchRes.data.teachers
          : Array.isArray(tchRes?.teachers)
          ? tchRes.teachers
          : unwrapListResponse(tchRes);
        setTeachers(tchList);

        const stf = Array.isArray(stfRes?.data?.staff)
          ? stfRes.data.staff
          : Array.isArray(stfRes?.staff)
          ? stfRes.staff
          : unwrapListResponse(stfRes);
        setStaffList(stf);
        setPeopleLoadedVersion(branchVersion);
      })
      .finally(() => {
        if (active) setLoadingPeople(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, branchVersion, peopleLoadedVersion]);

  // Debounce searches (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setIssueSearch(issueSearchInput.trim());
      setIssuePage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [issueSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setReturnSearch(returnSearchInput.trim());
      setReturnPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [returnSearchInput]);

  // Load Tab 1: Stock Issuances
  const loadIssues = useCallback(async () => {
    const seq = ++issueSeqRef.current;
    try {
      setIssueLoading(true);
      const res = await fetchInventoryIssuesApi({
        page: issuePage,
        limit: issueLimit,
        search: issueSearch || undefined,
        recipientType: recipientTypeFilter || undefined,
        issueStatus: issueStatusFilter || undefined,
        storeId: storeFilter || undefined,
      });
      if (seq !== issueSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, issuePage, issueLimit);
      setIssueRows(parsed.items);
      setIssuePagination(parsed.pagination);
    } catch (err) {
      if (seq !== issueSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load stock issuances.'));
    } finally {
      if (seq === issueSeqRef.current) {
        setIssueLoading(false);
      }
    }
  }, [issuePage, issueLimit, issueSearch, recipientTypeFilter, issueStatusFilter, storeFilter, branchVersion]);

  // Load Tab 2: Stock Returns
  const loadReturns = useCallback(async () => {
    const seq = ++returnSeqRef.current;
    try {
      setReturnLoading(true);
      const res = await fetchInventoryReturnsApi({
        page: returnPage,
        limit: returnLimit,
        search: returnSearch || undefined,
        returnDisposition: dispositionFilter || undefined,
      });
      if (seq !== returnSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, returnPage, returnLimit);
      setReturnRows(parsed.items);
      setReturnPagination(parsed.pagination);
    } catch (err) {
      if (seq !== returnSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load stock returns.'));
    } finally {
      if (seq === returnSeqRef.current) {
        setReturnLoading(false);
      }
    }
  }, [returnPage, returnLimit, returnSearch, dispositionFilter, branchVersion]);

  useEffect(() => {
    if (activeTab === 'issuance') loadIssues();
  }, [activeTab, loadIssues]);

  useEffect(() => {
    if (activeTab === 'returns') loadReturns();
  }, [activeTab, loadReturns]);

  // Load unreturned issue line items when opening the Process Return Modal
  const loadReturnableIssueItems = useCallback(async () => {
    try {
      setLoadingReturnableItems(true);
      const res = await fetchInventoryIssuesApi({ page: 1, limit: 250 });
      setOpenIssuesForReturn(unwrapListResponse(res));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load issued items for return.'));
    } finally {
      setLoadingReturnableItems(false);
    }
  }, []);

  const handleOpenReturnModal = () => {
    setReturnForm(EMPTY_RETURN_FORM);
    setShowReturnModal(true);
    loadReturnableIssueItems();
  };

  const handleCloseReturnModal = () => {
    if (returnSaving) return;
    setShowReturnModal(false);
    setReturnForm(EMPTY_RETURN_FORM);
  };

  const returnableIssueItems = useMemo(() => {
    const list = [];
    openIssuesForReturn.forEach((iss) => {
      if (iss.issue_status === 'CANCELLED') return;
      (iss.items || []).forEach((ii) => {
        const rem =
          Number(ii.issued_qty || 0) -
          Number(ii.returned_qty || 0) -
          Number(ii.written_off_qty || 0);
        if (rem > 0) {
          list.push({
            ...ii,
            issue_number: iss.issue_number,
            recipient_name: iss.recipient_name,
            store_id: iss.store_id,
            pending_qty: Number(rem.toFixed(4)),
          });
        }
      });
    });
    return list;
  }, [openIssuesForReturn]);

  const selectedReturnableItem = useMemo(
    () =>
      returnableIssueItems.find((ri) => String(ri.id) === String(returnForm.issue_item_id)) || null,
    [returnableIssueItems, returnForm.issue_item_id]
  );

  // Memoized AppSelect options
  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const recipientTypeOptions = useMemo(() => {
    const dynamic = (dbOptions.recipientTypes || [])
      .filter((opt) => opt.code !== 'ADMIN_USER')
      .map((opt) => ({ value: opt.code, label: opt.label }));
    return dynamic.length > 0 ? dynamic : RECIPIENT_TYPE_FALLBACK;
  }, [dbOptions.recipientTypes]);

  const returnDispositionOptions = useMemo(() => {
    const dynamic = (dbOptions.returnDispositions || []).map((opt) => ({
      value: opt.code,
      label: opt.label,
    }));
    return dynamic.length > 0 ? dynamic : RETURN_DISPOSITION_FALLBACK;
  }, [dbOptions.returnDispositions]);

  const noDuesRecipientTypeOptions = useMemo(() => {
    const dynamic = (dbOptions.recipientTypes || [])
      .filter((opt) => ['STUDENT', 'TEACHER', 'STAFF'].includes(opt.code))
      .map((opt) => ({ value: opt.code, label: opt.label }));
    return dynamic.length > 0
      ? dynamic
      : [
          { value: 'STUDENT', label: 'Student' },
          { value: 'TEACHER', label: 'Teacher' },
          { value: 'STAFF', label: 'Staff' },
        ];
  }, [dbOptions.recipientTypes]);

  const returnableIssueItemOptions = useMemo(
    () =>
      returnableIssueItems.map((ri) => ({
        value: String(ri.id),
        label: `${ri.issue_number} - ${ri.recipient_name}: ${ri.item_name}${
          ri.asset_tag_code ? ` [${ri.asset_tag_code}]` : ''
        } (Pending: ${ri.pending_qty})`,
      })),
    [returnableIssueItems]
  );

  const studentOptions = useMemo(
    () =>
      students.map((st) => ({
        value: String(st.id),
        label: `${st.first_name} ${st.last_name} (${st.admission_number || `#${st.id}`})`,
      })),
    [students]
  );

  const teacherOptions = useMemo(
    () =>
      teachers.map((t) => ({
        value: String(t.id),
        label: `${t.first_name} ${t.last_name}`,
      })),
    [teachers]
  );

  const staffOptions = useMemo(
    () =>
      staffList.map((stf) => ({
        value: String(stf.id),
        label: `${stf.first_name} ${stf.last_name} (${stf.role_name || 'Staff'})`,
      })),
    [staffList]
  );

  const noDuesPersonOptions = useMemo(() => {
    if (noDuesQuery.recipient_type === 'STUDENT') return studentOptions;
    if (noDuesQuery.recipient_type === 'TEACHER') return teacherOptions;
    if (noDuesQuery.recipient_type === 'STAFF') return staffOptions;
    return [];
  }, [noDuesQuery.recipient_type, studentOptions, teacherOptions, staffOptions]);

  const handleTabSelect = (key) => {
    if (!key) return;
    setActiveTab(key);
    const targetPath = TAB_ROUTES[key];
    if (targetPath && location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const handleRefreshActive = () => {
    if (activeTab === 'issuance') loadIssues();
    else if (activeTab === 'returns') loadReturns();
    else if (activeTab === 'nodues' && noDuesQuery.recipient_id) {
      handleCheckNoDues();
    }
  };

  const activeLoading =
    activeTab === 'issuance'
      ? issueLoading
      : activeTab === 'returns'
      ? returnLoading
      : noDuesLoading;

  const handleProcessReturn = async (e) => {
    e.preventDefault();
    if (returnSubmitLockRef.current) return;

    if (!returnForm.issue_item_id) {
      toast.warning('Please select an issued line item.');
      return;
    }
    if (!returnForm.return_to_store_id) {
      toast.warning('Please select the store to return the item to.');
      return;
    }
    const qty = Number(returnForm.returned_qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.warning('Returned quantity must be greater than 0.');
      return;
    }
    if (selectedReturnableItem && qty > selectedReturnableItem.pending_qty + 0.0001) {
      toast.warning(
        `Returned quantity cannot exceed pending quantity (${selectedReturnableItem.pending_qty}).`
      );
      return;
    }

    try {
      returnSubmitLockRef.current = true;
      setReturnSaving(true);
      const res = await processInventoryReturnApi({
        issue_item_id: Number(returnForm.issue_item_id),
        return_to_store_id: Number(returnForm.return_to_store_id),
        returned_qty: qty,
        return_disposition: returnForm.return_disposition,
        penalty_amount: Math.max(0, Number(returnForm.penalty_amount) || 0),
        remarks: returnForm.remarks?.trim() || '',
      });
      toast.success(
        res?.data?.damage_fee_invoice_id
          ? 'Return processed & damage penalty Fee Invoice generated!'
          : 'Return processed and stock updated.'
      );
      setShowReturnModal(false);
      setReturnForm(EMPTY_RETURN_FORM);
      loadReturns();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to process return.'));
    } finally {
      setReturnSaving(false);
      returnSubmitLockRef.current = false;
    }
  };

  const handleCheckNoDues = async (e) => {
    if (e) e.preventDefault();
    if (!noDuesQuery.recipient_id) {
      toast.warning('Please select a student, teacher, or staff member.');
      return;
    }
    try {
      setNoDuesLoading(true);
      const res = await checkInventoryNoDuesApi({
        recipient_type: noDuesQuery.recipient_type,
        recipient_id: noDuesQuery.recipient_id,
      });
      setNoDuesResult(res?.data || null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to check No-Dues status.'));
    } finally {
      setNoDuesLoading(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">
            Stock Issuance, Kit Distribution, Returns &amp; No-Dues Clearance
          </h3>
          <p className="text-muted small mb-0">
            Issue items or Academic Kits to Students, Faculty, Staff, Hostel Rooms &amp; Buses with
            automatic Fee Billing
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
        id="inventory-issuance-returns-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: STOCK & KIT ISSUANCE */}
        <Tab eventKey="issuance" title="Stock & Kit Issuance">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs={12} xl="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Stock Issuance &amp; Custody Ledger
                  </Card.Title>
                </Col>
                <Col xs={12} xl>
                  <Stack
                    direction="horizontal"
                    gap={2}
                    className="flex-wrap justify-content-xl-end"
                  >
                    <InputGroup className="datatable-search-input">
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search issue no or recipient..."
                        value={issueSearchInput}
                        onChange={(e) => setIssueSearchInput(e.target.value)}
                      />
                      {issueSearchInput && (
                        <Button
                          variant="outline-secondary"
                          onClick={() => setIssueSearchInput('')}
                          aria-label="Clear search"
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </InputGroup>

                    <div style={{ minWidth: '165px' }}>
                      <AppSelect
                        id="issue-recipient-type-filter"
                        options={recipientTypeOptions}
                        value={findSelectOption(recipientTypeOptions, recipientTypeFilter)}
                        onChange={(opt) => {
                          setRecipientTypeFilter(opt ? opt.value : '');
                          setIssuePage(1);
                        }}
                        placeholder="All Recipients"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <div style={{ minWidth: '175px' }}>
                      <AppSelect
                        id="issue-status-filter"
                        options={ISSUE_STATUS_OPTIONS}
                        value={findSelectOption(ISSUE_STATUS_OPTIONS, issueStatusFilter)}
                        onChange={(opt) => {
                          setIssueStatusFilter(opt ? opt.value : '');
                          setIssuePage(1);
                        }}
                        placeholder="All Statuses"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <div style={{ minWidth: '185px' }}>
                      <AppSelect
                        id="issue-store-filter"
                        options={storeOptions}
                        value={findSelectOption(storeOptions, storeFilter)}
                        onChange={(opt) => {
                          setStoreFilter(opt ? opt.value : '');
                          setIssuePage(1);
                        }}
                        placeholder="All Stores"
                        isClearable
                      />
                    </div>

                    <Button
                      variant="primary"
                      onClick={() => navigate('/admin/inventory/issuance/new')}
                    >
                      <i className="ti ti-plus me-1"></i>
                      Issue Stock / Kit
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Issue No</th>
                    <th>Store</th>
                    <th>Recipient</th>
                    <th>Items / Kit</th>
                    <th>Linked Fee Invoice</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {issueLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading stock issuances...
                      </td>
                    </tr>
                  ) : issueRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        No stock issuances recorded yet.
                      </td>
                    </tr>
                  ) : (
                    issueRows.map((iss) => {
                      const badge = getIssueStatusBadge(iss.issue_status);
                      return (
                        <tr key={iss.id}>
                          <td>
                            <span className="fw-bold text-primary d-block">{iss.issue_number}</span>
                            {iss.issued_at && (
                              <span className="small text-muted">
                                {new Date(iss.issued_at).toLocaleDateString('en-GB')}
                              </span>
                            )}
                          </td>
                          <td className="small fw-semibold">{iss.store_name || '-'}</td>
                          <td>
                            <span className="fw-bold text-dark d-block">{iss.recipient_name}</span>
                            <Badge bg="light" text="dark" className="border">
                              {iss.recipient_type}
                            </Badge>
                          </td>
                          <td className="small">
                            {iss.bundle_name && (
                              <Badge bg="info" text="dark" className="d-inline-block mb-1">
                                Kit: {iss.bundle_name}
                              </Badge>
                            )}
                            <div>
                              {(iss.items || [])
                                .map(
                                  (ii) =>
                                    `${ii.item_name} (${Number(ii.issued_qty)})${
                                      ii.asset_tag_code ? ` [${ii.asset_tag_code}]` : ''
                                    }`
                                )
                                .join(', ')}
                            </div>
                          </td>
                          <td>
                            {iss.fee_invoice_no ? (
                              <div>
                                <span className="fw-semibold text-success d-block small">
                                  {iss.fee_invoice_no}
                                </span>
                                <span className="small text-muted">
                                  ₹{Number(iss.total_billable_amount || 0).toLocaleString('en-IN')}{' '}
                                  ({iss.fee_invoice_status})
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted small">Non-Chargeable</span>
                            )}
                          </td>
                          <td>
                            <Badge bg={badge.bg} text={badge.text}>
                              {iss.issue_status}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={issuePagination.page}
              limit={issueLimit}
              total={issuePagination.total}
              totalPages={issuePagination.totalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="issuances"
              loading={issueLoading}
              onPageChange={setIssuePage}
              onLimitChange={(sz) => {
                setIssueLimit(sz);
                setIssuePage(1);
              }}
            />
          </Card>
        </Tab>

        {/* TAB 2: RETURNS & DAMAGE PENALTIES */}
        <Tab eventKey="returns" title="Returns & Damage Penalties">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs={12} md="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Processed Returns &amp; Penalty Invoices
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
                        placeholder="Search return no, issue, item..."
                        value={returnSearchInput}
                        onChange={(e) => setReturnSearchInput(e.target.value)}
                      />
                      {returnSearchInput && (
                        <Button
                          variant="outline-secondary"
                          onClick={() => setReturnSearchInput('')}
                          aria-label="Clear search"
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </InputGroup>

                    <div style={{ minWidth: '195px' }}>
                      <AppSelect
                        id="return-disposition-filter"
                        options={returnDispositionOptions}
                        value={findSelectOption(returnDispositionOptions, dispositionFilter)}
                        onChange={(opt) => {
                          setDispositionFilter(opt ? opt.value : '');
                          setReturnPage(1);
                        }}
                        placeholder="All Dispositions"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <Button variant="primary" onClick={handleOpenReturnModal}>
                      <i className="ti ti-plus me-1"></i>
                      Process Return
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Return No</th>
                    <th>Issue Ref</th>
                    <th>Item</th>
                    <th>Disposition</th>
                    <th className="text-end">Qty</th>
                    <th className="text-end">Penalty Fine</th>
                  </tr>
                </thead>
                <tbody>
                  {returnLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading returns...
                      </td>
                    </tr>
                  ) : returnRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        No returns processed yet.
                      </td>
                    </tr>
                  ) : (
                    returnRows.map((r) => {
                      const dispBadge = getDispositionBadge(r.return_disposition);
                      return (
                        <tr key={r.id}>
                          <td>
                            <span className="fw-bold text-primary d-block">{r.return_number}</span>
                            {r.returned_at && (
                              <span className="small text-muted">
                                {new Date(r.returned_at).toLocaleDateString('en-GB')}
                              </span>
                            )}
                          </td>
                          <td>{r.issue_number}</td>
                          <td>
                            {r.item_name}
                            {r.asset_tag_code ? ` [${r.asset_tag_code}]` : ''}
                          </td>
                          <td>
                            <Badge bg={dispBadge.bg} text={dispBadge.text}>
                              {r.return_disposition}
                            </Badge>
                          </td>
                          <td className="text-end fw-bold">{Number(r.returned_qty)}</td>
                          <td className="text-end">
                            {Number(r.penalty_amount) > 0 ? (
                              <span className="text-danger fw-bold">
                                ₹{Number(r.penalty_amount).toLocaleString('en-IN')}
                                {r.damage_fee_invoice_no ? ` (${r.damage_fee_invoice_no})` : ''}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={returnPagination.page}
              limit={returnLimit}
              total={returnPagination.total}
              totalPages={returnPagination.totalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="returns"
              loading={returnLoading}
              onPageChange={setReturnPage}
              onLimitChange={(sz) => {
                setReturnLimit(sz);
                setReturnPage(1);
              }}
            />
          </Card>
        </Tab>

        {/* TAB 3: TC & EXIT NO-DUES CLEARANCE CHECK */}
        <Tab eventKey="nodues" title="TC & Exit No-Dues Clearance Check">
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Verify TC / Relieving No-Dues
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Form onSubmit={handleCheckNoDues}>
                <Row className="g-3 align-items-end">
                  <Col xs={12} md={3}>
                    <Form.Group controlId="noDuesCategory">
                      <Form.Label className="fw-semibold">Recipient Type</Form.Label>
                      <AppSelect
                        id="noDuesCategory"
                        options={noDuesRecipientTypeOptions}
                        value={findSelectOption(
                          noDuesRecipientTypeOptions,
                          noDuesQuery.recipient_type
                        )}
                        onChange={(opt) => {
                          setNoDuesQuery({
                            recipient_type: opt ? opt.value : 'STUDENT',
                            recipient_id: '',
                          });
                          setNoDuesResult(null);
                        }}
                        isSearchable={false}
                        isClearable={false}
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12} md={6}>
                    <Form.Group controlId="noDuesPerson">
                      <Form.Label className="fw-semibold">
                        Select{' '}
                        {noDuesQuery.recipient_type === 'TEACHER'
                          ? 'Teacher'
                          : noDuesQuery.recipient_type === 'STAFF'
                          ? 'Staff Member'
                          : 'Student'}{' '}
                        <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="noDuesPerson"
                        options={noDuesPersonOptions}
                        value={findSelectOption(noDuesPersonOptions, noDuesQuery.recipient_id)}
                        onChange={(opt) => {
                          setNoDuesQuery({
                            ...noDuesQuery,
                            recipient_id: opt ? opt.value : '',
                          });
                          setNoDuesResult(null);
                        }}
                        placeholder="Search & select person..."
                        isLoading={loadingPeople}
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12} md={3}>
                    <Button
                      type="submit"
                      variant="primary"
                      className="w-100"
                      disabled={noDuesLoading || !noDuesQuery.recipient_id}
                    >
                      {noDuesLoading ? (
                        <>
                          <Spinner animation="border" size="sm" className="me-2" />
                          Checking...
                        </>
                      ) : (
                        'Check No-Dues'
                      )}
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Card.Body>
          </Card>

          {noDuesResult && (
            <Card className="shadow-sm">
              <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  No-Dues Clearance Result
                </Card.Title>
                <Badge
                  bg={noDuesResult.isCleared ? 'success' : 'danger'}
                  style={{ fontSize: '0.8125rem' }}
                >
                  {noDuesResult.isCleared
                    ? 'CLEARED - NO INVENTORY DUES'
                    : 'HOLD - PENDING ASSETS / DUES'}
                </Badge>
              </Card.Header>
              <Card.Body>
                {noDuesResult.isCleared ? (
                  <Alert variant="success" className="mb-0">
                    <i className="ti ti-circle-check me-2"></i>
                    All returnable assets have been returned and all inventory fee invoices are
                    settled. Eligible for Transfer Certificate / Relieving Letter.
                  </Alert>
                ) : (
                  <>
                    {noDuesResult.unreturnedItems?.length > 0 && (
                      <div className="mb-3">
                        <h6 className="fw-bold text-danger small text-uppercase">
                          Unreturned Custody Assets ({noDuesResult.unreturnedAssetsCount})
                        </h6>
                        <ListGroup variant="flush" className="border rounded">
                          {noDuesResult.unreturnedItems.map((ui) => (
                            <ListGroup.Item
                              className="d-flex justify-content-between align-items-center small"
                              key={ui.issue_item_id}
                            >
                              <span>
                                <strong>{ui.item_name}</strong> ({ui.issue_number})
                                {ui.asset_tag_code ? ` • Asset Tag: ${ui.asset_tag_code}` : ''}
                              </span>
                              <Badge bg="danger">
                                Pending Qty: {Number(ui.pending_return_qty)}
                              </Badge>
                            </ListGroup.Item>
                          ))}
                        </ListGroup>
                      </div>
                    )}

                    {noDuesResult.unpaidInventoryInvoices?.length > 0 && (
                      <div>
                        <h6 className="fw-bold text-danger small text-uppercase">
                          Unpaid Kit / Fine Invoices ({noDuesResult.unpaidInventoryInvoicesCount})
                        </h6>
                        <ListGroup variant="flush" className="border rounded">
                          {noDuesResult.unpaidInventoryInvoices.map((inv) => (
                            <ListGroup.Item
                              className="d-flex justify-content-between align-items-center small"
                              key={inv.id}
                            >
                              <span>
                                <strong>{inv.invoice_no}</strong>: {inv.title}
                              </span>
                              <Badge bg="warning" text="dark">
                                Due: ₹{Number(inv.due_amount).toLocaleString('en-IN')}
                              </Badge>
                            </ListGroup.Item>
                          ))}
                        </ListGroup>
                      </div>
                    )}
                  </>
                )}
              </Card.Body>
            </Card>
          )}
        </Tab>
      </Tabs>

      {/* PROCESS RETURN MODAL */}
      <Modal
        show={showReturnModal}
        onHide={handleCloseReturnModal}
        size="lg"
        centered
        backdrop="static"
      >
        <Modal.Header closeButton={!returnSaving}>
          <Modal.Title as="h5" className="fw-bold">
            Inspect &amp; Process Stock Return
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleProcessReturn}>
          <Modal.Body>
            <Row className="g-3">
              <Col xs={12}>
                <Form.Group controlId="modalReturnIssueItem">
                  <Form.Label className="fw-semibold">
                    Issued Line Item <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modalReturnIssueItem"
                    options={returnableIssueItemOptions}
                    value={findSelectOption(returnableIssueItemOptions, returnForm.issue_item_id)}
                    onChange={(opt) => {
                      const val = opt ? opt.value : '';
                      const sel = returnableIssueItems.find(
                        (ri) => String(ri.id) === String(val)
                      );
                      setReturnForm((prev) => ({
                        ...prev,
                        issue_item_id: val,
                        return_to_store_id: sel ? String(sel.store_id) : '',
                        returned_qty: sel ? sel.pending_qty : 1,
                      }));
                    }}
                    placeholder="Select issued line item with pending qty..."
                    isLoading={loadingReturnableItems}
                    isDisabled={returnSaving}
                    isClearable
                  />
                  {selectedReturnableItem && (
                    <Form.Text className="text-muted">
                      Pending unreturned quantity: <strong>{selectedReturnableItem.pending_qty}</strong>
                    </Form.Text>
                  )}
                </Form.Group>
              </Col>

              <Col xs={12} md={6}>
                <Form.Group controlId="modalReturnStore">
                  <Form.Label className="fw-semibold">
                    Return-to Store <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modalReturnStore"
                    options={storeOptions}
                    value={findSelectOption(storeOptions, returnForm.return_to_store_id)}
                    onChange={(opt) =>
                      setReturnForm((prev) => ({
                        ...prev,
                        return_to_store_id: opt ? opt.value : '',
                      }))
                    }
                    placeholder="Select Store"
                    isDisabled={returnSaving}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} md={6}>
                <Form.Group controlId="modalReturnDisposition">
                  <Form.Label className="fw-semibold">
                    Return Disposition <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modalReturnDisposition"
                    options={returnDispositionOptions}
                    value={findSelectOption(
                      returnDispositionOptions,
                      returnForm.return_disposition
                    )}
                    onChange={(opt) =>
                      setReturnForm((prev) => ({
                        ...prev,
                        return_disposition: opt ? opt.value : 'GOOD_RESTOCK',
                      }))
                    }
                    isSearchable={false}
                    isClearable={false}
                    isDisabled={returnSaving}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} md={6}>
                <Form.Group controlId="modalReturnedQty">
                  <Form.Label className="fw-semibold">
                    Returned Qty <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={selectedReturnableItem ? selectedReturnableItem.pending_qty : undefined}
                    value={returnForm.returned_qty}
                    onChange={(e) =>
                      setReturnForm((prev) => ({ ...prev, returned_qty: e.target.value }))
                    }
                    disabled={returnSaving}
                    required
                  />
                </Form.Group>
              </Col>

              <Col xs={12} md={6}>
                <Form.Group controlId="modalReturnPenalty">
                  <Form.Label className="fw-semibold">
                    Damage / Loss Penalty Amount (₹)
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min="0"
                    step="0.01"
                    value={returnForm.penalty_amount}
                    onChange={(e) =>
                      setReturnForm((prev) => ({ ...prev, penalty_amount: e.target.value }))
                    }
                    disabled={returnSaving}
                  />
                  <Form.Text className="text-muted">
                    Auto-generates a linked Fee Invoice if recipient is a student and amount &gt; 0.
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="modalReturnRemarks">
                  <Form.Label className="fw-semibold">Remarks</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    placeholder="Inspection notes or damage details (optional)"
                    value={returnForm.remarks}
                    onChange={(e) =>
                      setReturnForm((prev) => ({ ...prev, remarks: e.target.value }))
                    }
                    disabled={returnSaving}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="outline-secondary"
              onClick={handleCloseReturnModal}
              disabled={returnSaving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={returnSaving}>
              {returnSaving ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Processing...
                </>
              ) : (
                'Process Return'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default InventoryIssuanceAndReturns;
