import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Breadcrumb, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchLeaveTypeByIdApi,
  createLeaveTypeApi,
  updateLeaveTypeApi,
} from '../../../api/adminLeave.api';
import { fetchBranchesApi } from '../../../api/branch.api';
import { decodeParam } from '../../../utils/idHelper';

const ROLE_OPTIONS = [
  { value: '1', label: 'Staff' },
  { value: '2', label: 'Teacher' },
  { value: '3', label: 'Driver' },
];

const PAY_TYPE_OPTIONS = [
  { value: '1', label: 'Paid' },
  { value: '0', label: 'Non-Paid' },
];

const DOC_REQUIRED_OPTIONS = [
  { value: '0', label: 'No' },
  { value: '1', label: 'Yes' },
];

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const AddLeaveAssign = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const isEditMode = Boolean(id);

  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [role, setRole] = useState('1'); // '1' = Staff, '2' = Teacher, '3' = Driver
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Dynamic Rows state for Add mode (or single row for Edit mode)
  const [leaveRows, setLeaveRows] = useState([
    {
      id: null,
      leave_name: '',
      need_document: '0',
      is_paid: '1',
      no_leave: '1',
      sort_order: '1',
      status: '1',
    },
  ]);

  const loadBranches = async () => {
    try {
      setBranchesLoading(true);
      const res = await fetchBranchesApi({ status: 1 });
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setBranches(list);

      if (!isEditMode) {
        const activeBranchId = localStorage.getItem('active_branch_id');
        if (activeBranchId && activeBranchId !== 'all') {
          setSelectedBranchId(String(activeBranchId));
        } else if (list.length > 0) {
          const mainBranch = list.find((b) => b.is_main_branch === 1) || list[0];
          if (mainBranch) {
            setSelectedBranchId(String(mainBranch.id));
          }
        }
      }
    } catch (e) {
      console.error('Failed to load branches', e);
    } finally {
      setBranchesLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();

    const handleBranchChange = (e) => {
      const newBranch = e?.detail?.branchId ?? localStorage.getItem('active_branch_id');
      if (newBranch && newBranch !== 'all' && !isEditMode) {
        setSelectedBranchId(String(newBranch));
      }
    };

    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [isEditMode]);

  // Load existing data in Edit Mode
  useEffect(() => {
    if (isEditMode && id) {
      const loadDetails = async () => {
        try {
          setLoading(true);
          const res = await fetchLeaveTypeByIdApi(id);
          if (res?.data?.type || res?.type) {
            const t = res?.data?.type || res?.type;
            setRole(String(t.role || '1'));
            if (t.branch_id) {
              setSelectedBranchId(String(t.branch_id));
            }
            setLeaveRows([
              {
                id: t.id,
                leave_name: t.leave_name || '',
                need_document: String(t.need_document || '0'),
                is_paid: String(t.is_paid !== undefined ? t.is_paid : '1'),
                no_leave: String(t.no_leave || '1'),
                sort_order: String(t.sort_order || '1'),
                status: String(t.status !== undefined ? t.status : '1'),
              },
            ]);
          }
        } catch (err) {
          console.error('Error fetching leave assign details:', err);
          toast.error('Failed to load leave assignment details.');
        } finally {
          setLoading(false);
        }
      };

      loadDetails();
    }
  }, [isEditMode, id]);

  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: String(b.id),
        label: `${b.branch_name}${b.is_main_branch ? ' (Main Campus)' : ''}`,
      })),
    [branches]
  );

  const selectedBranchOption = useMemo(
    () => branchOptions.find((opt) => String(opt.value) === String(selectedBranchId)) || null,
    [branchOptions, selectedBranchId]
  );

  const selectedRoleOption = useMemo(
    () => ROLE_OPTIONS.find((opt) => String(opt.value) === String(role)) || null,
    [role]
  );

  // Add another row
  const addLeaveRow = () => {
    setLeaveRows((prev) => [
      ...prev,
      {
        id: null,
        leave_name: '',
        need_document: '0',
        is_paid: '1',
        no_leave: '1',
        sort_order: String(prev.length + 1),
        status: '1',
      },
    ]);
  };

  // Remove a row
  const removeLeaveRow = (index) => {
    if (leaveRows.length <= 1) return;
    setLeaveRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Update specific row field
  const handleRowChange = (index, field, value) => {
    setLeaveRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  // Form Submit
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedBranchId) {
      toast.warning('Please select a Campus / Branch.');
      return;
    }

    if (!role) {
      toast.warning('Please select a Role.');
      return;
    }

    // Validation
    for (let i = 0; i < leaveRows.length; i++) {
      const row = leaveRows[i];
      if (!row.leave_name || !row.leave_name.trim()) {
        toast.warning(`Please enter Leave Name for Row #${i + 1}`);
        return;
      }
      if (!row.no_leave || Number(row.no_leave) < 1) {
        toast.warning(`Please enter valid No of Leaves for Row #${i + 1}`);
        return;
      }
      if (!row.sort_order) {
        toast.warning(`Please enter Sort Order for Row #${i + 1}`);
        return;
      }
    }

    try {
      setSubmitting(true);

      if (isEditMode) {
        const row = leaveRows[0];
        await updateLeaveTypeApi(id, {
          role: Number(role),
          leave_name: row.leave_name.trim(),
          need_document: Number(row.need_document),
          is_paid: Number(row.is_paid !== undefined ? row.is_paid : 1),
          no_leave: Number(row.no_leave),
          sort_order: Number(row.sort_order),
          status: Number(row.status),
          branch_id: Number(selectedBranchId),
        });
        toast.success('Leave assignment updated successfully!');
      } else {
        await createLeaveTypeApi({
          role: Number(role),
          branch_id: Number(selectedBranchId),
          leaveRows: leaveRows.map((r) => ({
            ...r,
            is_paid: Number(r.is_paid !== undefined ? r.is_paid : 1),
          })),
        });
        toast.success('Leave assignment(s) created successfully!');
      }

      navigate('/admin/leaves/assign');
    } catch (err) {
      console.error('Error saving leave assignment:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save leave assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" role="status" />
        <p className="mt-2 text-muted">Loading leave assignment details...</p>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEditMode ? 'Edit Leave Assign' : 'Add Leave Assign'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/leaves/assign' }}>
              Leave Assign
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEditMode ? 'Edit Leave Assign' : 'Add Leave Assign'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Row>
        <Col md={12}>
          <Form onSubmit={handleSubmit}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Leave Assign
                </Card.Title>
              </Card.Header>

              <Card.Body>
                <Row className="g-3 mb-4">
                  <Col md={4}>
                    <Form.Group controlId="branch_id">
                      <Form.Label className="fw-semibold">
                        Campus / Branch <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="branch_id"
                        options={branchOptions}
                        value={selectedBranchOption}
                        onChange={(opt) => setSelectedBranchId(opt ? String(opt.value) : '')}
                        placeholder="Select Campus / Branch"
                        isLoading={branchesLoading}
                        isDisabled={submitting}
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={3}>
                    <Form.Group controlId="role">
                      <Form.Label className="fw-semibold">
                        Type <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="role"
                        options={ROLE_OPTIONS}
                        value={selectedRoleOption}
                        onChange={(opt) => setRole(opt ? String(opt.value) : '')}
                        placeholder="Select"
                        isDisabled={submitting}
                        isClearable
                      />
                    </Form.Group>
                  </Col>
                </Row>

                <div id="leaveRows">
                  {leaveRows.map((row, idx) => (
                    <Row
                      key={idx}
                      className="g-3 align-items-end p-3 mb-3 bg-white rounded border"
                    >
                      <Col md={!isEditMode && leaveRows.length > 1 ? 2 : 3}>
                        <Form.Group controlId={`leave_name_${idx}`}>
                          <Form.Label className="fw-semibold">
                            Leave Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            placeholder="Leave Name (e.g. Medical Leaves, Casual Leaves)"
                            value={row.leave_name}
                            onChange={(e) => handleRowChange(idx, 'leave_name', e.target.value)}
                            disabled={submitting}
                            required
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId={`is_paid_${idx}`}>
                          <Form.Label className="fw-semibold">Pay Type</Form.Label>
                          <AppSelect
                            id={`is_paid_${idx}`}
                            options={PAY_TYPE_OPTIONS}
                            value={
                              PAY_TYPE_OPTIONS.find(
                                (opt) => String(opt.value) === String(row.is_paid)
                              ) || null
                            }
                            onChange={(opt) =>
                              handleRowChange(idx, 'is_paid', opt ? opt.value : '1')
                            }
                            isDisabled={submitting}
                            isSearchable={false}
                            isClearable={false}
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId={`need_document_${idx}`}>
                          <Form.Label className="fw-semibold">Doc Required</Form.Label>
                          <AppSelect
                            id={`need_document_${idx}`}
                            options={DOC_REQUIRED_OPTIONS}
                            value={
                              DOC_REQUIRED_OPTIONS.find(
                                (opt) => String(opt.value) === String(row.need_document)
                              ) || null
                            }
                            onChange={(opt) =>
                              handleRowChange(idx, 'need_document', opt ? opt.value : '0')
                            }
                            isDisabled={submitting}
                            isSearchable={false}
                            isClearable={false}
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId={`no_leave_${idx}`}>
                          <Form.Label className="fw-semibold">
                            No of Leaves <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="number"
                            min={1}
                            placeholder="e.g. 5"
                            value={row.no_leave}
                            onChange={(e) => handleRowChange(idx, 'no_leave', e.target.value)}
                            disabled={submitting}
                            required
                          />
                        </Form.Group>
                      </Col>

                      <Col md={1}>
                        <Form.Group controlId={`sort_order_${idx}`}>
                          <Form.Label className="fw-semibold">
                            Order <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="number"
                            placeholder="Order"
                            value={row.sort_order}
                            onChange={(e) => handleRowChange(idx, 'sort_order', e.target.value)}
                            disabled={submitting}
                            required
                          />
                        </Form.Group>
                      </Col>

                      <Col md={2}>
                        <Form.Group controlId={`status_${idx}`}>
                          <Form.Label className="fw-semibold">Status</Form.Label>
                          <AppSelect
                            id={`status_${idx}`}
                            options={STATUS_OPTIONS}
                            value={
                              STATUS_OPTIONS.find(
                                (opt) => String(opt.value) === String(row.status)
                              ) || null
                            }
                            onChange={(opt) =>
                              handleRowChange(idx, 'status', opt ? opt.value : '1')
                            }
                            isDisabled={submitting}
                            isSearchable={false}
                            isClearable={false}
                          />
                        </Form.Group>
                      </Col>

                      {!isEditMode && leaveRows.length > 1 && (
                        <Col md={1} className="text-center">
                          <Button
                            type="button"
                            variant="outline-danger"
                            size="sm"
                            onClick={() => removeLeaveRow(idx)}
                            title="Remove Row"
                            disabled={submitting}
                          >
                            <i className="ti ti-trash"></i>
                          </Button>
                        </Col>
                      )}
                    </Row>
                  ))}
                </div>

                {!isEditMode && (
                  <div className="pt-2">
                    <Button
                      type="button"
                      variant="primary"
                      className="d-inline-flex align-items-center"
                      onClick={addLeaveRow}
                      disabled={submitting}
                    >
                      <i className="ti ti-circle-plus me-2"></i>Add New
                    </Button>
                  </div>
                )}
              </Card.Body>

              <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={() => navigate('/admin/leaves/assign')}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Submitting...
                    </>
                  ) : (
                    'Submit'
                  )}
                </Button>
              </Card.Footer>
            </Card>
          </Form>
        </Col>
      </Row>
    </div>
  );
};

export default AddLeaveAssign;
