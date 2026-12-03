import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  ButtonGroup,
  Card,
  Col,
  Form,
  InputGroup,
  Pagination,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import Tab from 'react-bootstrap/Tab';
import Tabs from 'react-bootstrap/Tabs';
import Table from 'react-bootstrap/Table';
import { AsyncTypeahead, Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryOptionsApi,
  fetchLibraryVendorsApi,
  createLibraryVendorApi,
  fetchLibraryAcquisitionsApi,
  createLibraryAcquisitionApi,
  fetchLibraryFinesApi,
  createLibraryFineApi,
  searchLibraryNoDuesCandidatesApi,
  checkLibraryNoDuesApi,
  fetchLibraryClearanceCertificatesApi,
  issueLibraryClearanceCertificateApi,
  fetchLibraryClearanceCertificatePdfApi,
  fetchLibraryAuditsApi,
  createLibraryAuditApi,
  fetchLibraryOverviewApi,
  fetchLibrariesApi,
  fetchRacksShelvesApi,
  fetchLibraryBooksApi,
  fetchBookCopiesApi,
  fetchLibraryMembersApi,
  fetchLibraryCirculationsApi,
  fetchLibraryCirculationByIdApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSectionsApi } from '../../../api/adminAcademic.api';
import usePermission from '../../../hooks/usePermission';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';
import AddCatalogBookModal from './AddCatalogBookModal';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const getLocalTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

const formatDate = (val) => {
  if (!val) return '-';
  const str = String(val).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(val);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatCurrency = (val) => `₹${Number(val || 0).toFixed(2)}`;

const formatLabel = (code) =>
  String(code || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const getSuggestedFineAmount = (preview, fineType) => {
  if (!preview) return '';
  const t = String(fineType || '').toUpperCase();
  if (t === 'OVERDUE') {
    const amt = Number(preview.estimated_overdue_fine || 0);
    return amt > 0 ? amt.toFixed(2) : '';
  }
  if (t === 'LOST_BOOK') {
    const amt = Number(preview.lost_book_replacement_amount || 0);
    return amt > 0 ? amt.toFixed(2) : '';
  }
  return '';
};

const parsePaginatedResponse = (res, fallbackPage, fallbackLimit) => {
  const data = res?.data;
  if (data && Array.isArray(data.items)) {
    const pg = data.pagination || {};
    const total = Number(pg.total ?? data.items.length);
    const limit = Number(pg.limit ?? fallbackLimit);
    const page = Number(pg.page ?? fallbackPage);
    const totalPages = Number(pg.totalPages ?? Math.max(1, Math.ceil(total / limit)));
    return { items: data.items, pagination: { total, page, limit, totalPages } };
  }
  const items = Array.isArray(data) ? data : [];
  return {
    items,
    pagination: {
      total: items.length,
      page: 1,
      limit: fallbackLimit,
      totalPages: Math.max(1, Math.ceil(items.length / fallbackLimit)),
    },
  };
};

const resolveTabFromLocation = (pathname, fallbackTab = 'acquisitions') => {
  if (pathname.includes('/library/no-dues')) return 'no-dues';
  if (pathname.includes('/library/fines')) return 'fines';
  if (pathname.includes('/library/audits')) return 'audits';
  if (pathname.includes('/library/reports')) return 'reports';
  if (pathname.includes('/library/acquisitions')) return 'acquisitions';
  if (['acquisitions', 'fines', 'no-dues', 'audits', 'reports'].includes(fallbackTab)) {
    return fallbackTab;
  }
  return 'acquisitions';
};

const getAcqStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RECEIVED') return 'success';
  if (s === 'PARTIALLY_RECEIVED' || s === 'ORDERED') return 'info';
  if (s === 'APPROVED') return 'primary';
  if (s === 'CANCELLED') return 'danger';
  return 'warning';
};

const getFineStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'PAID') return 'success';
  if (s === 'WAIVED') return 'info';
  if (s === 'PARTIAL') return 'warning';
  return 'danger';
};

const getLoanStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RETURNED') return 'success';
  if (s === 'OVERDUE' || s === 'LOST_REPORTED') return 'danger';
  if (s === 'DAMAGED_RETURN') return 'warning';
  return 'primary';
};

const getAuditStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLETED') return 'success';
  if (s === 'CANCELLED') return 'danger';
  if (s === 'PENDING_APPROVAL') return 'warning';
  return 'info';
};

const createEmptyAcqLine = (keyId) => ({
  key: keyId,
  selected_book: null,
  selected_rack: null,
  ordered_qty: '1',
  received_qty: '1',
  unit_price: '0',
  discount_pct: '0',
});

const EMPTY_VENDOR_FORM = {
  vendor_code: '',
  vendor_name: '',
  contact_person: '',
  phone: '',
  email: '',
  gst_no: '',
  address: '',
  status: '1',
};

