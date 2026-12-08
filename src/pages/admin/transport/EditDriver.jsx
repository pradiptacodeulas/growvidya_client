import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
} from 'react-bootstrap';
import {
  fetchDriverByIdApi,
  createDriverApi,
  updateDriverApi,
  checkDriverDuplicateApi,
} from '../../../api/adminTransport.api';
import { decodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';
import AppSelect from '../../../components/common/AppSelect';

const MAX_DOC_SIZE_BYTES = 100 * 1024; // 100 KB limit
const ID_PROOF_TYPES = [
  'Aadhaar Card',
  'PAN Card',
  'Voter ID',
  'Passport',
  'Other Government ID',
];
const ID_PROOF_TYPE_OPTIONS = ID_PROOF_TYPES.map((type) => ({ value: type, label: type }));
const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

/**
 * Compresses an image client-side to ensure it is <= 100 KB if needed.
 * PDFs cannot be compressed with canvas so they must be directly <= 100 KB.
 */
const compressDocIfNeeded = async (file) => {
  if (file.size <= MAX_DOC_SIZE_BYTES) {
    return file;
  }

  if (file.type === 'application/pdf') {
    throw new Error(
      `PDF size is ${(file.size / 1024).toFixed(1)} KB, which exceeds the 100 KB limit. Please choose a PDF under 100 KB.`
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        const maxDimension = 800;
        if (width > height && width > maxDimension) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else if (height > maxDimension) {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Try JPEG with 0.75 quality
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size <= MAX_DOC_SIZE_BYTES) {
              const compressedFile = new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
                type: 'image/jpeg',
              });
              resolve(compressedFile);
            } else if (blob) {
              // Try higher compression with 0.5 quality
              canvas.toBlob(
                (blob2) => {
                  if (blob2 && blob2.size <= MAX_DOC_SIZE_BYTES) {
                    const compressedFile2 = new File(
                      [blob2],
                      file.name.replace(/\.[^.]+$/, '.jpg'),
                      {
                        type: 'image/jpeg',
                      }
                    );
                    resolve(compressedFile2);
                  } else {
                    reject(
                      new Error(
                        `Unable to compress image under 100 KB (result was ${(
                          blob.size / 1024
                        ).toFixed(1)} KB). Please choose a smaller document.`
                      )
                    );
                  }
                },
                'image/jpeg',
                0.5
              );
            } else {
              reject(new Error('Failed to compress image document.'));
            }
          },
          'image/jpeg',
          0.75
        );
      };
      img.onerror = () => reject(new Error('Failed to load image for compression.'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read document file.'));
    reader.readAsDataURL(file);
  });
};

