import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Col, Form, Modal, Row, Spinner, Stack } from 'react-bootstrap';
import apiClient from '../../api/axios.config';
import {
  fetchStudentsApi,
  addStudentActivityApi,
  addBulkStudentActivitiesApi,
  updateStudentActivityApi,
} from '../../api/adminStudent.api';
import { fetchTeacherSectionsApi } from '../../api/teacherAcademic.api';
import { uploadFileApi } from '../../api/upload.api';
import AppSelect from '../common/AppSelect';
import Avatar from '../common/Avatar';
import { toast } from '../../utils/toast';
import { resolveImageUrl } from '../../utils/url.util';
import maleUser from '../../assets/male-user.png';
import femaleUser from '../../assets/female-user.png';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];

const getTodayStr = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getStudentFullName = (stu) =>
  stu?.full_name ||
  `${stu?.first_name || ''} ${stu?.last_name || ''}`.trim() ||
  'Student';

const getStudentAvatar = (stu) => {
  const gender = stu?.gender || stu?.gender_name;
  const fallback = gender === 'Female' || String(gender) === '2' ? femaleUser : maleUser;
  return resolveImageUrl(stu?.picture, fallback);
};

const mapStudentOption = (stu) => ({
  value: String(stu.id),
  label: getStudentFullName(stu),
  student: stu,
});

