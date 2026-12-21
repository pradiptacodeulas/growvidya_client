import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { usePermission } from '../../../hooks/usePermission';
import adminFeesApi from '../../../api/adminFees.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import { encodeParam } from '../../../utils/idHelper';

const MONTHS_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const getMonthName = (monthVal) => {
  const found = MONTHS_OPTIONS.find((m) => Number(m.value) === Number(monthVal));
  return found ? found.label : '-';
};

const STATUS_FILTER_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const computeStructureTotals = (struct) => {
  if (!struct) {
    return { componentsTotal: 0, academicKitsTotal: 0, totalAmount: 0 };
  }
  const comps = Array.isArray(struct.components) ? struct.components : [];
  const kits = Array.isArray(struct.academic_kits) ? struct.academic_kits : [];

  const componentsTotal =
    comps.length > 0
      ? comps.reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0)
      : parseFloat(struct.components_total) || 0;

  const academicKitsTotal =
    kits.length > 0
      ? kits.reduce((sum, k) => sum + (parseFloat(k.allocated_total ?? k.amount) || 0), 0)
      : parseFloat(struct.academic_kits_total) || 0;

  const computed = Number((componentsTotal + academicKitsTotal).toFixed(2));
  const totalAmount =
    comps.length > 0 || kits.length > 0 ? computed : parseFloat(struct.total_amount) || 0;

  return {
    componentsTotal: Number(componentsTotal.toFixed(2)),
    academicKitsTotal: Number(academicKitsTotal.toFixed(2)),
    totalAmount: Number(totalAmount.toFixed(2)),
  };
};

