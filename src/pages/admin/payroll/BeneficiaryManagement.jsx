import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import { fetchBeneficiariesApi } from '../../../api/adminPayroll.api';
import api from '../../../api/axios.config';
import AppSelect from '../../../components/common/AppSelect';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const USER_TYPE_FILTER_OPTIONS = [
  { value: '1', label: 'Staff' },
  { value: '2', label: 'Teacher' },
  { value: '3', label: 'Driver' },
];

const BeneficiaryManagement = () => {
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [userTypeFilter, setUserTypeFilter] = useState('');
  const [deleteModal, setDeleteModal] = useState({ show: false, id: null, processing: false });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (userTypeFilter) {
        params.user_type = userTypeFilter;
      }
      const res = await fetchBeneficiariesApi(params).catch(() => null);
      if (res?.data?.beneficiaries) {
        setBeneficiaries(res.data.beneficiaries);
      } else if (res?.beneficiaries) {
        setBeneficiaries(res.beneficiaries);
      } else if (Array.isArray(res?.data)) {
        setBeneficiaries(res.data);
      } else {
        setBeneficiaries([]);
      }
    } catch (err) {
      console.error('Error loading beneficiaries:', err);
    } finally {
      setLoading(false);
    }
  }, [userTypeFilter]);

  useEffect(() => {
    loadData();
    const handleBranchChange = () => loadData();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [loadData]);

  const handleDeleteBeneficiary = async () => {
    if (!deleteModal.id) return;
    try {
      setDeleteModal((prev) => ({ ...prev, processing: true }));
      await api.delete(`/admin/payroll/beneficiaries/${deleteModal.id}`);
      toast.success('Beneficiary deleted successfully.');
      setDeleteModal({ show: false, id: null, processing: false });
      loadData();
    } catch (err) {
      console.error('Error deleting beneficiary:', err);
      toast.error('Failed to delete beneficiary.');
      setDeleteModal((prev) => ({ ...prev, processing: false }));
    }
  };

  const handleExportExcel = () => {
    if (!beneficiaries.length) {
      toast.info('No data to export.');
      return;
    }
    const headers = [
      'Sl No.',
      'Type',
      'Employee Code',
      'Name',
      'Amount',
      'Bank Name',
      'Account Holder Name',
      'Account No',
      'IFSC Code',
      'Branch Name',
    ];
    const rows = beneficiaries.map((b, idx) => [
      idx + 1,
      b.type_name || (Number(b.user_type) === 2 ? 'Teacher' : Number(b.user_type) === 3 ? 'Driver' : 'Staff'),
      `"${(b.employee_code || '').replace(/"/g, '""')}"`,
      `"${(b.name || '').replace(/"/g, '""')}"`,
      Number(b.amount || 0).toFixed(2),
      `"${(b.bank_name || '').replace(/"/g, '""')}"`,
      `"${(b.account_holder_name || '').replace(/"/g, '""')}"`,
      `"${(b.account_number || '').replace(/"/g, '""')}"`,
      `"${(b.ifsc_code || '').replace(/"/g, '""')}"`,
      `"${(b.branch_name || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Beneficiary_List_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const columns = useMemo(
    () => [
      {
        key: 'index',
        header: 'Sl No.',
        width: '70px',
        align: 'center',
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'type_name',
        header: 'Type',
        sortable: true,
        width: '110px',
        align: 'center',
        cell: ({ value, row }) => {
          const typeLabel =
            value || (Number(row.user_type) === 2 ? 'Teacher' : Number(row.user_type) === 3 ? 'Driver' : 'Staff');
          return (
            <Badge bg="light" text="dark" className="border fw-medium">
              {typeLabel}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'name',
        header: 'Name',
        sortable: true,
        cell: ({ value, row }) => (
          <div>
            <Link
              to={`/admin/payroll/beneficiaries/edit/${encodeParam(row.id)}`}
              className="fw-semibold text-primary text-decoration-none d-block"
            >
              {value || '—'}
            </Link>
            {(row.employee_code || row.phone) && (
              <small className="text-muted">
                {row.employee_code ? `#${row.employee_code}` : ''}
                {row.employee_code && row.phone ? ' • ' : ''}
                {row.phone || ''}
              </small>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'amount',
        header: 'Amount',
        sortable: true,
        align: 'right',
        cell: ({ value }) => (
          <span className="fw-bold text-dark">
            ₹{Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        ),
      },
      {
        accessorKey: 'bank_name',
        header: 'Bank Name',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'account_holder_name',
        header: 'Account Holder',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'account_number',
        header: 'Account No',
        sortable: true,
        cell: ({ value }) => <code>{value || '—'}</code>,
      },
      {
        accessorKey: 'ifsc_code',
        header: 'IFSC Code',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border">
            {value || '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'branch_name',
        header: 'Branch',
        sortable: true,
        cell: ({ value }) => <span className="text-muted small">{value || '—'}</span>,
      },
      {
        key: 'actions',
        header: 'Action',
        width: '90px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => (
          <TableActionMenu
            items={[
              {
                label: 'Edit',
                icon: 'ti ti-edit-circle text-primary',
                to: `/admin/payroll/beneficiaries/edit/${encodeParam(row.id)}`,
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash-x',
                variant: 'danger',
                onClick: () =>
                  setDeleteModal({
                    show: true,
                    id: row.id,
                    processing: false,
                  }),
              },
            ]}
          />
        ),
      },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Beneficiary List</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span">Payroll</Breadcrumb.Item>
            <Breadcrumb.Item active>Beneficiaries</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <div style={{ minWidth: '210px' }} title="Filter by Beneficiary Type">
            <AppSelect
              id="beneficiary_type_filter"
              options={USER_TYPE_FILTER_OPTIONS}
              value={
                USER_TYPE_FILTER_OPTIONS.find(
                  (opt) => String(opt.value) === String(userTypeFilter)
                ) || null
              }
              onChange={(opt) => setUserTypeFilter(opt ? opt.value : '')}
              placeholder="All Beneficiary Types"
              aria-label="Filter by Beneficiary Type"
              isSearchable={false}
              isClearable
            />
          </div>
          <Button
            type="button"
            variant="outline-primary"
            onClick={loadData}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" />
            ) : (
              <i className="ti ti-refresh"></i>
            )}
          </Button>
          <TableActionMenu
            trigger={
              <Button
                type="button"
                variant="outline-secondary"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-file-export me-2"></i>Export
              </Button>
            }
            items={[
              {
                label: 'Export as Excel',
                icon: 'ti ti-file-type-xls text-success',
                onClick: handleExportExcel,
              },
            ]}
          />
          <Button
            as={Link}
            to="/admin/payroll/beneficiaries/add"
            variant="primary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-plus me-1"></i>Add
          </Button>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="Registered Beneficiaries"
        columns={columns}
        data={beneficiaries}
        loading={loading}
        searchPlaceholder="Search registered beneficiaries by name, bank, or account..."
        emptyMessage="No beneficiary accounts registered."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() =>
          !deleteModal.processing &&
          setDeleteModal({ show: false, id: null, processing: false })
        }
        centered
        size="sm"
      >
        <Modal.Header closeButton={!deleteModal.processing}>
          <Modal.Title as="h5">Delete Beneficiary</Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center">
          <div className="text-danger mb-2">
            <i className="ti ti-trash-x fs-1"></i>
          </div>
          <p className="text-muted mb-0">
            Are you sure you want to delete this beneficiary record? This action cannot be undone.
          </p>
        </Modal.Body>
        <Modal.Footer className="justify-content-center">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, processing: false })}
            disabled={deleteModal.processing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleDeleteBeneficiary}
            disabled={deleteModal.processing}
          >
            {deleteModal.processing && (
              <Spinner animation="border" size="sm" className="me-2" />
            )}
            {deleteModal.processing ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default BeneficiaryManagement;
