import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../../utils/toast';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../../components/common/AppSelect';
import {
  createInventoryIssueApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventoryKitsApi,
  fetchInventoryOptionsApi,
} from '../../../../api/adminInventory.api';
import { fetchStudentsApi } from '../../../../api/adminStudent.api';
import { fetchClassesApi } from '../../../../api/adminAcademic.api';
import { fetchTeachersApi } from '../../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../../api/adminStaff.api';
import { fetchHostelRoomsApi } from '../../../../api/adminHostel.api';
import { fetchVehiclesApi } from '../../../../api/adminTransport.api';
import {
  findSelectOption,
  getApiErrorMessage,
  unwrapListResponse,
} from '../../../../utils/inventoryHelpers';

const createEmptyLine = () => ({
  item_id: '',
  issued_qty: 1,
  unit_selling_price: 0,
  is_returnable: 0,
});

const FALLBACK_RECIPIENT_TYPES = [
  { value: 'STUDENT', label: 'Student' },
  { value: 'TEACHER', label: 'Teacher' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'HOSTEL_ROOM', label: 'Hostel Room' },
  { value: 'TRANSPORT_BUS', label: 'Transport Bus' },
];

const InventoryIssueForm = () => {
  const navigate = useNavigate();

  const idempotencyKeyRef = useRef(
    `ISS-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [loadingClassData, setLoadingClassData] = useState(false);
  const classReqSeqRef = useRef(0);
  const [kits, setKits] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [hostelRooms, setHostelRooms] = useState([]);
  const [buses, setBuses] = useState([]);
  const [dbOptions, setDbOptions] = useState({ recipientTypes: [] });

  const [form, setForm] = useState({
    store_id: '',
    recipient_type: 'STUDENT',
    student_id: '',
    teacher_id: '',
    staff_id: '',
    hostel_room_id: '',
    bus_id: '',
    kit_bundle_id: '',
    is_chargeable: 1,
    expected_return_date: '',
    remarks: '',
    items: [createEmptyLine()],
  });

  const loadReferenceData = useCallback(async () => {
    try {
      setLoading(true);
      classReqSeqRef.current += 1;
      setSelectedClassId('');
      setStudents([]);
      setKits([]);
      setForm((prev) => ({
        ...prev,
        student_id: '',
        kit_bundle_id: '',
      }));

      const [stRes, itRes, clsRes, optRes, tchRes, stfRes, hrRes, busRes] =
        await Promise.all([
          fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryItemsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchClassesApi().catch(() => ({ data: [] })),
          fetchInventoryOptionsApi().catch(() => ({ data: null })),
          fetchTeachersApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchStaffApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchHostelRoomsApi().catch(() => ({ data: [] })),
          fetchVehiclesApi().catch(() => ({ data: [] })),
        ]);

      setStores(unwrapListResponse(stRes));
      setItems(unwrapListResponse(itRes));

      const classList = Array.isArray(clsRes?.data)
        ? clsRes.data
        : Array.isArray(clsRes?.data?.classes)
        ? clsRes.data.classes
        : Array.isArray(clsRes)
        ? clsRes
        : [];
      setClasses(classList);

      if (optRes?.data) {
        setDbOptions(optRes.data);
      }

      const tchList = Array.isArray(tchRes?.data?.teachers)
        ? tchRes.data.teachers
        : Array.isArray(tchRes?.teachers)
        ? tchRes.teachers
        : unwrapListResponse(tchRes);
      setTeachers(tchList);

      const stf = Array.isArray(stfRes?.data?.staff)
        ? stfRes.data.staff
        : Array.isArray(stfRes?.staff)
        ? stfRes.staff
        : unwrapListResponse(stfRes);
      setStaffList(stf);

      setHostelRooms(unwrapListResponse(hrRes));

      const vList = Array.isArray(busRes?.data?.vehicles)
        ? busRes.data.vehicles
        : Array.isArray(busRes?.vehicles)
        ? busRes.vehicles
        : unwrapListResponse(busRes);
      setBuses(vList);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load stock issuance reference data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleClassChange = async (opt) => {
    const nextClassId = opt ? String(opt.value) : '';
    setSelectedClassId(nextClassId);
    setForm((prev) => ({
      ...prev,
      student_id: '',
      kit_bundle_id: '',
    }));

    const seq = ++classReqSeqRef.current;
    if (!nextClassId) {
      setStudents([]);
      setKits([]);
      setLoadingClassData(false);
      return;
    }

    try {
      setLoadingClassData(true);
      const [stuRes, kitRes] = await Promise.all([
        fetchStudentsApi({ limit: 500, classId: nextClassId, status: 1 }),
        fetchInventoryKitsApi({ limit: 500, status: 1, classId: nextClassId }),
      ]);
      if (seq !== classReqSeqRef.current) return;

      const stuList = Array.isArray(stuRes?.data?.students)
        ? stuRes.data.students
        : Array.isArray(stuRes?.students)
        ? stuRes.students
        : unwrapListResponse(stuRes);
      setStudents(stuList);
      setKits(unwrapListResponse(kitRes));
      setForm((prev) => ({
        ...prev,
        student_id: stuList.length > 0 ? 'ALL' : '',
        kit_bundle_id: '',
      }));
    } catch (err) {
      if (seq !== classReqSeqRef.current) return;
      setStudents([]);
      setKits([]);
      toast.error(getApiErrorMessage(err, 'Failed to load students and academic kits for this class.'));
    } finally {
      if (seq === classReqSeqRef.current) {
        setLoadingClassData(false);
      }
    }
  };

  useEffect(() => {
    loadReferenceData();
    const onBranchChange = () => loadReferenceData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadReferenceData]);

  const storeOptions = useMemo(
    () =>
      stores.map((s) => ({
        value: String(s.id),
        label: s.branch_name ? `${s.store_name} (${s.branch_name})` : s.store_name,
      })),
    [stores]
  );

  const recipientTypeOptions = useMemo(() => {
    const list = (dbOptions.recipientTypes || []).filter((opt) => opt.code !== 'ADMIN_USER');
    if (list.length > 0) {
      return list.map((opt) => ({ value: opt.code, label: opt.label }));
    }
    return FALLBACK_RECIPIENT_TYPES;
  }, [dbOptions.recipientTypes]);

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: `Class ${c.class_name || c.name}`,
      })),
    [classes]
  );

  const studentOptions = useMemo(() => {
    if (students.length === 0) return [];
    return [
      {
        value: 'ALL',
        label: `All Students in Class (${students.length})`,
      },
      ...students.map((st) => ({
        value: String(st.id),
        label: `${st.first_name} ${st.last_name} (${st.admission_number || `#${st.id}`})`,
      })),
    ];
  }, [students]);

  const isIssuingToAllClassStudents =
    form.recipient_type === 'STUDENT' &&
    Boolean(selectedClassId) &&
    students.length > 0 &&
    (!form.student_id || form.student_id === 'ALL');

  const targetStudentCount =
    form.recipient_type === 'STUDENT'
      ? isIssuingToAllClassStudents
        ? students.length
        : form.student_id
        ? 1
        : 0
      : 1;

  const teacherOptions = useMemo(
    () =>
      teachers.map((t) => ({
        value: String(t.id),
        label: `${t.first_name} ${t.last_name}`,
      })),
    [teachers]
  );

  const staffOptions = useMemo(
    () =>
      staffList.map((stf) => ({
        value: String(stf.id),
        label: `${stf.first_name} ${stf.last_name} (${stf.role_name || 'Staff'})`,
      })),
    [staffList]
  );

  const hostelRoomOptions = useMemo(
    () =>
      hostelRooms.map((hr) => ({
        value: String(hr.id),
        label: `Room ${hr.room_number || hr.room_no || hr.id} (${hr.hostel_name || 'Hostel'})`,
      })),
    [hostelRooms]
  );

  const busOptions = useMemo(
    () =>
      buses.map((b) => ({
        value: String(b.id),
        label: b.number_plate || b.name || b.bus_number || `Bus #${b.id}`,
      })),
    [buses]
  );

  const kitOptions = useMemo(
    () =>
      kits.map((k) => ({
        value: String(k.id),
        label: `${k.bundle_name} (${k.bundle_code})`,
      })),
    [kits]
  );

  const itemOptions = useMemo(
    () =>
      items.map((it) => ({
        value: String(it.id),
        label: `${it.item_name} (${it.sku_code}) — Avail: ${Number(it.total_available || 0)}`,
      })),
    [items]
  );

  const selectedKit = useMemo(
    () => kits.find((k) => String(k.id) === String(form.kit_bundle_id)) || null,
    [kits, form.kit_bundle_id]
  );

  const estimatedTotal = useMemo(() => {
    if (selectedKit) {
      if (selectedKit.allocated_total !== undefined && selectedKit.allocated_total !== null) {
        return Number(selectedKit.allocated_total || 0);
      }
      return (selectedKit.items || []).reduce(
        (sum, ki) => sum + Number(ki.quantity || 0) * Number(ki.unit_price_allocated || 0),
        0
      );
    }
    return form.items.reduce(
      (sum, row) => sum + Number(row.issued_qty || 0) * Number(row.unit_selling_price || 0),
      0
    );
  }, [selectedKit, form.items]);

  const handleRecipientTypeChange = (opt) => {
    const nextType = opt ? opt.value : 'STUDENT';
    if (nextType !== 'STUDENT') {
      classReqSeqRef.current += 1;
      setSelectedClassId('');
      setStudents([]);
      setKits([]);
      setLoadingClassData(false);
    }
    setForm((prev) => ({
      ...prev,
      recipient_type: nextType,
      student_id: '',
      teacher_id: '',
      staff_id: '',
      hostel_room_id: '',
      bus_id: '',
      kit_bundle_id: nextType === 'STUDENT' ? prev.kit_bundle_id : '',
      is_chargeable: nextType === 'STUDENT' ? 1 : 0,
    }));
  };

  const handleUpdateLine = (idx, patch) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  };

  const handleAddLine = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyLine()],
    }));
  };

  const handleRemoveLine = (idx) => {
    setForm((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((_, i) => i !== idx),
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    if (!form.store_id) {
      toast.warning('Please select an Issuing Store.');
      return;
    }

    const recipientIdByType = {
      STUDENT: form.student_id,
      TEACHER: form.teacher_id,
      STAFF: form.staff_id,
      HOSTEL_ROOM: form.hostel_room_id,
      TRANSPORT_BUS: form.bus_id,
    };

    if (form.recipient_type === 'STUDENT') {
      if (!selectedClassId) {
        toast.warning('Please select a Class.');
        return;
      }
      if (isIssuingToAllClassStudents && students.length === 0) {
        toast.warning('No active students found in the selected class.');
        return;
      }
      if (!isIssuingToAllClassStudents && !form.student_id) {
        toast.warning('No active students found in the selected class.');
        return;
      }
    } else if (!recipientIdByType[form.recipient_type]) {
      toast.warning('Please select a recipient.');
      return;
    }

    const cleanItems = form.kit_bundle_id
      ? []
      : form.items
          .filter((i) => Number(i.item_id) > 0 && Number(i.issued_qty) > 0)
          .map((i) => ({
            item_id: i.item_id,
            issued_qty: Number(i.issued_qty || 0),
            unit_selling_price: Number(i.unit_selling_price || 0),
            is_returnable: i.is_returnable ? 1 : 0,
          }));

    if (!form.kit_bundle_id && cleanItems.length === 0) {
      toast.warning('Please select an Academic Kit Bundle or add at least one item to issue.');
      return;
    }

    try {
      setSaving(true);
      const studentPayload =
        form.recipient_type === 'STUDENT'
          ? isIssuingToAllClassStudents
            ? {
                class_id: Number(selectedClassId),
                student_id: '',
                student_ids: students.map((st) => Number(st.id)),
              }
            : {
                class_id: Number(selectedClassId),
                student_id: Number(form.student_id),
              }
          : {};

      const res = await createInventoryIssueApi({
        ...form,
        ...studentPayload,
        is_chargeable: form.recipient_type === 'STUDENT' && form.is_chargeable ? 1 : 0,
        kit_bundle_id: form.recipient_type === 'STUDENT' ? form.kit_bundle_id : '',
        items: cleanItems,
        idempotency_key: idempotencyKeyRef.current,
      });

      if (res?.data?.issued_count > 1) {
        toast.success(
          res.data.fee_invoices_count
            ? `Stock issued to ${res.data.issued_count} students & ${res.data.fee_invoices_count} Student Fee Invoices auto-generated!`
            : `Stock issued to ${res.data.issued_count} students.`
        );
      } else {
        toast.success(
          res?.data?.fee_invoice_id
            ? `Stock issued (${res.data.issue_number}) & Student Fee Invoice auto-generated!`
            : `Stock issued (${res?.data?.issue_number || 'Success'}).`
        );
      }
      navigate('/admin/inventory/issuance');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to issue stock.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-0 fw-bold">Issue Stock / Academic Kit</h3>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/issuance')}
          >
            Back to Issuance Ledger
          </Button>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="py-5 text-center text-muted">
            <Spinner animation="border" size="sm" className="me-2" />
            Loading stores, items, kits &amp; recipients...
          </Card.Body>
        </Card>
      ) : (
        <Form onSubmit={handleSubmit}>
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Issuance Header
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="issueStore">
                    <Form.Label className="fw-semibold">
                      Issuing Store <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="issueStore"
                      options={storeOptions}
                      value={findSelectOption(storeOptions, form.store_id)}
                      onChange={(opt) =>
                        setForm((prev) => ({ ...prev, store_id: opt ? opt.value : '' }))
                      }
                      placeholder="Select Issuing Store"
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="issueRecipientType">
                    <Form.Label className="fw-semibold">
                      Recipient Type <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="issueRecipientType"
                      options={recipientTypeOptions}
                      value={findSelectOption(recipientTypeOptions, form.recipient_type)}
                      onChange={handleRecipientTypeChange}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>

                {form.recipient_type === 'STUDENT' ? (
                  <>
                    <Col md={4}>
                      <Form.Group controlId="issueStudentClass">
                        <Form.Label className="fw-semibold">
                          Class <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="issueStudentClass"
                          options={classOptions}
                          value={findSelectOption(classOptions, selectedClassId)}
                          onChange={handleClassChange}
                          placeholder="Select Class"
                          isClearable
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="issueStudent">
                        <Form.Label className="fw-semibold">
                          Target Student (Optional)
                        </Form.Label>
                        <AppSelect
                          id="issueStudent"
                          options={studentOptions}
                          value={findSelectOption(studentOptions, form.student_id)}
                          onChange={(opt) =>
                            setForm((prev) => ({
                              ...prev,
                              student_id: opt ? opt.value : students.length > 0 ? 'ALL' : '',
                            }))
                          }
                          placeholder={
                            selectedClassId
                              ? students.length > 0
                                ? `All Students in Class (${students.length})`
                                : 'No students in this class'
                              : 'Select a Class first'
                          }
                          noOptionsMessage="No students found in this class"
                          isDisabled={!selectedClassId}
                          isLoading={loadingClassData}
                          isClearable
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="issueKitBundle">
                        <Form.Label className="fw-semibold">
                          Academic Kit Bundle (Optional)
                        </Form.Label>
                        <AppSelect
                          id="issueKitBundle"
                          options={kitOptions}
                          value={findSelectOption(kitOptions, form.kit_bundle_id)}
                          onChange={(opt) =>
                            setForm((prev) => ({
                              ...prev,
                              kit_bundle_id: opt ? opt.value : '',
                            }))
                          }
                          placeholder={
                            !selectedClassId
                              ? 'Select a Class first'
                              : kitOptions.length > 0
                              ? 'Leave blank to issue custom items'
                              : 'No kit bundle for this class'
                          }
                          noOptionsMessage="No academic kit bundle found for this class"
                          isDisabled={!selectedClassId}
                          isLoading={loadingClassData}
                          isClearable
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="issueExpectedReturnDate">
                        <Form.Label className="fw-semibold">Expected Return Date</Form.Label>
                        <Form.Control
                          type="date"
                          value={form.expected_return_date}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              expected_return_date: e.target.value,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={8} className="d-flex align-items-end pb-1">
                      <Form.Check
                        type="checkbox"
                        id="issueChargeable"
                        checked={Boolean(form.is_chargeable)}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            is_chargeable: e.target.checked ? 1 : 0,
                          }))
                        }
                        label="Chargeable (Generate Student Fee Invoice)"
                      />
                    </Col>
                  </>
                ) : (
                  <>
                    <Col md={4}>
                      <Form.Group controlId="issueRecipient">
                        {form.recipient_type === 'TEACHER' && (
                          <>
                            <Form.Label className="fw-semibold">
                              Teacher <span className="text-danger">*</span>
                            </Form.Label>
                            <AppSelect
                              id="issueTeacher"
                              options={teacherOptions}
                              value={findSelectOption(teacherOptions, form.teacher_id)}
                              onChange={(opt) =>
                                setForm((prev) => ({ ...prev, teacher_id: opt ? opt.value : '' }))
                              }
                              placeholder="Select Teacher"
                            />
                          </>
                        )}

                        {form.recipient_type === 'STAFF' && (
                          <>
                            <Form.Label className="fw-semibold">
                              Staff Member <span className="text-danger">*</span>
                            </Form.Label>
                            <AppSelect
                              id="issueStaff"
                              options={staffOptions}
                              value={findSelectOption(staffOptions, form.staff_id)}
                              onChange={(opt) =>
                                setForm((prev) => ({ ...prev, staff_id: opt ? opt.value : '' }))
                              }
                              placeholder="Select Staff Member"
                            />
                          </>
                        )}

                        {form.recipient_type === 'HOSTEL_ROOM' && (
                          <>
                            <Form.Label className="fw-semibold">
                              Hostel Room <span className="text-danger">*</span>
                            </Form.Label>
                            <AppSelect
                              id="issueHostelRoom"
                              options={hostelRoomOptions}
                              value={findSelectOption(hostelRoomOptions, form.hostel_room_id)}
                              onChange={(opt) =>
                                setForm((prev) => ({
                                  ...prev,
                                  hostel_room_id: opt ? opt.value : '',
                                }))
                              }
                              placeholder="Select Hostel Room"
                            />
                          </>
                        )}

                        {form.recipient_type === 'TRANSPORT_BUS' && (
                          <>
                            <Form.Label className="fw-semibold">
                              Transport Bus / Vehicle <span className="text-danger">*</span>
                            </Form.Label>
                            <AppSelect
                              id="issueBus"
                              options={busOptions}
                              value={findSelectOption(busOptions, form.bus_id)}
                              onChange={(opt) =>
                                setForm((prev) => ({ ...prev, bus_id: opt ? opt.value : '' }))
                              }
                              placeholder="Select Transport Bus"
                            />
                          </>
                        )}
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="issueExpectedReturnDate">
                        <Form.Label className="fw-semibold">Expected Return Date</Form.Label>
                        <Form.Control
                          type="date"
                          value={form.expected_return_date}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              expected_return_date: e.target.value,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>
                  </>
                )}

                <Col xs={12}>
                  <Form.Group controlId="issueRemarks">
                    <Form.Label className="fw-semibold">Remarks</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      placeholder="Purpose of issuance, handover notes, or custody details..."
                      value={form.remarks}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, remarks: e.target.value }))
                      }
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          {selectedKit ? (
            <Card className="shadow-sm mb-3">
              <Card.Body>
                <Alert variant="info" className="mb-0">
                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div>
                      <div className="fw-bold">
                        Selected Academic Kit: {selectedKit.bundle_name} (
                        {selectedKit.bundle_code})
                      </div>
                      <div className="small mt-1">
                        All component items configured in this kit will be deducted automatically
                        from the selected store.
                        {Array.isArray(selectedKit.items) && selectedKit.items.length > 0 && (
                          <div className="mt-1">
                            {selectedKit.items.map((ki, i) => (
                              <Badge bg="light" text="dark" className="border me-1 mb-1" key={i}>
                                {ki.item_name || `Item #${ki.item_id}`} &times;{' '}
                                {Number(ki.qty_per_kit || ki.quantity || 1)}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="small text-muted">
                        {targetStudentCount > 1
                          ? `Allocated Total (${targetStudentCount} Students)`
                          : 'Allocated Items Total'}
                      </div>
                      <div className="fw-bold fs-5">
                        ₹
                        {(estimatedTotal * Math.max(1, targetStudentCount)).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                      {targetStudentCount > 1 && (
                        <div className="small text-muted">
                          ₹
                          {estimatedTotal.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          / student
                        </div>
                      )}
                    </div>
                  </div>
                </Alert>
              </Card.Body>
            </Card>
          ) : (
            <Card className="shadow-sm mb-3">
              <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Custom Items to Issue
                </Card.Title>
                <Button
                  type="button"
                  variant="outline-primary"
                  onClick={handleAddLine}
                >
                  Add Line
                </Button>
              </Card.Header>
              <Card.Body className="p-0">
                <Table bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th style={{ minWidth: '280px' }}>
                        Catalog Item <span className="text-danger">*</span>
                      </th>
                      <th style={{ minWidth: '110px' }}>
                        Issued Qty <span className="text-danger">*</span>
                      </th>
                      <th style={{ minWidth: '145px' }}>Unit Selling Price (₹)</th>
                      <th className="text-center" style={{ minWidth: '115px' }}>
                        Returnable
                      </th>
                      <th className="text-end" style={{ minWidth: '120px' }}>
                        Line Total
                      </th>
                      <th className="text-center" style={{ width: '48px' }}>
                        &nbsp;
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.items.map((row, idx) => {
                      const lineTotal =
                        Number(row.issued_qty || 0) * Number(row.unit_selling_price || 0);
                      return (
                        <tr key={idx}>
                          <td>
                            <AppSelect
                              options={itemOptions}
                              value={findSelectOption(itemOptions, row.item_id)}
                              onChange={(opt) => {
                                const val = opt ? opt.value : '';
                                const sel = items.find((it) => String(it.id) === String(val));
                                handleUpdateLine(idx, {
                                  item_id: val,
                                  ...(sel
                                    ? {
                                        unit_selling_price: Number(
                                          sel.student_selling_price || 0
                                        ),
                                        is_returnable:
                                          Number(sel.is_returnable_default) === 1 ||
                                          sel.item_type_code === 'RETURNABLE' ||
                                          sel.item_type === 'RETURNABLE_ASSET'
                                            ? 1
                                            : 0,
                                      }
                                    : {}),
                                });
                              }}
                              placeholder="Select Catalog Item"
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="1"
                              step="0.01"
                              value={row.issued_qty}
                              onChange={(e) =>
                                handleUpdateLine(idx, { issued_qty: e.target.value })
                              }
                              required
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.unit_selling_price}
                              onChange={(e) =>
                                handleUpdateLine(idx, {
                                  unit_selling_price: e.target.value,
                                })
                              }
                            />
                          </td>
                          <td className="text-center">
                            <Form.Check
                              type="checkbox"
                              id={`issueReturnable-${idx}`}
                              className="d-inline-block"
                              checked={Boolean(row.is_returnable)}
                              onChange={(e) =>
                                handleUpdateLine(idx, {
                                  is_returnable: e.target.checked ? 1 : 0,
                                })
                              }
                              label="Returnable"
                            />
                          </td>
                          <td className="text-end fw-semibold text-dark">
                            ₹
                            {lineTotal.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="text-center">
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              disabled={form.items.length <= 1}
                              onClick={() => handleRemoveLine(idx)}
                              title="Remove Line"
                            >
                              &times;
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="table-light">
                    <tr>
                      <td colSpan={4} className="text-end fw-bold">
                        {form.recipient_type === 'STUDENT' && form.is_chargeable
                          ? 'Estimated Billable Amount:'
                          : 'Total Value:'}
                      </td>
                      <td className="text-end fw-bold text-primary fs-6">
                        ₹
                        {estimatedTotal.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </Table>
              </Card.Body>
            </Card>
          )}

          <Card className="shadow-sm">
            <Card.Body className="d-flex justify-content-between align-items-center flex-wrap gap-2">
              <span className="small text-muted">
                {form.recipient_type === 'STUDENT' && form.is_chargeable ? (
                  <>
                    A linked Student Fee Invoice
                    will be auto-generated on save.
                  </>
                ) : (
                  <>
                    Stock will be deducted immediately from the selected store.
                  </>
                )}
              </span>
              <Stack direction="horizontal" gap={2}>
                <Button
                  type="button"
                  variant="outline-secondary"
                  disabled={saving}
                  onClick={() => navigate('/admin/inventory/issuance')}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Issuing Stock...
                    </>
                  ) : (
                    <>
                      Complete Issuance
                    </>
                  )}
                </Button>
              </Stack>
            </Card.Body>
          </Card>
        </Form>
      )}
    </div>
  );
};

export default InventoryIssueForm;
