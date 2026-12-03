import { useEffect, useState, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  ListGroup,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentProfileApi, updateStudentProfileApi } from '../../api/studentPortal.api';
import { updateStudentState } from '../../store/slices/studentAuthSlice';
import Avatar from '../../components/common/Avatar';
import { resolveImageUrl } from '../../utils/url.util';

const formatDate = (val) => {
  if (!val) return 'N/A';
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.slice(0, 10).split('-').map(Number);
    const localDt = new Date(y, m - 1, d);
    if (!Number.isNaN(localDt.getTime())) {
      return localDt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return str;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatGenderLabel = (gender, genderName) => {
  if (genderName && String(genderName).trim()) return String(genderName).trim();
  const raw = gender !== undefined && gender !== null ? String(gender).trim().toLowerCase() : '';
  if (raw === '1' || raw === 'male') return 'Male';
  if (raw === '2' || raw === 'female') return 'Female';
  if (raw === '3' || raw === 'other' || raw === 'others') return 'Others';
  return raw || 'N/A';
};

const StudentProfile = () => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const { student: authStudent } = useSelector((state) => state.studentAuth);

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showEditModal, setShowEditModal] = useState(() => searchParams.get('edit') === '1');
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    picture: '',
  });
  const [imagePreview, setImagePreview] = useState('');

  const populateForm = useCallback((data) => {
    if (!data) return;
    setFormData({
      first_name: data.first_name || '',
      last_name: data.last_name || '',
      picture: '',
    });
    setImagePreview(resolveImageUrl(data.picture) || '');
  }, []);

  const loadProfile = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchStudentProfileApi();
        const data = res?.data?.data ?? res?.data ?? null;
        if (data) {
          setStudent(data);
          populateForm(data);
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load student profile.');
        }
      } finally {
        setLoading(false);
      }
    },
    [populateForm]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadProfile({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadProfile]);

  const closeEditModal = () => {
    if (saving) return;
    setShowEditModal(false);
    if (searchParams.get('edit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image size must be less than 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result);
      setFormData((prev) => ({ ...prev, picture: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!formData.first_name.trim()) {
      toast.warning('First name is required.');
      return;
    }

    try {
      setSaving(true);
      // Date of Birth & Gender are locked — students may only edit Name and Profile Picture
      const payload = {
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
      };
      if (formData.picture) {
        payload.picture = formData.picture;
      }

      const res = await updateStudentProfileApi(payload);
      if (res?.data?.success) {
        toast.success('Profile updated successfully.');
        closeEditModal();
        const updatedStudent = res.data.data || { ...student, ...payload };
        setStudent(updatedStudent);
        dispatch(updateStudentState(updatedStudent));
      } else {
        toast.error(res?.data?.message || 'Failed to update profile.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const activeStudent = student || authStudent;
  const fullName =
    activeStudent?.full_name ||
    `${activeStudent?.first_name || ''} ${activeStudent?.last_name || ''}`.trim() ||
    'Student';

  const guardiansList = Array.isArray(activeStudent?.guardians)
    ? activeStudent.guardians
    : Array.isArray(activeStudent?.parents)
    ? activeStudent.parents
    : activeStudent?.guardian
    ? [activeStudent.guardian]
    : activeStudent?.parent
    ? [activeStudent.parent]
    : [];

  const formattedAddress =
    activeStudent?.address_info?.formatted_address ||
    activeStudent?.address?.current_address ||
    activeStudent?.current_address?.formatted_address ||
    (typeof activeStudent?.current_address === 'string' ? activeStudent.current_address : '') ||
    '';

  const personalRows = [
    { label: 'Full Name', value: fullName, bold: true },
    {
      label: 'Gender',
      value: formatGenderLabel(activeStudent?.gender, activeStudent?.gender_name),
    },
    { label: 'Date of Birth', value: formatDate(activeStudent?.date_of_birth) },
    {
      label: 'Blood Group',
      badge: activeStudent?.blood_group_name || activeStudent?.blood_group || 'N/A',
    },
    { label: 'Admission Date', value: formatDate(activeStudent?.admission_date) },
    {
      label: 'Religion / Category',
      value: `${activeStudent?.religion_name || activeStudent?.religion || 'N/A'} / ${
        activeStudent?.category_name || activeStudent?.category || 'General'
      }`,
    },
    {
      label: 'Mother Tongue',
      value: activeStudent?.mother_tongue_name || activeStudent?.mother_tongue || 'N/A',
    },
    { label: 'Languages Known', value: activeStudent?.language_known || 'N/A' },
  ];

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">My Profile</h3>
          <p className="text-muted fs-14 mb-0">
            Review your academic identity, personal details, guardian contact, and address.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadProfile()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              populateForm(activeStudent);
              setShowEditModal(true);
            }}
            disabled={loading}
          >
            Edit Profile
          </Button>
        </div>
      </div>

      {/* Identity Summary Card */}
      <Card className="border-0 shadow-sm mb-4">
        <Card.Body className="d-md-flex align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <Avatar
              src={resolveImageUrl(activeStudent?.picture)}
              name={fullName}
              size={64}
              rounded
            />
            <div>
              <h4 className="fw-bold text-dark mb-1">{fullName}</h4>
              <div className="d-flex align-items-center flex-wrap gap-2 fs-14 text-muted">
                <span>
                  Class:{' '}
                  <strong className="text-dark">
                    {activeStudent?.class_name || 'N/A'}
                    {activeStudent?.section_name ? ` (${activeStudent.section_name})` : ''}
                  </strong>
                </span>
                <span>&middot;</span>
                <span>
                  Roll No: <strong className="text-dark">{activeStudent?.roll_number || 'N/A'}</strong>
                </span>
                <span>&middot;</span>
                <span>
                  Adm No:{' '}
                  <strong className="text-dark">{activeStudent?.admission_number || 'N/A'}</strong>
                </span>
              </div>
            </div>
          </div>
          {activeStudent?.academic_year_name && (
            <div className="mt-2 mt-md-0">
              <Badge bg="primary" className="fs-13 px-3 py-2">
                Session: {activeStudent.academic_year_name}
              </Badge>
            </div>
          )}
        </Card.Body>
      </Card>

      {loading ? (
        <Card className="border-0 shadow-sm">
          <Card.Body className="text-center py-5 text-muted fs-14">
            <Spinner animation="border" size="sm" className="me-2 text-primary" />
            Loading profile details...
          </Card.Body>
        </Card>
      ) : (
        <Row className="g-3">
          {/* Personal & Academic Details (ListGroup flush = zero trailing border on last item) */}
          <Col lg={6}>
            <Card className="border-0 shadow-sm h-100 mb-0">
              <Card.Header className="bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Personal &amp; Academic Details</h5>
              </Card.Header>
              <ListGroup variant="flush">
                {personalRows.map((row) => (
                  <ListGroup.Item
                    key={row.label}
                    className="py-3 px-3 d-flex align-items-center justify-content-between gap-3"
                  >
                    <span className="text-muted fs-14 fw-semibold">{row.label}</span>
                    {row.badge ? (
                      <Badge bg="danger" className="fs-13 px-3 py-2">
                        {row.badge}
                      </Badge>
                    ) : (
                      <span
                        className={`text-end fs-14 ${
                          row.bold ? 'fw-semibold text-dark' : 'text-dark'
                        }`}
                      >
                        {row.value}
                      </span>
                    )}
                  </ListGroup.Item>
                ))}
              </ListGroup>
            </Card>
          </Col>

          {/* Contact, Guardian & Address */}
          <Col lg={6}>
            <Card className="border-0 shadow-sm h-100 mb-0">
              <Card.Header className="bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Contact, Guardian &amp; Address Details</h5>
              </Card.Header>
              <ListGroup variant="flush">
                <ListGroup.Item className="py-3 px-3">
                  <Row className="g-3">
                    <Col sm={6}>
                      <div className="text-muted fs-13 mb-1">Primary Contact Number</div>
                      <span className="fw-semibold text-dark fs-14">
                        {activeStudent?.primary_contact_number || 'N/A'}
                      </span>
                    </Col>
                    <Col sm={6}>
                      <div className="text-muted fs-13 mb-1">Email Address</div>
                      <span className="fw-semibold text-dark fs-14 text-break">
                        {activeStudent?.email_address || 'N/A'}
                      </span>
                    </Col>
                  </Row>
                </ListGroup.Item>

                <ListGroup.Item className="py-3 px-3">
                  <h6 className="fw-bold text-dark mb-2">Guardian</h6>
                  {guardiansList.length > 0 ? (
                    <div className="d-flex flex-column gap-2">
                      {guardiansList.map((g, idx) => (
                        <div key={g.id || idx} className="p-3 bg-white rounded border">
                          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                            <span className="fw-semibold text-dark fs-15">
                              {g.full_name ||
                                `${g.first_name || ''} ${g.last_name || ''}`.trim() ||
                                'Guardian'}
                            </span>
                            <div className="d-flex align-items-center gap-1">
                              <Badge bg="primary" className="fs-12 px-2 py-1">
                                {g.relation || 'Guardian'}
                              </Badge>
                              {g.is_guardian && guardiansList.length > 1 && (
                                <Badge bg="info" className="fs-12 px-2 py-1">
                                  Primary
                                </Badge>
                              )}
                            </div>
                          </div>
                          {g.occupation && (
                            <div className="fs-13 text-muted mb-1">Occupation: {g.occupation}</div>
                          )}
                          <div className="d-flex flex-wrap gap-3 fs-13 text-muted">
                            <span>Phone: {g.phone || 'N/A'}</span>
                            <span className="text-break">Email: {g.email || 'N/A'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted fs-14 mb-0">No guardian contact linked yet.</p>
                  )}
                </ListGroup.Item>

                <ListGroup.Item className="py-3 px-3">
                  <h6 className="fw-bold text-dark mb-1">Address</h6>
                  <p className="text-muted fs-14 mb-0">
                    {formattedAddress || 'No address recorded.'}
                  </p>
                </ListGroup.Item>
              </ListGroup>
            </Card>
          </Col>
        </Row>
      )}

      {/* Edit Profile Modal (DOB & Gender strictly locked) */}
      <Modal show={showEditModal} onHide={closeEditModal} centered size="lg">
        <Modal.Header closeButton={!saving}>
          <Modal.Title className="fw-bold h5">Edit My Profile</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSaveProfile}>
          <Modal.Body>
            <div className="d-flex align-items-center gap-3 mb-3 p-3 bg-light rounded border">
              <Avatar
                src={imagePreview || resolveImageUrl(activeStudent?.picture)}
                name={fullName}
                size={56}
                rounded
              />
              <div className="flex-grow-1">
                <Form.Label className="fs-13 fw-semibold mb-1">Profile Picture</Form.Label>
                <Form.Control
                  type="file"
                  size="sm"
                  accept="image/*"
                  onChange={handleImageChange}
                />
                <Form.Text className="text-muted">JPG, PNG, or WEBP (Max 2MB)</Form.Text>
              </div>
            </div>

            <Row className="g-3">
              <Col sm={6}>
                <Form.Group>
                  <Form.Label className="fs-13 fw-semibold">
                    First Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>
              <Col sm={6}>
                <Form.Group>
                  <Form.Label className="fs-13 fw-semibold">Last Name</Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                  />
                </Form.Group>
              </Col>
              <Col sm={6}>
                <Form.Group>
                  <Form.Label className="fs-13 fw-semibold">Gender</Form.Label>
                  <Form.Control
                    type="text"
                    value={formatGenderLabel(activeStudent?.gender, activeStudent?.gender_name)}
                    readOnly
                    disabled
                  />
                </Form.Group>
              </Col>
              <Col sm={6}>
                <Form.Group>
                  <Form.Label className="fs-13 fw-semibold">Date of Birth</Form.Label>
                  <Form.Control
                    type="text"
                    value={formatDate(activeStudent?.date_of_birth)}
                    readOnly
                    disabled
                  />
                </Form.Group>
              </Col>
              <Col sm={6}>
                <Form.Group>
                  <Form.Label className="fs-13 fw-semibold">Primary Phone</Form.Label>
                  <Form.Control
                    type="text"
                    value={activeStudent?.primary_contact_number || ''}
                    readOnly
                    disabled
                  />
                </Form.Group>
              </Col>
              <Col sm={6}>
                <Form.Group>
                  <Form.Label className="fs-13 fw-semibold">Email Address</Form.Label>
                  <Form.Control
                    type="email"
                    value={activeStudent?.email_address || ''}
                    readOnly
                    disabled
                  />
                </Form.Group>
              </Col>
            </Row>
            <Form.Text className="text-muted d-block mt-3">
              Date of birth, gender, phone, and email are school-managed fields. Contact your school office for corrections.
            </Form.Text>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" size="sm" onClick={closeEditModal} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default StudentProfile;
