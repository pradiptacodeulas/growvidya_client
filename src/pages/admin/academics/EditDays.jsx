import { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import { fetchDayByIdApi, fetchDaysApi, updateDayApi, createDayApi } from '../../../api/adminAcademic.api';
import { useBranch } from '../../../context/BranchContext';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const DAY_STATUS_OPTIONS = [
  { value: '1', label: 'Working Day (Active)' },
  { value: '2', label: 'Weekend / Holiday (Inactive)' },
];

const EditDays = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const { user } = useSelector((state) => state.auth || {});
  const { activeBranchId } = useBranch();

  const resolvedActiveBranchId = useMemo(
    () =>
      parsePositiveBranchId(activeBranchId) ||
      parsePositiveBranchId(
        typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null
      ) ||
      parsePositiveBranchId(user?.branch_id ?? user?.branchId),
    [activeBranchId, user?.branch_id, user?.branchId]
  );

  const [formData, setFormData] = useState({
    day_name: '',
    branch_id: '',
    status: '1',
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isEdit || !id) return;
    const fetchDayDetails = async () => {
      try {
        setLoading(true);
        let dayData = null;
        try {
          const res = await fetchDayByIdApi(id);
          dayData = res?.data || res;
        } catch {
          // Fallback to fetch all days and find matching id
          const allRes = await fetchDaysApi();
          const daysList = Array.isArray(allRes?.data) ? allRes.data : Array.isArray(allRes) ? allRes : [];
          dayData = daysList.find((d) => String(d.id) === String(id));
        }

        if (dayData) {
          const existingBranchId = parsePositiveBranchId(dayData.branch_id);
          setFormData({
            day_name: dayData.day_name || '',
            branch_id: existingBranchId ? String(existingBranchId) : '',
            status: dayData.status === 2 || dayData.status === 0 ? '2' : '1',
          });
        } else {
          toast.error('Day record not found.');
        }
      } catch (err) {
        toast.error(err.message || 'Failed to load day details.');
      } finally {
        setLoading(false);
      }
    };
    fetchDayDetails();
  }, [id, isEdit]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.day_name.trim()) {
      return toast.warning('Please enter Day Name.');
    }

    try {
      setSaving(true);
      const resolvedBranchId = isEdit
        ? parsePositiveBranchId(formData.branch_id) || resolvedActiveBranchId || null
        : resolvedActiveBranchId || parsePositiveBranchId(formData.branch_id) || null;

      const payload = {
        day_name: formData.day_name.trim(),
        branch_id: resolvedBranchId,
        status: Number(formData.status),
      };

      if (isEdit) {
        await updateDayApi(id, payload);
        toast.success('Day updated successfully!');
      } else {
        await createDayApi(payload);
        toast.success('Day created successfully!');
      }
      navigate('/admin/academics/days');
    } catch (err) {
      toast.error(err.message || 'Failed to save day.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Days' : 'Add Days'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/days">Days</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Days' : 'Add Days'}
              </li>
            </ol>
          </nav>
        </div>
      </div>
      {/* /Page Header */}

      {loading ? (
        <Card className="p-5 text-center shadow-sm">
          <Spinner animation="border" variant="primary" className="mx-auto" role="status" />
        </Card>
      ) : (
        <Form onSubmit={handleSubmit}>
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Days
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="day_name">
                    <Form.Label className="fw-semibold">
                      Day Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="day_name"
                      value={formData.day_name}
                      onChange={handleChange}
                      placeholder="e.g. Monday"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="status">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <AppSelect
                      id="status"
                      name="status"
                      options={DAY_STATUS_OPTIONS}
                      value={
                        DAY_STATUS_OPTIONS.find((opt) => opt.value === String(formData.status)) ||
                        DAY_STATUS_OPTIONS[0]
                      }
                      onChange={(opt) =>
                        handleChange({
                          target: { name: 'status', value: opt ? opt.value : '1' },
                        })
                      }
                      isSearchable={false}
                      isClearable={false}
                      isDisabled={saving}
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => navigate('/admin/academics/days')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Saving...
                  </>
                ) : (
                  'Submit'
                )}
              </Button>
            </Card.Footer>
          </Card>
        </Form>
      )}
    </div>
  );
};

export default EditDays;