const ActivityFormModal = ({
  show,
  onHide,
  mode = 'create',
  activity = null,
  fixedStudent = null,
  classes = [],
  isTeacherPortal = false,
  onSaved,
  onPreviewImage,
}) => {
  const isEdit = mode === 'edit';
  const showStudentCombobox = !isEdit && !fixedStudent;

  const [modalClassId, setModalClassId] = useState('');
  const [modalSectionId, setModalSectionId] = useState('');
  const [modalSections, setModalSections] = useState([]);
  const [loadingModalSections, setLoadingModalSections] = useState(false);

  const [selectedStudentOption, setSelectedStudentOption] = useState(null);
  const [studentOptions, setStudentOptions] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [bulkTargetCount, setBulkTargetCount] = useState(null);
  const [loadingTargetCount, setLoadingTargetCount] = useState(false);

  const [date, setDate] = useState(getTodayStr);
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
  const [applyToBatch, setApplyToBatch] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef(null);
  const photoPreviewRef = useRef('');
  const searchTimeoutRef = useRef(null);
  const searchRequestIdRef = useRef(0);
  const targetCountRequestIdRef = useRef(0);
  const studentSearchRef = useRef('');
  const sectionRequestIdRef = useRef(0);

  const classOptions = useMemo(
    () =>
      (classes || []).map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || cls.name,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      (modalSections || []).map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || sec.name,
      })),
    [modalSections]
  );

  const clearPhotoSelection = useCallback(() => {
    if (photoPreviewRef.current) {
      URL.revokeObjectURL(photoPreviewRef.current);
      photoPreviewRef.current = '';
    }
    setPhotoFile(null);
    setPhotoPreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const loadStudents = useCallback(
    async (searchText = '', nextClassId = modalClassId, nextSectionId = modalSectionId) => {
      searchRequestIdRef.current += 1;
      const reqId = searchRequestIdRef.current;
      setLoadingStudents(true);
      try {
        const res = await fetchStudentsApi({
          classId: nextClassId || '',
          sectionId: nextSectionId || '',
          search: (searchText || '').trim(),
          limit: 50,
          status: 1,
        });
        if (reqId !== searchRequestIdRef.current) return;
        const list = Array.isArray(res?.data?.students)
          ? res.data.students
          : Array.isArray(res?.students)
          ? res.students
          : Array.isArray(res?.data)
          ? res.data
          : [];
        setStudentOptions(list.map(mapStudentOption));
      } catch (err) {
        if (reqId !== searchRequestIdRef.current) return;
        console.error('Failed to search students:', err);
        setStudentOptions([]);
      } finally {
        if (reqId === searchRequestIdRef.current) {
          setLoadingStudents(false);
        }
      }
    },
    [modalClassId, modalSectionId]
  );

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
      if (photoPreviewRef.current) {
        URL.revokeObjectURL(photoPreviewRef.current);
        photoPreviewRef.current = '';
      }
    };
  }, []);

  const loadTargetCount = useCallback(async (nextClassId, nextSectionId) => {
    targetCountRequestIdRef.current += 1;
    const reqId = targetCountRequestIdRef.current;

    if (!nextClassId) {
      setBulkTargetCount(null);
      setLoadingTargetCount(false);
      return;
    }

    setLoadingTargetCount(true);
    try {
      const params = {
        classId: nextClassId,
        status: 1,
        page: 1,
        limit: 1,
      };
      if (nextSectionId) {
        params.sectionId = nextSectionId;
      }
      const res = await fetchStudentsApi(params);
      if (reqId !== targetCountRequestIdRef.current) return;

      const total = res?.data?.pagination?.total;
      setBulkTargetCount(Number.isFinite(Number(total)) ? Number(total) : null);
    } catch (err) {
      if (reqId !== targetCountRequestIdRef.current) return;
      console.error('Failed to count target students:', err);
      setBulkTargetCount(null);
    } finally {
      if (reqId === targetCountRequestIdRef.current) {
        setLoadingTargetCount(false);
      }
    }
  }, []);

  const handleModalEnter = () => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    sectionRequestIdRef.current += 1;
    targetCountRequestIdRef.current += 1;
    clearPhotoSelection();
    setRemoveImage(false);
    setApplyToBatch(false);
    setIsDragging(false);
    setModalClassId('');
    setModalSectionId('');
    setModalSections([]);
    setLoadingModalSections(false);
    setBulkTargetCount(null);
    setLoadingTargetCount(false);
    studentSearchRef.current = '';

    if (isEdit && activity) {
      setDate(String(activity.date || '').split('T')[0] || getTodayStr());
      setDescription(activity.activity_description || '');
      setSelectedStudentOption(null);
    } else {
      setDate(getTodayStr());
      setDescription('');
      setSelectedStudentOption(null);
      if (showStudentCombobox) {
        loadStudents('', '', '');
      }
    }
  };

  const handleModalExited = () => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    sectionRequestIdRef.current += 1;
    targetCountRequestIdRef.current += 1;
    clearPhotoSelection();
    setRemoveImage(false);
    setApplyToBatch(false);
    setIsDragging(false);
    setModalClassId('');
    setModalSectionId('');
    setModalSections([]);
    setLoadingModalSections(false);
    setBulkTargetCount(null);
    setLoadingTargetCount(false);
    studentSearchRef.current = '';
  };

  const handleClassChange = async (nextClassId) => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    setModalClassId(nextClassId);
    setModalSectionId('');
    setModalSections([]);
    setSelectedStudentOption(null);
    loadStudents(studentSearchRef.current, nextClassId, '');
    loadTargetCount(nextClassId, '');

    sectionRequestIdRef.current += 1;
    const reqId = sectionRequestIdRef.current;

    if (!nextClassId) {
      setLoadingModalSections(false);
      return;
    }

    try {
      setLoadingModalSections(true);
      if (isTeacherPortal) {
        const res = await fetchTeacherSectionsApi(nextClassId);
        if (reqId !== sectionRequestIdRef.current) return;
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.sections)
          ? res.data.sections
          : [];
        setModalSections(list);
      } else {
        const res = await apiClient.get('/admin/academics/sections', {
          params: { classId: nextClassId },
        });
        if (reqId !== sectionRequestIdRef.current) return;
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setModalSections(list);
      }
    } catch {
      if (reqId === sectionRequestIdRef.current) {
        setModalSections([]);
      }
    } finally {
      if (reqId === sectionRequestIdRef.current) {
        setLoadingModalSections(false);
      }
    }
  };

  const handleSectionChange = (nextSectionId) => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    setModalSectionId(nextSectionId);
    setSelectedStudentOption(null);
    loadStudents(studentSearchRef.current, modalClassId, nextSectionId);
    loadTargetCount(modalClassId, nextSectionId);
  };

  const handleStudentInputChange = (inputValue, actionMeta) => {
    if (actionMeta?.action !== 'input-change') return;
    studentSearchRef.current = inputValue;
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      loadStudents(inputValue, modalClassId, modalSectionId);
    }, 250);
  };

  const applyPhotoFile = (file) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.warning('Please select a valid image file (JPG, PNG, WEBP, or GIF).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (photoPreviewRef.current) {
      URL.revokeObjectURL(photoPreviewRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    photoPreviewRef.current = nextUrl;
    setPhotoFile(file);
    setPhotoPreviewUrl(nextUrl);
    setRemoveImage(false);
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) applyPhotoFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!saving && !isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (saving) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) applyPhotoFile(file);
  };

  const handleRemovePhoto = () => {
    clearPhotoSelection();
    if (isEdit && activity?.activity_image) {
      setRemoveImage(true);
    }
  };

  const handleClose = () => {
    if (saving) return;
    clearPhotoSelection();
    setRemoveImage(false);
    onHide?.();
  };

  const selectedStudent = selectedStudentOption?.student || null;
  const isBulkCreate = showStudentCombobox && !selectedStudent && Boolean(modalClassId);
  const canApplyToBatch =
    isEdit && !fixedStudent && Boolean(activity?.batch_id) && Number(activity?.batch_count) > 1;

  const selectedClassLabel = useMemo(
    () => classOptions.find((opt) => String(opt.value) === String(modalClassId))?.label || '',
    [classOptions, modalClassId]
  );

  const selectedSectionLabel = useMemo(
    () => sectionOptions.find((opt) => String(opt.value) === String(modalSectionId))?.label || '',
    [sectionOptions, modalSectionId]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const targetStudentId = isEdit
      ? activity?.student_id
      : fixedStudent?.id || selectedStudent?.id;

    if (!isEdit && !targetStudentId && !modalClassId) {
      toast.warning('Please select at least a Class or a Specific Student.');
      return;
    }
    if (!isEdit && isBulkCreate && (!bulkTargetCount || bulkTargetCount <= 0)) {
      toast.warning('No active students found for the selected Class/Section.');
      return;
    }
    if (!date) {
      toast.warning('Please select an activity date.');
      return;
    }
    if (!description.trim()) {
      toast.warning('Please enter an activity description.');
      return;
    }

    setSaving(true);
    try {
      let uploadedPath = null;
      if (photoFile) {
        const uploadRes = await uploadFileApi(photoFile, 'student_activities');
        uploadedPath = uploadRes?.data?.file_path || uploadRes?.file_path || '';
        if (!uploadedPath) {
          throw new Error('Failed to upload activity photo.');
        }
      }

      if (isEdit) {
        const payload = {
          date,
          activity_description: description.trim(),
        };
        if (uploadedPath) {
          payload.activity_image = uploadedPath;
        } else if (removeImage) {
          payload.remove_image = true;
        }
        if (canApplyToBatch && applyToBatch) {
          payload.apply_to_batch = true;
        }

        const res = await updateStudentActivityApi(activity.id, payload);
        if (!res?.success) {
          toast.error(res?.message || 'Failed to update activity.');
          return;
        }

        const updatedAct = res?.data?.activity || {
          id: activity.id,
          student_id: activity.student_id,
          batch_id: activity.batch_id || null,
          batch_count: activity.batch_count || 1,
          date,
          activity_description: description.trim(),
          activity_image: uploadedPath
            ? uploadedPath
            : removeImage
            ? null
            : activity.activity_image ?? null,
        };
        const appliedToBatch = Boolean(res?.data?.appliedToBatch);
        const updatedCount = Number(res?.data?.updatedCount || 1);

        toast.success(
          res.message ||
            (appliedToBatch
              ? `Updated activity for ${updatedCount} students.`
              : 'Activity updated successfully.')
        );
        clearPhotoSelection();
        setRemoveImage(false);
        setApplyToBatch(false);
        onSaved?.({ mode: 'edit', activity: updatedAct, appliedToBatch, updatedCount });
        onHide?.();
      } else if (targetStudentId) {
        const res = await addStudentActivityApi(targetStudentId, {
          date,
          activity_description: description.trim(),
          activity_image: uploadedPath,
          notify_parents: true,
        });
        if (!res?.success) {
          toast.error(res?.message || 'Failed to add student activity.');
          return;
        }

        toast.success(res.message || 'Activity added successfully!');
        clearPhotoSelection();
        onSaved?.({ mode: 'create', activity: res?.data?.activity || null });
        onHide?.();
      } else {
        const res = await addBulkStudentActivitiesApi({
          class_id: modalClassId,
          ...(modalSectionId ? { section_id: modalSectionId } : {}),
          date,
          activity_description: description.trim(),
          activity_image: uploadedPath,
          notify_parents: true,
        });
        if (!res?.success) {
          toast.error(res?.message || 'Failed to send bulk student activity.');
          return;
        }

        toast.success(res.message || 'Activity sent successfully!');
        clearPhotoSelection();
        onSaved?.({
          mode: 'create',
          isBulk: true,
          count: Number(res?.data?.count || 0),
          batch_id: res?.data?.batch_id || null,
        });
        onHide?.();
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err.message ||
          (isEdit ? 'Failed to update activity.' : 'Failed to send student activity.')
      );
    } finally {
      setSaving(false);
    }
  };

  const pillStudent = fixedStudent || activity;
  const existingPhotoUrl =
    isEdit && !removeImage && activity?.activity_image
      ? resolveImageUrl(activity.activity_image)
      : '';
  const displayPhotoUrl = photoPreviewUrl || existingPhotoUrl;
  const displayPhotoLabel = photoFile ? photoFile.name : 'Current photo';

  const formatOptionLabel = (option, { context }) => {
    const stu = option?.student;
    const fullName = getStudentFullName(stu);
    if (context === 'value') {
      return `${fullName} — Adm: ${stu?.admission_number || '-'} (${stu?.class_name || '-'})`;
    }
    return (
      <div className="d-flex align-items-center gap-2 py-1">
        <Avatar
          src={getStudentAvatar(stu)}
          name={fullName}
          size={28}
          rounded={true}
          className="rounded-circle border flex-shrink-0"
        />
        <div className="min-w-0 lh-sm">
          <div className="fw-semibold text-truncate">{fullName}</div>
          <div className="small opacity-75 text-truncate" style={{ fontSize: '0.75rem' }}>
            Adm: {stu?.admission_number || '-'} &bull; Roll: {stu?.roll_number || '-'} &bull;{' '}
            {stu?.class_name || '-'}
            {stu?.section_name ? ` (${stu.section_name})` : ''}
          </div>
        </div>
      </div>
    );
  };

  const today = getTodayStr();

  return (
    <Modal
      show={show}
      onHide={handleClose}
      onEntering={handleModalEnter}
      onExited={handleModalExited}
      centered
    >
      <Form onSubmit={handleSubmit}>
        <Modal.Header closeButton={!saving}>
          <Modal.Title as="h5" className="fw-bold">
            {isEdit ? 'Edit Activity' : 'Add Activity'}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="p-4">
          {showStudentCombobox ? (
            <>
              <Row className="g-2 mb-3">
                <Col xs={12} sm={6}>
                  <Form.Group controlId="activity-modal-class">
                    <Form.Label className="fw-semibold">Class</Form.Label>
                    <AppSelect
                      inputId="activity-modal-class"
                      options={classOptions}
                      value={
                        classOptions.find((opt) => String(opt.value) === String(modalClassId)) ||
                        null
                      }
                      onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                      placeholder="All Classes"
                      isClearable
                      isDisabled={saving}
                    />
                  </Form.Group>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Group controlId="activity-modal-section">
                    <Form.Label className="fw-semibold">Section</Form.Label>
                    <AppSelect
                      inputId="activity-modal-section"
                      options={sectionOptions}
                      value={
                        sectionOptions.find(
                          (opt) => String(opt.value) === String(modalSectionId)
                        ) || null
                      }
                      onChange={(opt) => handleSectionChange(opt ? opt.value : '')}
                      placeholder="All Sections"
                      isClearable
                      isDisabled={saving || !modalClassId}
                      isLoading={loadingModalSections}
                    />
                  </Form.Group>
                </Col>
              </Row>

              <Form.Group controlId="activity-modal-student" className="mb-2">
                <Form.Label className="fw-semibold">
                  Student{' '}
                  {modalClassId ? (
                    <span className="text-muted fw-normal">(Optional)</span>
                  ) : (
                    <span className="text-danger">*</span>
                  )}
                </Form.Label>
                <AppSelect
                  inputId="activity-modal-student"
                  options={studentOptions}
                  value={selectedStudentOption}
                  onChange={(opt) => setSelectedStudentOption(opt || null)}
                  onInputChange={handleStudentInputChange}
                  filterOption={() => true}
                  formatOptionLabel={formatOptionLabel}
                  isLoading={loadingStudents}
                  isDisabled={saving}
                  isClearable
                  placeholder={
                    modalClassId
                      ? modalSectionId
                        ? `All students in ${selectedClassLabel} (${selectedSectionLabel}) — or pick one`
                        : `All students in ${selectedClassLabel} (All Sections) — or pick one`
                      : 'Search student by name, admission no, or roll no...'
                  }
                  noOptionsMessage="No active students found"
                  loadingMessage="Searching students..."
                />
              </Form.Group>

              <div className="mb-3">
                {selectedStudent ? (
                  <div className="d-flex align-items-center gap-2 px-3 py-2 rounded border bg-primary-subtle text-primary small">
                    <i className="ti ti-user-check flex-shrink-0"></i>
                    <span>
                      Sending to <strong>{getStudentFullName(selectedStudent)}</strong> (1 student)
                    </span>
                  </div>
                ) : modalClassId ? (
                  loadingTargetCount ? (
                    <div className="d-flex align-items-center gap-2 px-3 py-2 rounded border bg-light text-muted small">
                      <Spinner animation="border" size="sm" variant="primary" />
                      <span>Checking active students in {selectedClassLabel}...</span>
                    </div>
                  ) : bulkTargetCount === null ? (
                    <div className="d-flex align-items-center gap-2 px-3 py-2 rounded border bg-danger-subtle text-danger small">
                      <i className="ti ti-alert-circle flex-shrink-0"></i>
                      <span>Could not verify active student count. Please re-select the class.</span>
                    </div>
                  ) : bulkTargetCount === 0 ? (
                    <div className="d-flex align-items-center gap-2 px-3 py-2 rounded border bg-warning-subtle text-warning-emphasis small">
                      <i className="ti ti-alert-triangle flex-shrink-0"></i>
                      <span>
                        No active students found in <strong>{selectedClassLabel}</strong>
                        {modalSectionId ? ` (${selectedSectionLabel})` : ' (All Sections)'}.
                      </span>
                    </div>
                  ) : (
                    <div className="d-flex align-items-center gap-2 px-3 py-2 rounded border bg-primary-subtle text-primary small">
                      <i className="ti ti-users flex-shrink-0"></i>
                      <span>
                        Sending to all active students in <strong>{selectedClassLabel}</strong>
                        {modalSectionId ? ` (${selectedSectionLabel})` : ' (All Sections)'} &mdash;{' '}
                        <strong>
                          {bulkTargetCount} {bulkTargetCount === 1 ? 'student' : 'students'}
                        </strong>
                      </span>
                    </div>
                  )
                ) : (
                  <div className="text-muted small">
                    Select a <strong>Class</strong> to send in bulk, or pick a{' '}
                    <strong>Specific Student</strong>.
                  </div>
                )}
              </div>
            </>
          ) : pillStudent ? (
            <div className="d-flex align-items-center gap-2 px-3 py-2 rounded border bg-light mb-3">
              <Avatar
                src={getStudentAvatar(pillStudent)}
                name={getStudentFullName(pillStudent)}
                size={34}
                rounded={true}
                className="rounded-circle border flex-shrink-0"
              />
              <div className="min-w-0 lh-sm">
                <div className="fw-semibold text-dark small text-truncate">
                  {getStudentFullName(pillStudent)}
                </div>
                <div className="text-muted text-truncate" style={{ fontSize: '0.75rem' }}>
                  Adm: {pillStudent.admission_number || '-'} &bull;{' '}
                  {pillStudent.class_name || '-'}
                  {pillStudent.section_name ? ` (${pillStudent.section_name})` : ''}
                </div>
              </div>
            </div>
          ) : null}

          {canApplyToBatch && (
            <div className="px-3 py-2 rounded border bg-light mb-3">
              <Form.Check
                type="switch"
                id="activity-apply-batch-switch"
                checked={applyToBatch}
                onChange={(e) => setApplyToBatch(e.target.checked)}
                disabled={saving}
                label={
                  <span className="small fw-semibold text-dark">
                    Apply changes to all {activity.batch_count} students in this bulk batch
                  </span>
                }
              />
              <div className="text-muted mt-1" style={{ fontSize: '0.75rem' }}>
                Leave off to edit only {getStudentFullName(activity)}.
              </div>
            </div>
          )}

          <Form.Group controlId="activity-modal-date" className="mb-3">
            <Form.Label className="fw-semibold">
              Activity Date <span className="text-danger">*</span>
            </Form.Label>
            <Form.Control
              type="date"
              max={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={saving}
              required
            />
          </Form.Group>

          <Form.Group controlId="activity-modal-description" className="mb-3">
            <Form.Label className="fw-semibold">
              Activity Description <span className="text-danger">*</span>
            </Form.Label>
            <Form.Control
              as="textarea"
              rows={3}
              placeholder="Enter activity description..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={saving}
              required
            />
          </Form.Group>

          <Form.Group controlId="activity-modal-photo" className="mb-0">
            <Form.Label className="fw-semibold">Activity Photo (Optional)</Form.Label>
            <input
              ref={fileInputRef}
              id="activity-modal-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="d-none"
              onChange={handleFileInputChange}
              disabled={saving}
            />

            {displayPhotoUrl ? (
              <div className="d-flex align-items-center gap-3 p-2 border rounded bg-light">
                <img
                  src={displayPhotoUrl}
                  alt="Activity preview"
                  onClick={() =>
                    onPreviewImage?.({
                      imageUrl: displayPhotoUrl,
                      title: 'Activity Photo',
                      subtitle: displayPhotoLabel,
                    })
                  }
                  className="rounded border bg-white flex-shrink-0"
                  style={{
                    width: '64px',
                    height: '64px',
                    objectFit: 'cover',
                    cursor: onPreviewImage ? 'pointer' : 'default',
                  }}
                />
                <div className="flex-grow-1 min-w-0">
                  <div className="small fw-medium text-dark text-truncate mb-2">
                    {displayPhotoLabel}
                  </div>
                  <Stack direction="horizontal" gap={2} className="flex-wrap">
                    <Button
                      type="button"
                      variant="outline-primary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={saving}
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      variant="outline-danger"
                      size="sm"
                      onClick={handleRemovePhoto}
                      disabled={saving}
                    >
                      Remove
                    </Button>
                  </Stack>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={saving ? -1 : 0}
                onClick={() => !saving && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (!saving && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className="rounded p-3 text-center"
                style={{
                  border: isDragging
                    ? '1px dashed var(--bs-primary, #0d6efd)'
                    : '1px dashed #ced4da',
                  backgroundColor: isDragging ? 'rgba(13, 110, 253, 0.04)' : '#fafbfc',
                  cursor: saving ? 'not-allowed' : 'pointer',
                  transition: 'border-color 0.15s ease, background-color 0.15s ease',
                }}
              >
                <i className="ti ti-photo-plus fs-4 text-primary d-block mb-1"></i>
                <div className="fw-semibold small text-dark">Add Photo (Optional)</div>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                  JPG, PNG, WEBP, GIF
                </div>
              </div>
            )}
          </Form.Group>
        </Modal.Body>

        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={handleClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={
              saving ||
              !date ||
              !description.trim() ||
              (showStudentCombobox &&
                !selectedStudent?.id &&
                (!modalClassId || loadingTargetCount || !bulkTargetCount || bulkTargetCount <= 0))
            }
          >
            {saving && <Spinner animation="border" size="sm" className="me-2" />}
            {saving
              ? 'Saving...'
              : isEdit
              ? canApplyToBatch && applyToBatch
                ? `Update ${activity.batch_count} Students`
                : 'Update'
              : isBulkCreate && bulkTargetCount > 0
              ? `Send to ${bulkTargetCount} ${bulkTargetCount === 1 ? 'Student' : 'Students'}`
              : 'Save Activity'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ActivityFormModal;
