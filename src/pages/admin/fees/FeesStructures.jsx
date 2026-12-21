import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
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
  Stack,
  Table,
} from 'react-bootstrap';
import { usePermission } from '../../../hooks/usePermission';
import adminFeesApi from '../../../api/adminFees.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import { fetchRoutesApi } from '../../../api/adminTransport.api';
import { fetchHostelsApi } from '../../../api/adminHostel.api';
import { fetchBranchesApi } from '../../../api/branch.api';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';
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
  const [, setFeeComponents] = useState([]);
  const [transportRoutes, setTransportRoutes] = useState([]);
  const [hostels, setHostels] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters, Search & Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal State for View / Details
  const [showViewModal, setShowViewModal] = useState(false);
  const [viewStructure, setViewStructure] = useState(null);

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
        const [structRes, classRes, yearRes, compRes, routesRes, hostelsRes, branchRes] =
          await Promise.all([
            adminFeesApi.getAllStructures(),
            adminAcademicApi.getAllClasses({ status: 1 }).catch(() => ({ data: [] })),
            adminAcademicApi.getAllAcademicYears({ status: 1 }).catch(() => ({ data: [] })),
            adminFeesApi.getAllComponents({ status: 1 }).catch(() => ({ data: { components: [] } })),
            fetchRoutesApi().catch(() => ({ data: [] })),
            fetchHostelsApi().catch(() => ({ data: [] })),
            fetchBranchesApi().catch(() => ({ data: [] })),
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
        const compsList =
          compRes?.data?.components || (Array.isArray(compRes?.data) ? compRes.data : []);
        const routesList = Array.isArray(routesRes?.data)
          ? routesRes.data
          : Array.isArray(routesRes?.routes)
          ? routesRes.routes
          : [];
        const hostelsList = Array.isArray(hostelsRes?.data) ? hostelsRes.data : [];
        const branchesList = Array.isArray(branchRes?.data)
          ? branchRes.data
          : Array.isArray(branchRes)
          ? branchRes
          : [];

        if (isMounted) {
          setStructures(structsList);
          setClasses(classesList);
          setAcademicYears(yearsList);
          setFeeComponents(compsList);
          setBranches(branchesList);
          if (routesList.length > 0) setTransportRoutes(routesList);
          if (hostelsList.length > 0) setHostels(hostelsList);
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

  const handleOpenViewModal = async (struct) => {
    try {
      const res = await adminFeesApi.getStructureById(struct.id);
      const detail = res?.data || struct;
      const merged = {
        ...struct,
        ...detail,
        class_name: detail.class_name || struct.class_name,
        class_names: detail.class_names || struct.class_names,
        academic_year: detail.academic_year || struct.academic_year,
        branch_name: detail.branch_name || struct.branch_name,
      };
      if (!merged.branch_name && merged.branch_id) {
        const foundBranch = branches.find((b) => String(b.id) === String(merged.branch_id));
        if (foundBranch) merged.branch_name = foundBranch.branch_name;
      }
      setViewStructure(merged);
      setShowViewModal(true);
    } catch {
      const fallback = { ...struct };
      if (!fallback.branch_name && fallback.branch_id) {
        const foundBranch = branches.find((b) => String(b.id) === String(fallback.branch_id));
        if (foundBranch) fallback.branch_name = foundBranch.branch_name;
      }
      setViewStructure(fallback);
      setShowViewModal(true);
    }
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
      setShowViewModal(false);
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
      if (showViewModal && viewStructure?.id === statusModal.struct.id) {
        setViewStructure((prev) => ({ ...prev, status: statusModal.targetStatus }));
      }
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

  // Derived View Modal data
  const viewComps = viewStructure?.components || [];
  const viewAcademicKits = viewStructure?.academic_kits || [];
  const viewHasHostelComp = viewComps.some((c) => {
    const name = String(c.component_name || c.name || '').toLowerCase();
    const code = String(c.code || c.component_code || '').toLowerCase();
    return name.includes('hostel') || code === 'hostel';
  });
  const viewHasTransportComp = viewComps.some((c) => {
    const name = String(c.component_name || c.name || '').toLowerCase();
    const code = String(c.code || c.component_code || '').toLowerCase();
    return name.includes('transport') || code === 'trans';
  });
  const {
    componentsTotal: viewCompsTotal,
    academicKitsTotal: viewAcademicKitsTotal,
    totalAmount: viewTotalFee,
  } = computeStructureTotals(viewStructure);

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
                <th>Action</th>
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
                    <td>
                      <Stack direction="horizontal" gap={1} className="flex-wrap">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline-info"
                          onClick={() => handleOpenViewModal(struct)}
                          title="View Details"
                        >
                          <i className="ti ti-eye me-1"></i>View
                        </Button>
                        {struct.is_published !== 1 && canManageStruct(struct) && (
                          <Button
                            as={Link}
                            to={`/admin/fees/structures/edit/${encodeParam(struct.id)}`}
                            size="sm"
                            variant="outline-primary"
                            title="Edit"
                          >
                            <i className="ti ti-edit me-1"></i>Edit
                          </Button>
                        )}
                        {struct.is_published !== 1 && canManageStruct(struct) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-success"
                            onClick={() => handleOpenPublishModal(struct)}
                            title="Publish Structure"
                          >
                            <i className="ti ti-check me-1"></i>Publish
                          </Button>
                        )}
                        {canManageStruct(struct) &&
                          (Number(struct.status) === 2 ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-success"
                              onClick={() => handleOpenStatusModal(struct, 1)}
                              title="Activate Structure"
                            >
                              <i className="ti ti-player-play me-1"></i>Activate
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-warning"
                              onClick={() => handleOpenStatusModal(struct, 2)}
                              title="Deactivate Structure"
                            >
                              <i className="ti ti-player-pause me-1"></i>Deactivate
                            </Button>
                          ))}
                        {struct.is_published !== 1 && canManageStruct(struct) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-danger"
                            onClick={() =>
                              handleDelete(struct.id, struct.name, struct.is_published)
                            }
                            title="Delete"
                          >
                            <i className="ti ti-trash me-1"></i>Delete
                          </Button>
                        )}
                      </Stack>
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

      {/* View Structure Details Modal */}
      <Modal
        show={showViewModal && Boolean(viewStructure)}
        onHide={() => setShowViewModal(false)}
        centered
        size="lg"
        scrollable
      >
        <Modal.Header closeButton closeVariant="white" className="bg-info text-white">
          <Modal.Title as="h5" className="text-white fw-bold">
            Fee Structure Details
          </Modal.Title>
        </Modal.Header>

        {viewStructure && (
          <>
            <Modal.Body className="p-4">
              <Row className="g-3 mb-4 pb-3 border-bottom align-items-start">
                <Col xs={12} md={6}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Structure Name
                  </div>
                  <h5 className="fw-bold text-dark mb-0 text-break">
                    {viewStructure.name || '-'}
                  </h5>
                </Col>
                <Col xs={12} md={6}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Campus / Branch
                  </div>
                  <div>
                    {viewStructure.branch_name ? (
                      <Badge
                        bg="primary-subtle"
                        text="primary"
                        className="text-wrap text-start text-break py-1 px-2 border border-primary-subtle d-inline-flex align-items-center"
                        style={{
                          whiteSpace: 'normal',
                          wordBreak: 'break-word',
                          maxWidth: '100%',
                          lineHeight: '1.4',
                        }}
                      >
                        <i className="ti ti-building me-1 flex-shrink-0"></i>
                        <span>{viewStructure.branch_name}</span>
                      </Badge>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </div>
                </Col>
                <Col xs={12} md={5}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Target Class
                  </div>
                  <div>
                    <Badge
                      bg="primary"
                      className="text-wrap text-start text-break py-1 px-2 d-inline-flex align-items-center"
                      style={{
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        maxWidth: '100%',
                        lineHeight: '1.4',
                      }}
                    >
                      <i className="ti ti-school me-1 flex-shrink-0"></i>
                      <span>{getClassNamesDisplay(viewStructure)}</span>
                    </Badge>
                  </div>
                </Col>
                <Col xs={12} md={3}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">
                    Academic Year
                  </div>
                  <div className="d-inline-flex align-items-center gap-2 py-1 text-dark fw-semibold">
                    <i className="ti ti-calendar text-muted"></i>
                    <span>{viewStructure.academic_year || '-'}</span>
                  </div>
                </Col>
                <Col xs={6} md={2}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">Publish</div>
                  <div>
                    {viewStructure.is_published === 1 ? (
                      <Badge bg="success" className="py-1 px-2">
                        <i className="ti ti-check me-1"></i>Published
                      </Badge>
                    ) : (
                      <Badge bg="warning" text="dark" className="py-1 px-2">
                        <i className="ti ti-clock me-1"></i>Draft
                      </Badge>
                    )}
                  </div>
                </Col>
                <Col xs={6} md={2}>
                  <div className="text-muted small text-uppercase fw-semibold mb-1">Status</div>
                  <div>
                    {Number(viewStructure.status) === 2 ? (
                      <Badge
                        bg="danger-subtle"
                        text="danger"
                        className="border border-danger-subtle py-1 px-2"
                      >
                        <i className="ti ti-circle-x me-1"></i>Inactive
                      </Badge>
                    ) : (
                      <Badge
                        bg="success-subtle"
                        text="success"
                        className="border border-success-subtle py-1 px-2"
                      >
                        <i className="ti ti-circle-check me-1"></i>Active
                      </Badge>
                    )}
                  </div>
                </Col>
              </Row>

              <Row className="g-3 mb-4 p-3 bg-light rounded border mx-0">
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Start Month &amp; Day</small>
                  <span className="fw-bold text-primary">
                    {getMonthName(viewStructure.start_month || 1)}, Day{' '}
                    {viewStructure.generate_on_day || 1}
                  </span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Billing Frequency</small>
                  <span className="fw-bold text-dark">{viewStructure.frequency || '-'}</span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Total Fee</small>
                  <span className="fw-bold text-success">
                    ₹
                    {viewTotalFee.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Due Day</small>
                  <span className="fw-bold text-dark">Day {viewStructure.due_day || 10}</span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Grace Period</small>
                  <span className="fw-bold text-dark">
                    {viewStructure.grace_period_days || 0} Days
                  </span>
                </Col>
                <Col xs={6} md={2}>
                  <small className="text-muted d-block">Late Fee Rule</small>
                  <span className="fw-bold text-danger">
                    {parseFloat(viewStructure.late_fee_amount) > 0
                      ? `₹${parseFloat(viewStructure.late_fee_amount).toFixed(2)}`
                      : 'None'}
                  </span>
                </Col>
              </Row>

              <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
                <h6 className="fw-bold text-dark mb-0">
                  Fee Line Items / Components Breakdown
                </h6>
                <Badge
                  bg="primary-subtle"
                  text="primary"
                  className="py-2 px-3 border border-primary-subtle fw-semibold"
                >
                  Components Total: ₹
                  {viewCompsTotal.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </Badge>
              </div>

              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>#</th>
                    <th>Component Name</th>
                    <th>Code</th>
                    <th className="text-end">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {viewComps.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center text-muted py-3">
                        No fee components configured for this structure.
                      </td>
                    </tr>
                  ) : (
                    viewComps.map((comp, idx) => {
                      const amt = parseFloat(comp.amount) || 0;
                      const compNameLower = String(
                        comp.component_name || comp.name || ''
                      ).toLowerCase();
                      const compCodeLower = String(
                        comp.code || comp.component_code || ''
                      ).toLowerCase();
                      const isDynamic =
                        compNameLower.includes('hostel') ||
                        compNameLower.includes('transport') ||
                        compCodeLower === 'hostel' ||
                        compCodeLower === 'trans';

                      return (
                        <tr key={`vc-${comp.id || idx}`}>
                          <td>{idx + 1}</td>
                          <td className="fw-semibold text-dark">
                            {comp.component_name || comp.name}
                          </td>
                          <td>
                            <Badge bg="light" text="secondary" className="border">
                              {comp.code || comp.component_code || '-'}
                            </Badge>
                          </td>
                          <td className="text-end fw-bold text-dark">
                            {isDynamic && amt === 0 ? (
                              <Badge bg="light" text="primary" className="border">
                                <i className="ti ti-user-check me-1"></i>Dynamic per Student
                              </Badge>
                            ) : (
                              `₹${amt.toFixed(2)}`
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="table-light border-top">
                  <tr>
                    <th colSpan={3} className="text-end fw-bold">
                      Components Total:
                    </th>
                    <th className="text-end fw-bold text-dark fs-6">
                      ₹
                      {viewCompsTotal.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </th>
                  </tr>
                </tfoot>
              </Table>

              {/* Academic Kits Breakdown Section */}
              {viewAcademicKits.length > 0 && (
                <div className="mt-4">
                  <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
                    <h6 className="fw-bold text-dark mb-0">Academic Kit</h6>
                    <Badge
                      bg="primary-subtle"
                      text="primary"
                      className="py-2 px-3 border border-primary-subtle fw-semibold"
                    >
                      Kit Total: ₹
                      {viewAcademicKitsTotal.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </Badge>
                  </div>
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: '60px' }}>#</th>
                        <th>Academic Kit</th>
                        <th>Kit Items</th>
                        <th className="text-end" style={{ width: '180px' }}>
                          Kit Value (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewAcademicKits.map((kit, idx) => {
                        const kItems = Array.isArray(kit.items) ? kit.items : [];
                        const kVal = parseFloat(kit.allocated_total ?? kit.amount) || 0;
                        return (
                          <tr key={`vk-${kit.id || idx}`}>
                            <td>{idx + 1}</td>
                            <td>
                              <div className="fw-semibold text-dark">{kit.bundle_name}</div>
                              {kit.bundle_code && (
                                <Badge bg="light" text="primary" className="border mt-1">
                                  {kit.bundle_code}
                                </Badge>
                              )}
                            </td>
                            <td className="small">
                              {kItems.length === 0 ? (
                                <span className="text-muted">-</span>
                              ) : (
                                <div className="d-flex flex-wrap gap-1">
                                  {kItems.map((it, itemIdx) => (
                                    <Badge
                                      key={`vk-item-${it.id || itemIdx}`}
                                      bg="light"
                                      text="dark"
                                      className="border fw-normal"
                                    >
                                      {it.item_name} &times; {Number(it.quantity || 0)}
                                      {it.unit_symbol ? ` ${it.unit_symbol}` : ''}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="text-end fw-bold text-dark">
                              ₹
                              {kVal.toLocaleString('en-IN', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="table-light border-top">
                      <tr>
                        <th colSpan={3} className="text-end fw-bold">
                          Kit Total:
                        </th>
                        <th className="text-end fw-bold text-dark fs-6">
                          ₹
                          {viewAcademicKitsTotal.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </th>
                      </tr>
                    </tfoot>
                  </Table>
                </div>
              )}

              {/* Combined Grand Total Summary */}
              {viewAcademicKits.length > 0 && (
                <div className="mt-3 p-3 bg-light border border-primary-subtle rounded d-flex align-items-center justify-content-end gap-2">
                  <span className="fw-bold text-dark fs-6">Total Amount:</span>
                  <span className="fw-bold text-primary fs-5">
                    ₹
                    {viewTotalFee.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              )}

              {/* Hostel Fees Breakdown Section */}
              {viewHasHostelComp && (
                <div className="mt-4">
                  <h6 className="fw-bold text-dark mb-3">
                    Hostel List &amp; Fee Amount
                  </h6>
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: '60px' }}>#</th>
                        <th>Hostel Name</th>
                        <th className="text-end" style={{ width: '200px' }}>
                          Hostel Fee (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {hostels.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="text-center text-muted py-3">
                            No hostels registered yet.
                          </td>
                        </tr>
                      ) : (
                        hostels.map((h, idx) => (
                          <tr key={`h-${h.id || idx}`}>
                            <td>{idx + 1}</td>
                            <td className="fw-semibold text-dark">
                              {h.hostel_name || h.name || 'Hostel'}
                            </td>
                            <td className="text-end fw-bold text-primary">
                              ₹{parseFloat(h.hostel_fee || h.fee || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </div>
              )}

              {/* Transport Fees Breakdown Section */}
              {viewHasTransportComp && (
                <div className="mt-4">
                  <h6 className="fw-bold text-dark mb-3">
                    Transport Route List &amp; Fare Amount
                  </h6>
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: '60px' }}>#</th>
                        <th>Route Name</th>
                        <th className="text-end" style={{ width: '200px' }}>
                          Route Fare (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {transportRoutes.length > 0 ? (
                        transportRoutes.map((r, idx) => (
                          <tr key={`r-${r.id}`}>
                            <td>{idx + 1}</td>
                            <td className="fw-semibold text-dark">
                              {r.transport_route || r.name}
                            </td>
                            <td className="text-end fw-bold text-primary">
                              ₹{parseFloat(r.fare || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <>
                          <tr>
                            <td>1</td>
                            <td className="fw-semibold text-dark">Simurali-Chakdaha Main</td>
                            <td className="text-end fw-bold text-primary">₹800.00</td>
                          </tr>
                          <tr>
                            <td>2</td>
                            <td className="fw-semibold text-dark">MADANPUR-SIMURALI (MAIN)</td>
                            <td className="text-end fw-bold text-primary">₹1000.00</td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  </Table>
                </div>
              )}
            </Modal.Body>
            <Modal.Footer className="bg-light">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => setShowViewModal(false)}
              >
                Close
              </Button>
              {canManageStruct(viewStructure) &&
                (Number(viewStructure.status) === 2 ? (
                  <Button
                    type="button"
                    variant="outline-success"
                    onClick={() => handleOpenStatusModal(viewStructure, 1)}
                  >
                    <i className="ti ti-player-play me-1"></i>
                    Activate Structure
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline-warning"
                    onClick={() => handleOpenStatusModal(viewStructure, 2)}
                  >
                    <i className="ti ti-player-pause me-1"></i>
                    Deactivate Structure
                  </Button>
                ))}
              {viewStructure.is_published !== 1 && canManageStruct(viewStructure) && (
                <Button
                  type="button"
                  variant="success"
                  onClick={() => handleOpenPublishModal(viewStructure)}
                >
                  <i className="ti ti-check me-1"></i>
                  Publish Structure
                </Button>
              )}
            </Modal.Footer>
          </>
        )}
      </Modal>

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
