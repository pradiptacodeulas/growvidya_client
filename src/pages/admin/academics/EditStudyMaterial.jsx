import React, { useEffect, useState, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchStudyMaterialByIdApi,
  createStudyMaterialApi,
  updateStudyMaterialApi,
  fetchMaterialTypesApi,
  fetchClassesApi,
  fetchSectionsApi,
  fetchSubjectsApi,
  fetchAcademicYearsApi,
} from '../../../api/adminAcademic.api';
import {
  fetchTeacherStudyMaterialByIdApi,
  createTeacherStudyMaterialApi,
  updateTeacherStudyMaterialApi,
  fetchTeacherMaterialTypesApi,
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
  fetchTeacherSubjectsApi,
  fetchTeacherAcademicYearsApi,
} from '../../../api/teacherAcademic.api';
import { uploadFileApi } from '../../../api/upload.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';
import RichTextEditor from '../../../components/common/RichTextEditor';
import { clearRichTextDraft, isRichTextEmpty } from '../../../utils/richText.util';

const STUDY_MATERIAL_DRAFT_KEY = 'growvidya_richtext_draft_study_material_create';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const EditStudyMaterial = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const decodedId = id;

  // Masters from Live API
  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [allSections, setAllSections] = useState([]);
  const [allSubjects, setAllSubjects] = useState([]);
  const [materialTypes, setMaterialTypes] = useState([]);

  // Filtered dropdowns
  const [filteredSections, setFilteredSections] = useState([]);
  const [filteredSubjects, setFilteredSubjects] = useState([]);

  // Form State
  const [formData, setFormData] = useState({
    academic_year_id: '',
    class_id: '',
    section_id: '',
    subject_id: '',
    material_type_id: '',
    title: '',
    chapter: '',
    description: '',
    publish_date: new Date().toISOString().split('T')[0],
    expiry_date: '',
    allow_download: 1,
    display_order: 0,
    status: 1,
    attachment_original_name: '',
    current_attachment_url: '',
  });

  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cascadingLoading, setCascadingLoading] = useState(false);

  const isTeacher = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';
  const { teacher } = useSelector((state) => state.teacherAuth || {});
  const currentTeacherId = teacher?.id || teacher?.teacher_id || teacher?.userId;
  const teacherBranchId = teacher?.branch_id || teacher?.branchId || null;

  const getEffectiveBranchId = () => {
    if (isTeacher) {
      return teacherBranchId || undefined;
    }
    const activeBranch = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    return activeBranch && activeBranch !== 'all' ? activeBranch : undefined;
  };

  useEffect(() => {
    loadPrerequisites();
  }, [id, isTeacher, teacherBranchId]);

  const loadPrerequisites = async () => {
    try {
      setLoading(true);

      const fetchAcademicYears = isTeacher ? fetchTeacherAcademicYearsApi : fetchAcademicYearsApi;
      const fetchMaterialTypes = isTeacher ? fetchTeacherMaterialTypesApi : fetchMaterialTypesApi;
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : fetchClassesApi;
      const fetchSections = isTeacher ? fetchTeacherSectionsApi : fetchSectionsApi;
      const fetchSubjects = isTeacher ? fetchTeacherSubjectsApi : fetchSubjectsApi;
      const fetchStudyMaterialById = isTeacher ? fetchTeacherStudyMaterialByIdApi : fetchStudyMaterialByIdApi;

      const branchParam = getEffectiveBranchId();
      const mtParams = branchParam ? { limit: 100, branch_id: branchParam } : { limit: 100 };

      const [ayRes, mtRes, clsRes, secRes, subRes] = await Promise.all([
        fetchAcademicYears().catch(() => ({ data: [] })),
        fetchMaterialTypes(mtParams).catch(() => ({ data: [] })),
        fetchClasses(branchParam ? { branch_id: branchParam } : {}).catch(() => ({ data: [] })),
        fetchSections().catch(() => ({ data: [] })),
        fetchSubjects(branchParam ? { branch_id: branchParam } : {}).catch(() => ({ data: [] })),
      ]);

      const ayList = Array.isArray(ayRes?.data) ? ayRes.data : Array.isArray(ayRes) ? ayRes : [];
      setAcademicYears(ayList);

      const mtList = Array.isArray(mtRes?.data?.material_types)
        ? mtRes.data.material_types
        : Array.isArray(mtRes?.data)
        ? mtRes.data
        : [];
      setMaterialTypes(mtList);

      const clsList = Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : [];
      setClasses(clsList);

      const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
      setAllSections(secList);

      const subList = Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : [];
      setAllSubjects(subList);

      if (isEdit && decodedId) {
        let loaded = null;
        try {
          const matRes = await fetchStudyMaterialById(decodedId).catch(() => null);
          if (matRes?.data) {
            loaded = matRes.data;
          }
        } catch (e) {
          loaded = null;
        }

        if (!loaded) {
          toast.error('Study material not found in the selected branch.');
          navigate(`${basePath}/academics/study-materials`);
          return;
        }

        if (
          isTeacher &&
          (loaded.uploader_type !== 'teacher' ||
            Number(loaded.uploaded_by) !== Number(currentTeacherId))
        ) {
          toast.error('You can only edit study materials uploaded by yourself.');
          navigate('/teacher/academics/study-materials');
          return;
        }

        if (
          isTeacher &&
          teacherBranchId &&
          loaded.branch_id &&
          Number(loaded.branch_id) !== Number(teacherBranchId)
        ) {
          toast.error('Access denied: This study material belongs to another branch.');
          navigate('/teacher/academics/study-materials');
          return;
        }

        const currentYr =
          ayList.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
          ayList[0];
        const initialClassId = String(loaded.class_id || clsList[0]?.id || '');
        setFormData({
          academic_year_id: String(loaded.academic_year_id || currentYr?.id || ''),
          class_id: initialClassId,
          section_id: String(loaded.section_id || ''),
          subject_id: String(loaded.subject_id || ''),
          material_type_id: String(loaded.material_type_id || mtList[0]?.id || ''),
          title: loaded.title || '',
          chapter: loaded.chapter || '',
          description: loaded.description || '',
          publish_date: loaded.publish_date ? loaded.publish_date.split('T')[0] : new Date().toISOString().split('T')[0],
          expiry_date: loaded.expiry_date ? loaded.expiry_date.split('T')[0] : '',
          allow_download: loaded.allow_download !== undefined ? Number(loaded.allow_download) : 1,
          display_order: loaded.display_order || 0,
          status: loaded.status !== undefined ? Number(loaded.status) : 1,
          attachment_original_name: loaded.attachment_original_name || '',
          attachment_size: loaded.attachment_size || null,
          attachment_extension: loaded.attachment_extension || null,
          current_attachment_url: loaded.attachment || '',
        });

        filterDropdownsByClass(initialClassId, secList, subList);
      } else {
        const defaultClassId = String(clsList[0]?.id || '');
        const currentYr =
          ayList.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
          ayList[0];
        setFormData((prev) => ({
          ...prev,
          academic_year_id: String(currentYr?.id || ''),
          class_id: defaultClassId,
          material_type_id: String(mtList[0]?.id || ''),
        }));
        filterDropdownsByClass(defaultClassId, secList, subList);
      }
    } catch (err) {
      console.warn('Error loading form data:', err);
    } finally {
      setLoading(false);
    }
  };

  const filterDropdownsByClass = (classId, secList = allSections, subList = allSubjects) => {
    const classSections = secList.filter(
      (s) =>
        String(s.class_id) === String(classId) &&
        (s.status === undefined || s.status === null || Number(s.status) === 1)
    );
    setFilteredSections(classSections);

    const classSubjects = subList.filter(
      (s) =>
        (!s.class_id || String(s.class_id) === String(classId)) &&
        (s.status === undefined || s.status === null || Number(s.status) === 1)
    );
    setFilteredSubjects(classSubjects);
  };

  const handleClassChange = async (newClassId) => {
    setFormData((prev) => ({
      ...prev,
      class_id: newClassId,
      section_id: '',
      subject_id: '',
    }));
    if (newClassId) {
      try {
        setCascadingLoading(true);
        const fetchSections = isTeacher ? fetchTeacherSectionsApi : fetchSectionsApi;
        const fetchSubjects = isTeacher ? fetchTeacherSubjectsApi : fetchSubjectsApi;
        const branchParam = getEffectiveBranchId();
        const [secRes, subRes] = await Promise.all([
          fetchSections(newClassId).catch(() => ({ data: [] })),
          fetchSubjects({ classId: newClassId, ...(branchParam ? { branch_id: branchParam } : {}) }).catch(() => ({ data: [] })),
        ]);
        const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
        const subList = Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : [];
        const activeSecs = secList.filter((s) => s.status === undefined || s.status === null || Number(s.status) === 1);
        const activeSubs = subList.filter((s) => s.status === undefined || s.status === null || Number(s.status) === 1);
        setFilteredSections(activeSecs);
        setFilteredSubjects(activeSubs);
      } catch (e) {
        filterDropdownsByClass(newClassId);
      } finally {
        setCascadingLoading(false);
      }
    } else {
      setFilteredSections([]);
      setFilteredSubjects([]);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setFormData((prev) => ({
        ...prev,
        attachment_original_name: file.name,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Material Title is required.');
      return;
    }
    if (!formData.academic_year_id) {
      toast.error('Academic Year is required.');
      return;
    }
    if (!formData.class_id) {
      toast.error('Class is required.');
      return;
    }
    if (!formData.subject_id) {
      toast.error('Subject is required.');
      return;
    }
    if (!formData.material_type_id) {
      toast.error('Material Type is required.');
      return;
    }

    try {
      setSaving(true);

      let finalAttachment = isEdit ? (formData.current_attachment_url || null) : null;
      let finalOriginalName = isEdit ? (formData.attachment_original_name || null) : null;
      let finalSize = isEdit ? (formData.attachment_size || null) : null;
      let finalExtension = isEdit ? (formData.attachment_extension || null) : null;

      // If user selected a new file to upload
      if (selectedFile) {
        const uploadRes = await uploadFileApi(selectedFile, 'study_material');
        if (uploadRes?.data?.file_path) {
          finalAttachment = uploadRes.data.file_path;
          finalOriginalName = uploadRes.data.file_name || selectedFile.name;
          finalSize = uploadRes.data.size || selectedFile.size;
          finalExtension = (uploadRes.data.file_name || selectedFile.name).split('.').pop() || 'pdf';
        }
      }

      const effectiveBranch = getEffectiveBranchId();
      const payload = {
        academic_year_id: formData.academic_year_id,
        class_id: formData.class_id,
        section_id: formData.section_id || null,
        subject_id: formData.subject_id,
        material_type_id: formData.material_type_id,
        title: formData.title.trim(),
        chapter: formData.chapter.trim(),
        description: isRichTextEmpty(formData.description) ? '' : formData.description.trim(),
        publish_date: formData.publish_date,
        expiry_date: formData.expiry_date || null,
        allow_download: Number(formData.allow_download),
        display_order: Number(formData.display_order) || 0,
        status: Number(formData.status),
        attachment: finalAttachment,
        attachment_original_name: finalOriginalName,
        attachment_size: finalSize,
        attachment_extension: finalExtension,
        ...(effectiveBranch ? { branch_id: Number(effectiveBranch) } : {}),
      };

      if (isEdit) {
        const updateStudyMaterial = isTeacher ? updateTeacherStudyMaterialApi : updateStudyMaterialApi;
        await updateStudyMaterial(decodedId, payload);
        toast.success('Study Material updated successfully.');
      } else {
        const createStudyMaterial = isTeacher ? createTeacherStudyMaterialApi : createStudyMaterialApi;
        await createStudyMaterial(payload);
        clearRichTextDraft(STUDY_MATERIAL_DRAFT_KEY);
        toast.success('Study Material created successfully.');
      }

      navigate(`${basePath}/academics/study-materials`);
    } catch (err) {
      toast.error(err.message || (isEdit ? 'Failed to update study material.' : 'Failed to create study material.'));
    } finally {
      setSaving(false);
    }
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year || ay.year || `Year ${ay.id}`,
      })),
    [academicYears]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || `Class ${cls.id}`,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      filteredSections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || `Section ${sec.id}`,
      })),
    [filteredSections]
  );

  const subjectOptions = useMemo(
    () =>
      filteredSubjects.map((sub) => ({
        value: String(sub.id),
        label: sub.subject_name || `Subject ${sub.id}`,
      })),
    [filteredSubjects]
  );

  const materialTypeOptions = useMemo(
    () =>
      materialTypes.map((mt) => ({
        value: String(mt.id),
        label: mt.material_type_name || `Type ${mt.id}`,
      })),
    [materialTypes]
  );

  if (loading) {
    return (
      <div className="content">
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" role="status" />
          <p className="text-muted mt-2">Loading form details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Study Material' : 'Add Study Material'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`${basePath}/academics/study-materials`}>Study Material</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Study Material' : 'Add Study Material'}
              </li>
            </ol>
          </nav>
        </div>
      </div>
      {/* /Page Header */}

      <Form onSubmit={handleSubmit} encType="multipart/form-data">
        <Card className="shadow-sm">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Study Material Information
            </Card.Title>
          </Card.Header>

          <Card.Body>
            <Row className="g-3">
              {/* Academic Year */}
              <Col md={3}>
                <Form.Group controlId="academic_year_id">
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="academic_year_id"
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find(
                        (opt) => String(opt.value) === String(formData.academic_year_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        academic_year_id: opt?.value ?? '',
                      }))
                    }
                    placeholder="Select Year"
                    isDisabled={saving}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Class */}
              <Col md={3}>
                <Form.Group controlId="class_id">
                  <Form.Label className="fw-semibold">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="class_id"
                    options={classOptions}
                    value={
                      classOptions.find(
                        (opt) => String(opt.value) === String(formData.class_id)
                      ) || null
                    }
                    onChange={(opt) => handleClassChange(opt?.value ?? '')}
                    placeholder="Select Class"
                    isDisabled={saving}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Section */}
              <Col md={3}>
                <Form.Group controlId="section_id">
                  <Form.Label className="fw-semibold">
                    Section <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="section_id"
                    options={sectionOptions}
                    value={
                      sectionOptions.find(
                        (opt) => String(opt.value) === String(formData.section_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        section_id: opt?.value ?? '',
                      }))
                    }
                    placeholder={formData.class_id ? 'Select Section' : 'Select Class first'}
                    isDisabled={!formData.class_id || saving}
                    isLoading={cascadingLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Subject */}
              <Col md={3}>
                <Form.Group controlId="subject_id">
                  <Form.Label className="fw-semibold">
                    Subject <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="subject_id"
                    options={subjectOptions}
                    value={
                      subjectOptions.find(
                        (opt) => String(opt.value) === String(formData.subject_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        subject_id: opt?.value ?? '',
                      }))
                    }
                    placeholder={formData.class_id ? 'Select Subject' : 'Select Class first'}
                    isDisabled={!formData.class_id || saving}
                    isLoading={cascadingLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Material Type */}
              <Col md={4}>
                <Form.Group controlId="material_type_id">
                  <Form.Label className="fw-semibold">
                    Material Type <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="material_type_id"
                    options={materialTypeOptions}
                    value={
                      materialTypeOptions.find(
                        (opt) => String(opt.value) === String(formData.material_type_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        material_type_id: opt?.value ?? '',
                      }))
                    }
                    placeholder="Select Type"
                    isDisabled={saving}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Title */}
              <Col md={5}>
                <Form.Group controlId="title">
                  <Form.Label className="fw-semibold">
                    Title <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    name="title"
                    required
                    placeholder="Enter study material title"
                    value={formData.title}
                    onChange={handleInputChange}
                  />
                </Form.Group>
              </Col>

              {/* Chapter / Topic */}
              <Col md={3}>
                <Form.Group controlId="chapter">
                  <Form.Label className="fw-semibold">Chapter / Topic</Form.Label>
                  <Form.Control
                    type="text"
                    name="chapter"
                    placeholder="e.g. Chapter 1: Introduction"
                    value={formData.chapter}
                    onChange={handleInputChange}
                  />
                </Form.Group>
              </Col>

              {/* Description */}
              <Col xs={12}>
                <Form.Group controlId="description">
                  <Form.Label className="fw-semibold">Description (Optional)</Form.Label>
                  <RichTextEditor
                    value={formData.description}
                    onChange={(html) => setFormData((prev) => ({ ...prev, description: html }))}
                    placeholder="Enter description, learning objectives, or study instructions..."
                    disabled={saving}
                    draftKey={!isEdit ? STUDY_MATERIAL_DRAFT_KEY : null}
                    minHeight={200}
                  />
                </Form.Group>
              </Col>

              {/* Attachment */}
              <Col md={6}>
                <Form.Group controlId="attachment">
                  <Form.Label className="fw-semibold">Attachment</Form.Label>
                  <Form.Control
                    type="file"
                    name="attachment"
                    onChange={handleFileChange}
                  />
                  <Form.Text className="text-muted">
                    Upload any document or image file
                  </Form.Text>
                  {formData.attachment_original_name && (
                    <div className="mt-2 small text-success d-flex align-items-center gap-1">
                      <i className="ti ti-check"></i>
                      <span>Current attachment:</span>
                      <a
                        href={formData.current_attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="fw-medium text-decoration-underline text-success ms-1"
                      >
                        {formData.attachment_original_name}
                      </a>
                    </div>
                  )}
                </Form.Group>
              </Col>

              {/* Publish Date */}
              <Col md={3}>
                <Form.Group controlId="publish_date">
                  <Form.Label className="fw-semibold">
                    Publish Date <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="date"
                    name="publish_date"
                    required
                    value={formData.publish_date}
                    onChange={handleInputChange}
                  />
                </Form.Group>
              </Col>

              {/* Expiry Date */}
              <Col md={3}>
                <Form.Group controlId="expiry_date">
                  <Form.Label className="fw-semibold">Expiry Date</Form.Label>
                  <Form.Control
                    type="date"
                    name="expiry_date"
                    value={formData.expiry_date}
                    onChange={handleInputChange}
                  />
                </Form.Group>
              </Col>

              {/* Display Order */}
              <Col md={4}>
                <Form.Group controlId="display_order">
                  <Form.Label className="fw-semibold">Display Order</Form.Label>
                  <Form.Control
                    type="number"
                    name="display_order"
                    placeholder="0"
                    min="0"
                    value={formData.display_order}
                    onChange={handleInputChange}
                  />
                </Form.Group>
              </Col>

              {/* Status */}
              <Col md={4}>
                <Form.Group controlId="status">
                  <Form.Label className="fw-semibold">
                    Status <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="status"
                    name="status"
                    options={STATUS_OPTIONS}
                    value={
                      STATUS_OPTIONS.find((opt) => opt.value === Number(formData.status)) ||
                      STATUS_OPTIONS[0]
                    }
                    onChange={(opt) =>
                      handleInputChange({
                        target: { name: 'status', value: opt ? opt.value : 1 },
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

          <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate(-1)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving && <Spinner animation="border" size="sm" className="me-1" />}
              {saving ? 'Saving...' : isEdit ? 'Update' : 'Save'}
            </Button>
          </Card.Footer>
        </Card>
      </Form>
    </div>
  );
};

export default EditStudyMaterial;
