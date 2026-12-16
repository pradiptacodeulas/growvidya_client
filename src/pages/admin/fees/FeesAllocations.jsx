import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import { confirmAction } from '../../../utils/confirmModal';
import adminFeesApi from '../../../api/adminFees.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';

const FeesAllocations = () => {
  const [allocations, setAllocations] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [classes, setClasses] = useState([]);
  const [structures, setStructures] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Server Pagination State
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedStructure, setSelectedStructure] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchInitialDropdowns = async () => {
    try {
      const [classRes, structRes, yearRes] = await Promise.all([
        adminAcademicApi.getAllClasses({ status: 1 }),
        adminFeesApi.getAllStructures({ status: 1 }),
        adminAcademicApi.getAllAcademicYears({ status: 1 }).catch(() => ({ data: [] })),
      ]);

      const classesList = Array.isArray(classRes?.data)
        ? classRes.data
        : Array.isArray(classRes?.data?.classes)
        ? classRes.data.classes
        : Array.isArray(classRes)
        ? classRes
        : [];
      const structsList = structRes?.data?.structures || [];
      const yearsList = Array.isArray(yearRes?.data?.academicYears)
        ? yearRes.data.academicYears
        : Array.isArray(yearRes?.data)
        ? yearRes.data
        : [];

      setClasses(classesList);
      setStructures(structsList);
      setAcademicYears(yearsList);
    } catch (err) {
      console.error('Failed to load filter dropdowns:', err);
    }
  };

  const loadAllocations = async (page = currentPage, limit = pageSize) => {
    try {
      setLoading(true);
      const params = {
        page,
        limit,
        class_id: selectedClass || undefined,
        structure_id: selectedStructure || undefined,
        academic_year_id: selectedYear || undefined,
        search: searchTerm.trim() || undefined,
      };

      const res = await adminFeesApi.getAllocations(params);
      const allocList = res?.data?.allocations || [];
      const pagination = res?.data?.pagination || {};

      setAllocations(allocList);
      setTotalRecords(pagination.total !== undefined ? pagination.total : allocList.length);
      setTotalPages(
        pagination.totalPages || Math.ceil((pagination.total || allocList.length) / limit) || 1
      );
    } catch (err) {
      console.error('Failed to load allocations:', err);
      toast.error('Failed to load student allocations data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchInitialDropdowns();
    }, 0);

    const handleBranchChanged = () => {
      fetchInitialDropdowns();
      loadAllocations(1, pageSize);
    };
    window.addEventListener('branch_changed', handleBranchChanged);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('branch_changed', handleBranchChanged);
    };
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      loadAllocations(currentPage, pageSize);
    }, 250);

    return () => clearTimeout(handler);
  }, [currentPage, pageSize, selectedClass, selectedStructure, selectedYear, searchTerm]);

  const filteredStructures = useMemo(() => {
    return structures.filter((st) => {
      if (
        selectedYear &&
        st.academic_year_id &&
        String(st.academic_year_id) !== String(selectedYear)
      ) {
        return false;
      }
      if (!selectedClass) return true;
      const cIds = String(st.class_id || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return cIds.length === 0 || cIds.includes(String(selectedClass));
    });
  }, [structures, selectedClass, selectedYear]);

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.class_name,
      })),
    [classes]
  );

  const structureOptions = useMemo(
    () =>
      filteredStructures.map((st) => ({
        value: String(st.id),
        label: st.name,
      })),
    [filteredStructures]
  );

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year,
      })),
    [academicYears]
  );

  const handleDelete = async (id, studentName) => {
    if (
      !(await confirmAction({
        title: 'Remove Fee Allocation',
        message: `Are you sure you want to remove fee allocation for "${studentName}"?`,
        confirmText: 'Yes, Remove',
        variant: 'danger',
      }))
    ) {
      return;
    }

    try {
      await adminFeesApi.deleteAllocation(id);
      toast.success('Fee allocation removed successfully.');
      loadAllocations(currentPage, pageSize);
    } catch (err) {
      console.error('Failed to delete allocation:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to remove allocation.');
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            <i className="ti ti-users-group me-2 text-primary"></i>Student Fee Allocations
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Allocations</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => loadAllocations(currentPage, pageSize)}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-1" />
              ) : (
                <i className="ti ti-refresh me-1"></i>
              )}
              Refresh
            </Button>
            <Button as={Link} to="/admin/fees/structures" variant="primary">
              <i className="ti ti-layout-grid me-1"></i>Fee Structures
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Main Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3">
          <Row className="g-2 align-items-center">
            <Col md={3}>
              <AppSelect
                inputId="allocation-filter-class"
                options={classOptions}
                value={
                  classOptions.find((o) => String(o.value) === String(selectedClass)) || null
                }
                placeholder="All Classes"
                onChange={(opt) => {
                  const nextClass = opt ? opt.value : '';
                  setSelectedClass(nextClass);
                  if (selectedStructure && nextClass) {
                    const currStruct = structures.find(
                      (st) => String(st.id) === String(selectedStructure)
                    );
                    if (currStruct) {
                      const cIds = String(currStruct.class_id || '')
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      if (cIds.length > 0 && !cIds.includes(String(nextClass))) {
                        setSelectedStructure('');
                      }
                    }
                  }
                  setCurrentPage(1);
                }}
              />
            </Col>

            <Col md={3}>
              <AppSelect
                inputId="allocation-filter-structure"
                options={structureOptions}
                value={
                  structureOptions.find((o) => String(o.value) === String(selectedStructure)) ||
                  null
                }
                placeholder="All Fee Structures"
                onChange={(opt) => {
                  setSelectedStructure(opt ? opt.value : '');
                  setCurrentPage(1);
                }}
              />
            </Col>

            <Col md={3}>
              <AppSelect
                inputId="allocation-filter-year"
                options={academicYearOptions}
                value={
                  academicYearOptions.find((o) => String(o.value) === String(selectedYear)) || null
                }
                placeholder="All Academic Years"
                onChange={(opt) => {
                  setSelectedYear(opt ? opt.value : '');
                  setCurrentPage(1);
                }}
              />
            </Col>

            <Col md={3}>
              <InputGroup>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search student or admission no..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th style={{ width: '60px' }}>#</th>
                <th>Student Name</th>
                <th>Admission No</th>
                <th>Class</th>
                <th>Assigned Fee Structure</th>
                <th>Frequency</th>
                <th>Assigned Date</th>
                <th>Partial Pay</th>
                <th style={{ width: '100px' }} className="text-center">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading fee allocations...
                  </td>
                </tr>
              ) : allocations.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4">
                    <NoData
                      title="No Allocations Found"
                      message="No fee allocations found for selected filters."
                    />
                  </td>
                </tr>
              ) : (
                allocations.map((alloc, idx) => (
                  <tr key={alloc.id}>
                    <td>{(currentPage - 1) * pageSize + idx + 1}</td>
                    <td>
                      <div className="d-flex align-items-center flex-wrap gap-1">
                        <Link
                          to={`/admin/students/${encodeParam(alloc.student_id)}`}
                          className="fw-bold text-dark text-decoration-none"
                        >
                          {alloc.first_name} {alloc.last_name || ''}
                        </Link>
                        {alloc.branch_name && (
                          <Badge
                            bg="primary-subtle"
                            text="primary"
                            className="border border-primary-subtle"
                            title={`Campus: ${alloc.branch_name}`}
                          >
                            <i className="ti ti-building me-1"></i>
                            {alloc.branch_name}
                          </Badge>
                        )}
                      </div>
                      {alloc.roll_number && (
                        <small className="text-muted d-block">(Roll: {alloc.roll_number})</small>
                      )}
                    </td>
                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {alloc.admission_number || '-'}
                      </Badge>
                    </td>
                    <td>
                      {alloc.class_name} {alloc.section_name && `(${alloc.section_name})`}
                    </td>
                    <td className="fw-medium text-primary">{alloc.structure_name}</td>
                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {alloc.frequency || 'Monthly'}
                      </Badge>
                    </td>
                    <td>
                      {alloc.assigned_date
                        ? new Date(alloc.assigned_date).toLocaleDateString()
                        : '-'}
                    </td>
                    <td>
                      {alloc.allow_partial_payment === 1 ? (
                        <Badge
                          bg="success-subtle"
                          text="success"
                          className="border border-success-subtle"
                        >
                          Allowed
                        </Badge>
                      ) : (
                        <Badge
                          bg="danger-subtle"
                          text="danger"
                          className="border border-danger-subtle"
                        >
                          Full Only
                        </Badge>
                      )}
                    </td>
                    <td className="text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline-danger"
                        onClick={() =>
                          handleDelete(alloc.id, `${alloc.first_name} ${alloc.last_name || ''}`)
                        }
                        title="Remove Allocation"
                      >
                        <i className="ti ti-trash"></i>
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>

        <TablePaginationFooter
          page={currentPage}
          limit={pageSize}
          total={totalRecords}
          totalPages={totalPages}
          onPageChange={(nextPage) => setCurrentPage(nextPage)}
          onLimitChange={(nextLimit) => {
            setPageSize(nextLimit);
            setCurrentPage(1);
          }}
          itemLabel="allocations"
          loading={loading}
        />
      </Card>
    </div>
  );
};

export default FeesAllocations;
