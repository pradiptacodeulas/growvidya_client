import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
import { AsyncTypeahead, Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryMemberByIdApi,
  updateLibraryMemberApi,
  deleteLibraryMemberApi,
  downloadLibraryMemberIdCardPdfApi,
  fetchLibraryCirculationsApi,
  fetchLibraryPoliciesApi,
  fetchLibraryOptionsApi,
} from '../../../api/adminLibrary.api';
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

const formatDate = (val) => {
  if (!val) return '-';
  const str = String(val).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(val);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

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

const getLoanBadgeVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RETURNED') return 'success';
  if (s === 'OVERDUE' || s === 'LOST_REPORTED') return 'danger';
  if (s === 'ISSUED') return 'info';
  return 'secondary';
};

const formatPolicyOption = (pol) => {
  const typePrefix = pol.member_type ? `${formatStatusLabel(pol.member_type)} — ` : '';
  const loanDays = pol.loan_duration_days ?? pol.max_loan_days ?? 0;
  return {
    id: String(pol.id),
    label: `${typePrefix}${pol.policy_name} (${pol.max_books_allowed ?? 0} books / ${loanDays} days)`,
  };
};

const MemberDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEdit = can('library/members', 'edit');
  const canDelete = can('library/members', 'delete');
  const canViewCirculations = can('library/circulation', 'view') || can('library/members', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core member state
  const [member, setMember] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');
  const [downloadingIdCard, setDownloadingIdCard] = useState(false);

  // Dynamic schema options
  const [membershipStatuses, setMembershipStatuses] = useState([]);
  const [loanStatuses, setLoanStatuses] = useState([]);

  // Inline Edit & Inline Delete confirmation (no modals)
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    selected_policy: null,
    membership_status: '',
    library_card_no: '',
  });
  const [policyOptions, setPolicyOptions] = useState([]);
  const [policySearching, setPolicySearching] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Borrowing history (server-paginated)
  const [loans, setLoans] = useState([]);
  const [loanPagination, setLoanPagination] = useState(EMPTY_PAGINATION);
  const [loanLoading, setLoanLoading] = useState(false);
  const [loanSearchInput, setLoanSearchInput] = useState('');
  const [loanSearch, setLoanSearch] = useState('');
  const [loanStatusFilter, setLoanStatusFilter] = useState(null);
  const [loanPage, setLoanPage] = useState(1);
  const [loanLimit, setLoanLimit] = useState(10);

  const [branchVersion, setBranchVersion] = useState(0);

  // Sequence & double-submit guards
  const memReqSeq = useRef(0);
  const loanReqSeq = useRef(0);
  const polSearchSeq = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const loanSearchMountedRef = useRef(false);
  const skipNextLoanFetchRef = useRef(false);

  // Reset state cleanly when route :id changes
  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setMember(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setConfirmingDelete(false);
    setPolicyOptions([]);
    setLoans([]);
    setLoanPagination(EMPTY_PAGINATION);
    setLoanSearchInput('');
    setLoanSearch('');
    setLoanStatusFilter(null);
    setLoanPage(1);
  }

  useEffect(() => {
    skipNextLoanFetchRef.current = false;
  }, [rawId]);

  // Debounce borrowing history search
  useEffect(() => {
    if (!loanSearchMountedRef.current) {
      loanSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = loanSearchInput.trim();
    const t = setTimeout(() => {
      setLoanSearch((prev) => {
        if (prev !== trimmed) {
          setLoanPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [loanSearchInput]);

  const populateEditForm = useCallback((m) => {
    if (!m) return;
    const typePrefix = m.member_type ? `${formatStatusLabel(m.member_type)} — ` : '';
    setEditForm({
      selected_policy: m.policy_id
        ? {
            id: String(m.policy_id),
            label: `${typePrefix}${m.policy_name || `Policy #${m.policy_id}`} (${
              m.max_books_allowed ?? 0
            } books / ${m.max_loan_days ?? 0} days)`,
          }
        : null,
      membership_status: m.membership_status || '',
      library_card_no: m.library_card_no || '',
    });
  }, []);

  const loadSchemaOptions = useCallback(async () => {
    try {
      const optRes = await fetchLibraryOptionsApi();
      const norm = (arr) =>
        Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
      setMembershipStatuses(norm(optRes?.data?.membershipStatuses));
      setLoanStatuses(norm(optRes?.data?.loanStatuses));
    } catch (err) {
      toast.error(err?.message || 'Failed to load library options.');
    }
  }, []);

  const searchPolicies = useCallback(async (memberType, query = '') => {
    const seq = ++polSearchSeq.current;
    try {
      setPolicySearching(true);
      const res = await fetchLibraryPoliciesApi({
        member_type: memberType || undefined,
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== polSearchSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setPolicyOptions(items.map(formatPolicyOption));
    } catch (err) {
      if (seq === polSearchSeq.current) {
        setPolicyOptions([]);
        toast.error(err?.message || 'Failed to search borrowing policies.');
      }
    } finally {
      if (seq === polSearchSeq.current) setPolicySearching(false);
    }
  }, []);

  const loadMember = useCallback(async () => {
    if (!isValidId) {
      setMember(null);
      setLoadError('Invalid library member identifier.');
      setLoading(false);
      return;
    }
    const seq = ++memReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryMemberByIdApi(decodedId);
      if (seq !== memReqSeq.current) return;
      const found = res?.data || null;
      setMember(found);
      if (found) populateEditForm(found);
    } catch (err) {
      if (seq !== memReqSeq.current) return;
      setMember(null);
      setLoadError(err?.message || 'Library member not found.');
    } finally {
      if (seq === memReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditForm]);

  const loadLoans = useCallback(async () => {
    if (!isValidId || !canViewCirculations) return;
    const seq = ++loanReqSeq.current;
    try {
      setLoanLoading(true);
      const res = await fetchLibraryCirculationsApi({
        member_id: decodedId,
        page: loanPage,
        limit: loanLimit,
        search: loanSearch || undefined,
        loan_status: loanStatusFilter?.id || undefined,
      });
      if (seq !== loanReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, loanPage, loanLimit);
      setLoans(items);
      setLoanPagination(pagination);
      if (pagination.page !== loanPage) {
        skipNextLoanFetchRef.current = true;
        setLoanPage(pagination.page);
      }
    } catch (err) {
      if (seq !== loanReqSeq.current) return;
      toast.error(err?.message || 'Failed to load borrowing history.');
    } finally {
      if (seq === loanReqSeq.current) setLoanLoading(false);
    }
  }, [decodedId, isValidId, canViewCirculations, loanPage, loanLimit, loanSearch, loanStatusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadSchemaOptions();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSchemaOptions]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadMember();
    }, 0);
    return () => clearTimeout(t);
  }, [loadMember, branchVersion]);

  const isMemberReady = Boolean(member?.id && Number(member.id) === decodedId);

  useEffect(() => {
    if (!isMemberReady) return undefined;
    if (skipNextLoanFetchRef.current) {
      skipNextLoanFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadLoans();
    }, 0);
    return () => clearTimeout(t);
  }, [isMemberReady, loadLoans]);

  // Reload on header branch switch
  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setConfirmingDelete(false);
      setMember(null);
      setPolicyOptions([]);
      setLoans([]);
      setLoanPagination(EMPTY_PAGINATION);
      setLoanSearchInput('');
      setLoanSearch('');
      setLoanStatusFilter(null);
      setLoanPage(1);
      skipNextLoanFetchRef.current = false;
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const membershipStatusOptions = useMemo(
    () => membershipStatuses.map((s) => ({ id: s, label: formatStatusLabel(s) })),
    [membershipStatuses]
  );

  const loanStatusOptions = useMemo(
    () => loanStatuses.map((s) => ({ id: s, label: formatStatusLabel(s) })),
    [loanStatuses]
  );

  const selectedMembershipStatus = useMemo(() => {
    if (!editForm.membership_status) return [];
    const found = membershipStatusOptions.find((o) => o.id === editForm.membership_status);
    return found
      ? [found]
      : [{ id: editForm.membership_status, label: formatStatusLabel(editForm.membership_status) }];
  }, [editForm.membership_status, membershipStatusOptions]);

  const handleBack = () => {
    navigate('/admin/library/members');
  };

  const handleRefresh = () => {
    loadMember();
    if (canViewCirculations && isMemberReady) loadLoans();
  };

  const handleToggleEdit = () => {
    if (!isEditing && member) {
      populateEditForm(member);
      setConfirmingDelete(false);
      searchPolicies(member.member_type, '');
    }
    setIsEditing((prev) => !prev);
  };

  const handleToggleDeleteConfirm = () => {
    setIsEditing(false);
    setConfirmingDelete((prev) => !prev);
  };

  const handleDownloadIdCard = async () => {
    if (!member || downloadingIdCard) return;
    let objectUrl = null;
    try {
      setDownloadingIdCard(true);
      const safeCardNo = String(member.library_card_no || member.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const pdfBlob = await downloadLibraryMemberIdCardPdfApi(member.id);
      if (!(pdfBlob instanceof Blob) || pdfBlob.size === 0) {
        throw new Error('Server returned an empty Library ID Card PDF.');
      }
      if (pdfBlob.type && !pdfBlob.type.toLowerCase().includes('pdf')) {
        let serverMessage = 'Failed to generate Library ID Card PDF.';
        try {
          const text = await pdfBlob.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) serverMessage = parsed.message;
        } catch {
          // ignore JSON parse failure
        }
        throw new Error(serverMessage);
      }
      const blob =
        pdfBlob.type === 'application/pdf'
          ? pdfBlob
          : new Blob([pdfBlob], { type: 'application/pdf' });
      objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `Library_ID_Card_${safeCardNo}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Downloaded Library ID Card (${member.library_card_no}).`);
    } catch (err) {
      let errorMessage = err?.message || 'Failed to download Library ID Card.';
      if (err?.response?.data instanceof Blob) {
        try {
          const errText = await err.response.data.text();
          const parsed = JSON.parse(errText);
          if (parsed?.message) errorMessage = parsed.message;
        } catch {
          // keep fallback errorMessage
        }
      }
      toast.error(errorMessage);
    } finally {
      if (objectUrl) {
        const urlToRevoke = objectUrl;
        setTimeout(() => window.URL.revokeObjectURL(urlToRevoke), 1000);
      }
      setDownloadingIdCard(false);
    }
  };

  const handleUpdateMember = async (e) => {
    e.preventDefault();
    if (!member || saving || savingRef.current) return;

    const policyId = editForm.selected_policy?.id;
    if (!policyId) {
      toast.warning('Please select a borrowing policy.');
      return;
    }

    try {
      savingRef.current = true;
      setSaving(true);
      await updateLibraryMemberApi(member.id, {
        policy_id: Number(policyId),
        membership_status: editForm.membership_status || member.membership_status,
        library_card_no: editForm.library_card_no.trim() || undefined,
      });
      toast.success('Library member updated successfully.');
      setIsEditing(false);
      await loadMember();
    } catch (err) {
      toast.error(err?.message || 'Failed to update library member.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!member || deleting || deletingRef.current) return;
    try {
      deletingRef.current = true;
      setDeleting(true);
      await deleteLibraryMemberApi(member.id);
      toast.success('Library member deleted.');
      navigate('/admin/library/members', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete library member.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const renderPaginationFooter = () => {
    const { total, page, limit, totalPages } = loanPagination;
    const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
    const endItem = Math.min(page * limit, total);
    const pages = getPaginationRange(page, totalPages);

    return (
      <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
        <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
          <span>
            Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
            <strong>{total}</strong> loans
          </span>
          <span className="text-muted">|</span>
          <span>Rows:</span>
          <Form.Select
            className="w-auto"
            value={limit}
            disabled={loanLoading}
            aria-label="Rows per page for borrowing history"
            onChange={(e) => {
              setLoanLimit(Number(e.target.value));
              setLoanPage(1);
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
            disabled={loanLoading || page <= 1}
            onClick={() => setLoanPage(Math.max(1, page - 1))}
          />
          {pages.map((p, idx) =>
            p === '...' ? (
              <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
            ) : (
              <Pagination.Item
                key={p}
                active={p === page}
                disabled={loanLoading}
                onClick={() => setLoanPage(p)}
              >
                {p}
              </Pagination.Item>
            )
          )}
          <Pagination.Next
            disabled={loanLoading || page >= totalPages}
            onClick={() => setLoanPage(Math.min(totalPages, page + 1))}
          />
        </Pagination>
      </Card.Footer>
    );
  };

  if (loading && !member) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading library member profile...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!member) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Library Member Not Found:</strong>{' '}
            {loadError || 'This library member does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Members
          </Button>
        </Alert>
      </div>
    );
  }

  const unpaidFine = Number(member.unpaid_fine_balance || 0);
  const isRefreshing = loading || loanLoading;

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
                <span>{member.member_name}</span>
                <Badge bg="secondary">{member.library_card_no}</Badge>
                <Badge bg={getMemberRoleBadgeVariant(member.member_type)}>
                  {formatStatusLabel(member.member_type)}
                </Badge>
                <Badge bg={getMemberStatusBadgeVariant(member.membership_status)}>
                  {formatStatusLabel(member.membership_status)}
                </Badge>
              </h3>
              <div className="text-muted">Library Member Profile, ID Card &amp; Borrowing History</div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {canViewCirculations && (
              <Button
                variant="primary"
                onClick={handleDownloadIdCard}
                disabled={downloadingIdCard}
              >
                {downloadingIdCard && <Spinner animation="border" size="sm" className="me-2" />}
                {downloadingIdCard ? 'Downloading ID Card...' : 'Download Library ID Card'}
              </Button>
            )}
            {canEdit && (
              <Button
                variant={isEditing ? 'secondary' : 'outline-primary'}
                onClick={handleToggleEdit}
                disabled={saving || deleting}
              >
                {isEditing ? 'Cancel Edit' : 'Edit Member'}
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
                Confirm Delete Library Member
              </h6>
              <p className="mb-0">
                Are you sure you want to delete{' '}
                <strong>
                  {member.member_name} ({member.library_card_no})
                </strong>
                ? Members with active loans, active reservations, or unpaid fines cannot be deleted
                until cleared.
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

      {/* Inline Edit Member Card (No Modal) */}
      {isEditing && canEdit && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Edit Library Member
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdateMember}>
              <Row className="g-3">
                <Col md={5}>
                  <Form.Group controlId="editMemberPolicy">
                    <Form.Label className="fw-semibold">
                      Borrowing Policy <span className="text-danger">*</span>
                    </Form.Label>
                    <AsyncTypeahead
                      id="details-member-policy"
                      clearButton
                      positionFixed
                      flip
                      useCache={false}
                      minLength={0}
                      delay={300}
                      disabled={saving}
                      filterBy={() => true}
                      isLoading={policySearching}
                      options={policyOptions}
                      selected={editForm.selected_policy ? [editForm.selected_policy] : []}
                      onSearch={(q) => searchPolicies(member.member_type, q)}
                      onInputChange={(text) => {
                        if (!text.trim()) searchPolicies(member.member_type, '');
                      }}
                      onFocus={() => {
                        if (policyOptions.length === 0) searchPolicies(member.member_type, '');
                      }}
                      placeholder="Search & select borrowing policy..."
                      onChange={(sel) =>
                        setEditForm((prev) => ({ ...prev, selected_policy: sel[0] || null }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="editMemberStatus">
                    <Form.Label className="fw-semibold">Membership Status</Form.Label>
                    <Typeahead
                      id="details-member-status"
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      disabled={saving}
                      options={membershipStatusOptions}
                      selected={selectedMembershipStatus}
                      placeholder="Select status..."
                      onChange={(sel) =>
                        setEditForm((prev) => ({
                          ...prev,
                          membership_status: sel[0]?.id || prev.membership_status,
                        }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editMemberCardNo">
                    <Form.Label className="fw-semibold">Library Card No.</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      disabled={saving}
                      value={editForm.library_card_no}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          library_card_no: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} className="d-flex justify-content-end gap-2">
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

      {/* Member Profile & Policy Overview Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Member Profile &amp; Borrowing Policy
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Library Card No.</div>
              <div className="fw-bold text-primary">{member.library_card_no || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Member Name</div>
              <div className="fw-bold">{member.member_name || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Admission No. / Email</div>
              <div className="fw-semibold">{member.identifier_info || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Class / Section</div>
              <div className="fw-semibold">
                {member.class_name
                  ? `Class ${member.class_name}${
                      member.section_name ? ` - ${member.section_name}` : ''
                    }`
                  : '-'}
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Borrowing Policy</div>
              <div className="fw-semibold">
                {member.policy_id ? (
                  <Link
                    to={`/admin/library/details/policy/${encodeParam(member.policy_id)}`}
                    className="text-decoration-none"
                  >
                    {member.policy_name}
                  </Link>
                ) : (
                  member.policy_name || '-'
                )}
              </div>
              <small className="text-muted d-block">
                {member.max_books_allowed ?? 0} books / {member.max_loan_days ?? 0} days (₹
                {Number(member.fine_per_day ?? 0).toFixed(2)}/day)
              </small>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Active Loans / Quota</div>
              <div className="fw-bold">
                {member.active_loans_count ?? 0} / {member.max_books_allowed ?? 0} Books
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Unpaid Fine Balance</div>
              <div className="fw-bold">
                {unpaidFine > 0 ? (
                  <span className="text-danger">₹{unpaidFine.toFixed(2)}</span>
                ) : (
                  <span className="text-success">No Dues</span>
                )}
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Joined Date</div>
              <div className="fw-semibold">
                {formatDate(member.joined_date || member.created_at)}
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Branch</div>
              <div className="fw-semibold">{member.branch_name || '-'}</div>
            </Col>

            {member.guardian_phone && (
              <Col sm={6} md={3}>
                <div className="text-muted small">Guardian Contact</div>
                <div className="fw-semibold">{member.guardian_phone}</div>
              </Col>
            )}

            {member.member_address && (
              <Col sm={12} md={6}>
                <div className="text-muted small">Address</div>
                <div className="fw-semibold">{member.member_address}</div>
              </Col>
            )}
          </Row>
        </Card.Body>
      </Card>

      {/* Borrowing History Card */}
      {canViewCirculations && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <Row className="align-items-center justify-content-between g-2">
              <Col xs="auto">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Borrowing History
                </Card.Title>
              </Col>
              <Col md={7} lg={6}>
                <Row className="g-2 justify-content-end">
                  <Col sm={5}>
                    <Typeahead
                      id="member-details-loan-status"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={loanStatusOptions}
                      selected={loanStatusFilter ? [loanStatusFilter] : []}
                      placeholder="Filter by loan status..."
                      onChange={(sel) => {
                        setLoanStatusFilter(sel[0] || null);
                        setLoanPage(1);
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
                        placeholder="Search loan no., accession, book..."
                        value={loanSearchInput}
                        onChange={(e) => setLoanSearchInput(e.target.value)}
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
                  <th>Loan No.</th>
                  <th>Accession No.</th>
                  <th>Book Title</th>
                  <th>Issued Date</th>
                  <th>Due Date</th>
                  <th>Return Date</th>
                  <th className="text-center">Status</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {loanLoading && loans.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      <Spinner animation="border" size="sm" className="me-2" />
                      Loading borrowing history...
                    </td>
                  </tr>
                ) : loans.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      {loanSearch || loanStatusFilter
                        ? 'No borrowing records match your filters.'
                        : 'No borrowing history recorded for this member.'}
                    </td>
                  </tr>
                ) : (
                  loans.map((ln, idx) => {
                    const rowNum = (loanPagination.page - 1) * loanPagination.limit + idx + 1;
                    const eff = ln.effective_loan_status || ln.loan_status;
                    return (
                      <tr key={ln.id}>
                        <td>{rowNum}</td>
                        <td>
                          <Link
                            to={`/admin/library/details/circulation/${encodeParam(ln.id)}`}
                            className="fw-semibold text-decoration-none"
                          >
                            {ln.circulation_no || ln.loan_no}
                          </Link>
                        </td>
                        <td className="text-primary fw-semibold">{ln.accession_no || '-'}</td>
                        <td>
                          {ln.book_id ? (
                            <Link
                              to={`/admin/library/details/book/${encodeParam(ln.book_id)}`}
                              className="fw-semibold text-decoration-none"
                            >
                              {ln.book_title}
                            </Link>
                          ) : (
                            ln.book_title || '-'
                          )}
                        </td>
                        <td>{formatDate(ln.issue_date || ln.issued_at)}</td>
                        <td className={eff === 'OVERDUE' ? 'text-danger fw-semibold' : ''}>
                          {formatDate(ln.due_date)}
                        </td>
                        <td>{ln.return_date ? formatDate(ln.return_date) : '-'}</td>
                        <td className="text-center">
                          <Badge bg={getLoanBadgeVariant(eff)}>{formatStatusLabel(eff)}</Badge>
                        </td>
                        <td className="text-end">
                          <Button
                            variant="outline-primary"
                            title="View Circulation Loan Details"
                            onClick={() =>
                              navigate(`/admin/library/details/circulation/${encodeParam(ln.id)}`)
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

export default MemberDetails;
