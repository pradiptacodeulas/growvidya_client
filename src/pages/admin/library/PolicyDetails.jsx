import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
  Pagination,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import Table from 'react-bootstrap/Table';
import { Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryPolicyByIdApi,
  updateLibraryPolicyApi,
  deleteLibraryPolicyApi,
  fetchLibraryMembersApi,
  fetchLibraryOptionsApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi } from '../../../api/adminAcademic.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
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

const formatStatusLabel = (code) =>
  String(code || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

const getMemberRoleBadgeVariant = (type) => {
  const t = String(type || '').toUpperCase();
  if (t === 'STUDENT') return 'primary';
  if (t === 'TEACHER') return 'info';
  return 'secondary';
};

const getMemberStatusBadgeVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'ACTIVE') return 'success';
  if (s === 'SUSPENDED') return 'danger';
  return 'secondary';
};

const PolicyDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth || {});
  const { can } = usePermission();

  const isMultiBranch =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';

  const canEdit = can('library/policies', 'edit');
  const canDelete = can('library/policies', 'delete');
  const canViewMembers = can('library/members', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core policy state
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');

  // Dynamic schema options & classes (zero hardcoded fallbacks)
  const [memberTypes, setMemberTypes] = useState([]);
  const [membershipStatuses, setMembershipStatuses] = useState([]);
  const [classes, setClasses] = useState([]);

  // Inline Edit & Inline Delete confirmation (no modals)
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    policy_name: '',
    member_type: '',
    class_id: '',
    class_name: '',
    max_books_allowed: '2',
    loan_duration_days: '14',
    max_renewals: '1',
    renewal_extension_days: '7',
    max_active_reservations: '2',
    fine_per_day: '0',
    grace_period_days: '0',
    max_fine_cap: '',
    allow_self_renewal: true,
    status: '1',
  });
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Assigned members (server-paginated)
  const [members, setMembers] = useState([]);
  const [memberPagination, setMemberPagination] = useState(EMPTY_PAGINATION);
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberSearchInput, setMemberSearchInput] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState(null);
  const [memberPage, setMemberPage] = useState(1);
  const [memberLimit, setMemberLimit] = useState(10);

  const [branchVersion, setBranchVersion] = useState(0);

  // Sequence & double-submit guards
  const polReqSeq = useRef(0);
  const memReqSeq = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const memberSearchMountedRef = useRef(false);
  const skipNextMemberFetchRef = useRef(false);

  // Reset state cleanly when route :id changes
  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setPolicy(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setConfirmingDelete(false);
    setMembers([]);
    setMemberPagination(EMPTY_PAGINATION);
    setMemberSearchInput('');
    setMemberSearch('');
    setMemberStatusFilter(null);
    setMemberPage(1);
  }

  useEffect(() => {
    skipNextMemberFetchRef.current = false;
  }, [rawId]);

  // Debounce member search
  useEffect(() => {
    if (!memberSearchMountedRef.current) {
      memberSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = memberSearchInput.trim();
    const t = setTimeout(() => {
      setMemberSearch((prev) => {
        if (prev !== trimmed) {
          setMemberPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [memberSearchInput]);

  const populateEditForm = useCallback((pol) => {
    if (!pol) return;
    setEditForm({
      policy_name: pol.policy_name || '',
      member_type: pol.member_type || '',
      class_id: pol.class_id ? String(pol.class_id) : '',
      class_name: pol.class_name || '',
      max_books_allowed: String(pol.max_books_allowed ?? 2),
      loan_duration_days: String(pol.loan_duration_days ?? pol.max_loan_days ?? 14),
      max_renewals: String(pol.max_renewals ?? 0),
      renewal_extension_days: String(pol.renewal_extension_days ?? pol.renewal_days ?? 7),
      max_active_reservations: String(pol.max_active_reservations ?? pol.max_reservations ?? 0),
      fine_per_day: String(pol.fine_per_day ?? 0),
      grace_period_days: String(pol.grace_period_days ?? pol.overdue_grace_days ?? 0),
      max_fine_cap:
        pol.max_fine_cap !== null && pol.max_fine_cap !== undefined
          ? String(pol.max_fine_cap)
          : pol.max_fine_per_book !== null && pol.max_fine_per_book !== undefined
          ? String(pol.max_fine_per_book)
          : '',
      allow_self_renewal: Number(pol.allow_self_renewal ?? 1) === 1,
      status: String(Number(pol.status) === 2 ? 2 : 1),
    });
  }, []);

  const loadLookups = useCallback(async () => {
    try {
      const [optRes, clsRes] = await Promise.all([
        fetchLibraryOptionsApi(),
        fetchClassesApi().catch(() => ({ data: [] })),
      ]);
      const norm = (arr) =>
        Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
      setMemberTypes(norm(optRes?.data?.memberTypes));
      setMembershipStatuses(norm(optRes?.data?.membershipStatuses));
      const clsData = clsRes?.data;
      const clsList = Array.isArray(clsData)
        ? clsData
        : Array.isArray(clsData?.classes)
        ? clsData.classes
        : [];
      setClasses(clsList);
    } catch (err) {
      toast.error(err?.message || 'Failed to load policy lookup options.');
    }
  }, []);

  const loadPolicy = useCallback(async () => {
    if (!isValidId) {
      setPolicy(null);
      setLoadError('Invalid policy identifier.');
      setLoading(false);
      return;
    }
    const seq = ++polReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryPolicyByIdApi(decodedId);
      if (seq !== polReqSeq.current) return;
      const found = res?.data || null;
      setPolicy(found);
      if (found) populateEditForm(found);
    } catch (err) {
      if (seq !== polReqSeq.current) return;
      setPolicy(null);
      setLoadError(err?.message || 'Borrowing policy not found.');
    } finally {
      if (seq === polReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditForm]);

  const loadMembers = useCallback(async () => {
    if (!isValidId || !canViewMembers) return;
    const seq = ++memReqSeq.current;
    try {
      setMemberLoading(true);
      const res = await fetchLibraryMembersApi({
        policy_id: decodedId,
        page: memberPage,
        limit: memberLimit,
        search: memberSearch || undefined,
        membership_status: memberStatusFilter?.id || undefined,
      });
      if (seq !== memReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, memberPage, memberLimit);
      setMembers(items);
      setMemberPagination(pagination);
      if (pagination.page !== memberPage) {
        skipNextMemberFetchRef.current = true;
        setMemberPage(pagination.page);
      }
    } catch (err) {
      if (seq !== memReqSeq.current) return;
      toast.error(err?.message || 'Failed to load assigned library members.');
    } finally {
      if (seq === memReqSeq.current) setMemberLoading(false);
    }
  }, [decodedId, isValidId, canViewMembers, memberPage, memberLimit, memberSearch, memberStatusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadLookups();
    }, 0);
    return () => clearTimeout(t);
  }, [loadLookups, branchVersion]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadPolicy();
    }, 0);
    return () => clearTimeout(t);
  }, [loadPolicy, branchVersion]);

  const isPolicyReady = Boolean(policy?.id && Number(policy.id) === decodedId);

  useEffect(() => {
    if (!isPolicyReady) return undefined;
    if (skipNextMemberFetchRef.current) {
      skipNextMemberFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadMembers();
    }, 0);
    return () => clearTimeout(t);
  }, [isPolicyReady, loadMembers]);

  // Reload on header branch switch
  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setConfirmingDelete(false);
      setPolicy(null);
      setClasses([]);
      setMembers([]);
      setMemberPagination(EMPTY_PAGINATION);
      setMemberSearchInput('');
      setMemberSearch('');
      setMemberStatusFilter(null);
      setMemberPage(1);
      skipNextMemberFetchRef.current = false;
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const memberTypeOptions = useMemo(
    () => memberTypes.map((mt) => ({ id: mt, label: formatStatusLabel(mt) })),
    [memberTypes]
  );

  const membershipStatusOptions = useMemo(
    () => membershipStatuses.map((s) => ({ id: s, label: formatStatusLabel(s) })),
    [membershipStatuses]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => {
        const base = cls.class_name || `Class #${cls.id}`;
        const branchSuffix = isMultiBranch && cls.branch_name ? ` — ${cls.branch_name}` : '';
        return { id: String(cls.id), label: `${base}${branchSuffix}` };
      }),
    [classes, isMultiBranch]
  );

  const selectedMemberType = useMemo(() => {
    if (!editForm.member_type) return [];
    const found = memberTypeOptions.find((o) => o.id === editForm.member_type);
    return found ? [found] : [{ id: editForm.member_type, label: formatStatusLabel(editForm.member_type) }];
  }, [editForm.member_type, memberTypeOptions]);

  const selectedClassOption = useMemo(() => {
    if (!editForm.class_id) return [];
    const idStr = String(editForm.class_id);
    const found = classOptions.find((o) => o.id === idStr);
    if (found) return [found];
    return [{ id: idStr, label: editForm.class_name || `Class #${idStr}` }];
  }, [editForm.class_id, editForm.class_name, classOptions]);

  const handleBack = () => {
    navigate('/admin/library/policies');
  };

  const handleRefresh = () => {
    loadPolicy();
    if (canViewMembers && isPolicyReady) loadMembers();
  };

  const handleToggleEdit = () => {
    if (!isEditing && policy) {
      populateEditForm(policy);
      setConfirmingDelete(false);
    }
    setIsEditing((prev) => !prev);
  };

  const handleToggleDeleteConfirm = () => {
    setIsEditing(false);
    setConfirmingDelete((prev) => !prev);
  };

  const handleUpdatePolicy = async (e) => {
    e.preventDefault();
    if (saving || savingRef.current || !policy) return;

    const policyName = editForm.policy_name.trim();
    const memberType = editForm.member_type || '';
    if (!policyName) {
      toast.warning('Policy name is required.');
      return;
    }
    if (!memberType) {
      toast.warning('Please select a member type.');
      return;
    }

    const payload = {
      policy_name: policyName,
      member_type: memberType,
      class_id: memberType === 'STUDENT' && editForm.class_id ? Number(editForm.class_id) : null,
      max_books_allowed: Number(editForm.max_books_allowed),
      loan_duration_days: Number(editForm.loan_duration_days),
      max_renewals: Number(editForm.max_renewals),
      renewal_extension_days: Number(editForm.renewal_extension_days),
      max_active_reservations: Number(editForm.max_active_reservations),
      fine_per_day: Number(editForm.fine_per_day),
      grace_period_days: Number(editForm.grace_period_days),
      max_fine_cap: editForm.max_fine_cap === '' ? null : Number(editForm.max_fine_cap),
      allow_self_renewal: editForm.allow_self_renewal ? 1 : 0,
      status: Number(editForm.status) === 2 ? 2 : 1,
    };

    try {
      savingRef.current = true;
      setSaving(true);
      await updateLibraryPolicyApi(policy.id, payload);
      toast.success('Borrowing policy updated successfully.');
      setIsEditing(false);
      await loadPolicy();
    } catch (err) {
      toast.error(err?.message || 'Failed to update borrowing policy.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!policy || deleting || deletingRef.current) return;
    try {
      deletingRef.current = true;
      setDeleting(true);
      await deleteLibraryPolicyApi(policy.id);
      toast.success('Borrowing policy deleted.');
      navigate('/admin/library/policies', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete borrowing policy.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const renderPaginationFooter = () => {
    const { total, page, limit, totalPages } = memberPagination;
    const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
    const endItem = Math.min(page * limit, total);
    const pages = getPaginationRange(page, totalPages);

    return (
      <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
        <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
          <span>
            Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
            <strong>{total}</strong> library members
          </span>
          <span className="text-muted">|</span>
          <span>Rows:</span>
          <Form.Select
            className="w-auto"
            value={limit}
            disabled={memberLoading}
            aria-label="Rows per page for assigned members"
            onChange={(e) => {
              setMemberLimit(Number(e.target.value));
              setMemberPage(1);
            }}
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
            disabled={memberLoading || page <= 1}
            onClick={() => setMemberPage(Math.max(1, page - 1))}
          />
          {pages.map((p, idx) =>
            p === '...' ? (
              <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
            ) : (
              <Pagination.Item
                key={p}
                active={p === page}
                disabled={memberLoading}
                onClick={() => setMemberPage(p)}
              >
                {p}
              </Pagination.Item>
            )
          )}
          <Pagination.Next
            disabled={memberLoading || page >= totalPages}
            onClick={() => setMemberPage(Math.min(totalPages, page + 1))}
          />
        </Pagination>
      </Card.Footer>
    );
  };

  if (loading && !policy) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading borrowing policy details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!policy) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Policy Not Found:</strong>{' '}
            {loadError || 'This borrowing policy does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Policies
          </Button>
        </Alert>
      </div>
    );
  }

  const isActive = Number(policy.status) === 1;
  const allowSelfRenewal = Number(policy.allow_self_renewal ?? 1) === 1;
  const maxFineCap = policy.max_fine_cap ?? policy.max_fine_per_book;
  const isRefreshing = loading || memberLoading;

  return (
    <div className="content">
      {/* Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
            <Button variant="outline-secondary" onClick={handleBack}>
              Back
            </Button>
            <div>
              <h3 className="mb-0 fw-bold d-inline-flex align-items-center gap-2 flex-wrap">
                <span>{policy.policy_name}</span>
                <Badge bg={getMemberRoleBadgeVariant(policy.member_type)}>
                  {formatStatusLabel(policy.member_type)}
                </Badge>
                <Badge bg={isActive ? 'success' : 'secondary'}>
                  {isActive ? 'Active' : 'Inactive'}
                </Badge>
              </h3>
              <div className="text-muted">Borrowing &amp; Fine Policy Details</div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {canEdit && (
              <Button
                variant={isEditing ? 'secondary' : 'outline-primary'}
                onClick={handleToggleEdit}
                disabled={saving || deleting}
              >
                {isEditing ? 'Cancel Edit' : 'Edit Policy'}
              </Button>
            )}
            {canDelete && (
              <Button
                variant={confirmingDelete ? 'secondary' : 'outline-danger'}
                onClick={handleToggleDeleteConfirm}
                disabled={saving || deleting}
              >
                {confirmingDelete ? 'Cancel Delete' : 'Delete'}
              </Button>
            )}
            <Button variant="outline-secondary" onClick={handleRefresh} disabled={isRefreshing}>
              {isRefreshing ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Inline Delete Confirmation Panel (No Modal) */}
      {confirmingDelete && canDelete && (
        <Alert variant="danger" className="shadow-sm mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div>
              <h6 className="alert-heading fw-bold mb-1">
                <i className="ti ti-alert-triangle me-2"></i>
                Confirm Delete Borrowing Policy
              </h6>
              <p className="mb-0">
                Are you sure you want to delete <strong>{policy.policy_name}</strong>? Policies
                currently assigned to library members cannot be deleted until those members are
                moved to another policy.
              </p>
            </div>
            <Stack direction="horizontal" gap={2}>
              <Button
                variant="outline-secondary"
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
                {deleting && <Spinner animation="border" size="sm" className="me-2" />}
                Confirm Delete
              </Button>
            </Stack>
          </div>
        </Alert>
      )}

      {/* Inline Edit Form Card (No Modal) */}
      {isEditing && canEdit && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Edit Borrowing Policy
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdatePolicy}>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="editPolicyName">
                    <Form.Label className="fw-semibold">
                      Policy Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={150}
                      required
                      disabled={saving}
                      value={editForm.policy_name}
                      onChange={(e) => setEditForm({ ...editForm, policy_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="editPolicyMemberType">
                    <Form.Label className="fw-semibold">
                      Member Type <span className="text-danger">*</span>
                    </Form.Label>
                    <Typeahead
                      id="details-policy-member-type"
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      disabled={saving}
                      options={memberTypeOptions}
                      selected={selectedMemberType}
                      placeholder="Select member type..."
                      onChange={(sel) => {
                        const nextType = sel[0]?.id || '';
                        setEditForm((prev) => ({
                          ...prev,
                          member_type: nextType,
                          class_id: nextType === 'STUDENT' ? prev.class_id : '',
                          class_name: nextType === 'STUDENT' ? prev.class_name : '',
                        }));
                      }}
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="editPolicyClass">
                    <Form.Label className="fw-semibold">Target Class (Students)</Form.Label>
                    <Typeahead
                      id="details-policy-class"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      disabled={saving || editForm.member_type !== 'STUDENT'}
                      options={classOptions}
                      selected={editForm.member_type === 'STUDENT' ? selectedClassOption : []}
                      placeholder={
                        editForm.member_type === 'STUDENT'
                          ? 'All Classes (Optional)'
                          : 'Students only'
                      }
                      onChange={(sel) =>
                        setEditForm((prev) => ({
                          ...prev,
                          class_id: sel[0]?.id || '',
                          class_name: sel[0]?.label || '',
                        }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editPolicyStatus">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <Form.Select
                      disabled={saving}
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    >
                      <option value="1">Active</option>
                      <option value="2">Inactive</option>
                    </Form.Select>
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyMaxBooks">
                    <Form.Label className="fw-semibold">
                      Max Books Allowed <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      min={1}
                      max={500}
                      required
                      disabled={saving}
                      value={editForm.max_books_allowed}
                      onChange={(e) =>
                        setEditForm({ ...editForm, max_books_allowed: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyLoanDays">
                    <Form.Label className="fw-semibold">
                      Loan Duration (Days) <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      min={1}
                      max={3650}
                      required
                      disabled={saving}
                      value={editForm.loan_duration_days}
                      onChange={(e) =>
                        setEditForm({ ...editForm, loan_duration_days: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyMaxRenewals">
                    <Form.Label className="fw-semibold">Max Renewals</Form.Label>
                    <Form.Control
                      type="number"
                      min={0}
                      max={100}
                      required
                      disabled={saving}
                      value={editForm.max_renewals}
                      onChange={(e) => setEditForm({ ...editForm, max_renewals: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyRenewalDays">
                    <Form.Label className="fw-semibold">Renewal Extension (Days)</Form.Label>
                    <Form.Control
                      type="number"
                      min={Number(editForm.max_renewals) > 0 ? 1 : 0}
                      max={3650}
                      required
                      disabled={saving}
                      value={editForm.renewal_extension_days}
                      onChange={(e) =>
                        setEditForm({ ...editForm, renewal_extension_days: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyFinePerDay">
                    <Form.Label className="fw-semibold">Fine Per Day (₹)</Form.Label>
                    <InputGroup>
                      <InputGroup.Text>₹</InputGroup.Text>
                      <Form.Control
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        disabled={saving}
                        value={editForm.fine_per_day}
                        onChange={(e) =>
                          setEditForm({ ...editForm, fine_per_day: e.target.value })
                        }
                      />
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyGraceDays">
                    <Form.Label className="fw-semibold">Grace Period (Days)</Form.Label>
                    <Form.Control
                      type="number"
                      min={0}
                      max={365}
                      required
                      disabled={saving}
                      value={editForm.grace_period_days}
                      onChange={(e) =>
                        setEditForm({ ...editForm, grace_period_days: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyFineCap">
                    <Form.Label className="fw-semibold">Max Fine Cap (Optional)</Form.Label>
                    <InputGroup>
                      <InputGroup.Text>₹</InputGroup.Text>
                      <Form.Control
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="No Cap"
                        disabled={saving}
                        value={editForm.max_fine_cap}
                        onChange={(e) =>
                          setEditForm({ ...editForm, max_fine_cap: e.target.value })
                        }
                      />
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col sm={6} md={3}>
                  <Form.Group controlId="editPolicyMaxResv">
                    <Form.Label className="fw-semibold">Max Active Reservations</Form.Label>
                    <Form.Control
                      type="number"
                      min={0}
                      max={100}
                      required
                      disabled={saving}
                      value={editForm.max_active_reservations}
                      onChange={(e) =>
                        setEditForm({ ...editForm, max_active_reservations: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={6} className="d-flex align-items-center">
                  <Form.Check
                    type="switch"
                    id="editPolicyAllowSelfRenewal"
                    label="Allow Members to Self-Renew Online"
                    disabled={saving}
                    checked={editForm.allow_self_renewal}
                    onChange={(e) =>
                      setEditForm({ ...editForm, allow_self_renewal: e.target.checked })
                    }
                  />
                </Col>

                <Col md={6} className="d-flex justify-content-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    onClick={() => setIsEditing(false)}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                  <Button variant="primary" type="submit" disabled={saving}>
                    {saving && <Spinner animation="border" size="sm" className="me-2" />}
                    Save Changes
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>
      )}

      {/* Overview Summary Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Policy Rules &amp; Limits Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Policy Name</div>
              <div className="fw-bold">{policy.policy_name || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Member Type</div>
              <div>
                <Badge bg={getMemberRoleBadgeVariant(policy.member_type)}>
                  {formatStatusLabel(policy.member_type)}
                </Badge>
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Target Class</div>
              <div className="fw-semibold">
                {policy.class_name
                  ? `Class ${policy.class_name}`
                  : policy.member_type === 'STUDENT'
                  ? 'All Student Classes'
                  : 'N/A'}
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Branch</div>
              <div className="fw-semibold">{policy.branch_name || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Max Books Allowed</div>
              <div className="fw-bold">{policy.max_books_allowed ?? 0} Books</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Loan Duration</div>
              <div className="fw-bold">
                {policy.loan_duration_days ?? policy.max_loan_days ?? 0} Days
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Renewals Allowed</div>
              <div className="fw-semibold">
                {policy.max_renewals ?? 0} &times;{' '}
                {policy.renewal_extension_days ?? policy.renewal_days ?? 0} Days
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Self-Renewal</div>
              <div>
                <Badge bg={allowSelfRenewal ? 'success' : 'secondary'}>
                  {allowSelfRenewal ? 'Allowed' : 'Disabled'}
                </Badge>
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Fine Per Overdue Day</div>
              <div className="fw-bold text-danger">
                ₹{Number(policy.fine_per_day ?? 0).toFixed(2)} / day
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Grace Period</div>
              <div className="fw-semibold">
                {policy.grace_period_days ?? policy.overdue_grace_days ?? 0} Days
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Maximum Fine Cap</div>
              <div className="fw-semibold">
                {maxFineCap !== null && maxFineCap !== undefined
                  ? `₹${Number(maxFineCap).toFixed(2)}`
                  : 'No Cap'}
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Max Active Reservations</div>
              <div className="fw-semibold">
                {policy.max_active_reservations ?? policy.max_reservations ?? 0} Holds
              </div>
            </Col>

            <Col xs={12}>
              <div className="text-muted small mb-1">Usage Summary</div>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <Badge bg="primary">{policy.members_count ?? 0} Assigned Members</Badge>
                <Badge bg="success">{policy.active_members_count ?? 0} Active Members</Badge>
                <Badge bg="warning" text="dark">
                  {policy.active_loans_count ?? 0} Active Loans
                </Badge>
              </Stack>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Assigned Library Members Card */}
      {canViewMembers && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <Row className="align-items-center justify-content-between g-2">
              <Col xs="auto">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Assigned Library Members
                </Card.Title>
              </Col>
              <Col md={7} lg={6}>
                <Row className="g-2 justify-content-end">
                  <Col sm={5}>
                    <Typeahead
                      id="policy-details-member-status"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={membershipStatusOptions}
                      selected={memberStatusFilter ? [memberStatusFilter] : []}
                      placeholder="Filter by status..."
                      onChange={(sel) => {
                        setMemberStatusFilter(sel[0] || null);
                        setMemberPage(1);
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
                        placeholder="Search card no., name, email..."
                        value={memberSearchInput}
                        onChange={(e) => setMemberSearchInput(e.target.value)}
                      />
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
                  <th>Library Card No.</th>
                  <th>Member Name</th>
                  <th>Role</th>
                  <th>Class / Section</th>
                  <th className="text-center">Active Loans</th>
                  <th className="text-end">Unpaid Fine</th>
                  <th className="text-center">Status</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {memberLoading && members.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      <Spinner animation="border" size="sm" className="me-2" />
                      Loading assigned members...
                    </td>
                  </tr>
                ) : members.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      {memberSearch || memberStatusFilter
                        ? 'No assigned members match your filters.'
                        : 'No library members are currently assigned to this policy.'}
                    </td>
                  </tr>
                ) : (
                  members.map((m, idx) => {
                    const rowNum =
                      (memberPagination.page - 1) * memberPagination.limit + idx + 1;
                    const unpaid = Number(m.unpaid_fine_balance || 0);
                    return (
                      <tr key={m.id}>
                        <td>{rowNum}</td>
                        <td className="fw-semibold text-primary">{m.library_card_no}</td>
                        <td>
                          <Link
                            to={`/admin/library/details/member/${encodeParam(m.id)}`}
                            className="fw-semibold text-decoration-none"
                          >
                            {m.member_name}
                          </Link>
                          {m.identifier_info && (
                            <small className="text-muted d-block">{m.identifier_info}</small>
                          )}
                        </td>
                        <td>
                          <Badge bg={getMemberRoleBadgeVariant(m.member_type)}>
                            {formatStatusLabel(m.member_type)}
                          </Badge>
                        </td>
                        <td>
                          {m.class_name
                            ? `Class ${m.class_name}${m.section_name ? ` - ${m.section_name}` : ''}`
                            : '-'}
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
                        <td className="text-center">
                          <Badge bg={getMemberStatusBadgeVariant(m.membership_status)}>
                            {formatStatusLabel(m.membership_status)}
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Button
                            variant="outline-primary"
                            title="View Member Profile & ID Card"
                            onClick={() =>
                              navigate(`/admin/library/details/member/${encodeParam(m.id)}`)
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

          {renderPaginationFooter()}
        </Card>
      )}
    </div>
  );
};

export default PolicyDetails;