const ServerPaginationFooter = ({ pagination, loading, onPageChange, onLimitChange, label }) => {
  const { total, page, limit, totalPages } = pagination;
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);
  const pages = getPaginationRange(page, totalPages);

  return (
    <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
      <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
        <span>
          Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
          <strong>{total}</strong> {label}
        </span>
        <span className="text-muted">|</span>
        <span>Rows:</span>
        <Form.Select
          className="w-auto"
          value={limit}
          disabled={loading}
          aria-label={`Rows per page for ${label}`}
          onChange={(e) => onLimitChange(Number(e.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </Form.Select>
      </Stack>

      <Pagination className="mb-0">
        <Pagination.Prev
          disabled={loading || page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        />
        {pages.map((p, idx) =>
          p === '...' ? (
            <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
          ) : (
            <Pagination.Item
              key={p}
              active={p === page}
              disabled={loading}
              onClick={() => onPageChange(p)}
            >
              {p}
            </Pagination.Item>
          )
        )}
        <Pagination.Next
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        />
      </Pagination>
    </Card.Footer>
  );
};

const LibraryAcquisitionsFinesAudits = ({ defaultTab = 'acquisitions' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth || {});
  const { can, hasAny, isSuperAdmin } = usePermission();

  // Granular RBAC permissions
  const canViewAcquisitions = can('library/acquisitions', 'view');
  const canAddAcquisitions = can('library/acquisitions', 'add');
  const canAddCatalogBook = can('library/catalog', 'add');

  const canViewFines = hasAny(['library/fines', 'library/members', 'library/circulation'], 'view');
  const canAddFine = can('library/fines', 'add');
  const canViewNoDues = hasAny(
    [
      'library/fines',
      'library/circulation',
      'library/members',
      'library/audits',
      'library/reports',
      'certificate/certificatecreate',
    ],
    'view'
  );
  const canIssueClearance = hasAny(
    ['library/fines', 'library/circulation', 'library/members', 'certificate/certificatecreate'],
    'add'
  );

  const canViewAudits = hasAny(['library/audits', 'library/reports'], 'view');
  const canAddAudit = can('library/audits', 'add');

  const canViewReports = hasAny(
    [
      'library/reports',
      'library/catalog',
      'library/circulation',
      'library/audits',
      'library/acquisitions',
      'library/fines',
    ],
    'view'
  );

  // Multi-branch "All Branches" guard for Super Admin
  const isMultiBranch =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';
  const [activeBranchId, setActiveBranchId] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all'
  );
  const [branchVersion, setBranchVersion] = useState(0);
  const isAllBranchesView =
    isMultiBranch && isSuperAdmin && (!activeBranchId || activeBranchId === 'all');

  const requestedTab = resolveTabFromLocation(location.pathname, defaultTab);

  const permittedTab = useMemo(() => {
    const canViewTab = (t) => {
      if (t === 'acquisitions') return canViewAcquisitions;
      if (t === 'fines') return canViewFines;
      if (t === 'no-dues') return canViewNoDues;
      if (t === 'audits') return canViewAudits;
      if (t === 'reports') return canViewReports;
      return false;
    };
    if (canViewTab(requestedTab)) return requestedTab;
    for (const candidate of ['acquisitions', 'fines', 'no-dues', 'audits', 'reports']) {
      if (canViewTab(candidate)) return candidate;
    }
    return requestedTab;
  }, [
    requestedTab,
    canViewAcquisitions,
    canViewFines,
    canViewNoDues,
    canViewAudits,
    canViewReports,
  ]);

  useEffect(() => {
    if (permittedTab !== requestedTab) {
      navigate(`/admin/library/${permittedTab}`, { replace: true });
    }
  }, [permittedTab, requestedTab, navigate]);

  const activeTab = permittedTab;

  // Dynamic schema ENUM options (loaded once)
  const [schemaOptions, setSchemaOptions] = useState({
    acquisitionTypes: [],
    acquisitionStatuses: [],
    fineTypes: [],
    fineStatuses: [],
    auditStatuses: [],
    memberTypes: [],
  });

  // Tab errors
  const [acqError, setAcqError] = useState('');
  const [vendorError, setVendorError] = useState('');
  const [fineError, setFineError] = useState('');
  const [certError, setCertError] = useState('');
  const [auditError, setAuditError] = useState('');
  const [overviewError, setOverviewError] = useState('');

  // =========================================================
  // TAB 1: ACQUISITIONS & VENDORS STATE
  // =========================================================
  const [acquisitions, setAcquisitions] = useState([]);
  const [acqPagination, setAcqPagination] = useState(EMPTY_PAGINATION);
  const [acqLoading, setAcqLoading] = useState(false);
  const [acqSearchInput, setAcqSearchInput] = useState('');
  const [acqSearch, setAcqSearch] = useState('');
  const [acqTypeFilter, setAcqTypeFilter] = useState(null);
  const [acqStatusFilter, setAcqStatusFilter] = useState(null);
  const [acqPage, setAcqPage] = useState(1);
  const [acqLimit, setAcqLimit] = useState(10);

  const [vendors, setVendors] = useState([]);
  const [vendorPagination, setVendorPagination] = useState(EMPTY_PAGINATION);
  const [vendorLoading, setVendorLoading] = useState(false);
  const [vendorSearchInput, setVendorSearchInput] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');
  const [vendorStatusFilter, setVendorStatusFilter] = useState('');
  const [vendorPage, setVendorPage] = useState(1);
  const [vendorLimit, setVendorLimit] = useState(10);

  // Inline Create Acquisition form
  const [showAcqForm, setShowAcqForm] = useState(false);
  const [savingAcq, setSavingAcq] = useState(false);
  const [showAddBookModal, setShowAddBookModal] = useState(false);
  const [addBookTargetLineKey, setAddBookTargetLineKey] = useState(null);
  const lineKeyCounterRef = useRef(1);
  const [acqForm, setAcqForm] = useState({
    selected_library: null,
    selected_vendor: null,
    acq_type: '',
    acq_status: '',
    order_date: getLocalTodayStr(),
    invoice_no: '',
    donor_name: '',
    remarks: '',
    items: [createEmptyAcqLine(1)],
  });

  // Shared AsyncTypeahead pickers for Acquisition / Audit
  const [libraryPickerOptions, setLibraryPickerOptions] = useState([]);
  const [libraryPickerLoading, setLibraryPickerLoading] = useState(false);
  const [vendorPickerOptions, setVendorPickerOptions] = useState([]);
  const [vendorPickerLoading, setVendorPickerLoading] = useState(false);
  const [bookPickerOptions, setBookPickerOptions] = useState([]);
  const [bookPickerLoading, setBookPickerLoading] = useState(false);
  const [rackPickerOptions, setRackPickerOptions] = useState([]);
  const [rackPickerLoading, setRackPickerLoading] = useState(false);

  // Inline Add Vendor form
  const [showVendorForm, setShowVendorForm] = useState(false);
  const [savingVendor, setSavingVendor] = useState(false);
  const [vendorForm, setVendorForm] = useState(EMPTY_VENDOR_FORM);

  // =========================================================
  // TAB 2: FINES & NO-DUES CLEARANCE STATE
  // =========================================================
  const [fines, setFines] = useState([]);
  const [finePagination, setFinePagination] = useState(EMPTY_PAGINATION);
  const [fineLoading, setFineLoading] = useState(false);
  const [fineSearchInput, setFineSearchInput] = useState('');
  const [fineSearch, setFineSearch] = useState('');
  const [fineStatusFilter, setFineStatusFilter] = useState(null);
  const [fineTypeFilter, setFineTypeFilter] = useState(null);
  const [finePage, setFinePage] = useState(1);
  const [fineLimit, setFineLimit] = useState(10);

  // Inline Assess Manual Fine form
  const [showFineForm, setShowFineForm] = useState(false);
  const [savingFine, setSavingFine] = useState(false);
  const [fineForm, setFineForm] = useState({
    selected_member: null,
    selected_loan: null,
    fine_type: '',
    amount: '',
    due_date: getLocalTodayStr(),
    remarks: '',
  });
  const [memberPickerOptions, setMemberPickerOptions] = useState([]);
  const [memberPickerLoading, setMemberPickerLoading] = useState(false);
  const [memberLoanOptions, setMemberLoanOptions] = useState([]);
  const [memberLoanLoading, setMemberLoanLoading] = useState(false);
  const [selectedLoanPreview, setSelectedLoanPreview] = useState(null);
  const [loadingLoanPreview, setLoadingLoanPreview] = useState(false);

  // No-Dues Clearance state
  const [noDuesType, setNoDuesType] = useState('STUDENT');
  const [noDuesClass, setNoDuesClass] = useState(null);
  const [noDuesSection, setNoDuesSection] = useState(null);
  const [noDuesCandidate, setNoDuesCandidate] = useState(null);
  const [noDuesCandidateOptions, setNoDuesCandidateOptions] = useState([]);
  const [noDuesCandidateLoading, setNoDuesCandidateLoading] = useState(false);
  const [noDuesClasses, setNoDuesClasses] = useState([]);
  const [noDuesSections, setNoDuesSections] = useState([]);
  const [checkingNoDues, setCheckingNoDues] = useState(false);
  const [noDuesResult, setNoDuesResult] = useState(null);

  // Clearance certificate issue form & register state
  const [certReason, setCertReason] = useState('');
  const [certRemarks, setCertRemarks] = useState('');
  const [issuingCert, setIssuingCert] = useState(false);
  const [viewingCertKey, setViewingCertKey] = useState('');
  const [clearanceCerts, setClearanceCerts] = useState([]);
  const [certPagination, setCertPagination] = useState(EMPTY_PAGINATION);
  const [certLoading, setCertLoading] = useState(false);
  const [certSearchInput, setCertSearchInput] = useState('');
  const [certSearch, setCertSearch] = useState('');
  const [certTypeFilter, setCertTypeFilter] = useState(null);
  const [certPage, setCertPage] = useState(1);
  const [certLimit, setCertLimit] = useState(10);

  // =========================================================
  // TAB 3: SHELF AUDITS & STOCK VERIFICATION STATE
  // =========================================================
  const [audits, setAudits] = useState([]);
  const [auditPagination, setAuditPagination] = useState(EMPTY_PAGINATION);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearchInput, setAuditSearchInput] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditStatusFilter, setAuditStatusFilter] = useState(null);
  const [auditPage, setAuditPage] = useState(1);
  const [auditLimit, setAuditLimit] = useState(10);

  // New Audit workflow state
  const [showAuditForm, setShowAuditForm] = useState(false);
  const [auditLibrary, setAuditLibrary] = useState(null);
  const [auditDate, setAuditDate] = useState(getLocalTodayStr());
  const [auditRemarks, setAuditRemarks] = useState('');
  const [auditShelfCopies, setAuditShelfCopies] = useState([]);
  const [auditCopiesLoading, setAuditCopiesLoading] = useState(false);
  const [auditMissingIds, setAuditMissingIds] = useState([]);
  const [auditDamagedIds, setAuditDamagedIds] = useState([]);
  const [auditCopySearch, setAuditCopySearch] = useState('');
  const [auditCopyFilter, setAuditCopyFilter] = useState('ALL');
  const [confirmingAuditSubmit, setConfirmingAuditSubmit] = useState(false);
  const [submittingAudit, setSubmittingAudit] = useState(false);

  // =========================================================
  // TAB 4: OVERVIEW REPORTS STATE
  // =========================================================
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  // Request sequence & double-submit ref locks
  const acqReqSeq = useRef(0);
  const vendorReqSeq = useRef(0);
  const fineReqSeq = useRef(0);
  const auditReqSeq = useRef(0);
  const overviewReqSeq = useRef(0);
  const libPickerSeq = useRef(0);
  const venPickerSeq = useRef(0);
  const bookPickerSeq = useRef(0);
  const rackPickerSeq = useRef(0);
  const memPickerSeq = useRef(0);
  const memLoanSeq = useRef(0);
  const loanPreviewSeq = useRef(0);
  const noDuesCandSeq = useRef(0);
  const noDuesCheckSeq = useRef(0);
  const noDuesClassesSeq = useRef(0);
  const noDuesSectionsSeq = useRef(0);
  const certReqSeq = useRef(0);
  const auditCopiesSeq = useRef(0);

  const savingAcqRef = useRef(false);
  const savingVendorRef = useRef(false);
  const savingFineRef = useRef(false);
  const issuingCertRef = useRef(false);
  const submittingAuditRef = useRef(false);

  // Mount guards for debounced search inputs
  const acqSearchMountedRef = useRef(false);
  const vendorSearchMountedRef = useRef(false);
  const fineSearchMountedRef = useRef(false);
  const certSearchMountedRef = useRef(false);
  const auditSearchMountedRef = useRef(false);

  // Load schema options ONCE on mount
  useEffect(() => {
    let active = true;
    fetchLibraryOptionsApi()
      .then((res) => {
        if (!active) return;
        const opts = res?.data || {};
        const norm = (arr) =>
          Array.isArray(arr)
            ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x))
            : [];
        const acqTypes = norm(opts.acquisitionTypes);
        const acqStatuses = norm(opts.acquisitionStatuses);
        const fineTypes = norm(opts.fineTypes);
        const fineStatuses = norm(opts.fineStatuses);
        const auditStatuses = norm(opts.auditStatuses);
        const memberTypes = norm(opts.memberTypes);

        setSchemaOptions({
          acquisitionTypes: acqTypes,
          acquisitionStatuses: acqStatuses,
          fineTypes,
          fineStatuses,
          auditStatuses,
          memberTypes,
        });

        setAcqForm((prev) => ({
          ...prev,
          acq_type: prev.acq_type || (acqTypes.includes('PURCHASE') ? 'PURCHASE' : acqTypes[0] || ''),
          acq_status:
            prev.acq_status ||
            (acqStatuses.includes('RECEIVED') ? 'RECEIVED' : acqStatuses[0] || ''),
        }));
        setFineForm((prev) => ({
          ...prev,
          fine_type: prev.fine_type || (fineTypes.includes('DAMAGE') ? 'DAMAGE' : fineTypes[0] || ''),
        }));
        if (memberTypes.length > 0 && !memberTypes.includes('STUDENT')) {
          setNoDuesType(memberTypes[0]);
        }
      })
      .catch((err) => {
        if (active) toast.error(err?.message || 'Failed to load library dropdown options.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced searches
  useEffect(() => {
    if (!acqSearchMountedRef.current) {
      acqSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = acqSearchInput.trim();
    const t = setTimeout(() => {
      setAcqSearch((prev) => {
        if (prev !== trimmed) {
          setAcqPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [acqSearchInput]);

  useEffect(() => {
    if (!vendorSearchMountedRef.current) {
      vendorSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = vendorSearchInput.trim();
    const t = setTimeout(() => {
      setVendorSearch((prev) => {
        if (prev !== trimmed) {
          setVendorPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [vendorSearchInput]);

  useEffect(() => {
    if (!fineSearchMountedRef.current) {
      fineSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = fineSearchInput.trim();
    const t = setTimeout(() => {
      setFineSearch((prev) => {
        if (prev !== trimmed) {
          setFinePage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [fineSearchInput]);

  useEffect(() => {
    if (!auditSearchMountedRef.current) {
      auditSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = auditSearchInput.trim();
    const t = setTimeout(() => {
      setAuditSearch((prev) => {
        if (prev !== trimmed) {
          setAuditPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [auditSearchInput]);

  useEffect(() => {
    if (!certSearchMountedRef.current) {
      certSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = certSearchInput.trim();
    const t = setTimeout(() => {
      setCertSearch((prev) => {
        if (prev !== trimmed) {
          setCertPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [certSearchInput]);

  // =========================================================
  // PER-TAB SERVER-PAGINATED LOADERS
  // =========================================================
  const loadAcquisitions = useCallback(async () => {
    if (!canViewAcquisitions) return;
    const seq = ++acqReqSeq.current;
    try {
      setAcqLoading(true);
      setAcqError('');
      const res = await fetchLibraryAcquisitionsApi({
        page: acqPage,
        limit: acqLimit,
        search: acqSearch || undefined,
        acq_type: acqTypeFilter?.id || undefined,
        acq_status: acqStatusFilter?.id || undefined,
      });
      if (seq !== acqReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, acqPage, acqLimit);
      setAcquisitions(items);
      setAcqPagination(pagination);
    } catch (err) {
      if (seq !== acqReqSeq.current) return;
      setAcqError(err?.message || 'Failed to load acquisition batches.');
    } finally {
      if (seq === acqReqSeq.current) setAcqLoading(false);
    }
  }, [canViewAcquisitions, acqPage, acqLimit, acqSearch, acqTypeFilter, acqStatusFilter]);

  const loadVendors = useCallback(async () => {
    if (!canViewAcquisitions) return;
    const seq = ++vendorReqSeq.current;
    try {
      setVendorLoading(true);
      setVendorError('');
      const res = await fetchLibraryVendorsApi({
        page: vendorPage,
        limit: vendorLimit,
        search: vendorSearch || undefined,
        status: vendorStatusFilter || undefined,
      });
      if (seq !== vendorReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, vendorPage, vendorLimit);
      setVendors(items);
      setVendorPagination(pagination);
    } catch (err) {
      if (seq !== vendorReqSeq.current) return;
      setVendorError(err?.message || 'Failed to load vendors & donors.');
    } finally {
      if (seq === vendorReqSeq.current) setVendorLoading(false);
    }
  }, [canViewAcquisitions, vendorPage, vendorLimit, vendorSearch, vendorStatusFilter]);

  const loadFines = useCallback(async () => {
    if (!canViewFines) return;
    const seq = ++fineReqSeq.current;
    try {
      setFineLoading(true);
      setFineError('');
      const res = await fetchLibraryFinesApi({
        page: finePage,
        limit: fineLimit,
        search: fineSearch || undefined,
        fine_status: fineStatusFilter?.id || undefined,
        fine_type: fineTypeFilter?.id || undefined,
      });
      if (seq !== fineReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, finePage, fineLimit);
      setFines(items);
      setFinePagination(pagination);
    } catch (err) {
      if (seq !== fineReqSeq.current) return;
      setFineError(err?.message || 'Failed to load library fines.');
    } finally {
      if (seq === fineReqSeq.current) setFineLoading(false);
    }
  }, [canViewFines, finePage, fineLimit, fineSearch, fineStatusFilter, fineTypeFilter]);

  const loadNoDuesClasses = useCallback(async () => {
    if (!canViewNoDues) return;
    const seq = ++noDuesClassesSeq.current;
    try {
      const res = await fetchClassesApi({ activeOnly: true });
      if (seq !== noDuesClassesSeq.current) return;
      const data = res?.data;
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.classes)
        ? data.classes
        : [];
      setNoDuesClasses(list);
    } catch {
      if (seq !== noDuesClassesSeq.current) return;
      setNoDuesClasses([]);
    }
  }, [canViewNoDues]);

  const loadClearanceCertificates = useCallback(async () => {
    if (!canViewNoDues) return;
    const seq = ++certReqSeq.current;
    try {
      setCertLoading(true);
      setCertError('');
      const res = await fetchLibraryClearanceCertificatesApi({
        page: certPage,
        limit: certLimit,
        search: certSearch || undefined,
        member_type: certTypeFilter?.id || undefined,
      });
      if (seq !== certReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, certPage, certLimit);
      setClearanceCerts(items);
      setCertPagination(pagination);
    } catch (err) {
      if (seq !== certReqSeq.current) return;
      setCertError(err?.message || 'Failed to load issued clearance certificates.');
    } finally {
      if (seq === certReqSeq.current) setCertLoading(false);
    }
  }, [canViewNoDues, certPage, certLimit, certSearch, certTypeFilter]);

  const loadAudits = useCallback(async () => {
    if (!canViewAudits) return;
    const seq = ++auditReqSeq.current;
    try {
      setAuditLoading(true);
      setAuditError('');
      const res = await fetchLibraryAuditsApi({
        page: auditPage,
        limit: auditLimit,
        search: auditSearch || undefined,
        audit_status: auditStatusFilter?.id || undefined,
      });
      if (seq !== auditReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, auditPage, auditLimit);
      setAudits(items);
      setAuditPagination(pagination);
    } catch (err) {
      if (seq !== auditReqSeq.current) return;
      setAuditError(err?.message || 'Failed to load stock verification audits.');
    } finally {
      if (seq === auditReqSeq.current) setAuditLoading(false);
    }
  }, [canViewAudits, auditPage, auditLimit, auditSearch, auditStatusFilter]);

  const loadOverview = useCallback(async () => {
    if (!canViewReports) return;
    const seq = ++overviewReqSeq.current;
    try {
      setOverviewLoading(true);
      setOverviewError('');
      const res = await fetchLibraryOverviewApi();
      if (seq !== overviewReqSeq.current) return;
      setOverview(res?.data || null);
    } catch (err) {
      if (seq !== overviewReqSeq.current) return;
      setOverviewError(err?.message || 'Failed to load library overview report.');
    } finally {
      if (seq === overviewReqSeq.current) setOverviewLoading(false);
    }
  }, [canViewReports]);

  // Trigger loaders only for the active tab
  useEffect(() => {
    if (activeTab !== 'acquisitions') return undefined;
    const t = setTimeout(() => {
      loadAcquisitions();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadAcquisitions, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'acquisitions') return undefined;
    const t = setTimeout(() => {
      loadVendors();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadVendors, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'fines') return undefined;
    const t = setTimeout(() => {
      loadFines();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadFines, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'no-dues') return undefined;
    const t = setTimeout(() => {
      loadNoDuesClasses();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadNoDuesClasses, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'no-dues') return undefined;
    const t = setTimeout(() => {
      loadClearanceCertificates();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadClearanceCertificates, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'audits') return undefined;
    const t = setTimeout(() => {
      loadAudits();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadAudits, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'reports') return undefined;
    const t = setTimeout(() => {
      loadOverview();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadOverview, branchVersion]);

  // Reload everything cleanly & reset all branch-scoped forms/pickers on header branch switch
  useEffect(() => {
    const onBranchChange = () => {
      const nextBranch = localStorage.getItem('active_branch_id') || 'all';
      setActiveBranchId(nextBranch);

      noDuesCheckSeq.current += 1;
      auditCopiesSeq.current += 1;

      setShowAcqForm(false);
      setShowAddBookModal(false);
      setAddBookTargetLineKey(null);
      setShowVendorForm(false);
      setShowFineForm(false);
      setShowAuditForm(false);
      setConfirmingAuditSubmit(false);

      setAcqForm((prev) => ({
        ...prev,
        selected_library: null,
        selected_vendor: null,
        order_date: getLocalTodayStr(),
        invoice_no: '',
        donor_name: '',
        remarks: '',
        items: [createEmptyAcqLine(++lineKeyCounterRef.current)],
      }));
      setVendorForm(EMPTY_VENDOR_FORM);
      setFineForm((prev) => ({
        ...prev,
        selected_member: null,
        selected_loan: null,
        amount: '',
        due_date: getLocalTodayStr(),
        remarks: '',
      }));
      setMemberLoanOptions([]);
      setSelectedLoanPreview(null);

      setNoDuesClass(null);
      setNoDuesSection(null);
      setNoDuesSections([]);
      setNoDuesCandidate(null);
      setNoDuesCandidateOptions([]);
      setNoDuesResult(null);
      setCertReason('');
      setCertRemarks('');
      setCertError('');

      setAuditLibrary(null);
      setAuditShelfCopies([]);
      setAuditMissingIds([]);
      setAuditDamagedIds([]);
      setAuditCopySearch('');
      setAuditCopyFilter('ALL');
      setAuditRemarks('');

      setLibraryPickerOptions([]);
      setVendorPickerOptions([]);
      setBookPickerOptions([]);
      setRackPickerOptions([]);
      setMemberPickerOptions([]);

      setAcqPage(1);
      setVendorPage(1);
      setFinePage(1);
      setCertPage(1);
      setAuditPage(1);

      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // =========================================================
  // ASYNC TYPEAHEAD SEARCH HANDLERS
  // =========================================================
  const searchLibraries = useCallback(async (query = '') => {
    const seq = ++libPickerSeq.current;
    try {
      setLibraryPickerLoading(true);
      const res = await fetchLibrariesApi({
        page: 1,
        limit: 25,
        search: String(query || '').trim() || undefined,
      });
      if (seq !== libPickerSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setLibraryPickerOptions(
        items.map((lib) => ({
          id: String(lib.id),
          label: `${lib.library_name} (${lib.library_code})${
            lib.branch_name ? ` — ${lib.branch_name}` : ''
          }`,
        }))
      );
    } catch {
      if (seq === libPickerSeq.current) setLibraryPickerOptions([]);
    } finally {
      if (seq === libPickerSeq.current) setLibraryPickerLoading(false);
    }
  }, []);

  const searchVendors = useCallback(async (query = '') => {
    const seq = ++venPickerSeq.current;
    try {
      setVendorPickerLoading(true);
      const res = await fetchLibraryVendorsApi({
        page: 1,
        limit: 25,
        status: 1,
        search: String(query || '').trim() || undefined,
      });
      if (seq !== venPickerSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setVendorPickerOptions(
        items.map((v) => ({
          id: String(v.id),
          label: `${v.vendor_name} (${v.vendor_code})`,
        }))
      );
    } catch {
      if (seq === venPickerSeq.current) setVendorPickerOptions([]);
    } finally {
      if (seq === venPickerSeq.current) setVendorPickerLoading(false);
    }
  }, []);

  const searchBooks = useCallback(async (query = '') => {
    const seq = ++bookPickerSeq.current;
    try {
      setBookPickerLoading(true);
      const res = await fetchLibraryBooksApi({
        page: 1,
        limit: 25,
        search: String(query || '').trim() || undefined,
      });
      if (seq !== bookPickerSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setBookPickerOptions(
        items.map((bk) => ({
          id: String(bk.id),
          label: `${bk.title}${bk.category_name ? ` (${bk.category_name})` : ''}${
            bk.isbn_13 ? ` — ${bk.isbn_13}` : ''
          }`,
          defaultPrice: bk.replacement_price ?? bk.default_price ?? 0,
        }))
      );
    } catch {
      if (seq === bookPickerSeq.current) setBookPickerOptions([]);
    } finally {
      if (seq === bookPickerSeq.current) setBookPickerLoading(false);
    }
  }, []);

  const searchRacksForLibrary = useCallback(async (libraryId, query = '') => {
    const seq = ++rackPickerSeq.current;
    if (!libraryId) {
      setRackPickerOptions([]);
      return;
    }
    try {
      setRackPickerLoading(true);
      const res = await fetchRacksShelvesApi({
        library_id: libraryId,
        page: 1,
        limit: 25,
        search: String(query || '').trim() || undefined,
      });
      if (seq !== rackPickerSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setRackPickerOptions(
        items.map((r) => ({
          id: String(r.id),
          label: `Rack ${r.rack_code} / Shelf ${r.shelf_code || r.shelf_label}`,
        }))
      );
    } catch {
      if (seq === rackPickerSeq.current) setRackPickerOptions([]);
    } finally {
      if (seq === rackPickerSeq.current) setRackPickerLoading(false);
    }
  }, []);

  const searchMembers = useCallback(async (query = '') => {
    const seq = ++memPickerSeq.current;
    try {
      setMemberPickerLoading(true);
      const res = await fetchLibraryMembersApi({
        page: 1,
        limit: 25,
        search: String(query || '').trim() || undefined,
      });
      if (seq !== memPickerSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setMemberPickerOptions(
        items.map((m) => ({
          id: String(m.id),
          label: `${m.member_name} — ${m.library_card_no} (${formatLabel(m.member_type)})`,
        }))
      );
    } catch {
      if (seq === memPickerSeq.current) setMemberPickerOptions([]);
    } finally {
      if (seq === memPickerSeq.current) setMemberPickerLoading(false);
    }
  }, []);

  const loadLoansForFineMember = useCallback(async (memberId) => {
    const seq = ++memLoanSeq.current;
    if (!memberId) {
      setMemberLoanOptions([]);
      setSelectedLoanPreview(null);
      setMemberLoanLoading(false);
      return;
    }
    try {
      setMemberLoanLoading(true);
      const res = await fetchLibraryCirculationsApi({
        member_id: memberId,
        page: 1,
        limit: 50,
      });
      if (seq !== memLoanSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 50);
      const rank = (status) => {
        const s = String(status || '').toUpperCase();
        if (s === 'OVERDUE') return 0;
        if (s === 'ISSUED') return 1;
        return 2;
      };
      const sorted = [...items].sort((a, b) => {
        const ra = rank(a.effective_loan_status || a.loan_status);
        const rb = rank(b.effective_loan_status || b.loan_status);
        if (ra !== rb) return ra - rb;
        return Number(b.id) - Number(a.id);
      });
      setMemberLoanOptions(
        sorted.map((c) => {
          const eff = c.effective_loan_status || c.loan_status;
          const acc = c.accession_no ? ` (${c.accession_no})` : '';
          return {
            id: String(c.id),
            label: `${c.loan_no || `Loan #${c.id}`} — ${c.book_title || 'Book'}${acc} • ${formatLabel(
              eff
            )} • Due ${formatDate(c.due_date)}`,
          };
        })
      );
    } catch {
      if (seq === memLoanSeq.current) setMemberLoanOptions([]);
    } finally {
      if (seq === memLoanSeq.current) setMemberLoanLoading(false);
    }
  }, []);

  const loadLoanPreviewForFine = useCallback(async (loanId, fineType) => {
    const seq = ++loanPreviewSeq.current;
    if (!loanId) {
      setSelectedLoanPreview(null);
      setLoadingLoanPreview(false);
      return;
    }
    try {
      setLoadingLoanPreview(true);
      const res = await fetchLibraryCirculationByIdApi(loanId);
      if (seq !== loanPreviewSeq.current) return;
      const detail = res?.data || null;
      setSelectedLoanPreview(detail);
      if (detail) {
        const suggested = getSuggestedFineAmount(detail, fineType);
        setFineForm((prev) => ({
          ...prev,
          amount: suggested,
        }));
      }
    } catch {
      if (seq === loanPreviewSeq.current) setSelectedLoanPreview(null);
    } finally {
      if (seq === loanPreviewSeq.current) setLoadingLoanPreview(false);
    }
  }, []);

  const searchNoDuesCandidates = useCallback(
    async (query = '', overrides = {}) => {
      const seq = ++noDuesCandSeq.current;
      const targetType = overrides.targetType !== undefined ? overrides.targetType : noDuesType;
      const classId = overrides.classId !== undefined ? overrides.classId : noDuesClass?.id || '';
      const sectionId =
        overrides.sectionId !== undefined ? overrides.sectionId : noDuesSection?.id || '';
      if (!targetType || (targetType === 'STUDENT' && !classId)) {
        setNoDuesCandidateOptions([]);
        setNoDuesCandidateLoading(false);
        return;
      }
      try {
        setNoDuesCandidateLoading(true);
        const res = await searchLibraryNoDuesCandidatesApi({
          member_type: targetType,
          class_id: targetType === 'STUDENT' && classId ? classId : undefined,
          section_id: targetType === 'STUDENT' && sectionId ? sectionId : undefined,
          search: String(query || '').trim() || undefined,
          limit: 25,
        });
        if (seq !== noDuesCandSeq.current) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        setNoDuesCandidateOptions(
          rows.map((r) => {
            const extra = [
              r.identifier,
              r.class_name ? `Class ${r.class_name}${r.section_name ? `-${r.section_name}` : ''}` : '',
              r.library_card_no ? `Card: ${r.library_card_no}` : 'Not Enrolled',
            ]
              .filter(Boolean)
              .join(' | ');
            return {
              id: String(r.id),
              label: `${r.name || `#${r.id}`}${extra ? ` (${extra})` : ''}`,
              raw: r,
            };
          })
        );
      } catch (err) {
        if (seq === noDuesCandSeq.current) {
          setNoDuesCandidateOptions([]);
          toast.error(err?.message || 'Failed to search No-Dues candidates.');
        }
      } finally {
        if (seq === noDuesCandSeq.current) setNoDuesCandidateLoading(false);
      }
    },
    [noDuesType, noDuesClass, noDuesSection]
  );

  // Load ALL shelf-expected copies for the selected Audit Library (looping pages if >100)
  const loadAuditCopiesForLibrary = useCallback(async (libraryId) => {
    const seq = ++auditCopiesSeq.current;
    if (!libraryId) {
      setAuditShelfCopies([]);
      setAuditMissingIds([]);
      setAuditDamagedIds([]);
      return;
    }
    try {
      setAuditCopiesLoading(true);
      const collected = [];
      let page = 1;
      let totalPages = 1;
      const MAX_PAGES = 50; // up to 5,000 copies safely
      while (page <= totalPages && page <= MAX_PAGES) {
        const res = await fetchBookCopiesApi({
          library_id: libraryId,
          page,
          limit: 100,
        });
        if (seq !== auditCopiesSeq.current) return;
        const parsed = parsePaginatedResponse(res, page, 100);
        collected.push(...parsed.items);
        totalPages = parsed.pagination.totalPages || 1;
        page += 1;
      }
      if (seq !== auditCopiesSeq.current) return;
      // Match server createAudit: only shelf-expected copies (exclude ISSUED, WEEDED, LOST)
      const shelfExpected = collected.filter(
        (cp) =>
          Number(cp.status ?? 1) === 1 &&
          !['ISSUED', 'WEEDED', 'LOST'].includes(String(cp.availability_status || '').toUpperCase())
      );
      setAuditShelfCopies(shelfExpected);
      setAuditMissingIds([]);
      setAuditDamagedIds([]);
      setConfirmingAuditSubmit(false);
    } catch (err) {
      if (seq !== auditCopiesSeq.current) return;
      setAuditShelfCopies([]);
      toast.error(err?.message || 'Failed to load shelf copies for selected library.');
    } finally {
      if (seq === auditCopiesSeq.current) setAuditCopiesLoading(false);
    }
  }, []);

  // =========================================================
  // MEMOIZED OPTIONS
  // =========================================================
  const acqTypeOptions = useMemo(
    () => schemaOptions.acquisitionTypes.map((c) => ({ id: c, label: formatLabel(c) })),
    [schemaOptions.acquisitionTypes]
  );
  const acqStatusOptions = useMemo(
    () => schemaOptions.acquisitionStatuses.map((c) => ({ id: c, label: formatLabel(c) })),
    [schemaOptions.acquisitionStatuses]
  );
  const fineTypeOptions = useMemo(
    () => schemaOptions.fineTypes.map((c) => ({ id: c, label: formatLabel(c) })),
    [schemaOptions.fineTypes]
  );
  const fineStatusOptions = useMemo(
    () => schemaOptions.fineStatuses.map((c) => ({ id: c, label: formatLabel(c) })),
    [schemaOptions.fineStatuses]
  );
  const auditStatusOptions = useMemo(
    () => schemaOptions.auditStatuses.map((c) => ({ id: c, label: formatLabel(c) })),
    [schemaOptions.auditStatuses]
  );
  const memberTypeOptions = useMemo(
    () => schemaOptions.memberTypes.map((c) => ({ id: c, label: formatLabel(c) })),
    [schemaOptions.memberTypes]
  );
  const classOptions = useMemo(
    () =>
      noDuesClasses.map((c) => ({
        id: String(c.id),
        label: c.class_name || `Class #${c.id}`,
      })),
    [noDuesClasses]
  );
  const sectionOptions = useMemo(
    () =>
      noDuesSections.map((s) => ({
        id: String(s.id),
        label: s.section_name || `Section #${s.id}`,
      })),
    [noDuesSections]
  );

  // Live Acquisition Grand Total
  const acqGrandTotal = useMemo(() => {
    return acqForm.items.reduce((sum, item) => {
      const qty =
        acqForm.acq_status === 'PARTIALLY_RECEIVED' && Number(item.received_qty) > 0
          ? Number(item.received_qty)
          : Number(item.ordered_qty || 0);
      const price = Math.max(0, Number(item.unit_price || 0));
      const disc = Math.min(100, Math.max(0, Number(item.discount_pct || 0)));
      const lineTotal = qty * price * (1 - disc / 100);
      return sum + (Number.isFinite(lineTotal) ? lineTotal : 0);
    }, 0);
  }, [acqForm.items, acqForm.acq_status]);

  // Filtered shelf audit copies
  const filteredAuditCopies = useMemo(() => {
    const missingSet = new Set(auditMissingIds);
    const damagedSet = new Set(auditDamagedIds);
    const q = auditCopySearch.trim().toLowerCase();
    return auditShelfCopies.filter((cp) => {
      const id = Number(cp.id);
      if (auditCopyFilter === 'MISSING' && !missingSet.has(id)) return false;
      if (auditCopyFilter === 'DAMAGED' && !damagedSet.has(id)) return false;
      if (auditCopyFilter === 'PRESENT' && (missingSet.has(id) || damagedSet.has(id))) return false;
      if (!q) return true;
      return (
        String(cp.accession_no || '').toLowerCase().includes(q) ||
        String(cp.barcode_code || '').toLowerCase().includes(q) ||
        String(cp.book_title || '').toLowerCase().includes(q) ||
        String(cp.rack_code || '').toLowerCase().includes(q)
      );
    });
  }, [auditShelfCopies, auditMissingIds, auditDamagedIds, auditCopySearch, auditCopyFilter]);

  // =========================================================
  // HANDLERS
  // =========================================================
  const handleTabSelect = (key) => {
    if (!key) return;
    navigate(`/admin/library/${key}`);
  };

  const handleRefreshActiveTab = () => {
    if (activeTab === 'acquisitions') {
      loadAcquisitions();
      loadVendors();
    } else if (activeTab === 'fines') {
      loadFines();
    } else if (activeTab === 'no-dues') {
      loadNoDuesClasses();
      loadClearanceCertificates();
    } else if (activeTab === 'audits') {
      loadAudits();
    } else if (activeTab === 'reports') {
      loadOverview();
    }
  };

  // Acquisition Line Item helpers
  const updateAcqLine = (key, patch) => {
    setAcqForm((prev) => ({
      ...prev,
      items: prev.items.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }));
  };

  const addAcqLine = () => {
    lineKeyCounterRef.current += 1;
    setAcqForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyAcqLine(lineKeyCounterRef.current)],
    }));
  };

  const removeAcqLine = (key) => {
    setAcqForm((prev) => {
      if (prev.items.length <= 1) return prev;
      return { ...prev, items: prev.items.filter((row) => row.key !== key) };
    });
  };

  const handleCatalogBookCreated = useCallback(
    async (newBookOpt) => {
      if (newBookOpt?.id) {
        setBookPickerOptions((prev) => [
          newBookOpt,
          ...prev.filter((opt) => String(opt.id) !== String(newBookOpt.id)),
        ]);

        if (addBookTargetLineKey !== null) {
          setAcqForm((prev) => ({
            ...prev,
            items: prev.items.map((row) =>
              row.key === addBookTargetLineKey
                ? {
                    ...row,
                    selected_book: newBookOpt,
                    unit_price:
                      Number(row.unit_price || 0) === 0 && Number(newBookOpt.defaultPrice || 0) > 0
                        ? String(newBookOpt.defaultPrice)
                        : row.unit_price,
                  }
                : row
            ),
          }));
        }
      }

      setAddBookTargetLineKey(null);
      await searchBooks('');
      if (newBookOpt?.id) {
        setBookPickerOptions((prev) =>
          prev.some((opt) => String(opt.id) === String(newBookOpt.id))
            ? prev
            : [newBookOpt, ...prev]
        );
      }
    },
    [addBookTargetLineKey, searchBooks]
  );

  const handleCreateAcquisition = async (e) => {
    e.preventDefault();
    if (savingAcq || savingAcqRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before recording an acquisition.');
      return;
    }
    if (!acqForm.selected_library?.id) {
      toast.warning('Please select a receiving Campus Library.');
      return;
    }
    if (!acqForm.acq_type || !acqForm.acq_status) {
      toast.warning('Acquisition type and status are required.');
      return;
    }

    const mappedItems = [];
    for (let i = 0; i < acqForm.items.length; i++) {
      const row = acqForm.items[i];
      if (!row.selected_book?.id) {
        toast.warning(`Line #${i + 1}: Please select a catalog book.`);
        return;
      }
      const orderedQty = parseInt(row.ordered_qty, 10);
      if (!Number.isInteger(orderedQty) || orderedQty < 1 || orderedQty > 500) {
        toast.warning(`Line #${i + 1}: Ordered quantity must be between 1 and 500.`);
        return;
      }
      const receivedQty =
        acqForm.acq_status === 'RECEIVED'
          ? orderedQty
          : acqForm.acq_status === 'PARTIALLY_RECEIVED'
          ? parseInt(row.received_qty, 10)
          : 0;
      if (
        acqForm.acq_status === 'PARTIALLY_RECEIVED' &&
        (!Number.isInteger(receivedQty) || receivedQty < 0 || receivedQty > orderedQty)
      ) {
        toast.warning(
          `Line #${i + 1}: Received quantity must be between 0 and ${orderedQty}.`
        );
        return;
      }
      const unitPrice = Number(row.unit_price || 0);
      const discountPct = Number(row.discount_pct || 0);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        toast.warning(`Line #${i + 1}: Unit price cannot be negative.`);
        return;
      }
      if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100) {
        toast.warning(`Line #${i + 1}: Discount % must be between 0 and 100.`);
        return;
      }
      mappedItems.push({
        book_id: Number(row.selected_book.id),
        rack_shelf_id: row.selected_rack?.id ? Number(row.selected_rack.id) : null,
        ordered_qty: orderedQty,
        received_qty: receivedQty,
        unit_price: unitPrice,
        discount_pct: discountPct,
      });
    }

    try {
      savingAcqRef.current = true;
      setSavingAcq(true);
      const res = await createLibraryAcquisitionApi({
        library_id: Number(acqForm.selected_library.id),
        vendor_id: acqForm.selected_vendor?.id ? Number(acqForm.selected_vendor.id) : null,
        acq_type: acqForm.acq_type,
        acq_status: acqForm.acq_status,
        order_date: acqForm.order_date || getLocalTodayStr(),
        invoice_no: acqForm.invoice_no.trim() || null,
        donor_name: acqForm.donor_name.trim() || null,
        remarks: acqForm.remarks.trim() || null,
        items: mappedItems,
      });
      toast.success(res?.message || 'Acquisition batch recorded successfully.');
      setShowAcqForm(false);
      lineKeyCounterRef.current += 1;
      setAcqForm((prev) => ({
        ...prev,
        selected_vendor: null,
        order_date: getLocalTodayStr(),
        invoice_no: '',
        donor_name: '',
        remarks: '',
        items: [createEmptyAcqLine(lineKeyCounterRef.current)],
      }));
      await loadAcquisitions();
    } catch (err) {
      toast.error(err?.message || 'Failed to record acquisition batch.');
    } finally {
      savingAcqRef.current = false;
      setSavingAcq(false);
    }
  };

  const handleCreateVendor = async (e) => {
    e.preventDefault();
    if (savingVendor || savingVendorRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before adding a vendor.');
      return;
    }
    const vendorCode = vendorForm.vendor_code.trim().toUpperCase();
    const vendorName = vendorForm.vendor_name.trim();
    if (!vendorCode || !vendorName) {
      toast.warning('Vendor code and vendor name are required.');
      return;
    }

    try {
      savingVendorRef.current = true;
      setSavingVendor(true);
      await createLibraryVendorApi({
        vendor_code: vendorCode,
        vendor_name: vendorName,
        contact_person: vendorForm.contact_person.trim() || null,
        phone: vendorForm.phone.trim() || null,
        email: vendorForm.email.trim() || null,
        gst_no: vendorForm.gst_no.trim() || null,
        address: vendorForm.address.trim() || null,
        status: Number(vendorForm.status) === 2 ? 2 : 1,
      });
      toast.success('Vendor / Donor added successfully.');
      setVendorForm(EMPTY_VENDOR_FORM);
      setShowVendorForm(false);
      await loadVendors();
    } catch (err) {
      toast.error(err?.message || 'Failed to add vendor.');
    } finally {
      savingVendorRef.current = false;
      setSavingVendor(false);
    }
  };

  const handleCreateFine = async (e) => {
    e.preventDefault();
    if (savingFine || savingFineRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before assessing a manual fine.');
      return;
    }
    if (!fineForm.selected_member?.id) {
      toast.warning('Please select a library member.');
      return;
    }
    const amt = Number(fineForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.warning('Fine amount must be greater than zero.');
      return;
    }

    try {
      savingFineRef.current = true;
      setSavingFine(true);
      await createLibraryFineApi({
        member_id: Number(fineForm.selected_member.id),
        circulation_id: fineForm.selected_loan?.id ? Number(fineForm.selected_loan.id) : null,
        fine_type: fineForm.fine_type,
        amount: amt,
        due_date: fineForm.due_date || getLocalTodayStr(),
        remarks: fineForm.remarks.trim() || null,
      });
      toast.success('Manual fine assessed successfully.');
      setShowFineForm(false);
      setFineForm((prev) => ({
        ...prev,
        selected_member: null,
        selected_loan: null,
        amount: '',
        due_date: getLocalTodayStr(),
        remarks: '',
      }));
      setMemberLoanOptions([]);
      setSelectedLoanPreview(null);
      await loadFines();
    } catch (err) {
      toast.error(err?.message || 'Failed to assess manual fine.');
    } finally {
      savingFineRef.current = false;
      setSavingFine(false);
    }
  };

  const handleNoDuesClassChange = async (sel) => {
    const picked = sel[0] || null;
    const seq = ++noDuesSectionsSeq.current;
    setNoDuesClass(picked);
    setNoDuesSection(null);
    setNoDuesCandidate(null);
    setNoDuesResult(null);
    setNoDuesSections([]);
    if (picked?.id) {
      try {
        const res = await fetchSectionsApi({ class_id: picked.id, activeOnly: true });
        if (seq !== noDuesSectionsSeq.current) return;
        const data = res?.data;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.sections)
          ? data.sections
          : [];
        setNoDuesSections(list);
      } catch {
        if (seq !== noDuesSectionsSeq.current) return;
        setNoDuesSections([]);
      }
      if (seq !== noDuesSectionsSeq.current) return;
      searchNoDuesCandidates('', { classId: picked.id, sectionId: '' });
    } else {
      setNoDuesCandidateOptions([]);
    }
  };

  const handleCheckNoDues = async (e) => {
    e.preventDefault();
    if (!noDuesCandidate?.id) {
      toast.warning('Please select a student, teacher, or staff member to verify.');
      return;
    }
    const seq = ++noDuesCheckSeq.current;
    try {
      setCheckingNoDues(true);
      const res = await checkLibraryNoDuesApi({
        member_type: noDuesType,
        member_ref_id: Number(noDuesCandidate.id),
      });
      if (seq !== noDuesCheckSeq.current) return;
      setNoDuesResult({
        ...(res?.data || {}),
        candidateLabel: noDuesCandidate.label,
        targetType: noDuesType,
      });
      setCertReason('');
      setCertRemarks('');
    } catch (err) {
      if (seq !== noDuesCheckSeq.current) return;
      setNoDuesResult(null);
      toast.error(err?.message || 'Failed to check Library No-Dues clearance.');
    } finally {
      if (seq === noDuesCheckSeq.current) setCheckingNoDues(false);
    }
  };

  const handleIssueClearanceCertificate = async (e) => {
    e.preventDefault();
    if (issuingCert || issuingCertRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before issuing a clearance certificate.');
      return;
    }
    if (!noDuesResult?.isCleared) {
      toast.warning('Clearance certificate can only be issued when there are no pending library dues.');
      return;
    }
    const trimmedReason = certReason.trim();
    if (!trimmedReason) {
      toast.warning('Please enter a clearance reason.');
      return;
    }

    const memberType = noDuesResult.memberType || noDuesResult.targetType || noDuesType;
    const memberRefId = Number(noDuesResult.memberRefId || noDuesCandidate?.id);

    try {
      issuingCertRef.current = true;
      setIssuingCert(true);
      const res = await issueLibraryClearanceCertificateApi({
        member_type: memberType,
        member_ref_id: memberRefId,
        clearance_reason: trimmedReason,
        remarks: certRemarks.trim() || null,
      });
      const issuedNo = res?.data?.certificate_no || '';
      toast.success(
        issuedNo
          ? `Clearance Certificate ${issuedNo} issued successfully.`
          : res?.message || 'Clearance certificate issued successfully.'
      );
      setCertReason('');
      setCertRemarks('');

      // Refresh both verified person result (to show newly issued certificate) & register table
      const refreshSeq = ++noDuesCheckSeq.current;
      const [refreshed] = await Promise.all([
        checkLibraryNoDuesApi({
          member_type: memberType,
          member_ref_id: memberRefId,
        }).catch(() => null),
        loadClearanceCertificates(),
      ]);
      if (refreshed?.data && refreshSeq === noDuesCheckSeq.current) {
        setNoDuesResult((prev) => ({
          ...(refreshed.data || {}),
          candidateLabel: prev?.candidateLabel || noDuesCandidate?.label || '',
          targetType: memberType,
        }));
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to issue clearance certificate.');
    } finally {
      issuingCertRef.current = false;
      setIssuingCert(false);
    }
  };

  const handleViewClearancePdf = async (cert, copyType = 'ALL') => {
    if (!cert?.id) return;
    const key = `${cert.id}-${copyType}`;
    if (viewingCertKey === key) return;
    try {
      setViewingCertKey(key);
      const rawData = await fetchLibraryClearanceCertificatePdfApi(cert.id, copyType);
      const pdfBlob = new Blob([rawData], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(pdfBlob);
      const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const safeNo = String(cert.certificate_no || `LCC-${cert.id}`).replace(/[^A-Za-z0-9_-]/g, '_');
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${safeNo}_${copyType}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      let msg = err?.message || 'Failed to load clearance certificate PDF.';
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) msg = parsed.message;
        } catch {
          // keep default msg
        }
      }
      toast.error(msg);
    } finally {
      setViewingCertKey('');
    }
  };

  const setCopyAuditState = (copyId, status) => {
    const id = Number(copyId);
    setConfirmingAuditSubmit(false);
    if (status === 'MISSING') {
      setAuditMissingIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setAuditDamagedIds((prev) => prev.filter((x) => x !== id));
    } else if (status === 'DAMAGED') {
      setAuditDamagedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setAuditMissingIds((prev) => prev.filter((x) => x !== id));
    } else {
      setAuditMissingIds((prev) => prev.filter((x) => x !== id));
      setAuditDamagedIds((prev) => prev.filter((x) => x !== id));
    }
  };

  const handleConfirmAuditSubmit = async () => {
    if (submittingAudit || submittingAuditRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before running a stock audit.');
      return;
    }
    if (!auditLibrary?.id) {
      toast.warning('Please select a Campus Library to audit.');
      return;
    }

    try {
      submittingAuditRef.current = true;
      setSubmittingAudit(true);
      const res = await createLibraryAuditApi({
        library_id: Number(auditLibrary.id),
        audit_date: auditDate || getLocalTodayStr(),
        missing_copy_ids: auditMissingIds,
        damaged_copy_ids: auditDamagedIds,
        remarks: auditRemarks.trim() || null,
      });
      toast.success(
        `Stock audit completed (${res?.data?.audit_no || 'Saved'}). Missing: ${
          res?.data?.total_missing ?? auditMissingIds.length
        }.`
      );
      setShowAuditForm(false);
      setConfirmingAuditSubmit(false);
      setAuditLibrary(null);
      setAuditShelfCopies([]);
      setAuditMissingIds([]);
      setAuditDamagedIds([]);
      setAuditRemarks('');
      setAuditCopySearch('');
      setAuditCopyFilter('ALL');
      await loadAudits();
    } catch (err) {
      toast.error(err?.message || 'Failed to finalize stock verification audit.');
    } finally {
      submittingAuditRef.current = false;
      setSubmittingAudit(false);
    }
  };

  const isRefreshing =
    (activeTab === 'acquisitions' && (acqLoading || vendorLoading)) ||
    (activeTab === 'fines' && fineLoading) ||
    (activeTab === 'no-dues' && certLoading) ||
    (activeTab === 'audits' && auditLoading) ||
    (activeTab === 'reports' && overviewLoading);

  const missingSet = useMemo(() => new Set(auditMissingIds), [auditMissingIds]);
  const damagedSet = useMemo(() => new Set(auditDamagedIds), [auditDamagedIds]);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-0 fw-bold">
            Library Acquisitions, Fines, No-Dues &amp; Shelf Audits
          </h3>
          <div className="text-muted">
            Manage book procurements, vendors, overdue/manual fines, TC clearance, stock audits,
            and overview reports.
          </div>
        </Col>
        <Col xs="auto">
          <Button
            variant="outline-primary"
            onClick={handleRefreshActiveTab}
            disabled={isRefreshing}
          >
            {isRefreshing ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      {isAllBranchesView && (
        <Alert variant="warning" className="mb-3 d-flex align-items-start gap-2">
          <i className="ti ti-alert-triangle"></i>
          <div>
            <strong>All Branches View:</strong> You are viewing consolidated records across all
            branches. Select a specific campus branch from the header selector to record new
            acquisitions, vendors, fines, or shelf audits.
          </div>
        </Alert>
      )}

      <Tabs activeKey={activeTab} onSelect={handleTabSelect} className="mb-4">
        {/* ========================================================= */}
        {/* TAB 1: ACQUISITIONS & VENDORS                             */}
        {/* ========================================================= */}
        {canViewAcquisitions && (
          <Tab eventKey="acquisitions" title="Acquisitions & Vendors">
            {/* Action Bar */}
            {canAddAcquisitions && (
              <Stack direction="horizontal" gap={2} className="mb-3 flex-wrap">
                <Button
                  variant={showAcqForm ? 'secondary' : 'primary'}
                  disabled={isAllBranchesView}
                  onClick={() => {
                    setShowVendorForm(false);
                    if (!showAcqForm) {
                      searchLibraries('');
                      searchVendors('');
                      searchBooks('');
                    }
                    setShowAcqForm((prev) => !prev);
                  }}
                >
                  {showAcqForm ? 'Close Acquisition Form' : 'Record Acquisition Batch'}
                </Button>
                <Button
                  variant={showVendorForm ? 'secondary' : 'outline-primary'}
                  disabled={isAllBranchesView}
                  onClick={() => {
                    setShowAcqForm(false);
                    setShowVendorForm((prev) => !prev);
                  }}
                >
                  {showVendorForm ? 'Close Vendor Form' : 'Add Vendor / Donor'}
                </Button>
              </Stack>
            )}

            {/* Inline Create Acquisition Form Card */}
            {showAcqForm && canAddAcquisitions && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Record Acquisition &amp; Auto-Accession Copies
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreateAcquisition}>
                    <Row className="g-3 mb-3">
                      <Col md={4}>
                        <Form.Group controlId="acqLibrary">
                          <Form.Label className="fw-semibold">
                            Receiving Campus Library <span className="text-danger">*</span>
                          </Form.Label>
                          <AsyncTypeahead
                            id="acq-receiving-library"
                            clearButton
                            positionFixed
                            flip
                            useCache={false}
                            minLength={0}
                            delay={300}
                            disabled={savingAcq}
                            filterBy={() => true}
                            isLoading={libraryPickerLoading}
                            options={libraryPickerOptions}
                            selected={acqForm.selected_library ? [acqForm.selected_library] : []}
                            onSearch={searchLibraries}
                            onInputChange={(text) => {
                              if (!text.trim()) searchLibraries('');
                            }}
                            onFocus={() => {
                              if (libraryPickerOptions.length === 0) searchLibraries('');
                            }}
                            placeholder="Search & select campus library..."
                            onChange={(sel) => {
                              const picked = sel[0] || null;
                              setAcqForm((prev) => ({
                                ...prev,
                                selected_library: picked,
                                items: prev.items.map((it) => ({ ...it, selected_rack: null })),
                              }));
                              searchRacksForLibrary(picked?.id || '', '');
                            }}
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="acqType">
                          <Form.Label className="fw-semibold">
                            Acquisition Type <span className="text-danger">*</span>
                          </Form.Label>
                          <Typeahead
                            id="acq-type-select"
                            positionFixed
                            flip
                            filterBy={filterTypeaheadOptions}
                            disabled={savingAcq}
                            options={acqTypeOptions}
                            selected={acqTypeOptions.filter((o) => o.id === acqForm.acq_type)}
                            placeholder="Select acquisition type..."
                            onChange={(sel) =>
                              setAcqForm((prev) => ({ ...prev, acq_type: sel[0]?.id || '' }))
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="acqStatus">
                          <Form.Label className="fw-semibold">
                            Batch Status <span className="text-danger">*</span>
                          </Form.Label>
                          <Typeahead
                            id="acq-status-select"
                            positionFixed
                            flip
                            filterBy={filterTypeaheadOptions}
                            disabled={savingAcq}
                            options={acqStatusOptions}
                            selected={acqStatusOptions.filter((o) => o.id === acqForm.acq_status)}
                            placeholder="Select status..."
                            onChange={(sel) =>
                              setAcqForm((prev) => ({ ...prev, acq_status: sel[0]?.id || '' }))
                            }
                          />
                          <Form.Text className="text-muted">
                            Physical copies are auto-accessioned when status is{' '}
                            <strong>Received</strong> or <strong>Partially Received</strong>.
                          </Form.Text>
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="acqVendor">
                          <Form.Label className="fw-semibold">Vendor / Supplier</Form.Label>
                          <AsyncTypeahead
                            id="acq-vendor-picker"
                            clearButton
                            positionFixed
                            flip
                            useCache={false}
                            minLength={0}
                            delay={300}
                            disabled={savingAcq}
                            filterBy={() => true}
                            isLoading={vendorPickerLoading}
                            options={vendorPickerOptions}
                            selected={acqForm.selected_vendor ? [acqForm.selected_vendor] : []}
                            onSearch={searchVendors}
                            onInputChange={(text) => {
                              if (!text.trim()) searchVendors('');
                            }}
                            onFocus={() => {
                              if (vendorPickerOptions.length === 0) searchVendors('');
                            }}
                            placeholder="Search active vendor (optional)..."
                            onChange={(sel) =>
                              setAcqForm((prev) => ({ ...prev, selected_vendor: sel[0] || null }))
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={3}>
                        <Form.Group controlId="acqOrderDate">
                          <Form.Label className="fw-semibold">Order / Received Date</Form.Label>
                          <Form.Control
                            type="date"
                            disabled={savingAcq}
                            value={acqForm.order_date}
                            onChange={(e) =>
                              setAcqForm({ ...acqForm, order_date: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId="acqInvoiceNo">
                          <Form.Label className="fw-semibold">Invoice / Bill No.</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={80}
                            placeholder="Optional"
                            disabled={savingAcq}
                            value={acqForm.invoice_no}
                            onChange={(e) =>
                              setAcqForm({ ...acqForm, invoice_no: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={3}>
                        <Form.Group controlId="acqDonorName">
                          <Form.Label className="fw-semibold">Donor Name (if Donation)</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={150}
                            placeholder="Optional"
                            disabled={savingAcq}
                            value={acqForm.donor_name}
                            onChange={(e) =>
                              setAcqForm({ ...acqForm, donor_name: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    {/* Line Items List (pure Bootstrap bordered rows - no table-responsive clipping) */}
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <h6 className="mb-0 fw-bold">Acquired Book Items</h6>
                      <Button
                        variant="outline-primary"
                        size="sm"
                        type="button"
                        disabled={savingAcq}
                        onClick={addAcqLine}
                      >
                        Add Book Row
                      </Button>
                    </div>

                    <div className="mb-3">
                      {acqForm.items.map((item, idx) => {
                        const qty =
                          acqForm.acq_status === 'PARTIALLY_RECEIVED' &&
                          Number(item.received_qty) > 0
                            ? Number(item.received_qty)
                            : Number(item.ordered_qty || 0);
                        const price = Math.max(0, Number(item.unit_price || 0));
                        const disc = Math.min(100, Math.max(0, Number(item.discount_pct || 0)));
                        const lineTotal = qty * price * (1 - disc / 100);

                        return (
                          <div key={item.key} className="border rounded p-3 mb-2 bg-light">
                            <div className="d-flex align-items-center justify-content-between mb-2">
                              <span className="fw-semibold text-muted small">
                                Book Item #{idx + 1}
                              </span>
                              <div className="d-flex align-items-center gap-3">
                                <span className="small text-muted">
                                  Line Total:{' '}
                                  <strong className="text-dark">
                                    {formatCurrency(Number.isFinite(lineTotal) ? lineTotal : 0)}
                                  </strong>
                                </span>
                                <Button
                                  variant="outline-danger"
                                  size="sm"
                                  type="button"
                                  title="Remove Row"
                                  disabled={savingAcq || acqForm.items.length <= 1}
                                  onClick={() => removeAcqLine(item.key)}
                                >
                                  <i className="ti ti-trash"></i>
                                </Button>
                              </div>
                            </div>

                            <Row className="g-2 align-items-end">
                              <Col md={6}>
                                <Form.Group controlId={`acqBookGroup-${item.key}`}>
                                  <Form.Label className="small fw-semibold mb-1">
                                    Book Title <span className="text-danger">*</span>
                                  </Form.Label>
                                  <InputGroup>
                                    <AsyncTypeahead
                                      id={`acq-book-${item.key}`}
                                      clearButton
                                      positionFixed
                                      flip
                                      useCache={false}
                                      minLength={0}
                                      delay={300}
                                      disabled={savingAcq}
                                      filterBy={() => true}
                                      isLoading={bookPickerLoading}
                                      options={bookPickerOptions}
                                      selected={item.selected_book ? [item.selected_book] : []}
                                      onSearch={searchBooks}
                                      onInputChange={(text) => {
                                        if (!text.trim()) searchBooks('');
                                      }}
                                      onFocus={() => {
                                        if (bookPickerOptions.length === 0) searchBooks('');
                                      }}
                                      placeholder="Search catalog book..."
                                      onChange={(sel) => {
                                        const picked = sel[0] || null;
                                        updateAcqLine(item.key, {
                                          selected_book: picked,
                                          unit_price:
                                            picked && Number(item.unit_price || 0) === 0
                                              ? String(picked.defaultPrice || 0)
                                              : item.unit_price,
                                        });
                                      }}
                                    />
                                    {canAddCatalogBook && (
                                      <Button
                                        variant="outline-primary"
                                        type="button"
                                        title="Add New Book to Catalog"
                                        aria-label="Add New Book to Catalog"
                                        disabled={savingAcq || isAllBranchesView}
                                        onClick={() => {
                                          setAddBookTargetLineKey(item.key);
                                          setShowAddBookModal(true);
                                        }}
                                      >
                                        <i className="ti ti-plus"></i>
                                      </Button>
                                    )}
                                  </InputGroup>
                                </Form.Group>
                              </Col>

                              <Col md={6}>
                                <Form.Group controlId={`acqRackGroup-${item.key}`}>
                                  <Form.Label className="small fw-semibold mb-1">
                                    Rack / Shelf (Optional)
                                  </Form.Label>
                                  <AsyncTypeahead
                                    id={`acq-rack-${item.key}`}
                                    clearButton
                                    positionFixed
                                    flip
                                    useCache={false}
                                    minLength={0}
                                    delay={300}
                                    disabled={savingAcq || !acqForm.selected_library?.id}
                                    filterBy={() => true}
                                    isLoading={rackPickerLoading}
                                    options={rackPickerOptions}
                                    selected={item.selected_rack ? [item.selected_rack] : []}
                                    onSearch={(q) =>
                                      searchRacksForLibrary(acqForm.selected_library?.id, q)
                                    }
                                    onFocus={() => {
                                      if (
                                        acqForm.selected_library?.id &&
                                        rackPickerOptions.length === 0
                                      ) {
                                        searchRacksForLibrary(acqForm.selected_library.id, '');
                                      }
                                    }}
                                    placeholder={
                                      acqForm.selected_library?.id
                                        ? 'Optional shelf...'
                                        : 'Select library first'
                                    }
                                    onChange={(sel) =>
                                      updateAcqLine(item.key, { selected_rack: sel[0] || null })
                                    }
                                  />
                                </Form.Group>
                              </Col>

                              <Col sm={6} md={acqForm.acq_status === 'PARTIALLY_RECEIVED' ? 3 : 4}>
                                <Form.Group controlId={`acqQty-${item.key}`}>
                                  <Form.Label className="small fw-semibold mb-1">
                                    Order Qty
                                  </Form.Label>
                                  <Form.Control
                                    type="number"
                                    min={1}
                                    max={500}
                                    required
                                    disabled={savingAcq}
                                    value={item.ordered_qty}
                                    onChange={(e) =>
                                      updateAcqLine(item.key, { ordered_qty: e.target.value })
                                    }
                                  />
                                </Form.Group>
                              </Col>

                              {acqForm.acq_status === 'PARTIALLY_RECEIVED' && (
                                <Col sm={6} md={3}>
                                  <Form.Group controlId={`acqRecdQty-${item.key}`}>
                                    <Form.Label className="small fw-semibold mb-1">
                                      Recd. Qty
                                    </Form.Label>
                                    <Form.Control
                                      type="number"
                                      min={0}
                                      max={Number(item.ordered_qty || 500)}
                                      required
                                      disabled={savingAcq}
                                      value={item.received_qty}
                                      onChange={(e) =>
                                        updateAcqLine(item.key, { received_qty: e.target.value })
                                      }
                                    />
                                  </Form.Group>
                                </Col>
                              )}

                              <Col sm={6} md={acqForm.acq_status === 'PARTIALLY_RECEIVED' ? 3 : 4}>
                                <Form.Group controlId={`acqUnitPrice-${item.key}`}>
                                  <Form.Label className="small fw-semibold mb-1">
                                    Unit Price (₹)
                                  </Form.Label>
                                  <Form.Control
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    disabled={savingAcq}
                                    value={item.unit_price}
                                    onChange={(e) =>
                                      updateAcqLine(item.key, { unit_price: e.target.value })
                                    }
                                  />
                                </Form.Group>
                              </Col>

                              <Col sm={6} md={acqForm.acq_status === 'PARTIALLY_RECEIVED' ? 3 : 4}>
                                <Form.Group controlId={`acqDiscount-${item.key}`}>
                                  <Form.Label className="small fw-semibold mb-1">
                                    Disc. (%)
                                  </Form.Label>
                                  <Form.Control
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.01"
                                    disabled={savingAcq}
                                    value={item.discount_pct}
                                    onChange={(e) =>
                                      updateAcqLine(item.key, { discount_pct: e.target.value })
                                    }
                                  />
                                </Form.Group>
                              </Col>
                            </Row>
                          </div>
                        );
                      })}
                    </div>

                    <Row className="g-3 align-items-end">
                      <Col md={7}>
                        <Form.Group controlId="acqRemarks">
                          <Form.Label className="fw-semibold">Remarks (Optional)</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={500}
                            placeholder="Procurement or donation remarks..."
                            disabled={savingAcq}
                            value={acqForm.remarks}
                            onChange={(e) => setAcqForm({ ...acqForm, remarks: e.target.value })}
                          />
                        </Form.Group>
                      </Col>
                      <Col md={5} className="d-flex align-items-center justify-content-md-end gap-3 flex-wrap">
                        <div className="text-end">
                          <div className="text-muted small">Grand Total</div>
                          <h5 className="mb-0 fw-bold text-primary">
                            {formatCurrency(acqGrandTotal)}
                          </h5>
                        </div>
                        <Button
                          variant="outline-secondary"
                          type="button"
                          disabled={savingAcq}
                          onClick={() => setShowAcqForm(false)}
                        >
                          Cancel
                        </Button>
                        <Button variant="primary" type="submit" disabled={savingAcq}>
                          {savingAcq && <Spinner animation="border" size="sm" className="me-2" />}
                          Save Acquisition Batch
                        </Button>
                      </Col>
                    </Row>
                  </Form>
                </Card.Body>
              </Card>
            )}

            {/* Inline Add Vendor Form Card */}
            {showVendorForm && canAddAcquisitions && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Add Book Vendor / Donor
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreateVendor}>
                    <Row className="g-3">
                      <Col md={3}>
                        <Form.Group controlId="newVendorCode">
                          <Form.Label className="fw-semibold">
                            Vendor Code <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={50}
                            required
                            placeholder="e.g. VEN-001"
                            disabled={savingVendor}
                            value={vendorForm.vendor_code}
                            onChange={(e) =>
                              setVendorForm({
                                ...vendorForm,
                                vendor_code: e.target.value.toUpperCase(),
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={5}>
                        <Form.Group controlId="newVendorName">
                          <Form.Label className="fw-semibold">
                            Vendor / Donor Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={200}
                            required
                            placeholder="e.g. Oxford Academic Distributors"
                            disabled={savingVendor}
                            value={vendorForm.vendor_name}
                            onChange={(e) =>
                              setVendorForm({ ...vendorForm, vendor_name: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId="newVendorGst">
                          <Form.Label className="fw-semibold">GST / Tax No.</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={50}
                            disabled={savingVendor}
                            value={vendorForm.gst_no}
                            onChange={(e) =>
                              setVendorForm({ ...vendorForm, gst_no: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId="newVendorStatus">
                          <Form.Label className="fw-semibold">Status</Form.Label>
                          <Form.Select
                            disabled={savingVendor}
                            value={vendorForm.status}
                            onChange={(e) =>
                              setVendorForm({ ...vendorForm, status: e.target.value })
                            }
                          >
                            <option value="1">Active</option>
                            <option value="2">Inactive</option>
                          </Form.Select>
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="newVendorContact">
                          <Form.Label className="fw-semibold">Contact Person</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={150}
                            disabled={savingVendor}
                            value={vendorForm.contact_person}
                            onChange={(e) =>
                              setVendorForm({ ...vendorForm, contact_person: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="newVendorPhone">
                          <Form.Label className="fw-semibold">Phone</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={50}
                            disabled={savingVendor}
                            value={vendorForm.phone}
                            onChange={(e) =>
                              setVendorForm({ ...vendorForm, phone: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="newVendorEmail">
                          <Form.Label className="fw-semibold">Email</Form.Label>
                          <Form.Control
                            type="email"
                            maxLength={150}
                            disabled={savingVendor}
                            value={vendorForm.email}
                            onChange={(e) =>
                              setVendorForm({ ...vendorForm, email: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={8}>
                        <Form.Group controlId="newVendorAddress">
                          <Form.Label className="fw-semibold">Address</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={500}
                            disabled={savingVendor}
                            value={vendorForm.address}
                            onChange={(e) =>
                              setVendorForm({ ...vendorForm, address: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4} className="d-flex justify-content-end align-items-end gap-2">
                        <Button
                          variant="outline-secondary"
                          type="button"
                          disabled={savingVendor}
                          onClick={() => setShowVendorForm(false)}
                        >
                          Cancel
                        </Button>
                        <Button variant="primary" type="submit" disabled={savingVendor}>
                          {savingVendor && <Spinner animation="border" size="sm" className="me-2" />}
                          Save Vendor
                        </Button>
                      </Col>
                    </Row>
                  </Form>
                </Card.Body>
              </Card>
            )}

            {/* Acquisition History Table Card */}
            {acqError && (
              <Alert variant="danger">
                <i className="ti ti-alert-circle me-2"></i>
                {acqError}
              </Alert>
            )}
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col xs="auto">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Acquisition Batches
                    </Card.Title>
                  </Col>
                  <Col lg={8}>
                    <Row className="g-2 justify-content-end">
                      <Col sm={3}>
                        <Typeahead
                          id="acq-filter-type"
                          clearButton
                          positionFixed
                          flip
                          filterBy={filterTypeaheadOptions}
                          options={acqTypeOptions}
                          selected={acqTypeFilter ? [acqTypeFilter] : []}
                          placeholder="All types..."
                          onChange={(sel) => {
                            setAcqTypeFilter(sel[0] || null);
                            setAcqPage(1);
                          }}
                        />
                      </Col>
                      <Col sm={3}>
                        <Typeahead
                          id="acq-filter-status"
                          clearButton
                          positionFixed
                          flip
                          filterBy={filterTypeaheadOptions}
                          options={acqStatusOptions}
                          selected={acqStatusFilter ? [acqStatusFilter] : []}
                          placeholder="All statuses..."
                          onChange={(sel) => {
                            setAcqStatusFilter(sel[0] || null);
                            setAcqPage(1);
                          }}
                        />
                      </Col>
                      <Col sm={6}>
                        <InputGroup>
                          <InputGroup.Text>
                            <i className="ti ti-search"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="text"
                            placeholder="Search batch no., invoice, vendor, library..."
                            value={acqSearchInput}
                            onChange={(e) => setAcqSearchInput(e.target.value)}
                          />
                          {acqSearchInput && (
                            <Button
                              variant="outline-secondary"
                              title="Clear search"
                              onClick={() => setAcqSearchInput('')}
                            >
                              <i className="ti ti-x"></i>
                            </Button>
                          )}
                        </InputGroup>
                      </Col>
                    </Row>
                  </Col>
                </Row>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Batch No.</th>
                      <th>Library</th>
                      <th>Type &amp; Vendor / Donor</th>
                      <th>Order Date</th>
                      <th className="text-center">Items / Copies</th>
                      <th className="text-end">Total Amount</th>
                      <th className="text-center">Status</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {acqLoading && acquisitions.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center py-4 text-muted">
                          <Spinner animation="border" size="sm" className="me-2" />
                          Loading acquisition batches...
                        </td>
                      </tr>
                    ) : acquisitions.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center py-4 text-muted">
                          No acquisition batches found.
                        </td>
                      </tr>
                    ) : (
                      acquisitions.map((a, idx) => {
                        const rowNum = (acqPagination.page - 1) * acqPagination.limit + idx + 1;
                        return (
                          <tr key={a.id}>
                            <td>{rowNum}</td>
                            <td>
                              <Link
                                to={`/admin/library/details/acquisition/${encodeParam(a.id)}`}
                                className="fw-semibold text-decoration-none"
                              >
                                {a.acq_number || a.accession_batch_no}
                              </Link>
                              {a.invoice_no && (
                                <small className="text-muted d-block">Inv: {a.invoice_no}</small>
                              )}
                            </td>
                            <td>
                              <div className="fw-semibold">{a.library_name || '-'}</div>
                              {a.branch_name && (
                                <small className="text-muted">{a.branch_name}</small>
                              )}
                            </td>
                            <td>
                              <Badge bg="light" text="dark" className="border me-1">
                                {formatLabel(a.acq_type || a.acquisition_type)}
                              </Badge>
                              <div className="small text-muted mt-1">
                                {a.vendor_name || a.donor_name || '-'}
                              </div>
                            </td>
                            <td>{formatDate(a.order_date)}</td>
                            <td className="text-center">
                              <Badge bg="secondary" className="me-1">
                                {Array.isArray(a.items) ? a.items.length : 0} Titles
                              </Badge>
                              <Badge bg="success">
                                {a.generated_copies_count ?? 0} Copies
                              </Badge>
                            </td>
                            <td className="text-end fw-semibold">
                              {formatCurrency(a.total_amount)}
                            </td>
                            <td className="text-center">
                              <Badge bg={getAcqStatusVariant(a.acq_status)}>
                                {formatLabel(a.acq_status)}
                              </Badge>
                            </td>
                            <td className="text-end">
                              <Button
                                variant="outline-primary"
                                title="View Acquisition Details"
                                onClick={() =>
                                  navigate(
                                    `/admin/library/details/acquisition/${encodeParam(a.id)}`
                                  )
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </Card.Body>
              <ServerPaginationFooter
                pagination={acqPagination}
                loading={acqLoading}
                onPageChange={setAcqPage}
                onLimitChange={(sz) => {
                  setAcqLimit(sz);
                  setAcqPage(1);
                }}
                label="acquisition batches"
              />
            </Card>

            {/* Vendors & Donors Table Card */}
            {vendorError && (
              <Alert variant="danger">
                <i className="ti ti-alert-circle me-2"></i>
                {vendorError}
              </Alert>
            )}
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col xs="auto">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Vendors &amp; Donors Directory
                    </Card.Title>
                  </Col>
                  <Col md={7} lg={6}>
                    <Row className="g-2 justify-content-end">
                      <Col sm={4}>
                        <Form.Select
                          value={vendorStatusFilter}
                          aria-label="Filter vendors by status"
                          onChange={(e) => {
                            setVendorStatusFilter(e.target.value);
                            setVendorPage(1);
                          }}
                        >
                          <option value="">All Statuses</option>
                          <option value="1">Active</option>
                          <option value="2">Inactive</option>
                        </Form.Select>
                      </Col>
                      <Col sm={8}>
                        <InputGroup>
                          <InputGroup.Text>
                            <i className="ti ti-search"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="text"
                            placeholder="Search vendor code, name, contact, GST..."
                            value={vendorSearchInput}
                            onChange={(e) => setVendorSearchInput(e.target.value)}
                          />
                          {vendorSearchInput && (
                            <Button
                              variant="outline-secondary"
                              title="Clear search"
                              onClick={() => setVendorSearchInput('')}
                            >
                              <i className="ti ti-x"></i>
                            </Button>
                          )}
                        </InputGroup>
                      </Col>
                    </Row>
                  </Col>
                </Row>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Vendor Code</th>
                      <th>Vendor Name</th>
                      <th>Contact</th>
                      <th>GST / Tax No.</th>
                      <th className="text-center">Batches</th>
                      <th className="text-center">Status</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendorLoading && vendors.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-4 text-muted">
                          <Spinner animation="border" size="sm" className="me-2" />
                          Loading vendors...
                        </td>
                      </tr>
                    ) : vendors.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-4 text-muted">
                          No vendors or donors found.
                        </td>
                      </tr>
                    ) : (
                      vendors.map((v, idx) => {
                        const rowNum =
                          (vendorPagination.page - 1) * vendorPagination.limit + idx + 1;
                        const isActive = Number(v.status) === 1;
                        return (
                          <tr key={v.id}>
                            <td>{rowNum}</td>
                            <td className="fw-bold">{v.vendor_code}</td>
                            <td>
                              <Link
                                to={`/admin/library/details/vendor/${encodeParam(v.id)}`}
                                className="fw-semibold text-decoration-none"
                              >
                                {v.vendor_name}
                              </Link>
                              {v.branch_name && (
                                <small className="text-muted d-block">{v.branch_name}</small>
                              )}
                            </td>
                            <td>
                              <div>{v.contact_person || '-'}</div>
                              <small className="text-muted">
                                {[v.phone, v.email].filter(Boolean).join(' • ')}
                              </small>
                            </td>
                            <td>{v.gst_no || v.gst_tax_no || '-'}</td>
                            <td className="text-center">
                              <Badge bg="light" text="dark" className="border">
                                {v.acquisitions_count ?? 0}
                              </Badge>
                            </td>
                            <td className="text-center">
                              <Badge bg={isActive ? 'success' : 'secondary'}>
                                {isActive ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            <td className="text-end">
                              <Button
                                variant="outline-primary"
                                title="View / Edit Vendor"
                                onClick={() =>
                                  navigate(`/admin/library/details/vendor/${encodeParam(v.id)}`)
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </Card.Body>
              <ServerPaginationFooter
                pagination={vendorPagination}
                loading={vendorLoading}
                onPageChange={setVendorPage}
                onLimitChange={(sz) => {
                  setVendorLimit(sz);
                  setVendorPage(1);
                }}
                label="vendors"
              />
            </Card>
          </Tab>
        )}

        {/* ========================================================= */}
        {/* TAB 2: FINES                                              */}
        {/* ========================================================= */}
        {canViewFines && (
          <Tab eventKey="fines" title="Fines">
            {/* Assess Manual Fine Button */}
            {canAddFine && (
              <div className="mb-3">
                <Button
                  variant={showFineForm ? 'secondary' : 'primary'}
                  disabled={isAllBranchesView}
                  onClick={() => {
                    if (!showFineForm) searchMembers('');
                    setShowFineForm((prev) => !prev);
                  }}
                >
                  {showFineForm ? 'Close Manual Fine Form' : 'Assess Manual Fine'}
                </Button>
              </div>
            )}

            {/* Inline Assess Manual Fine Form Card */}
            {showFineForm && canAddFine && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Assess Manual Library Fine
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreateFine}>
                    <Row className="g-3">
                      <Col md={6}>
                        <Form.Group controlId="fineMember">
                          <Form.Label className="fw-semibold">
                            Library Member <span className="text-danger">*</span>
                          </Form.Label>
                          <AsyncTypeahead
                            id="manual-fine-member"
                            clearButton
                            positionFixed
                            flip
                            useCache={false}
                            minLength={0}
                            delay={300}
                            disabled={savingFine}
                            filterBy={() => true}
                            isLoading={memberPickerLoading}
                            options={memberPickerOptions}
                            selected={fineForm.selected_member ? [fineForm.selected_member] : []}
                            onSearch={searchMembers}
                            onInputChange={(text) => {
                              if (!text.trim()) searchMembers('');
                            }}
                            onFocus={() => {
                              if (memberPickerOptions.length === 0) searchMembers('');
                            }}
                            placeholder="Search member name or card no..."
                            onChange={(sel) => {
                              const picked = sel[0] || null;
                              loanPreviewSeq.current += 1;
                              setSelectedLoanPreview(null);
                              setLoadingLoanPreview(false);
                              setFineForm((prev) => ({
                                ...prev,
                                selected_member: picked,
                                selected_loan: null,
                                amount: prev.selected_loan ? '' : prev.amount,
                              }));
                              loadLoansForFineMember(picked?.id || '');
                            }}
                          />
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="fineLoan">
                          <Form.Label className="fw-semibold">
                            Related Book Loan (Optional)
                          </Form.Label>
                          <Typeahead
                            id="manual-fine-loan"
                            clearButton
                            positionFixed
                            flip
                            filterBy={filterTypeaheadOptions}
                            disabled={savingFine || !fineForm.selected_member?.id}
                            isLoading={memberLoanLoading || loadingLoanPreview}
                            options={memberLoanOptions}
                            selected={fineForm.selected_loan ? [fineForm.selected_loan] : []}
                            placeholder={
                              !fineForm.selected_member?.id
                                ? 'Select a library member first...'
                                : memberLoanLoading
                                ? 'Loading member loans...'
                                : memberLoanOptions.length === 0
                                ? 'No loans found (leave blank for standalone fine)'
                                : 'Optional — link to a specific book loan...'
                            }
                            onChange={(sel) => {
                              const picked = sel[0] || null;
                              setFineForm((prev) => ({
                                ...prev,
                                selected_loan: picked,
                                amount: picked ? prev.amount : '',
                              }));
                              loadLoanPreviewForFine(picked?.id || '', fineForm.fine_type);
                            }}
                          />
                          {loadingLoanPreview ? (
                            <Form.Text className="text-muted">
                              Fetching loan due date &amp; policy fine calculation...
                            </Form.Text>
                          ) : selectedLoanPreview ? (
                            <Form.Text className="text-muted">
                              Loan Due: <strong>{formatDate(selectedLoanPreview.due_date)}</strong>
                              {' • '}
                              {String(fineForm.fine_type || '').toUpperCase() === 'OVERDUE' ? (
                                Number(selectedLoanPreview.estimated_overdue_days || 0) > 0 ? (
                                  <>
                                    {selectedLoanPreview.estimated_overdue_days} chargeable day(s) ×{' '}
                                    {formatCurrency(selectedLoanPreview.fine_per_day)}/day
                                    {Number(selectedLoanPreview.max_fine_cap || 0) > 0
                                      ? ` (Cap: ${formatCurrency(selectedLoanPreview.max_fine_cap)})`
                                      : ''}
                                  </>
                                ) : (
                                  'Within grace period / not overdue yet — enter amount if needed'
                                )
                              ) : (
                                <>
                                  Book value:{' '}
                                  <strong>
                                    {formatCurrency(
                                      selectedLoanPreview.lost_book_replacement_amount
                                    )}
                                  </strong>
                                </>
                              )}
                            </Form.Text>
                          ) : null}
                        </Form.Group>
                      </Col>

                      <Col md={3}>
                        <Form.Group controlId="fineType">
                          <Form.Label className="fw-semibold">
                            Fine Type <span className="text-danger">*</span>
                          </Form.Label>
                          <Typeahead
                            id="manual-fine-type"
                            positionFixed
                            flip
                            filterBy={filterTypeaheadOptions}
                            disabled={savingFine}
                            options={fineTypeOptions}
                            selected={fineTypeOptions.filter((o) => o.id === fineForm.fine_type)}
                            placeholder="Select fine type..."
                            onChange={(sel) => {
                              const nextType = sel[0]?.id || '';
                              setFineForm((prev) => ({
                                ...prev,
                                fine_type: nextType,
                                amount: selectedLoanPreview
                                  ? getSuggestedFineAmount(selectedLoanPreview, nextType)
                                  : prev.amount,
                              }));
                            }}
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId="fineAmount">
                          <Form.Label className="fw-semibold">
                            Amount (₹) <span className="text-danger">*</span>
                          </Form.Label>
                          <InputGroup>
                            <InputGroup.Text>₹</InputGroup.Text>
                            <Form.Control
                              type="number"
                              min="0.01"
                              step="0.01"
                              required
                              disabled={savingFine || loadingLoanPreview}
                              value={fineForm.amount}
                              onChange={(e) => setFineForm({ ...fineForm, amount: e.target.value })}
                            />
                          </InputGroup>
                        </Form.Group>
                      </Col>

                      <Col md={3}>
                        <Form.Group controlId="fineDueDate">
                          <Form.Label className="fw-semibold">Payment Due Date</Form.Label>
                          <Form.Control
                            type="date"
                            disabled={savingFine}
                            value={fineForm.due_date}
                            onChange={(e) =>
                              setFineForm({ ...fineForm, due_date: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="fineRemarks">
                          <Form.Label className="fw-semibold">Remarks / Reason</Form.Label>
                          <Form.Control
                            type="text"
                            maxLength={255}
                            placeholder="Reason for assessing fine..."
                            disabled={savingFine}
                            value={fineForm.remarks}
                            onChange={(e) => setFineForm({ ...fineForm, remarks: e.target.value })}
                          />
                        </Form.Group>
                      </Col>

                      <Col xs={12} className="d-flex justify-content-end gap-2">
                        <Button
                          variant="outline-secondary"
                          type="button"
                          disabled={savingFine}
                          onClick={() => setShowFineForm(false)}
                        >
                          Cancel
                        </Button>
                        <Button variant="danger" type="submit" disabled={savingFine}>
                          {savingFine && <Spinner animation="border" size="sm" className="me-2" />}
                          Assess Fine
                        </Button>
                      </Col>
                    </Row>
                  </Form>
                </Card.Body>
              </Card>
            )}

            {/* Fines Ledger Table Card */}
            {canViewFines && (
              <>
                {fineError && (
                  <Alert variant="danger">
                    <i className="ti ti-alert-circle me-2"></i>
                    {fineError}
                  </Alert>
                )}
                <Card className="shadow-sm mb-4">
                  <Card.Header className="bg-white">
                    <Row className="align-items-center justify-content-between g-2">
                      <Col xs="auto">
                        <Card.Title as="h5" className="mb-0 fw-bold">
                          Library Fines Ledger
                        </Card.Title>
                      </Col>
                      <Col lg={8}>
                        <Row className="g-2 justify-content-end">
                          <Col sm={3}>
                            <Typeahead
                              id="fine-filter-type"
                              clearButton
                              positionFixed
                              flip
                              filterBy={filterTypeaheadOptions}
                              options={fineTypeOptions}
                              selected={fineTypeFilter ? [fineTypeFilter] : []}
                              placeholder="All types..."
                              onChange={(sel) => {
                                setFineTypeFilter(sel[0] || null);
                                setFinePage(1);
                              }}
                            />
                          </Col>
                          <Col sm={3}>
                            <Typeahead
                              id="fine-filter-status"
                              clearButton
                              positionFixed
                              flip
                              filterBy={filterTypeaheadOptions}
                              options={fineStatusOptions}
                              selected={fineStatusFilter ? [fineStatusFilter] : []}
                              placeholder="All statuses..."
                              onChange={(sel) => {
                                setFineStatusFilter(sel[0] || null);
                                setFinePage(1);
                              }}
                            />
                          </Col>
                          <Col sm={6}>
                            <InputGroup>
                              <InputGroup.Text>
                                <i className="ti ti-search"></i>
                              </InputGroup.Text>
                              <Form.Control
                                type="text"
                                placeholder="Search fine no., member, card, book, invoice..."
                                value={fineSearchInput}
                                onChange={(e) => setFineSearchInput(e.target.value)}
                              />
                              {fineSearchInput && (
                                <Button
                                  variant="outline-secondary"
                                  title="Clear search"
                                  onClick={() => setFineSearchInput('')}
                                >
                                  <i className="ti ti-x"></i>
                                </Button>
                              )}
                            </InputGroup>
                          </Col>
                        </Row>
                      </Col>
                    </Row>
                  </Card.Header>
                  <Card.Body className="p-0">
                    <Table striped bordered hover responsive className="align-middle mb-0">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Fine No. / Invoice</th>
                          <th>Member</th>
                          <th>Type &amp; Book</th>
                          <th className="text-end">Assessed</th>
                          <th className="text-end">Balance Due</th>
                          <th className="text-center">Status</th>
                          <th className="text-end">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fineLoading && fines.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="text-center py-4 text-muted">
                              <Spinner animation="border" size="sm" className="me-2" />
                              Loading library fines...
                            </td>
                          </tr>
                        ) : fines.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="text-center py-4 text-muted">
                              No library fines found.
                            </td>
                          </tr>
                        ) : (
                          fines.map((f, idx) => {
                            const rowNum =
                              (finePagination.page - 1) * finePagination.limit + idx + 1;
                            const balance = Number(f.balance_amount ?? 0);
                            return (
                              <tr key={f.id}>
                                <td>{rowNum}</td>
                                <td>
                                  <Link
                                    to={`/admin/library/details/fine/${encodeParam(f.id)}`}
                                    className="fw-semibold text-decoration-none"
                                  >
                                    {f.fine_no}
                                  </Link>
                                  {f.invoice_no && (
                                    <small className="text-muted d-block">
                                      Fee Inv: {f.invoice_no} ({f.invoice_status})
                                    </small>
                                  )}
                                </td>
                                <td>
                                  <Link
                                    to={`/admin/library/details/member/${encodeParam(f.member_id)}`}
                                    className="fw-semibold text-decoration-none"
                                  >
                                    {f.member_name || '-'}
                                  </Link>
                                  <small className="text-muted d-block">
                                    {f.library_card_no} ({formatLabel(f.member_type)})
                                  </small>
                                </td>
                                <td>
                                  <Badge bg="light" text="dark" className="border">
                                    {formatLabel(f.fine_type)}
                                  </Badge>
                                  {f.book_title && (
                                    <small className="text-muted d-block mt-1">
                                      {f.book_title}
                                      {f.accession_no ? ` (${f.accession_no})` : ''}
                                    </small>
                                  )}
                                </td>
                                <td className="text-end fw-semibold">
                                  {formatCurrency(f.assessed_amount ?? f.fine_amount)}
                                </td>
                                <td className="text-end fw-bold">
                                  {balance > 0 ? (
                                    <span className="text-danger">{formatCurrency(balance)}</span>
                                  ) : (
                                    <span className="text-success">₹0.00</span>
                                  )}
                                </td>
                                <td className="text-center">
                                  <Badge
                                    bg={getFineStatusVariant(f.fine_status)}
                                    text={
                                      String(f.fine_status || '').toUpperCase() === 'PARTIAL'
                                        ? 'dark'
                                        : undefined
                                    }
                                  >
                                    {formatLabel(f.fine_status)}
                                  </Badge>
                                </td>
                                <td className="text-end">
                                  <Button
                                    variant="outline-primary"
                                    title="View / Collect / Waive Fine"
                                    onClick={() =>
                                      navigate(`/admin/library/details/fine/${encodeParam(f.id)}`)
                                    }
                                  >
                                    <i className="ti ti-eye"></i>
                                  </Button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </Table>
                  </Card.Body>
                  <ServerPaginationFooter
                    pagination={finePagination}
                    loading={fineLoading}
                    onPageChange={setFinePage}
                    onLimitChange={(sz) => {
                      setFineLimit(sz);
                      setFinePage(1);
                    }}
                    label="fines"
                  />
                </Card>
              </>
            )}
          </Tab>
        )}

        {/* ========================================================= */}
        {/* TAB 3: NO-DUES CLEARANCE                                  */}
        {/* ========================================================= */}
        {canViewNoDues && (
          <Tab eventKey="no-dues" title="No-Dues Clearance">
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  TC &amp; Staff Exit No-Dues Clearance Verification
                </Card.Title>
              </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCheckNoDues}>
                    <Row className="g-3 align-items-end mb-3">
                      <Col md={2}>
                        <Form.Group controlId="noDuesType">
                          <Form.Label className="fw-semibold">
                            Person Type <span className="text-danger">*</span>
                          </Form.Label>
                          <Typeahead
                            id="no-dues-member-type"
                            clearButton
                            positionFixed
                            flip
                            filterBy={filterTypeaheadOptions}
                            options={memberTypeOptions}
                            selected={memberTypeOptions.filter((o) => o.id === noDuesType)}
                            placeholder="Select type..."
                            onChange={(sel) => {
                              const nextType = sel[0]?.id || '';
                              setNoDuesType(nextType);
                              setNoDuesClass(null);
                              setNoDuesSection(null);
                              setNoDuesSections([]);
                              setNoDuesCandidate(null);
                              setNoDuesResult(null);
                              setNoDuesCandidateOptions([]);
                              if (nextType === 'TEACHER' || nextType === 'STAFF') {
                                searchNoDuesCandidates('', {
                                  targetType: nextType,
                                  classId: '',
                                  sectionId: '',
                                });
                              }
                            }}
                          />
                        </Form.Group>
                      </Col>

                      {noDuesType === 'STUDENT' && (
                        <>
                          <Col md={2}>
                            <Form.Group controlId="noDuesClass">
                              <Form.Label className="fw-semibold">
                                Class <span className="text-danger">*</span>
                              </Form.Label>
                              <Typeahead
                                id="no-dues-class"
                                clearButton
                                positionFixed
                                flip
                                filterBy={filterTypeaheadOptions}
                                options={classOptions}
                                selected={noDuesClass ? [noDuesClass] : []}
                                placeholder="Select class..."
                                onChange={handleNoDuesClassChange}
                              />
                            </Form.Group>
                          </Col>
                          <Col md={2}>
                            <Form.Group controlId="noDuesSection">
                              <Form.Label className="fw-semibold">Section</Form.Label>
                              <Typeahead
                                id="no-dues-section"
                                clearButton
                                positionFixed
                                flip
                                filterBy={filterTypeaheadOptions}
                                disabled={!noDuesClass}
                                options={sectionOptions}
                                selected={noDuesSection ? [noDuesSection] : []}
                                placeholder="All sections"
                                onChange={(sel) => {
                                  const sec = sel[0] || null;
                                  setNoDuesSection(sec);
                                  setNoDuesCandidate(null);
                                  setNoDuesResult(null);
                                  searchNoDuesCandidates('', { sectionId: sec?.id || '' });
                                }}
                              />
                            </Form.Group>
                          </Col>
                        </>
                      )}

                      <Col md={noDuesType === 'STUDENT' ? 4 : 8}>
                        <Form.Group controlId="noDuesCandidate">
                          <Form.Label className="fw-semibold">
                            Select {noDuesType ? formatLabel(noDuesType) : 'Person'}{' '}
                            <span className="text-danger">*</span>
                          </Form.Label>
                          <AsyncTypeahead
                            id="no-dues-candidate-picker"
                            clearButton
                            positionFixed
                            flip
                            useCache={false}
                            minLength={0}
                            delay={300}
                            disabled={!noDuesType || (noDuesType === 'STUDENT' && !noDuesClass)}
                            filterBy={() => true}
                            isLoading={noDuesCandidateLoading}
                            options={noDuesCandidateOptions}
                            selected={noDuesCandidate ? [noDuesCandidate] : []}
                            onSearch={(q) => searchNoDuesCandidates(q)}
                            onFocus={() => {
                              if (
                                noDuesType &&
                                (noDuesType !== 'STUDENT' || noDuesClass) &&
                                noDuesCandidateOptions.length === 0
                              ) {
                                searchNoDuesCandidates('');
                              }
                            }}
                            placeholder={
                              !noDuesType
                                ? 'Select person type first...'
                                : noDuesType === 'STUDENT' && !noDuesClass
                                ? 'Select a class first...'
                                : `Search ${noDuesType.toLowerCase()} by name, ID, or card no...`
                            }
                            onChange={(sel) => {
                              setNoDuesCandidate(sel[0] || null);
                              setNoDuesResult(null);
                            }}
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Button
                          variant="primary"
                          type="submit"
                          className="w-100"
                          disabled={checkingNoDues || !noDuesCandidate}
                        >
                          {checkingNoDues && (
                            <Spinner animation="border" size="sm" className="me-2" />
                          )}
                          Verify
                        </Button>
                      </Col>
                    </Row>
                  </Form>

                  {noDuesResult && (
                    <div>
                      <Alert variant={noDuesResult.isCleared ? 'success' : 'danger'}>
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                          <div>
                            <h6 className="alert-heading fw-bold mb-1">
                              <i
                                className={`ti ${
                                  noDuesResult.isCleared ? 'ti-circle-check' : 'ti-ban'
                                } me-2`}
                              ></i>
                              {noDuesResult.isCleared
                                ? 'CLEARANCE APPROVED — No Library Dues'
                                : 'CLEARANCE BLOCKED — Pending Library Dues'}
                            </h6>
                            <div className="small">
                              <strong>
                                {noDuesResult.personProfile?.name || noDuesResult.candidateLabel}
                              </strong>
                              {noDuesResult.personProfile?.identifier
                                ? ` (${noDuesResult.personProfile.identifier})`
                                : ''}
                              {noDuesResult.personProfile?.className
                                ? ` • ${noDuesResult.personProfile.className}${
                                    noDuesResult.personProfile.sectionName
                                      ? ` - ${noDuesResult.personProfile.sectionName}`
                                      : ''
                                  }`
                                : ''}
                              {noDuesResult.isEnrolled
                                ? ` • Card: ${noDuesResult.libraryCardNo} • Unreturned Books: ${
                                    noDuesResult.unreturnedBooksCount
                                  } • Unpaid Fines: ${formatCurrency(
                                    noDuesResult.unpaidFinesTotal
                                  )}`
                                : ' • Not enrolled in Library (Cleared automatically).'}
                            </div>
                          </div>
                          {noDuesResult.memberId && (
                            <Button
                              variant="outline-dark"
                              size="sm"
                              onClick={() =>
                                navigate(
                                  `/admin/library/details/member/${encodeParam(
                                    noDuesResult.memberId
                                  )}`
                                )
                              }
                            >
                              View Member Profile
                            </Button>
                          )}
                        </div>
                      </Alert>

                      {/* Member History Summary KPI Cards */}
                      <Row className="g-3 mb-4">
                        <Col xs={6} md>
                          <Card className="h-100 border">
                            <Card.Body className="py-3">
                              <div className="text-muted small mb-1">Total Books Borrowed</div>
                              <h4 className="mb-0 fw-bold text-primary">
                                {Number(noDuesResult.historySummary?.totalBorrowed || 0)}
                              </h4>
                            </Card.Body>
                          </Card>
                        </Col>
                        <Col xs={6} md>
                          <Card className="h-100 border">
                            <Card.Body className="py-3">
                              <div className="text-muted small mb-1">Unreturned Books</div>
                              <h4
                                className={`mb-0 fw-bold ${
                                  Number(noDuesResult.unreturnedBooksCount || 0) > 0
                                    ? 'text-danger'
                                    : 'text-success'
                                }`}
                              >
                                {Number(noDuesResult.unreturnedBooksCount || 0)}
                              </h4>
                            </Card.Body>
                          </Card>
                        </Col>
                        <Col xs={6} md>
                          <Card className="h-100 border">
                            <Card.Body className="py-3">
                              <div className="text-muted small mb-1">Overdue Incidents</div>
                              <h4
                                className={`mb-0 fw-bold ${
                                  Number(noDuesResult.historySummary?.overdueHistoryCount || 0) > 0
                                    ? 'text-warning'
                                    : 'text-dark'
                                }`}
                              >
                                {Number(noDuesResult.historySummary?.overdueHistoryCount || 0)}
                              </h4>
                            </Card.Body>
                          </Card>
                        </Col>
                        <Col xs={6} md>
                          <Card className="h-100 border">
                            <Card.Body className="py-3">
                              <div className="text-muted small mb-1">Fines Paid / Waived</div>
                              <h4 className="mb-0 fw-bold text-success">
                                {formatCurrency(
                                  Number(noDuesResult.historySummary?.totalFinesPaid || 0) +
                                    Number(noDuesResult.historySummary?.totalFinesWaived || 0)
                                )}
                              </h4>
                            </Card.Body>
                          </Card>
                        </Col>
                        <Col xs={12} md>
                          <Card className="h-100 border">
                            <Card.Body className="py-3">
                              <div className="text-muted small mb-1">Pending Fine Balance</div>
                              <h4
                                className={`mb-0 fw-bold ${
                                  Number(noDuesResult.unpaidFinesTotal || 0) > 0
                                    ? 'text-danger'
                                    : 'text-success'
                                }`}
                              >
                                {formatCurrency(noDuesResult.unpaidFinesTotal || 0)}
                              </h4>
                            </Card.Body>
                          </Card>
                        </Col>
                      </Row>

                      {/* Issue Clearance Certificate Panel (Only when Cleared) */}
                      {noDuesResult.isCleared && canIssueClearance && (
                        <Card className="border-success mb-4">
                          <Card.Header className="bg-light">
                            <Card.Title as="h6" className="mb-0 fw-bold">
                              Issue Library Clearance Certificate
                            </Card.Title>
                          </Card.Header>
                          <Card.Body>
                            {isAllBranchesView && (
                              <Alert variant="warning" className="mb-3">
                                <i className="ti ti-alert-triangle me-2"></i>
                                Select a specific campus branch from the header selector before
                                issuing a Library Clearance Certificate.
                              </Alert>
                            )}
                            <Form onSubmit={handleIssueClearanceCertificate}>
                              <Row className="g-3 align-items-end">
                                <Col md={5}>
                                  <Form.Group controlId="clearanceReason">
                                    <Form.Label className="fw-semibold">
                                      Clearance Reason <span className="text-danger">*</span>
                                    </Form.Label>
                                    <Form.Control
                                      type="text"
                                      maxLength={150}
                                      required
                                      disabled={issuingCert || isAllBranchesView}
                                      value={certReason}
                                      onChange={(e) => setCertReason(e.target.value)}
                                      placeholder="e.g., Transfer Certificate, Graduation, Annual Promotion, Resignation"
                                    />
                                  </Form.Group>
                                </Col>
                                <Col md={4}>
                                  <Form.Group controlId="clearanceRemarks">
                                    <Form.Label className="fw-semibold">
                                      Remarks (Optional)
                                    </Form.Label>
                                    <Form.Control
                                      type="text"
                                      maxLength={500}
                                      disabled={issuingCert || isAllBranchesView}
                                      value={certRemarks}
                                      onChange={(e) => setCertRemarks(e.target.value)}
                                      placeholder="Optional notes for the certificate..."
                                    />
                                  </Form.Group>
                                </Col>
                                <Col md={3}>
                                  <Button
                                    variant="success"
                                    type="submit"
                                    className="w-100"
                                    disabled={
                                      issuingCert || isAllBranchesView || !certReason.trim()
                                    }
                                  >
                                    {issuingCert && (
                                      <Spinner animation="border" size="sm" className="me-2" />
                                    )}
                                    Issue Clearance Certificate
                                  </Button>
                                </Col>
                              </Row>
                            </Form>
                          </Card.Body>
                        </Card>
                      )}

                      {/* Certificates Issued for this Person */}
                      {Array.isArray(noDuesResult.issuedCertificates) &&
                        noDuesResult.issuedCertificates.length > 0 && (
                          <div className="mb-4">
                            <h6 className="fw-bold mb-2">
                              Issued Clearance Certificates for this Member
                            </h6>
                            <Table striped bordered hover responsive className="align-middle mb-0">
                              <thead>
                                <tr>
                                  <th>Certificate No.</th>
                                  <th>Clearance Reason</th>
                                  <th>Academic Year</th>
                                  <th>Cleared Date</th>
                                  <th>Cleared By</th>
                                  <th className="text-end">View Certificate PDF</th>
                                </tr>
                              </thead>
                              <tbody>
                                {noDuesResult.issuedCertificates.map((cert) => (
                                  <tr key={cert.id}>
                                    <td className="fw-semibold text-primary">
                                      {cert.certificate_no}
                                    </td>
                                    <td>
                                      <div>{cert.clearance_reason}</div>
                                      {cert.remarks && (
                                        <div className="text-muted small">{cert.remarks}</div>
                                      )}
                                    </td>
                                    <td>{cert.academic_year || '-'}</td>
                                    <td>{formatDate(cert.cleared_at)}</td>
                                    <td>{cert.cleared_by_name || '-'}</td>
                                    <td className="text-end">
                                      <Stack
                                        direction="horizontal"
                                        gap={1}
                                        className="justify-content-end flex-wrap"
                                      >
                                        <Button
                                          variant="outline-primary"
                                          size="sm"
                                          disabled={viewingCertKey === `${cert.id}-OFFICE`}
                                          onClick={() => handleViewClearancePdf(cert, 'OFFICE')}
                                        >
                                          {viewingCertKey === `${cert.id}-OFFICE` && (
                                            <Spinner
                                              animation="border"
                                              size="sm"
                                              className="me-1"
                                            />
                                          )}
                                          View Office Copy
                                        </Button>
                                        <Button
                                          variant="outline-info"
                                          size="sm"
                                          disabled={viewingCertKey === `${cert.id}-LIBRARY`}
                                          onClick={() => handleViewClearancePdf(cert, 'LIBRARY')}
                                        >
                                          {viewingCertKey === `${cert.id}-LIBRARY` && (
                                            <Spinner
                                              animation="border"
                                              size="sm"
                                              className="me-1"
                                            />
                                          )}
                                          View Library Copy
                                        </Button>
                                        <Button
                                          variant="outline-success"
                                          size="sm"
                                          disabled={viewingCertKey === `${cert.id}-MEMBER`}
                                          onClick={() => handleViewClearancePdf(cert, 'MEMBER')}
                                        >
                                          {viewingCertKey === `${cert.id}-MEMBER` && (
                                            <Spinner
                                              animation="border"
                                              size="sm"
                                              className="me-1"
                                            />
                                          )}
                                          View Member Copy
                                        </Button>
                                        <Button
                                          variant="primary"
                                          size="sm"
                                          disabled={viewingCertKey === `${cert.id}-ALL`}
                                          onClick={() => handleViewClearancePdf(cert, 'ALL')}
                                        >
                                          {viewingCertKey === `${cert.id}-ALL` && (
                                            <Spinner
                                              animation="border"
                                              size="sm"
                                              className="me-1"
                                            />
                                          )}
                                          View All (3 Copies)
                                        </Button>
                                      </Stack>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </Table>
                          </div>
                        )}

                      {/* Pending Blocking Items */}
                      {Array.isArray(noDuesResult.unreturnedBooks) &&
                        noDuesResult.unreturnedBooks.length > 0 && (
                          <div className="mb-4">
                            <h6 className="fw-bold text-danger mb-2">
                              Blocking Item: Unreturned Books
                            </h6>
                            <Table striped bordered hover responsive className="align-middle mb-0">
                              <thead>
                                <tr>
                                  <th>Loan No.</th>
                                  <th>Accession No.</th>
                                  <th>Book Title</th>
                                  <th>Issued Date</th>
                                  <th>Due Date</th>
                                  <th>Overdue</th>
                                  <th className="text-end">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {noDuesResult.unreturnedBooks.map((ln) => (
                                  <tr key={ln.id}>
                                    <td className="fw-semibold">{ln.circulation_no}</td>
                                    <td className="text-primary fw-semibold">{ln.accession_no}</td>
                                    <td>{ln.book_title}</td>
                                    <td>{formatDate(ln.issue_date)}</td>
                                    <td className="text-danger fw-semibold">
                                      {formatDate(ln.due_date)}
                                    </td>
                                    <td>
                                      {Number(ln.days_overdue || 0) > 0 ? (
                                        <Badge bg="danger">{ln.days_overdue} day(s)</Badge>
                                      ) : (
                                        <Badge bg="secondary">On Time</Badge>
                                      )}
                                    </td>
                                    <td className="text-end">
                                      <Button
                                        variant="outline-primary"
                                        size="sm"
                                        onClick={() =>
                                          navigate(
                                            `/admin/library/details/circulation/${encodeParam(
                                              ln.id
                                            )}`
                                          )
                                        }
                                      >
                                        Open Loan
                                      </Button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </Table>
                          </div>
                        )}

                      {Array.isArray(noDuesResult.unpaidFines) &&
                        noDuesResult.unpaidFines.length > 0 && (
                          <div className="mb-4">
                            <h6 className="fw-bold text-danger mb-2">
                              Blocking Item: Unpaid Library Fines
                            </h6>
                            <Table striped bordered hover responsive className="align-middle mb-0">
                              <thead>
                                <tr>
                                  <th>Fine No. / Invoice</th>
                                  <th>Type</th>
                                  <th>Book</th>
                                  <th className="text-end">Assessed</th>
                                  <th className="text-end">Balance Due</th>
                                  <th className="text-end">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {noDuesResult.unpaidFines.map((fn) => (
                                  <tr key={fn.id}>
                                    <td>
                                      <div className="fw-semibold">{fn.fine_no}</div>
                                      {fn.invoice_no && (
                                        <div className="text-muted small">
                                          Invoice: {fn.invoice_no}
                                        </div>
                                      )}
                                    </td>
                                    <td>{formatLabel(fn.fine_type)}</td>
                                    <td>{fn.book_title || '-'}</td>
                                    <td className="text-end">{formatCurrency(fn.fine_amount)}</td>
                                    <td className="text-end text-danger fw-bold">
                                      {formatCurrency(fn.balance_due)}
                                    </td>
                                    <td className="text-end">
                                      <Button
                                        variant="outline-danger"
                                        size="sm"
                                        onClick={() =>
                                          navigate(
                                            `/admin/library/details/fine/${encodeParam(fn.id)}`
                                          )
                                        }
                                      >
                                        View Fine
                                      </Button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </Table>
                          </div>
                        )}

                      {/* Complete Member Borrowing & Overdue History */}
                      {noDuesResult.isEnrolled && (
                        <>
                          <div className="mb-4">
                            <h6 className="fw-bold mb-2">Borrowing &amp; Overdue History</h6>
                            <Table striped bordered hover responsive className="align-middle mb-0">
                              <thead>
                                <tr>
                                  <th>Loan No.</th>
                                  <th>Book &amp; Accession</th>
                                  <th>Issued</th>
                                  <th>Due Date</th>
                                  <th>Returned</th>
                                  <th>Overdue Days</th>
                                  <th>Condition</th>
                                  <th className="text-center">Status</th>
                                  <th className="text-end">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {!Array.isArray(noDuesResult.borrowingHistory) ||
                                noDuesResult.borrowingHistory.length === 0 ? (
                                  <tr>
                                    <td colSpan={9} className="text-center text-muted py-3">
                                      No borrowing history recorded for this member.
                                    </td>
                                  </tr>
                                ) : (
                                  noDuesResult.borrowingHistory.map((ln) => {
                                    const effStatus =
                                      ln.effective_loan_status || ln.loan_status || 'ISSUED';
                                    return (
                                      <tr key={ln.id}>
                                        <td className="fw-semibold">{ln.circulation_no}</td>
                                        <td>
                                          <div className="fw-semibold">{ln.book_title || '-'}</div>
                                          <div className="text-muted small">
                                            Acc: {ln.accession_no || '-'}
                                            {ln.library_name ? ` • ${ln.library_name}` : ''}
                                          </div>
                                        </td>
                                        <td>{formatDate(ln.issue_date)}</td>
                                        <td>{formatDate(ln.due_date)}</td>
                                        <td>{ln.return_date ? formatDate(ln.return_date) : '-'}</td>
                                        <td>
                                          {Number(ln.days_overdue || 0) > 0 ? (
                                            <span className="text-danger fw-semibold">
                                              {ln.days_overdue} day(s)
                                            </span>
                                          ) : (
                                            <span className="text-muted">0</span>
                                          )}
                                        </td>
                                        <td>
                                          {ln.return_condition
                                            ? formatLabel(ln.return_condition)
                                            : '-'}
                                        </td>
                                        <td className="text-center">
                                          <Badge
                                            bg={getLoanStatusVariant(effStatus)}
                                            text={
                                              String(effStatus).toUpperCase() === 'DAMAGED_RETURN'
                                                ? 'dark'
                                                : undefined
                                            }
                                          >
                                            {formatLabel(effStatus)}
                                          </Badge>
                                        </td>
                                        <td className="text-end">
                                          <Button
                                            variant="outline-primary"
                                            size="sm"
                                            title="View Circulation Record"
                                            onClick={() =>
                                              navigate(
                                                `/admin/library/details/circulation/${encodeParam(
                                                  ln.id
                                                )}`
                                              )
                                            }
                                          >
                                            <i className="ti ti-eye"></i>
                                          </Button>
                                        </td>
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </Table>
                          </div>

                          {/* Complete Member Fines History */}
                          <div>
                            <h6 className="fw-bold mb-2">Fines History</h6>
                            <Table striped bordered hover responsive className="align-middle mb-0">
                              <thead>
                                <tr>
                                  <th>Fine No. / Invoice</th>
                                  <th>Type</th>
                                  <th>Book</th>
                                  <th className="text-end">Assessed</th>
                                  <th className="text-end">Paid</th>
                                  <th className="text-end">Waived</th>
                                  <th className="text-end">Balance</th>
                                  <th className="text-center">Status</th>
                                  <th className="text-end">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {!Array.isArray(noDuesResult.fineHistory) ||
                                noDuesResult.fineHistory.length === 0 ? (
                                  <tr>
                                    <td colSpan={9} className="text-center text-muted py-3">
                                      No fines recorded for this member.
                                    </td>
                                  </tr>
                                ) : (
                                  noDuesResult.fineHistory.map((fn) => {
                                    const bal = Number(fn.balance_amount || 0);
                                    return (
                                      <tr key={fn.id}>
                                        <td>
                                          <div className="fw-semibold">{fn.fine_no}</div>
                                          {fn.invoice_no && (
                                            <div className="text-muted small">
                                              Invoice: {fn.invoice_no}
                                            </div>
                                          )}
                                        </td>
                                        <td>{formatLabel(fn.fine_type)}</td>
                                        <td>
                                          {fn.book_title ? (
                                            <>
                                              <div>{fn.book_title}</div>
                                              {fn.accession_no && (
                                                <div className="text-muted small">
                                                  Acc: {fn.accession_no}
                                                </div>
                                              )}
                                            </>
                                          ) : (
                                            '-'
                                          )}
                                        </td>
                                        <td className="text-end">
                                          {formatCurrency(fn.assessed_amount)}
                                        </td>
                                        <td className="text-end text-success">
                                          {formatCurrency(fn.paid_amount)}
                                        </td>
                                        <td className="text-end text-info">
                                          {formatCurrency(fn.waived_amount)}
                                        </td>
                                        <td
                                          className={`text-end fw-bold ${
                                            bal > 0 ? 'text-danger' : 'text-success'
                                          }`}
                                        >
                                          {formatCurrency(bal)}
                                        </td>
                                        <td className="text-center">
                                          <Badge
                                            bg={getFineStatusVariant(fn.fine_status)}
                                            text={
                                              String(fn.fine_status || '').toUpperCase() ===
                                              'PARTIAL'
                                                ? 'dark'
                                                : undefined
                                            }
                                          >
                                            {formatLabel(fn.fine_status)}
                                          </Badge>
                                        </td>
                                        <td className="text-end">
                                          <Button
                                            variant="outline-primary"
                                            size="sm"
                                            title="View Fine Record"
                                            onClick={() =>
                                              navigate(
                                                `/admin/library/details/fine/${encodeParam(fn.id)}`
                                              )
                                            }
                                          >
                                            <i className="ti ti-eye"></i>
                                          </Button>
                                        </td>
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </Table>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </Card.Body>
              </Card>

              {/* Issued Clearance Certificates Register */}
              <Card className="shadow-sm mt-4">
                <Card.Header className="bg-white py-3">
                  <Row className="g-2 align-items-center">
                    <Col lg={4}>
                      <Card.Title as="h5" className="mb-0 fw-bold">
                        Issued Clearance Certificates
                      </Card.Title>
                    </Col>
                    <Col lg={3}>
                      <Typeahead
                        id="cert-member-type-filter"
                        clearButton
                        positionFixed
                        flip
                        filterBy={filterTypeaheadOptions}
                        options={memberTypeOptions}
                        selected={certTypeFilter ? [certTypeFilter] : []}
                        placeholder="All member types"
                        onChange={(sel) => {
                          setCertTypeFilter(sel[0] || null);
                          setCertPage(1);
                        }}
                      />
                    </Col>
                    <Col lg={5}>
                      <InputGroup>
                        <InputGroup.Text>
                          <i className="ti ti-search"></i>
                        </InputGroup.Text>
                        <Form.Control
                          type="text"
                          value={certSearchInput}
                          onChange={(e) => setCertSearchInput(e.target.value)}
                          placeholder="Search by certificate no., member name, card no., or reason..."
                        />
                        {certSearchInput && (
                          <Button
                            variant="outline-secondary"
                            title="Clear search"
                            onClick={() => {
                              setCertSearchInput('');
                              setCertSearch('');
                              setCertPage(1);
                            }}
                          >
                            <i className="ti ti-x"></i>
                          </Button>
                        )}
                      </InputGroup>
                    </Col>
                  </Row>
                </Card.Header>
                <Card.Body className="p-0">
                  {certError && (
                    <Alert variant="danger" className="m-3 mb-0">
                      <i className="ti ti-alert-circle me-2"></i>
                      {certError}
                    </Alert>
                  )}
                  <Table striped hover responsive className="align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Certificate No.</th>
                        <th>Member</th>
                        <th>Type / Details</th>
                        <th>Clearance Reason</th>
                        <th>Cleared Date</th>
                        <th>Cleared By</th>
                        <th className="text-end">View Certificate PDF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {certLoading ? (
                        <tr>
                          <td colSpan={7} className="text-center py-5 text-muted">
                            <Spinner animation="border" size="sm" className="me-2" />
                            Loading issued clearance certificates...
                          </td>
                        </tr>
                      ) : clearanceCerts.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-5 text-muted">
                            No clearance certificates issued yet. Verify a member above to issue a
                            Library Clearance Certificate.
                          </td>
                        </tr>
                      ) : (
                        clearanceCerts.map((cert) => (
                          <tr key={cert.id}>
                            <td>
                              <div className="fw-semibold text-primary">{cert.certificate_no}</div>
                              {cert.academic_year && (
                                <div className="text-muted small">{cert.academic_year}</div>
                              )}
                            </td>
                            <td>
                              <div className="fw-semibold">
                                {cert.person_name || `Member #${cert.member_ref_id}`}
                              </div>
                              <div className="text-muted small">
                                {cert.person_identifier || '-'}
                                {cert.library_card_no ? ` • Card: ${cert.library_card_no}` : ''}
                              </div>
                            </td>
                            <td>
                              <Badge bg="secondary" className="me-1">
                                {formatLabel(cert.member_type)}
                              </Badge>
                              {cert.class_name && (
                                <div className="text-muted small mt-1">
                                  {cert.class_name}
                                  {cert.section_name ? ` - ${cert.section_name}` : ''}
                                </div>
                              )}
                              {cert.branch_name && (
                                <div className="text-muted small">{cert.branch_name}</div>
                              )}
                            </td>
                            <td>
                              <div>{cert.clearance_reason}</div>
                              {cert.remarks && (
                                <div className="text-muted small">{cert.remarks}</div>
                              )}
                            </td>
                            <td>{formatDate(cert.cleared_at)}</td>
                            <td>{cert.cleared_by_name || '-'}</td>
                            <td className="text-end">
                              <Stack
                                direction="horizontal"
                                gap={1}
                                className="justify-content-end flex-wrap"
                              >
                                <Button
                                  variant="outline-primary"
                                  size="sm"
                                  disabled={viewingCertKey === `${cert.id}-OFFICE`}
                                  onClick={() => handleViewClearancePdf(cert, 'OFFICE')}
                                >
                                  {viewingCertKey === `${cert.id}-OFFICE` && (
                                    <Spinner animation="border" size="sm" className="me-1" />
                                  )}
                                  Office
                                </Button>
                                <Button
                                  variant="outline-info"
                                  size="sm"
                                  disabled={viewingCertKey === `${cert.id}-LIBRARY`}
                                  onClick={() => handleViewClearancePdf(cert, 'LIBRARY')}
                                >
                                  {viewingCertKey === `${cert.id}-LIBRARY` && (
                                    <Spinner animation="border" size="sm" className="me-1" />
                                  )}
                                  Library
                                </Button>
                                <Button
                                  variant="outline-success"
                                  size="sm"
                                  disabled={viewingCertKey === `${cert.id}-MEMBER`}
                                  onClick={() => handleViewClearancePdf(cert, 'MEMBER')}
                                >
                                  {viewingCertKey === `${cert.id}-MEMBER` && (
                                    <Spinner animation="border" size="sm" className="me-1" />
                                  )}
                                  Member
                                </Button>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={viewingCertKey === `${cert.id}-ALL`}
                                  onClick={() => handleViewClearancePdf(cert, 'ALL')}
                                >
                                  {viewingCertKey === `${cert.id}-ALL` && (
                                    <Spinner animation="border" size="sm" className="me-1" />
                                  )}
                                  All 3
                                </Button>
                              </Stack>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
                <ServerPaginationFooter
                  pagination={certPagination}
                  loading={certLoading}
                  onPageChange={setCertPage}
                  onLimitChange={(sz) => {
                    setCertLimit(sz);
                    setCertPage(1);
                  }}
                  label="clearance certificates"
                />
              </Card>
          </Tab>
        )}

        {/* ========================================================= */}
        {/* TAB 4: SHELF AUDITS & STOCK VERIFICATION                  */}
        {/* ========================================================= */}
        {canViewAudits && (
          <Tab eventKey="audits" title="Shelf Audits">
            {canAddAudit && (
              <div className="mb-3">
                <Button
                  variant={showAuditForm ? 'secondary' : 'primary'}
                  disabled={isAllBranchesView}
                  onClick={() => {
                    if (!showAuditForm) searchLibraries('');
                    setConfirmingAuditSubmit(false);
                    setShowAuditForm((prev) => !prev);
                  }}
                >
                  {showAuditForm ? 'Close Audit Panel' : 'Conduct Shelf Stock Audit'}
                </Button>
              </div>
            )}

            {/* Inline New Shelf Stock Audit Card */}
            {showAuditForm && canAddAudit && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Conduct Shelf Stock Verification
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3 mb-3">
                    <Col md={4}>
                      <Form.Group controlId="auditLibrary">
                        <Form.Label className="fw-semibold">
                          Campus Library <span className="text-danger">*</span>
                        </Form.Label>
                        <AsyncTypeahead
                          id="audit-library-picker"
                          clearButton
                          positionFixed
                          flip
                          useCache={false}
                          minLength={0}
                          delay={300}
                          disabled={submittingAudit}
                          filterBy={() => true}
                          isLoading={libraryPickerLoading}
                          options={libraryPickerOptions}
                          selected={auditLibrary ? [auditLibrary] : []}
                          onSearch={searchLibraries}
                          onInputChange={(text) => {
                            if (!text.trim()) searchLibraries('');
                          }}
                          onFocus={() => {
                            if (libraryPickerOptions.length === 0) searchLibraries('');
                          }}
                          placeholder="Search & select library to audit..."
                          onChange={(sel) => {
                            const picked = sel[0] || null;
                            setAuditLibrary(picked);
                            loadAuditCopiesForLibrary(picked?.id || '');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col md={3}>
                      <Form.Group controlId="auditDate">
                        <Form.Label className="fw-semibold">Audit Date</Form.Label>
                        <Form.Control
                          type="date"
                          disabled={submittingAudit}
                          value={auditDate}
                          onChange={(e) => setAuditDate(e.target.value)}
                        />
                      </Form.Group>
                    </Col>

                    <Col md={5}>
                      <Form.Group controlId="auditRemarks">
                        <Form.Label className="fw-semibold">Audit Remarks</Form.Label>
                        <Form.Control
                          type="text"
                          maxLength={500}
                          placeholder="Optional audit remarks..."
                          disabled={submittingAudit}
                          value={auditRemarks}
                          onChange={(e) => setAuditRemarks(e.target.value)}
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  {auditLibrary && (
                    <>
                      <Row className="align-items-center justify-content-between g-2 mb-3">
                        <Col xs="auto">
                          <Stack direction="horizontal" gap={2} className="flex-wrap">
                            <Badge bg="primary">
                              {auditShelfCopies.length} Shelf-Expected Copies
                            </Badge>
                            <Badge bg="success">
                              {auditShelfCopies.length -
                                auditMissingIds.length -
                                auditDamagedIds.length}{' '}
                              Present
                            </Badge>
                            <Badge bg="danger">{auditMissingIds.length} Marked Missing</Badge>
                            <Badge bg="warning" text="dark">
                              {auditDamagedIds.length} Marked Damaged
                            </Badge>
                          </Stack>
                        </Col>
                        <Col md={7}>
                          <Row className="g-2 justify-content-end">
                            <Col xs="auto">
                              <ButtonGroup size="sm">
                                {[
                                  { id: 'ALL', label: 'All' },
                                  { id: 'PRESENT', label: 'Present' },
                                  { id: 'MISSING', label: 'Missing' },
                                  { id: 'DAMAGED', label: 'Damaged' },
                                ].map((f) => (
                                  <Button
                                    key={f.id}
                                    variant={
                                      auditCopyFilter === f.id ? 'primary' : 'outline-secondary'
                                    }
                                    onClick={() => setAuditCopyFilter(f.id)}
                                  >
                                    {f.label}
                                  </Button>
                                ))}
                              </ButtonGroup>
                            </Col>
                            <Col sm={5}>
                              <InputGroup size="sm">
                                <InputGroup.Text>
                                  <i className="ti ti-search"></i>
                                </InputGroup.Text>
                                <Form.Control
                                  type="text"
                                  placeholder="Filter accession, barcode, title..."
                                  value={auditCopySearch}
                                  onChange={(e) => setAuditCopySearch(e.target.value)}
                                />
                                {auditCopySearch && (
                                  <Button
                                    variant="outline-secondary"
                                    title="Clear filter"
                                    onClick={() => setAuditCopySearch('')}
                                  >
                                    <i className="ti ti-x"></i>
                                  </Button>
                                )}
                              </InputGroup>
                            </Col>
                          </Row>
                        </Col>
                      </Row>

                      <div className="table-responsive mb-3" style={{ maxHeight: '360px' }}>
                        <Table striped bordered hover size="sm" className="align-middle mb-0">
                          <thead className="table-light sticky-top">
                            <tr>
                              <th>Accession / Barcode</th>
                              <th>Book Title</th>
                              <th>Rack / Shelf</th>
                              <th>Current Status</th>
                              <th className="text-end">Audit Verification</th>
                            </tr>
                          </thead>
                          <tbody>
                            {auditCopiesLoading ? (
                              <tr>
                                <td colSpan={5} className="text-center py-4 text-muted">
                                  <Spinner animation="border" size="sm" className="me-2" />
                                  Loading shelf copies for {auditLibrary.label}...
                                </td>
                              </tr>
                            ) : filteredAuditCopies.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="text-center py-4 text-muted">
                                  {auditCopySearch || auditCopyFilter !== 'ALL'
                                    ? 'No copies match the current filter.'
                                    : 'No shelf-expected copies found in this library.'}
                                </td>
                              </tr>
                            ) : (
                              filteredAuditCopies.map((cp) => {
                                const id = Number(cp.id);
                                const state = missingSet.has(id)
                                  ? 'MISSING'
                                  : damagedSet.has(id)
                                  ? 'DAMAGED'
                                  : 'PRESENT';
                                return (
                                  <tr key={cp.id}>
                                    <td>
                                      <div className="fw-semibold text-primary">
                                        {cp.accession_no}
                                      </div>
                                      {cp.barcode_code && (
                                        <small className="text-muted">{cp.barcode_code}</small>
                                      )}
                                    </td>
                                    <td className="fw-semibold">{cp.book_title || '-'}</td>
                                    <td>
                                      {cp.rack_code
                                        ? `Rack ${cp.rack_code} / ${cp.shelf_code || cp.shelf_label || '-'}`
                                        : '-'}
                                    </td>
                                    <td>
                                      <Badge bg="light" text="dark" className="border">
                                        {formatLabel(cp.availability_status)}
                                      </Badge>
                                    </td>
                                    <td className="text-end">
                                      <ButtonGroup size="sm">
                                        <Button
                                          variant={
                                            state === 'PRESENT' ? 'success' : 'outline-success'
                                          }
                                          disabled={submittingAudit}
                                          onClick={() => setCopyAuditState(id, 'PRESENT')}
                                        >
                                          Present
                                        </Button>
                                        <Button
                                          variant={
                                            state === 'DAMAGED' ? 'warning' : 'outline-warning'
                                          }
                                          disabled={submittingAudit}
                                          onClick={() => setCopyAuditState(id, 'DAMAGED')}
                                        >
                                          Damaged
                                        </Button>
                                        <Button
                                          variant={
                                            state === 'MISSING' ? 'danger' : 'outline-danger'
                                          }
                                          disabled={submittingAudit}
                                          onClick={() => setCopyAuditState(id, 'MISSING')}
                                        >
                                          Missing
                                        </Button>
                                      </ButtonGroup>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </Table>
                      </div>

                      {confirmingAuditSubmit ? (
                        <Alert variant="warning" className="mb-0">
                          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                            <div>
                              <i className="ti ti-alert-triangle me-2"></i>
                              <strong>Confirm Finalize Stock Audit:</strong>{' '}
                              {auditMissingIds.length} copy/copies will be marked{' '}
                              <strong>LOST</strong> and {auditDamagedIds.length} copy/copies will be
                              marked <strong>DAMAGED / UNDER REPAIR</strong>.
                            </div>
                            <Stack direction="horizontal" gap={2}>
                              <Button
                                variant="outline-secondary"
                                size="sm"
                                disabled={submittingAudit}
                                onClick={() => setConfirmingAuditSubmit(false)}
                              >
                                Back
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={submittingAudit}
                                onClick={handleConfirmAuditSubmit}
                              >
                                {submittingAudit && (
                                  <Spinner animation="border" size="sm" className="me-2" />
                                )}
                                Confirm &amp; Finalize Audit
                              </Button>
                            </Stack>
                          </div>
                        </Alert>
                      ) : (
                        <div className="d-flex justify-content-end gap-2">
                          <Button
                            variant="outline-secondary"
                            disabled={submittingAudit}
                            onClick={() => setShowAuditForm(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="primary"
                            disabled={submittingAudit || auditCopiesLoading}
                            onClick={() => setConfirmingAuditSubmit(true)}
                          >
                            Review &amp; Finalize Stock Audit
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </Card.Body>
              </Card>
            )}

            {/* Audits History Table Card */}
            {auditError && (
              <Alert variant="danger">
                <i className="ti ti-alert-circle me-2"></i>
                {auditError}
              </Alert>
            )}
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col xs="auto">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Stock Verification History
                    </Card.Title>
                  </Col>
                  <Col md={7} lg={6}>
                    <Row className="g-2 justify-content-end">
                      <Col sm={5}>
                        <Typeahead
                          id="audit-filter-status"
                          clearButton
                          positionFixed
                          flip
                          filterBy={filterTypeaheadOptions}
                          options={auditStatusOptions}
                          selected={auditStatusFilter ? [auditStatusFilter] : []}
                          placeholder="All statuses..."
                          onChange={(sel) => {
                            setAuditStatusFilter(sel[0] || null);
                            setAuditPage(1);
                          }}
                        />
                      </Col>
                      <Col sm={7}>
                        <InputGroup>
                          <InputGroup.Text>
                            <i className="ti ti-search"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="text"
                            placeholder="Search audit no., library, remarks..."
                            value={auditSearchInput}
                            onChange={(e) => setAuditSearchInput(e.target.value)}
                          />
                          {auditSearchInput && (
                            <Button
                              variant="outline-secondary"
                              title="Clear search"
                              onClick={() => setAuditSearchInput('')}
                            >
                              <i className="ti ti-x"></i>
                            </Button>
                          )}
                        </InputGroup>
                      </Col>
                    </Row>
                  </Col>
                </Row>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Audit No.</th>
                      <th>Campus Library</th>
                      <th>Audit Date</th>
                      <th className="text-center">Expected</th>
                      <th className="text-center">Found / Scanned</th>
                      <th className="text-center">Missing</th>
                      <th>Conducted By</th>
                      <th className="text-center">Status</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLoading && audits.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="text-center py-4 text-muted">
                          <Spinner animation="border" size="sm" className="me-2" />
                          Loading stock verification audits...
                        </td>
                      </tr>
                    ) : audits.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="text-center py-4 text-muted">
                          No shelf stock verification audits found.
                        </td>
                      </tr>
                    ) : (
                      audits.map((a, idx) => {
                        const rowNum =
                          (auditPagination.page - 1) * auditPagination.limit + idx + 1;
                        return (
                          <tr key={a.id}>
                            <td>{rowNum}</td>
                            <td>
                              <Link
                                to={`/admin/library/audits/view/${encodeParam(a.id)}`}
                                className="fw-semibold text-decoration-none"
                              >
                                {a.audit_no}
                              </Link>
                            </td>
                            <td>
                              <div className="fw-semibold">{a.library_name}</div>
                              {a.branch_name && (
                                <small className="text-muted">{a.branch_name}</small>
                              )}
                            </td>
                            <td>{formatDate(a.audit_date)}</td>
                            <td className="text-center fw-semibold">
                              {a.total_expected ?? a.total_expected_copies ?? 0}
                            </td>
                            <td className="text-center">
                              <Badge bg="success">
                                {a.total_scanned ?? a.total_scanned_copies ?? 0}
                              </Badge>
                            </td>
                            <td className="text-center">
                              <Badge
                                bg={
                                  Number(a.total_missing ?? a.total_missing_copies ?? 0) > 0
                                    ? 'danger'
                                    : 'secondary'
                                }
                              >
                                {a.total_missing ?? a.total_missing_copies ?? 0}
                              </Badge>
                            </td>
                            <td>{a.started_by_name || '-'}</td>
                            <td className="text-center">
                              <Badge bg={getAuditStatusVariant(a.audit_status)}>
                                {formatLabel(a.audit_status)}
                              </Badge>
                            </td>
                            <td className="text-end">
                              <Button
                                variant="outline-primary"
                                title="View Full Audit Report"
                                onClick={() =>
                                  navigate(`/admin/library/audits/view/${encodeParam(a.id)}`)
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </Card.Body>
              <ServerPaginationFooter
                pagination={auditPagination}
                loading={auditLoading}
                onPageChange={setAuditPage}
                onLimitChange={(sz) => {
                  setAuditLimit(sz);
                  setAuditPage(1);
                }}
                label="audits"
              />
            </Card>
          </Tab>
        )}

        {/* ========================================================= */}
        {/* TAB 4: LIBRARY OVERVIEW & REPORTS                         */}
        {/* ========================================================= */}
        {canViewReports && (
          <Tab eventKey="reports" title="Overview Reports">
            {overviewError && (
              <Alert variant="danger">
                <i className="ti ti-alert-circle me-2"></i>
                {overviewError}
              </Alert>
            )}
            {overviewLoading && !overview ? (
              <Card className="shadow-sm">
                <Card.Body className="text-center py-5 text-muted">
                  <Spinner animation="border" className="mb-2" />
                  <div>Loading library overview report...</div>
                </Card.Body>
              </Card>
            ) : overview ? (
              <>
                {/* KPI Cards */}
                <Row className="g-3 mb-4">
                  {[
                    {
                      label: 'Campus Libraries',
                      value: overview.totalLibraries ?? overview.kpis?.total_libraries ?? 0,
                      variant: 'primary',
                    },
                    {
                      label: 'Catalog Titles',
                      value: overview.totalTitles ?? overview.kpis?.total_titles ?? 0,
                      variant: 'info',
                    },
                    {
                      label: 'Total Physical Copies',
                      value: overview.totalCopies ?? overview.kpis?.total_copies ?? 0,
                      sub: `${overview.availableCopies ?? overview.kpis?.available_copies ?? 0} Avail • ${
                        overview.issuedCopies ?? overview.kpis?.issued_copies ?? 0
                      } Issued`,
                      variant: 'success',
                    },
                    {
                      label: 'Catalog Valuation',
                      value: formatCurrency(
                        overview.totalValuation ?? overview.kpis?.total_valuation
                      ),
                      variant: 'dark',
                    },
                    {
                      label: 'Active Members',
                      value: overview.activeMembersCount ?? overview.kpis?.active_members ?? 0,
                      variant: 'primary',
                    },
                    {
                      label: 'Overdue Loans',
                      value: overview.overdueLoansCount ?? overview.kpis?.overdue_loans ?? 0,
                      variant:
                        Number(overview.overdueLoansCount ?? overview.kpis?.overdue_loans ?? 0) > 0
                          ? 'danger'
                          : 'success',
                    },
                    {
                      label: 'Active Reservations',
                      value:
                        overview.activeReservationsCount ??
                        overview.kpis?.active_reservations ??
                        0,
                      variant: 'warning',
                    },
                    {
                      label: 'Unpaid / Collected Fines',
                      value: formatCurrency(
                        overview.unpaidFinesAmount ?? overview.kpis?.unpaid_fines_amount
                      ),
                      sub: `Collected: ${formatCurrency(
                        overview.collectedFinesAmount ?? overview.kpis?.collected_fines_amount
                      )}`,
                      variant: 'danger',
                    },
                  ].map((kpi) => (
                    <Col sm={6} lg={3} key={kpi.label}>
                      <Card className="shadow-sm h-100">
                        <Card.Body>
                          <div className="text-muted small fw-semibold mb-2">{kpi.label}</div>
                          <h4 className={`mb-0 fw-bold text-${kpi.variant}`}>{kpi.value}</h4>
                          {kpi.sub && <small className="text-muted d-block mt-1">{kpi.sub}</small>}
                        </Card.Body>
                      </Card>
                    </Col>
                  ))}
                </Row>

                <Row className="g-4">
                  {/* Category-wise Breakdown */}
                  <Col lg={6}>
                    <Card className="shadow-sm h-100">
                      <Card.Header className="bg-white">
                        <Card.Title as="h5" className="mb-0 fw-bold">
                          Top Categories by Inventory
                        </Card.Title>
                      </Card.Header>
                      <Card.Body className="p-0">
                        <Table striped bordered hover responsive className="align-middle mb-0">
                          <thead>
                            <tr>
                              <th>Category</th>
                              <th className="text-center">Titles</th>
                              <th className="text-center">Copies</th>
                              <th className="text-center">Issued</th>
                            </tr>
                          </thead>
                          <tbody>
                            {!Array.isArray(overview.byCategory) ||
                            overview.byCategory.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="text-center py-4 text-muted">
                                  No category inventory data available.
                                </td>
                              </tr>
                            ) : (
                              overview.byCategory.map((cat) => (
                                <tr key={cat.id}>
                                  <td>
                                    <Link
                                      to={`/admin/library/details/category/${encodeParam(cat.id)}`}
                                      className="fw-semibold text-decoration-none"
                                    >
                                      {cat.category_name}
                                    </Link>
                                    {cat.category_code && (
                                      <small className="text-muted ms-2">
                                        ({cat.category_code})
                                      </small>
                                    )}
                                  </td>
                                  <td className="text-center">{cat.titles_count ?? 0}</td>
                                  <td className="text-center fw-semibold">
                                    {cat.copies_count ?? 0}
                                  </td>
                                  <td className="text-center">
                                    <Badge bg="warning" text="dark">
                                      {cat.issued_count ?? 0}
                                    </Badge>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </Table>
                      </Card.Body>
                    </Card>
                  </Col>

                  {/* Overdue Loan Alerts */}
                  <Col lg={6}>
                    <Card className="shadow-sm h-100">
                      <Card.Header className="bg-white">
                        <Card.Title as="h5" className="mb-0 fw-bold">
                          Overdue Loan Alerts
                        </Card.Title>
                      </Card.Header>
                      <Card.Body className="p-0">
                        <Table striped bordered hover responsive className="align-middle mb-0">
                          <thead>
                            <tr>
                              <th>Loan / Book</th>
                              <th>Member</th>
                              <th>Due Date</th>
                              <th className="text-end">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {!Array.isArray(overview.overdueAlerts) ||
                            overview.overdueAlerts.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="text-center py-4 text-muted">
                                  No overdue loans right now.
                                </td>
                              </tr>
                            ) : (
                              overview.overdueAlerts.map((ov) => (
                                <tr key={ov.id}>
                                  <td>
                                    <div className="fw-semibold">{ov.book_title}</div>
                                    <small className="text-muted">
                                      {ov.circulation_no} • {ov.accession_no}
                                    </small>
                                  </td>
                                  <td>
                                    <div className="fw-semibold">{ov.member_name}</div>
                                    <small className="text-muted">{ov.library_card_no}</small>
                                  </td>
                                  <td>
                                    <div className="text-danger fw-semibold">
                                      {formatDate(ov.due_date)}
                                    </div>
                                    <Badge bg="danger">{ov.days_overdue}d overdue</Badge>
                                  </td>
                                  <td className="text-end">
                                    <Button
                                      variant="outline-primary"
                                      size="sm"
                                      onClick={() =>
                                        navigate(
                                          `/admin/library/details/circulation/${encodeParam(ov.id)}`
                                        )
                                      }
                                    >
                                      <i className="ti ti-eye"></i>
                                    </Button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </Table>
                      </Card.Body>
                    </Card>
                  </Col>
                </Row>
              </>
            ) : null}
          </Tab>
        )}
      </Tabs>

      <AddCatalogBookModal
        show={showAddBookModal}
        onHide={() => {
          setShowAddBookModal(false);
          setAddBookTargetLineKey(null);
        }}
        onBookCreated={handleCatalogBookCreated}
        isAllBranchesView={isAllBranchesView}
        branchVersion={branchVersion}
      />
    </div>
  );
};

export default LibraryAcquisitionsFinesAudits;
