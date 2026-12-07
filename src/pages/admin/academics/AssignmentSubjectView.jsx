import React, { useEffect, useState, useMemo } from 'react';
import { confirmAction } from '../../../utils/confirmModal';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  fetchClassByIdApi,
  fetchClassesApi,
  fetchSectionsApi,
  fetchSubjectsApi,
  fetchAssignmentsApi,
  fetchAssignmentTypesApi,
  createAssignmentApi,
  deleteAssignmentApi,
} from '../../../api/adminAcademic.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';

const AssignmentSubjectView = () => {
  const { classId: rawClassId, sectionId: rawSectionId } = useParams();
  const classId = decodeParam(rawClassId);
  const sectionId = decodeParam(rawSectionId);

  const [classInfo, setClassInfo] = useState(null);
  const [sectionInfo, setSectionInfo] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [assignmentTypes, setAssignmentTypes] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    assignment_type_id: '',
    title: '',
    assigned_date: new Date().toISOString().split('T')[0],
    due_date: '',
  });

  useEffect(() => {
    loadData();
  }, [rawClassId, rawSectionId]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [clsRes, secRes, subRes, asgRes, typRes] = await Promise.all([
        fetchClassByIdApi(classId).catch(() => null),
        fetchSectionsApi(classId).catch(() => ({ data: [] })),
        fetchSubjectsApi({ classId }).catch(() => ({ data: [] })),
        fetchAssignmentsApi({ class_id: classId, section_id: sectionId }).catch(() => ({ data: [] })),
        fetchAssignmentTypesApi().catch(() => ({ data: [] })),
      ]);

      let clsData = clsRes?.data || clsRes;
      if (!clsData) {
        const allClasses = await fetchClassesApi();
        const list = Array.isArray(allClasses?.data) ? allClasses.data : Array.isArray(allClasses) ? allClasses : [];
        clsData = list.find((c) => String(c.id) === String(classId));
      }
      setClassInfo(clsData);

      const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
      let currentSec = secList.find((s) => String(s.id) === String(sectionId));
      if (!currentSec) {
        const allSec = await fetchSectionsApi().catch(() => ({ data: [] }));
        const allSecList = Array.isArray(allSec?.data) ? allSec.data : Array.isArray(allSec) ? allSec : [];
        currentSec = allSecList.find((s) => String(s.id) === String(sectionId));
      }
      setSectionInfo(currentSec);

      let subList = Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : [];
      if (subList.length === 0) {
        const allSubs = await fetchSubjectsApi().catch(() => ({ data: [] }));
        const allSubList = Array.isArray(allSubs?.data) ? allSubs.data : Array.isArray(allSubs) ? allSubs : [];
        subList = allSubList;
      }
      const classSubjects = subList.filter(
        (s) => String(s.class_id) === String(classId) && s.status !== 4
      );
      setSubjects(classSubjects.length > 0 ? classSubjects : subList.filter((s) => s.status !== 4));

      const asgList = Array.isArray(asgRes?.data)
        ? asgRes.data
        : Array.isArray(asgRes?.data?.assignments)
        ? asgRes.data.assignments
        : Array.isArray(asgRes)
        ? asgRes
        : [];
      setAssignments(asgList);

      const typesList = Array.isArray(typRes?.data?.assignment_types)
        ? typRes.data.assignment_types
        : Array.isArray(typRes?.data)
        ? typRes.data
        : Array.isArray(typRes)
        ? typRes
        : [];
      setAssignmentTypes(typesList);
    } catch (err) {
      toast.error('Failed to load assignment subjects.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAddModal = (subject) => {
    setSelectedSubject(subject);
    setFormData({
      assignment_type_id: assignmentTypes[0]?.id ? String(assignmentTypes[0].id) : '',
      title: '',
      assigned_date: new Date().toISOString().split('T')[0],
      due_date: '',
    });
    setShowAddModal(true);
  };

  const handleOpenViewModal = (subject) => {
    setSelectedSubject(subject);
    setShowViewModal(true);
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      return toast.warning('Please enter the assignment title.');
    }
    if (!formData.due_date) {
      return toast.warning('Please select a due date.');
    }

    try {
      setSubmitting(true);
      await createAssignmentApi({
        assignment_type_id: formData.assignment_type_id || null,
        title: formData.title.trim(),
        class_id: classId,
        section_id: sectionId,
        subject_id: selectedSubject.id,
        assigned_date: formData.assigned_date,
        due_date: formData.due_date,
      });

      toast.success('Assignment created successfully!');
      setShowAddModal(false);

      // Reload assignments
      const asgRes = await fetchAssignmentsApi({ class_id: classId, section_id: sectionId });
      const asgList = Array.isArray(asgRes?.data)
        ? asgRes.data
        : Array.isArray(asgRes?.data?.assignments)
        ? asgRes.data.assignments
        : Array.isArray(asgRes)
        ? asgRes
        : [];
      setAssignments(asgList);
    } catch (err) {
      toast.error(err.message || 'Failed to create assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAssignment = async (asgId) => {
    if (!(await confirmAction({ title: 'Delete Assignment', message: 'Are you sure you want to delete this assignment?', confirmText: 'Yes, Delete', variant: 'danger' }))) return;
    try {
      await deleteAssignmentApi(asgId);
      toast.success('Assignment deleted.');
      const asgRes = await fetchAssignmentsApi({ class_id: classId, section_id: sectionId });
      const asgList = Array.isArray(asgRes?.data)
        ? asgRes.data
        : Array.isArray(asgRes?.data?.assignments)
        ? asgRes.data.assignments
        : Array.isArray(asgRes)
        ? asgRes
        : [];
      setAssignments(asgList);
    } catch (err) {
      toast.error(err.message || 'Failed to delete assignment.');
    }
  };

  const getSubjectAssignmentCount = (subjectId) => {
    return assignments.filter((a) => String(a.subject_id) === String(subjectId)).length;
  };

  const encodedClassId = encodeParam(classId);
  const encodedSectionId = encodeParam(sectionId);
  const shiftTitle = classInfo?.shift_name ? `(${classInfo.shift_name.trim()} )` : '';
  const currentSubjectAssignments = selectedSubject
    ? assignments.filter((a) => String(a.subject_id) === String(selectedSubject.id))
    : [];

  const assignmentTypeOptions = useMemo(
    () =>
      assignmentTypes.map((typ) => ({
        value: String(typ.id),
        label: typ.type_name || `Type ${typ.id}`,
      })),
    [assignmentTypes]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Class Assignments</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/assignments">Class Assignment</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`/admin/academics/assignments/section/${encodedClassId}`}>Sections</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Subjects
              </li>
            </ol>
          </nav>
        </div>
        <div>
          <Link
            to={`/admin/academics/assignments/section/${encodedClassId}`}
            className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i> Back to Sections
          </Link>
        </div>
      </div>
      {/* /Page Header */}

      {/* Main Subjects Card */}
      <div className="py-2">
        {loading ? (
          <Card className="p-5 text-center shadow-sm">
            <Spinner animation="border" variant="primary" className="mx-auto mb-3" role="status" />
            <p className="text-muted mb-0">Loading subjects and assignments...</p>
          </Card>
        ) : (
          <Card className="mb-4 shadow-sm">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
              <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
                <i className="ti ti-school me-2 text-primary fs-5"></i>
                Class : {classInfo?.class_name || classId} {shiftTitle} - Section {sectionInfo?.section_name || sectionId}
              </Card.Title>
              <Badge bg="light" text="primary" className="border px-3 py-2 fw-semibold">
                <i className="ti ti-book me-1"></i> {subjects.length} Subjects Total
              </Badge>
            </Card.Header>

            <Card.Body className="p-4">
              {subjects.length === 0 ? (
                <NoData
                  title="No Subjects Found"
                  message="No subjects found for this class."
                  imageHeight={110}
                  py={3}
                />
              ) : (
                <Row className="g-3">
                  {subjects.map((sub) => {
                    const count = getSubjectAssignmentCount(sub.id);

                    return (
                      <Col key={sub.id} xl={3} lg={4} md={6}>
                        <Card className="h-100 border text-center shadow-sm">
                          <Card.Body className="p-4 d-flex flex-column justify-content-between">
                            <div>
                              <div
                                className="mb-3 mx-auto bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center"
                                style={{ width: '56px', height: '56px' }}
                              >
                                <i className="ti ti-book fs-4"></i>
                              </div>
                              <h5 className="fw-bold text-dark mb-1">{sub.subject_name}</h5>
                              <p className="text-muted small mb-3">Code: {sub.subject_code || 'N/A'}</p>

                              <div className="mb-3">
                                <Badge
                                  bg="info-subtle"
                                  text="info-emphasis"
                                  pill
                                  className="border border-info-subtle px-3 py-2 fw-medium"
                                >
                                  <i className="ti ti-file-text me-1"></i> {count} Assignment(s) Created
                                </Badge>
                              </div>
                            </div>

                            <div className="d-flex justify-content-center gap-2 mt-3 pt-2 border-top flex-wrap">
                              <Link
                                to={`/admin/academics/assignments/addForm/${encodeParam(sub.id)}/${encodeParam(classId)}/${encodeParam(sectionId)}`}
                                className="btn btn-sm btn-primary rounded-pill px-3 d-flex align-items-center"
                              >
                                <i className="ti ti-plus me-1"></i> Add New
                              </Link>
                              <Link
                                to={`/admin/academics/assignments/viewAssignment/${encodeParam(sub.id)}/${encodeParam(classId)}/${encodeParam(sectionId)}`}
                                className="btn btn-sm btn-outline-success rounded-pill px-3 d-flex align-items-center"
                              >
                                <i className="ti ti-eye me-1"></i> View All ({count})
                              </Link>
                            </div>
                          </Card.Body>
                        </Card>
                      </Col>
                    );
                  })}
                </Row>
              )}
            </Card.Body>
          </Card>
        )}
      </div>

      {/* Add Assignment Modal */}
      <Modal
        show={showAddModal}
        onHide={() => !submitting && setShowAddModal(false)}
        centered
      >
        <Modal.Header closeButton={!submitting}>
          <Modal.Title as="h5" className="fw-bold d-flex align-items-center gap-2">
            <i className="ti ti-square-rounded-plus text-primary"></i>
            Add Assignment - {selectedSubject?.subject_name}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleCreateAssignment}>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="asg_type_id">
              <Form.Label className="fw-semibold">
                Assignment Type <span className="text-danger">*</span>
              </Form.Label>
              <AppSelect
                id="asg_type_id"
                options={assignmentTypeOptions}
                value={
                  assignmentTypeOptions.find(
                    (opt) => String(opt.value) === String(formData.assignment_type_id)
                  ) || null
                }
                onChange={(opt) =>
                  setFormData((prev) => ({
                    ...prev,
                    assignment_type_id: opt?.value ?? '',
                  }))
                }
                placeholder="Select Type"
                isDisabled={submitting}
                isClearable
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="asg_title">
              <Form.Label className="fw-semibold">
                Title <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Chapter 1 Homework"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
              />
            </Form.Group>

            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="asg_assigned_date">
                  <Form.Label className="fw-semibold">Assigned Date</Form.Label>
                  <Form.Control
                    type="date"
                    value={formData.assigned_date}
                    onChange={(e) => setFormData({ ...formData, assigned_date: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="asg_due_date">
                  <Form.Label className="fw-semibold">
                    Due Date <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>

          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowAddModal(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting && <Spinner animation="border" size="sm" className="me-1" />}
              {submitting ? 'Creating...' : 'Create Assignment'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* View Assignments Modal */}
      <Modal
        show={showViewModal}
        onHide={() => setShowViewModal(false)}
        size="lg"
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold d-flex align-items-center gap-2">
            <i className="ti ti-book-2 text-primary"></i>
            {selectedSubject?.subject_name} Assignments ({currentSubjectAssignments.length})
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-0">
          {currentSubjectAssignments.length === 0 ? (
            <div className="p-4 text-center text-muted">
              No assignments created yet for {selectedSubject?.subject_name}.
            </div>
          ) : (
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ width: '50px' }}>#</th>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Assigned Date</th>
                  <th>Due Date</th>
                  <th style={{ width: '80px' }} className="text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {currentSubjectAssignments.map((asg, idx) => (
                  <tr key={asg.id}>
                    <td className="fw-bold">{idx + 1}</td>
                    <td className="fw-semibold text-dark">{asg.title}</td>
                    <td>
                      <Badge bg="secondary-subtle" text="secondary-emphasis" className="border border-secondary-subtle">
                        {asg.type_name || 'Assignment'}
                      </Badge>
                    </td>
                    <td>{asg.assigned_date || '—'}</td>
                    <td>{asg.due_date || '—'}</td>
                    <td className="text-center">
                      <Button
                        type="button"
                        variant="outline-danger"
                        size="sm"
                        onClick={() => handleDeleteAssignment(asg.id)}
                        title="Delete"
                      >
                        <i className="ti ti-trash"></i>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setShowViewModal(false)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default AssignmentSubjectView;
