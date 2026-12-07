import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Breadcrumb, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchLeaveTypesApi,
  fetchStaffByRoleApi,
  createLeaveApi,
  fetchAllLeavesApi,
} from '../../../api/adminLeave.api';
import {
  fetchTeacherLeaveTypesApi,
  applyTeacherLeaveApi,
  fetchTeacherMyLeavesApi,
} from '../../../api/teacherLeave.api';
import apiClient from '../../../api/axios.config';

const ROLE_OPTIONS = [
  { value: '1', label: 'Staff' },
  { value: '2', label: 'Teacher' },
  { value: '3', label: 'Driver' },
];

const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const ApplyLeave = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef(null);
  const todayStr = getTodayDateString();

  const isTeacher = location.pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';
  const initialDuration = ['1', '2', '3'].includes(searchParams.get('duration'))
    ? searchParams.get('duration')
    : '1';

  const [role, setRole] = useState(isTeacher ? '2' : '1'); // 1 = Staff, 2 = Teacher, 3 = Driver
  const [staffList, setStaffList] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [loadingLeaveTypes, setLoadingLeaveTypes] = useState(false);

  const [form, setForm] = useState({
    staff_id: '',
    leave_id: '',
    duration: initialDuration, // '1'=Full Day, '2'=Half Day, '3'=Multiple
    singleDate: todayStr,
    startDate: todayStr,
    endDate: todayStr,
    leave_reason: '',
  });

  const [docFile, setDocFile] = useState(null);
  const [docPreview, setDocPreview] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const [bookedLeaves, setBookedLeaves] = useState([]);

  // Find currently selected leave type object to check if document is mandatory and check quota
  const selectedLeaveType = leaveTypes.find(
    (lt) => String(lt.id) === String(form.leave_id)
  );
  const isDocumentRequired = Number(selectedLeaveType?.need_document) === 1;

  // Load employee list when Type changes (Admin)
  useEffect(() => {
    if (isTeacher) return;
    if (!role) {
      setStaffList([]);
      return;
    }

    const loadRoleStaff = async () => {
      try {
        setLoadingStaff(true);
        const staffRes = await fetchStaffByRoleApi(role);
        const rawStaffs = Array.isArray(staffRes?.data?.staff) ? staffRes.data.staff : [];
        const staffs = rawStaffs.filter((st) => {
          if (st?.status === undefined || st?.status === null) return true;
          const statusNum = Number(st.status);
          return statusNum === 1 && statusNum !== 4 && statusNum !== 2 && statusNum !== 0;
        });
        setStaffList(staffs);
      } catch (err) {
        console.error('Error loading employees by type:', err);
        setStaffList([]);
      } finally {
        setLoadingStaff(false);
      }
    };

    loadRoleStaff();
  }, [role, isTeacher]);

  const handleTypeChange = (val) => {
    setRole(val);
    setForm((prev) => ({
      ...prev,
      staff_id: '',
      leave_id: '',
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.role;
      delete next.staff_id;
      delete next.leave_id;
      return next;
    });
    if (!val) {
      setStaffList([]);
      setLeaveTypes([]);
    }
  };

  const handleSelectStaff = (empId) => {
    setForm((prev) => ({
      ...prev,
      staff_id: empId ? String(empId) : '',
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.staff_id;
      return next;
    });
  };

  const selectedRoleOption = useMemo(
    () => ROLE_OPTIONS.find((opt) => String(opt.value) === String(role)) || null,
    [role]
  );

  const staffOptions = useMemo(
    () =>
      staffList.map((emp) => ({
        value: String(emp.id),
        label: emp.name || `ID #${emp.id}`,
      })),
    [staffList]
  );

  const selectedStaffOption = useMemo(
    () => staffOptions.find((opt) => String(opt.value) === String(form.staff_id)) || null,
    [staffOptions, form.staff_id]
  );

  const leaveTypeOptions = useMemo(
    () =>
      leaveTypes.map((lt) => {
        const maxQ = Number(lt.no_leave || 0);
        const usedL =
          lt.used_leaves !== undefined
            ? Number(lt.used_leaves)
            : Number(lt.approved_leaves || 0);
        const remL =
          lt.remaining_leaves !== undefined
            ? Number(lt.remaining_leaves)
            : Math.max(0, maxQ - usedL);
        const isExhausted = Boolean(lt.is_exhausted) || (maxQ > 0 && remL <= 0);

        return {
          value: String(lt.id),
          label: `${lt.leave_name} ${Number(lt.is_paid) === 0 ? '[Non-Paid]' : '[Paid]'}${
            maxQ > 0 ? ` (Allowed: ${maxQ}, Used: ${usedL}, Remaining: ${remL})` : ''
          }${isExhausted ? ' — Limit Reached' : ''}`,
          isDisabled: isExhausted,
        };
      }),
    [leaveTypes]
  );

  const selectedLeaveTypeOption = useMemo(
    () => leaveTypeOptions.find((opt) => String(opt.value) === String(form.leave_id)) || null,
    [leaveTypeOptions, form.leave_id]
  );

  // Load leave types & remaining balances for the selected employee / logged-in teacher
  useEffect(() => {
    const loadLeaveTypesWithQuota = async () => {
      try {
        setLoadingLeaveTypes(true);
        let types = [];
        if (isTeacher) {
          const typesRes = await fetchTeacherLeaveTypesApi();
          types = Array.isArray(typesRes?.data?.types) ? typesRes.data.types : [];
        } else if (!role) {
          setLeaveTypes([]);
          return;
        } else if (form.staff_id) {
          const typesRes = await fetchLeaveTypesApi({
            role,
            staff_id: form.staff_id,
            active_only: 1,
          });
          types = Array.isArray(typesRes?.data?.types) ? typesRes.data.types : [];
        } else {
          const typesRes = await fetchLeaveTypesApi({ role, active_only: 1 });
          types = Array.isArray(typesRes?.data?.types) ? typesRes.data.types : [];
        }

        setLeaveTypes(types);

        setForm((prev) => {
          const isTypeAvailable = (t) => {
            const maxQ = Number(t?.no_leave || 0);
            const rem =
              t?.remaining_leaves !== undefined
                ? Number(t.remaining_leaves)
                : maxQ;
            return !t?.is_exhausted && (maxQ <= 0 || rem > 0);
          };

          const currentStillValid = types.find(
            (t) => String(t.id) === String(prev.leave_id) && isTypeAvailable(t)
          );
          if (currentStillValid) {
            return prev;
          }

          const firstAvailable = types.find((t) => isTypeAvailable(t));
          return {
            ...prev,
            leave_id: firstAvailable ? String(firstAvailable.id) : '',
          };
        });
      } catch (err) {
        console.error('Error loading leave types with balance:', err);
        setLeaveTypes([]);
      } finally {
        setLoadingLeaveTypes(false);
      }
    };

    loadLeaveTypesWithQuota();
  }, [role, form.staff_id, isTeacher]);

  // Load existing active leaves for the selected employee to validate against duplicate applications
  useEffect(() => {
    const loadStaffLeaves = async () => {
      try {
        if (isTeacher) {
          const res = await fetchTeacherMyLeavesApi();
          const rawLeaves = Array.isArray(res?.data?.leaves) ? res.data.leaves : [];
          const list = rawLeaves.filter(
            (l) =>
              Number(l.leave_status) === 1 ||
              Number(l.leave_status) === 2 ||
              Number(l.status) === 1 ||
              Number(l.status) === 2
          );
          setBookedLeaves(list);
        } else if (role && form.staff_id) {
          const res = await fetchAllLeavesApi({ role, staff_id: form.staff_id });
          const rawLeaves = Array.isArray(res?.data?.leaves) ? res.data.leaves : [];
          const list = rawLeaves.filter(
            (l) =>
              Number(l.leave_status) === 1 ||
              Number(l.leave_status) === 2 ||
              Number(l.status) === 1 ||
              Number(l.status) === 2
          );
          setBookedLeaves(list);
        } else {
          setBookedLeaves([]);
        }
      } catch (err) {
        setBookedLeaves([]);
      }
    };

    loadStaffLeaves();
  }, [role, form.staff_id, isTeacher]);

  // Construct map of booked date -> leave type name for active leaves
  const bookedDateMap = useMemo(() => {
    const map = {};
    for (const l of bookedLeaves) {
      const typeName = l.leave_name || 'Leave';
      if (l.leave_dates_str) {
        l.leave_dates_str.split(',').forEach((d) => {
          const trimmed = d.trim();
          if (trimmed) map[trimmed] = typeName;
        });
      }
      if (Array.isArray(l.dates)) {
        l.dates.forEach((dObj) => {
          const dateStr = typeof dObj === 'string' ? dObj : dObj?.date;
          if (dateStr) {
            const trimmed = String(dateStr).split('T')[0].split(' ')[0];
            if (trimmed) map[trimmed] = typeName;
          }
        });
      }
      if (l.leave_date) {
        const trimmed = String(l.leave_date).split('T')[0].split(' ')[0];
        if (trimmed) map[trimmed] = typeName;
      }
    }
    return map;
  }, [bookedLeaves]);

  // Handle Document upload
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      toast.warning('File size must be less than 4MB.');
      return;
    }

    setDocFile(file);
    setDocFileName(file.name);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (rev) => setDocPreview(rev.target.result);
      reader.readAsDataURL(file);
    } else {
      setDocPreview('');
    }
  };

  const handleRemoveFile = () => {
    setDocFile(null);
    setDocPreview('');
    setDocFileName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Helper to generate dates array in range for multiple days
  const getDatesInRange = (start, end) => {
    const dates = [];
    if (!start || !end) return dates;
    const [sY, sM, sD] = start.split('-').map(Number);
    const [eY, eM, eD] = end.split('-').map(Number);
    const curr = new Date(sY, sM - 1, sD);
    const stop = new Date(eY, eM - 1, eD);

    while (curr <= stop) {
      const year = curr.getFullYear();
      const month = String(curr.getMonth() + 1).padStart(2, '0');
      const day = String(curr.getDate()).padStart(2, '0');
      dates.push(`${year}-${month}-${day}`);
      curr.setDate(curr.getDate() + 1);
    }
    return dates;
  };

  // Form Validation
  const validate = () => {
    const newErrors = {};

    if (!isTeacher && (!role || !String(role).trim())) newErrors.role = 'Please select Type.';
    if (!isTeacher && !form.staff_id) newErrors.staff_id = 'Please select an Employee.';
    if (!form.leave_id) newErrors.leave_id = 'Please select a leave type.';
    if (!form.duration) newErrors.duration = 'Please select leave duration.';

    let requestedDays = 1;
    if (form.duration === '2') {
      requestedDays = 0.5;
    } else if (form.duration === '3' && form.startDate && form.endDate && form.startDate <= form.endDate) {
      requestedDays = getDatesInRange(form.startDate, form.endDate).length;
    }

    // Validate leave limit and remaining balance
    if (selectedLeaveType && Number(selectedLeaveType.no_leave) > 0) {
      const maxQuota = Number(selectedLeaveType.no_leave);
      const usedLeaves =
        selectedLeaveType.used_leaves !== undefined
          ? Number(selectedLeaveType.used_leaves)
          : Number(selectedLeaveType.approved_leaves || 0);
      const remainingLeaves =
        selectedLeaveType.remaining_leaves !== undefined
          ? Number(selectedLeaveType.remaining_leaves)
          : Math.max(0, maxQuota - usedLeaves);

      if (selectedLeaveType.is_exhausted || remainingLeaves <= 0 || usedLeaves >= maxQuota) {
        const limitMsg = `Cannot apply for ${selectedLeaveType.leave_name}: Allowed limit of ${maxQuota} day(s) has already been used (Remaining balance: 0).`;
        newErrors.leave_id = limitMsg;
        toast.error(limitMsg);
      } else if (requestedDays > remainingLeaves) {
        const excessMsg = `Requested duration (${requestedDays} day(s)) exceeds the remaining balance of ${remainingLeaves} day(s) for ${selectedLeaveType.leave_name} (Allowed: ${maxQuota}, Used: ${usedLeaves}, Remaining: ${remainingLeaves}).`;
        newErrors.leave_id = excessMsg;
        toast.error(excessMsg);
      }
    }

    if (form.duration === '1' || form.duration === '2') {
      if (!form.singleDate) {
        newErrors.singleDate = 'Date is required.';
      } else if (form.singleDate < todayStr) {
        newErrors.singleDate = 'Date must not be earlier than today.';
      } else if (bookedDateMap[form.singleDate]) {
        const errorMsg = `Staff has already applied for ${bookedDateMap[form.singleDate]} on ${form.singleDate}. Duplicate applications on the same day are not allowed.`;
        newErrors.singleDate = errorMsg;
        toast.error(errorMsg);
      }
    } else if (form.duration === '3') {
      if (!form.startDate) {
        newErrors.startDate = 'Start date is required.';
      } else if (form.startDate < todayStr) {
        newErrors.startDate = 'Start date must not be earlier than today.';
      }

      if (!form.endDate) {
        newErrors.endDate = 'End date is required.';
      } else if (form.startDate && form.endDate && form.startDate > form.endDate) {
        newErrors.endDate = 'End date cannot be earlier than the selected start date.';
      }

      // Check duplicate leave applications for the date range
      if (form.startDate && form.endDate && form.startDate <= form.endDate) {
        const requestedDates = getDatesInRange(form.startDate, form.endDate);
        const conflicts = requestedDates.filter((d) => bookedDateMap[d]);
        if (conflicts.length > 0) {
          const conflictDetails = conflicts.map((d) => `${d} (${bookedDateMap[d]})`).join(', ');
          const duplicateMsg = `Leave already exists on: ${conflictDetails}. Duplicate applications on the same day are not allowed.`;
          newErrors.startDate = duplicateMsg;
          newErrors.endDate = duplicateMsg;
          toast.error(duplicateMsg);
        }
      }
    }

    if (isDocumentRequired && !docFile) {
      newErrors.document = 'Document is mandatory for this leave type.';
      toast.warning('Document is mandatory for the selected leave type.');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setSubmitting(true);

      let uploadedDocPath = '';
      if (docFile) {
        const formData = new FormData();
        formData.append('folder', 'leave');
        formData.append('file', docFile);

        const uploadRes = await apiClient.post('/upload/single?folder=leave', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        uploadedDocPath = uploadRes.data?.data?.file_path || docFile.name;
      }

      // Prepare date array
      let dates = [];
      if (form.duration === '1' || form.duration === '2') {
        dates = [form.singleDate];
      } else {
        dates = getDatesInRange(form.startDate, form.endDate);
      }

      if (isTeacher) {
        await applyTeacherLeaveApi({
          leave_id: form.leave_id,
          duration: Number(form.duration),
          document: uploadedDocPath,
          leave_reason: form.leave_reason,
          dates,
        });
        toast.success('Leave application submitted successfully!');
        navigate('/teacher/leaves/my-leaves');
      } else {
        await createLeaveApi({
          role: Number(role),
          staff_id: form.staff_id,
          leave_id: form.leave_id,
          duration: Number(form.duration),
          document: uploadedDocPath,
          leave_reason: form.leave_reason,
          dates,
        });
        toast.success('Leave application submitted successfully!');
        navigate('/admin/leaves');
      }
    } catch (err) {
      console.error('Error submitting leave application:', err);
      toast.error(
        err?.response?.data?.message || err?.message || 'Failed to submit leave application.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Apply Leave</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item
              linkAs={Link}
              linkProps={{ to: isTeacher ? '/teacher/leaves/my-leaves' : '/admin/leaves' }}
            >
              Leave
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Apply Leave</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Row>
        <Col md={12}>
          <Form onSubmit={handleSubmit} method="post" encType="multipart/form-data">
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Apply Leave
                </Card.Title>
              </Card.Header>

              <Card.Body>
                <Row className="g-3">
                  {/* Type & Name (Admin only) */}
                  {!isTeacher && (
                    <>
                      <Col md={6} lg={3}>
                        <Form.Group controlId="role">
                          <Form.Label className="fw-semibold">
                            Type <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="role"
                            options={ROLE_OPTIONS}
                            value={selectedRoleOption}
                            onChange={(opt) => handleTypeChange(opt ? String(opt.value) : '')}
                            placeholder="Select"
                            isDisabled={submitting}
                            isInvalid={Boolean(errors.role)}
                            isClearable
                          />
                          {errors.role && (
                            <Form.Control.Feedback type="invalid" className="d-block">
                              {errors.role}
                            </Form.Control.Feedback>
                          )}
                        </Form.Group>
                      </Col>

                      <Col md={6} lg={3}>
                        <Form.Group controlId="staff_id">
                          <Form.Label className="fw-semibold">
                            Name <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="staff_id"
                            options={staffOptions}
                            value={selectedStaffOption}
                            onChange={(opt) => handleSelectStaff(opt ? String(opt.value) : '')}
                            placeholder="Select employee..."
                            noOptionsMessage="No matching employees found"
                            isLoading={loadingStaff}
                            isDisabled={submitting || !role}
                            isInvalid={Boolean(errors.staff_id)}
                            isClearable
                          />
                          {errors.staff_id && (
                            <Form.Control.Feedback type="invalid" className="d-block">
                              {errors.staff_id}
                            </Form.Control.Feedback>
                          )}
                        </Form.Group>
                      </Col>
                    </>
                  )}

                  {/* Leave Types */}
                  <Col md={isTeacher ? 6 : 12} lg={isTeacher ? 4 : 6}>
                    <Form.Group controlId="leave_id">
                      <Form.Label className="fw-semibold">
                        Leave Types <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="leave_id"
                        options={leaveTypeOptions}
                        value={selectedLeaveTypeOption}
                        onChange={(opt) => {
                          setForm((prev) => ({
                            ...prev,
                            leave_id: opt ? String(opt.value) : '',
                          }));
                          if (errors.leave_id) {
                            setErrors((prev) => ({ ...prev, leave_id: null }));
                          }
                        }}
                        placeholder="Select leave type..."
                        noOptionsMessage="No leave types available"
                        isLoading={loadingLeaveTypes}
                        isDisabled={submitting || (!isTeacher && !role)}
                        isInvalid={Boolean(errors.leave_id)}
                        isClearable
                      />
                      {selectedLeaveType && Number(selectedLeaveType.no_leave) > 0 && (
                        <div className="mt-1 d-flex flex-wrap gap-2 small">
                          <span className="text-muted">
                            Allowed: <strong className="text-dark">{selectedLeaveType.no_leave}</strong>
                          </span>
                          <span className="text-muted">
                            Used:{' '}
                            <strong className="text-dark">
                              {selectedLeaveType.used_leaves ?? selectedLeaveType.approved_leaves ?? 0}
                            </strong>
                          </span>
                          <span
                            className={
                              Number(selectedLeaveType.remaining_leaves ?? selectedLeaveType.no_leave) > 0
                                ? 'text-success'
                                : 'text-danger'
                            }
                          >
                            Remaining:{' '}
                            <strong>
                              {selectedLeaveType.remaining_leaves ?? selectedLeaveType.no_leave}
                            </strong>
                          </span>
                        </div>
                      )}
                      {errors.leave_id && (
                        <Form.Control.Feedback type="invalid" className="d-block">
                          {errors.leave_id}
                        </Form.Control.Feedback>
                      )}
                    </Form.Group>
                  </Col>

                  {/* Duration */}
                  <Col md={6} lg={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold d-block">
                        Select Duration <span className="text-danger">*</span>
                      </Form.Label>
                      <div className="d-flex align-items-center flex-wrap gap-3 pt-2">
                        <Form.Check
                          type="radio"
                          id="full_day"
                          name="duration"
                          label="Full Day"
                          value="1"
                          checked={form.duration === '1'}
                          onChange={(e) => setForm({ ...form, duration: e.target.value })}
                          disabled={submitting}
                          className="mb-0"
                        />
                        <Form.Check
                          type="radio"
                          id="half_day"
                          name="duration"
                          label="Half Day"
                          value="2"
                          checked={form.duration === '2'}
                          onChange={(e) => setForm({ ...form, duration: e.target.value })}
                          disabled={submitting}
                          className="mb-0"
                        />
                        <Form.Check
                          type="radio"
                          id="multiple"
                          name="duration"
                          label="Multiple"
                          value="3"
                          checked={form.duration === '3'}
                          onChange={(e) => setForm({ ...form, duration: e.target.value })}
                          disabled={submitting}
                          className="mb-0"
                        />
                      </div>
                    </Form.Group>
                  </Col>

                  {/* Date Input(s) */}
                  {form.duration === '3' ? (
                    <>
                      <Col md={6} lg={4}>
                        <Form.Group controlId="startDate">
                          <Form.Label className="fw-semibold">
                            Start Date <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="date"
                            min={todayStr}
                            isInvalid={Boolean(errors.startDate)}
                            value={form.startDate}
                            disabled={submitting}
                            onChange={(e) => {
                              const newStart = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                startDate: newStart,
                                endDate:
                                  prev.endDate && prev.endDate < newStart ? newStart : prev.endDate,
                              }));
                              if (errors.startDate) {
                                setErrors((prev) => ({ ...prev, startDate: null }));
                              }
                              if (errors.endDate && newStart <= form.endDate) {
                                setErrors((prev) => ({ ...prev, endDate: null }));
                              }
                            }}
                            required
                          />
                          {errors.startDate && (
                            <Form.Control.Feedback type="invalid" className="d-block">
                              {errors.startDate}
                            </Form.Control.Feedback>
                          )}
                        </Form.Group>
                      </Col>
                      <Col md={6} lg={4}>
                        <Form.Group controlId="endDate">
                          <Form.Label className="fw-semibold">
                            End Date <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="date"
                            min={form.startDate || todayStr}
                            isInvalid={Boolean(errors.endDate)}
                            value={form.endDate}
                            disabled={submitting}
                            onChange={(e) => {
                              const newEnd = e.target.value;
                              setForm((prev) => ({ ...prev, endDate: newEnd }));
                              if (errors.endDate) {
                                setErrors((prev) => ({ ...prev, endDate: null }));
                              }
                            }}
                            required
                          />
                          {errors.endDate && (
                            <Form.Control.Feedback type="invalid" className="d-block">
                              {errors.endDate}
                            </Form.Control.Feedback>
                          )}
                        </Form.Group>
                      </Col>
                    </>
                  ) : (
                    <Col md={6} lg={4}>
                      <Form.Group controlId="singleDate">
                        <Form.Label className="fw-semibold">
                          Date <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="date"
                          name="daterange"
                          min={todayStr}
                          isInvalid={Boolean(errors.singleDate)}
                          value={form.singleDate}
                          disabled={submitting}
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((prev) => ({ ...prev, singleDate: val }));
                            if (errors.singleDate) {
                              setErrors((prev) => ({ ...prev, singleDate: null }));
                            }
                          }}
                          required
                        />
                        {errors.singleDate && (
                          <Form.Control.Feedback type="invalid" className="d-block">
                            {errors.singleDate}
                          </Form.Control.Feedback>
                        )}
                        {form.singleDate && bookedDateMap[form.singleDate] && !errors.singleDate && (
                          <div className="text-danger small mt-1">
                            <i className="ti ti-alert-triangle me-1"></i>
                            An active leave ({bookedDateMap[form.singleDate]}) already exists for this date.
                          </div>
                        )}
                      </Form.Group>
                    </Col>
                  )}

                  {/* Document Uploader - ONLY SHOWN IF need_document === 1 */}
                  {isDocumentRequired && (
                    <Col xs={12} id="documentDiv">
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Document <span className="text-danger">*</span>
                        </Form.Label>
                        <div className="d-flex align-items-center flex-wrap gap-3">
                          <div
                            className="d-flex flex-column align-items-center justify-content-center border rounded bg-light text-dark flex-shrink-0 p-2"
                            style={{ width: '160px', height: '160px', borderStyle: 'dashed' }}
                          >
                            {docPreview ? (
                              <img
                                src={docPreview}
                                alt="Document preview"
                                className="w-100 h-100 rounded"
                                style={{ objectFit: 'contain' }}
                              />
                            ) : (
                              <>
                                <i className="ti ti-file-plus fs-1 text-muted"></i>
                                {docFileName && (
                                  <span className="text-center small mt-2 text-break">
                                    {docFileName}
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          <div>
                            <div className="d-flex align-items-center gap-2 mb-2">
                              <Button
                                as="label"
                                variant="primary"
                                className="mb-0"
                                style={{ cursor: 'pointer' }}
                              >
                                <i className="ti ti-upload me-1"></i>Upload
                                <input
                                  type="file"
                                  ref={fileInputRef}
                                  name="document"
                                  className="d-none"
                                  onChange={handleFileChange}
                                  accept=".jpg,.jpeg,.png,.pdf"
                                  disabled={submitting}
                                />
                              </Button>
                              <Button
                                type="button"
                                variant="outline-danger"
                                onClick={handleRemoveFile}
                                disabled={submitting}
                              >
                                <i className="ti ti-trash me-1"></i>Remove
                              </Button>
                            </div>
                            <p className="small text-muted mb-0">
                              Upload image size 4MB, Format JPG, PNG, JPEG, PDF
                            </p>
                          </div>
                        </div>
                        {errors.document && (
                          <div className="text-danger small mt-1">{errors.document}</div>
                        )}
                      </Form.Group>
                    </Col>
                  )}

                  {/* Reason of Leave */}
                  <Col xs={12}>
                    <Form.Group controlId="leave_reason">
                      <Form.Label className="fw-semibold">Reason of Leave</Form.Label>
                      <Form.Control
                        as="textarea"
                        name="leave_reason"
                        rows={3}
                        placeholder="Reason of Leave..."
                        value={form.leave_reason}
                        onChange={(e) => setForm({ ...form, leave_reason: e.target.value })}
                        disabled={submitting}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </Card.Body>

              <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={() => navigate(isTeacher ? '/teacher/leaves/my-leaves' : '/admin/leaves')}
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

export default ApplyLeave;
