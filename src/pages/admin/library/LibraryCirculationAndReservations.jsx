import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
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
  fetchLibraryPoliciesApi,
  fetchLibrariesApi,
  fetchLibraryBooksApi,
  fetchBookCopiesApi,
  fetchLibraryMembersApi,
  searchLibraryMemberCandidatesApi,
  enrollLibraryMemberApi,
  updateLibraryMemberApi,
  deleteLibraryMemberApi,
  fetchLibraryCirculationsApi,
  issueLibraryBookApi,
  renewLibraryLoanApi,
  returnLibraryBookApi,
  fetchLibraryReservationsApi,
  createLibraryReservationApi,
  allocateLibraryReservationApi,
  fulfillLibraryReservationApi,
  cancelLibraryReservationApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSectionsApi } from '../../../api/adminAcademic.api';
import usePermission from '../../../hooks/usePermission';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };
const MEMBERSHIP_STATUS_OPTIONS = ['ACTIVE', 'SUSPENDED', 'CLEARED'];

const getLocalTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDate = (val) => {
  if (!val) return '—';
  const str = String(val).trim();
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    const localDt = new Date(Number(y), Number(m) - 1, Number(d));
    return Number.isNaN(localDt.getTime()) ? '—' : localDt.toLocaleDateString('en-GB');
  }
  const dt = new Date(val);
  return Number.isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-GB');
};