const EditDriver = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEditing = Boolean(id);

  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    license_number: '',
    id_proof_type: '',
    id_proof_number: '',
    gender: 'Male',
    status: '1',
  });

  // Driving License Document
  const [licenseFile, setLicenseFile] = useState(null);
  const [licensePreview, setLicensePreview] = useState(null);
  const [existingLicenseDoc, setExistingLicenseDoc] = useState(null);
  const [removeLicenseDoc, setRemoveLicenseDoc] = useState(false);
  const [licenseSizeInfo, setLicenseSizeInfo] = useState('');
  const [compressingLicense, setCompressingLicense] = useState(false);

  // Government ID Proof Document
  const [idProofFile, setIdProofFile] = useState(null);
  const [idProofPreview, setIdProofPreview] = useState(null);
  const [existingIdProofDoc, setExistingIdProofDoc] = useState(null);
  const [removeIdProofDoc, setRemoveIdProofDoc] = useState(false);
  const [idProofSizeInfo, setIdProofSizeInfo] = useState('');
  const [compressingIdProof, setCompressingIdProof] = useState(false);

  const [errors, setErrors] = useState({
    email: '',
    phone: '',
    license_number: '',
  });

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const validateEmail = (email) => {
    if (!email || !email.trim()) return '';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return 'Please enter a valid email address.';
    }
    return '';
  };

  const validatePhone = (phone) => {
    if (!phone || !phone.trim()) return 'Please enter Phone Number.';
    const cleanPhone = phone.trim().replace(/[\s\-()]/g, '');
    const phoneRegex = /^[+]?[0-9]{10,15}$/;
    if (!phoneRegex.test(cleanPhone)) {
      return 'Please enter a valid phone number (at least 10 digits).';
    }
    return '';
  };

  const validateLicense = (license) => {
    if (!license || !license.trim()) return '';
    if (license.trim().length < 3) {
      return 'License number must be at least 3 characters.';
    }
    return '';
  };

  const loadDriverData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetchDriverByIdApi(id);
      const data = res?.data?.driver || res?.data || res?.driver;
      if (data) {
        setFormData({
          first_name: data.first_name || '',
          last_name: data.last_name || '',
          email: data.email || '',
          phone: data.phone || '',
          license_number: data.license_number || data.driver_license || '',
          id_proof_type: data.id_proof_type || '',
          id_proof_number: data.id_proof_number || '',
          gender: data.gender || '',
          status: String(data.status !== undefined ? data.status : 1),
        });

        if (data.lisence_doc) {
          setExistingLicenseDoc(data.lisence_doc);
          setLicensePreview(resolveImageUrl(data.lisence_doc));
          setRemoveLicenseDoc(false);
        }
        if (data.id_proof_doc) {
          setExistingIdProofDoc(data.id_proof_doc);
          setIdProofPreview(resolveImageUrl(data.id_proof_doc));
          setRemoveIdProofDoc(false);
        }
      } else {
        toast.error('Driver details not found.');
        navigate('/admin/transport/driver');
      }
    } catch (err) {
      console.error('Error fetching driver details:', err);
      toast.error('Failed to load driver details.');
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadDriverData();
  }, [loadDriverData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleBlur = async (e) => {
    const { name, value } = e.target;
    if (name === 'email') {
      const emailErr = validateEmail(value);
      if (emailErr) {
        setErrors((prev) => ({ ...prev, email: emailErr }));
        return;
      }
      if (value.trim()) {
        try {
          const res = await checkDriverDuplicateApi({
            email: value.trim(),
            exclude_id: id || undefined,
          });
          if (res?.data?.isEmailDuplicate) {
            setErrors((prev) => ({
              ...prev,
              email: res?.data?.message || 'A driver with this email already exists.',
            }));
          } else {
            setErrors((prev) => ({ ...prev, email: '' }));
          }
        } catch {
          // ignore error on live blur check
        }
      } else {
        setErrors((prev) => ({ ...prev, email: '' }));
      }
    } else if (name === 'phone') {
      const phoneErr = validatePhone(value);
      if (phoneErr) {
        setErrors((prev) => ({ ...prev, phone: phoneErr }));
        return;
      }
      try {
        const res = await checkDriverDuplicateApi({
          phone: value.trim(),
          exclude_id: id || undefined,
        });
        if (res?.data?.isPhoneDuplicate) {
          setErrors((prev) => ({
            ...prev,
            phone: res?.data?.message || 'A driver with this phone number already exists.',
          }));
        } else {
          setErrors((prev) => ({ ...prev, phone: '' }));
        }
      } catch {
        // ignore error on live blur check
      }
    } else if (name === 'license_number') {
      const licenseErr = validateLicense(value);
      if (licenseErr) {
        setErrors((prev) => ({ ...prev, license_number: licenseErr }));
        return;
      }
      if (value.trim()) {
        try {
          const res = await checkDriverDuplicateApi({
            license_number: value.trim(),
            exclude_id: id || undefined,
          });
          if (res?.data?.isLicenseDuplicate) {
            setErrors((prev) => ({
              ...prev,
              license_number:
                res?.data?.message || 'A driver with this license number already exists.',
            }));
          } else {
            setErrors((prev) => ({ ...prev, license_number: '' }));
          }
        } catch {
          // ignore error on live blur check
        }
      } else {
        setErrors((prev) => ({ ...prev, license_number: '' }));
      }
    }
  };

  // Driving License file upload handler
  const handleLicenseFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/');
    if (!isPdf && !isImage) {
      toast.warning('Please select a valid PDF or image file (JPG, PNG, WEBP).');
      e.target.value = '';
      return;
    }

    try {
      setCompressingLicense(true);
      const readyFile = await compressDocIfNeeded(file);
      if (readyFile.size > MAX_DOC_SIZE_BYTES) {
        toast.error(
          `License document exceeds 100 KB limit (${(readyFile.size / 1024).toFixed(1)} KB).`
        );
        e.target.value = '';
        return;
      }
      setLicenseFile(readyFile);
      setLicensePreview(URL.createObjectURL(readyFile));
      setLicenseSizeInfo(`${(readyFile.size / 1024).toFixed(1)} KB`);
      setRemoveLicenseDoc(false);
    } catch (err) {
      toast.error(err.message || 'License document exceeds the 100 KB limit.');
      e.target.value = '';
    } finally {
      setCompressingLicense(false);
    }
  };

  const handleRemoveLicenseDoc = () => {
    setLicenseFile(null);
    setLicensePreview(null);
    setExistingLicenseDoc(null);
    setLicenseSizeInfo('');
    setRemoveLicenseDoc(true);
    const input = document.getElementById('driver_license_input');
    if (input) input.value = '';
  };

  // Government ID Proof file upload handler
  const handleIdProofFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/');
    if (!isPdf && !isImage) {
      toast.warning('Please select a valid PDF or image file (JPG, PNG, WEBP).');
      e.target.value = '';
      return;
    }

    try {
      setCompressingIdProof(true);
      const readyFile = await compressDocIfNeeded(file);
      if (readyFile.size > MAX_DOC_SIZE_BYTES) {
        toast.error(
          `ID Proof document exceeds 100 KB limit (${(readyFile.size / 1024).toFixed(1)} KB).`
        );
        e.target.value = '';
        return;
      }
      setIdProofFile(readyFile);
      setIdProofPreview(URL.createObjectURL(readyFile));
      setIdProofSizeInfo(`${(readyFile.size / 1024).toFixed(1)} KB`);
      setRemoveIdProofDoc(false);
    } catch (err) {
      toast.error(err.message || 'ID Proof document exceeds the 100 KB limit.');
      e.target.value = '';
    } finally {
      setCompressingIdProof(false);
    }
  };

  const handleRemoveIdProofDoc = () => {
    setIdProofFile(null);
    setIdProofPreview(null);
    setExistingIdProofDoc(null);
    setIdProofSizeInfo('');
    setRemoveIdProofDoc(true);
    const input = document.getElementById('driver_id_proof_input');
    if (input) input.value = '';
  };

  const getIdProofPlaceholder = () => {
    switch (formData.id_proof_type) {
      case 'Aadhaar Card':
        return 'e.g. 12-digit Aadhaar Number (XXXX XXXX XXXX)';
      case 'PAN Card':
        return 'e.g. ABCDE1234F';
      case 'Voter ID':
        return 'e.g. Voter ID / EPIC Number';
      case 'Passport':
        return 'e.g. Passport Number';
      default:
        return 'e.g. Government ID Number';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.first_name.trim()) {
      toast.warning('Please enter Driver First Name.');
      return;
    }

    const phoneErr = validatePhone(formData.phone);
    if (phoneErr) {
      setErrors((prev) => ({ ...prev, phone: phoneErr }));
      toast.warning(phoneErr);
      return;
    }

    const emailErr = validateEmail(formData.email);
    if (emailErr) {
      setErrors((prev) => ({ ...prev, email: emailErr }));
      toast.warning(emailErr);
      return;
    }

    // 1. Driving License Number validation (Required)
    if (!formData.license_number.trim()) {
      setErrors((prev) => ({ ...prev, license_number: 'Please enter Driving License Number.' }));
      toast.warning('Please enter Driving License Number.');
      return;
    }
    const licenseErr = validateLicense(formData.license_number);
    if (licenseErr) {
      setErrors((prev) => ({ ...prev, license_number: licenseErr }));
      toast.warning(licenseErr);
      return;
    }

    // 2. Driving License Document validation (Required)
    const hasLicenseDoc = Boolean(licenseFile || (existingLicenseDoc && !removeLicenseDoc));
    if (!hasLicenseDoc) {
      toast.warning('Please upload the Driving License Document.');
      return;
    }

    // 3. Government ID Proof Type validation (Required)
    if (!formData.id_proof_type.trim()) {
      toast.warning('Please select Government ID Proof Type.');
      return;
    }

    // 4. Government ID Proof Number validation (Required)
    if (!formData.id_proof_number.trim()) {
      toast.warning('Please enter Government ID Proof Number.');
      return;
    }

    // 5. Government ID Proof Document validation (Required)
    const hasIdProofDoc = Boolean(idProofFile || (existingIdProofDoc && !removeIdProofDoc));
    if (!hasIdProofDoc) {
      toast.warning('Please upload the Government ID Proof Document.');
      return;
    }

    if (errors.email || errors.phone || errors.license_number) {
      toast.warning('Please resolve validation errors before saving.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = new FormData();
      payload.append('first_name', formData.first_name.trim());
      payload.append('last_name', (formData.last_name || '').trim());
      payload.append('email', (formData.email || '').trim());
      payload.append('phone', (formData.phone || '').trim());
      payload.append('license_number', (formData.license_number || '').trim());
      payload.append('id_proof_type', (formData.id_proof_type || '').trim());
      payload.append('id_proof_number', (formData.id_proof_number || '').trim());
      payload.append('status', formData.status);

      if (licenseFile) {
        payload.append('license_doc', licenseFile);
      } else if (removeLicenseDoc) {
        payload.append('remove_license_doc', 'true');
      }

      if (idProofFile) {
        payload.append('id_proof_doc', idProofFile);
      } else if (removeIdProofDoc) {
        payload.append('remove_id_proof_doc', 'true');
      }

      if (isEditing) {
        await updateDriverApi(id, payload);
        toast.success('Driver updated successfully!');
      } else {
        await createDriverApi(payload);
        toast.success('Driver registered successfully!');
      }
      navigate('/admin/transport/driver');
    } catch (err) {
      console.error('Error saving driver:', err);
      const errMsg = err.response?.data?.message || 'Failed to save driver.';
      if (errMsg.toLowerCase().includes('email')) {
        setErrors((prev) => ({ ...prev, email: errMsg }));
      }
      if (errMsg.toLowerCase().includes('phone')) {
        setErrors((prev) => ({ ...prev, phone: errMsg }));
      }
      if (errMsg.toLowerCase().includes('license') || errMsg.toLowerCase().includes('lisence')) {
        setErrors((prev) => ({ ...prev, license_number: errMsg }));
      }
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const isPdfFile = (file, url) => {
    if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
      return true;
    }
    if (typeof url === 'string' && url.toLowerCase().includes('.pdf')) {
      return true;
    }
    return false;
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEditing ? 'Edit Driver' : 'Add Driver'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/transport/driver' }}>
              Driver List
            </Breadcrumb.Item>
            <Breadcrumb.Item active>{isEditing ? 'Edit Driver' : 'Add Driver'}</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Form onSubmit={handleSubmit}>
        {/* Card 1: Basic Information */}
        <Card className="shadow-sm mb-3">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Driver Information
            </Card.Title>
          </Card.Header>
          <Card.Body>
            {loading ? (
              <div className="text-center py-5 text-muted">
                <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                Loading driver details...
              </div>
            ) : (
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="first_name">
                    <Form.Label className="fw-semibold">
                      First Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="first_name"
                      value={formData.first_name}
                      onChange={handleChange}
                      placeholder="e.g. John"
                      required
                      disabled={submitting}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="last_name">
                    <Form.Label className="fw-semibold">Last Name</Form.Label>
                    <Form.Control
                      type="text"
                      name="last_name"
                      value={formData.last_name}
                      onChange={handleChange}
                      placeholder="e.g. Doe"
                      disabled={submitting}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="phone">
                    <Form.Label className="fw-semibold">
                      Phone Number <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="tel"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="e.g. 9876543210"
                      isInvalid={Boolean(errors.phone)}
                      required
                      disabled={submitting}
                    />
                    {errors.phone && (
                      <Form.Control.Feedback type="invalid">{errors.phone}</Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="email">
                    <Form.Label className="fw-semibold">Email Address</Form.Label>
                    <Form.Control
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="e.g. driver@school.com"
                      isInvalid={Boolean(errors.email)}
                      disabled={submitting}
                    />
                    {errors.email && (
                      <Form.Control.Feedback type="invalid">{errors.email}</Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="status">
                    <Form.Label className="fw-semibold">
                      Status <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="status"
                      name="status"
                      options={STATUS_OPTIONS}
                      value={
                        STATUS_OPTIONS.find(
                          (o) => String(o.value) === String(formData.status)
                        ) || null
                      }
                      onChange={(opt) =>
                        handleChange({
                          target: { name: 'status', value: opt ? opt.value : '1' },
                        })
                      }
                      isDisabled={submitting}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>
              </Row>
            )}
          </Card.Body>
        </Card>

        {/* Card 2: Driver Verification & ID Proof Documents */}
        <Card className="shadow-sm mb-3">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 fw-bold">
              ID Proof &amp; Verification Documents
            </Card.Title>
          </Card.Header>
          <Card.Body>
            {/* 1. Driving License Section */}
            <div className="mb-4 pb-3 border-bottom">
              <h6 className="fw-bold text-primary mb-3">
                <i className="ti ti-id me-2"></i>1. Driving License Verification
              </h6>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="license_number">
                    <Form.Label className="fw-semibold">
                      Driving License Number <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="license_number"
                      value={formData.license_number}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="e.g. DL-1420110012345"
                      isInvalid={Boolean(errors.license_number)}
                      required
                      disabled={submitting}
                    />
                    {errors.license_number && (
                      <Form.Control.Feedback type="invalid">
                        {errors.license_number}
                      </Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="driver_license_input">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <Form.Label className="fw-semibold mb-0">
                        Driving License Document <span className="text-danger">*</span>{' '}
                        <small className="text-muted fw-normal">(Max 100 KB)</small>
                      </Form.Label>
                      {licenseSizeInfo && (
                        <Badge bg="light" text="primary" className="border fw-normal">
                          {licenseSizeInfo}
                        </Badge>
                      )}
                    </div>
                    <Form.Control
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      onChange={handleLicenseFileChange}
                      disabled={compressingLicense || submitting}
                    />
                    <Form.Text className="text-muted d-block mt-1">
                      Accepted formats: PDF, JPG, PNG, WEBP (Max 100 KB).
                    </Form.Text>

                    {compressingLicense && (
                      <div className="text-muted small mt-1">
                        <Spinner animation="border" size="sm" className="me-1" />
                        Optimizing document to fit under 100 KB...
                      </div>
                    )}

                    {licensePreview && (
                      <div className="d-flex align-items-center gap-2 mt-2 p-2 bg-light rounded border">
                        {isPdfFile(licenseFile, licensePreview) ? (
                          <div
                            className="d-flex align-items-center justify-content-center bg-danger-subtle text-danger rounded border flex-shrink-0"
                            style={{ width: '48px', height: '48px' }}
                          >
                            <i className="ti ti-file-type-pdf fs-4"></i>
                          </div>
                        ) : (
                          <img
                            src={licensePreview}
                            alt="License Preview"
                            className="rounded border flex-shrink-0"
                            style={{ width: '48px', height: '48px', objectFit: 'cover' }}
                          />
                        )}
                        <div className="flex-grow-1 overflow-hidden">
                          <span className="small text-truncate d-block fw-medium">
                            {licenseFile ? licenseFile.name : 'Current License Document'}
                          </span>
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <span className="small text-success">
                              <i className="ti ti-check me-1"></i>Within 100 KB limit
                            </span>
                            {existingLicenseDoc && !licenseFile && (
                              <a
                                href={resolveImageUrl(existingLicenseDoc)}
                                target="_blank"
                                rel="noreferrer"
                                className="small text-primary text-decoration-underline"
                              >
                                View Full Document
                              </a>
                            )}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline-danger"
                          size="sm"
                          onClick={handleRemoveLicenseDoc}
                          title="Remove License Document"
                          disabled={submitting}
                        >
                          <i className="ti ti-trash"></i>
                        </Button>
                      </div>
                    )}
                  </Form.Group>
                </Col>
              </Row>
            </div>

            {/* 2. Government ID Proof Section */}
            <div>
              <h6 className="fw-bold text-primary mb-3">
                <i className="ti ti-user-check me-2"></i>2. Government ID Proof
              </h6>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="id_proof_type">
                    <Form.Label className="fw-semibold">
                      ID Proof Type <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="id_proof_type"
                      name="id_proof_type"
                      options={ID_PROOF_TYPE_OPTIONS}
                      value={
                        ID_PROOF_TYPE_OPTIONS.find((o) => o.value === formData.id_proof_type) ||
                        null
                      }
                      onChange={(opt) =>
                        handleChange({
                          target: { name: 'id_proof_type', value: opt ? opt.value : '' },
                        })
                      }
                      placeholder="-- Select ID Proof Type --"
                      isDisabled={submitting}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="id_proof_number">
                    <Form.Label className="fw-semibold">
                      ID Proof Number <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="id_proof_number"
                      value={formData.id_proof_number}
                      onChange={handleChange}
                      placeholder={getIdProofPlaceholder()}
                      required
                      disabled={submitting}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="driver_id_proof_input">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <Form.Label className="fw-semibold mb-0">
                        Government ID Document <span className="text-danger">*</span>{' '}
                        <small className="text-muted fw-normal">(Max 100 KB)</small>
                      </Form.Label>
                      {idProofSizeInfo && (
                        <Badge bg="light" text="primary" className="border fw-normal">
                          {idProofSizeInfo}
                        </Badge>
                      )}
                    </div>
                    <Form.Control
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      onChange={handleIdProofFileChange}
                      disabled={compressingIdProof || submitting}
                    />
                    <Form.Text className="text-muted d-block mt-1">
                      Accepted formats: PDF, JPG, PNG, WEBP (Max 100 KB).
                    </Form.Text>

                    {compressingIdProof && (
                      <div className="text-muted small mt-1">
                        <Spinner animation="border" size="sm" className="me-1" />
                        Optimizing document to fit under 100 KB...
                      </div>
                    )}

                    {idProofPreview && (
                      <div className="d-flex align-items-center gap-2 mt-2 p-2 bg-light rounded border">
                        {isPdfFile(idProofFile, idProofPreview) ? (
                          <div
                            className="d-flex align-items-center justify-content-center bg-danger-subtle text-danger rounded border flex-shrink-0"
                            style={{ width: '48px', height: '48px' }}
                          >
                            <i className="ti ti-file-type-pdf fs-4"></i>
                          </div>
                        ) : (
                          <img
                            src={idProofPreview}
                            alt="ID Proof Preview"
                            className="rounded border flex-shrink-0"
                            style={{ width: '48px', height: '48px', objectFit: 'cover' }}
                          />
                        )}
                        <div className="flex-grow-1 overflow-hidden">
                          <span className="small text-truncate d-block fw-medium">
                            {idProofFile ? idProofFile.name : 'Current ID Proof Document'}
                          </span>
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <span className="small text-success">
                              <i className="ti ti-check me-1"></i>Within 100 KB limit
                            </span>
                            {existingIdProofDoc && !idProofFile && (
                              <a
                                href={resolveImageUrl(existingIdProofDoc)}
                                target="_blank"
                                rel="noreferrer"
                                className="small text-primary text-decoration-underline"
                              >
                                View Full Document
                              </a>
                            )}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline-danger"
                          size="sm"
                          onClick={handleRemoveIdProofDoc}
                          title="Remove ID Proof Document"
                          disabled={submitting}
                        >
                          <i className="ti ti-trash"></i>
                        </Button>
                      </div>
                    )}
                  </Form.Group>
                </Col>
              </Row>
            </div>
          </Card.Body>

          <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/transport/driver')}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={submitting || loading || compressingLicense || compressingIdProof}
            >
              {submitting && <Spinner animation="border" size="sm" className="me-2" />}
              {submitting ? 'Submitting...' : 'Submit'}
            </Button>
          </Card.Footer>
        </Card>
      </Form>
    </div>
  );
};

export default EditDriver;
