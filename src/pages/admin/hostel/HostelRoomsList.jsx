import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Breadcrumb, Button, Col, Modal, Row, Spinner, Stack } from 'react-bootstrap';
import { fetchHostelRoomsApi, deleteHostelRoomApi } from '../../../api/adminHostel.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const HostelRoomsList = () => {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteModal, setDeleteModal] = useState({ show: false, id: null, name: '' });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchHostelRoomsApi().catch(() => null);
      setRooms(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error('Failed to load hostel rooms.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDeleteConfirm = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteHostelRoomApi(deleteModal.id);
      toast.success('Hostel room deleted successfully.');
      setDeleteModal({ show: false, id: null, name: '' });
      loadData();
    } catch (err) {
      toast.error('Failed to delete hostel room.');
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === rooms.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rooms.map((r) => r.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExportExcel = () => {
    if (rooms.length === 0) return toast.info('No rooms to export');
    let csv = 'Sl No.,Room Number,Hostel Name,Status\n';
    rooms.forEach((r, idx) => {
      csv += `"${idx + 1}","${r.room_number || r.room_no || ''}","${r.hostel_name || ''}","${Number(r.status) === 1 ? 'Active' : 'Inactive'}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Hostel_Rooms_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
        accessorKey: 'room_number',
        header: 'Room Number',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/hostel-rooms/edit/${encodeParam(row.id)}`}
            className="fw-semibold text-primary text-decoration-none"
          >
            {value || row.room_number || row.room_no || '—'}
          </Link>
        ),
      },
      {
        accessorKey: 'hostel_name',
        header: 'Hostel Name',
        sortable: true,
        cell: ({ value }) => <span className="fw-medium text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '120px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => {
          const isActive = Number(value) === 1;
          return (
            <Badge bg={isActive ? 'success' : 'danger'}>
              <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
              {isActive ? 'Active' : 'Inactive'}
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: 'Action',
        width: '110px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => (
          <TableActionMenu
            items={[
              {
                label: 'Edit',
                icon: 'ti ti-edit',
                to: `/admin/hostel-rooms/edit/${encodeParam(row.id)}`,
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash',
                variant: 'danger',
                onClick: () =>
                  setDeleteModal({
                    show: true,
                    id: row.id,
                    name: `Room ${row.room_number || row.room_no || ''}`.trim(),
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
          <h3 className="mb-1 fw-bold">Hostel Rooms</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Hostel</Breadcrumb.Item>
            <Breadcrumb.Item active>Hostel Rooms</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={loadData}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>

            <TableActionMenu
              trigger={
                <Button variant="outline-secondary" className="d-inline-flex align-items-center">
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
              to="/admin/hostel-rooms/add"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Room
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="All Hostel Rooms"
        subtitle="Manage hostel rooms and room allotments."
        columns={columns}
        data={rooms}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search by room or hostel name..."
        emptyMessage="No hostel rooms found in the system."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => setDeleteModal({ show: false, id: null, name: '' })}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5">Delete Hostel Room</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{deleteModal.name}</strong>? This action cannot
          be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, name: '' })}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteConfirm}>
            Delete
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default HostelRoomsList;