const formatDateTime = (val) => {
  if (!val) return '—';
  const dt = new Date(val);
  return Number.isNaN(dt.getTime())
    ? '—'
    : `${dt.toLocaleDateString('en-GB')} ${dt.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
};

const formatStatusLabel = (code) =>
  String(code || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const resolveTabFromPath = (pathname, fallbackTab = 'circulation') => {
  if (pathname.includes('/library/members')) return 'members';
  if (pathname.includes('/library/reservations')) return 'reservations';
  if (pathname.includes('/library/circulation')) return 'circulation';
  if (['circulation', 'members', 'reservations'].includes(fallbackTab)) return fallbackTab;
  return 'circulation';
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

const extractArray = (res, nestedKey) => {
  if (Array.isArray(res?.data?.items)) return res.data.items;
  if (nestedKey && Array.isArray(res?.data?.[nestedKey])) return res.data[nestedKey];
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res)) return res;
  return [];
};

const getLoanBadgeVariant = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'RETURNED':
      return 'success';
    case 'ISSUED':
      return 'primary';
    case 'OVERDUE':
    case 'LOST_REPORTED':
      return 'danger';
    case 'DAMAGED_RETURN':
      return 'dark';
    default:
      return 'secondary';
  }
};

const getMemberRoleBadgeVariant = (role) => {
  switch (String(role || '').toUpperCase()) {
    case 'STUDENT':
      return 'primary';
    case 'TEACHER':
      return 'info';
    default:
      return 'secondary';
  }
};

const getMemberStatusBadgeVariant = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'ACTIVE':
      return 'success';
    case 'SUSPENDED':
      return 'danger';
    default:
      return 'secondary';
  }
};

const getReservationBadgeVariant = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'READY_FOR_PICKUP':
      return 'success';
    case 'QUEUED':
      return 'info';
    case 'FULFILLED':
      return 'primary';
    default:
      return 'secondary';
  }
};

const ServerPaginationFooter = ({
  pagination,
  loading = false,
  onPageChange,
  onLimitChange,
  itemLabel = 'records',
}) => {
  const { total, page, limit, totalPages } = pagination;
  const startRecord = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRecord = Math.min(page * limit, total);
  const pageRange = useMemo(() => getPaginationRange(page, totalPages), [page, totalPages]);

  return (
    <Card.Footer className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-3 py-3">
      <Stack direction="horizontal" gap={3} className="flex-wrap">
        <span className="text-muted">
          {total === 0 ? (
            `Showing 0 of 0 ${itemLabel}`
          ) : (
            <>
              Showing <strong>{startRecord}</strong>–<strong>{endRecord}</strong> of{' '}
              <strong>{total}</strong> {itemLabel}
            </>
          )}
        </span>
        <Stack direction="horizontal" gap={2}>
          <span className="text-muted">Rows:</span>
          <Form.Select
            aria-label="Rows per page"
            style={{ width: 'auto' }}
            value={limit}
            disabled={loading}
            onChange={(e) => onLimitChange(Number(e.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </Form.Select>
        </Stack>
      </Stack>

      <Pagination className="mb-0">
        <Pagination.Prev disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}>
          Prev
        </Pagination.Prev>
        {pageRange.map((p, idx) =>
          p === '...' ? (
            <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
          ) : (
            <Pagination.Item
              key={p}
              active={Number(p) === page}
              disabled={loading}
              onClick={() => onPageChange(Number(p))}
            >
              {p}
            </Pagination.Item>
          )
        )}
        <Pagination.Next
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Pagination.Next>
      </Pagination>
    </Card.Footer>
  );
};

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const LibraryCirculationAndReservations = ({ defaultTab = 'members' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth || {});
  const { can, isSuperAdmin } = usePermission();

  // Granular RBAC
  const canViewCirculation = can('library/circulation', 'view');
  const canAddCirculation = can('library/circulation', 'add');
  const canEditCirculation = can('library/circulation', 'edit');

  const canViewMembers = can('library/members', 'view');
  const canAddMember = can('library/members', 'add');
  const canEditMember = can('library/members', 'edit');
  const canDeleteMember = can('library/members', 'delete');

  const canViewReservations = can('library/reservations', 'view');
  const canAddReservation = can('library/reservations', 'add');
  const canEditReservation = can('library/reservations', 'edit');

  // Multi-branch "All Branches" guard for Super Admin
  const isMultiBranch =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';
  const [activeBranchId, setActiveBranchId] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all'
  );
  const isAllBranchesView =
    isMultiBranch && isSuperAdmin && (!activeBranchId || activeBranchId === 'all');

  const requestedTab = resolveTabFromPath(location.pathname, defaultTab);
  const activeTab = useMemo(() => {
    if (requestedTab === 'members' && canViewMembers) return 'members';
    if (requestedTab === 'circulation' && canViewCirculation) return 'circulation';
    if (requestedTab === 'reservations' && canViewReservations) return 'reservations';
    if (canViewMembers) return 'members';
    if (canViewCirculation) return 'circulation';
    if (canViewReservations) return 'reservations';
    return requestedTab;
  }, [requestedTab, canViewCirculation, canViewMembers, canViewReservations]);

  const handleTabSelect = (tabKey) => {
    if (tabKey === 'members') navigate('/admin/library/members');
    else if (tabKey === 'reservations') navigate('/admin/library/reservations');
    else navigate('/admin/library/circulation');
  };

  const [modalTodayStr, setModalTodayStr] = useState(() => getLocalTodayStr());
  const [branchVersion, setBranchVersion] = useState(0);

  // Request sequence refs to prevent stale async responses from overwriting newer state
  const circReqSeq = useRef(0);
  const memberReqSeq = useRef(0);
  const resvReqSeq = useRef(0);
  const activeMembersSeqRef = useRef(0);
  const copySearchSeqRef = useRef(0);
  const candidatesSeqRef = useRef(0);
  const policySearchSeqRef = useRef(0);
  const librarySearchSeqRef = useRef(0);
  const bookSearchSeqRef = useRef(0);
  const enrollSectionsSeqRef = useRef(0);
  const issueSectionsSeqRef = useRef(0);
  const resvSectionsSeqRef = useRef(0);

  // Synchronous double-submit locks for all 9 modals
  const issuingRef = useRef(false);
  const returningRef = useRef(false);
  const renewingRef = useRef(false);
  const enrollingRef = useRef(false);
  const savingMemberRef = useRef(false);
  const deletingMemberRef = useRef(false);
  const creatingResvRef = useRef(false);
  const fulfillingRef = useRef(false);
  const cancellingResvRef = useRef(false);

  // Skip initial mount on debounced search effects
  const circSearchMountedRef = useRef(false);
  const memberSearchMountedRef = useRef(false);
  const resvSearchMountedRef = useRef(false);

  // Schema ENUM options (loaded once)
  const [schemaOptions, setSchemaOptions] = useState({
    memberTypes: [],
    membershipStatuses: [],
    returnConditions: [],
    loanStatuses: [],
    reservationStatuses: [],
  });

  useEffect(() => {
    let active = true;
    fetchLibraryOptionsApi()
      .then((res) => {
        if (!active) return;
        const opts = res?.data || {};
        const norm = (arr) =>
          Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
        setSchemaOptions({
          memberTypes: norm(opts.memberTypes),
          membershipStatuses: norm(opts.membershipStatuses),
          returnConditions: norm(opts.returnConditions),
          loanStatuses: norm(opts.loanStatuses),
          reservationStatuses: norm(opts.reservationStatuses),
        });
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.message || 'Failed to load library dropdown options.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // =========================================================
  // TAB 1: CIRCULATION DESK STATE & SERVER PAGINATION
  // =========================================================
  const [circulations, setCirculations] = useState([]);
  const [circPagination, setCircPagination] = useState(EMPTY_PAGINATION);
  const [circLoading, setCircLoading] = useState(false);
  const [circSearchInput, setCircSearchInput] = useState('');
  const [circSearch, setCircSearch] = useState('');
  const [circStatusFilter, setCircStatusFilter] = useState('');
  const [circPage, setCircPage] = useState(1);
  const [circLimit, setCircLimit] = useState(10);

  useEffect(() => {
    if (!circSearchMountedRef.current) {
      circSearchMountedRef.current = true;
      return undefined;
    }
    const t = setTimeout(() => {
      setCircSearch(circSearchInput.trim());
      setCircPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [circSearchInput]);

  const loadCirculations = useCallback(async () => {
    if (!canViewCirculation) return;
    const reqId = ++circReqSeq.current;
    try {
      setCircLoading(true);
      const res = await fetchLibraryCirculationsApi({
        page: circPage,
        limit: circLimit,
        search: circSearch,
        loan_status: circStatusFilter,
      });
      if (reqId !== circReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, circPage, circLimit);
      setCirculations(parsed.items);
      setCircPagination(parsed.pagination);
      if (parsed.pagination.page > 0 && parsed.pagination.page < circPage) {
        setCircPage(parsed.pagination.page);
      }
    } catch (err) {
      if (reqId !== circReqSeq.current) return;
      toast.error(err?.message || 'Failed to load circulation records.');
    } finally {
      if (reqId === circReqSeq.current) {
        setCircLoading(false);
      }
    }
  }, [canViewCirculation, circPage, circLimit, circSearch, circStatusFilter]);

  useEffect(() => {
    if (activeTab !== 'circulation') return undefined;
    const timer = setTimeout(() => {
      loadCirculations();
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, loadCirculations, branchVersion]);

  // =========================================================
  // TAB 2: LIBRARY MEMBERS STATE & SERVER PAGINATION
  // =========================================================
  const [members, setMembers] = useState([]);
  const [memberPagination, setMemberPagination] = useState(EMPTY_PAGINATION);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberSearchInput, setMemberSearchInput] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberTypeFilter, setMemberTypeFilter] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState('');
  const [memberPage, setMemberPage] = useState(1);
  const [memberLimit, setMemberLimit] = useState(10);

  useEffect(() => {
    if (!memberSearchMountedRef.current) {
      memberSearchMountedRef.current = true;
      return undefined;
    }
    const t = setTimeout(() => {
      setMemberSearch(memberSearchInput.trim());
      setMemberPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [memberSearchInput]);

  const loadMembers = useCallback(async () => {
    if (!canViewMembers) return;
    const reqId = ++memberReqSeq.current;
    try {
      setMembersLoading(true);
      const res = await fetchLibraryMembersApi({
        page: memberPage,
        limit: memberLimit,
        search: memberSearch,
        member_type: memberTypeFilter,
        membership_status: memberStatusFilter,
      });
      if (reqId !== memberReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, memberPage, memberLimit);
      setMembers(parsed.items);
      setMemberPagination(parsed.pagination);
      if (parsed.pagination.page > 0 && parsed.pagination.page < memberPage) {
        setMemberPage(parsed.pagination.page);
      }
    } catch (err) {
      if (reqId !== memberReqSeq.current) return;
      toast.error(err?.message || 'Failed to load library members.');
    } finally {
      if (reqId === memberReqSeq.current) {
        setMembersLoading(false);
      }
    }
  }, [canViewMembers, memberPage, memberLimit, memberSearch, memberTypeFilter, memberStatusFilter]);

  useEffect(() => {
    if (activeTab !== 'members') return undefined;
    const timer = setTimeout(() => {
      loadMembers();
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, loadMembers, branchVersion]);

  // =========================================================
  // TAB 3: RESERVATION HOLD QUEUE STATE & SERVER PAGINATION
  // =========================================================
  const [reservations, setReservations] = useState([]);
  const [resvPagination, setResvPagination] = useState(EMPTY_PAGINATION);
  const [resvLoading, setResvLoading] = useState(false);
  const [resvSearchInput, setResvSearchInput] = useState('');
  const [resvSearch, setResvSearch] = useState('');
  const [resvStatusFilter, setResvStatusFilter] = useState('');
  const [resvPage, setResvPage] = useState(1);
  const [resvLimit, setResvLimit] = useState(10);

  useEffect(() => {
    if (!resvSearchMountedRef.current) {
      resvSearchMountedRef.current = true;
      return undefined;
    }
    const t = setTimeout(() => {
      setResvSearch(resvSearchInput.trim());
      setResvPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [resvSearchInput]);

  const loadReservations = useCallback(async () => {
    if (!canViewReservations) return;
    const reqId = ++resvReqSeq.current;
    try {
      setResvLoading(true);
      const res = await fetchLibraryReservationsApi({
        page: resvPage,
        limit: resvLimit,
        search: resvSearch,
        status: resvStatusFilter,
      });
      if (reqId !== resvReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, resvPage, resvLimit);
      setReservations(parsed.items);
      setResvPagination(parsed.pagination);
      if (parsed.pagination.page > 0 && parsed.pagination.page < resvPage) {
        setResvPage(parsed.pagination.page);
      }
    } catch (err) {
      if (reqId !== resvReqSeq.current) return;
      toast.error(err?.message || 'Failed to load reservation queue.');
    } finally {
      if (reqId === resvReqSeq.current) {
        setResvLoading(false);
      }
    }
  }, [canViewReservations, resvPage, resvLimit, resvSearch, resvStatusFilter]);

  useEffect(() => {
    if (activeTab !== 'reservations') return undefined;
    const timer = setTimeout(() => {
      loadReservations();
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, loadReservations, branchVersion]);

  // =========================================================
  // ISSUE BOOK MODAL + ASYNC TYPEAHEADS
  // =========================================================
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [issueMemberType, setIssueMemberType] = useState('');
  const [issueClassId, setIssueClassId] = useState('');
  const [issueSectionId, setIssueSectionId] = useState('');
  const [issueSectionsList, setIssueSectionsList] = useState([]);
  const [issueSelectedMember, setIssueSelectedMember] = useState([]);
  const [issueSelectedCopy, setIssueSelectedCopy] = useState([]);
  const [issueScanCode, setIssueScanCode] = useState('');
  const [issueDueDate, setIssueDueDate] = useState('');
  const [issueRemarks, setIssueRemarks] = useState('');

  const [memberPickerOptions, setMemberPickerOptions] = useState([]);
  const [memberPickerLoading, setMemberPickerLoading] = useState(false);
  const [copyPickerOptions, setCopyPickerOptions] = useState([]);
  const [copyPickerLoading, setCopyPickerLoading] = useState(false);

  const searchActiveMembers = useCallback(async (query = '', filters = {}) => {
    const reqId = ++activeMembersSeqRef.current;
    try {
      setMemberPickerLoading(true);
      const res = await fetchLibraryMembersApi({
        membership_status: 'ACTIVE',
        member_type: filters.memberType || undefined,
        class_id: filters.memberType === 'STUDENT' && filters.classId ? filters.classId : undefined,
        section_id:
          filters.memberType === 'STUDENT' && filters.classId && filters.sectionId
            ? filters.sectionId
            : undefined,
        search: query,
        page: 1,
        limit: 50,
      });
      if (reqId !== activeMembersSeqRef.current) return;
      const items = extractArray(res);
      setMemberPickerOptions(
        items.map((m) => {
          const clsInfo =
            m.member_type === 'STUDENT' && m.class_name
              ? ` | Class ${m.class_name}${m.section_name ? `-${m.section_name}` : ''}`
              : '';
          return {
            id: String(m.id),
            label: `${m.library_card_no} — ${m.member_name} (${formatStatusLabel(m.member_type)}${clsInfo}) [Loans: ${m.active_loans_count ?? 0}/${m.max_books_allowed ?? 0}]`,
            raw: m,
          };
        })
      );
    } catch {
      if (reqId === activeMembersSeqRef.current) {
        setMemberPickerOptions([]);
      }
    } finally {
      if (reqId === activeMembersSeqRef.current) {
        setMemberPickerLoading(false);
      }
    }
  }, []);

  const searchIssuableCopies = useCallback(async (query = '') => {
    const reqId = ++copySearchSeqRef.current;
    try {
      setCopyPickerLoading(true);
      const res = await fetchBookCopiesApi({
        search: query,
        issuable_only: 1,
        page: 1,
        limit: 25,
      });
      if (reqId !== copySearchSeqRef.current) return;
      const items = extractArray(res).filter(
        (cp) =>
          ['AVAILABLE', 'RESERVED_HOLD'].includes(cp.availability_status) &&
          Number(cp.is_reference_only) !== 1
      );
      setCopyPickerOptions(
        items.map((cp) => ({
          id: String(cp.id),
          label: `${cp.accession_no} — ${cp.book_title} (${formatStatusLabel(cp.availability_status)})`,
          raw: cp,
        }))
      );
    } catch {
      if (reqId === copySearchSeqRef.current) {
        setCopyPickerOptions([]);
      }
    } finally {
      if (reqId === copySearchSeqRef.current) {
        setCopyPickerLoading(false);
      }
    }
  }, []);

  const openIssueModal = () => {
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before issuing a book.');
      return;
    }
    setModalTodayStr(getLocalTodayStr());
    setIssueMemberType('');
    setIssueClassId('');
    setIssueSectionId('');
    setIssueSectionsList([]);
    setIssueSelectedMember([]);
    setIssueSelectedCopy([]);
    setIssueScanCode('');
    setIssueDueDate('');
    setIssueRemarks('');
    setIssueModalOpen(true);
    searchActiveMembers('', {});
    searchIssuableCopies('');
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    if (issuing || issuingRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before issuing a book.');
      return;
    }
    const memberId = issueSelectedMember[0]?.id;
    const copyId = issueSelectedCopy[0]?.id;
    const trimmedScan = issueScanCode.trim();

    if (!memberId) {
      toast.error('Please select an active library member.');
      return;
    }
    if (!copyId && !trimmedScan) {
      toast.error('Please select a physical copy or enter/scan an Accession No. or Barcode.');
      return;
    }

    try {
      issuingRef.current = true;
      setIssuing(true);
      const res = await issueLibraryBookApi({
        member_id: Number(memberId),
        copy_id: !trimmedScan && copyId ? Number(copyId) : undefined,
        accession_no_or_barcode: trimmedScan || undefined,
        due_date: issueDueDate || undefined,
        remarks: issueRemarks.trim() || undefined,
      });
      toast.success(
        `Book issued! Loan No: ${res?.data?.circulation_no || ''} (Due: ${formatDate(res?.data?.due_date)})`
      );
      setIssueModalOpen(false);
      loadCirculations();
    } catch (err) {
      toast.error(err?.message || 'Failed to issue book.');
    } finally {
      issuingRef.current = false;
      setIssuing(false);
    }
  };

  // =========================================================
  // RETURN BOOK MODAL
  // =========================================================
  const [returnModal, setReturnModal] = useState({
    open: false,
    circulation: null,
    return_condition: 'GOOD',
    damage_fine_amount: '',
    remarks: '',
  });
  const [returning, setReturning] = useState(false);

  const openReturnModal = (circ) => {
    setModalTodayStr(getLocalTodayStr());
    const defaultCondition = schemaOptions.returnConditions.includes('GOOD')
      ? 'GOOD'
      : schemaOptions.returnConditions[0] || '';
    setReturnModal({
      open: true,
      circulation: circ,
      return_condition: defaultCondition,
      damage_fine_amount: '',
      remarks: '',
    });
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    if (returning || returningRef.current) return;
    if (!returnModal.circulation) return;
    if (!returnModal.return_condition) {
      toast.error('Please select the physical return condition.');
      return;
    }
    const isDamageOrLost =
      returnModal.return_condition === 'DAMAGED' || returnModal.return_condition === 'LOST';
    const payload = {
      return_condition: returnModal.return_condition,
      remarks: returnModal.remarks.trim() || undefined,
    };
    if (isDamageOrLost && returnModal.damage_fine_amount !== '') {
      const parsedPenalty = Number(returnModal.damage_fine_amount);
      if (Number.isNaN(parsedPenalty) || parsedPenalty < 0) {
        toast.error('Please enter a valid non-negative damage/lost fine amount.');
        return;
      }
      payload.damage_fine_amount = parsedPenalty;
    }
    try {
      returningRef.current = true;
      setReturning(true);
      const res = await returnLibraryBookApi(returnModal.circulation.id, payload);
      const fineAmt = Number(res?.data?.fine_amount || 0);
      const promoted = res?.data?.promoted_reservation_id;
      toast.success(
        `Book returned (${formatStatusLabel(res?.data?.loan_status)}).${
          fineAmt > 0 ? ` Fine assessed: ₹${fineAmt.toFixed(2)}.` : ''
        }${promoted ? ' Copy auto-allocated to next queued reservation.' : ''}`
      );
      setReturnModal((prev) => ({
        ...prev,
        open: false,
        circulation: null,
        damage_fine_amount: '',
        remarks: '',
      }));
      loadCirculations();
    } catch (err) {
      toast.error(err?.message || 'Failed to process book return.');
    } finally {
      returningRef.current = false;
      setReturning(false);
    }
  };

  // =========================================================
  // RENEW LOAN CONFIRMATION MODAL
  // =========================================================
  const [renewModal, setRenewModal] = useState({ open: false, circulation: null, remarks: '' });
  const [renewing, setRenewing] = useState(false);

  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    if (renewing || renewingRef.current) return;
    if (!renewModal.circulation) return;
    try {
      renewingRef.current = true;
      setRenewing(true);
      const res = await renewLibraryLoanApi(renewModal.circulation.id, {
        remarks: renewModal.remarks.trim() || undefined,
      });
      toast.success(`Loan renewed! New due date: ${formatDate(res?.data?.new_due_date)}`);
      setRenewModal({ open: false, circulation: null, remarks: '' });
      loadCirculations();
    } catch (err) {
      toast.error(err?.message || 'Failed to renew loan.');
    } finally {
      renewingRef.current = false;
      setRenewing(false);
    }
  };

  // =========================================================
  // ENROLL MEMBER MODAL + CANDIDATE ASYNC TYPEAHEAD
  // =========================================================
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollMemberType, setEnrollMemberType] = useState('STUDENT');
  const [enrollClassId, setEnrollClassId] = useState('');
  const [enrollSectionId, setEnrollSectionId] = useState('');
  const [enrollSelectedCandidate, setEnrollSelectedCandidate] = useState([]);
  const [enrollSelectedPolicy, setEnrollSelectedPolicy] = useState([]);
  const [enrollCardNo, setEnrollCardNo] = useState('');

  const [classesList, setClassesList] = useState([]);
  const [sectionsList, setSectionsList] = useState([]);
  const [candidateOptions, setCandidateOptions] = useState([]);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [policyOptions, setPolicyOptions] = useState([]);
  const [policyLoading, setPolicyLoading] = useState(false);

  const loadClasses = useCallback(async () => {
    try {
      const clsRes = await fetchClassesApi().catch(() => ({ data: [] }));
      setClassesList(extractArray(clsRes, 'classes'));
    } catch {
      setClassesList([]);
    }
  }, []);

  const loadSectionsForClass = useCallback(async (classId) => {
    const reqId = ++enrollSectionsSeqRef.current;
    if (!classId) {
      setSectionsList([]);
      return;
    }
    try {
      const secRes = await fetchSectionsApi(classId).catch(() => ({ data: [] }));
      if (reqId !== enrollSectionsSeqRef.current) return;
      setSectionsList(extractArray(secRes, 'sections'));
    } catch {
      if (reqId === enrollSectionsSeqRef.current) {
        setSectionsList([]);
      }
    }
  }, []);

  const searchCandidates = useCallback(
    async (query = '', overrides = {}) => {
      const reqId = ++candidatesSeqRef.current;
      const targetType = overrides.memberType ?? enrollMemberType;
      const targetClass = overrides.classId !== undefined ? overrides.classId : enrollClassId;
      const targetSection = overrides.sectionId !== undefined ? overrides.sectionId : enrollSectionId;
      if (!targetType) {
        setCandidateOptions([]);
        setCandidateLoading(false);
        return;
      }
      if (targetType === 'STUDENT' && !targetClass) {
        setCandidateOptions([]);
        setCandidateLoading(false);
        return;
      }
      try {
        setCandidateLoading(true);
        const res = await searchLibraryMemberCandidatesApi({
          member_type: targetType,
          class_id: targetType === 'STUDENT' && targetClass ? targetClass : undefined,
          section_id: targetType === 'STUDENT' && targetSection ? targetSection : undefined,
          search: query,
          limit: 100,
        });
        if (reqId !== candidatesSeqRef.current) return;
        const list = extractArray(res);
        setCandidateOptions(
          list.map((c) => {
            const extra =
              targetType === 'STUDENT' && c.class_name
                ? ` — Class ${c.class_name}${c.section_name ? `-${c.section_name}` : ''}`
                : '';
            const idPart = c.identifier ? ` (${c.identifier})` : '';
            const enrolledTag = c.existing_member_id
              ? ` — Already Enrolled${c.existing_card_no ? ` (${c.existing_card_no})` : ''}`
              : '';
            return {
              id: String(c.id),
              label: `${c.display_name}${idPart}${extra}${enrolledTag}`,
              disabled: Boolean(c.existing_member_id),
              raw: c,
            };
          })
        );
      } catch (err) {
        if (reqId === candidatesSeqRef.current) {
          setCandidateOptions([]);
          toast.error(err?.message || 'Failed to load available persons.');
        }
      } finally {
        if (reqId === candidatesSeqRef.current) {
          setCandidateLoading(false);
        }
      }
    },
    [enrollMemberType, enrollClassId, enrollSectionId]
  );

  const searchPoliciesByType = useCallback(async (memberType, query = '') => {
    const reqId = ++policySearchSeqRef.current;
    try {
      setPolicyLoading(true);
      const res = await fetchLibraryPoliciesApi({
        member_type: memberType || undefined,
        search: query,
        page: 1,
        limit: 50,
      });
      if (reqId !== policySearchSeqRef.current) return;
      const list = extractArray(res);
      setPolicyOptions(
        list.map((p) => {
          const typePrefix = p.member_type ? `${formatStatusLabel(p.member_type)} — ` : '';
          const loanDays = p.loan_duration_days ?? p.max_loan_days ?? 0;
          return {
            id: String(p.id),
            label: `${typePrefix}${p.policy_name} (${p.max_books_allowed ?? 0} books / ${loanDays} days)`,
            raw: p,
          };
        })
      );
    } catch {
      if (reqId === policySearchSeqRef.current) {
        setPolicyOptions([]);
      }
    } finally {
      if (reqId === policySearchSeqRef.current) {
        setPolicyLoading(false);
      }
    }
  }, []);

  const openEnrollModal = () => {
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before enrolling a member.');
      return;
    }
    setModalTodayStr(getLocalTodayStr());
    const defaultType = schemaOptions.memberTypes[0] || '';
    setEnrollMemberType(defaultType);
    setEnrollClassId('');
    setEnrollSectionId('');
    setSectionsList([]);
    setCandidateOptions([]);
    setEnrollSelectedCandidate([]);
    setEnrollSelectedPolicy([]);
    setEnrollCardNo('');
    setEnrollModalOpen(true);
    loadClasses();
    if (defaultType && defaultType !== 'STUDENT') {
      searchCandidates('', { memberType: defaultType, classId: '', sectionId: '' });
    }
    if (defaultType) {
      searchPoliciesByType(defaultType, '');
    } else {
      setPolicyOptions([]);
    }
  };

  const handleEnrollSubmit = async (e) => {
    e.preventDefault();
    if (enrolling || enrollingRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before enrolling a member.');
      return;
    }
    const refId = enrollSelectedCandidate[0]?.id;
    const policyId = enrollSelectedPolicy[0]?.id;

    if (!enrollMemberType) {
      toast.error('Please select a member type.');
      return;
    }
    if (enrollMemberType === 'STUDENT' && !enrollClassId) {
      toast.error('Please select a class first.');
      return;
    }
    if (!refId) {
      toast.error('Please select a person to enroll.');
      return;
    }
    if (!policyId) {
      toast.error('Please select a borrowing policy.');
      return;
    }

    try {
      enrollingRef.current = true;
      setEnrolling(true);
      await enrollLibraryMemberApi({
        member_type: enrollMemberType,
        member_ref_id: Number(refId),
        policy_id: Number(policyId),
        library_card_no: enrollCardNo.trim() || undefined,
      });
      toast.success('Library member enrolled successfully.');
      setEnrollModalOpen(false);
      loadMembers();
    } catch (err) {
      toast.error(err?.message || 'Failed to enroll library member.');
    } finally {
      enrollingRef.current = false;
      setEnrolling(false);
    }
  };

  // =========================================================
  // EDIT MEMBER MODAL
  // =========================================================
  const [editMemberModal, setEditMemberModal] = useState({
    open: false,
    member: null,
    selectedPolicy: [],
    membership_status: 'ACTIVE',
    library_card_no: '',
  });
  const [savingMember, setSavingMember] = useState(false);

  const openEditMemberModal = (member) => {
    const typePrefix = member.member_type ? `${formatStatusLabel(member.member_type)} — ` : '';
    setEditMemberModal({
      open: true,
      member,
      selectedPolicy: member.policy_id
        ? [
            {
              id: String(member.policy_id),
              label: `${typePrefix}${member.policy_name} (${member.max_books_allowed ?? 0} books / ${member.max_loan_days ?? 0} days)`,
            },
          ]
        : [],
      membership_status: member.membership_status || 'ACTIVE',
      library_card_no: member.library_card_no || '',
    });
    searchPoliciesByType(member.member_type, '');
  };

  const handleEditMemberSubmit = async (e) => {
    e.preventDefault();
    if (savingMember || savingMemberRef.current) return;
    if (!editMemberModal.member) return;
    const policyId = editMemberModal.selectedPolicy[0]?.id;
    if (!policyId) {
      toast.error('Please select a borrowing policy.');
      return;
    }
    try {
      savingMemberRef.current = true;
      setSavingMember(true);
      await updateLibraryMemberApi(editMemberModal.member.id, {
        policy_id: Number(policyId),
        membership_status: editMemberModal.membership_status,
        library_card_no: editMemberModal.library_card_no.trim() || undefined,
      });
      toast.success('Library member updated successfully.');
      setEditMemberModal((prev) => ({ ...prev, open: false, member: null }));
      loadMembers();
    } catch (err) {
      toast.error(err?.message || 'Failed to update library member.');
    } finally {
      savingMemberRef.current = false;
      setSavingMember(false);
    }
  };

  // =========================================================
  // DELETE MEMBER CONFIRMATION MODAL
  // =========================================================
  const [deleteMemberModal, setDeleteMemberModal] = useState({ open: false, member: null });
  const [deletingMember, setDeletingMember] = useState(false);

  const handleDeleteMemberConfirm = async () => {
    if (deletingMember || deletingMemberRef.current) return;
    if (!deleteMemberModal.member) return;
    try {
      deletingMemberRef.current = true;
      setDeletingMember(true);
      await deleteLibraryMemberApi(deleteMemberModal.member.id);
      toast.success('Library member deleted.');
      setDeleteMemberModal({ open: false, member: null });
      loadMembers();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete library member.');
    } finally {
      deletingMemberRef.current = false;
      setDeletingMember(false);
    }
  };

  // =========================================================
  // RESERVATION MODALS (QUEUE, FULFILL, CANCEL) + ASYNC TYPEAHEADS
  // =========================================================
  const [resvModalOpen, setResvModalOpen] = useState(false);
  const [creatingResv, setCreatingResv] = useState(false);
  const [resvSelectedLibrary, setResvSelectedLibrary] = useState([]);
  const [resvSelectedBook, setResvSelectedBook] = useState([]);
  const [resvMemberType, setResvMemberType] = useState('');
  const [resvClassId, setResvClassId] = useState('');
  const [resvSectionId, setResvSectionId] = useState('');
  const [resvSectionsList, setResvSectionsList] = useState([]);
  const [resvSelectedMember, setResvSelectedMember] = useState([]);
  const [resvNotes, setResvNotes] = useState('');

  const [libraryPickerOptions, setLibraryPickerOptions] = useState([]);
  const [libraryPickerLoading, setLibraryPickerLoading] = useState(false);
  const [bookPickerOptions, setBookPickerOptions] = useState([]);
  const [bookPickerLoading, setBookPickerLoading] = useState(false);

  const searchLibraries = useCallback(async (query = '') => {
    const reqId = ++librarySearchSeqRef.current;
    try {
      setLibraryPickerLoading(true);
      const res = await fetchLibrariesApi({ search: query, page: 1, limit: 25 });
      if (reqId !== librarySearchSeqRef.current) return;
      const items = extractArray(res);
      setLibraryPickerOptions(
        items.map((l) => ({
          id: String(l.id),
          label: `${l.library_name}${l.library_code ? ` (${l.library_code})` : ''}`,
          raw: l,
        }))
      );
    } catch {
      if (reqId === librarySearchSeqRef.current) {
        setLibraryPickerOptions([]);
      }
    } finally {
      if (reqId === librarySearchSeqRef.current) {
        setLibraryPickerLoading(false);
      }
    }
  }, []);

  const searchBooks = useCallback(async (query = '') => {
    const reqId = ++bookSearchSeqRef.current;
    try {
      setBookPickerLoading(true);
      const res = await fetchLibraryBooksApi({ search: query, page: 1, limit: 25 });
      if (reqId !== bookSearchSeqRef.current) return;
      const items = extractArray(res);
      setBookPickerOptions(
        items.map((b) => ({
          id: String(b.id),
          label: `${b.title} (Avail: ${b.available_copies ?? 0}/${b.total_copies ?? 0})`,
          raw: b,
        }))
      );
    } catch {
      if (reqId === bookSearchSeqRef.current) {
        setBookPickerOptions([]);
      }
    } finally {
      if (reqId === bookSearchSeqRef.current) {
        setBookPickerLoading(false);
      }
    }
  }, []);

  const openResvModal = () => {
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before queuing a reservation.');
      return;
    }
    setResvSelectedLibrary([]);
    setResvSelectedBook([]);
    setResvMemberType('');
    setResvClassId('');
    setResvSectionId('');
    setResvSectionsList([]);
    setResvSelectedMember([]);
    setResvNotes('');
    setResvModalOpen(true);
    searchLibraries('');
    searchBooks('');
    searchActiveMembers('', {});
  };

  const handleCreateReservationSubmit = async (e) => {
    e.preventDefault();
    if (creatingResv || creatingResvRef.current) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before queuing a reservation.');
      return;
    }
    const libraryId = resvSelectedLibrary[0]?.id;
    const bookId = resvSelectedBook[0]?.id;
    const memberId = resvSelectedMember[0]?.id;

    if (!libraryId || !bookId || !memberId) {
      toast.error('Please select campus library, book title, and active member.');
      return;
    }

    try {
      creatingResvRef.current = true;
      setCreatingResv(true);
      const res = await createLibraryReservationApi({
        library_id: Number(libraryId),
        book_id: Number(bookId),
        member_id: Number(memberId),
        notes: resvNotes.trim() || undefined,
      });
      toast.success(res?.message || 'Reservation created.');
      setResvModalOpen(false);
      loadReservations();
    } catch (err) {
      toast.error(err?.message || 'Failed to queue reservation.');
    } finally {
      creatingResvRef.current = false;
      setCreatingResv(false);
    }
  };

  const [allocatingResvId, setAllocatingResvId] = useState(null);
  const handleAllocateReservation = async (resvId) => {
    try {
      setAllocatingResvId(resvId);
      const res = await allocateLibraryReservationApi(resvId);
      toast.success(res?.message || 'Copy allocated for pickup.');
      loadReservations();
    } catch (err) {
      toast.error(err?.message || 'Failed to allocate copy.');
    } finally {
      setAllocatingResvId(null);
    }
  };

  const [fulfillModal, setFulfillModal] = useState({
    open: false,
    reservation: null,
    due_date: '',
    remarks: '',
  });
  const [fulfilling, setFulfilling] = useState(false);

  const handleFulfillSubmit = async (e) => {
    e.preventDefault();
    if (fulfilling || fulfillingRef.current) return;
    if (!fulfillModal.reservation) return;
    try {
      fulfillingRef.current = true;
      setFulfilling(true);
      const res = await fulfillLibraryReservationApi(fulfillModal.reservation.id, {
        due_date: fulfillModal.due_date || undefined,
        remarks: fulfillModal.remarks.trim() || undefined,
      });
      toast.success(res?.message || 'Reservation fulfilled and book issued.');
      setFulfillModal({ open: false, reservation: null, due_date: '', remarks: '' });
      loadReservations();
    } catch (err) {
      toast.error(err?.message || 'Failed to fulfill reservation.');
    } finally {
      fulfillingRef.current = false;
      setFulfilling(false);
    }
  };

  const [cancelResvModal, setCancelResvModal] = useState({ open: false, reservation: null });
  const [cancellingResv, setCancellingResv] = useState(false);

  const handleCancelReservationConfirm = async () => {
    if (cancellingResv || cancellingResvRef.current) return;
    if (!cancelResvModal.reservation) return;
    try {
      cancellingResvRef.current = true;
      setCancellingResv(true);
      const res = await cancelLibraryReservationApi(cancelResvModal.reservation.id);
      toast.success(res?.message || 'Reservation cancelled.');
      setCancelResvModal({ open: false, reservation: null });
      loadReservations();
    } catch (err) {
      toast.error(err?.message || 'Failed to cancel reservation.');
    } finally {
      cancellingResvRef.current = false;
      setCancellingResv(false);
    }
  };

  // Refresh active tab, close open modals & clear branch-scoped pickers when branch switcher changes
  useEffect(() => {
    const onBranchChange = () => {
      const nextBranch = localStorage.getItem('active_branch_id') || 'all';
      setActiveBranchId(nextBranch);

      circReqSeq.current += 1;
      memberReqSeq.current += 1;
      resvReqSeq.current += 1;
      activeMembersSeqRef.current += 1;
      copySearchSeqRef.current += 1;
      candidatesSeqRef.current += 1;
      policySearchSeqRef.current += 1;
      librarySearchSeqRef.current += 1;
      bookSearchSeqRef.current += 1;
      enrollSectionsSeqRef.current += 1;
      issueSectionsSeqRef.current += 1;
      resvSectionsSeqRef.current += 1;

      setIssueModalOpen(false);
      setEnrollModalOpen(false);
      setResvModalOpen(false);
      setEditMemberModal((prev) => ({ ...prev, open: false, member: null }));
      setReturnModal((prev) => ({
        ...prev,
        open: false,
        circulation: null,
        damage_fine_amount: '',
        remarks: '',
      }));
      setRenewModal({ open: false, circulation: null, remarks: '' });
      setFulfillModal({ open: false, reservation: null, due_date: '', remarks: '' });
      setDeleteMemberModal({ open: false, member: null });
      setCancelResvModal({ open: false, reservation: null });

      setCircPage(1);
      setMemberPage(1);
      setResvPage(1);
      setClassesList([]);
      setSectionsList([]);
      setIssueSectionsList([]);
      setResvSectionsList([]);
      setLibraryPickerOptions([]);
      setBookPickerOptions([]);
      setCopyPickerOptions([]);
      setPolicyOptions([]);
      setMemberPickerOptions([]);
      setCandidateOptions([]);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Option lists for Typeahead filters
  const loanStatusTypeaheadOptions = useMemo(
    () =>
      schemaOptions.loanStatuses.map((code) => ({
        id: code,
        label: formatStatusLabel(code),
      })),
    [schemaOptions.loanStatuses]
  );

  const memberTypeTypeaheadOptions = useMemo(
    () =>
      schemaOptions.memberTypes.map((code) => ({
        id: code,
        label: formatStatusLabel(code),
      })),
    [schemaOptions.memberTypes]
  );

  const membershipStatusTypeaheadOptions = useMemo(() => {
    const source =
      schemaOptions.membershipStatuses.length > 0
        ? schemaOptions.membershipStatuses
        : MEMBERSHIP_STATUS_OPTIONS;
    return source.map((code) => ({
      id: code,
      label: formatStatusLabel(code),
    }));
  }, [schemaOptions.membershipStatuses]);

  const reservationStatusTypeaheadOptions = useMemo(
    () =>
      schemaOptions.reservationStatuses.map((code) => ({
        id: code,
        label: formatStatusLabel(code),
      })),
    [schemaOptions.reservationStatuses]
  );

  const returnConditionOptions = useMemo(
    () =>
      schemaOptions.returnConditions.map((code) => ({
        id: code,
        label: formatStatusLabel(code),
      })),
    [schemaOptions.returnConditions]
  );

  const classOptions = useMemo(
    () =>
      classesList.map((c) => ({
        id: String(c.id),
        label: c.class_name || c.name || `Class #${c.id}`,
      })),
    [classesList]
  );

  const filteredSectionOptions = useMemo(() => {
    const filtered = enrollClassId
      ? sectionsList.filter((s) => !s.class_id || String(s.class_id) === String(enrollClassId))
      : sectionsList;
    return filtered.map((s) => ({
      id: String(s.id),
      label: s.section_name || s.name || `Section #${s.id}`,
    }));
  }, [sectionsList, enrollClassId]);

  const isRefreshing =
    (activeTab === 'members' && membersLoading) ||
    (activeTab === 'circulation' && circLoading) ||
    (activeTab === 'reservations' && resvLoading);

  const handleRefreshActiveTab = () => {
    if (activeTab === 'members') loadMembers();
    else if (activeTab === 'circulation') loadCirculations();
    else if (activeTab === 'reservations') loadReservations();
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-0 fw-bold">Members, Circulation &amp; Reservations</h3>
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
            branches. Select a specific campus branch from the header selector to enroll members,
            issue books, or queue reservations.
          </div>
        </Alert>
      )}

      <Tabs activeKey={activeTab} onSelect={handleTabSelect} className="mb-3">
        {/* TAB 1: LIBRARY MEMBERS */}
        {canViewMembers && (
          <Tab eventKey="members" title="Library Members">
            <Card className="mb-3">
              <Card.Body>
                <Row className="g-3 align-items-center">
                  <Col md={4}>
                    <InputGroup>
                      <InputGroup.Text>
                        <i className="ti ti-search" />
                      </InputGroup.Text>
                      <Form.Control
                        placeholder="Search Card No., Name, Admission No., Email..."
                        value={memberSearchInput}
                        onChange={(e) => setMemberSearchInput(e.target.value)}
                      />
                    </InputGroup>
                  </Col>
                  <Col md={2}>
                    <Typeahead
                      id="member-type-filter"
                      labelKey="label"
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={memberTypeTypeaheadOptions}
                      placeholder="Member type..."
                      clearButton
                      selected={memberTypeTypeaheadOptions.filter((o) => o.id === memberTypeFilter)}
                      onChange={(sel) => {
                        setMemberTypeFilter(sel[0]?.id || '');
                        setMemberPage(1);
                      }}
                    />
                  </Col>
                  <Col md={2}>
                    <Typeahead
                      id="member-status-filter"
                      labelKey="label"
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={membershipStatusTypeaheadOptions}
                      placeholder="Status..."
                      clearButton
                      selected={membershipStatusTypeaheadOptions.filter(
                        (o) => o.id === memberStatusFilter
                      )}
                      onChange={(sel) => {
                        setMemberStatusFilter(sel[0]?.id || '');
                        setMemberPage(1);
                      }}
                    />
                  </Col>
                  <Col md={4} className="d-flex justify-content-md-end gap-2">
                    {(memberSearchInput || memberTypeFilter || memberStatusFilter) && (
                      <Button
                        variant="outline-secondary"
                        onClick={() => {
                          setMemberSearchInput('');
                          setMemberSearch('');
                          setMemberTypeFilter('');
                          setMemberStatusFilter('');
                          setMemberPage(1);
                        }}
                      >
                        Reset
                      </Button>
                    )}
                    {canAddMember && (
                      <Button
                        variant="primary"
                        disabled={isAllBranchesView}
                        title={
                          isAllBranchesView
                            ? 'Select a specific campus branch to enroll members.'
                            : undefined
                        }
                        onClick={openEnrollModal}
                      >
                        Enroll Member
                      </Button>
                    )}
                  </Col>
                </Row>
              </Card.Body>
            </Card>

            <Card>
              <Card.Body className="p-0">
                {membersLoading ? (
                  <div className="text-center py-5">
                    <Spinner animation="border" variant="primary" />
                  </div>
                ) : (
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Card No.</th>
                        <th>Member</th>
                        <th>Role</th>
                        <th>Borrowing Policy</th>
                        <th className="text-center">Active Loans</th>
                        <th className="text-end">Unpaid Fine</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center text-muted py-4">
                            No library members found.
                          </td>
                        </tr>
                      ) : (
                        members.map((m) => {
                          const unpaid = Number(m.unpaid_fine_balance || 0);
                          return (
                            <tr key={m.id}>
                              <td className="fw-semibold text-primary">{m.library_card_no}</td>
                              <td>
                                <div className="fw-semibold">{m.member_name}</div>
                                <small className="text-muted">
                                  {m.identifier_info || ''}
                                  {m.class_name
                                    ? ` | Class ${m.class_name}${m.section_name ? `-${m.section_name}` : ''}`
                                    : ''}
                                </small>
                              </td>
                              <td>
                                <Badge bg={getMemberRoleBadgeVariant(m.member_type)} text="white">
                                  {formatStatusLabel(m.member_type)}
                                </Badge>
                              </td>
                              <td>
                                <div className="fw-semibold">{m.policy_name}</div>
                                <small className="text-muted">
                                  {m.max_books_allowed ?? 0} books / {m.max_loan_days ?? 0} days
                                </small>
                              </td>
                              <td className="text-center fw-semibold">
                                {m.active_loans_count ?? 0} / {m.max_books_allowed ?? 0}
                              </td>
                              <td className="text-end fw-semibold">
                                {unpaid > 0 ? (
                                  <span className="text-danger">₹{unpaid.toFixed(2)}</span>
                                ) : (
                                  <span className="text-success">No Dues</span>
                                )}
                              </td>
                              <td>
                                <Badge
                                  bg={getMemberStatusBadgeVariant(m.membership_status)}
                                  text="white"
                                >
                                  {formatStatusLabel(m.membership_status)}
                                </Badge>
                              </td>
                              <td className="text-end">
                                <Stack direction="horizontal" gap={2} className="justify-content-end">
                                  <Button
                                    variant="outline-primary"
                                    title="View Profile & ID Card"
                                    onClick={() =>
                                      navigate(`/admin/library/details/member/${encodeParam(m.id)}`)
                                    }
                                  >
                                    <i className="ti ti-id-badge-2" />
                                  </Button>
                                  {canEditMember && (
                                    <Button
                                      variant="outline-secondary"
                                      title="Edit Member Policy / Status"
                                      onClick={() => openEditMemberModal(m)}
                                    >
                                      <i className="ti ti-edit" />
                                    </Button>
                                  )}
                                  {canDeleteMember && (
                                    <Button
                                      variant="outline-danger"
                                      title="Delete Member"
                                      onClick={() => setDeleteMemberModal({ open: true, member: m })}
                                    >
                                      <i className="ti ti-trash" />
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
                )}
              </Card.Body>
              <ServerPaginationFooter
                pagination={memberPagination}
                loading={membersLoading}
                onPageChange={setMemberPage}
                onLimitChange={(sz) => {
                  setMemberLimit(sz);
                  setMemberPage(1);
                }}
                itemLabel="members"
              />
            </Card>
          </Tab>
        )}

        {/* TAB 2: CIRCULATION DESK */}
        {canViewCirculation && (
          <Tab eventKey="circulation" title="Circulation Desk">
            <Card className="mb-3">
              <Card.Body>
                <Row className="g-3 align-items-center">
                  <Col md={5}>
                    <InputGroup>
                      <InputGroup.Text>
                        <i className="ti ti-search" />
                      </InputGroup.Text>
                      <Form.Control
                        placeholder="Search Loan No., Accession, Barcode, Book, Card No., Member..."
                        value={circSearchInput}
                        onChange={(e) => setCircSearchInput(e.target.value)}
                      />
                    </InputGroup>
                  </Col>
                  <Col md={3}>
                    <Typeahead
                      id="circulation-status-filter"
                      labelKey="label"
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={loanStatusTypeaheadOptions}
                      placeholder="Filter by loan status..."
                      clearButton
                      selected={loanStatusTypeaheadOptions.filter((o) => o.id === circStatusFilter)}
                      onChange={(sel) => {
                        setCircStatusFilter(sel[0]?.id || '');
                        setCircPage(1);
                      }}
                    />
                  </Col>
                  <Col md={4} className="d-flex justify-content-md-end gap-2">
                    {(circSearchInput || circStatusFilter) && (
                      <Button
                        variant="outline-secondary"
                        onClick={() => {
                          setCircSearchInput('');
                          setCircSearch('');
                          setCircStatusFilter('');
                          setCircPage(1);
                        }}
                      >
                        Reset
                      </Button>
                    )}
                    {canAddCirculation && (
                      <Button
                        variant="primary"
                        disabled={isAllBranchesView}
                        title={
                          isAllBranchesView
                            ? 'Select a specific campus branch to issue books.'
                            : undefined
                        }
                        onClick={openIssueModal}
                      >
                        Issue Book
                      </Button>
                    )}
                  </Col>
                </Row>
              </Card.Body>
            </Card>

            <Card>
              <Card.Body className="p-0">
                {circLoading ? (
                  <div className="text-center py-5">
                    <Spinner animation="border" variant="primary" />
                  </div>
                ) : (
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Loan No.</th>
                        <th>Book &amp; Copy</th>
                        <th>Member</th>
                        <th>Issued / Due</th>
                        <th className="text-center">Renewals</th>
                        <th>Status</th>
                        <th className="text-end">Fine</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {circulations.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center text-muted py-4">
                            No circulation records found.
                          </td>
                        </tr>
                      ) : (
                        circulations.map((c) => {
                          const effectiveStatus = c.effective_loan_status || c.loan_status;
                          const isActiveLoan = ['ISSUED', 'OVERDUE'].includes(c.loan_status);
                          const isOverdue =
                            effectiveStatus === 'OVERDUE' || c.loan_status === 'OVERDUE';
                          const renewalsUsed = Number(c.renewal_count || 0);
                          const maxRenewals = Number(c.max_renewals ?? 0);
                          const canRenewThis =
                            isActiveLoan &&
                            !isOverdue &&
                            renewalsUsed < maxRenewals &&
                            c.membership_status === 'ACTIVE';

                          return (
                            <tr key={c.id}>
                              <td>
                                <div className="fw-semibold">{c.circulation_no || c.loan_no}</div>
                                <small className="text-muted">{c.library_name}</small>
                              </td>
                              <td>
                                <div className="fw-semibold">{c.book_title}</div>
                                <small className="text-muted">
                                  Acc: {c.accession_no}
                                  {c.barcode_code ? ` | Bar: ${c.barcode_code}` : ''}
                                </small>
                              </td>
                              <td>
                                <div className="fw-semibold">{c.member_name}</div>
                                <small className="text-muted">
                                  {c.library_card_no} ({c.member_type})
                                </small>
                              </td>
                              <td>
                                <div>Issued: {formatDate(c.issue_date || c.issued_at)}</div>
                                <div className={isOverdue ? 'text-danger fw-semibold' : 'text-muted'}>
                                  Due: {formatDate(c.due_date)}
                                  {isOverdue && Number(c.current_days_past_due) > 0
                                    ? ` (${c.current_days_past_due}d overdue)`
                                    : ''}
                                </div>
                              </td>
                              <td className="text-center">
                                {renewalsUsed} / {maxRenewals}
                              </td>
                              <td>
                                <Badge bg={getLoanBadgeVariant(effectiveStatus)} text="white">
                                  {formatStatusLabel(effectiveStatus)}
                                </Badge>
                              </td>
                              <td className="text-end fw-semibold">
                                {Number(c.fine_amount || 0) > 0 ? (
                                  <span className="text-danger">
                                    ₹{Number(c.fine_amount).toFixed(2)}
                                  </span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td className="text-end">
                                <Stack direction="horizontal" gap={2} className="justify-content-end">
                                  {isActiveLoan && canEditCirculation && (
                                    <>
                                      <Button
                                        variant="outline-success"
                                        title="Return Book"
                                        onClick={() => openReturnModal(c)}
                                      >
                                        Return
                                      </Button>
                                      <Button
                                        variant="outline-info"
                                        title={
                                          isOverdue
                                            ? 'Overdue loans cannot be renewed; please return the book first.'
                                            : c.membership_status !== 'ACTIVE'
                                            ? `Member is ${c.membership_status}`
                                            : renewalsUsed >= maxRenewals
                                            ? 'Maximum renewals reached'
                                            : 'Renew Loan'
                                        }
                                        disabled={!canRenewThis}
                                        onClick={() =>
                                          setRenewModal({ open: true, circulation: c, remarks: '' })
                                        }
                                      >
                                        Renew
                                      </Button>
                                    </>
                                  )}
                                  <Button
                                    variant="outline-primary"
                                    title="View Loan Details"
                                    onClick={() =>
                                      navigate(
                                        `/admin/library/details/circulation/${encodeParam(c.id)}`
                                      )
                                    }
                                  >
                                    <i className="ti ti-eye" />
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                )}
              </Card.Body>
              <ServerPaginationFooter
                pagination={circPagination}
                loading={circLoading}
                onPageChange={setCircPage}
                onLimitChange={(sz) => {
                  setCircLimit(sz);
                  setCircPage(1);
                }}
                itemLabel="loans"
              />
            </Card>
          </Tab>
        )}

        {/* TAB 3: RESERVATION HOLD QUEUE */}
        {canViewReservations && (
          <Tab eventKey="reservations" title="Reservation Hold Queue">
            <Card className="mb-3">
              <Card.Body>
                <Row className="g-3 align-items-center">
                  <Col md={5}>
                    <InputGroup>
                      <InputGroup.Text>
                        <i className="ti ti-search" />
                      </InputGroup.Text>
                      <Form.Control
                        placeholder="Search Res. No., Book Title, Card No., Member, Copy..."
                        value={resvSearchInput}
                        onChange={(e) => setResvSearchInput(e.target.value)}
                      />
                    </InputGroup>
                  </Col>
                  <Col md={3}>
                    <Typeahead
                      id="reservation-status-filter"
                      labelKey="label"
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={reservationStatusTypeaheadOptions}
                      placeholder="Filter by status..."
                      clearButton
                      selected={reservationStatusTypeaheadOptions.filter(
                        (o) => o.id === resvStatusFilter
                      )}
                      onChange={(sel) => {
                        setResvStatusFilter(sel[0]?.id || '');
                        setResvPage(1);
                      }}
                    />
                  </Col>
                  <Col md={4} className="d-flex justify-content-md-end gap-2">
                    {(resvSearchInput || resvStatusFilter) && (
                      <Button
                        variant="outline-secondary"
                        onClick={() => {
                          setResvSearchInput('');
                          setResvSearch('');
                          setResvStatusFilter('');
                          setResvPage(1);
                        }}
                      >
                        Reset
                      </Button>
                    )}
                    {canAddReservation && (
                      <Button
                        variant="primary"
                        disabled={isAllBranchesView}
                        title={
                          isAllBranchesView
                            ? 'Select a specific campus branch to queue reservations.'
                            : undefined
                        }
                        onClick={openResvModal}
                      >
                        Queue Reservation
                      </Button>
                    )}
                  </Col>
                </Row>
              </Card.Body>
            </Card>

            <Card>
              <Card.Body className="p-0">
                {resvLoading ? (
                  <div className="text-center py-5">
                    <Spinner animation="border" variant="primary" />
                  </div>
                ) : (
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Res. No.</th>
                        <th>Book Title</th>
                        <th>Library</th>
                        <th>Member</th>
                        <th className="text-center">Queue Pos</th>
                        <th>Status / Hold Copy</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reservations.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center text-muted py-4">
                            No reservations found.
                          </td>
                        </tr>
                      ) : (
                        reservations.map((r) => {
                          const hasAvail = Number(r.available_copies_count || 0) > 0;
                          const isQueued = r.reservation_status === 'QUEUED';
                          const isReady = r.reservation_status === 'READY_FOR_PICKUP';

                          return (
                            <tr key={r.id}>
                              <td className="fw-semibold">{r.reservation_no}</td>
                              <td>
                                <div className="fw-semibold">{r.book_title}</div>
                                {r.isbn_13 && <small className="text-muted">ISBN: {r.isbn_13}</small>}
                              </td>
                              <td>{r.library_name}</td>
                              <td>
                                <div className="fw-semibold">{r.member_name}</div>
                                <small className="text-muted">{r.library_card_no}</small>
                              </td>
                              <td className="text-center fw-semibold">#{r.queue_position}</td>
                              <td>
                                <Badge
                                  bg={getReservationBadgeVariant(r.reservation_status)}
                                  text="white"
                                >
                                  {formatStatusLabel(r.reservation_status)}
                                </Badge>
                                {r.allocated_accession_no && (
                                  <small className="d-block text-primary fw-semibold mt-1">
                                    Copy: {r.allocated_accession_no}
                                  </small>
                                )}
                                {isReady && r.hold_expires_at && (
                                  <small className="d-block text-muted">
                                    Expires: {formatDateTime(r.hold_expires_at)}
                                  </small>
                                )}
                              </td>
                              <td className="text-end">
                                <Stack direction="horizontal" gap={2} className="justify-content-end">
                                  {isQueued && hasAvail && canEditReservation && (
                                    <Button
                                      variant="outline-info"
                                      disabled={allocatingResvId === r.id}
                                      onClick={() => handleAllocateReservation(r.id)}
                                    >
                                      {allocatingResvId === r.id ? 'Allocating...' : 'Allocate'}
                                    </Button>
                                  )}
                                  {(isReady || (isQueued && hasAvail)) &&
                                    (canAddReservation || canAddCirculation) && (
                                      <Button
                                        variant="success"
                                        onClick={() => {
                                          setModalTodayStr(getLocalTodayStr());
                                          setFulfillModal({
                                            open: true,
                                            reservation: r,
                                            due_date: '',
                                            remarks: '',
                                          });
                                        }}
                                      >
                                        Fulfill
                                      </Button>
                                    )}
                                  {(isQueued || isReady) && canEditReservation && (
                                    <Button
                                      variant="outline-danger"
                                      onClick={() =>
                                        setCancelResvModal({ open: true, reservation: r })
                                      }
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
                )}
              </Card.Body>
              <ServerPaginationFooter
                pagination={resvPagination}
                loading={resvLoading}
                onPageChange={setResvPage}
                onLimitChange={(sz) => {
                  setResvLimit(sz);
                  setResvPage(1);
                }}
                itemLabel="reservations"
              />
            </Card>
          </Tab>
        )}
      </Tabs>

      {/* ========================================================= */}
      {/* MODAL: ISSUE BOOK                                         */}
      {/* ========================================================= */}
      <Modal
        show={issueModalOpen}
        onHide={() => {
          if (!issuing) setIssueModalOpen(false);
        }}
        backdrop="static"
        keyboard={!issuing}
        centered
        size="lg"
      >
        <Form onSubmit={handleIssueSubmit}>
          <Modal.Header closeButton={!issuing}>
            <Modal.Title>Issue Book to Member</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={issueMemberType === 'STUDENT' ? 4 : 6}>
                <Form.Label>Member Type</Form.Label>
                <Typeahead
                  id="issue-member-type-filter"
                  labelKey="label"
                  clearButton
                  positionFixed
                  flip
                  filterBy={filterTypeaheadOptions}
                  options={memberTypeTypeaheadOptions}
                  selected={memberTypeTypeaheadOptions.filter((o) => o.id === issueMemberType)}
                  onChange={(sel) => {
                    const nextType = sel[0]?.id || '';
                    issueSectionsSeqRef.current += 1;
                    setIssueMemberType(nextType);
                    setIssueClassId('');
                    setIssueSectionId('');
                    setIssueSectionsList([]);
                    setIssueSelectedMember([]);
                    if (nextType === 'STUDENT' && classesList.length === 0) {
                      loadClasses();
                    }
                    searchActiveMembers('', { memberType: nextType, classId: '', sectionId: '' });
                  }}
                  placeholder="All member types..."
                />
              </Col>

              {issueMemberType === 'STUDENT' && (
                <>
                  <Col md={issueClassId ? 4 : 8}>
                    <Form.Label>Class (Optional)</Form.Label>
                    <Typeahead
                      id="issue-class-filter"
                      labelKey="label"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={classOptions}
                      selected={classOptions.filter((o) => o.id === issueClassId)}
                      onChange={async (sel) => {
                        const nextClass = sel[0]?.id || '';
                        const secReqId = ++issueSectionsSeqRef.current;
                        setIssueClassId(nextClass);
                        setIssueSectionId('');
                        setIssueSelectedMember([]);
                        if (nextClass) {
                          const secRes = await fetchSectionsApi(nextClass).catch(() => ({ data: [] }));
                          if (secReqId === issueSectionsSeqRef.current) {
                            setIssueSectionsList(extractArray(secRes, 'sections'));
                            searchActiveMembers('', {
                              memberType: 'STUDENT',
                              classId: nextClass,
                              sectionId: '',
                            });
                          }
                        } else {
                          setIssueSectionsList([]);
                          searchActiveMembers('', {
                            memberType: 'STUDENT',
                            classId: '',
                            sectionId: '',
                          });
                        }
                      }}
                      placeholder="All classes..."
                    />
                  </Col>
                  {issueClassId && (
                    <Col md={4}>
                      <Form.Label>Section (Optional)</Form.Label>
                      <Typeahead
                        key={`issue-section-${issueClassId}`}
                        id="issue-section-filter"
                        labelKey="label"
                        clearButton
                        positionFixed
                        flip
                        filterBy={filterTypeaheadOptions}
                        options={issueSectionsList.map((s) => ({
                          id: String(s.id),
                          label: s.section_name || s.name || `Section #${s.id}`,
                        }))}
                        selected={issueSectionsList
                          .map((s) => ({
                            id: String(s.id),
                            label: s.section_name || s.name || `Section #${s.id}`,
                          }))
                          .filter((o) => o.id === issueSectionId)}
                        onChange={(sel) => {
                          const nextSec = sel[0]?.id || '';
                          setIssueSectionId(nextSec);
                          setIssueSelectedMember([]);
                          searchActiveMembers('', {
                            memberType: 'STUDENT',
                            classId: issueClassId,
                            sectionId: nextSec,
                          });
                        }}
                        placeholder="All sections..."
                      />
                    </Col>
                  )}
                </>
              )}

              <Col md={issueMemberType === 'STUDENT' ? 12 : 6}>
                <Form.Label>
                  Library Member <span className="text-danger">*</span>
                </Form.Label>
                <AsyncTypeahead
                  key={`issue-member-${issueMemberType}-${issueClassId}-${issueSectionId}`}
                  id="issue-member-picker"
                  clearButton
                  useCache={false}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  labelKey="label"
                  minLength={0}
                  isLoading={memberPickerLoading}
                  options={memberPickerOptions}
                  selected={issueSelectedMember}
                  onSearch={(q) =>
                    searchActiveMembers(q, {
                      memberType: issueMemberType,
                      classId: issueClassId,
                      sectionId: issueSectionId,
                    })
                  }
                  onInputChange={(text) => {
                    if (!text.trim()) {
                      searchActiveMembers('', {
                        memberType: issueMemberType,
                        classId: issueClassId,
                        sectionId: issueSectionId,
                      });
                    }
                  }}
                  onFocus={() => {
                    if (memberPickerOptions.length === 0) {
                      searchActiveMembers('', {
                        memberType: issueMemberType,
                        classId: issueClassId,
                        sectionId: issueSectionId,
                      });
                    }
                  }}
                  onChange={setIssueSelectedMember}
                  promptText={memberPickerLoading ? 'Loading active members...' : 'No active members found.'}
                  emptyLabel="No active members found."
                  placeholder="Search active member by name or card number..."
                />
              </Col>

              <Col md={6}>
                <Form.Label>Scan / Enter Accession No. or Barcode</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Scan barcode or enter accession no..."
                  value={issueScanCode}
                  onChange={(e) => {
                    setIssueScanCode(e.target.value);
                    if (e.target.value.trim()) setIssueSelectedCopy([]);
                  }}
                />
                <Form.Text className="text-muted">
                  Takes precedence over the dropdown below if filled.
                </Form.Text>
              </Col>

              <Col md={6}>
                <Form.Label>Or Select Available Physical Copy</Form.Label>
                <AsyncTypeahead
                  id="issue-copy-picker"
                  clearButton
                  useCache={false}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  labelKey="label"
                  minLength={0}
                  disabled={Boolean(issueScanCode.trim())}
                  isLoading={copyPickerLoading}
                  options={copyPickerOptions}
                  selected={issueSelectedCopy}
                  onSearch={searchIssuableCopies}
                  onInputChange={(text) => {
                    if (!text.trim()) searchIssuableCopies('');
                  }}
                  onFocus={() => {
                    if (copyPickerOptions.length === 0) searchIssuableCopies('');
                  }}
                  onChange={setIssueSelectedCopy}
                  promptText={copyPickerLoading ? 'Loading copies...' : 'No available copies found.'}
                  emptyLabel="No available copies found."
                  placeholder="Search available copy by accession, barcode, or title..."
                />
              </Col>

              <Col md={6}>
                <Form.Label>Custom Due Date (Optional)</Form.Label>
                <Form.Control
                  type="date"
                  min={modalTodayStr}
                  value={issueDueDate}
                  onChange={(e) => setIssueDueDate(e.target.value)}
                />
                <Form.Text className="text-muted">
                  Leave blank to auto-calculate from member policy loan duration.
                </Form.Text>
              </Col>

              <Col md={6}>
                <Form.Label>Remarks (Optional)</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Optional counter notes..."
                  value={issueRemarks}
                  onChange={(e) => setIssueRemarks(e.target.value)}
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              disabled={issuing}
              onClick={() => setIssueModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={issuing}>
              {issuing ? 'Issuing...' : 'Issue Book'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: RETURN BOOK INSPECTION                             */}
      {/* ========================================================= */}
      <Modal
        show={returnModal.open}
        onHide={() => {
          if (!returning) {
            setReturnModal((prev) => ({ ...prev, open: false, circulation: null }));
          }
        }}
        backdrop="static"
        keyboard={!returning}
        centered
      >
        <Form onSubmit={handleReturnSubmit}>
          <Modal.Header closeButton={!returning}>
            <Modal.Title>Process Book Return</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {returnModal.circulation && (
              <>
                <div className="mb-3 p-3 bg-light rounded border">
                  <div className="fw-semibold">{returnModal.circulation.book_title}</div>
                  <small className="text-muted d-block">
                    Loan: {returnModal.circulation.circulation_no || returnModal.circulation.loan_no}{' '}
                    | Acc: {returnModal.circulation.accession_no}
                  </small>
                  <small className="text-muted d-block">
                    Member: {returnModal.circulation.member_name} (
                    {returnModal.circulation.library_card_no}) | Due:{' '}
                    {formatDate(returnModal.circulation.due_date)}
                  </small>
                </div>

                <Form.Group className="mb-3">
                  <Form.Label>
                    Return Condition <span className="text-danger">*</span>
                  </Form.Label>
                  <Typeahead
                    id="return-condition-picker"
                    labelKey="label"
                    clearButton
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={returnConditionOptions}
                    selected={returnConditionOptions.filter(
                      (o) => o.id === returnModal.return_condition
                    )}
                    onChange={(sel) => {
                      const nextCond = sel[0]?.id || '';
                      setReturnModal((prev) => ({
                        ...prev,
                        return_condition: nextCond,
                        damage_fine_amount: ['DAMAGED', 'LOST'].includes(nextCond)
                          ? prev.damage_fine_amount
                          : '',
                      }));
                    }}
                    placeholder="Select condition..."
                  />
                </Form.Group>

                {['DAMAGED', 'LOST'].includes(returnModal.return_condition) && (
                  <Form.Group className="mb-3">
                    <Form.Label>
                      {returnModal.return_condition === 'LOST'
                        ? 'Lost Book Replacement Fine (₹)'
                        : 'Damage Penalty Fine (₹)'}
                    </Form.Label>
                    <Form.Control
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={
                        returnModal.return_condition === 'LOST'
                          ? 'Leave blank to use book replacement price'
                          : 'Enter damage fine amount'
                      }
                      value={returnModal.damage_fine_amount}
                      onChange={(e) =>
                        setReturnModal((prev) => ({
                          ...prev,
                          damage_fine_amount: e.target.value,
                        }))
                      }
                    />
                  </Form.Group>
                )}

                <Form.Group>
                  <Form.Label>Inspection Remarks</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    placeholder="Optional notes on book condition..."
                    value={returnModal.remarks}
                    onChange={(e) =>
                      setReturnModal((prev) => ({ ...prev, remarks: e.target.value }))
                    }
                  />
                </Form.Group>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              disabled={returning}
              onClick={() => setReturnModal((prev) => ({ ...prev, open: false, circulation: null }))}
            >
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={returning}>
              {returning ? 'Processing...' : 'Confirm Return'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: RENEW LOAN CONFIRMATION                            */}
      {/* ========================================================= */}
      <Modal
        show={renewModal.open}
        onHide={() => {
          if (!renewing) {
            setRenewModal({ open: false, circulation: null, remarks: '' });
          }
        }}
        backdrop="static"
        keyboard={!renewing}
        centered
      >
        <Form onSubmit={handleRenewSubmit}>
          <Modal.Header closeButton={!renewing}>
            <Modal.Title>Renew Book Loan</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {renewModal.circulation && (
              <>
                <div className="mb-3 p-3 bg-light rounded border">
                  <div className="fw-semibold">{renewModal.circulation.book_title}</div>
                  <small className="text-muted d-block">
                    Loan: {renewModal.circulation.circulation_no || renewModal.circulation.loan_no}{' '}
                    | Member: {renewModal.circulation.member_name}
                  </small>
                  <small className="text-muted d-block">
                    Current Due Date: {formatDate(renewModal.circulation.due_date)} | Extension: +
                    {renewModal.circulation.renewal_days ?? 7} days | Renewals:{' '}
                    {renewModal.circulation.renewal_count ?? 0} /{' '}
                    {renewModal.circulation.max_renewals ?? 0}
                  </small>
                </div>
                <Form.Group>
                  <Form.Label>Remarks (Optional)</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Optional renewal note..."
                    value={renewModal.remarks}
                    onChange={(e) =>
                      setRenewModal((prev) => ({ ...prev, remarks: e.target.value }))
                    }
                  />
                </Form.Group>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              disabled={renewing}
              onClick={() => setRenewModal({ open: false, circulation: null, remarks: '' })}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={renewing}>
              {renewing ? 'Renewing...' : 'Confirm Renewal'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: ENROLL LIBRARY MEMBER                              */}
      {/* ========================================================= */}
      <Modal
        show={enrollModalOpen}
        onHide={() => {
          if (!enrolling) setEnrollModalOpen(false);
        }}
        backdrop="static"
        keyboard={!enrolling}
        centered
        size="lg"
      >
        <Form onSubmit={handleEnrollSubmit}>
          <Modal.Header closeButton={!enrolling}>
            <Modal.Title>Enroll Library Member</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={6}>
                <Form.Label>
                  Member Type <span className="text-danger">*</span>
                </Form.Label>
                <Typeahead
                  id="enroll-member-type"
                  labelKey="label"
                  clearButton
                  positionFixed
                  flip
                  filterBy={filterTypeaheadOptions}
                  options={memberTypeTypeaheadOptions}
                  selected={memberTypeTypeaheadOptions.filter((o) => o.id === enrollMemberType)}
                  onChange={(sel) => {
                    const nextType = sel[0]?.id || '';
                    setEnrollMemberType(nextType);
                    setEnrollClassId('');
                    setEnrollSectionId('');
                    setSectionsList([]);
                    setCandidateOptions([]);
                    setEnrollSelectedCandidate([]);
                    setEnrollSelectedPolicy([]);
                    if (nextType) {
                      if (nextType !== 'STUDENT') {
                        searchCandidates('', { memberType: nextType, classId: '', sectionId: '' });
                      }
                      searchPoliciesByType(nextType, '');
                    } else {
                      setPolicyOptions([]);
                    }
                  }}
                  placeholder="Select member type..."
                />
              </Col>

              <Col md={6}>
                <Form.Label>
                  Borrowing Policy <span className="text-danger">*</span>
                </Form.Label>
                <AsyncTypeahead
                  key={`enroll-policy-${enrollMemberType}`}
                  id="enroll-policy-picker"
                  clearButton
                  useCache={false}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  labelKey="label"
                  minLength={0}
                  disabled={!enrollMemberType}
                  isLoading={policyLoading}
                  options={policyOptions}
                  selected={enrollSelectedPolicy}
                  onSearch={(q) => searchPoliciesByType(enrollMemberType, q)}
                  onInputChange={(text) => {
                    if (!text.trim() && enrollMemberType) searchPoliciesByType(enrollMemberType, '');
                  }}
                  onFocus={() => {
                    if (policyOptions.length === 0 && enrollMemberType) {
                      searchPoliciesByType(enrollMemberType, '');
                    }
                  }}
                  onChange={setEnrollSelectedPolicy}
                  promptText={policyLoading ? 'Loading policies...' : 'No matching borrowing policies found.'}
                  emptyLabel="No matching borrowing policies found."
                  placeholder="Select borrowing policy..."
                />
              </Col>

              {enrollMemberType === 'STUDENT' && (
                <>
                  <Col md={enrollClassId ? 6 : 12}>
                    <Form.Label>
                      Class <span className="text-danger">*</span>
                    </Form.Label>
                    <Typeahead
                      id="enroll-class-filter"
                      labelKey="label"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={classOptions}
                      selected={classOptions.filter((o) => o.id === enrollClassId)}
                      onChange={(sel) => {
                        const nextClass = sel[0]?.id || '';
                        setEnrollClassId(nextClass);
                        setEnrollSectionId('');
                        setEnrollSelectedCandidate([]);
                        if (nextClass) {
                          loadSectionsForClass(nextClass);
                          searchCandidates('', {
                            memberType: 'STUDENT',
                            classId: nextClass,
                            sectionId: '',
                          });
                        } else {
                          setSectionsList([]);
                          setCandidateOptions([]);
                        }
                      }}
                      placeholder="Select class..."
                    />
                  </Col>
                  {enrollClassId && (
                    <Col md={6}>
                      <Form.Label>Section (Optional)</Form.Label>
                      <Typeahead
                        key={`enroll-section-${enrollClassId}`}
                        id="enroll-section-filter"
                        labelKey="label"
                        clearButton
                        positionFixed
                        flip
                        filterBy={filterTypeaheadOptions}
                        options={filteredSectionOptions}
                        selected={filteredSectionOptions.filter((o) => o.id === enrollSectionId)}
                        onChange={(sel) => {
                          const nextSec = sel[0]?.id || '';
                          setEnrollSectionId(nextSec);
                          setEnrollSelectedCandidate([]);
                          searchCandidates('', {
                            memberType: 'STUDENT',
                            classId: enrollClassId,
                            sectionId: nextSec,
                          });
                        }}
                        placeholder="All sections..."
                      />
                    </Col>
                  )}
                </>
              )}

              <Col md={8}>
                <Form.Label>
                  Select Person <span className="text-danger">*</span>
                </Form.Label>
                <AsyncTypeahead
                  key={`enroll-candidate-${enrollMemberType}-${enrollClassId}-${enrollSectionId}`}
                  id="enroll-candidate-picker"
                  clearButton
                  useCache={false}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  labelKey="label"
                  minLength={0}
                  disabled={!enrollMemberType || (enrollMemberType === 'STUDENT' && !enrollClassId)}
                  isLoading={candidateLoading}
                  options={candidateOptions}
                  selected={enrollSelectedCandidate}
                  onSearch={(q) => searchCandidates(q)}
                  onInputChange={(text) => {
                    if (!text.trim() && enrollMemberType && (enrollMemberType !== 'STUDENT' || enrollClassId)) {
                      searchCandidates('');
                    }
                  }}
                  onFocus={() => {
                    if (
                      candidateOptions.length === 0 &&
                      enrollMemberType &&
                      (enrollMemberType !== 'STUDENT' || enrollClassId)
                    ) {
                      searchCandidates('');
                    }
                  }}
                  onChange={(sel) => setEnrollSelectedCandidate(sel.filter((o) => !o.disabled))}
                  promptText={candidateLoading ? 'Loading available persons...' : 'No persons found in this branch.'}
                  emptyLabel="No persons found in this branch."
                  placeholder={
                    enrollMemberType === 'STUDENT' && !enrollClassId
                      ? 'Select a class first to load students...'
                      : 'Search person by name, admission no., or email...'
                  }
                />
              </Col>

              <Col md={4}>
                <Form.Label>Custom Card No. (Optional)</Form.Label>
                <Form.Control
                  type="text"
                  maxLength={50}
                  placeholder="Auto-generated if blank"
                  value={enrollCardNo}
                  onChange={(e) => setEnrollCardNo(e.target.value)}
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              disabled={enrolling}
              onClick={() => setEnrollModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={enrolling}>
              {enrolling ? 'Enrolling...' : 'Enroll Member'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: EDIT LIBRARY MEMBER                                */}
      {/* ========================================================= */}
      <Modal
        show={editMemberModal.open}
        onHide={() => {
          if (!savingMember) {
            setEditMemberModal((prev) => ({ ...prev, open: false, member: null }));
          }
        }}
        backdrop="static"
        keyboard={!savingMember}
        centered
      >
        <Form onSubmit={handleEditMemberSubmit}>
          <Modal.Header closeButton={!savingMember}>
            <Modal.Title>Edit Library Member</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {editMemberModal.member && (
              <Row className="g-3">
                <Col xs={12}>
                  <div className="p-3 bg-light rounded border">
                    <div className="fw-semibold">{editMemberModal.member.member_name}</div>
                    <small className="text-muted">
                      Role: {formatStatusLabel(editMemberModal.member.member_type)}
                      {editMemberModal.member.identifier_info
                        ? ` | ${editMemberModal.member.identifier_info}`
                        : ''}
                    </small>
                  </div>
                </Col>

                <Col xs={12}>
                  <Form.Label>Library Card No.</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={50}
                    value={editMemberModal.library_card_no}
                    onChange={(e) =>
                      setEditMemberModal((prev) => ({ ...prev, library_card_no: e.target.value }))
                    }
                  />
                </Col>

                <Col xs={12}>
                  <Form.Label>
                    Borrowing Policy <span className="text-danger">*</span>
                  </Form.Label>
                  <AsyncTypeahead
                    key={`edit-policy-${editMemberModal.member?.id || ''}`}
                    id="edit-member-policy"
                    clearButton
                    useCache={false}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    labelKey="label"
                    minLength={0}
                    isLoading={policyLoading}
                    options={policyOptions}
                    selected={editMemberModal.selectedPolicy}
                    onSearch={(q) => searchPoliciesByType(editMemberModal.member.member_type, q)}
                    onInputChange={(text) => {
                      if (!text.trim() && editMemberModal.member) {
                        searchPoliciesByType(editMemberModal.member.member_type, '');
                      }
                    }}
                    onFocus={() => {
                      if (policyOptions.length === 0 && editMemberModal.member) {
                        searchPoliciesByType(editMemberModal.member.member_type, '');
                      }
                    }}
                    onChange={(sel) =>
                      setEditMemberModal((prev) => ({ ...prev, selectedPolicy: sel }))
                    }
                    promptText={policyLoading ? 'Loading policies...' : 'No matching borrowing policies found.'}
                    emptyLabel="No matching borrowing policies found."
                    placeholder="Select borrowing policy..."
                  />
                </Col>

                <Col xs={12}>
                  <Form.Label>
                    Membership Status <span className="text-danger">*</span>
                  </Form.Label>
                  <Typeahead
                    id="edit-member-status"
                    labelKey="label"
                    clearButton
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={membershipStatusTypeaheadOptions}
                    selected={membershipStatusTypeaheadOptions.filter(
                      (o) => o.id === editMemberModal.membership_status
                    )}
                    onChange={(sel) =>
                      setEditMemberModal((prev) => ({
                        ...prev,
                        membership_status: sel[0]?.id || 'ACTIVE',
                      }))
                    }
                    placeholder="Select status..."
                  />
                </Col>
              </Row>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              disabled={savingMember}
              onClick={() => setEditMemberModal((prev) => ({ ...prev, open: false, member: null }))}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingMember}>
              {savingMember ? 'Saving...' : 'Save Changes'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: DELETE MEMBER CONFIRMATION                         */}
      {/* ========================================================= */}
      <Modal
        show={deleteMemberModal.open}
        onHide={() => {
          if (!deletingMember) {
            setDeleteMemberModal({ open: false, member: null });
          }
        }}
        backdrop="static"
        keyboard={!deletingMember}
        centered
      >
        <Modal.Header closeButton={!deletingMember}>
          <Modal.Title>Delete Library Member</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete{' '}
          <strong>{deleteMemberModal.member?.member_name}</strong> (Card:{' '}
          <strong>{deleteMemberModal.member?.library_card_no}</strong>)? This is only permitted
          when the member has zero active loans, active reservations, and unpaid fines.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            disabled={deletingMember}
            onClick={() => setDeleteMemberModal({ open: false, member: null })}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteMemberConfirm} disabled={deletingMember}>
            {deletingMember ? 'Deleting...' : 'Delete Member'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: QUEUE RESERVATION                                  */}
      {/* ========================================================= */}
      <Modal
        show={resvModalOpen}
        onHide={() => {
          if (!creatingResv) setResvModalOpen(false);
        }}
        backdrop="static"
        keyboard={!creatingResv}
        centered
        size="lg"
      >
        <Form onSubmit={handleCreateReservationSubmit}>
          <Modal.Header closeButton={!creatingResv}>
            <Modal.Title>Queue Book Reservation</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={6}>
                <Form.Label>
                  Campus Library <span className="text-danger">*</span>
                </Form.Label>
                <AsyncTypeahead
                  id="resv-library-picker"
                  clearButton
                  useCache={false}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  labelKey="label"
                  minLength={0}
                  isLoading={libraryPickerLoading}
                  options={libraryPickerOptions}
                  selected={resvSelectedLibrary}
                  onSearch={searchLibraries}
                  onInputChange={(text) => {
                    if (!text.trim()) searchLibraries('');
                  }}
                  onFocus={() => {
                    if (libraryPickerOptions.length === 0) searchLibraries('');
                  }}
                  onChange={setResvSelectedLibrary}
                  promptText={libraryPickerLoading ? 'Loading libraries...' : 'No campus libraries found.'}
                  emptyLabel="No campus libraries found."
                  placeholder="Select campus library..."
                />
              </Col>

              <Col md={6}>
                <Form.Label>
                  Book Title <span className="text-danger">*</span>
                </Form.Label>
                <AsyncTypeahead
                  id="resv-book-picker"
                  clearButton
                  useCache={false}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  labelKey="label"
                  minLength={0}
                  isLoading={bookPickerLoading}
                  options={bookPickerOptions}
                  selected={resvSelectedBook}
                  onSearch={searchBooks}
                  onInputChange={(text) => {
                    if (!text.trim()) searchBooks('');
                  }}
                  onFocus={() => {
                    if (bookPickerOptions.length === 0) searchBooks('');
                  }}
                  onChange={setResvSelectedBook}
                  promptText={bookPickerLoading ? 'Loading books...' : 'No books found.'}
                  emptyLabel="No books found."
                  placeholder="Search book by title or ISBN..."
                />
              </Col>

              <Col md={resvMemberType === 'STUDENT' ? 4 : 6}>
                <Form.Label>Member Type</Form.Label>
                <Typeahead
                  id="resv-member-type-filter"
                  labelKey="label"
                  clearButton
                  positionFixed
                  flip
                  filterBy={filterTypeaheadOptions}
                  options={memberTypeTypeaheadOptions}
                  selected={memberTypeTypeaheadOptions.filter((o) => o.id === resvMemberType)}
                  onChange={(sel) => {
                    const nextType = sel[0]?.id || '';
                    resvSectionsSeqRef.current += 1;
                    setResvMemberType(nextType);
                    setResvClassId('');
                    setResvSectionId('');
                    setResvSectionsList([]);
                    setResvSelectedMember([]);
                    if (nextType === 'STUDENT' && classesList.length === 0) {
                      loadClasses();
                    }
                    searchActiveMembers('', { memberType: nextType, classId: '', sectionId: '' });
                  }}
                  placeholder="All member types..."
                />
              </Col>

              {resvMemberType === 'STUDENT' && (
                <>
                  <Col md={resvClassId ? 4 : 8}>
                    <Form.Label>Class (Optional)</Form.Label>
                    <Typeahead
                      id="resv-class-filter"
                      labelKey="label"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={classOptions}
                      selected={classOptions.filter((o) => o.id === resvClassId)}
                      onChange={async (sel) => {
                        const nextClass = sel[0]?.id || '';
                        const secReqId = ++resvSectionsSeqRef.current;
                        setResvClassId(nextClass);
                        setResvSectionId('');
                        setResvSelectedMember([]);
                        if (nextClass) {
                          const secRes = await fetchSectionsApi(nextClass).catch(() => ({ data: [] }));
                          if (secReqId === resvSectionsSeqRef.current) {
                            setResvSectionsList(extractArray(secRes, 'sections'));
                            searchActiveMembers('', {
                              memberType: 'STUDENT',
                              classId: nextClass,
                              sectionId: '',
                            });
                          }
                        } else {
                          setResvSectionsList([]);
                          searchActiveMembers('', {
                            memberType: 'STUDENT',
                            classId: '',
                            sectionId: '',
                          });
                        }
                      }}
                      placeholder="All classes..."
                    />
                  </Col>
                  {resvClassId && (
                    <Col md={4}>
                      <Form.Label>Section (Optional)</Form.Label>
                      <Typeahead
                        key={`resv-section-${resvClassId}`}
                        id="resv-section-filter"
                        labelKey="label"
                        clearButton
                        positionFixed
                        flip
                        filterBy={filterTypeaheadOptions}
                        options={resvSectionsList.map((s) => ({
                          id: String(s.id),
                          label: s.section_name || s.name || `Section #${s.id}`,
                        }))}
                        selected={resvSectionsList
                          .map((s) => ({
                            id: String(s.id),
                            label: s.section_name || s.name || `Section #${s.id}`,
                          }))
                          .filter((o) => o.id === resvSectionId)}
                        onChange={(sel) => {
                          const nextSec = sel[0]?.id || '';
                          setResvSectionId(nextSec);
                          setResvSelectedMember([]);
                          searchActiveMembers('', {
                            memberType: 'STUDENT',
                            classId: resvClassId,
                            sectionId: nextSec,
                          });
                        }}
                        placeholder="All sections..."
                      />
                    </Col>
                  )}
                </>
              )}

              <Col md={resvMemberType === 'STUDENT' ? 12 : 6}>
                <Form.Label>
                  Active Member <span className="text-danger">*</span>
                </Form.Label>
                <AsyncTypeahead
                  key={`resv-member-${resvMemberType}-${resvClassId}-${resvSectionId}`}
                  id="resv-member-picker"
                  clearButton
                  useCache={false}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  labelKey="label"
                  minLength={0}
                  isLoading={memberPickerLoading}
                  options={memberPickerOptions}
                  selected={resvSelectedMember}
                  onSearch={(q) =>
                    searchActiveMembers(q, {
                      memberType: resvMemberType,
                      classId: resvClassId,
                      sectionId: resvSectionId,
                    })
                  }
                  onInputChange={(text) => {
                    if (!text.trim()) {
                      searchActiveMembers('', {
                        memberType: resvMemberType,
                        classId: resvClassId,
                        sectionId: resvSectionId,
                      });
                    }
                  }}
                  onFocus={() => {
                    if (memberPickerOptions.length === 0) {
                      searchActiveMembers('', {
                        memberType: resvMemberType,
                        classId: resvClassId,
                        sectionId: resvSectionId,
                      });
                    }
                  }}
                  onChange={setResvSelectedMember}
                  promptText={memberPickerLoading ? 'Loading active members...' : 'No active members found.'}
                  emptyLabel="No active members found."
                  placeholder="Search active member by name or card number..."
                />
              </Col>

              <Col xs={12}>
                <Form.Label>Notes (Optional)</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={2}
                  placeholder="Optional reservation notes..."
                  value={resvNotes}
                  onChange={(e) => setResvNotes(e.target.value)}
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              disabled={creatingResv}
              onClick={() => setResvModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creatingResv}>
              {creatingResv ? 'Queuing...' : 'Queue Reservation'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: FULFILL RESERVATION                                */}
      {/* ========================================================= */}
      <Modal
        show={fulfillModal.open}
        onHide={() => {
          if (!fulfilling) {
            setFulfillModal({ open: false, reservation: null, due_date: '', remarks: '' });
          }
        }}
        backdrop="static"
        keyboard={!fulfilling}
        centered
      >
        <Form onSubmit={handleFulfillSubmit}>
          <Modal.Header closeButton={!fulfilling}>
            <Modal.Title>Fulfill Reservation &amp; Issue Book</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {fulfillModal.reservation && (
              <>
                <div className="mb-3 p-3 bg-light rounded border">
                  <div className="fw-semibold">{fulfillModal.reservation.book_title}</div>
                  <small className="text-muted d-block">
                    Res. No: {fulfillModal.reservation.reservation_no} | Member:{' '}
                    {fulfillModal.reservation.member_name} ({fulfillModal.reservation.library_card_no})
                  </small>
                  {fulfillModal.reservation.allocated_accession_no && (
                    <small className="text-primary fw-semibold d-block">
                      Held Copy: {fulfillModal.reservation.allocated_accession_no}
                    </small>
                  )}
                </div>

                <Form.Group className="mb-3">
                  <Form.Label>Custom Due Date (Optional)</Form.Label>
                  <Form.Control
                    type="date"
                    min={modalTodayStr}
                    value={fulfillModal.due_date}
                    onChange={(e) =>
                      setFulfillModal((prev) => ({ ...prev, due_date: e.target.value }))
                    }
                  />
                  <Form.Text className="text-muted">
                    Leave blank to use member policy loan duration.
                  </Form.Text>
                </Form.Group>

                <Form.Group>
                  <Form.Label>Remarks (Optional)</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Optional issue remarks..."
                    value={fulfillModal.remarks}
                    onChange={(e) =>
                      setFulfillModal((prev) => ({ ...prev, remarks: e.target.value }))
                    }
                  />
                </Form.Group>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              disabled={fulfilling}
              onClick={() =>
                setFulfillModal({ open: false, reservation: null, due_date: '', remarks: '' })
              }
            >
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={fulfilling}>
              {fulfilling ? 'Issuing...' : 'Fulfill & Issue Book'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ========================================================= */}
      {/* MODAL: CANCEL RESERVATION CONFIRMATION                    */}
      {/* ========================================================= */}
      <Modal
        show={cancelResvModal.open}
        onHide={() => {
          if (!cancellingResv) {
            setCancelResvModal({ open: false, reservation: null });
          }
        }}
        backdrop="static"
        keyboard={!cancellingResv}
        centered
      >
        <Modal.Header closeButton={!cancellingResv}>
          <Modal.Title>Cancel Reservation</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to cancel reservation{' '}
          <strong>{cancelResvModal.reservation?.reservation_no}</strong> for{' '}
          <strong>{cancelResvModal.reservation?.book_title}</strong>? If a copy is currently held
          for pickup, it will be released and automatically allocated to the next queued member.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            disabled={cancellingResv}
            onClick={() => setCancelResvModal({ open: false, reservation: null })}
          >
            Close
          </Button>
          <Button
            variant="danger"
            onClick={handleCancelReservationConfirm}
            disabled={cancellingResv}
          >
            {cancellingResv ? 'Cancelling...' : 'Cancel Reservation'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default LibraryCirculationAndReservations;
