import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import { Alert, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  getGeneralSettingsApi,
  updateGeneralSettingsApi,
  getStatesByCountryApi,
  getCitiesByStateApi,
} from '../../../api/adminMiscSetting.api';
import { uploadFileApi } from '../../../api/upload.api';
import { resolveImageUrl } from '../../../utils/url.util';
import { updateUserSchoolInfo } from '../../../store/slices/authSlice';
import { useBranch } from '../../../context/BranchContext';

const DAYS_OF_WEEK = [
  { id: 1, name: 'Monday' },
  { id: 2, name: 'Tuesday' },
  { id: 3, name: 'Wednesday' },
  { id: 4, name: 'Thursday' },
  { id: 5, name: 'Friday' },
  { id: 6, name: 'Saturday' },
  { id: 7, name: 'Sunday' },
];

const WEEKEND_OPTIONS = DAYS_OF_WEEK.map((d) => ({ value: d.id, label: d.name }));

const GeneralSetting = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth?.user);
  const { activeBranchName, isMultiBranch } = useBranch();
  const isSuperAdmin = Boolean(
    user?.isSuperAdmin || Number(user?.adminType ?? user?.admin_type) === 1
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [branchVersion, setBranchVersion] = useState(0);

  // Form State
  const [formData, setFormData] = useState({
    school_title: '',
    school_logo: '',
    phone: '',
    email: '',
    address: '',
    country: '',
    state: '',
    city: '',
    postal_code: '',
    established_year: '',
    website: '',
    affiliation_board: '',
    qr_code: '',
    bank_name: '',
    account_holder_name: '',
    account_number: '',
    ifsc_code: '',
    branch_name: '',
    upi_id: '',
  });

  // School Logo Upload State
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);

  // Payment QR Code Upload State
  const [qrFile, setQrFile] = useState(null);
  const [qrPreview, setQrPreview] = useState(null);

  // Weekends State (array of day numbers, e.g. [6, 7])
  const [selectedWeekends, setSelectedWeekends] = useState([6, 7]);

  // Dynamic Options
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);

  const countryOptions = useMemo(
    () =>
      (countries || []).map((c) => ({
        value: String(c.id),
        label: c.name || c.country || c.country_name || '',
      })),
    [countries]
  );

  const stateOptions = useMemo(
    () =>
      (states || []).map((s) => ({
        value: String(s.id),
        label: s.name || '',
      })),
    [states]
  );

  const cityOptions = useMemo(
    () =>
      (cities || []).map((ct) => ({
        value: String(ct.id),
        label: ct.name || '',
      })),
    [cities]
  );

  const selectedWeekendOptions = useMemo(
    () => WEEKEND_OPTIONS.filter((opt) => selectedWeekends.map(Number).includes(opt.value)),
    [selectedWeekends]
  );

  useEffect(() => {
    const onBranchChanged = () => setBranchVersion((v) => v + 1);
    window.addEventListener('branch_changed', onBranchChanged);
    return () => window.removeEventListener('branch_changed', onBranchChanged);
  }, []);

  // Fetch initial general settings
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        setLoading(true);
        const res = await getGeneralSettingsApi();
        if (res && res.data) {
          const { school, weekends, countries: countryList, states: stateList, cities: cityList } = res.data;

          setFormData({
            school_title: school?.school_title || school?.school_name || '',
            school_logo: school?.school_logo || '',
            phone: school?.phone || school?.phone_number || '',
            email: school?.email || '',
            address: school?.address || '',
            country: school?.country ? String(school.country) : '',
            state: school?.state ? String(school.state) : '',
            city: school?.city ? String(school.city) : '',
            postal_code: school?.postal_code || '',
            established_year: school?.established_year || '',
            website: school?.website || '',
            affiliation_board: school?.affiliation_board || '',
            qr_code: school?.qr_code || '',
            bank_name: school?.bank_name || '',
            account_holder_name: school?.account_holder_name || '',
            account_number: school?.account_number || '',
            ifsc_code: school?.ifsc_code || '',
            branch_name: school?.branch_name || '',
            upi_id: school?.upi_id || '',
          });

          if (Array.isArray(weekends)) {
            setSelectedWeekends(weekends.map(Number));
          }

          setCountries(countryList || []);
          setStates(stateList || []);
          setCities(cityList || []);
        }
      } catch (err) {
        console.error('Error loading general settings:', err);
        toast.error('Failed to load general settings.');
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, [branchVersion]);

  // Handle Country change -> load states
  const handleCountryChange = async (countryId) => {
    setFormData((prev) => ({ ...prev, country: countryId, state: '', city: '' }));
    setStates([]);
    setCities([]);
    if (!countryId) return;

    try {
      const res = await getStatesByCountryApi(countryId);
      if (res && res.data) {
        setStates(res.data || []);
      }
    } catch (err) {
      console.error('Error fetching states:', err);
    }
  };

  // Handle State change -> load cities
  const handleStateChange = async (stateId) => {
    setFormData((prev) => ({ ...prev, state: stateId, city: '' }));
    setCities([]);
    if (!stateId) return;

    try {
      const res = await getCitiesByStateApi(stateId);
      if (res && res.data) {
        setCities(res.data || []);
      }
    } catch (err) {
      console.error('Error fetching cities:', err);
    }
  };

  // Handle Logo file selection
  const handleLogoFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      toast.error('Invalid image format. Please select PNG, JPG, WEBP, or SVG.');
      return;
    }

    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  // Handle Remove Logo
  const handleRemoveLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    setFormData((prev) => ({ ...prev, school_logo: '' }));
  };

  // Handle QR Code file selection
  const handleQrFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      toast.error('Invalid image format. Please select PNG, JPG, WEBP, or SVG.');
      return;
    }

    setQrFile(file);
    setQrPreview(URL.createObjectURL(file));
  };

  // Handle Remove QR Code
  const handleRemoveQr = () => {
    setQrFile(null);
    setQrPreview(null);
    setFormData((prev) => ({ ...prev, qr_code: '' }));
  };

  // Handle Form Submission
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (selectedWeekends.length === 0) {
      toast.error('Please select at least one weekend day.');
      return;
    }

    if (!isSuperAdmin) {
      try {
        setSaving(true);
        await updateGeneralSettingsApi({
          weekends: selectedWeekends.map(Number),
        });
        toast.success('Branch weekend settings updated successfully.');
      } catch (err) {
        console.error('Error saving branch weekends:', err);
        toast.error(err.response?.data?.message || 'Failed to update branch weekend settings.');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!formData.school_title.trim()) {
      toast.error('Please enter school title.');
      return;
    }
    if (!formData.phone.trim()) {
      toast.error('Please enter phone number.');
      return;
    }
    if (!formData.address.trim()) {
      toast.error('Please enter address.');
      return;
    }
    if (!formData.country) {
      toast.error('Please select country.');
      return;
    }
    if (!formData.state) {
      toast.error('Please select state.');
      return;
    }
    if (!formData.city) {
      toast.error('Please select city.');
      return;
    }
    if (!formData.postal_code.trim()) {
      toast.error('Please enter postal code.');
      return;
    }

    try {
      setSaving(true);
      let uploadedLogoPath = formData.school_logo;
      let uploadedQrPath = formData.qr_code;

      // If user selected a new logo file, upload it first
      if (logoFile) {
        toast.info('Uploading school logo...');
        const uploadRes = await uploadFileApi(logoFile, 'schools');
        if (uploadRes?.data?.file_path) {
          uploadedLogoPath = uploadRes.data.file_path;
        }
      }

      // If user selected a new QR code file, upload it
      if (qrFile) {
        toast.info('Uploading payment QR code...');
        const qrUploadRes = await uploadFileApi(qrFile, 'schools');
        if (qrUploadRes?.data?.file_path) {
          uploadedQrPath = qrUploadRes.data.file_path;
        }
      }

      const payload = {
        ...formData,
        school_logo: uploadedLogoPath,
        qr_code: uploadedQrPath,
        weekends: selectedWeekends.map(Number),
      };

      await updateGeneralSettingsApi(payload);

      setFormData((prev) => ({
        ...prev,
        school_logo: uploadedLogoPath,
        qr_code: uploadedQrPath,
      }));
      setLogoFile(null);
      setLogoPreview(null);
      setQrFile(null);
      setQrPreview(null);

      // Instantly update Redux store for global sidebar and components
      dispatch(
        updateUserSchoolInfo({
          schoolLogo: uploadedLogoPath,
          school_logo: uploadedLogoPath,
          schoolName: formData.school_title,
          school_name: formData.school_title,
        })
      );

      toast.success('School configuration & logo updated successfully.');
    } catch (err) {
      console.error('Error saving general settings:', err);
      const serverMsg = err.response?.data?.message;
      const friendlyMsg =
        serverMsg &&
        !serverMsg.includes('Illegal mix') &&
        !serverMsg.includes('COALESCE') &&
        !serverMsg.includes('collation')
          ? serverMsg
          : 'Failed to update school configuration. Please verify the entered details.';
      toast.error(friendlyMsg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">General Settings</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/settings/general-setting">General Settings</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                General Settings
              </li>
            </ol>
          </nav>
        </div>
      </div>
      {/* /Page Header */}

      <Row>
        <Col md={12}>
          {loading ? (
            <Card className="shadow-sm border-0 py-5 text-center">
              <Spinner animation="border" variant="primary" className="mx-auto mb-2" />
              <p className="text-muted mb-0">Loading school configuration...</p>
            </Card>
          ) : (
            <Form onSubmit={handleSubmit}>
              {/* School Configuration Card */}
              <Card className="shadow-sm border-0">
                <Card.Header className="bg-light">
                  <div className="d-flex align-items-center">
                    <Card.Title as="h5" className="text-dark mb-0 fw-bold">
                      School Configuration
                    </Card.Title>
                  </div>
                </Card.Header>

                <Card.Body className="pb-1">
                  {!isSuperAdmin && (
                    <Alert variant="info" className="mb-3">
                      Organization profile, branding, and bank details can only be modified by the Super Admin. You may update the <strong>Weekends</strong> configuration for your branch below.
                    </Alert>
                  )}
                  <Row>
                    {/* School Logo Upload Field */}
                    <Col xs={12} className="mb-4">
                      <div className="p-3 border rounded bg-white">
                        <Form.Label className="text-dark fw-bold mb-2 d-block">
                          School Logo
                        </Form.Label>
                        <div className="d-flex align-items-center flex-wrap gap-4">
                          {/* Logo Preview Box */}
                          <div
                            className="border rounded p-2 d-flex align-items-center justify-content-center bg-light position-relative"
                            style={{
                              width: '100px',
                              height: '100px',
                              minWidth: '100px',
                            }}
                          >
                            {logoPreview || formData.school_logo ? (
                              <img
                                src={logoPreview || resolveImageUrl(formData.school_logo)}
                                alt="School Logo Preview"
                                style={{
                                  maxWidth: '100%',
                                  maxHeight: '100%',
                                  objectFit: 'contain',
                                }}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="text-center text-muted">
                                <i className="ti ti-photo fs-2 d-block mb-1 opacity-50"></i>
                                <span className="small">No Logo</span>
                              </div>
                            )}
                          </div>

                          {/* Upload Controls & Instructions */}
                          <div className="flex-grow-1">
                            {isSuperAdmin && (
                              <div className="d-flex align-items-center gap-2 mb-2 flex-wrap">
                                <label
                                  htmlFor="school_logo_input"
                                  className="btn btn-primary btn-sm d-inline-flex align-items-center mb-0"
                                  style={{ cursor: 'pointer' }}
                                >
                                  <i className="ti ti-upload me-1"></i>
                                  {logoPreview || formData.school_logo ? 'Change School Logo' : 'Upload School Logo'}
                                </label>
                                <input
                                  type="file"
                                  id="school_logo_input"
                                  className="d-none"
                                  accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                                  onChange={handleLogoFileChange}
                                />
                                {(logoPreview || formData.school_logo) && (
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    className="d-inline-flex align-items-center"
                                    onClick={handleRemoveLogo}
                                  >
                                    <i className="ti ti-trash me-1"></i>
                                    Remove
                                  </Button>
                                )}
                              </div>
                            )}
                            <small className="text-muted d-block">
                              Upload the official school branding logo. Recommended format: PNG or SVG with transparent background (200x200 px).
                            </small>
                            <small className="text-primary d-block mt-1">
                              <i className="ti ti-info-circle me-1"></i>
                              This logo is automatically applied across the sidebar, student ID cards, admit cards, fee receipts, and official certificates.
                            </small>
                          </div>
                        </div>
                      </div>
                    </Col>

                    {/* School Title */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="school_title">
                        <Form.Label className="text-dark fw-semibold">
                          School Title <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="school_title"
                          placeholder="Enter School Title"
                          value={formData.school_title}
                          onChange={(e) =>
                            setFormData({ ...formData, school_title: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                          required={isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Phone No. */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="phone">
                        <Form.Label className="text-dark fw-semibold">
                          Phone No. <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="phone"
                          placeholder="9876543210"
                          value={formData.phone}
                          onChange={(e) =>
                            setFormData({ ...formData, phone: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                          required={isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* System Email */}
                    <Col md={3}>
                      <Form.Group className="mb-3">
                        <Form.Label className="text-dark fw-semibold">
                          System Email <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          className="bg-light text-muted"
                          value={formData.email || '-'}
                          readOnly
                          disabled
                        />
                      </Form.Group>
                    </Col>

                    {/* Address */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="address">
                        <Form.Label className="text-dark fw-semibold">
                          Address <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          as="textarea"
                          name="address"
                          rows={2}
                          placeholder="Enter Address"
                          value={formData.address}
                          onChange={(e) =>
                            setFormData({ ...formData, address: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                          required={isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Country */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="country">
                        <Form.Label className="text-dark fw-semibold">
                          Country <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="country"
                          options={countryOptions}
                          value={
                            countryOptions.find((o) => String(o.value) === String(formData.country)) ||
                            null
                          }
                          placeholder="Select Country"
                          isDisabled={!isSuperAdmin}
                          onChange={(opt) => handleCountryChange(opt ? String(opt.value) : '')}
                        />
                      </Form.Group>
                    </Col>

                    {/* State */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="state">
                        <Form.Label className="text-dark fw-semibold">
                          State <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="state"
                          options={stateOptions}
                          value={
                            stateOptions.find((o) => String(o.value) === String(formData.state)) ||
                            null
                          }
                          placeholder="Select State"
                          isDisabled={!isSuperAdmin || !formData.country}
                          onChange={(opt) => handleStateChange(opt ? String(opt.value) : '')}
                        />
                      </Form.Group>
                    </Col>

                    {/* City */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="city">
                        <Form.Label className="text-dark fw-semibold">
                          City <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="city"
                          options={cityOptions}
                          value={
                            cityOptions.find((o) => String(o.value) === String(formData.city)) ||
                            null
                          }
                          placeholder="Select City"
                          isDisabled={!isSuperAdmin || !formData.state}
                          onChange={(opt) =>
                            setFormData({ ...formData, city: opt ? String(opt.value) : '' })
                          }
                        />
                      </Form.Group>
                    </Col>

                    {/* Postal Code */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="postal_code">
                        <Form.Label className="text-dark fw-semibold">
                          Postal Code <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="postal_code"
                          placeholder="Enter Postal Code"
                          value={formData.postal_code}
                          onChange={(e) =>
                            setFormData({ ...formData, postal_code: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                          required={isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Weekends Multiple Select */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="weekends_select">
                        <Form.Label className="text-dark fw-semibold">
                          Weekends
                          {isMultiBranch && (activeBranchName || user?.branchName) ? (
                            <span className="text-muted fw-normal small ms-1">
                              ({activeBranchName || user?.branchName})
                            </span>
                          ) : null}{' '}
                          <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="weekends_select"
                          isMulti
                          options={WEEKEND_OPTIONS}
                          value={selectedWeekendOptions}
                          placeholder="Select Weekend Days"
                          onChange={(opts) => {
                            const next = (opts || [])
                              .map((o) => Number(o.value))
                              .sort((a, b) => a - b);
                            setSelectedWeekends(next);
                          }}
                        />
                      </Form.Group>
                    </Col>

                    {/* Establish Year */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="established_year">
                        <Form.Label className="text-dark fw-semibold">
                          Establish Year <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="established_year"
                          placeholder="Enter Establish Year"
                          value={formData.established_year}
                          onChange={(e) =>
                            setFormData({ ...formData, established_year: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                          required={isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Website */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="website">
                        <Form.Label className="text-dark fw-semibold">
                          Website <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="website"
                          placeholder="Enter Website"
                          value={formData.website}
                          onChange={(e) =>
                            setFormData({ ...formData, website: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                          required={isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Affiliation Board */}
                    <Col md={3}>
                      <Form.Group className="mb-3" controlId="affiliation_board">
                        <Form.Label className="text-dark fw-semibold">
                          Affiliation Board <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="affiliation_board"
                          placeholder="Enter Affiliation Board"
                          value={formData.affiliation_board}
                          onChange={(e) =>
                            setFormData({ ...formData, affiliation_board: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                          required={isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Bank Details Section */}
                    <Col xs={12} className="mt-3 mb-2">
                      <div className="d-flex align-items-center justify-content-between p-3 bg-light rounded border">
                        <h6 className="mb-0 text-dark fw-bold">Bank Account &amp; Payment Details</h6>
                      </div>
                    </Col>

                    {/* Payment QR Code Upload Field */}
                    <Col xs={12} className="mb-3">
                      <div className="p-3 border rounded bg-white">
                        <Form.Label className="text-dark fw-bold small mb-2 d-block">
                          Payment QR Code
                        </Form.Label>
                        <div className="d-flex align-items-center flex-wrap gap-4">
                          {/* QR Code Preview Box */}
                          <div
                            className="border rounded p-2 d-flex align-items-center justify-content-center bg-light position-relative"
                            style={{
                              width: '100px',
                              height: '100px',
                              minWidth: '100px',
                            }}
                          >
                            {qrPreview || formData.qr_code ? (
                              <img
                                src={qrPreview || resolveImageUrl(formData.qr_code)}
                                alt="Payment QR Code Preview"
                                style={{
                                  maxWidth: '100%',
                                  maxHeight: '100%',
                                  objectFit: 'contain',
                                }}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="text-center text-muted">
                                <i className="ti ti-qrcode fs-2 d-block mb-1 opacity-50"></i>
                                <span className="small">No QR Code</span>
                              </div>
                            )}
                          </div>

                          {/* Upload Controls & Instructions */}
                          <div className="flex-grow-1">
                            {isSuperAdmin && (
                              <div className="d-flex align-items-center gap-2 mb-2 flex-wrap">
                                <label
                                  htmlFor="school_qr_input"
                                  className="btn btn-primary btn-sm d-inline-flex align-items-center mb-0"
                                  style={{ cursor: 'pointer' }}
                                >
                                  <i className="ti ti-upload me-1"></i>
                                  {qrPreview || formData.qr_code ? 'Change QR Code' : 'Upload QR Code'}
                                </label>
                                <input
                                  type="file"
                                  id="school_qr_input"
                                  className="d-none"
                                  accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                                  onChange={handleQrFileChange}
                                />
                                {(qrPreview || formData.qr_code) && (
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    className="d-inline-flex align-items-center"
                                    onClick={handleRemoveQr}
                                  >
                                    <i className="ti ti-trash me-1"></i>
                                    Remove
                                  </Button>
                                )}
                              </div>
                            )}
                            <small className="text-muted d-block">
                              Upload official payment QR Code (UPI, PhonePe, Google Pay, Paytm, or bank QR). Supported formats: PNG, JPG, WEBP, SVG.
                            </small>
                            <small className="text-primary d-block mt-1">
                              <i className="ti ti-info-circle me-1"></i>
                              This QR code can be printed on student fee receipts, invoices, and shown on the Parent App for quick payments.
                            </small>
                          </div>
                        </div>
                      </div>
                    </Col>

                    {/* Bank Name */}
                    <Col md={4}>
                      <Form.Group className="mb-3" controlId="bank_name">
                        <Form.Label className="text-dark fw-semibold">
                          Bank Name
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="bank_name"
                          placeholder="e.g. State Bank of India"
                          value={formData.bank_name}
                          onChange={(e) =>
                            setFormData({ ...formData, bank_name: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Account Holder Name */}
                    <Col md={4}>
                      <Form.Group className="mb-3" controlId="account_holder_name">
                        <Form.Label className="text-dark fw-semibold">
                          Account Holder Name
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="account_holder_name"
                          placeholder="e.g. St. Xavier's International School"
                          value={formData.account_holder_name}
                          onChange={(e) =>
                            setFormData({ ...formData, account_holder_name: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Account Number */}
                    <Col md={4}>
                      <Form.Group className="mb-3" controlId="account_number">
                        <Form.Label className="text-dark fw-semibold">
                          Account Number
                        </Form.Label>
                        <Form.Control
                          type="text"
                          className="font-monospace"
                          name="account_number"
                          placeholder="e.g. 50100123456789"
                          value={formData.account_number}
                          onChange={(e) =>
                            setFormData({ ...formData, account_number: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* IFSC Code */}
                    <Col md={4}>
                      <Form.Group className="mb-3" controlId="ifsc_code">
                        <Form.Label className="text-dark fw-semibold">
                          IFSC Code
                        </Form.Label>
                        <Form.Control
                          type="text"
                          className="font-monospace text-uppercase"
                          name="ifsc_code"
                          placeholder="e.g. SBIN0001234"
                          value={formData.ifsc_code}
                          onChange={(e) =>
                            setFormData({ ...formData, ifsc_code: e.target.value.toUpperCase() })
                          }
                          disabled={!isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* Branch Name */}
                    <Col md={4}>
                      <Form.Group className="mb-3" controlId="branch_name">
                        <Form.Label className="text-dark fw-semibold">
                          Branch Name
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="branch_name"
                          placeholder="e.g. Main Campus Branch, MG Road"
                          value={formData.branch_name}
                          onChange={(e) =>
                            setFormData({ ...formData, branch_name: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>

                    {/* UPI ID */}
                    <Col md={4}>
                      <Form.Group className="mb-3" controlId="upi_id">
                        <Form.Label className="text-dark fw-semibold">
                          UPI ID / VPA
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="upi_id"
                          placeholder="e.g. schoolname@upi"
                          value={formData.upi_id}
                          onChange={(e) =>
                            setFormData({ ...formData, upi_id: e.target.value })
                          }
                          disabled={!isSuperAdmin}
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  {/* Submit & Cancel Footer */}
                  <div className="text-end mb-2 pt-2 border-top">
                    <Button
                      type="button"
                      variant="outline-secondary"
                      onClick={() => navigate(-1)}
                      className="me-3 px-3"
                      disabled={saving}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      className="px-4"
                      disabled={saving}
                    >
                      {saving ? (
                        <>
                          <Spinner animation="border" size="sm" className="me-2" />
                          Saving...
                        </>
                      ) : isSuperAdmin ? (
                        'Submit'
                      ) : (
                        'Save Branch Weekends'
                      )}
                    </Button>
                  </div>
                </Card.Body>
              </Card>
              {/* /School Configuration Card */}
            </Form>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default GeneralSetting;
