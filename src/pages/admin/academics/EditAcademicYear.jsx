import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchAcademicYearByIdApi,
  fetchAcademicYearsApi,
  createAcademicYearApi,
  updateAcademicYearApi,
} from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditAcademicYear = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [formData, setFormData] = useState({
    academic_year: '',
    start_date: '',
    end_date: '',
    status: '1',
    is_current: false,
    branch_id: null,
  });
  const [hasOtherCurrent, setHasOtherCurrent] = useState(true);
  const [isLockedCurrent, setIsLockedCurrent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadInitialData();
    const handleBranchChange = () => {
      loadInitialData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [rawId]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      const allRes = await fetchAcademicYearsApi().catch(() => ({ data: [] }));
      const list = Array.isArray(allRes?.data) ? allRes.data : Array.isArray(allRes) ? allRes : [];

      if (isEdit) {
        let yearData = null;
        try {
          const res = await fetchAcademicYearByIdApi(id);
          yearData = res?.data || res;
        } catch (e) {
          yearData = list.find((y) => String(y.id) === String(id));
        }

        if (yearData) {
          const otherCurrentExists = list.some(
            (y) => String(y.id) !== String(id) && Number(y.is_current) === 1
          );
          const isCurr = Number(yearData.is_current) === 1 || !otherCurrentExists;
          setHasOtherCurrent(otherCurrentExists);
          setIsLockedCurrent(isCurr);

          const cleanTitle =
            yearData.raw_academic_year ||
            String(yearData.academic_year || '').replace(/\s*\(current\)\s*$/i, '');

          setFormData({
            academic_year: cleanTitle,
            start_date: yearData.start_date ? String(yearData.start_date).split('T')[0] : '',
            end_date: yearData.end_date ? String(yearData.end_date).split('T')[0] : '',
            status: yearData.status === 2 || yearData.status === 0 ? '2' : '1',
            is_current: isCurr,
            branch_id: yearData.branch_id || null,
          });
        } else {
          toast.error('Academic year record not found.');
        }
      } else {
        const anyCurrentExists = list.some((y) => Number(y.is_current) === 1);
        setHasOtherCurrent(anyCurrentExists);
        setIsLockedCurrent(!anyCurrentExists);
        setFormData({
          academic_year: '',
          start_date: '',
          end_date: '',
          status: '1',
          is_current: !anyCurrentExists,
          branch_id: null,
        });
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load academic year details.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'is_current' && type === 'checkbox' && !checked) {
      if (isLockedCurrent || !hasOtherCurrent) {
        toast.warning(
          'At least one academic year must remain marked as current. Please select another academic year as current to replace this one.'
        );
        return;
      }
    }

    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.academic_year.trim()) {
      return toast.warning('Please enter Academic Year.');
    }
    if (!formData.start_date) {
      return toast.warning('Please select Start Date.');
    }
    if (!formData.end_date) {
      return toast.warning('Please select End Date.');
    }
    if (!formData.is_current && (isLockedCurrent || !hasOtherCurrent)) {
      return toast.warning('At least one academic year must remain marked as current.');
    }

    try {
      setSaving(true);
      const existingBranchId = parsePositiveBranchId(formData.branch_id);
      const activeBranchId = parsePositiveBranchId(localStorage.getItem('active_branch_id'));
      const resolvedBranchId = isEdit
        ? existingBranchId ?? activeBranchId ?? undefined
        : activeBranchId ?? undefined;

      const payload = {
        academic_year: formData.academic_year.replace(/\s*\(current\)\s*$/i, '').trim(),
        start_date: formData.start_date,
        end_date: formData.end_date,
        status: Number(formData.status),
        is_current: formData.is_current ? 1 : 0,
        ...(resolvedBranchId !== undefined ? { branch_id: resolvedBranchId } : {}),
      };

      if (isEdit) {
        await updateAcademicYearApi(id, payload);
        toast.success('Academic Year updated successfully!');
      } else {
        await createAcademicYearApi(payload);
        toast.success('Academic Year created successfully!');
      }
      navigate('/admin/academics/years');
    } catch (err) {
      toast.error(err.message || 'Failed to save academic year.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Year Master' : 'Add Year Master'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/years">Year Master</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Year Master' : 'Add Year Master'}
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
                Year Master
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="academic_year">
                    <Form.Label className="fw-semibold">
                      Academic Year <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="academic_year"
                      value={formData.academic_year}
                      onChange={handleChange}
                      placeholder="e.g. 2025 or 2025-2026"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="start_date">
                    <Form.Label className="fw-semibold">
                      Start Date <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="date"
                      name="start_date"
                      value={formData.start_date}
                      onChange={handleChange}
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="end_date">
                    <Form.Label className="fw-semibold">
                      End Date <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="date"
                      name="end_date"
                      value={formData.end_date}
                      onChange={handleChange}
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="status">
                    <Form.Label className="fw-semibold">
                      Status <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="status"
                      name="status"
                      options={STATUS_OPTIONS}
                      value={
                        STATUS_OPTIONS.find((opt) => opt.value === String(formData.status)) ||
                        STATUS_OPTIONS[0]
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

                <Col xs={12}>
                  <Form.Check
                    type="checkbox"
                    id="is_current"
                    name="is_current"
                    label="Is Current"
                    checked={formData.is_current}
                    onChange={handleChange}
                  />
                </Col>
              </Row>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => navigate('/admin/academics/years')}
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

export default EditAcademicYear;