const FeesStructures = () => {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth || {});
  const { isSuperAdmin } = usePermission();
  const userBranchId =
    parsePositiveBranchId(user?.branch_id ?? user?.branchId) ||
    parsePositiveBranchId(localStorage.getItem('active_branch_id'));

  const canManageStruct = (struct) => {
    if (isSuperAdmin) return true;
    if (!struct?.branch_id) return false;
    if (userBranchId && String(struct.branch_id) !== String(userBranchId)) return false;
    return true;
  };

  const [structures, setStructures] = useState([]);
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters, Search & Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [reloadTrigger, setReloadTrigger] = useState(0);

  useEffect(() => {
    const handleBranchChange = () => {
      setReloadTrigger((prev) => prev + 1);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchInitialData = async () => {
      try {
        const [structRes, classRes, yearRes] = await Promise.all([
          adminFeesApi.getAllStructures(),
          adminAcademicApi.getAllClasses({ status: 1 }).catch(() => ({ data: [] })),
          adminAcademicApi.getAllAcademicYears({ status: 1 }).catch(() => ({ data: [] })),
        ]);

        const structsList = structRes?.data?.structures || [];
        const classesList = Array.isArray(classRes?.data)
          ? classRes.data
          : Array.isArray(classRes?.data?.classes)
          ? classRes.data.classes
          : Array.isArray(classRes)
          ? classRes
          : [];
        const yearsList = Array.isArray(yearRes?.data?.academicYears)
          ? yearRes.data.academicYears
          : Array.isArray(yearRes?.data)
          ? yearRes.data
          : [];

        if (isMounted) {
          setStructures(structsList);
          setClasses(classesList);
          setAcademicYears(yearsList);
        }
      } catch (err) {
        console.error('Failed to load fee structures initial data:', err);
        toast.error('Failed to load fee structures data');
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchInitialData();
    return () => {
      isMounted = false;
    };
  }, [reloadTrigger]);

  const getClassNamesDisplay = (struct) => {
    if (!struct) return '-';
    if (struct.class_name && struct.class_name !== 'All Classes') return struct.class_name;
    if (struct.class_names && struct.class_names !== 'All Classes') return struct.class_names;
    if (struct.class_id) {
      const ids = String(struct.class_id)
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      if (ids.length > 0 && classes.length > 0) {
        const names = ids
          .map((id) => {
            const found = classes.find((c) => String(c.id) === String(id));
            return found ? found.class_name : `Class ${id}`;
          })
          .join(', ');
        return names || 'All Classes';
      }
    }
    return struct.class_name || struct.class_names || 'All Classes';
  };

  // Publish Confirmation Modal State
  const [publishModal, setPublishModal] = useState({
    show: false,
    struct: null,
    processing: false,
  });

  const handleOpenPublishModal = (struct) => {
    if (Number(struct.is_published) === 1) {
      toast.info('A published fee structure cannot be reverted to Draft. It must remain published.');
      return;
    }
    setPublishModal({
      show: true,
      struct,
      processing: false,
    });
  };

  const handleConfirmPublish = async () => {
    if (!publishModal.struct?.id) return;

    try {
      setPublishModal((prev) => ({ ...prev, processing: true }));
      const res = await adminFeesApi.togglePublishStructure(publishModal.struct.id, 1);
      toast.success(res?.message || 'Fee structure published successfully.');
      setPublishModal({ show: false, struct: null, processing: false });
      setReloadTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Failed to publish fee structure:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to publish fee structure.');
      setPublishModal((prev) => ({ ...prev, processing: false }));
    }
  };

  // Status Confirmation Modal State
  const [statusModal, setStatusModal] = useState({
    show: false,
    struct: null,
    targetStatus: 1, // 1 for Activate, 2 for Deactivate
    processing: false,
  });

  const handleOpenStatusModal = (struct, targetStatus) => {
    setStatusModal({
      show: true,
      struct,
      targetStatus:
        targetStatus !== undefined ? targetStatus : Number(struct.status) === 1 ? 2 : 1,
      processing: false,
    });
  };

  const handleConfirmStatusChange = async () => {
    if (!statusModal.struct?.id) return;
    try {
      setStatusModal((prev) => ({ ...prev, processing: true }));
      const res = await adminFeesApi.updateStructureStatus(
        statusModal.struct.id,
        statusModal.targetStatus
      );
      toast.success(
        res?.message ||
          `Fee structure marked ${statusModal.targetStatus === 1 ? 'Active' : 'Inactive'}.`
      );
      setStatusModal({ show: false, struct: null, targetStatus: 1, processing: false });
      setReloadTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Failed to update status:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to update status.');
      setStatusModal((prev) => ({ ...prev, processing: false }));
    }
  };

  // Delete Confirmation Modal State
  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    name: '',
    processing: false,
  });

  const handleDelete = (id, name, isPublished) => {
    if (Number(isPublished) === 1) {
      toast.error('A published fee structure cannot be deleted by anyone, including Super Admin.');
      return;
    }
    setDeleteModal({
      show: true,
      id,
      name,
      processing: false,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.id) return;

    try {
      setDeleteModal((prev) => ({ ...prev, processing: true }));
      await adminFeesApi.deleteStructure(deleteModal.id);
      toast.success('Fee structure deleted successfully.');
      setDeleteModal({ show: false, id: null, name: '', processing: false });
      setReloadTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Failed to delete structure:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to delete structure.');
      setDeleteModal((prev) => ({ ...prev, processing: false }));
    }
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year,
      })),
    [academicYears]
  );

  // Filter Structures
  const filteredStructures = useMemo(() => {
    return structures.filter((s) => {
      const matchSearch =
        !searchTerm.trim() ||
        s.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.frequency?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.class_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.class_names?.toLowerCase().includes(searchTerm.toLowerCase());

      const matchYear = !selectedYear || String(s.academic_year_id) === String(selectedYear);
      const matchStatus = !selectedStatus || String(s.status) === String(selectedStatus);

      return matchSearch && matchYear && matchStatus;
    });
  }, [structures, searchTerm, selectedYear, selectedStatus]);

  const totalRecords = filteredStructures.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedStructures = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return filteredStructures.slice(startIdx, startIdx + pageSize);
  }, [filteredStructures, safePage, pageSize]);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            Fee Structures &amp; Groups
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Fee Structures</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Button as={Link} to="/admin/fees/structures/create" variant="primary">
            <i className="ti ti-plus me-1"></i>Add
          </Button>
        </Col>
      </Row>

      {/* Main Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                Master Fee Packages &amp; Rules
              </Card.Title>
            </Col>

            <Col xs={12} lg="auto">
              <Row className="g-2 align-items-center justify-content-lg-end">
                <Col sm={4} lg="auto" style={{ minWidth: '185px' }}>
                  <AppSelect
                    inputId="structures-filter-year"
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find((o) => String(o.value) === String(selectedYear)) ||
                      null
                    }
                    placeholder="All Academic Years"
                    onChange={(opt) => {
                      setSelectedYear(opt ? opt.value : '');
                      setCurrentPage(1);
                    }}
                  />
                </Col>

                <Col sm={4} lg="auto" style={{ minWidth: '150px' }}>
                  <AppSelect
                    inputId="structures-filter-status"
                    options={STATUS_FILTER_OPTIONS}
                    value={
                      STATUS_FILTER_OPTIONS.find(
                        (o) => String(o.value) === String(selectedStatus)
                      ) || null
                    }
                    placeholder="All Statuses"
                    isSearchable={false}
                    isClearable
                    onChange={(opt) => {
                      setSelectedStatus(opt ? opt.value : '');
                      setCurrentPage(1);
                    }}
                  />
                </Col>

                <Col sm={4} lg="auto">
                  <InputGroup className="datatable-search-input">
                    <InputGroup.Text>
                      <i className="ti ti-search"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="search"
                      placeholder="Search structures..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setCurrentPage(1);
                      }}
                    />
                  </InputGroup>
                </Col>
              </Row>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>#</th>
                <th>Structure Name</th>
                <th>Class</th>
                <th>Academic Year</th>
                <th>Frequency</th>
                <th>Total Fee</th>
                <th>Due Day / Grace</th>
                <th>Late Fee Rule</th>
                <th>Publish</th>
                <th>Status</th>
                <th className="text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading fee structures...
                  </td>
                </tr>
              ) : paginatedStructures.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-4">
                    <NoData
                      title="No Fee Structures Found"
                      message='No fee structures found. Click "Create Fee Structure" to build one.'
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                paginatedStructures.map((struct, idx) => (
                  <tr key={`struct-${struct.id}`}>
                    <td>{(safePage - 1) * pageSize + idx + 1}</td>
                    <td>
                      <div className="fw-bold text-dark">{struct.name}</div>
                      {struct.branch_name && (
                        <Badge
                          bg="primary-subtle"
                          text="primary"
                          className="text-wrap text-start text-break py-1 px-2 border border-primary-subtle d-inline-flex align-items-center mt-1"
                          title={`Campus: ${struct.branch_name}`}
                          style={{
                            whiteSpace: 'normal',
                            wordBreak: 'break-word',
                            maxWidth: '240px',
                            lineHeight: '1.3',
                          }}
                        >
                          <i className="ti ti-building me-1 flex-shrink-0"></i>
                          <span>{struct.branch_name}</span>
                        </Badge>
                      )}
                    </td>
                    <td>
                      <Badge bg="primary">{getClassNamesDisplay(struct)}</Badge>
                    </td>
                    <td>{struct.academic_year || '-'}</td>
                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {struct.frequency}
                      </Badge>
                      {struct.start_month ? (
                        <div className="text-muted small mt-1">
                          Starts: {getMonthName(struct.start_month)}, Day{' '}
                          {struct.generate_on_day || 1}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <span className="fw-bold text-dark">
                        ₹
                        {computeStructureTotals(struct).totalAmount.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </td>
                    <td>
                      Day {struct.due_day}{' '}
                      <small className="text-muted">(+{struct.grace_period_days} grace days)</small>
                    </td>
                    <td>
                      <span className="text-danger fw-bold">
                        ₹{parseFloat(struct.late_fee_amount || 0).toFixed(2)}
                      </span>
                    </td>
                    <td>
                      {struct.is_published === 1 ? (
                        <Badge
                          bg="success"
                          className="shadow-sm"
                          title="Published (A published fee structure cannot be reverted to Draft)"
                        >
                          <i className="ti ti-check me-1"></i>Published
                        </Badge>
                      ) : canManageStruct(struct) ? (
                        <Button
                          type="button"
                          variant="link"
                          className="p-0 text-decoration-none border-0"
                          onClick={() => handleOpenPublishModal(struct)}
                          title="Click to publish this structure"
                        >
                          <Badge
                            bg="warning"
                            text="dark"
                            className="shadow-sm"
                            style={{ cursor: 'pointer' }}
                          >
                            <i className="ti ti-clock me-1"></i>Draft
                          </Badge>
                        </Button>
                      ) : (
                        <Badge bg="warning" text="dark" className="shadow-sm" title="Draft">
                          <i className="ti ti-clock me-1"></i>Draft
                        </Badge>
                      )}
                    </td>
                    <td>
                      {Number(struct.status) === 2 ? (
                        canManageStruct(struct) ? (
                          <Button
                            type="button"
                            variant="link"
                            className="p-0 text-decoration-none border-0"
                            onClick={() => handleOpenStatusModal(struct, 1)}
                            title="Inactive - Click to Activate"
                          >
                            <Badge
                              bg="danger-subtle"
                              text="danger"
                              className="border border-danger-subtle shadow-sm"
                              style={{ cursor: 'pointer' }}
                            >
                              <i className="ti ti-circle-x me-1"></i>Inactive
                            </Badge>
                          </Button>
                        ) : (
                          <Badge
                            bg="danger-subtle"
                            text="danger"
                            className="border border-danger-subtle shadow-sm"
                            title="Inactive"
                          >
                            <i className="ti ti-circle-x me-1"></i>Inactive
                          </Badge>
                        )
                      ) : canManageStruct(struct) ? (
                        <Button
                          type="button"
                          variant="link"
                          className="p-0 text-decoration-none border-0"
                          onClick={() => handleOpenStatusModal(struct, 2)}
                          title="Active - Click to Deactivate"
                        >
                          <Badge
                            bg="success-subtle"
                            text="success"
                            className="border border-success-subtle shadow-sm"
                            style={{ cursor: 'pointer' }}
                          >
                            <i className="ti ti-circle-check me-1"></i>Active
                          </Badge>
                        </Button>
                      ) : (
                        <Badge
                          bg="success-subtle"
                          text="success"
                          className="border border-success-subtle shadow-sm"
                          title="Active"
                        >
                          <i className="ti ti-circle-check me-1"></i>Active
                        </Badge>
                      )}
                    </td>
                    <td className="text-center">
                      {(() => {
                        const manageable = canManageStruct(struct);
                        const isDraft = struct.is_published !== 1;
                        const isInactive = Number(struct.status) === 2;
                        const actionItems = [
                          {
                            key: 'view',
                            label: 'View Details',
                            icon: 'ti ti-eye',
                            onClick: () =>
                              navigate(`/admin/fees/structures/view/${encodeParam(struct.id)}`, {
                                state: { structure: struct },
                              }),
                          },
                          ...(isDraft && manageable
                            ? [
                                {
                                  key: 'edit',
                                  label: 'Edit',
                                  icon: 'ti ti-edit',
                                  variant: 'primary',
                                  to: `/admin/fees/structures/edit/${encodeParam(struct.id)}`,
                                },
                                {
                                  key: 'publish',
                                  label: 'Publish',
                                  icon: 'ti ti-check',
                                  variant: 'success',
                                  onClick: () => handleOpenPublishModal(struct),
                                },
                              ]
                            : []),
                          ...(manageable
                            ? [
                                isInactive
                                  ? {
                                      key: 'activate',
                                      label: 'Activate',
                                      icon: 'ti ti-player-play',
                                      variant: 'success',
                                      onClick: () => handleOpenStatusModal(struct, 1),
                                    }
                                  : {
                                      key: 'deactivate',
                                      label: 'Deactivate',
                                      icon: 'ti ti-player-pause',
                                      variant: 'warning',
                                      onClick: () => handleOpenStatusModal(struct, 2),
                                    },
                              ]
                            : []),
                          ...(isDraft && manageable
                            ? [
                                { divider: true },
                                {
                                  key: 'delete',
                                  label: 'Delete',
                                  icon: 'ti ti-trash',
                                  variant: 'danger',
                                  onClick: () =>
                                    handleDelete(struct.id, struct.name, struct.is_published),
                                },
                              ]
                            : []),
                        ];

                        return (
                          <TableActionMenu
                            inline={false}
                            items={actionItems}
                            menuWidth="175px"
                          />
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>

        <TablePaginationFooter
          page={safePage}
          limit={pageSize}
          total={totalRecords}
          totalPages={totalPages}
          onPageChange={(nextPage) => setCurrentPage(nextPage)}
          onLimitChange={(nextLimit) => {
            setPageSize(nextLimit);
            setCurrentPage(1);
          }}
          itemLabel="structures"
          loading={loading}
        />
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() =>
          !deleteModal.processing &&
          setDeleteModal({ show: false, id: null, name: '', processing: false })
        }
        centered
      >
        <Modal.Header closeButton={!deleteModal.processing}>
          <Modal.Title as="h5" className="fw-bold">
            Delete Fee Structure
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <div className="text-danger mb-3">
            <i className="ti ti-trash-x" style={{ fontSize: '3rem' }}></i>
          </div>
          <p className="text-muted mb-0">
            Are you sure you want to delete{' '}
            <strong className="text-dark">&quot;{deleteModal.name}&quot;</strong>? This will also
            remove all associated student fee allocations.
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, name: '', processing: false })}
            disabled={deleteModal.processing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirmDelete}
            disabled={deleteModal.processing}
          >
            {deleteModal.processing ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" />
                Deleting...
              </>
            ) : (
              'Delete'
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Publish Confirmation Modal */}
      <Modal
        show={publishModal.show && Boolean(publishModal.struct)}
        onHide={() =>
          !publishModal.processing &&
          setPublishModal({ show: false, struct: null, processing: false })
        }
        centered
      >
        <Modal.Header closeButton={!publishModal.processing}>
          <Modal.Title as="h5" className="fw-bold">
            Publish Fee Structure
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <div className="text-success mb-3">
            <i className="ti ti-circle-check" style={{ fontSize: '3rem' }}></i>
          </div>
          <p className="text-muted mb-3">
            Are you sure you want to publish{' '}
            <strong className="text-dark">&quot;{publishModal.struct?.name}&quot;</strong>?
          </p>
          <Alert variant="info" className="py-2 px-3 small text-start mb-0">
            <i className="ti ti-info-circle me-1"></i>
            Once published, this fee structure will become active for student fee generation and
            cannot be deleted or reverted to Draft.
          </Alert>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setPublishModal({ show: false, struct: null, processing: false })}
            disabled={publishModal.processing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="success"
            onClick={handleConfirmPublish}
            disabled={publishModal.processing}
          >
            {publishModal.processing ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" />
                Publishing...
              </>
            ) : (
              <>
                <i className="ti ti-check me-1"></i>
                Confirm &amp; Publish
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Status Change Confirmation Modal */}
      <Modal
        show={statusModal.show && Boolean(statusModal.struct)}
        onHide={() =>
          !statusModal.processing &&
          setStatusModal({ show: false, struct: null, targetStatus: 1, processing: false })
        }
        centered
      >
        <Modal.Header closeButton={!statusModal.processing}>
          <Modal.Title as="h5" className="fw-bold">
            {statusModal.targetStatus === 1 ? 'Activate Fee Structure' : 'Deactivate Fee Structure'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <div
            className={`mb-3 ${statusModal.targetStatus === 1 ? 'text-success' : 'text-warning'}`}
          >
            {statusModal.targetStatus === 1 ? (
              <i className="ti ti-circle-check" style={{ fontSize: '3rem' }}></i>
            ) : (
              <i className="ti ti-alert-triangle" style={{ fontSize: '3rem' }}></i>
            )}
          </div>
          <p className="text-muted mb-3">
            Are you sure you want to {statusModal.targetStatus === 1 ? 'activate' : 'deactivate'}{' '}
            <strong className="text-dark">&quot;{statusModal.struct?.name}&quot;</strong>?
          </p>
          <Alert
            variant={statusModal.targetStatus === 1 ? 'success' : 'warning'}
            className="py-2 px-3 small text-start mb-0"
          >
            <i className="ti ti-info-circle me-1"></i>
            {statusModal.targetStatus === 1
              ? 'Activating this structure will allow it to be selected and used when generating batch and individual invoices.'
              : 'Deactivating this structure will temporarily disable it from new invoice generations. Existing generated invoices will not be affected.'}
          </Alert>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() =>
              setStatusModal({ show: false, struct: null, targetStatus: 1, processing: false })
            }
            disabled={statusModal.processing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={statusModal.targetStatus === 1 ? 'success' : 'warning'}
            className={statusModal.targetStatus === 1 ? '' : 'text-dark'}
            onClick={handleConfirmStatusChange}
            disabled={statusModal.processing}
          >
            {statusModal.processing ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" />
                Updating...
              </>
            ) : (
              <>
                <i
                  className={`ti ${
                    statusModal.targetStatus === 1 ? 'ti-check' : 'ti-player-pause'
                  } me-1`}
                ></i>
                Confirm &amp; {statusModal.targetStatus === 1 ? 'Activate' : 'Deactivate'}
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default FeesStructures;
