import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  ListGroup,
  Row,
  Spinner,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchInventoryIssuesApi,
  createInventoryIssueApi,
  fetchInventoryReturnsApi,
  processInventoryReturnApi,
  checkInventoryNoDuesApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventoryKitsApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';
import { fetchStudentsApi } from '../../../api/adminStudent.api';
import { fetchTeachersApi } from '../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';
import { fetchHostelRoomsApi } from '../../../api/adminHostel.api';
import { fetchVehiclesApi } from '../../../api/adminTransport.api';

const findOption = (options, value) =>
  value !== '' && value !== null && value !== undefined
    ? options.find((opt) => String(opt.value) === String(value)) || null
    : null;

const InventoryIssuanceAndReturns = () => {
  const location = useLocation();
  const resolveTab = (path) => {
    if (path.includes('/returns')) return 'returns';
    return 'issuance';
  };

  const [activeTab, setActiveTab] = useState(() => resolveTab(location.pathname));
  const [loading, setLoading] = useState(false);

  const [issues, setIssues] = useState([]);
  const [returns, setReturns] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [kits, setKits] = useState([]);

  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [hostelRooms, setHostelRooms] = useState([]);
  const [buses, setBuses] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    recipientTypes: [],
    returnDispositions: [],
  });

  const [issueForm, setIssueForm] = useState({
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
    items: [{ item_id: '', issued_qty: 1, unit_selling_price: 0, is_returnable: 0 }],
  });

  const [returnForm, setReturnForm] = useState({
    issue_item_id: '',
    return_to_store_id: '',
    returned_qty: 1,
    return_disposition: 'GOOD_RESTOCK',
    penalty_amount: 0,
    remarks: '',
  });

  const [noDuesQuery, setNoDuesQuery] = useState({
    recipient_type: 'STUDENT',
    recipient_id: '',
  });
  const [noDuesResult, setNoDuesResult] = useState(null);

  useEffect(() => {
    setActiveTab(resolveTab(location.pathname));
  }, [location.pathname]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [issRes, retRes, stRes, itRes, kitRes, stuRes, tchRes, stfRes, hrRes, busRes, optRes] =
        await Promise.all([
          fetchInventoryIssuesApi().catch(() => ({ data: [] })),
          fetchInventoryReturnsApi().catch(() => ({ data: [] })),
          fetchInventoryStoresApi().catch(() => ({ data: [] })),
          fetchInventoryItemsApi().catch(() => ({ data: [] })),
          fetchInventoryKitsApi().catch(() => ({ data: [] })),
          fetchStudentsApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchTeachersApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchStaffApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchHostelRoomsApi().catch(() => ({ data: [] })),
          fetchVehiclesApi().catch(() => ({ data: [] })),
          fetchInventoryOptionsApi().catch(() => ({ data: null })),
        ]);

      if (optRes?.data) {
        setDbOptions(optRes.data);
      }

      setIssues(Array.isArray(issRes?.data) ? issRes.data : []);
      setReturns(Array.isArray(retRes?.data) ? retRes.data : []);
      setStores(Array.isArray(stRes?.data) ? stRes.data : []);
      setItems(Array.isArray(itRes?.data) ? itRes.data : []);
      setKits(Array.isArray(kitRes?.data) ? kitRes.data : []);

      const stuList = Array.isArray(stuRes?.data?.students)
        ? stuRes.data.students
        : Array.isArray(stuRes?.students)
        ? stuRes.students
        : Array.isArray(stuRes?.data)
        ? stuRes.data
        : [];
      setStudents(stuList);

      const tchList = Array.isArray(tchRes?.data?.teachers)
        ? tchRes.data.teachers
        : Array.isArray(tchRes?.teachers)
        ? tchRes.teachers
        : Array.isArray(tchRes?.data)
        ? tchRes.data
        : [];
      setTeachers(tchList);

      const stf = Array.isArray(stfRes?.data?.staff)
        ? stfRes.data.staff
        : Array.isArray(stfRes?.staff)
        ? stfRes.staff
        : Array.isArray(stfRes?.data)
        ? stfRes.data
        : [];
      setStaffList(stf);

      setHostelRooms(Array.isArray(hrRes?.data) ? hrRes.data : []);
      const vList = Array.isArray(busRes?.data?.vehicles)
        ? busRes.data.vehicles
        : Array.isArray(busRes?.vehicles)
        ? busRes.vehicles
        : Array.isArray(busRes?.data)
        ? busRes.data
        : [];
      setBuses(vList);
    } catch (err) {
      toast.error('Failed to load issuance & return data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  const handleCreateIssue = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = issueForm.kit_bundle_id
        ? []
        : issueForm.items.filter((i) => Number(i.item_id) > 0);
      const res = await createInventoryIssueApi({
        ...issueForm,
        items: cleanItems,
      });
      toast.success(
        res?.data?.fee_invoice_id
          ? `Stock issued (${res.data.issue_number}) & Student Fee Invoice auto-generated!`
          : `Stock issued (${res?.data?.issue_number || 'Success'}).`
      );
      setIssueForm({
        ...issueForm,
        kit_bundle_id: '',
        remarks: '',
        items: [{ item_id: '', issued_qty: 1, unit_selling_price: 0, is_returnable: 0 }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to issue stock.');
    }
  };

  const handleProcessReturn = async (e) => {
    e.preventDefault();
    try {
      const res = await processInventoryReturnApi(returnForm);
      toast.success(
        res?.data?.damage_fee_invoice_id
          ? 'Return processed & damage penalty Fee Invoice generated!'
          : 'Return processed and stock updated.'
      );
      setReturnForm({
        issue_item_id: '',
        return_to_store_id: '',
        returned_qty: 1,
        return_disposition: 'GOOD_RESTOCK',
        penalty_amount: 0,
        remarks: '',
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to process return.');
    }
  };

  const handleCheckNoDues = async (e) => {
    e.preventDefault();
    if (!noDuesQuery.recipient_id) {
      toast.warning('Please select a student, teacher, or staff member.');
      return;
    }
    try {
      const res = await checkInventoryNoDuesApi(noDuesQuery);
      setNoDuesResult(res?.data || null);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to check No-Dues status.');
    }
  };

  // Flatten returnable unreturned items across all active issues
  const returnableIssueItems = useMemo(() => {
    const list = [];
    issues.forEach((iss) => {
      if (iss.issue_status === 'CANCELLED') return;
      (iss.items || []).forEach((ii) => {
        const rem =
          Number(ii.issued_qty || 0) -
          Number(ii.returned_qty || 0) -
          Number(ii.written_off_qty || 0);
        if (rem > 0) {
          list.push({
            ...ii,
            issue_number: iss.issue_number,
            recipient_name: iss.recipient_name,
            store_id: iss.store_id,
            pending_qty: rem,
          });
        }
      });
    });
    return list;
  }, [issues]);

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const studentOptions = useMemo(
    () =>
      students.map((st) => ({
        value: String(st.id),
        label: `${st.first_name} ${st.last_name} (${st.admission_number || `#${st.id}`})`,
      })),
    [students]
  );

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
        label: `${k.bundle_name} (${k.bundle_code}) - ₹${Number(
          k.bundle_selling_price || 0
        ).toLocaleString('en-IN')}`,
      })),
    [kits]
  );

  const itemOptions = useMemo(
    () =>
      items.map((it) => ({
        value: String(it.id),
        label: `${it.item_name} (Avail: ${Number(it.total_available || 0)})`,
      })),
    [items]
  );

  const returnableIssueItemOptions = useMemo(
    () =>
      returnableIssueItems.map((ri) => ({
        value: String(ri.id),
        label: `${ri.issue_number} - ${ri.recipient_name}: ${ri.item_name} (Pending: ${ri.pending_qty})`,
      })),
    [returnableIssueItems]
  );

  const noDuesPersonOptions = useMemo(() => {
    if (noDuesQuery.recipient_type === 'STUDENT') return studentOptions;
    if (noDuesQuery.recipient_type === 'TEACHER') return teacherOptions;
    if (noDuesQuery.recipient_type === 'STAFF') return staffOptions;
    return [];
  }, [noDuesQuery.recipient_type, studentOptions, teacherOptions, staffOptions]);

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">
            Stock Issuance, Kit Distribution, Returns &amp; No-Dues Clearance
          </h3>
          <p className="text-muted small mb-0">
            Issue items or Academic Kits to Students, Faculty, Staff, Hostel Rooms &amp; Buses with
            automatic Fee Billing
          </p>
        </Col>
        <Col xs="auto">
          <Button variant="outline-primary" size="sm" onClick={loadData} disabled={loading}>
            {loading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      <Tabs
        id="inventory-issuance-returns-tabs"
        activeKey={activeTab}
        onSelect={(key) => key && setActiveTab(key)}
        className="mb-3"
      >
        {/* TAB 1: ISSUANCE */}
        <Tab
          eventKey="issuance"
          title={
            <>
              <i className="ti ti-arrows-right-left me-1"></i>
              Stock &amp; Kit Issuance ({issues.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={5}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Issue Stock or Academic Kit Bundle
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreateIssue}>
                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="issueSourceStore">
                          <Form.Label className="small fw-semibold">
                            Source Store <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="issueSourceStore"
                            size="sm"
                            options={storeOptions}
                            value={findOption(storeOptions, issueForm.store_id)}
                            onChange={(opt) =>
                              setIssueForm({ ...issueForm, store_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Store"
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="issueRecipientType">
                          <Form.Label className="small fw-semibold">
                            Recipient Type <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Select
                            size="sm"
                            value={issueForm.recipient_type}
                            onChange={(e) =>
                              setIssueForm({
                                ...issueForm,
                                recipient_type: e.target.value,
                                is_chargeable: e.target.value === 'STUDENT' ? 1 : 0,
                              })
                            }
                          >
                            {(dbOptions.recipientTypes || [])
                              .filter((opt) => opt.code !== 'ADMIN_USER')
                              .map((opt) => (
                                <option key={opt.code} value={opt.code}>
                                  {opt.label}
                                </option>
                              ))}
                          </Form.Select>
                        </Form.Group>
                      </Col>
                    </Row>

                    {/* Exclusive-Arc Recipient Picker */}
                    <Form.Group className="mb-2" controlId="issueRecipientSelect">
                      {issueForm.recipient_type === 'STUDENT' && (
                        <>
                          <Form.Label className="small fw-semibold">
                            Select Student <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="issueStudentSelect"
                            size="sm"
                            options={studentOptions}
                            value={findOption(studentOptions, issueForm.student_id)}
                            onChange={(opt) =>
                              setIssueForm({ ...issueForm, student_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Student"
                            required
                          />
                        </>
                      )}

                      {issueForm.recipient_type === 'TEACHER' && (
                        <>
                          <Form.Label className="small fw-semibold">
                            Select Teacher <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="issueTeacherSelect"
                            size="sm"
                            options={teacherOptions}
                            value={findOption(teacherOptions, issueForm.teacher_id)}
                            onChange={(opt) =>
                              setIssueForm({ ...issueForm, teacher_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Teacher"
                            required
                          />
                        </>
                      )}

                      {issueForm.recipient_type === 'STAFF' && (
                        <>
                          <Form.Label className="small fw-semibold">
                            Select Staff Member <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="issueStaffSelect"
                            size="sm"
                            options={staffOptions}
                            value={findOption(staffOptions, issueForm.staff_id)}
                            onChange={(opt) =>
                              setIssueForm({ ...issueForm, staff_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Staff"
                            required
                          />
                        </>
                      )}

                      {issueForm.recipient_type === 'HOSTEL_ROOM' && (
                        <>
                          <Form.Label className="small fw-semibold">
                            Select Hostel Room <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="issueHostelRoomSelect"
                            size="sm"
                            options={hostelRoomOptions}
                            value={findOption(hostelRoomOptions, issueForm.hostel_room_id)}
                            onChange={(opt) =>
                              setIssueForm({ ...issueForm, hostel_room_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Hostel Room"
                            required
                          />
                        </>
                      )}

                      {issueForm.recipient_type === 'TRANSPORT_BUS' && (
                        <>
                          <Form.Label className="small fw-semibold">
                            Select Transport Vehicle <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="issueBusSelect"
                            size="sm"
                            options={busOptions}
                            value={findOption(busOptions, issueForm.bus_id)}
                            onChange={(opt) =>
                              setIssueForm({ ...issueForm, bus_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Bus / Vehicle"
                            required
                          />
                        </>
                      )}
                    </Form.Group>

                    {issueForm.recipient_type === 'STUDENT' && (
                      <Form.Group className="mb-2" controlId="issueKitBundle">
                        <Form.Label className="small fw-semibold">
                          One-Click Academic Kit Bundle (Optional)
                        </Form.Label>
                        <AppSelect
                          id="issueKitBundle"
                          size="sm"
                          options={kitOptions}
                          value={findOption(kitOptions, issueForm.kit_bundle_id)}
                          onChange={(opt) =>
                            setIssueForm({ ...issueForm, kit_bundle_id: opt ? opt.value : '' })
                          }
                          placeholder="Custom Individual Items"
                          isClearable
                        />
                      </Form.Group>
                    )}

                    {!issueForm.kit_bundle_id && (
                      <div className="border-top pt-2 mb-2">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <span className="small fw-bold">Items to Issue</span>
                          <Button
                            type="button"
                            variant="outline-primary"
                            size="sm"
                            onClick={() =>
                              setIssueForm({
                                ...issueForm,
                                items: [
                                  ...issueForm.items,
                                  {
                                    item_id: '',
                                    issued_qty: 1,
                                    unit_selling_price: 0,
                                    is_returnable: 0,
                                  },
                                ],
                              })
                            }
                          >
                            + Add Line
                          </Button>
                        </div>
                        {issueForm.items.map((row, idx) => (
                          <Row className="g-1 mb-2 align-items-center" key={idx}>
                            <Col xs={6}>
                              <AppSelect
                                size="sm"
                                options={itemOptions}
                                value={findOption(itemOptions, row.item_id)}
                                onChange={(opt) => {
                                  const val = opt ? opt.value : '';
                                  const sel = items.find((it) => Number(it.id) === Number(val));
                                  const next = [...issueForm.items];
                                  next[idx] = {
                                    ...next[idx],
                                    item_id: val,
                                    ...(sel
                                      ? {
                                          unit_selling_price: sel.student_selling_price || 0,
                                          is_returnable:
                                            sel.item_type === 'RETURNABLE_ASSET' ? 1 : 0,
                                        }
                                      : {}),
                                  };
                                  setIssueForm({ ...issueForm, items: next });
                                }}
                                placeholder="Select Item"
                                required
                              />
                            </Col>
                            <Col xs={3}>
                              <Form.Control
                                type="number"
                                size="sm"
                                min="1"
                                placeholder="Qty"
                                value={row.issued_qty}
                                onChange={(e) => {
                                  const next = [...issueForm.items];
                                  next[idx] = { ...next[idx], issued_qty: e.target.value };
                                  setIssueForm({ ...issueForm, items: next });
                                }}
                                required
                              />
                            </Col>
                            <Col xs={3}>
                              <Form.Control
                                type="number"
                                size="sm"
                                step="0.01"
                                placeholder="Price ₹"
                                value={row.unit_selling_price}
                                onChange={(e) => {
                                  const next = [...issueForm.items];
                                  next[idx] = { ...next[idx], unit_selling_price: e.target.value };
                                  setIssueForm({ ...issueForm, items: next });
                                }}
                              />
                            </Col>
                          </Row>
                        ))}
                      </div>
                    )}

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="issueExpectedReturnDate">
                          <Form.Label className="small fw-semibold">
                            Expected Return Date (If Returnable)
                          </Form.Label>
                          <Form.Control
                            type="date"
                            size="sm"
                            value={issueForm.expected_return_date}
                            onChange={(e) =>
                              setIssueForm({ ...issueForm, expected_return_date: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      {issueForm.recipient_type === 'STUDENT' && (
                        <Col xs={6} className="d-flex align-items-end pb-1">
                          <Form.Check
                            type="checkbox"
                            id="chkChargeStudent"
                            checked={Boolean(issueForm.is_chargeable)}
                            onChange={(e) =>
                              setIssueForm({
                                ...issueForm,
                                is_chargeable: e.target.checked ? 1 : 0,
                              })
                            }
                            label={
                              <span className="small fw-semibold">
                                Bill to Student Fee Invoice
                              </span>
                            }
                          />
                        </Col>
                      )}
                    </Row>

                    <Button type="submit" variant="primary" size="sm" className="w-100 mt-2">
                      Complete Issuance
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={7}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Stock Issuance &amp; Custody Ledger
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Issue No</th>
                        <th>Recipient</th>
                        <th>Items / Kit</th>
                        <th>Linked Fee Invoice</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {issues.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-4 text-muted">
                            No stock issuances recorded yet.
                          </td>
                        </tr>
                      ) : (
                        issues.map((iss) => (
                          <tr key={iss.id}>
                            <td className="fw-bold text-primary">{iss.issue_number}</td>
                            <td>
                              <span className="fw-bold text-dark d-block">
                                {iss.recipient_name}
                              </span>
                              <Badge bg="light" text="dark" className="border">
                                {iss.recipient_type}
                              </Badge>
                            </td>
                            <td className="small">
                              {iss.bundle_name && (
                                <Badge bg="info" text="dark" className="d-inline-block mb-1">
                                  Kit: {iss.bundle_name}
                                </Badge>
                              )}
                              <div>
                                {(iss.items || [])
                                  .map(
                                    (ii) =>
                                      `${ii.item_name} (${Number(ii.issued_qty)})${
                                        ii.asset_tag_code ? ` [${ii.asset_tag_code}]` : ''
                                      }`
                                  )
                                  .join(', ')}
                              </div>
                            </td>
                            <td>
                              {iss.fee_invoice_no ? (
                                <div>
                                  <span className="fw-semibold text-success d-block small">
                                    {iss.fee_invoice_no}
                                  </span>
                                  <span className="small text-muted">
                                    ₹{Number(iss.total_billable_amount || 0).toLocaleString('en-IN')}{' '}
                                    ({iss.fee_invoice_status})
                                  </span>
                                </div>
                              ) : (
                                <span className="text-muted small">Non-Chargeable</span>
                              )}
                            </td>
                            <td>
                              <Badge
                                bg={
                                  iss.issue_status === 'CLOSED_RETURNED'
                                    ? 'success'
                                    : iss.issue_status === 'OVERDUE'
                                    ? 'danger'
                                    : 'primary'
                                }
                              >
                                {iss.issue_status}
                              </Badge>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 2: RETURNS & DAMAGE PENALTIES */}
        <Tab
          eventKey="returns"
          title={
            <>
              <i className="ti ti-arrow-back-up me-1"></i>
              Returns &amp; Damage Penalties ({returns.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Inspect &amp; Process Return
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleProcessReturn}>
                    <Form.Group className="mb-2" controlId="returnIssueItem">
                      <Form.Label className="small fw-semibold">
                        Select Issued Item <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="returnIssueItem"
                        size="sm"
                        options={returnableIssueItemOptions}
                        value={findOption(returnableIssueItemOptions, returnForm.issue_item_id)}
                        onChange={(opt) => {
                          const val = opt ? opt.value : '';
                          const sel = returnableIssueItems.find(
                            (ri) => Number(ri.id) === Number(val)
                          );
                          setReturnForm({
                            ...returnForm,
                            issue_item_id: val,
                            return_to_store_id: sel ? sel.store_id : '',
                            returned_qty: sel ? sel.pending_qty : 1,
                          });
                        }}
                        placeholder="Select Issued Line Item"
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="returnStore">
                      <Form.Label className="small fw-semibold">
                        Return to Store <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="returnStore"
                        size="sm"
                        options={storeOptions}
                        value={findOption(storeOptions, returnForm.return_to_store_id)}
                        onChange={(opt) =>
                          setReturnForm({
                            ...returnForm,
                            return_to_store_id: opt ? opt.value : '',
                          })
                        }
                        placeholder="Select Store"
                        required
                      />
                    </Form.Group>

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="returnedQty">
                          <Form.Label className="small fw-semibold">
                            Returned Qty <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            min="0.01"
                            step="0.01"
                            value={returnForm.returned_qty}
                            onChange={(e) =>
                              setReturnForm({ ...returnForm, returned_qty: e.target.value })
                            }
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="returnDisposition">
                          <Form.Label className="small fw-semibold">
                            Inspection Disposition
                          </Form.Label>
                          <Form.Select
                            size="sm"
                            value={returnForm.return_disposition}
                            onChange={(e) =>
                              setReturnForm({ ...returnForm, return_disposition: e.target.value })
                            }
                          >
                            {(dbOptions.returnDispositions || []).map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </Form.Select>
                        </Form.Group>
                      </Col>
                    </Row>

                    <Form.Group className="mb-3" controlId="returnPenalty">
                      <Form.Label className="small fw-semibold">
                        Damage / Loss Penalty Fine (₹) (Auto-bills Student)
                      </Form.Label>
                      <Form.Control
                        type="number"
                        size="sm"
                        min="0"
                        step="0.01"
                        value={returnForm.penalty_amount}
                        onChange={(e) =>
                          setReturnForm({ ...returnForm, penalty_amount: e.target.value })
                        }
                      />
                    </Form.Group>

                    <Button type="submit" variant="primary" size="sm" className="w-100">
                      Process Return
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Processed Returns &amp; Penalty Invoices
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Return No</th>
                        <th>Issue Ref</th>
                        <th>Item</th>
                        <th>Disposition</th>
                        <th className="text-end">Qty</th>
                        <th className="text-end">Penalty Fine</th>
                      </tr>
                    </thead>
                    <tbody>
                      {returns.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-4 text-muted">
                            No returns processed yet.
                          </td>
                        </tr>
                      ) : (
                        returns.map((r) => (
                          <tr key={r.id}>
                            <td className="fw-bold text-primary">{r.return_number}</td>
                            <td>{r.issue_number}</td>
                            <td>
                              {r.item_name}
                              {r.asset_tag_code ? ` [${r.asset_tag_code}]` : ''}
                            </td>
                            <td>
                              <Badge
                                bg={
                                  r.return_disposition === 'GOOD_RESTOCK' ? 'success' : 'danger'
                                }
                              >
                                {r.return_disposition}
                              </Badge>
                            </td>
                            <td className="text-end fw-bold">{Number(r.returned_qty)}</td>
                            <td className="text-end">
                              {Number(r.penalty_amount) > 0 ? (
                                <span className="text-danger fw-bold">
                                  ₹{Number(r.penalty_amount).toLocaleString('en-IN')}
                                  {r.damage_fee_invoice_no ? ` (${r.damage_fee_invoice_no})` : ''}
                                </span>
                              ) : (
                                '-'
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 3: NO-DUES CLEARANCE CHECK */}
        <Tab
          eventKey="nodues"
          title={
            <>
              <i className="ti ti-shield-check me-1"></i>
              TC &amp; Exit No-Dues Clearance Check
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Verify TC / Relieving No-Dues
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCheckNoDues}>
                    <Form.Group className="mb-2" controlId="noDuesCategory">
                      <Form.Label className="small fw-semibold">Recipient Category</Form.Label>
                      <Form.Select
                        size="sm"
                        value={noDuesQuery.recipient_type}
                        onChange={(e) => {
                          setNoDuesQuery({ recipient_type: e.target.value, recipient_id: '' });
                          setNoDuesResult(null);
                        }}
                      >
                        {(dbOptions.recipientTypes || [])
                          .filter((opt) => ['STUDENT', 'TEACHER', 'STAFF'].includes(opt.code))
                          .map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                      </Form.Select>
                    </Form.Group>

                    <Form.Group className="mb-3" controlId="noDuesPerson">
                      <Form.Label className="small fw-semibold">
                        Select Person <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="noDuesPerson"
                        size="sm"
                        options={noDuesPersonOptions}
                        value={findOption(noDuesPersonOptions, noDuesQuery.recipient_id)}
                        onChange={(opt) =>
                          setNoDuesQuery({ ...noDuesQuery, recipient_id: opt ? opt.value : '' })
                        }
                        placeholder="Select..."
                        required
                      />
                    </Form.Group>

                    <Button type="submit" variant="primary" size="sm" className="w-100">
                      Check Inventory No-Dues Clearance
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              {noDuesResult && (
                <Card className="shadow-sm">
                  <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      No-Dues Clearance Result
                    </Card.Title>
                    <Badge
                      bg={noDuesResult.isCleared ? 'success' : 'danger'}
                      style={{ fontSize: '0.8125rem' }}
                    >
                      {noDuesResult.isCleared
                        ? 'CLEARED - NO INVENTORY DUES'
                        : 'HOLD - PENDING ASSETS / DUES'}
                    </Badge>
                  </Card.Header>
                  <Card.Body>
                    {noDuesResult.isCleared ? (
                      <Alert variant="success" className="mb-0">
                        <i className="ti ti-circle-check me-2"></i>
                        All returnable assets have been returned and all inventory fee invoices are
                        settled. Eligible for Transfer Certificate / Relieving Letter.
                      </Alert>
                    ) : (
                      <>
                        {noDuesResult.unreturnedItems?.length > 0 && (
                          <div className="mb-3">
                            <h6 className="fw-bold text-danger small text-uppercase">
                              Unreturned Custody Assets ({noDuesResult.unreturnedAssetsCount})
                            </h6>
                            <ListGroup variant="flush" className="border rounded">
                              {noDuesResult.unreturnedItems.map((ui) => (
                                <ListGroup.Item
                                  className="d-flex justify-content-between align-items-center small"
                                  key={ui.issue_item_id}
                                >
                                  <span>
                                    <strong>{ui.item_name}</strong> ({ui.issue_number})
                                    {ui.asset_tag_code ? ` • Asset Tag: ${ui.asset_tag_code}` : ''}
                                  </span>
                                  <Badge bg="danger">
                                    Pending Qty: {Number(ui.pending_return_qty)}
                                  </Badge>
                                </ListGroup.Item>
                              ))}
                            </ListGroup>
                          </div>
                        )}

                        {noDuesResult.unpaidInventoryInvoices?.length > 0 && (
                          <div>
                            <h6 className="fw-bold text-danger small text-uppercase">
                              Unpaid Kit / Fine Invoices ({noDuesResult.unpaidInventoryInvoicesCount}
                              )
                            </h6>
                            <ListGroup variant="flush" className="border rounded">
                              {noDuesResult.unpaidInventoryInvoices.map((inv) => (
                                <ListGroup.Item
                                  className="d-flex justify-content-between align-items-center small"
                                  key={inv.id}
                                >
                                  <span>
                                    <strong>{inv.invoice_no}</strong>: {inv.title}
                                  </span>
                                  <Badge bg="warning" text="dark">
                                    Due: ₹{Number(inv.due_amount).toLocaleString('en-IN')}
                                  </Badge>
                                </ListGroup.Item>
                              ))}
                            </ListGroup>
                          </div>
                        )}
                      </>
                    )}
                  </Card.Body>
                </Card>
              )}
            </Col>
          </Row>
        </Tab>
      </Tabs>
    </div>
  );
};

export default InventoryIssuanceAndReturns;
