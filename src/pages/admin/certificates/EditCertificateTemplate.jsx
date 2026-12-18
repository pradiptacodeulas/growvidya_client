import { getBorderUrl } from '../../../utils/url.util';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import {
  fetchCertificateTemplateByIdApi,
  createCertificateTemplateApi,
  updateCertificateTemplateApi,
  fetchCertificateCategoriesApi,
  fetchCertificateBordersApi,
} from '../../../api/adminCertificate.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';
import NoData from '../../../components/common/NoData';
import RichTextEditor from '../../../components/common/RichTextEditor';
import { clearRichTextDraft, isRichTextEmpty } from '../../../utils/richText.util';

const CERTIFICATE_TEMPLATE_DRAFT_KEY = 'growvidya_draft_certificate_template';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const ENTITIES_LIST = [
  { label: 'Name', key: 'name' },
  { label: 'Date of Birth', key: 'date_of_birth' },
  { label: 'Guardian Name', key: 'guardian_name' },
  { label: 'City', key: 'city' },
  { label: 'State', key: 'state' },
  { label: 'Country', key: 'country' },
  { label: 'Admission Date', key: 'admission_date' },
  { label: 'Leaving Date', key: 'leaving_date' },
  { label: 'Class', key: 'class' },
  { label: 'Academic Year', key: 'academic_year' },
  { label: 'Admission No', key: 'admission_no' },
  { label: 'Date', key: 'date' },
  { label: 'Place', key: 'place' },
];

const EditCertificateTemplate = () => {
  const { id: rawId } = useParams();
  const parsedId = decodeParam(rawId);
  const id = parsedId;
  const navigate = useNavigate();
  const descriptionRef = useRef(null);

  const isEdit = Boolean(parsedId);

  const [categories, setCategories] = useState([]);
  const [borders, setBorders] = useState([]);
  const [formData, setFormData] = useState({
    certificate_category: '',
    template_name: '',
    status: '1',
    certificate_heading: '',
    certified_by: '',
    short_description: '',
    description: '',
    border: '',
  });
  const [loading, setLoading] = useState(isEdit);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: String(c.id),
        label: c.category_name || `Category #${c.id}`,
      })),
    [categories]
  );

  const selectedCategoryOption = useMemo(
    () =>
      categoryOptions.find((opt) => String(opt.value) === String(formData.certificate_category)) ||
      null,
    [categoryOptions, formData.certificate_category]
  );

  const loadBorders = useCallback(async () => {
    try {
      const bRes = await fetchCertificateBordersApi().catch(() => ({ data: [] }));
      const bList = Array.isArray(bRes?.data) ? bRes.data : Array.isArray(bRes) ? bRes : [];
      const activeBorders = bList.filter((b) => b.status === 1 || String(b.status) === '1');
      setBorders(activeBorders);
      return activeBorders;
    } catch (err) {
      console.error('Failed to load borders:', err);
      return [];
    }
  }, []);

  useEffect(() => {
    const initData = async () => {
      try {
        const [catRes, bList] = await Promise.all([
          fetchCertificateCategoriesApi().catch(() => null),
          loadBorders(),
        ]);
        const catList = catRes?.data || catRes || [];
        const activeCats = Array.isArray(catList)
          ? catList.filter((c) => c.status === 1 || String(c.status) === '1')
          : [];
        setCategories(activeCats);
        setLoadingOptions(false);

        if (isEdit) {
          setLoading(true);
          const res = await fetchCertificateTemplateByIdApi(parsedId);
          const data = res?.data || res;
          if (data) {
            setFormData({
              certificate_category: data.certificate_category
                ? String(data.certificate_category)
                : (activeCats.length > 0 ? String(activeCats[0].id) : ''),
              template_name: data.template_name || '',
              status: data.status !== undefined && data.status !== null ? String(data.status) : '1',
              certificate_heading: data.certificate_heading || '',
              certified_by: data.certified_by || '',
              short_description: data.short_description || '',
              description: data.description || '',
              border: data.border ? String(data.border) : (bList.length > 0 ? String(bList[0].id) : ''),
            });
          }
        } else {
          setFormData((prev) => ({
            ...prev,
            certificate_category: prev.certificate_category || (activeCats.length > 0 ? String(activeCats[0].id) : ''),
            border: prev.border || (bList.length > 0 ? String(bList[0].id) : ''),
            status: '1',
          }));
        }
      } catch (err) {
        console.error('Failed to load template data:', err);
        toast.error('Failed to load template details.');
      } finally {
        setLoading(false);
        setLoadingOptions(false);
      }
    };
    initData();
  }, [isEdit, parsedId, loadBorders]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleDescriptionChange = useCallback((html) => {
    setFormData((prev) => ({ ...prev, description: html }));
  }, []);

  // Insert Entity tag at cursor position inside the rich text editor
  const handleInsertEntity = (key) => {
    const tag = `{{${key}}}`;
    if (descriptionRef.current?.insertText?.(tag)) {
      return;
    }

    setFormData((prev) => ({
      ...prev,
      description: prev.description ? `${prev.description} ${tag}` : tag,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.certificate_category) {
      toast.error('Certificate Category is required.');
      return;
    }
    if (!formData.template_name.trim()) {
      toast.error('Template Name is required.');
      return;
    }
    if (isRichTextEmpty(formData.description)) {
      toast.error('Description is required.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        certificate_category: Number(formData.certificate_category),
        template_name: formData.template_name.trim(),
        certificate_heading: formData.certificate_heading.trim(),
        certified_by: formData.certified_by.trim() || 'Principal',
        short_description: formData.short_description || '',
        description: formData.description.trim(),
        border: String(formData.border || '1'),
        status: Number(formData.status),
      };

      if (isEdit) {
        await updateCertificateTemplateApi(parsedId, payload);
        toast.success('Template updated successfully.');
      } else {
        await createCertificateTemplateApi(payload);
        clearRichTextDraft(CERTIFICATE_TEMPLATE_DRAFT_KEY);
        toast.success('Template created successfully.');
      }
      navigate('/admin/certificates/template');
    } catch (err) {
      console.error('Error saving template:', err);
      toast.error('Failed to save template.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Template' : 'Add Template'}</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/certificates/template">Template</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Template' : 'Add Template'}
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row className="g-3">
        <Col md={8}>
          <Form onSubmit={handleSubmit}>
            {/* Template Card */}
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Template
                </Card.Title>
              </Card.Header>

              <Card.Body>
                {loading ? (
                  <div className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading template details...
                  </div>
                ) : (
                  <Row className="g-3">
                    <Col md={4}>
                      <Form.Group controlId="certificate_category">
                        <Form.Label className="fw-semibold">
                          Certificate Category <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="certificate_category"
                          options={categoryOptions}
                          value={selectedCategoryOption}
                          onChange={(opt) =>
                            setFormData((prev) => ({
                              ...prev,
                              certificate_category: opt ? String(opt.value) : '',
                            }))
                          }
                          placeholder="Select Category"
                          isLoading={loadingOptions}
                          isDisabled={submitting}
                          isClearable
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="template_name">
                        <Form.Label className="fw-semibold">
                          Template Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="template_name"
                          placeholder="Template Name"
                          value={formData.template_name}
                          onChange={handleChange}
                          required
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="status">
                        <Form.Label className="fw-semibold">Status</Form.Label>
                        <AppSelect
                          inputId="status"
                          name="status"
                          options={STATUS_OPTIONS}
                          value={
                            STATUS_OPTIONS.find((o) => String(o.value) === String(formData.status)) ||
                            STATUS_OPTIONS[0]
                          }
                          onChange={(opt) =>
                            handleChange({ target: { name: 'status', value: opt ? opt.value : '1' } })
                          }
                          isClearable={false}
                          isSearchable={false}
                          isDisabled={submitting}
                        />
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="certificate_heading">
                        <Form.Label className="fw-semibold">Certificate Heading</Form.Label>
                        <Form.Control
                          type="text"
                          name="certificate_heading"
                          value={formData.certificate_heading}
                          onChange={handleChange}
                          placeholder="Certificate Heading"
                          required
                        />
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="certified_by">
                        <Form.Label className="fw-semibold">Certified by</Form.Label>
                        <Form.Control
                          type="text"
                          name="certified_by"
                          value={formData.certified_by}
                          onChange={handleChange}
                          placeholder="Certified by"
                          required
                        />
                      </Form.Group>
                    </Col>

                    <Col md={12}>
                      <Form.Group controlId="short_description">
                        <Form.Label className="fw-semibold">Short Description</Form.Label>
                        <Form.Control
                          as="textarea"
                          name="short_description"
                          rows={2}
                          value={formData.short_description}
                          onChange={handleChange}
                        />
                      </Form.Group>
                    </Col>

                    <Col md={12}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Description <span className="text-danger">*</span>
                        </Form.Label>
                        <RichTextEditor
                          ref={descriptionRef}
                          value={formData.description}
                          onChange={handleDescriptionChange}
                          placeholder="Write certificate description here... Click an entity from the Entities panel to insert dynamic tags like {{name}}."
                          disabled={submitting}
                          draftKey={!isEdit ? CERTIFICATE_TEMPLATE_DRAFT_KEY : null}
                        />
                      </Form.Group>
                    </Col>

                    {/* Choose Template Border */}
                    <Col md={12}>
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <Form.Label className="mb-0 fw-semibold text-dark">
                          Choose Border Template <strong className="text-danger">*</strong>
                        </Form.Label>
                        <Button
                          as={Link}
                          to="/admin/certificates/border"
                          size="sm"
                          variant="outline-secondary"
                          className="d-inline-flex align-items-center"
                          target="_blank"
                          rel="noreferrer"
                        >
                          <i className="ti ti-external-link me-1"></i>
                          Manage Borders
                        </Button>
                      </div>

                      {borders.length === 0 ? (
                        <div
                          className="border rounded p-3 text-center"
                          style={{ borderStyle: 'dashed' }}
                        >
                          <NoData
                            title="No Borders Available"
                            message="No border templates available. Please upload borders on the Certificate Border page."
                            imageHeight={70}
                            py={1}
                            action={
                              <Button
                                as={Link}
                                to="/admin/certificates/border"
                                size="sm"
                                variant="outline-primary"
                                className="mt-2"
                              >
                                Go to Borders
                              </Button>
                            }
                          />
                        </div>
                      ) : (
                        <Row className="g-3">
                          {borders.map((borderItem, idx) => {
                            const isSelected = String(formData.border) === String(borderItem.id);
                            const borderUrl = getBorderUrl(borderItem.image_url || borderItem.image);
                            return (
                              <Col
                                key={borderItem.id}
                                xs={6}
                                md={3}
                                className="text-center position-relative"
                                style={{ cursor: 'pointer' }}
                                onClick={() =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    border: String(borderItem.id),
                                  }))
                                }
                              >
                                <div
                                  className={`p-1 rounded position-relative ${
                                    isSelected
                                      ? 'border border-2 border-primary shadow-sm'
                                      : 'border border-2 border-light'
                                  }`}
                                  style={{
                                    background: '#fcfcfc',
                                    borderColor: isSelected ? '#2e7d32' : undefined,
                                    boxShadow: isSelected
                                      ? '0 0 0 3px rgba(46,125,50,0.2)'
                                      : undefined,
                                  }}
                                >
                                  <img
                                    src={borderUrl}
                                    className="img-fluid rounded"
                                    alt={`Border ${idx + 1}`}
                                    style={{
                                      width: '100%',
                                      height: '180px',
                                      objectFit: 'contain',
                                      aspectRatio: '210 / 297',
                                    }}
                                    onError={(e) => {
                                      e.target.onerror = null;
                                      e.target.src =
                                        'https://placehold.co/210x297?text=A4+Portrait+Border';
                                    }}
                                  />
                                </div>
                                <div className="d-flex justify-content-center mt-1">
                                  <Form.Check
                                    type="radio"
                                    name="border"
                                    id={`border_${borderItem.id}`}
                                    value={borderItem.id}
                                    checked={isSelected}
                                    onChange={() =>
                                      setFormData((prev) => ({
                                        ...prev,
                                        border: String(borderItem.id),
                                      }))
                                    }
                                    aria-label={`Select Border ${idx + 1}`}
                                  />
                                </div>
                              </Col>
                            );
                          })}
                        </Row>
                      )}
                    </Col>
                  </Row>
                )}
              </Card.Body>

              <Card.Footer className="bg-white d-flex justify-content-end gap-2">
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={() => navigate('/admin/certificates/template')}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submitting || loading}>
                  {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                  {submitting ? 'Submitting...' : 'Submit'}
                </Button>
              </Card.Footer>
            </Card>
          </Form>
        </Col>

        {/* Entities Sidebar */}
        <Col md={4}>
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Entities
              </Card.Title>
            </Card.Header>
            <Card.Body className="p-4">
              <div className="d-flex flex-wrap gap-2">
                {ENTITIES_LIST.map((entity) => (
                  <Button
                    key={entity.key}
                    type="button"
                    variant="outline-secondary"
                    size="sm"
                    className="rounded-2 px-3 py-1"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertEntity(entity.key)}
                    disabled={submitting}
                    title={`Insert {{${entity.key}}}`}
                  >
                    {entity.label}
                  </Button>
                ))}
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default EditCertificateTemplate;

